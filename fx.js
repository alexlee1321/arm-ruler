// 煙火：只在量好和存好的時候放幾秒，放完就停，不會一直吃電
import { STICKERS } from './robot.js?v=2';
const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
const icons = new Image(); icons.src = 'art/icons.webp';
const rnd = (a, b) => a + Math.random() * (b - a), still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const dots = {}; // 顏色 → 光點小圖
const dot = c => dots[c] ||= (() => { const s = document.createElement('canvas'), x = s.getContext('2d'); s.width = s.height = 32; const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.22, `rgb(${c})`); g.addColorStop(.5, `rgba(${c},.28)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return s; })();
const snap = v => Math.min(255, Math.round(v / 51) * 51);
const shapes = {};
function shape(n) { // 把霓虹圖案變成一群光點
  if (shapes[n]) return shapes[n]; if (!icons.complete || !icons.naturalWidth) return null;
  const s = 96, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), w = icons.naturalWidth / 4, h = icons.naturalHeight / 2; c.width = c.height = s;
  x.drawImage(icons, n % 4 * w, (n > 3 ? 1 : 0) * h, w, h, 0, 0, s, s); const d = x.getImageData(0, 0, s, s).data, p = [];
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = (j * s + i) * 4; if (d[k + 3] > 150 && (i + j) % 2) p.push([(i / s - .5) * 2, (j / s - .5) * 2, [d[k], d[k + 1], d[k + 2]].map(snap).join()]); }
  while (p.length > 620) p.splice(Math.floor(Math.random() * p.length), 1);
  return shapes[n] = p;
}
let live = [], raf = 0, last = 0;
function frame(t) {
  const r = Math.min(1.5, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; live = live.filter(f => f(dt, W, H)); cx.globalAlpha = 1;
  if (live.length) raf = requestAnimationFrame(frame); else { raf = 0; cx.clearRect(0, 0, W, H); cv.style.display = 'none'; }
}
const add = f => { live.push(f); cv.style.display = 'block'; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
export const stopFx = () => { live = []; };
// at ＝ [x, y] 佔畫面的比例；size 佔短邊的比例；n 是貼紙編號，不給就是圓形煙火
export function firework([ax, ay], size = .3, n = null, wait = 0, boom) {
  if (still()) return;
  let t = -wait, pts = null; const C = ['255,197,77', '255,107,74', '80,220,255', '200,120,255', '120,255,150'][Math.floor(rnd(0, 5))];
  add((dt, W, H) => {
    t += dt; if (t < 0) return true; const up = .75, R = Math.min(W, H) * size, X = ax * W, Y = ay * H;
    if (t < up) { const e = 1 - (1 - t / up) ** 2; for (let i = 0; i < 9; i++) { const y = H + (Y - H) * Math.max(0, e - i * .018); cx.globalAlpha = 1 - i / 9; const z = 20 - i * 1.6; cx.drawImage(dot('255,204,102'), X + Math.sin(y / 24) * 2 - z / 2, y - z / 2, z, z); } return true; }
    if (!pts) {
      boom?.(); const s = n == null ? null : shape(n % STICKERS); pts = [];
      if (s) for (const [x, y, c] of s) pts.push([x * R, y * R, c, rnd(0, 6), rnd(.8, 1.2), 1]);
      for (let i = 0; i < (s ? 70 : 170); i++) { const a = rnd(0, 6.283), v = Math.sqrt(Math.random()) * R * (s ? 1.5 : 1.05); pts.push([Math.cos(a) * v, Math.sin(a) * v, i % 4 ? C : '255,255,255', rnd(0, 6), rnd(.6, 1.1), 0]); }
    }
    const a = t - up, open = 1 - Math.exp(-a * 5), flash = Math.max(0, 1 - a * 2.6); if (a > 3.9) return false;
    if (flash) { cx.globalAlpha = flash * .55; const z = R * 3; cx.drawImage(dot(C), X - z / 2, Y - z / 2, z, z); }
    for (const [x, y, c, ph, k, hold] of pts) {
      const end = hold ? 2.4 : .5, f = Math.max(0, a - end - ph * .06), al = Math.max(0, 1 - f / (hold ? 1.1 : 1.3)) * (.75 + .25 * Math.sin(a * 12 + ph * 9)); if (al <= 0) continue;
      const z = (hold ? Math.max(5, R * .055) : Math.max(5, R * .045)) * k * (1 + flash); cx.globalAlpha = al; cx.drawImage(dot(c), X + x * open - z / 2, Y + y * open + f * f * R * .35 - z / 2, z, z);
    }
    return true;
  });
}
