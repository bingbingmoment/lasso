import {nativeGeometry} from './native-geometry.js?v=bloom-finale';
import {typefaceDemo} from './typeface-demo.js?v=summer-echoes-2';

const stage = document.querySelector('.creative-preview');
const control = stage.querySelector('.creative-playback');
const demo = stage.querySelector('.creative-demo');
const intro = demo.querySelector('.creative-intro');
const editor = demo.querySelector('.creative-window');
const shell = demo.querySelector('.creative-shell');
const cornerValue = document.createElement('span');
const spacingValue = document.createElement('span');
cornerValue.className = spacingValue.className = 'creative-shell-value';
spacingValue.textContent = '0';
const canvas = demo.querySelector('.creative-canvas');
const cards = [...canvas.querySelectorAll('.creative-card')];
const lettering = canvas.querySelector('.creative-lettering');
const caption = lettering.querySelector('.creative-caption');
const captionDetail = lettering.querySelector('.creative-caption-detail');
const focus = editor.querySelector('.creative-control-focus');
const textFocus = editor.querySelector('.creative-text-focus');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const {window: [windowWidth, windowHeight], canvas: [, , canvasWidth, canvasHeight], layouts} = nativeGeometry;

// The screenshot and the imported artwork must match throughout the crossfade.
intro.querySelector('.intro-artwork').append(cards[0].firstElementChild.cloneNode(true));
const cameraScales = cards.map(card => {
  const [w, h = 1] = getComputedStyle(card).aspectRatio.split('/').map(Number);
  return Math.max(1, h / w) * 1.8;
});

// Each keyframe uses the corresponding native inspector state.
const startingAt = [0, 1760, 2190, 2640, 3020, 3460, 3950, 4490, 5030, 5620, 6160, 6680, 7260, 8050];
const sweepStart = 8340;
const sweepEnd = 8760;
const textButtonFrame = [1126, 1299, 52, 48];
const duration = 10340;
const restartAt = 9930;
const transitionDuration = 270;
const radiusDuration = 460;
const radiusUnits = 1440 / 100; // Inspector points per percent of canvas width.
const selection = {left: 21.5, top: 11, width: 57, height: 57 * 10 / 9};
const toolbar = {width: 56, top: selection.top + selection.height + 2.6, aspectRatio: 530 / 40, creative: 367 / 530};
const buttonX = 50 + (toolbar.creative - 0.5) * toolbar.width;
const buttonY = toolbar.top + toolbar.width * (16 / 9) / toolbar.aspectRatio / 2;
const offstage = [109, 37, 24, 0, 0, 0, 2.5];
const chromeAssets = new Map();
let chrome;
let visible = false;
let wantsPlayback;
let elapsed = motion.matches ? 9800 : 0;
let frameID = null;
let lastFrame = null;
let displayedShot = -1;
let settledShot = -1;
let letteringWidth = 0;

textFocus.style.cssText = frameStyle(textButtonFrame);

function frameStyle([x, y, width, height]) {
  return `left:${x / windowWidth * 100}%;top:${y / windowHeight * 100}%;` +
    `width:${width / windowWidth * 100}%;height:${height / windowHeight * 100}%;`;
}

function renderChrome(layout) {
  if (!chrome) return;
  const frame = nativeGeometry.chrome[chrome.locale];
  const [sheetWidth, sheetHeight] = frame.atlas;
  shell.replaceChildren(...frame.clips[layout].map(clip => {
    const [, , width, height, sheetX, sheetY] = clip;
    const part = document.createElement('div');
    part.className = 'creative-shell-part';
    part.style.cssText = frameStyle(clip) + `background-image:url("${chrome.states}");` +
      `background-size:${sheetWidth / width * 100}% ${sheetHeight / height * 100}%;` +
      `background-position:${sheetX / (sheetWidth - width) * 100}% ${sheetY / (sheetHeight - height) * 100}%;`;
    return part;
  }));
  if (layout >= 9) {
    // Cover just the baked-in numbers in the localized inspector snapshots.
    const [x, y] = frame.adjustments[10];
    cornerValue.style.cssText = frameStyle([x + 2, y + 3, 39, 31]);
    spacingValue.style.cssText = frameStyle([x, y + 187, 47, 31]);
    shell.append(cornerValue, spacingValue);
  }
}

function currentLocale() {
  return SiteLanguage.current === 'en' ? 'en' : 'zh';
}

function preloadChrome(locale) {
  if (!chromeAssets.has(locale)) {
    const base = new URL(`chrome-${locale}.webp?v=canvas-header`, import.meta.url).href;
    const states = new URL(`chrome-states-${locale}.webp?v=canvas-header`, import.meta.url).href;
    const typeface = new URL(`typeface-${locale}.webp?v=summer-echoes-2`, import.meta.url).href;
    const ready = Promise.all([base, states, typeface].map(source => {
      const image = new Image();
      image.src = source;
      return image.decode();
    })).then(() => ({locale, base, states, typeface})).catch(() => {
      chromeAssets.delete(locale);
      return null;
    });
    chromeAssets.set(locale, ready);
  }
  return chromeAssets.get(locale);
}

async function syncLanguage() {
  const locale = currentLocale();
  updateControl(frameID !== null);
  if (chrome?.locale === locale) return;
  const assets = await preloadChrome(locale);
  if (!assets || locale !== currentLocale()) return;
  chrome = assets;
  shell.style.backgroundImage = `url("${chrome.base}")`;
  shell.dataset.locale = locale;
  renderLetteringAssets(locale);
  renderChrome(displayedShot);
  renderFinishing(displayedShot);
  control.hidden = false;
  syncPlayback();
}

function updateControl(running) {
  control.dataset.playing = String(running);
  control.setAttribute('aria-label', SiteLanguage.text(running ? '暂停创意模式演示' : '播放创意模式演示'));
}

function renderLetteringAssets(locale) {
  const canvasAspect = canvasHeight / canvasWidth;
  const {text: [[left, top, titleSize], [, detailTop, detailSize]]} = nativeGeometry.chrome[locale];
  const {atlas: [sheetWidth, sheetHeight], title, detail} = typefaceDemo[locale];
  lettering.style.left = `${left}%`;
  lettering.style.top = `${top}%`;
  letteringWidth = 0;
  let letteringHeight = 0;
  lettering.style.setProperty('--glyph-sheet', `url("${chrome.typeface}")`);
  for (const [row, glyphs, offset, fontSize] of [
    [caption, title, 0, titleSize],
    [captionDetail, detail, (detailTop - top) * canvasAspect, detailSize]
  ]) {
    row.style.top = `${offset}cqw`;
    row.style.fontSize = `${fontSize}cqw`;
    for (const [name, {frame: [width, height], texture: [x, y, w, h]}] of Object.entries(glyphs)) {
      const layer = row.querySelector(`.creative-lettering-${name}`);
      layer.style.cssText = `width:${width}cqw;height:${height * canvasAspect}cqw;` +
        `--glyph-size:${sheetWidth / w * 100}% ${sheetHeight / h * 100}%;` +
        `--glyph-position:${x / (sheetWidth - w) * 100}% ${y / (sheetHeight - h) * 100}%;`;
      letteringWidth = Math.max(letteringWidth, width);
      letteringHeight = Math.max(letteringHeight, offset + height * canvasAspect);
    }
  }
  lettering.style.width = `${letteringWidth}cqw`;
  lettering.style.height = `${letteringHeight}cqw`;
  lettering.dataset.ready = '';
}

function progressBetween(time, start, end) {
  return Math.min(1, Math.max(0, (time - start) / (end - start)));
}

function ease(progress) {
  return progress * progress * (3 - 2 * progress);
}

function renderOpening() {
  const entering = elapsed < 1500;
  const restarting = elapsed >= restartAt;
  if (!entering && !restarting) {
    if (!intro.hidden || editor.hidden) {
      intro.hidden = true;
      editor.hidden = false;
      editor.style.cssText = '';
    }
    return;
  }

  const time = entering ? elapsed : 0;
  const selecting = time < 410;
  const hovering = time >= 740 && time < 1110;
  const clicked = time >= 1110;
  const fraction = ease(progressBetween(time, 60, 410));
  const move = ease(progressBetween(time, 450, 740));
  const dragX = selection.left + fraction * selection.width;
  const dragY = selection.top + fraction * selection.height;
  const click = progressBetween(time, 1110, 1370);
  const fade = entering ? ease(progressBetween(time, 1220, 1500)) : 1 - ease(progressBetween(elapsed, restartAt, duration));

  intro.hidden = false;
  editor.hidden = fade === 0;
  editor.style.opacity = fade;
  editor.style.transform = entering ? `scale(${0.975 + 0.025 * fade})` : '';
  intro.dataset.step = selecting ? 'select' : clicked ? 'click' : hovering ? 'hover' : 'point';
  intro.style.cssText = `opacity:${1 - fade};--selection-left:${selection.left}%;--selection-top:${selection.top}%;` +
    `--selection-width:${selection.width}%;--rect-width:${selection.width * fraction}%;--rect-height:${selection.height * fraction}%;` +
    `--selection-opacity:${progressBetween(time, 60, 140)};--handles-opacity:${selecting ? 0 : 1};` +
    `--toolbar-top:${toolbar.top}%;--toolbar-width:${toolbar.width}%;--creative-button:${toolbar.creative * 100}%;` +
    `--toolbar-opacity:${progressBetween(time, 410, 525)};--tooltip-opacity:${hovering ? progressBetween(time, 830, 895) : 0};` +
    `--cursor-x:${dragX + (buttonX - dragX) * move}%;--cursor-y:${dragY + (buttonY - dragY) * move}%;` +
    `--cursor-opacity:${1 - progressBetween(time, 1220, 1440)};` +
    `--click-size:${0.72 + click * 0.65};--click-opacity:${clicked ? (1 - click) * 0.9 : 0};`;
}

function renderFinishing(shot) {
  const locale = nativeGeometry.chrome[chrome?.locale ?? currentLocale()];
  const adjustment = locale.adjustments[shot];
  focus.hidden = !adjustment;
  if (adjustment) {
    const hold = 1 - progressBetween(elapsed, startingAt[shot] + 240, startingAt[shot] + 490);
    focus.style.cssText = frameStyle(adjustment) + `opacity:${hold};`;
  }

  const editing = shot === 12;
  const finished = shot === 13;
  lettering.hidden = !editing && !finished;
  captionDetail.hidden = !finished;

  const sweep = finished ? progressBetween(elapsed, sweepStart, sweepEnd) : 0;
  const pulse = finished
    ? ease(progressBetween(elapsed, sweepStart - 90, sweepStart + 25)) *
      (1 - ease(progressBetween(elapsed, sweepStart + 80, sweepEnd + 40)))
    : 0;
  textFocus.hidden = pulse === 0;
  textFocus.style.opacity = pulse * .9;
  if (!editing && !finished) return;

  const textLength = caption.querySelector('.creative-lettering-copy').textContent.length;
  const written = editing ? Math.floor(progressBetween(elapsed, 7490, 7960) * textLength) / textLength : 1;
  caption.style.setProperty('--untyped', `${(1 - written) * 100}%`);
  lettering.style.setProperty('--sweep', `${(letteringWidth + 6) * ease(sweep) - 3}cqw`);
  lettering.toggleAttribute('data-sweeping', sweep > 0 && sweep < 1);
  if (finished) captionDetail.style.opacity = ease(progressBetween(elapsed, 8050, 8310));
}

function scrubRadius(progress) {
  const start = layouts[9][0][6];
  const end = layouts[10][0][6];
  const peak = 72 / radiusUnits;
  return progress < .4
    ? start + (peak - start) * ease(progress / .4)
    : peak + (end - peak) * ease((progress - .4) / .6);
}

function render() {
  renderOpening();
  const shot = startingAt.findLastIndex(start => elapsed >= start);
  const start = startingAt[shot];
  const before = layouts[Math.max(0, shot - 1)];
  const after = layouts[shot];
  const progress = Math.min(1, (elapsed - start) / (shot === 10 ? radiusDuration : transitionDuration));
  const blend = ease(progress);

  if (displayedShot !== shot) {
    demo.dataset.count = after.length;
    renderChrome(shot);
    displayedShot = shot;
    renderFinishing(shot);
  } else if (shot >= 10) {
    renderFinishing(shot);
  }
  if (progress === 1 && settledShot === shot) return;
  settledShot = progress === 1 ? shot : -1;
  const radius = shot === 10 ? scrubRadius(progress) : after[0][6];
  if (shot >= 9) cornerValue.textContent = Math.round(radius * radiusUnits);

  cards.forEach((card, index) => {
    const origin = before[index];
    const destination = after[index];
    card.hidden = !destination && (!origin || progress === 1);
    if (card.hidden) return;
    const entrance = [...offstage];
    entrance[1] += index * 7;
    const [x, y, width, roll, pitch, yaw] = (origin ?? entrance).slice(0, 6).map((value, axis) =>
      value + ((destination ?? entrance)[axis] - value) * blend);
    card.style.cssText = `--left:${x}%;--top:${y}%;--width:${width}%;--roll:${roll}deg;` +
      `--pitch:${pitch}deg;--yaw:${yaw}deg;--radius:${radius}cqw;--camera:${width * cameraScales[index]}cqw;` +
      `opacity:${!origin ? blend : !destination ? 1 - blend : 1};z-index:${(destination ?? origin)[7]};`;
  });
}

function tick(now) {
  if (lastFrame !== null) elapsed = (elapsed + Math.min(100, now - lastFrame)) % duration;
  render();
  lastFrame = now;
  frameID = requestAnimationFrame(tick);
}

function syncPlayback() {
  const running = Boolean(chrome && visible && !document.hidden && (wantsPlayback ?? !motion.matches));
  if (running && frameID === null) frameID = requestAnimationFrame(tick);
  if (!running && frameID !== null) {
    cancelAnimationFrame(frameID);
    frameID = null;
    lastFrame = null;
  }
  updateControl(running);
}

canvas.style.cssText = frameStyle(nativeGeometry.canvas);
render();
syncLanguage();
control.addEventListener('click', () => {
  if (wantsPlayback === undefined && motion.matches) elapsed = 0;
  wantsPlayback = frameID === null;
  syncPlayback();
});
document.addEventListener('visibilitychange', syncPlayback);
document.addEventListener('lassomark:languagechange', syncLanguage);
motion.addEventListener('change', syncPlayback);
new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= 0.15;
  syncPlayback();
}, {threshold: 0.15}).observe(stage);
