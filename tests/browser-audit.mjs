import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const VIEWPORTS = [
  { name: 'Desktop', width: 1280, height: 800 },
  { name: 'iPad', width: 820, height: 1180 },
];

function containsBytes(haystack, needle) {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not respond at ${url} within ${timeoutMs}ms`);
}

async function launchBrowser() {
  const candidates = [{ channel: 'chrome' }, { channel: 'msedge' }, {}];
  let lastError;
  for (const opts of candidates) {
    try {
      return await chromium.launch({ headless: true, ...opts });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function startPreviewServer() {
  const viteBin = path.resolve(process.cwd(), 'node_modules/vite/bin/vite.js');
  return spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
}

async function runAudit() {
  const server = startPreviewServer();
  let browser;
  const failures = [];

  try {
    await waitForServer(BASE_URL);
    console.log(`[AUDIT] Preview server ready at ${BASE_URL}`);

    // Verify critical static PWA & AudioWorklet assets return HTTP 200
    for (const assetPath of ['/manifest.webmanifest', '/spessasynth_processor.min.js', '/icons/icon.svg']) {
      const res = await fetch(`${BASE_URL}${assetPath}`);
      console.log(`[AUDIT] Asset ${assetPath} -> HTTP ${res.status}`);
      if (res.status !== 200) {
        failures.push(`Asset ${assetPath} returned HTTP ${res.status}`);
      }
    }

    browser = await launchBrowser();

    for (const vp of VIEWPORTS) {
      console.log(`\n[AUDIT] === Viewport: ${vp.name} (${vp.width}x${vp.height}) ===`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        acceptDownloads: true,
      });
      const page = await context.newPage();

      const consoleErrors = [];
      const pageErrors = [];
      const httpErrors = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          httpErrors.push(`${res.status()} ${res.url()}`);
        }
      });

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);

      // 1. Check horizontal overflow in default 6/8
      const overflow68 = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyScrollWidth: document.body.scrollWidth,
      }));
      console.log(
        `[AUDIT][${vp.name}] 6/8 overflow check: scrollWidth=${overflow68.scrollWidth}, innerWidth=${overflow68.innerWidth}`
      );
      if (overflow68.scrollWidth > overflow68.innerWidth) {
        failures.push(
          `${vp.name} 6/8 horizontal overflow: ${overflow68.scrollWidth} > ${overflow68.innerWidth}`
        );
      }

      // 2. Check Drum Matrix has 12 columns in 6/8
      const steps68 = await page.getAttribute('[data-testid="drum-matrix"]', 'data-steps');
      console.log(`[AUDIT][${vp.name}] 6/8 drum matrix steps: ${steps68}`);
      if (steps68 !== '12') {
        failures.push(`${vp.name} expected 12 steps in 6/8, got ${steps68}`);
      }

      // 3. Verify Play / Stop toggle
      const playBtn = page.locator('[data-testid="play-toggle-btn"]');
      const initialLabel = (await playBtn.innerText()).trim();
      await playBtn.click();
      await page.waitForTimeout(250);
      const playingLabel = (await playBtn.innerText()).trim();
      await playBtn.click();
      await page.waitForTimeout(150);
      const stoppedLabel = (await playBtn.innerText()).trim();
      console.log(`[AUDIT][${vp.name}] Play toggle: ${initialLabel} -> ${playingLabel} -> ${stoppedLabel}`);
      if (!playingLabel.includes('STOP') || !stoppedLabel.includes('PLAY')) {
        failures.push(
          `${vp.name} play toggle unexpected states: ${initialLabel} -> ${playingLabel} -> ${stoppedLabel}`
        );
      }

      // 4. Verify Humanize slider update
      const humSlider = page.locator('[data-testid="humanize-slider"]');
      await humSlider.fill('72');
      await humSlider.dispatchEvent('input');
      const humReadout = (await page.locator('[data-testid="humanize-readout"]').innerText()).trim();
      console.log(`[AUDIT][${vp.name}] Humanize readout after set 72: ${humReadout}`);
      if (humReadout !== '72%') {
        failures.push(`${vp.name} expected Humanize readout 72%, got ${humReadout}`);
      }

      // 5. Verify .MID export in 6/8
      const [download68] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-mid-btn"]').click(),
      ]);
      const dlPath68 = await download68.path();
      const bytes68 = new Uint8Array(fs.readFileSync(dlPath68));
      const hasMthd68 = containsBytes(bytes68.slice(0, 4), [0x4d, 0x54, 0x68, 0x64]);
      const hasSig68 = containsBytes(bytes68, [0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08]);
      console.log(
        `[AUDIT][${vp.name}] Export 6/8 MIDI: ${download68.suggestedFilename()} (${bytes68.length} bytes, MThd=${hasMthd68}, Sig68=${hasSig68})`
      );
      if (!download68.suggestedFilename().endsWith('.mid') || !hasMthd68 || !hasSig68) {
        failures.push(`${vp.name} invalid 6/8 MIDI export`);
      }

      // 6. Toggle to 4/4 and verify 16 columns + zero overflow + 4/4 MIDI export
      await page.locator('[data-testid="sig-44"]').click();
      await page.waitForTimeout(200);
      const steps44 = await page.getAttribute('[data-testid="drum-matrix"]', 'data-steps');
      const overflow44 = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      console.log(
        `[AUDIT][${vp.name}] 4/4 drum matrix steps: ${steps44}, overflow: scrollWidth=${overflow44.scrollWidth}, innerWidth=${overflow44.innerWidth}`
      );
      if (steps44 !== '16') {
        failures.push(`${vp.name} expected 16 steps in 4/4, got ${steps44}`);
      }
      if (overflow44.scrollWidth > overflow44.innerWidth) {
        failures.push(
          `${vp.name} 4/4 horizontal overflow: ${overflow44.scrollWidth} > ${overflow44.innerWidth}`
        );
      }

      const [download44] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-mid-btn"]').click(),
      ]);
      const dlPath44 = await download44.path();
      const bytes44 = new Uint8Array(fs.readFileSync(dlPath44));
      const hasSig44 = containsBytes(bytes44, [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]);
      console.log(
        `[AUDIT][${vp.name}] Export 4/4 MIDI: ${download44.suggestedFilename()} (${bytes44.length} bytes, Sig44=${hasSig44})`
      );
      if (!hasSig44) {
        failures.push(`${vp.name} invalid 4/4 MIDI export`);
      }

      // 7. Touch target check (>= 44px height) for primary buttons on iPad
      if (vp.name === 'iPad') {
        const touchTargets = await page.evaluate(() => {
          const selectors = [
            '[data-testid="play-toggle-btn"]',
            '[data-testid="export-mid-btn"]',
            '[data-testid="load-sf2-btn"]',
            '[data-testid="preset-mars-loner"]',
          ];
          return selectors.map((sel) => {
            const el = document.querySelector(sel);
            const rect = el ? el.getBoundingClientRect() : null;
            return { sel, height: rect ? Math.round(rect.height) : 0 };
          });
        });
        console.log(`[AUDIT][iPad] Touch targets:`, JSON.stringify(touchTargets));
        for (const t of touchTargets) {
          if (t.height < 44) {
            failures.push(`iPad touch target too small: ${t.sel} height=${t.height}px`);
          }
        }
      }

      // 8. Report console errors, page errors, 404s
      console.log(
        `[AUDIT][${vp.name}] consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}, httpErrors=${httpErrors.length}`
      );
      if (consoleErrors.length > 0) {
        failures.push(`${vp.name} console errors: ${consoleErrors.join(' | ')}`);
      }
      if (pageErrors.length > 0) {
        failures.push(`${vp.name} page errors: ${pageErrors.join(' | ')}`);
      }
      if (httpErrors.length > 0) {
        failures.push(`${vp.name} HTTP >=400 errors: ${httpErrors.join(' | ')}`);
      }

      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }

  if (failures.length > 0) {
    console.error('\n[AUDIT] FAILED:');
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('\n[AUDIT] PASSED — Desktop (1280x800) and iPad (820x1180) verified with 0 errors.');
}

runAudit().catch((err) => {
  console.error('[AUDIT] Fatal error:', err);
  process.exit(1);
});
