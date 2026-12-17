// Prints the CV PDFs from the built site, so they always match src/assets/data/content.ts.
// Runs after `ng build`: serves dist/online-cv, opens /print/<lang> and writes
// dist/online-cv/assets/data/pdfVersion-<lang>.pdf (the files the "Download CV" button links).
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const BASE = 'http://127.0.0.1:4300';
const out = lang => fileURLToPath(new URL(`../dist/online-cv/assets/data/pdfVersion-${lang}.pdf`, import.meta.url));

const server = spawn(process.execPath, ['scripts/serve-e2e.mjs'], { stdio: 'inherit' });
let browser;
try {
  await waitFor(BASE);
  browser = await chromium.launch();
  const page = await browser.newPage();
  for (const lang of ['fr', 'en']) {
    await page.goto(`${BASE}/print/${lang}`);
    await page.locator('[data-cv-ready]').waitFor({ timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);

    // Self-check: every section rendered, and no raw i18n key leaked through
    const text = await page.locator('[data-cv-ready]').innerText();
    if (!/Quanthome/.test(text) || /\b(PRINT|NAV|SKILLS|EXPERIENCES)\.[A-Z_]/.test(text)) {
      throw new Error(`print view for "${lang}" is incomplete:\n${text.slice(0, 500)}`);
    }

    await page.pdf({
      path: out(lang),
      format: 'A4',
      printBackground: true,
      margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    });
    console.log(`build-pdf: ${lang} → ${statSync(out(lang)).size} bytes`);
  }
} finally {
  await browser?.close();
  server.kill();
}

async function waitFor(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch { /* not listening yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`server at ${url} did not start`);
}
