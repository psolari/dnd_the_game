import { DEFAULT_WEATHER, normalizeWeather } from './weather.mjs';

const INTENSITY = { light: .65, moderate: 1, heavy: 1.43 };
const SKY_TINTS = {
  rain: { rgb: '42 67 84', top: .24, bottom: .08 },
  thunderstorm: { rgb: '15 24 47', top: .34, bottom: .17 },
  snow: { rgb: '144 175 197', top: .17, bottom: .06 },
  fog: { rgb: '157 181 181', top: .11, bottom: .12 },
};

const MAX_PARTICLES = 360;
const PARTICLE_SHARES = [.50, .32, .18];
const RAIN_LAYERS = [
  { speed: 350, length: 15, width: .65, alpha: .30 },
  { speed: 485, length: 24, width: .9, alpha: .44 },
  { speed: 610, length: 34, width: 1.15, alpha: .58 },
];
const SNOW_LAYERS = [
  { speed: 22, drift: 11, radius: .8, alpha: .33 },
  { speed: 37, drift: 19, radius: 1.35, alpha: .53 },
  { speed: 59, drift: 28, radius: 2.05, alpha: .78 },
];
const FOG_BANKS = [
  { x: .23, y: .44, width: 1.46, height: .53, phase: .15, alpha: .26 },
  { x: .77, y: .30, width: 1.39, height: .47, phase: 2.1, alpha: .22 },
  { x: .68, y: .71, width: 1.59, height: .58, phase: 4.2, alpha: .34 },
  { x: .18, y: .87, width: 1.46, height: .54, phase: 3.0, alpha: .26 },
];
const FRAME_INTERVAL = 1000 / 30 - .25;
const LIGHTNING_DURATION = .5;
const TAU = Math.PI * 2;

function makeParticles() {
  return PARTICLE_SHARES.map(share => Array.from({ length: Math.ceil(MAX_PARTICLES * share) }, () => ({
    x: Math.random(), y: Math.random(), variation: .76 + Math.random() * .48, phase: Math.random() * TAU,
  })));
}

function makeMist(document) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 160;
  const context = sprite.getContext('2d');
  const mist = context.createRadialGradient(80, 80, 0, 80, 80, 80);
  mist.addColorStop(0, 'rgb(212 227 227 / .96)');
  mist.addColorStop(.33, 'rgb(210 224 225 / .72)');
  mist.addColorStop(.66, 'rgb(202 219 221 / .26)');
  mist.addColorStop(1, 'rgb(196 214 217 / 0)');
  context.fillStyle = mist;
  context.fillRect(0, 0, sprite.width, sprite.height);
  return sprite;
}

function drawRain(context, particles, width, height, seconds, strength, storm) {
  const count = Math.min(MAX_PARTICLES, Math.round(width * height * (storm ? .00055 : .00041) * strength));
  const margin = 64;
  const spanX = width + 2 * margin;
  const spanY = height + 2 * margin;
  const wind = storm ? .39 : .19;
  const speedScale = (storm ? 1.2 : 1) * (.8 + .2 * strength);
  context.lineCap = 'round';

  for (const [index, layer] of RAIN_LAYERS.entries()) {
    const visible = Math.floor(count * PARTICLE_SHARES[index]);
    context.strokeStyle = `rgb(197 223 237 / ${layer.alpha * (.65 + .35 * strength)})`;
    context.lineWidth = layer.width;
    context.beginPath();
    for (let i = 0; i < visible; i++) {
      const drop = particles[index][i];
      const fall = seconds * layer.speed * drop.variation * speedScale;
      const x = (drop.x * spanX + fall * wind) % spanX - margin;
      const y = (drop.y * spanY + fall) % spanY - margin;
      const length = layer.length * drop.variation * speedScale;
      context.moveTo(x, y);
      context.lineTo(x - length * wind, y - length);
    }
    context.stroke();
  }
}

function drawSnow(context, particles, width, height, seconds, strength) {
  const count = Math.min(MAX_PARTICLES, Math.round(width * height * .00034 * strength));
  const margin = 22;
  const spanX = width + 2 * margin;
  const spanY = height + 2 * margin;
  const speedScale = .8 + .2 * strength;

  for (const [index, layer] of SNOW_LAYERS.entries()) {
    const visible = Math.floor(count * PARTICLE_SHARES[index]);
    context.fillStyle = `rgb(228 240 244 / ${layer.alpha * (.78 + .22 * strength)})`;
    context.beginPath();
    for (let i = 0; i < visible; i++) {
      const flake = particles[index][i];
      const time = seconds * flake.variation * speedScale;
      const sway = Math.sin(time * 1.15 + flake.phase) * layer.drift * .5;
      const x = (flake.x * spanX + time * layer.drift) % spanX - margin + sway;
      const y = (flake.y * spanY + time * layer.speed) % spanY - margin;
      const radius = layer.radius * flake.variation;
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, TAU);
    }
    context.fill();
  }
}

function drawFog(context, sprite, width, height, seconds, strength) {
  for (const bank of FOG_BANKS) {
    const time = seconds * .15 + bank.phase;
    const x = (bank.x + Math.sin(time) * .16) * width;
    const y = (bank.y + Math.cos(time * .7) * .045) * height;
    const bankWidth = bank.width * width;
    const bankHeight = bank.height * height;
    context.globalAlpha = bank.alpha * strength;
    context.drawImage(sprite, x - bankWidth / 2, y - bankHeight / 2, bankWidth, bankHeight);
  }
  context.globalAlpha = 1;
}

function drawLightning(context, width, height, progress, origin, strength) {
  const flash = Math.min(progress / .1, 1) * (1 - progress) ** 2;
  context.globalAlpha = flash * (.6 + .4 * strength);
  context.fillStyle = 'rgb(201 221 255 / .56)';
  context.fillRect(0, 0, width, height);

  const skyX = width * origin;
  const skyY = height * .06;
  const radius = Math.max(width * .64, height * .8);
  const glow = context.createRadialGradient(skyX, skyY, 0, skyX, skyY, radius);
  glow.addColorStop(0, 'rgb(245 249 255 / .77)');
  glow.addColorStop(.45, 'rgb(216 230 255 / .32)');
  glow.addColorStop(1, 'rgb(190 213 255 / 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
  context.globalAlpha = 1;
}

export function createWeather(viewport, worldElement) {
  const document = viewport.ownerDocument;
  const window = document.defaultView;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return { update() {}, destroy() {} };

  canvas.className = 'world-weather';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  const worldCanvas = worldElement.querySelector(':scope > canvas:last-of-type');
  (worldCanvas ?? worldElement).after(canvas);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let weather = DEFAULT_WEATHER;
  let particles;
  let mist;
  let width = 0;
  let height = 0;
  let frame = null;
  let lastFrame = null;
  let elapsed = 0;
  let lightningAt = 0;
  let lightningOrigin = 0;

  function scheduleLightning(seconds, first = false) {
    lightningAt = seconds + (first ? 1.2 + Math.random() * .6 : 7 + Math.random() * 7);
    lightningOrigin = .2 + Math.random() * .6;
  }

  function draw(seconds) {
    context.clearRect(0, 0, width, height);
    const strength = INTENSITY[weather.intensity];
    if (weather.type === 'fog') {
      mist ??= makeMist(document);
      drawFog(context, mist, width, height, seconds, strength);
    } else if (weather.type === 'snow') {
      particles ??= makeParticles();
      drawSnow(context, particles, width, height, seconds, strength);
    } else {
      const storm = weather.type === 'thunderstorm';
      if (storm && !reducedMotion.matches && seconds >= lightningAt) {
        const progress = (seconds - lightningAt) / LIGHTNING_DURATION;
        if (progress < 1) drawLightning(context, width, height, progress, lightningOrigin, strength);
        else scheduleLightning(seconds);
      }
      particles ??= makeParticles();
      drawRain(context, particles, width, height, seconds, strength, storm);
    }
  }

  function tick(now) {
    lastFrame ??= now;
    if (now - lastFrame >= FRAME_INTERVAL) {
      elapsed += Math.min(now - lastFrame, 100) / 1000;
      lastFrame = now;
      draw(elapsed);
    }
    frame = window.requestAnimationFrame(tick);
  }

  function stop() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = lastFrame = null;
  }

  function refresh() {
    stop();
    if (canvas.hidden || document.hidden || !width || !height) return;
    draw(reducedMotion.matches ? 0 : elapsed);
    if (!reducedMotion.matches) frame = window.requestAnimationFrame(tick);
  }

  function resize() {
    if (canvas.hidden) return;
    const nextWidth = viewport.clientWidth;
    const nextHeight = viewport.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const pixelWidth = Math.round(nextWidth * ratio);
    const pixelHeight = Math.round(nextHeight * ratio);
    if (nextWidth !== width || nextHeight !== height || pixelWidth !== canvas.width || pixelHeight !== canvas.height) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    refresh();
  }

  const observer = new window.ResizeObserver(resize);
  observer.observe(viewport);
  reducedMotion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);

  function update(value) {
    const next = normalizeWeather(value);
    if (next.type === weather.type && next.intensity === weather.intensity) return;
    if (next.type !== weather.type) {
      elapsed = 0;
      if (next.type === 'thunderstorm') scheduleLightning(0, true);
    }
    weather = next;
    canvas.hidden = weather.type === 'clear';
    if (canvas.hidden) {
      stop();
      canvas.style.backgroundImage = '';
      width = height = canvas.width = canvas.height = 0;
      return;
    }

    const tint = SKY_TINTS[weather.type];
    const strength = INTENSITY[weather.intensity];
    canvas.style.backgroundImage = `linear-gradient(158deg, rgb(${tint.rgb} / ${tint.top * strength}), rgb(${tint.rgb} / ${tint.bottom * strength}))`;
    resize();
  }

  function destroy() {
    stop();
    observer.disconnect();
    reducedMotion.removeEventListener('change', refresh);
    document.removeEventListener('visibilitychange', refresh);
    canvas.remove();
  }

  return { update, destroy };
}
