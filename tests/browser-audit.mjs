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

function getTrackCount(bytes) {
  return (bytes[10] << 8) | bytes[11];
}

function parseNoteOnChannels(bytes) {
  const channels = new Set();
  let offset = 14;
  while (offset + 8 <= bytes.length) {
    const isMtrk =
      bytes[offset] === 0x4d &&
      bytes[offset + 1] === 0x54 &&
      bytes[offset + 2] === 0x72 &&
      bytes[offset + 3] === 0x6b;
    if (!isMtrk) break;
    const len =
      (bytes[offset + 4] << 24) |
      (bytes[offset + 5] << 16) |
      (bytes[offset + 6] << 8) |
      bytes[offset + 7];
    const start = offset + 8;
    const end = Math.min(bytes.length, start + len);
    let p = start;
    const readVar = () => {
      let val = 0;
      while (p < end) {
        const b = bytes[p++];
        val = (val << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      return val;
    };
    while (p < end) {
      readVar();
      if (p >= end) break;
      const status = bytes[p++];
      if (status === 0xff) {
        p++;
        const mlen = readVar();
        p += mlen;
      } else if ((status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0) {
        p += 1;
      } else if ((status & 0xf0) === 0x90) {
        channels.add(status & 0x0f);
        p += 2;
      } else {
        p += 2;
      }
    }
    offset = end;
  }
  return Array.from(channels).sort((a, b) => a - b);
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
  const candidates = [
    { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    { channel: 'chrome', args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    { channel: 'msedge' },
    { args: ['--no-sandbox', '--disable-setuid-sandbox'] },
  ];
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

async function checkOverflow(page, vpName, label, failures) {
  const ov = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  console.log(`[AUDIT][${vpName}] Overflow (${label}): scrollWidth=${ov.scrollWidth}, innerWidth=${ov.innerWidth}`);
  if (ov.scrollWidth > ov.innerWidth) {
    failures.push(`${vpName} horizontal overflow (${label}): ${ov.scrollWidth} > ${ov.innerWidth}`);
  }
}

async function runAudit() {
  const server = startPreviewServer();
  let browser;
  const failures = [];

  try {
    await waitForServer(BASE_URL);
    console.log(`[AUDIT] Preview server ready at ${BASE_URL}`);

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
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (res) => {
        if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`);
      });

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);

      // 1. Check 0px overflow & 3 horizontal track rows visible
      await checkOverflow(page, vp.name, '6/8 default', failures);

      for (const rowTestId of ['track-row-drums', 'track-row-bass', 'track-row-keys', 'track-row-audio']) {
        const visible = await page.locator(`[data-testid="${rowTestId}"]`).isVisible();
        console.log(`[AUDIT][${vp.name}] ${rowTestId} visible=${visible}`);
        if (!visible) failures.push(`${vp.name} missing visible ${rowTestId}`);
      }

      // Check row 4 load-audio-loop-btn visible & Piano / Keys label
      const audioBtnVisible = await page.locator('[data-testid="load-audio-loop-btn"]').isVisible();
      const keysRowText = await page.locator('[data-testid="track-row-keys"]').innerText();
      console.log(`[AUDIT][${vp.name}] load-audio-loop-btn visible=${audioBtnVisible}, keysRowHasPiano=${keysRowText.includes('Piano / Keys')}`);
      if (!audioBtnVisible) failures.push(`${vp.name} missing visible load-audio-loop-btn`);
      if (!keysRowText.includes('Piano / Keys')) failures.push(`${vp.name} expected 'Piano / Keys' label on row 3`);

      // TASK-006: Check default playbackMode is 'song' and TrackTimeline shows continuous section labels
      const defaultModePressed = await page.locator('[data-testid="playback-mode-toggle"]').getAttribute('aria-pressed');
      const secLabel0 = (await page.locator('[data-testid="timeline-section-label-0"]').innerText()).trim();
      const secLabel1 = (await page.locator('[data-testid="timeline-section-label-1"]').innerText()).trim();
      const secLabel2 = (await page.locator('[data-testid="timeline-section-label-2"]').innerText()).trim();
      console.log(
        `[AUDIT][${vp.name}] Default Song Mode=${defaultModePressed}, timeline sections=[${secLabel0} | ${secLabel1} | ${secLabel2}]`
      );
      if (defaultModePressed !== 'true') {
        failures.push(`${vp.name} expected default playbackMode='song' (aria-pressed=true), got ${defaultModePressed}`);
      }
      if (!secLabel0.includes('Intro') || !secLabel1.includes('Verse') || !secLabel2.includes('Chorus')) {
        failures.push(`${vp.name} expected continuous Intro/Verse/Chorus labels on TrackTimeline`);
      }

      // Check sticky header z-index and opaque background
      const headerStyle = await page.locator('[data-testid="transport-bar"]').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { position: cs.position, zIndex: Number(cs.zIndex || 0), bg: cs.backgroundColor };
      });
      console.log(`[AUDIT][${vp.name}] Sticky header style:`, JSON.stringify(headerStyle));
      if (headerStyle.position !== 'sticky' || headerStyle.zIndex < 40 || headerStyle.bg.includes('rgba(')) {
        failures.push(`${vp.name} sticky header layering/background invalid: ${JSON.stringify(headerStyle)}`);
      }

      // Check Half-Time (0.5x) toggle
      const halfBtn = page.locator('[data-testid="half-time-toggle"]');
      const halfInit = await halfBtn.getAttribute('aria-pressed');
      await halfBtn.click();
      await page.waitForTimeout(80);
      const halfOn = await halfBtn.getAttribute('aria-pressed');
      await halfBtn.click();
      await page.waitForTimeout(80);
      const halfOff = await halfBtn.getAttribute('aria-pressed');
      console.log(`[AUDIT][${vp.name}] half-time-toggle: ${halfInit} -> ${halfOn} -> ${halfOff}`);
      if (halfInit !== 'false' || halfOn !== 'true' || halfOff !== 'false') {
        failures.push(`${vp.name} half-time-toggle failed: ${halfInit}->${halfOn}->${halfOff}`);
      }

      // Check BPM stepper reaches 40 (only click on Desktop to keep runtime snappy, verify floor readout)
      if (vp.name === 'Desktop') {
        const decBtn = page.locator('[data-testid="bpm-dec-btn"]');
        const startBpm = Number((await page.locator('[data-testid="bpm-readout"]').innerText()).trim());
        const clicksNeeded = Math.max(0, startBpm - 40 + 2);
        await decBtn.evaluate((el, n) => {
          for (let i = 0; i < n; i++) el.click();
        }, clicksNeeded);
        await page.waitForTimeout(100);
        const minBpm = Number((await page.locator('[data-testid="bpm-readout"]').innerText()).trim());
        console.log(`[AUDIT][Desktop] BPM floor test: ${startBpm} -> ${minBpm}`);
        if (minBpm !== 40) failures.push(`Desktop BPM stepper expected floor 40, got ${minBpm}`);
      }

      // 2. Check Drum Editor 12 steps in 6/8 & Auto Fill toggle
      const steps68 = await page.getAttribute('[data-testid="drum-matrix"]', 'data-steps');
      console.log(`[AUDIT][${vp.name}] 6/8 drum matrix steps: ${steps68}`);
      if (steps68 !== '12') failures.push(`${vp.name} expected 12 steps in 6/8, got ${steps68}`);

      const autoFillBtn = page.locator('[data-testid="auto-fill-toggle"]');
      const fillInitPressed = await autoFillBtn.getAttribute('aria-pressed');
      const fillBadgeBefore = await page.locator('[data-testid="bar4-fill-badge"]').isVisible();
      await autoFillBtn.click();
      await page.waitForTimeout(100);
      const fillOffPressed = await autoFillBtn.getAttribute('aria-pressed');
      const fillBadgeAfterOff = await page.locator('[data-testid="bar4-fill-badge"]').count();
      await autoFillBtn.click();
      await page.waitForTimeout(100);
      console.log(
        `[AUDIT][${vp.name}] Auto Fill toggle: pressed ${fillInitPressed}->${fillOffPressed}, badge ${fillBadgeBefore}->${fillBadgeAfterOff}`
      );
      if (fillInitPressed !== 'true' || fillOffPressed !== 'false' || !fillBadgeBefore || fillBadgeAfterOff !== 0) {
        failures.push(`${vp.name} Auto Fill toggle or Bar 4 badge behaved unexpectedly`);
      }

      // Check iPad touch targets on Drum Editor tab + header + timeline
      if (vp.name === 'iPad') {
        const targets = await page.evaluate(() => {
          const sels = [
            '[data-testid="play-toggle-btn"]',
            '[data-testid="rewind-btn"]',
            '[data-testid="undo-btn"]',
            '[data-testid="redo-btn"]',
            '[data-testid="tap-tempo-btn"]',
            '[data-testid="half-time-toggle"]',
            '[data-testid="count-in-toggle"]',
            '[data-testid="metronome-toggle"]',
            '[data-testid="playback-mode-toggle"]',
            '[data-testid="add-section-btn"]',
            '[data-testid="export-mid-btn"]',
            '[data-testid="export-drums-mid-btn"]',
            '[data-testid="export-bass-mid-btn"]',
            '[data-testid="export-keys-mid-btn"]',
            '[data-testid="load-audio-loop-btn"]',
            '[data-testid="auto-fill-toggle"]',
            '[data-testid="drawer-tab-drums"]',
            '[data-testid="drawer-tab-dna"]',
            '[data-testid="drawer-tab-stems"]',
            '[data-testid="drawer-tab-projects"]',
            '[data-testid="drawer-tab-fx"]',
            '[data-testid="open-fx-btn"]',
            '[data-testid="save-stem-drums-btn"]',
          ];
          return sels.map((sel) => {
            const el = document.querySelector(sel);
            const rect = el ? el.getBoundingClientRect() : null;
            return { sel, height: rect ? Math.round(rect.height) : 0 };
          });
        });
        console.log(`[AUDIT][iPad] Primary touch targets:`, JSON.stringify(targets));
        for (const t of targets) {
          if (t.height < 44) failures.push(`iPad touch target < 44px: ${t.sel} (${t.height}px)`);
        }
      }

      // 3. Play / Stop + Rewind
      const playBtn = page.locator('[data-testid="play-toggle-btn"]');
      const initialLabel = (await playBtn.innerText()).trim();
      await playBtn.click();
      await page.waitForTimeout(250);
      const playingLabel = (await playBtn.innerText()).trim();
      await page.locator('[data-testid="rewind-btn"]').click();
      await page.waitForTimeout(80);
      const barBeatAfterRewind = (await page.locator('[data-testid="bar-beat-readout"]').innerText()).trim();
      await playBtn.click();
      await page.waitForTimeout(150);
      const stoppedLabel = (await playBtn.innerText()).trim();
      console.log(
        `[AUDIT][${vp.name}] Play toggle: ${initialLabel} -> ${playingLabel} -> ${stoppedLabel}, rewind readout=${barBeatAfterRewind}`
      );
      if (!playingLabel.includes('STOP') || !stoppedLabel.includes('PLAY')) {
        failures.push(`${vp.name} play toggle failed: ${initialLabel} -> ${playingLabel} -> ${stoppedLabel}`);
      }

      // 4. Drawer Tab: Chords & DNA (+ Editable Chord Quick Paste & Undo/Redo)
      await page.locator('[data-testid="drawer-tab-dna"]').click();
      await page.waitForTimeout(150);
      const presetVisible = await page.locator('[data-testid="preset-mars-loner"]').isVisible();
      const patchBarVisible = await page.locator('[data-testid="relocated-patch-bar"]').isVisible();
      const bassPatchVisible = await page.locator('[data-testid="bass-patch-select"]').isVisible();
      const keysPatchVisible = await page.locator('[data-testid="keys-patch-select"]').isVisible();
      const saveBassVisible = await page.locator('[data-testid="save-stem-bass-btn"]').isVisible();
      const saveKeysVisible = await page.locator('[data-testid="save-stem-keys-btn"]').isVisible();
      console.log(
        `[AUDIT][${vp.name}] DNA tab preset-mars-loner=${presetVisible}, relocatedPatchBar=${patchBarVisible} (bass=${bassPatchVisible}, keys=${keysPatchVisible}, saveBass=${saveBassVisible}, saveKeys=${saveKeysVisible})`
      );
      if (!presetVisible) failures.push(`${vp.name} preset-mars-loner not visible in DNA tab`);
      if (!patchBarVisible || !bassPatchVisible || !keysPatchVisible || !saveBassVisible || !saveKeysVisible) {
        failures.push(`${vp.name} relocated patch selector or save stem controls missing in DNA tab`);
      }

      // Quick Paste chord line
      await page.locator('[data-testid="chord-paste-input"]').fill('| Cmaj7 | Am7 | Fmaj7 | G6 |');
      await page.locator('[data-testid="chord-paste-apply-btn"]').click();
      await page.waitForTimeout(120);
      const chip0 = (await page.locator('[data-testid="chord-chip-0"]').innerText()).replace(/\s+/g, ' ');
      const chip1 = (await page.locator('[data-testid="chord-chip-1"]').innerText()).replace(/\s+/g, ' ');
      const chip2 = (await page.locator('[data-testid="chord-chip-2"]').innerText()).replace(/\s+/g, ' ');
      const chip3 = (await page.locator('[data-testid="chord-chip-3"]').innerText()).replace(/\s+/g, ' ');
      console.log(`[AUDIT][${vp.name}] Chord paste chips: [${chip0}, ${chip1}, ${chip2}, ${chip3}]`);
      if (
        !chip0.includes('Cmaj7') ||
        !chip1.includes('Am7') ||
        !chip2.includes('Fmaj7') ||
        !chip3.includes('G6')
      ) {
        failures.push(`${vp.name} chord quick paste did not update chips`);
      }

      // Undo & Redo buttons
      const undoBtn = page.locator('[data-testid="undo-btn"]');
      const redoBtn = page.locator('[data-testid="redo-btn"]');
      const undoEnabled = !(await undoBtn.isDisabled());
      await undoBtn.click();
      await page.waitForTimeout(100);
      const redoEnabled = !(await redoBtn.isDisabled());
      await redoBtn.click();
      await page.waitForTimeout(100);
      console.log(`[AUDIT][${vp.name}] Undo/Redo: undoEnabled=${undoEnabled}, redoEnabled=${redoEnabled}`);
      if (!undoEnabled || !redoEnabled) {
        failures.push(`${vp.name} Undo/Redo failed: undo=${undoEnabled}, redo=${redoEnabled}`);
      }

      // SectionBar: add section, switch, toggle playback mode
      const secBarVisible = await page.locator('[data-testid="section-bar"]').isVisible();
      const secBefore = await page.locator('[data-testid^="section-chip-"]').count();
      await page.locator('[data-testid="add-section-btn"]').click();
      await page.waitForTimeout(100);
      const secAfter = await page.locator('[data-testid^="section-chip-"]').count();
      await page.locator('[data-testid="section-delete-btn"]').click();
      await page.waitForTimeout(100);
      const modeToggle = page.locator('[data-testid="playback-mode-toggle"]');
      const modeInit = await modeToggle.getAttribute('aria-pressed');
      await modeToggle.click();
      await page.waitForTimeout(80);
      const modeLoop = await modeToggle.getAttribute('aria-pressed');
      await modeToggle.click();
      await page.waitForTimeout(80);
      const modeBackToSong = await modeToggle.getAttribute('aria-pressed');
      console.log(`[AUDIT][${vp.name}] SectionBar visible=${secBarVisible}, count ${secBefore}->${secAfter}, mode ${modeInit}->${modeLoop}->${modeBackToSong}`);
      if (!secBarVisible || secAfter !== secBefore + 1 || modeInit !== 'true' || modeLoop !== 'false' || modeBackToSong !== 'true') {
        failures.push(`${vp.name} SectionBar / playback-mode-toggle check failed`);
      }

      // Count-In, Metronome, Tap Tempo toggles
      const countInBtn = page.locator('[data-testid="count-in-toggle"]');
      await countInBtn.click();
      const countInPressed = await countInBtn.getAttribute('aria-pressed');
      await countInBtn.click();
      const metBtn = page.locator('[data-testid="metronome-toggle"]');
      await metBtn.click();
      const metPressed = await metBtn.getAttribute('aria-pressed');
      await metBtn.click();
      const tapBtn = page.locator('[data-testid="tap-tempo-btn"]');
      const tapVisible = await tapBtn.isVisible();
      console.log(`[AUDIT][${vp.name}] Live helpers: countIn=${countInPressed}, metro=${metPressed}, tapVisible=${tapVisible}`);
      if (countInPressed !== 'true' || metPressed !== 'true' || !tapVisible) {
        failures.push(`${vp.name} Count-In/Metronome/Tap Tempo check failed`);
      }

      await checkOverflow(page, vp.name, 'DNA tab', failures);
      if (vp.name === 'iPad') {
        const h = await page.locator('[data-testid="preset-mars-loner"]').evaluate((e) => Math.round(e.getBoundingClientRect().height));
        console.log(`[AUDIT][iPad] preset-mars-loner height=${h}px`);
        if (h < 44) failures.push(`iPad preset-mars-loner height ${h}px < 44px`);
      }

      // 5. Drawer Tab: Projects (Save -> List -> Delete in IndexedDB)
      await page.locator('[data-testid="drawer-tab-projects"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="project-name-input"]').fill('Audit Project');
      await page.locator('[data-testid="save-project-btn"]').click();
      await page.waitForTimeout(250);
      const projSavedCount = await page.locator('[data-testid="project-item"]').count();
      console.log(`[AUDIT][${vp.name}] Projects saved count=${projSavedCount}`);
      if (projSavedCount < 1) failures.push(`${vp.name} failed to save project in IndexedDB`);
      await page.locator('[data-testid="delete-project-btn"]').first().click();
      await page.waitForTimeout(250);
      const projAfterDelete = await page.locator('[data-testid="project-item"]').count();
      console.log(`[AUDIT][${vp.name}] Projects count after delete=${projAfterDelete}`);
      if (projAfterDelete !== projSavedCount - 1) {
        failures.push(`${vp.name} project delete failed: ${projSavedCount} -> ${projAfterDelete}`);
      }
      await checkOverflow(page, vp.name, 'Projects tab', failures);

      // 5b. Drawer Tab: Stems (Save -> List -> Load/Mix -> Delete)
      await page.locator('[data-testid="drawer-tab-stems"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="stem-name-input"]').fill('Audit Drum Stem');
      await page.locator('[data-testid="panel-save-drums-btn"]').click();
      await page.waitForTimeout(250);
      const savedCount = await page.locator('[data-testid="stem-item"]').count();
      console.log(`[AUDIT][${vp.name}] Stems saved count=${savedCount}`);
      if (savedCount < 1) failures.push(`${vp.name} failed to save stem in IndexedDB`);
      await page.locator('[data-testid="load-stem-btn"]').first().click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="delete-stem-btn"]').first().click();
      await page.waitForTimeout(250);
      const afterDeleteCount = await page.locator('[data-testid="stem-item"]').count();
      console.log(`[AUDIT][${vp.name}] Stems count after delete=${afterDeleteCount}`);
      if (afterDeleteCount !== savedCount - 1) {
        failures.push(`${vp.name} stem delete failed: before=${savedCount}, after=${afterDeleteCount}`);
      }
      await checkOverflow(page, vp.name, 'Stems tab', failures);

      // 6. Drawer Tab: FX / SF2 (RotaryDials tap popover + Groove Feel switch + Humanize slider + load-sf2-btn)
      await page.locator('[data-testid="drawer-tab-fx"]').click();
      await page.waitForTimeout(150);
      await page.locator('[data-testid="feel-tight"]').click();
      const tightPressed = await page.locator('[data-testid="feel-tight"]').getAttribute('aria-pressed');
      await page.locator('[data-testid="feel-neo-soul"]').click();
      const neoPressed = await page.locator('[data-testid="feel-neo-soul"]').getAttribute('aria-pressed');
      await page.locator('[data-testid="feel-laid-back-68"]').click();

      // Verify 3 RotaryDials visible & tap Humanize dial to open numeric -/+ popover
      const grooveDialVisible = await page.locator('[data-testid="dial-groove-feel"]').isVisible();
      const swingDialVisible = await page.locator('[data-testid="dial-swing"]').isVisible();
      const humDialVisible = await page.locator('[data-testid="dial-humanize"]').isVisible();
      await page.locator('[data-testid="dial-humanize"]').click();
      await page.waitForTimeout(100);
      const popoverVisible = await page.locator('[data-testid="popover-humanize"]').isVisible();
      const humBeforeInc = (await page.locator('[data-testid="humanize-readout"]').innerText()).trim();
      await page.locator('[data-testid="dial-humanize-inc"]').click();
      await page.waitForTimeout(80);
      const humAfterInc = (await page.locator('[data-testid="humanize-readout"]').innerText()).trim();
      const humSlider = page.locator('[data-testid="humanize-slider"]');
      await humSlider.fill('72');
      await humSlider.dispatchEvent('input');
      const humReadout = (await page.locator('[data-testid="humanize-readout"]').innerText()).trim();
      if (vp.name === 'iPad') {
        const dialTargets = await page.evaluate(() =>
          [
            '[data-testid="dial-humanize-dec"]',
            '[data-testid="dial-humanize-inc"]',
            '[data-testid="dial-humanize-done"]',
          ].map((sel) => {
            const r = document.querySelector(sel)?.getBoundingClientRect();
            return { sel, height: r ? Math.round(r.height) : 0 };
          })
        );
        console.log(`[AUDIT][iPad] RotaryDial popover targets:`, JSON.stringify(dialTargets));
        for (const t of dialTargets) {
          if (t.height < 44) failures.push(`iPad RotaryDial target < 44px: ${t.sel} (${t.height}px)`);
        }
      }
      await page.locator('[data-testid="dial-humanize-done"]').click();
      await page.waitForTimeout(80);

      const sf2Visible = await page.locator('[data-testid="load-sf2-btn"]').isVisible();
      const sf2DrumsVisible = await page.locator('[data-testid="load-sf2-drums-btn"]').isVisible();
      const sf2BassVisible = await page.locator('[data-testid="load-sf2-bass-btn"]').isVisible();
      const sf2KeysVisible = await page.locator('[data-testid="load-sf2-keys-btn"]').isVisible();
      const sf2PreviewAllVisible = await Promise.all(
        ['drums', 'bass', 'keys', 'master'].map((slot) =>
          page.locator(`[data-testid="sf2-preview-${slot}"]`).isVisible()
        )
      );
      const sf2PresetAllVisible = await Promise.all(
        ['drums', 'bass', 'keys', 'master'].map((slot) =>
          page.locator(`[data-testid="sf2-preset-select-${slot}"]`).isVisible()
        )
      );
      const sf2RamText = (await page.locator('[data-testid="sf2-total-ram"]').innerText()).trim();
      const headerRamText = (await page.locator('[data-testid="open-fx-btn"]').innerText()).trim();
      console.log(
        `[AUDIT][${vp.name}] FX tab dials=[groove:${grooveDialVisible}, swing:${swingDialVisible}, hum:${humDialVisible}], popover=${popoverVisible} (${humBeforeInc}->${humAfterInc}->${humReadout}), feel tight=${tightPressed}, neo=${neoPressed}, sf2=[master:${sf2Visible}, drums:${sf2DrumsVisible}, bass:${sf2BassVisible}, keys:${sf2KeysVisible}], previews=${JSON.stringify(sf2PreviewAllVisible)}, presetSelects=${JSON.stringify(sf2PresetAllVisible)}, ram="${sf2RamText}", header="${headerRamText}"`
      );
      if (
        !grooveDialVisible ||
        !swingDialVisible ||
        !humDialVisible ||
        !popoverVisible ||
        humBeforeInc === humAfterInc ||
        tightPressed !== 'true' ||
        neoPressed !== 'true' ||
        humReadout !== '72%' ||
        !sf2Visible ||
        !sf2DrumsVisible ||
        !sf2BassVisible ||
        !sf2KeysVisible ||
        !sf2PreviewAllVisible.every(Boolean) ||
        !sf2PresetAllVisible.every(Boolean) ||
        !sf2RamText.includes('Total SF2:') ||
        !headerRamText.includes('SF2 RAM:')
      ) {
        failures.push(`${vp.name} FX tab / RotaryDial / SF2 preview & preset checks failed`);
      }

      // TASK-006: Verify selecting a fake .7z archive triggers sf2-upload-error warning banner
      const firstSf2Input = page.locator('input[type="file"][accept=".sf2,.sf3"]').first();
      await firstSf2Input.setInputFiles({
        name: 'CustomDrumKit.7z',
        mimeType: 'application/x-7z-compressed',
        buffer: Buffer.from('fake-7z-archive'),
      });
      await page.waitForTimeout(100);
      const archiveErrVisible = await page.locator('[data-testid="sf2-upload-error"]').isVisible();
      const archiveErrText = archiveErrVisible
        ? (await page.locator('[data-testid="sf2-upload-error"]').innerText()).trim()
        : '';
      console.log(
        `[AUDIT][${vp.name}] Archive .7z guard: visible=${archiveErrVisible}, text="${archiveErrText}"`
      );
      if (!archiveErrVisible || !archiveErrText.includes('.7z')) {
        failures.push(`${vp.name} .7z archive upload warning did not appear cleanly`);
      }
      await checkOverflow(page, vp.name, 'FX tab', failures);
      if (vp.name === 'iPad') {
        const fxTargets = await page.evaluate(() =>
          [
            '[data-testid="load-sf2-btn"]',
            '[data-testid="load-sf2-drums-btn"]',
            '[data-testid="load-sf2-bass-btn"]',
            '[data-testid="load-sf2-keys-btn"]',
            '[data-testid="sf2-preview-drums"]',
            '[data-testid="sf2-preview-bass"]',
            '[data-testid="sf2-preview-keys"]',
            '[data-testid="sf2-preview-master"]',
            '[data-testid="sf2-preset-select-drums"]',
            '[data-testid="sf2-preset-select-bass"]',
            '[data-testid="sf2-preset-select-keys"]',
            '[data-testid="sf2-preset-select-master"]',
            '[data-testid="feel-neo-soul"]',
          ].map((sel) => {
            const r = document.querySelector(sel)?.getBoundingClientRect();
            return { sel, height: r ? Math.round(r.height) : 0 };
          })
        );
        console.log(`[AUDIT][iPad] FX touch targets:`, JSON.stringify(fxTargets));
        for (const t of fxTargets) {
          if (t.height < 44) failures.push(`iPad FX touch target < 44px: ${t.sel} (${t.height}px)`);
        }
      }

      // Return to Drum Editor tab
      await page.locator('[data-testid="drawer-tab-drums"]').click();
      await page.waitForTimeout(120);

      // 7. Per-track drums.mid export (6/8)
      const [drumsDl68] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-drums-mid-btn"]').click(),
      ]);
      const drumsBytes68 = new Uint8Array(fs.readFileSync(await drumsDl68.path()));
      const drumsMthd68 = containsBytes(drumsBytes68.slice(0, 4), [0x4d, 0x54, 0x68, 0x64]);
      const drumsNtrks68 = getTrackCount(drumsBytes68);
      const drumsSig68 = containsBytes(drumsBytes68, [0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08]);
      const drumsCh68 = parseNoteOnChannels(drumsBytes68);
      console.log(
        `[AUDIT][${vp.name}] Export 6/8 drums.mid: ${drumsDl68.suggestedFilename()} (${drumsBytes68.length} bytes, MThd=${drumsMthd68}, ntrks=${drumsNtrks68}, Sig68=${drumsSig68}, ch=${JSON.stringify(drumsCh68)})`
      );
      if (
        !drumsDl68.suggestedFilename().includes('drums-6-8') ||
        !drumsMthd68 ||
        drumsNtrks68 !== 2 ||
        !drumsSig68 ||
        JSON.stringify(drumsCh68) !== '[9]'
      ) {
        failures.push(`${vp.name} invalid 6/8 drums.mid export`);
      }

      // 8. Full .MID All export (6/8)
      const [download68] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-mid-btn"]').click(),
      ]);
      const bytes68 = new Uint8Array(fs.readFileSync(await download68.path()));
      const hasMthd68 = containsBytes(bytes68.slice(0, 4), [0x4d, 0x54, 0x68, 0x64]);
      const ntrks68 = getTrackCount(bytes68);
      const hasSig68 = containsBytes(bytes68, [0xff, 0x58, 0x04, 0x06, 0x03, 0x18, 0x08]);
      console.log(
        `[AUDIT][${vp.name}] Export 6/8 full MIDI: ${download68.suggestedFilename()} (${bytes68.length} bytes, MThd=${hasMthd68}, ntrks=${ntrks68}, Sig68=${hasSig68})`
      );
      if (!download68.suggestedFilename().endsWith('.mid') || !hasMthd68 || ntrks68 !== 4 || !hasSig68) {
        failures.push(`${vp.name} invalid 6/8 full MIDI export`);
      }

      // 9. Toggle to 4/4 -> 16 steps + 0px overflow + 4/4 full & drums MIDI export
      await page.locator('[data-testid="sig-44"]').click();
      await page.waitForTimeout(200);
      const steps44 = await page.getAttribute('[data-testid="drum-matrix"]', 'data-steps');
      console.log(`[AUDIT][${vp.name}] 4/4 drum matrix steps: ${steps44}`);
      if (steps44 !== '16') failures.push(`${vp.name} expected 16 steps in 4/4, got ${steps44}`);
      await checkOverflow(page, vp.name, '4/4 mode', failures);

      const [drumsDl44] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-drums-mid-btn"]').click(),
      ]);
      const drumsBytes44 = new Uint8Array(fs.readFileSync(await drumsDl44.path()));
      const drumsNtrks44 = getTrackCount(drumsBytes44);
      const drumsSig44 = containsBytes(drumsBytes44, [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]);
      console.log(
        `[AUDIT][${vp.name}] Export 4/4 drums.mid: ${drumsDl44.suggestedFilename()} (${drumsBytes44.length} bytes, ntrks=${drumsNtrks44}, Sig44=${drumsSig44})`
      );
      if (drumsNtrks44 !== 2 || !drumsSig44) {
        failures.push(`${vp.name} invalid 4/4 drums.mid export`);
      }

      const [download44] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-mid-btn"]').click(),
      ]);
      const bytes44 = new Uint8Array(fs.readFileSync(await download44.path()));
      const hasSig44 = containsBytes(bytes44, [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]);
      console.log(
        `[AUDIT][${vp.name}] Export 4/4 full MIDI: ${download44.suggestedFilename()} (${bytes44.length} bytes, Sig44=${hasSig44})`
      );
      if (!hasSig44) failures.push(`${vp.name} invalid 4/4 full MIDI export`);

      // 10. Console, page, and HTTP errors
      console.log(
        `[AUDIT][${vp.name}] consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}, httpErrors=${httpErrors.length}`
      );
      if (consoleErrors.length > 0) failures.push(`${vp.name} console errors: ${consoleErrors.join(' | ')}`);
      if (pageErrors.length > 0) failures.push(`${vp.name} page errors: ${pageErrors.join(' | ')}`);
      if (httpErrors.length > 0) failures.push(`${vp.name} HTTP >=400 errors: ${httpErrors.join(' | ')}`);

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
