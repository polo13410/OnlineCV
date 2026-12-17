// One-off: get a Spotify refresh token for netlify/functions/spotify-top-track.js.
// Usage: node --env-file=.env scripts/spotify-auth.mjs   (needs SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET)
// The Spotify app must list this exact Redirect URI (Spotify rejects "localhost"):
const REDIRECT_URI = 'http://127.0.0.1:8888/callback';
const SCOPES = 'user-top-read user-library-read';

import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error('Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET (in .env)');
  process.exit(1);
}

const state = randomBytes(16).toString('hex');
const authUrl = `https://accounts.spotify.com/authorize?${new URLSearchParams({
  response_type: 'code', client_id: id, scope: SCOPES, redirect_uri: REDIRECT_URI, state,
})}`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, REDIRECT_URI);
  if (url.pathname !== '/callback') return res.writeHead(404).end();
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== state) {
    res.end(`Authorization failed: ${url.searchParams.get('error') ?? 'bad state'}`);
    return server.close();
  }
  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI }),
  });
  const body = await tokenRes.json();
  if (!tokenRes.ok) {
    res.end(`Token exchange failed: ${body.error_description ?? body.error}`);
  } else {
    res.end('Done: the refresh token is printed in your terminal. You can close this tab.');
    console.log(`\nSPOTIFY_REFRESH_TOKEN=${body.refresh_token}\n`);
    console.log('Put it in Netlify (Site configuration > Environment variables) and in .env, then redeploy.');
    console.log('It expires after 180 days: run this script again then.');
  }
  server.close();
});

server.listen(8888, '127.0.0.1', () => console.log(`Open this URL and accept:\n${authUrl}`));
