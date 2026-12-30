// 純計算，不碰畫面。角度口徑：0° ＝ 手臂完全伸直，越彎數字越大，負數 ＝ 超過伸直（過伸）。
const DEG = 180 / Math.PI;

export const median = a => {
  const s = [...a].sort((x, y) => x - y), n = s.length;
  return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN;
};
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 上臂方向轉到前臂方向的帶正負角度（畫面座標，單位是像素，不能用 0–1 的比例座標）
export function signedAngle(s, e, w) {
  const ux = e[0] - s[0], uy = e[1] - s[1], vx = w[0] - e[0], vy = w[1] - e[1];
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * DEG;
}

// 沿著 a→b 的一段，量出手臂輪廓左右兩邊的正中間，再擬合成一條直線
export function midline(mask, mw, mh, k, a, b, t0, t1) {
  const A = [a[0] * k, a[1] * k], B = [b[0] * k, b[1] * k];
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  if (L < 12) return null;
  const nx = -dy / L, ny = dx / L, lim = L * 0.42;
  const at = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || j < 0 || i >= mw - 1 || j >= mh - 1) return 0;
    const u = x - i, v = y - j, q = j * mw + i;
    return mask[q] * (1 - u) * (1 - v) + mask[q + 1] * u * (1 - v) + mask[q + mw] * (1 - u) * v + mask[q + mw + 1] * u * v;
  };
  const edge = (x, y, s) => {
    let p = at(x, y);
    for (let d = 0.5; d <= lim; d += 0.5) {
      const q = at(x + nx * d * s, y + ny * d * s);
      if (q < 0.5) return d - 0.5 + 0.5 * (p - 0.5) / (p - q);
      p = q;
    }
    return null; // 這一側碰不到邊，代表和身體或另一段手臂黏在一起
  };
  const pts = [], ts = [], ws = [];
  let tried = 0;
  for (let t = t0; t <= t1 + 1e-6; t += 0.04) {
    tried++;
    let x = A[0] + dx * t, y = A[1] + dy * t, off = 0;
    if (at(x, y) < 0.5) { // 點落在手臂外面：往兩側找最近的手臂
      for (let d = 1; d <= lim * 0.7 && !off; d++) for (const q of [d, -d]) if (!off && at(x + nx * q, y + ny * q) >= 0.5) off = q;
      if (!off) continue;
      x += nx * off; y += ny * off;
    }
    const r = edge(x, y, 1), l = edge(x, y, -1);
    if (r == null || l == null) continue;
    const o = (r - l) / 2;
    pts.push([x + nx * o, y + ny * o]); ts.push(t); ws.push(r + l);
  }
  if (pts.length < Math.max(6, tried * 0.6)) return null;
  let mx = 0, my = 0;
  for (const p of pts) { mx += p[0]; my += p[1]; }
  mx /= pts.length; my /= pts.length;
  let xx = 0, xy = 0, yy = 0;
  for (const p of pts) { const u = p[0] - mx, v = p[1] - my; xx += u * u; xy += u * v; yy += v * v; }
  const th = 0.5 * Math.atan2(2 * xy, xx - yy);
  let vx = Math.cos(th), vy = Math.sin(th);
  if (vx * dx + vy * dy < 0) { vx = -vx; vy = -vy; }
  // 每往前一個手臂長度，輪廓寬度變化多少（相對於手臂長度）；寬鬆袖子會明顯一頭大一頭小
  const tm = ts.reduce((a, b) => a + b, 0) / ts.length, wm = ws.reduce((a, b) => a + b, 0) / ws.length;
  let tw = 0, tt = 0;
  ts.forEach((t, i) => { tw += (t - tm) * (ws[i] - wm); tt += (t - tm) ** 2; });
  return { p: [mx / k, my / k], v: [vx, vy], taper: tw / tt / L, width: wm / L };
}

const onLine = (l, q) => {
  const t = (q[0] - l.p[0]) * l.v[0] + (q[1] - l.p[1]) * l.v[1];
  return [l.p[0] + l.v[0] * t, l.p[1] + l.v[1] * t];
};
const mix = (a, b, f) => [a[0] * (1 - f) + b[0] * f, a[1] * (1 - f) + b[1] * f];

// 把關節點修正到手臂正中線上。
// 半彎以內用中線比較準；彎很多時上臂和前臂輪廓會黏在一起，改回用關節點。
export function refine(pts, mask, mw, mh, k) {
  const [s, e, w] = pts, lm = Math.abs(signedAngle(s, e, w));
  const out = { pts, landmark: signedAngle(s, e, w), midline: null, loose: false };
  if (!mask) return out;
  const f = Math.max(0, Math.min(1, (115 - lm) / 20)); // 95° 以下全用中線，115° 以上全用關節點
  if (!f) return out;
  const U = midline(mask, mw, mh, k, s, e, 0.4, 0.86), F = midline(mask, mw, mh, k, e, w, 0.14, 0.9);
  if (!U || !F) return out;
  // 寬鬆袖子的正中線不是手臂的正中線，會偏十幾度，這時改用關節點
  if (Math.abs(U.taper) > 0.2 || U.width > 0.38 || Math.abs(F.taper) > 0.3 || F.width > 0.38) { out.loose = true; return out; }
  const e1 = onLine(U, e), e2 = onLine(F, e);
  let E = mix(e1, e2, 0.5);
  const cr = U.v[0] * F.v[1] - U.v[1] * F.v[0];
  if (Math.abs(cr) > 0.35) { // 夾角夠大時，兩條線的交點就是手肘
    const t = ((F.p[0] - U.p[0]) * F.v[1] - (F.p[1] - U.p[1]) * F.v[0]) / cr;
    const X = [U.p[0] + U.v[0] * t, U.p[1] + U.v[1] * t];
    if (dist(X, e) < dist(s, e) * 0.35) E = X;
  }
  // 肩膀端與手腕端照中線方向放，三個點連起來的角度就等於兩條中線的夾角
  const lu = dist(s, e), lf = dist(e, w);
  const m = [[E[0] - U.v[0] * lu, E[1] - U.v[1] * lu], E, [E[0] + F.v[0] * lf, E[1] + F.v[1] * lf]];
  out.midline = signedAngle(...m);
  out.pts = pts.map((p, i) => mix(p, m[i], f));
  return out;
}

// 判斷「彎到最多／伸到最直，而且停住了」
export class Hold {
  constructor(phase, { need = 1300, tol = 6, warm = 1500 } = {}) {
    Object.assign(this, { phase, need, tol, warm, buf: [], t0: null, start: null, ext: null });
  }
  // 回傳 0–1 的進度，1 ＝ 可以拍了
  push(t, a) {
    if (this.t0 == null) { this.t0 = t; this.start = a; this.ext = a; }
    const up = this.phase === 'bend';
    this.ext = up ? Math.max(this.ext, a) : Math.min(this.ext, a);
    this.buf.push([t, a]);
    while (this.buf.length && t - this.buf[0][0] > this.need + 400) this.buf.shift();
    const el = t - this.t0, moved = Math.abs(this.ext - this.start) >= 12;
    if (el < this.warm || (!moved && el < 7000)) return 0; // 還沒開始動，先等等
    let lo = a, hi = a, from = t;
    for (let i = this.buf.length - 1; i >= 0; i--) {
      const [bt, ba] = this.buf[i];
      lo = Math.min(lo, ba); hi = Math.max(hi, ba);
      if (hi - lo > this.tol || (up ? ba < this.ext - this.tol : ba > this.ext + this.tol)) break;
      from = bt;
    }
    return Math.min(1, (t - from) / this.need);
  }
}

// 和之前比：差距沒超過量測誤差就說「差不多」，不把誤差當成進步
export const NOISE = 5;
export function compare(cur, prev) {
  const f = d => (d >= NOISE ? 1 : d <= -NOISE ? -1 : 0);
  const bend = Math.round(cur.b) - Math.round(prev.b), straight = Math.round(prev.s) - Math.round(cur.s);
  return { bend, straight, bendT: f(bend), straightT: f(straight) };
}
// 最早幾次的平均對最近幾次的平均（最多各 3 次，前後不重複）
export function progress(recs) {
  const n = Math.min(3, Math.floor(recs.length / 2));
  if (!n) return null;
  const av = (a, k) => a.reduce((x, r) => x + r[k], 0) / a.length;
  const A = recs.slice(0, n), B = recs.slice(-n);
  const from = { b: av(A, 'b'), s: av(A, 's') }, to = { b: av(B, 'b'), s: av(B, 's') };
  return { n, from, to, ...compare(to, from) };
}

const p2 = n => String(n).padStart(2, '0');
export const stamp = t => {
  const d = new Date(t);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const HEAD = '時間,手臂,彎到(度),伸到(度),活動範圍(度),量幾下,手動調整';
export const toCSV = recs => '\ufeff' + [HEAD, ...recs.map(r =>
  [stamp(r.t), r.a === 'L' ? '左手' : '右手', r.b, r.s, r.b - r.s, r.n, r.m ? '是' : ''].join(','))].join('\r\n') + '\r\n';
export function fromCSV(text) {
  const out = [];
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const c = line.split(',').map(x => x.trim().replace(/^"|"$/g, ''));
    // 試算表另存後日期可能變成 2027/1/5 9:03
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(c[0] || '');
    if (!m || !/^[左右]手$/.test(c[1])) continue;
    const b = Number(c[2]), s = Number(c[3]);
    if (c[2] === '' || c[3] === '' || !(b >= -40 && b <= 180) || !(s >= -40 && s <= 180)) continue;
    out.push({ t: +new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)), a: c[1] === '左手' ? 'L' : 'R', b, s, n: Number(c[5]) || 1, m: c[6] === '是' ? 1 : 0 });
  }
  return out;
}
export function merge(a, b) {
  const m = new Map();
  for (const r of [...a, ...b]) { const k = Math.floor(r.t / 1000) + r.a; if (!m.has(k)) m.set(k, r); }
  return [...m.values()].sort((x, y) => x.t - y.t);
}
