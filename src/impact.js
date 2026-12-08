// The canvas is a visual overlay. Game timing and hit testing live in the round.
const GREEN = '#baff52';
const GOLD = '#ffc539';
const PINK = '#fa7bf0';
const WHITE = '#fffddd';
const PLUM = '#e946ff';
const TAU = Math.PI * 2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 3;
const center = rect => ({ x: rect.left + rect.width * .5, y: rect.top + rect.height * .5 });

function stroke(ctx, a, b, width, color) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function star(ctx, { x, y }, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * .15, y - size * .17);
  ctx.lineTo(x + size * .61, y);
  ctx.lineTo(x + size * .15, y + size * .17);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * .15, y + size * .17);
  ctx.lineTo(x - size * .61, y);
  ctx.lineTo(x - size * .15, y - size * .17);
  ctx.closePath();
  ctx.fill();
}

function rim(ctx, hit, t) {
  // Bloom at the edge of the answer, leaving its label clear.
  const { x, y, width, height, strength } = hit;
  const expansion = easeOut(t);
  const w = width * .5 + expansion * 37 * strength;
  const h = height * .5 + expansion * 28 * strength;
  ctx.globalAlpha = (1 - t) ** 2 * .7;
  ctx.shadowBlur = 17 + 10 * strength;
  ctx.shadowColor = GREEN;
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = lerp(10, 2, t);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w, y - h, w * 2, h * 2, lerp(18, 30, t));
  else ctx.rect(x - w, y - h, w * 2, h * 2);
  ctx.stroke();
  ctx.shadowBlur = 4;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = lerp(2.5, .8, t);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function bloom(ctx, { x, y, width, height, strength }, t) {
  const radius = Math.max(width, height) * lerp(.55, 1.18, easeOut(t));
  const light = ctx.createRadialGradient(x, y, radius * .18, x, y, radius);
  light.addColorStop(0, '#ffec9e00');
  light.addColorStop(.37, '#ebff61a1');
  light.addColorStop(.65, '#baff524f');
  light.addColorStop(1, '#baff5200');
  ctx.globalAlpha = (1 - t) ** 2 * Math.min(.64, strength * .38);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function beam(ctx, ray, t) {
  const sweep = easeOut(t);
  const tip = { x: ray.x + ray.dx * sweep, y: ray.y + ray.dy * sweep };
  const back = { x: ray.x + ray.dx * sweep * .24, y: ray.y + ray.dy * sweep * .24 };
  const taper = (1 - t) ** 1.4;
  const gradient = ctx.createLinearGradient(back.x, back.y, tip.x, tip.y);
  gradient.addColorStop(0, ray.color + '00');
  gradient.addColorStop(.55, ray.color);
  gradient.addColorStop(1, WHITE);
  ctx.globalAlpha = taper * Math.min(1, t * 11);
  stroke(ctx, back, tip, ray.width * taper + 1, gradient);
  ctx.globalAlpha *= .75;
  star(ctx, tip, ray.width * (1.3 - t), WHITE);
}

function wave(ctx, { x, y, width, height, strength }, t, color) {
  const expansion = easeOut(t);
  ctx.globalAlpha = .67 * (1 - t) ** 1.6;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.lineWidth = lerp(5, 1, t);
  ctx.beginPath();
  ctx.ellipse(x, y, width * .44 + expansion * 142 * strength, height * .38 + expansion * 88 * strength, -.17, 0, TAU);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function streak(ctx, hit, t, offset, color) {
  const { x, y, width, height, strength } = hit;
  const radiusX = width * .57 + 12 * strength;
  const radiusY = height * .65 + 14 * strength;
  const head = -2.72 + offset + easeOut(t) * 3.9;
  const sweep = lerp(.35, 1.15, Math.sin(Math.PI * t));
  ctx.globalAlpha = (1 - t) ** .72 * .8;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, -.20, head - sweep, head);
  ctx.shadowBlur = 17;
  ctx.shadowColor = color;
  ctx.lineWidth = 9 * (1 - t) + 1;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.shadowBlur = 3;
  ctx.lineWidth = 1.75;
  ctx.strokeStyle = WHITE;
  ctx.stroke();
  const px = Math.cos(head) * radiusX;
  const py = Math.sin(head) * radiusY;
  star(ctx, { x: x + px * Math.cos(-.20) - py * Math.sin(-.20), y: y + px * Math.sin(-.20) + py * Math.cos(-.20) }, 20 * (1 - t) + 4, WHITE);
  ctx.shadowBlur = 0;
}

function scatter(ctx, spark, t) {
  const distance = easeOut(t);
  const point = { x: spark.x + spark.dx * distance, y: spark.y + spark.dy * distance + t ** 2 * (spark.gem ? 125 : 36) };
  ctx.globalAlpha = (1 - t) ** .8 * (.67 + .33 * Math.cos(spark.phase + t * 11) ** 2);
  if (spark.ray) {
    const tail = { x: point.x - spark.dx * .13 * (1 - t), y: point.y - spark.dy * .13 * (1 - t) };
    stroke(ctx, tail, point, 2.4 * (1 - t) + .5, spark.color);
    ctx.globalAlpha *= .7;
  }
  const size = spark.size * (1 - t * .63);
  if (!spark.gem) {
    star(ctx, point, size, spark.color);
    return;
  }
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(spark.phase + t * 4.5);
  ctx.fillStyle = spark.color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * .58, -size * .14);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * .62, -size * .14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * .23, -size * .13);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * .29, -size * .10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function curve(flight, t) {
  const u = 1 - t;
  return {
    x: u ** 2 * flight.from.x + 2 * u * t * flight.bend.x + t ** 2 * flight.to.x,
    y: u ** 2 * flight.from.y + 2 * u * t * flight.bend.y + t ** 2 * flight.to.y,
  };
}

function comet(ctx, flight, t) {
  // The head accelerates toward the HUD. Older samples taper into a tail.
  const travel = t ** 1.18;
  const head = curve(flight, travel);
  for (let index = 7; index > 0; index--) {
    const a = curve(flight, clamp(travel - index * .026, 0, 1));
    const b = curve(flight, clamp(travel - (index - 1) * .026, 0, 1));
    ctx.globalAlpha = (1 - index / 8) * (1 - t * .47) * .75;
    stroke(ctx, a, b, flight.width * (1 - index / 9), flight.color);
  }
  ctx.globalAlpha = (1 - t * .55) * .96;
  ctx.shadowBlur = 10;
  ctx.shadowColor = flight.color;
  star(ctx, head, flight.width * .74, WHITE);
  ctx.shadowBlur = 0;
}

function landing(ctx, flight, t) {
  const radius = lerp(7, flight.width * 4.5, easeOut(t));
  const { x, y } = flight.to;
  ctx.globalAlpha = .82 * (1 - t);
  ctx.strokeStyle = flight.color;
  ctx.lineWidth = lerp(3, 1, t);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  const spin = t * 1.3 + flight.width;
  for (let index = 0; index < 5; index++) {
    const angle = spin + index * TAU / 5;
    star(ctx, { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) }, flight.width * (1 - t), index % 2 ? WHITE : flight.color);
  }
}

export function createImpactEffects(layer, scenery, reducedMotion) {
  const canvas = document.createElement('canvas');
  canvas.className = 'impact-canvas';
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return { hit() {}, clear() {}, clearPraise() {} };
  layer.prepend(canvas);
  const light = document.createElement('div');
  light.className = 'impact-scene-light';
  scenery.prepend(light);
  const items = [];
  let lighting;
  let frame = 0;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;

  function draw(now) {
    frame = 0;
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.clientWidth !== width || canvas.clientHeight !== height || scale !== pixelRatio) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      pixelRatio = scale;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }
    ctx.clearRect(0, 0, width, height);
    if (reducedMotion()) {
      items.length = 0;
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let index = items.length - 1; index >= 0; index--) {
      const effect = items[index];
      const age = Math.max(0, now - effect.start);
      if (age >= 1170) {
        items.splice(index, 1);
        continue;
      }
      if (age < 500) bloom(ctx, effect, age / 500);
      if (age < 480) rim(ctx, effect, age / 480);
      if (age < 440) streak(ctx, effect, age / 440, 0, GREEN);
      if (age < 535 && effect.strength > 1) streak(ctx, effect, age / 535, Math.PI, GOLD);
      if (effect.major && age >= 89 && age < 730) wave(ctx, effect, (age - 89) / 641, GREEN);
      if (effect.major && age >= 190 && age < 850) wave(ctx, effect, (age - 190) / 660, PINK);
      for (const ray of effect.rays) {
        const t = (age - ray.delay) / ray.duration;
        if (t > .01 && t < 1) beam(ctx, ray, t);
      }
      for (const spark of effect.sparks) {
        const t = (age - spark.delay) / spark.duration;
        if (t >= 0 && t < 1) scatter(ctx, spark, t);
      }
      for (const flight of effect.flights) {
        const t = (age - flight.delay) / flight.duration;
        if (t >= 0 && t < 1) comet(ctx, flight, t);
        const after = (age - flight.delay - flight.duration) / 310;
        if (flight.land && after >= 0 && after < 1) landing(ctx, flight, after);
      }
    }
    ctx.globalAlpha = 1;
    if (items.length) frame = requestAnimationFrame(draw);
  }

  function hit({ rect, score, combo, gems, pointsLabel, strength, major, praise }) {
    if (reducedMotion()) return false;
    const origin = center(rect);
    const size = Math.min(1, innerWidth / 480);
    const colors = [WHITE, GREEN, GOLD, WHITE, combo ? PINK : GOLD];
    const rayCount = major ? 12 : 7;
    const rays = Array.from({ length: rayCount }, (_, index) => {
      const angle = (index / rayCount) * TAU + Math.random() * .28;
      const distance = (major ? 175 + Math.random() * 154 : 95 + Math.random() * 83) * size;
      return {
        x: origin.x + Math.cos(angle) * rect.width * .39,
        y: origin.y + Math.sin(angle) * rect.height * .38,
        dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
        width: (major ? 6 + Math.random() * 11 : 4 + Math.random() * 5) * size,
        color: colors[index % colors.length], delay: 22 + Math.random() * 124, duration: 320 + Math.random() * 300,
      };
    });
    const sparks = Array.from({ length: Math.round(29 * strength) }, (_, index) => {
      const angle = Math.random() * TAU;
      const distance = (60 + Math.random() * 153) * size * strength;
      return {
        x: origin.x + Math.cos(angle) * rect.width * .35,
        y: origin.y + Math.sin(angle) * rect.height * .37,
        dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
        color: colors[index % colors.length], duration: 450 + Math.random() * 490,
        delay: Math.random() * 171, phase: Math.random() * TAU, size: (5 + Math.random() * 9) * size,
        ray: index % 3 === 0, gem: index % (major ? 3 : 7) === 0,
      };
    });
    const targets = [
      { rect: score, color: GOLD, land: true }, { rect: score, color: GOLD },
      combo ? { rect: combo, color: PINK, land: true } : { rect: score, color: GREEN },
      ...(major && combo ? [{ rect: combo, color: PLUM }, { rect: score, color: GOLD }] : []),
      ...(gems ? [{ rect: gems, color: PINK, land: true }, { rect: gems, color: PLUM }] : []),
    ];
    const flights = targets.map((target, index) => {
      const to = center(target.rect);
      const from = { x: origin.x + (index % 3 - 1) * rect.width * .23, y: origin.y - rect.height * .35 };
      return {
        from, to,
        bend: { x: lerp(from.x, to.x, .38) + (index % 2 ? 80 : -73) * size, y: lerp(from.y, to.y, .64) - 46 * size },
        width: (8 + index % 3 * 2) * size, delay: 60 + index * 31, duration: 405 + index % 3 * 50,
        color: target.color, land: target.land,
      };
    });
    items.push({ ...origin, width: rect.width, height: rect.height, rays, sparks, flights, strength, major, start: performance.now() });
    if (items.length > 4) items.shift();
    if (!frame) frame = requestAnimationFrame(draw);

    const popup = document.createElement('strong');
    popup.className = 'floating-score hit-score';
    popup.textContent = pointsLabel;
    popup.style.left = `${clamp(rect.right - rect.width * .22, 38, innerWidth - 38)}px`;
    popup.style.top = `${rect.top + 6}px`;
    layer.append(popup);
    popup.addEventListener('animationend', () => popup.remove(), { once: true });
    setTimeout(() => popup.remove(), 820);

    if (major) {
      light.style.setProperty('--beam-x', `${origin.x}px`);
      light.style.setProperty('--beam-y', `${origin.y}px`);
      lighting?.cancel();
      lighting = light.animate([{ opacity: 0 }, { opacity: .84, offset: .15 }, { opacity: .24, offset: .55 }, { opacity: 0 }], 1040);
    }
    return praise ? showPraise(praise) : false;
  }

  function clearPraise() {
    layer.querySelector('.impact-praise')?.remove();
  }

  function showPraise({ label, detail, icon, top, clearance }) {
    if (clearance < (innerWidth > 700 ? 96 : 68)) return false;
    clearPraise();
    const praise = document.createElement('div');
    praise.className = 'impact-praise';
    praise.style.top = `${top + Math.min(16, (clearance - 68) / 2)}px`;
    const image = document.createElement('img');
    image.src = `assets/${icon}.png`;
    image.alt = '';
    const words = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = label;
    const subline = document.createElement('small');
    subline.textContent = detail;
    words.append(title, subline);
    praise.append(image, words);
    layer.append(praise);
    praise.addEventListener('animationend', () => praise.remove(), { once: true });
    setTimeout(() => praise.remove(), 1450);
    return true;
  }

  function clear() {
    items.length = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    ctx.clearRect(0, 0, width, height);
    layer.querySelectorAll('.hit-score').forEach(popup => popup.remove());
    clearPraise();
    lighting?.cancel();
    lighting = undefined;
  }

  return { hit, clear, clearPraise };
}
