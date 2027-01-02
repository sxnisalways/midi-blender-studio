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

const FEEL_IDS = [
  'indie-chill',
  'dream-pop',
  'slow-68',
  'acoustic-pop',
  'indie-groove',
  'pop-rock-chorus',
];

const BASS_STYLE_IDS = [
  'root-steady',
  'indie-bounce',
  'walking-link',
  'pick-drive',
  'ballad-sustain',
  'whal-sway',
  'indie-funk',
  'slow-68-pulse',
];

const KEYS_STYLE_IDS = [
  'pad-sustain',
  'rhythm-chop',
  'arpeggio',
  'ballad-2hand',
  'indie-ep-comp',
  'dream-sparkle',
  'acoustic-strum',
  'chorus-lush',
  'ballad-accomp',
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

      // 1. Zero horizontal overflow & 4 track rows visible
      await checkOverflow(page, vp.name, 'initial 3-zone UI', failures);

      for (const rowTestId of [
        'track-row-drums',
        'track-row-bass',
        'track-row-keys',
        'track-row-audioLoop',
      ]) {
        const visible = await page.locator(`[data-testid="${rowTestId}"]`).isVisible();
        console.log(`[AUDIT][${vp.name}] ${rowTestId} visible=${visible}`);
        if (!visible) failures.push(`${vp.name} missing visible ${rowTestId}`);
      }

      // 2. Song Mode default + continuous timeline labels
      const defaultModePressed = await page.locator('[data-testid="playback-mode-toggle"]').getAttribute('aria-pressed');
      const secLabel0 = (await page.locator('[data-testid="timeline-section-label-0"]').innerText()).trim();
      const secLabel1 = (await page.locator('[data-testid="timeline-section-label-1"]').innerText()).trim();
      const secLabel2 = (await page.locator('[data-testid="timeline-section-label-2"]').innerText()).trim();
      console.log(
        `[AUDIT][${vp.name}] Song Mode=${defaultModePressed}, sections=[${secLabel0} | ${secLabel1} | ${secLabel2}]`
      );
      if (defaultModePressed !== 'true') failures.push(`${vp.name} expected default playbackMode='song'`);
      if (!secLabel0.includes('Intro') || !secLabel1.includes('Verse') || !secLabel2.includes('Chorus')) {
        failures.push(`${vp.name} missing continuous Intro/Verse/Chorus section labels`);
      }

      // 3. Inline ChordEditor visible without opening any tab
      const chordChipVisible = await page.locator('[data-testid="chord-chip-0"]').isVisible();
      console.log(`[AUDIT][${vp.name}] Inline chord-chip-0 visible=${chordChipVisible}`);
      if (!chordChipVisible) failures.push(`${vp.name} inline ChordEditor not visible`);

      // 3a. TASK-012: Verify chord-passing-btn >= 44px, inserts split-bar passing chords, and Undo reverts cleanly
      const passingBtn = page.locator('[data-testid="chord-passing-btn"]');
      const passingBox = await passingBtn.boundingBox();
      if (!(await passingBtn.isVisible()) || !passingBox || passingBox.height < 44) {
        failures.push(`${vp.name} chord-passing-btn invalid (h=${passingBox?.height})`);
      }
      await page.locator('[data-testid="chord-paste-input"]').fill('C | Am | F | G');
      await page.locator('[data-testid="chord-paste-apply-btn"]').click();
      await page.waitForTimeout(80);
      const beforePassing = (await page.locator('[data-testid="chord-chip-0"]').innerText()).replace(/\s+/g, ' ').trim();
      await passingBtn.click();
      await page.waitForTimeout(100);
      const afterPassing = (await page.locator('[data-testid="chord-chip-0"]').innerText()).replace(/\s+/g, ' ').trim();
      console.log(`[AUDIT][${vp.name}] Passing chords: "${beforePassing}" -> "${afterPassing}"`);
      if (!afterPassing.includes('|') || afterPassing === beforePassing) {
        failures.push(`${vp.name} chord-passing-btn did not insert passing split-bar chord (got "${afterPassing}")`);
      }
      await page.locator('[data-testid="undo-btn"]').click();
      await page.waitForTimeout(100);
      const afterUndo = (await page.locator('[data-testid="chord-chip-0"]').innerText()).replace(/\s+/g, ' ').trim();
      console.log(`[AUDIT][${vp.name}] After Undo chord-chip-0="${afterUndo}"`);
      if (afterUndo !== beforePassing) {
        failures.push(`${vp.name} undo-btn did not revert passing chords (expected "${beforePassing}", got "${afterUndo}")`);
      }

      // 3b. TASK-010: Quick Paste split-bar progression & verify ChordEditor split/slash/quality controls >= 44px
      await page.locator('[data-testid="chord-paste-input"]').fill('G D/F# | Em7 D | C Bm | Am D');
      await page.locator('[data-testid="chord-paste-apply-btn"]').click();
      await page.waitForTimeout(100);
      const chip0Text = (await page.locator('[data-testid="chord-chip-0"]').innerText()).replace(/\s+/g, ' ').trim();
      console.log(`[AUDIT][${vp.name}] After Quick Paste chord-chip-0="${chip0Text}"`);
      if (!chip0Text.includes('G') || !chip0Text.includes('D/F#')) {
        failures.push(`${vp.name} expected Bar 1 split chip to contain G and D/F#, got "${chip0Text}"`);
      }

      await page.locator('[data-testid="chord-chip-0"]').click();
      await page.waitForTimeout(100);
      for (const id of ['chord-split-toggle', 'chord-half-0-btn', 'chord-half-1-btn', 'chord-quality-select', 'chord-bass-select']) {
        const loc = page.locator(`[data-testid="${id}"]`);
        const vis = await loc.isVisible();
        const box = await loc.boundingBox();
        if (!vis || !box || box.height < 44) {
          failures.push(`${vp.name} ${id} invalid (vis=${vis}, h=${box?.height})`);
        }
      }
      console.log(`[AUDIT][${vp.name}] Split-bar toggle, half tabs, quality select, and slash bass select visible & >=44px`);
      await page.locator('[data-testid="chord-chip-0"]').click(); // close popover
      await checkOverflow(page, vp.name, 'after split-bar paste', failures);

      // 4. Drums Board: 6 Thai Indie Feel cards, RIM label, per-lane mute toggle >= 44px
      const activeTitleDrums = (await page.locator('[data-testid="active-board-title"]').innerText()).trim();
      console.log(`[AUDIT][${vp.name}] Default board title: ${activeTitleDrums}`);
      if (activeTitleDrums !== 'Drums Board') {
        failures.push(`${vp.name} expected default board 'Drums Board', got '${activeTitleDrums}'`);
      }

      for (const feelId of FEEL_IDS) {
        const btn = page.locator(`[data-testid="feel-card-${feelId}"]`);
        const vis = await btn.isVisible();
        const box = await btn.boundingBox();
        if (!vis || !box || box.height < 44) {
          failures.push(`${vp.name} feel-card-${feelId} invalid (vis=${vis}, h=${box?.height})`);
        }
      }
      console.log(`[AUDIT][${vp.name}] All 6 Thai Indie Feel cards visible & >=44px`);

      const rimRowText = await page.locator('[data-testid="drum-lane-row-perc"]').innerText();
      if (!rimRowText.includes('RIM')) {
        failures.push(`${vp.name} expected RIM label on 5th drum lane, got '${rimRowText}'`);
      }

      const percMuteBtn = page.locator('[data-testid="drum-lane-mute-perc"]');
      const percMuteBox = await percMuteBtn.boundingBox();
      console.log(`[AUDIT][${vp.name}] drum-lane-mute-perc size=${percMuteBox?.width}x${percMuteBox?.height}`);
      if (!percMuteBox || percMuteBox.height < 44 || percMuteBox.width < 44) {
        failures.push(`${vp.name} drum-lane-mute-perc below 44px touch target`);
      }
      await percMuteBtn.click();
      await page.waitForTimeout(80);
      const mutedAttr = await page.locator('[data-testid="drum-lane-row-perc"]').getAttribute('data-muted');
      if (mutedAttr !== 'true') {
        failures.push(`${vp.name} expected drum-lane-row-perc data-muted='true' after click`);
      }
      await percMuteBtn.click(); // unmute

      // 5. Switch to Bass Board by clicking Bass track header
      await page.locator('[data-testid="track-row-bass"] button').first().click();
      await page.waitForTimeout(100);
      const activeTitleBass = (await page.locator('[data-testid="active-board-title"]').innerText()).trim();
      const bassBoardVisible = await page.locator('[data-testid="bass-board"]').isVisible();
      console.log(`[AUDIT][${vp.name}] Clicked Bass -> board='${activeTitleBass}' visible=${bassBoardVisible}`);
      if (activeTitleBass !== 'Bass Board' || !bassBoardVisible) {
        failures.push(`${vp.name} Bass Board did not open on track click`);
      }
      for (const bsId of BASS_STYLE_IDS) {
        const box = await page.locator(`[data-testid="bass-style-${bsId}"]`).boundingBox();
        if (!box || box.height < 44) {
          failures.push(`${vp.name} bass-style-${bsId} height < 44px (${box?.height})`);
        }
      }
      console.log(`[AUDIT][${vp.name}] All 8 Bass Style cards visible & >=44px`);

      const lockKickBtn = page.locator('[data-testid="bass-lock-kick-toggle"]');
      const lockKickBox = await lockKickBtn.boundingBox();
      if (!lockKickBox || lockKickBox.height < 44) {
        failures.push(`${vp.name} bass-lock-kick-toggle height < 44px (${lockKickBox?.height})`);
      }
      await lockKickBtn.click();
      await page.waitForTimeout(60);
      const lockPressed = await lockKickBtn.getAttribute('aria-pressed');
      if (lockPressed !== 'true') {
        failures.push(`${vp.name} bass-lock-kick-toggle did not toggle to true`);
      }
      await lockKickBtn.click();

      const bassStep0 = page.locator('[data-testid="bass-step-0"]');
      const bassStep0Box = await bassStep0.boundingBox();
      if (!bassStep0Box || bassStep0Box.height < 44) {
        failures.push(`${vp.name} bass-step-0 height < 44px (${bassStep0Box?.height})`);
      }
      await bassStep0.click();
      await page.waitForTimeout(50);
      await page.locator('[data-testid="bass-rhythm-reset-btn"]').click();
      console.log(`[AUDIT][${vp.name}] Bass Lock-to-Kick & Rhythm Strip verified`);
      await checkOverflow(page, vp.name, 'Bass Board', failures);

      // 6. Switch to Keys Board -> 8 Styles, Rhythm Strip, Smart Chords + Piano Keys live audition
      await page.locator('[data-testid="track-row-keys"] button').first().click();
      await page.waitForTimeout(100);
      const activeTitleKeys = (await page.locator('[data-testid="active-board-title"]').innerText()).trim();
      const keysBoardVisible = await page.locator('[data-testid="keys-board"]').isVisible();
      console.log(`[AUDIT][${vp.name}] Clicked Keys -> board='${activeTitleKeys}' visible=${keysBoardVisible}`);
      if (activeTitleKeys !== 'Keys Board' || !keysBoardVisible) {
        failures.push(`${vp.name} Keys Board did not open on track click`);
      }

      for (const ksId of KEYS_STYLE_IDS) {
        const box = await page.locator(`[data-testid="keys-style-${ksId}"]`).boundingBox();
        if (!box || box.height < 44) {
          failures.push(`${vp.name} keys-style-${ksId} height < 44px (${box?.height})`);
        }
      }
      console.log(`[AUDIT][${vp.name}] All 9 Keys Style cards (incl. ballad-accomp) visible & >=44px`);

      for (const id of ['keys-tension-clean', 'keys-tension-warm', 'keys-tension-lush', 'keys-auto-fill-toggle']) {
        const loc = page.locator(`[data-testid="${id}"]`);
        const vis = await loc.isVisible();
        const box = await loc.boundingBox();
        if (!vis || !box || box.height < 44) {
          failures.push(`${vp.name} ${id} invalid (vis=${vis}, h=${box?.height})`);
        }
      }
      console.log(`[AUDIT][${vp.name}] Keys tension color (clean/warm/lush) & Auto Piano Fill toggle visible & >=44px`);

      const keysStep0 = page.locator('[data-testid="keys-step-0"]');
      const keysStep0Box = await keysStep0.boundingBox();
      if (!keysStep0Box || keysStep0Box.height < 44) {
        failures.push(`${vp.name} keys-step-0 height < 44px (${keysStep0Box?.height})`);
      }
      await keysStep0.click();
      await page.waitForTimeout(50);
      await page.locator('[data-testid="keys-rhythm-reset-btn"]').click();

      // Tap Smart Chord pad & verify touch-action: none
      const chordPad0 = page.locator('[data-testid="smart-chord-pad-sec-0"]');
      const chordPadTouchAction = await chordPad0.evaluate((el) => getComputedStyle(el).touchAction);
      if (chordPadTouchAction !== 'none') {
        failures.push(`${vp.name} smart-chord-pad-sec-0 expected touch-action: none, got '${chordPadTouchAction}'`);
      }
      await chordPad0.dispatchEvent('pointerdown');
      await page.waitForTimeout(80);

      // Switch to Piano Keys mode & press C4 (MIDI 60) + verify touch-action: none
      await page.locator('[data-testid="keys-mode-piano"]').click();
      await page.waitForTimeout(100);
      const pianoVisible = await page.locator('[data-testid="piano-keyboard"]').isVisible();
      console.log(`[AUDIT][${vp.name}] Piano Keys mode visible=${pianoVisible}`);
      if (!pianoVisible) failures.push(`${vp.name} Piano Keys keyboard not visible`);
      const pianoKey60 = page.locator('[data-testid="piano-key-60"]');
      const keyTouchAction = await pianoKey60.evaluate((el) => getComputedStyle(el).touchAction);
      if (keyTouchAction !== 'none') {
        failures.push(`${vp.name} piano-key-60 expected touch-action: none, got '${keyTouchAction}'`);
      }
      await pianoKey60.dispatchEvent('pointerdown');
      await page.waitForTimeout(80);
      console.log(`[AUDIT][${vp.name}] Smart Chord pad & Piano Key touch-action: none verified`);
      await checkOverflow(page, vp.name, 'Keys Board Piano', failures);

      // 7. Switch to Audio Loop board
      await page.locator('[data-testid="track-row-audioLoop"] button').first().click();
      await page.waitForTimeout(80);
      const audioBoardVisible = await page.locator('[data-testid="audio-loop-board"]').isVisible();
      if (!audioBoardVisible) failures.push(`${vp.name} Audio Loop board not visible`);

      // Switch back to Drums
      await page.locator('[data-testid="track-row-drums"] button').first().click();
      await page.waitForTimeout(80);

      // 8. Top bar Utility Modals: Projects -> Stems -> SF2/FX (.7z warning check)
      await page.locator('[data-testid="open-projects-btn"]').click();
      await page.waitForTimeout(100);
      const projModalVis = await page.locator('[data-testid="utility-modal-projects"]').isVisible();
      if (!projModalVis) failures.push(`${vp.name} Projects modal did not open`);

      await page.locator('[data-testid="modal-tab-stems"]').click();
      await page.waitForTimeout(100);
      const stemsModalVis = await page.locator('[data-testid="utility-modal-stems"]').isVisible();
      if (!stemsModalVis) failures.push(`${vp.name} Stems modal did not open`);

      await page.locator('[data-testid="modal-tab-fx"]').click();
      await page.waitForTimeout(100);
      const fxModalVis = await page.locator('[data-testid="utility-modal-fx"]').isVisible();
      if (!fxModalVis) failures.push(`${vp.name} SF2/FX modal did not open`);

      // Verify .7z archive guard warning
      const tmp7z = `/tmp/fake-kit-${vp.name}.7z`;
      fs.writeFileSync(tmp7z, Buffer.from('not-a-sf2'));
      await page.locator('[data-testid="utility-modal-fx"] input[type="file"]').first().setInputFiles(tmp7z);
      await page.waitForTimeout(150);
      const errBannerVis = await page.locator('[data-testid="sf2-upload-error"]').isVisible();
      const errBannerTxt = errBannerVis
        ? (await page.locator('[data-testid="sf2-upload-error"]').innerText()).trim()
        : '';
      console.log(`[AUDIT][${vp.name}] .7z warning visible=${errBannerVis}, text="${errBannerTxt}"`);
      if (!errBannerVis || !errBannerTxt.toLowerCase().includes('extract')) {
        failures.push(`${vp.name} .7z archive warning banner missing or invalid`);
      }

      // Verify all 4 SF2 slots render with >= 44px touch targets and Master helper note
      const sf2Slots = [
        { slot: 'drums', loadId: 'load-sf2-drums-btn' },
        { slot: 'bass', loadId: 'load-sf2-bass-btn' },
        { slot: 'keys', loadId: 'load-sf2-keys-btn' },
        { slot: 'master', loadId: 'load-sf2-btn' },
      ];
      for (const s of sf2Slots) {
        for (const testId of [s.loadId, `sf2-preview-${s.slot}`, `sf2-preset-select-${s.slot}`]) {
          const el = page.locator(`[data-testid="${testId}"]`);
          const box = await el.boundingBox();
          if (!box || box.height < 44) {
            failures.push(`${vp.name} ${testId} height < 44px (${box?.height})`);
          }
        }
      }
      const masterHelperText = await page.locator('[data-testid="utility-modal-fx"]').innerText();
      const hasMasterNote = masterHelperText.includes(
        'Shared across Drums, Bass & Piano unless a dedicated .sf2 is loaded.'
      );
      if (!hasMasterNote) {
        failures.push(`${vp.name} Master Fallback helper note missing`);
      }
      console.log(`[AUDIT][${vp.name}] SF2 4 slots >=44px verified, masterNote=${hasMasterNote}`);

      // Close modal
      await page.locator('[data-testid="utility-modal-close"]').click();
      await page.waitForTimeout(100);

      // 9. Verify Song Builder (Suggest Chorus -> Warm Build -> Build Full Song)
      const builderBtn = page.locator('[data-testid="open-song-builder-btn"]');
      const builderBtnBox = await builderBtn.boundingBox();
      if (!builderBtnBox || builderBtnBox.height < 44) {
        failures.push(`${vp.name} open-song-builder-btn height < 44px (${builderBtnBox?.height})`);
      }
      await builderBtn.click();
      await page.waitForTimeout(120);
      const builderVis = await page.locator('[data-testid="song-builder-modal"]').isVisible();
      if (!builderVis) failures.push(`${vp.name} Song Builder modal did not open`);

      for (const tid of ['template-warm-build', 'template-indie-pop-fast', 'template-dreamy-wash', 'build-song-apply-btn']) {
        const box = await page.locator(`[data-testid="${tid}"]`).boundingBox();
        if (!box || box.height < 44) {
          failures.push(`${vp.name} ${tid} height < 44px (${box?.height})`);
        }
      }

      await page.locator('[data-testid="song-builder-chord-input"]').fill('G D/F# | Em7 D | C Bm | Am D');
      await page.locator('[data-testid="suggest-chords-chorus"]').click();
      await page.waitForTimeout(80);
      await page.locator('[data-testid="template-warm-build"]').click();
      await page.waitForTimeout(80);
      await page.locator('[data-testid="build-song-apply-btn"]').click();
      await page.waitForTimeout(150);

      const bassBar1SplitVisible = await page.locator('button[aria-label="Bass Bar 1 G · D/F#"]').isVisible();
      console.log(`[AUDIT][${vp.name}] Timeline split-bar label (Bass Bar 1 G · D/F#) visible=${bassBar1SplitVisible}`);
      if (!bassBar1SplitVisible) {
        failures.push(`${vp.name} expected timeline Bass Bar 1 to display split-bar label "G · D/F#"`);
      }

      const builtSec0 = (await page.locator('[data-testid="timeline-section-label-0"]').innerText()).trim();
      const builtSec1 = (await page.locator('[data-testid="timeline-section-label-1"]').innerText()).trim();
      const builtSec2 = (await page.locator('[data-testid="timeline-section-label-2"]').innerText()).trim();
      const builtSec3 = (await page.locator('[data-testid="timeline-section-label-3"]').innerText()).trim();
      console.log(
        `[AUDIT][${vp.name}] Song Builder Warm Build -> [${builtSec0} | ${builtSec1} | ${builtSec2} | ${builtSec3}]`
      );
      if (
        !builtSec0.includes('Intro') ||
        !builtSec1.includes('Verse') ||
        !builtSec2.includes('Pre-Chorus') ||
        !builtSec3.includes('Chorus')
      ) {
        failures.push(`${vp.name} Song Builder Warm Build sections mismatch`);
      }

      // Check inline Chord Suggest button visibility
      const chordSuggestVis = await page.locator('[data-testid="chord-suggest-btn"]').isVisible();
      if (!chordSuggestVis) failures.push(`${vp.name} chord-suggest-btn not visible`);

      await checkOverflow(page, vp.name, 'after Song Builder', failures);

      // 10. Verify unified Export Modal (.mid + .wav with 1-bar count-in)
      await page.locator('[data-testid="open-export-modal-btn"]').click();
      await page.waitForTimeout(120);
      const exportModalVis = await page.locator('[data-testid="export-modal"]').isVisible();
      if (!exportModalVis) failures.push(`${vp.name} Export modal did not open`);

      const wavMixBox = await page.locator('[data-testid="export-wav-mix-btn"]').boundingBox();
      if (!wavMixBox || wavMixBox.height < 44) {
        failures.push(`${vp.name} export-wav-mix-btn height < 44px (${wavMixBox?.height})`);
      }

      await page.locator('[data-testid="export-wav-countin-toggle"]').click();
      await page.waitForTimeout(80);
      const countInPressed = await page
        .locator('[data-testid="export-wav-countin-toggle"]')
        .getAttribute('aria-pressed');
      if (countInPressed !== 'true') {
        failures.push(`${vp.name} export-wav-countin-toggle did not toggle to true`);
      }

      const [dlMid] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-mid-btn"]').click(),
      ]);
      const pMid = await dlMid.path();
      const bMid = fs.readFileSync(pMid);
      console.log(
        `[AUDIT][${vp.name}] Export .mid: file=${dlMid.suggestedFilename()}, bytes=${bMid.length}, ntrks=${getTrackCount(bMid)}`
      );
      if (bMid.toString('ascii', 0, 4) !== 'MThd' || getTrackCount(bMid) !== 4) {
        failures.push(`${vp.name} .mid export invalid`);
      }

      const [dlWav] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="export-wav-mix-btn"]').click(),
      ]);
      const pWav = await dlWav.path();
      const bWav = fs.readFileSync(pWav);
      const isRiffWave =
        bWav.toString('ascii', 0, 4) === 'RIFF' && bWav.toString('ascii', 8, 12) === 'WAVE';
      console.log(
        `[AUDIT][${vp.name}] Export .wav: file=${dlWav.suggestedFilename()}, bytes=${bWav.length}, riffWave=${isRiffWave}`
      );
      if (!isRiffWave || bWav.length <= 44) {
        failures.push(`${vp.name} .wav export invalid`);
      }

      await page.locator('[data-testid="export-modal-close"]').click();
      await page.waitForTimeout(100);

      if (consoleErrors.length > 0) failures.push(`${vp.name} console errors: ${consoleErrors.join(' | ')}`);
      if (pageErrors.length > 0) failures.push(`${vp.name} page errors: ${pageErrors.join(' | ')}`);
      if (httpErrors.length > 0) failures.push(`${vp.name} HTTP errors: ${httpErrors.join(' | ')}`);

      console.log(
        `[AUDIT][${vp.name}] Errors: console=${consoleErrors.length}, page=${pageErrors.length}, http=${httpErrors.length}`
      );
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }

  if (failures.length > 0) {
    console.error('\n[AUDIT] FAILURES:');
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('\n[AUDIT] ALL CHECKS PASSED (Desktop 1280x800 + iPad 820x1180, 0 errors).');
}

runAudit().catch((err) => {
  console.error('[AUDIT] Fatal error:', err);
  process.exit(1);
});
