const { createHash } = require('node:crypto');
const { connectLambda, getStore } = require('@netlify/blobs');
const { corsHeaders } = require('./lib/cors');

// Spotify may rotate the refresh token on refresh, which kills the old one, so the
// latest token is kept in Netlify Blobs. It is tied to a hash of the env token: after
// a manual re-auth (new SPOTIFY_REFRESH_TOKEN), the stale stored one is ignored.
const envHash = (token) => createHash('sha256').update(token).digest('hex');

async function loadRefreshToken(event, envToken) {
  try {
    connectLambda(event);
    const store = getStore('spotify');
    const saved = await store.get('refresh-token', { type: 'json' });
    return { store, token: saved?.envHash === envHash(envToken) ? saved.token : envToken };
  } catch {
    return { store: null, token: envToken }; // Blobs unavailable (e.g. local run): env only
  }
}

exports.handler = async (event) => {
  const CORS_HEADERS = corsHeaders(event);

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: { ...CORS_HEADERS, 'Access-Control-Allow-Methods': 'GET' },
      body: '',
    };
  }

  const validRanges = ['short_term', 'medium_term', 'long_term', 'liked'];
  const timeRange = event.queryStringParameters?.time_range ?? 'short_term';

  if (!validRanges.includes(timeRange)) {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Invalid time_range' }),
    };
  }

  const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN } = process.env;

  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET || !SPOTIFY_REFRESH_TOKEN) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Server misconfiguration' }),
    };
  }

  try {
    const { store, token: refreshToken } = await loadRefreshToken(event, SPOTIFY_REFRESH_TOKEN);
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });

    if (!tokenRes.ok) {
      // invalid_grant = refresh token expired (180 days) or revoked: re-run scripts/spotify-auth.mjs
      const { error } = await tokenRes.json().catch(() => ({}));
      console.error(`Spotify token refresh failed: ${tokenRes.status} ${error ?? ''}`);
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Token refresh failed' }),
      };
    }

    const { access_token, refresh_token: rotated } = await tokenRes.json();
    if (rotated && rotated !== refreshToken && store) {
      await store.setJSON('refresh-token', { envHash: envHash(SPOTIFY_REFRESH_TOKEN), token: rotated });
    }

    const apiUrl =
      timeRange === 'liked'
        ? 'https://api.spotify.com/v1/me/tracks?limit=1'
        : `https://api.spotify.com/v1/me/top/tracks?time_range=${timeRange}&limit=1`;

    const tracksRes = await fetch(apiUrl, {
      headers: { Authorization: `Bearer ${access_token}` },
    });

    if (!tracksRes.ok) {
      console.error(`Spotify API error: ${tracksRes.status} on ${apiUrl}`);
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Spotify API error' }),
      };
    }

    const data = await tracksRes.json();

    if (!data.items?.length) {
      return {
        statusCode: 404,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'No tracks found' }),
      };
    }

    // Saved-tracks items wrap the track in a `track` property
    const item = timeRange === 'liked' ? data.items[0].track : data.items[0];
    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        // Serve from Netlify's CDN for 1h (stale allowed 24h while revalidating)
        // instead of re-invoking the function and the Spotify API per request
        'Netlify-CDN-Cache-Control':
          'public, durable, s-maxage=3600, stale-while-revalidate=86400',
        // header=Origin: don't serve a response cached for one origin
        // (with its Access-Control-Allow-Origin) to a different origin
        'Netlify-Vary': 'query=time_range,header=Origin',
      },
      body: JSON.stringify({
        id: item.id,
        name: item.name,
        artist: item.artists[0].name,
        albumCover: item.album.images[0]?.url ?? '',
      }),
    };
  } catch {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};
