import {nativeGeometry} from './native-geometry.js?v=creative-storyboard';

const stage = document.querySelector('.creative-preview');
const control = stage.querySelector('.creative-playback');
const demo = stage.querySelector('.creative-demo');
const intro = demo.querySelector('.creative-intro');
const editor = demo.querySelector('.creative-window');
const shell = demo.querySelector('.creative-shell');
const canvas = demo.querySelector('.creative-canvas');
const cards = [...canvas.querySelectorAll('.creative-card')];
const caption = canvas.querySelector('.creative-caption');
const captionDetail = canvas.querySelector('.creative-caption-detail');
const focus = editor.querySelector('.creative-control-focus');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const {window: [windowWidth, windowHeight], layouts} = nativeGeometry;

// Each keyframe uses a captured native layout and its matching inspector state.
const startingAt = [0, 1760, 2190, 2640, 3020, 3460, 3950, 4490, 5030, 5620, 6160, 6680, 7260, 8050];
const duration = 9720;
const restartAt = 9310;
const transitionDuration = 270;
const selection = {left: 21.5, top: 11, width: 57, height: 57 * 10 / 9};
const toolbar = {width: 56, top: selection.top + selection.height + 2.6, aspectRatio: 530 / 40, creative: 367 / 530};
const buttonX = 50 + (toolbar.creative - 0.5) * toolbar.width;
const buttonY = toolbar.top + toolbar.width * (16 / 9) / toolbar.aspectRatio / 2;
const offstage = [109, 37, 24, 0, 0, 0, 2.5];
const chromeAssets = new Map();
let chrome;
let visible = false;
let wantsPlayback;
let elapsed = motion.matches ? 8800 : 0;
let frameID = null;
let lastFrame = null;
let displayedShot = -1;
let settledShot = -1;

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
}

function currentLocale() {
  return SiteLanguage.current === 'en' ? 'en' : 'zh';
}

function preloadChrome(locale) {
  if (!chromeAssets.has(locale)) {
    const base = new URL(`chrome-${locale}.webp?v=creative-storyboard`, import.meta.url).href;
    const states = new URL(`chrome-states-${locale}.webp?v=creative-storyboard`, import.meta.url).href;
    const ready = Promise.all([base, states].map(source => {
      const image = new Image();
      image.src = source;
      return image.decode();
    })).then(() => ({locale, base, states})).catch(() => {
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
  renderChrome(displayedShot);
  renderFinishing(displayedShot);
  control.hidden = false;
  syncPlayback();
}

function updateControl(running) {
  control.dataset.playing = String(running);
  control.setAttribute('aria-label', SiteLanguage.text(running ? '暂停创意模式演示' : '播放创意模式演示'));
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
  caption.hidden = !editing && !finished;
  captionDetail.hidden = !finished;
  if (!editing && !finished) return;

  for (const [element, [left, top, size]] of [[caption, locale.text[0]], [captionDetail, locale.text[1]]]) {
    element.style.cssText = `left:${left}%;top:${top}%;font-size:${size}cqw;`;
  }
  caption.dataset.editing = String(editing);
  if (editing) {
    const textLength = caption.textContent.length;
    const written = Math.floor(progressBetween(elapsed, 7490, 7960) * textLength) / textLength;
    caption.style.setProperty('--untyped', `${(1 - written) * 100}%`);
  }
  if (finished) captionDetail.style.opacity = ease(progressBetween(elapsed, 8050, 8310));
}

function render() {
  renderOpening();
  const shot = startingAt.findLastIndex(start => elapsed >= start);
  const start = startingAt[shot];
  const before = layouts[Math.max(0, shot - 1)];
  const after = layouts[shot];
  const progress = Math.min(1, (elapsed - start) / transitionDuration);
  const blend = ease(progress);

  if (displayedShot !== shot) {
    demo.dataset.count = after.length;
    renderChrome(shot);
    displayedShot = shot;
    renderFinishing(shot);
  } else if (shot >= 10 && elapsed <= 8310) {
    renderFinishing(shot);
  }
  if (progress === 1 && settledShot === shot) return;
  settledShot = progress === 1 ? shot : -1;

  cards.forEach((card, index) => {
    const origin = before[index];
    const destination = after[index];
    card.hidden = !destination && (!origin || progress === 1);
    if (card.hidden) return;
    const entrance = [...offstage];
    entrance[1] += index * 7;
    const [x, y, width, roll, pitch, yaw, radius] = (origin ?? entrance).slice(0, 7).map((value, axis) =>
      value + ((destination ?? entrance)[axis] - value) * blend);
    card.style.cssText = `--left:${x}%;--top:${y}%;--width:${width}%;--roll:${roll}deg;` +
      `--pitch:${pitch}deg;--yaw:${yaw}deg;--radius:${radius}cqw;--camera:${width * 1.8}cqw;` +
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
