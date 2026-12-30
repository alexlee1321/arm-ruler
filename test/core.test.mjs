import test from 'node:test'; import assert from 'node:assert/strict';
import { signedAngle, midline, refine, Hold, compare, progress, toCSV, fromCSV, merge, median } from '../core.js';
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} 應該接近 ${b}（容許 ${t}）`);
const R = Math.PI / 180;
// 畫一隻已知角度的假手臂輪廓
function arm(flex, th = 16, jitter = 0) {
  const W = 640, H = 480, s = [150, 300], e = [290, 300], a = -flex * R, w = [e[0] + 130 * Math.cos(a), e[1] + 130 * Math.sin(a)], m = new Float32Array(W * H);
  const d = (x, y, p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(-.3, Math.min(1.3, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t); };
  const lim = (x, y, p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = Math.max(0, Math.min(1, th - Math.min(lim(x, y, s, e), lim(x, y, e, w)) + .5));
  return { W, H, m, pts: [s, [e[0] + jitter, e[1] + jitter], w] };
}
test('角度：0＝伸直，方向帶正負', () => { near(signedAngle([0, 0], [1, 0], [2, 0]), 0, 1e-9); near(signedAngle([0, 0], [1, 0], [1, -1]), -90, 1e-9); near(signedAngle([0, 0], [1, 0], [1, 1]), 90, 1e-9); });
test('關節點偏 6 像素時，中線能修正回來', () => { for (const f of [-8, 0, 5, 20, 45, 70, 90]) { const a = arm(f, 16, 6), r = refine(a.pts, a.m, a.W, a.H, 1); assert.notEqual(r.midline, null); near(-signedAngle(...r.pts), f, 1.5); } });
test('關節點整個落在手臂外面，也找得回來', () => { for (const f of [0, 8, 30]) { const a = arm(f, 14); a.pts[0] = [150, 278]; a.pts[1] = [290, 281]; const r = refine(a.pts, a.m, a.W, a.H, 1); near(-r.midline, f, 1.5); } });
test('寬鬆袖子會被認出來，改用關節點', () => { const a = arm(20, 32), r = refine(a.pts, a.m, a.W, a.H, 1); assert.equal(r.loose, true); near(-signedAngle(...r.pts), 20, .5); assert.equal(refine(arm(20).pts, arm(20).m, 640, 480, 1).loose, false); });
test('彎很多時改用關節點，不會壞掉', () => { for (const f of [120, 140]) { const a = arm(f), r = refine(a.pts, a.m, a.W, a.H, 1); near(-signedAngle(...r.pts), f, .5); } });
test('沒有輪廓時照用關節點；空輪廓量不到中線', () => { const a = arm(10); assert.deepEqual(refine(a.pts, null).pts, a.pts); assert.equal(midline(new Float32Array(a.W * a.H), a.W, a.H, 1, a.pts[0], a.pts[1], .4, .86), null); });
const feed = (h, f, end = 12000) => { for (let t = 0; t < end; t += 33) if (h.push(t, f(t)) >= 1) return t; return null; };
test('停住：彎到最多並停住才拍', () => {
  assert.ok(feed(new Hold('bend'), t => Math.min(130, t / 20)) > 2600);
  assert.equal(feed(new Hold('bend'), t => 70 + 60 * Math.sin(t / 500)), null, '一直動不能拍');
  const t = feed(new Hold('bend'), t => t < 2500 ? t / 20 : t < 5000 ? 90 : Math.min(125, 90 + (t - 5000) / 20)); assert.ok(t);
  assert.equal(feed(new Hold('straight'), t => 120, 6900), null, '還沒開始伸，不能拍');
  assert.ok(feed(new Hold('straight'), t => Math.max(5, 120 - t / 20)) > 2300);
  assert.equal(feed(new Hold('bend'), t => t < 1500 ? t / 12 : t < 1700 ? 125 : 90, 6900), null, '放鬆退回來不能當最大值');
});
test('比較：5 度內算差不多；伸直是數字變小才算進步', () => {
  assert.deepEqual(compare({ b: 124, s: 12 }, { b: 120, s: 15 }), { bend: 4, straight: 3, bendT: 0, straightT: 0 });
  assert.deepEqual(compare({ b: 130, s: 5 }, { b: 120, s: 15 }), { bend: 10, straight: 10, bendT: 1, straightT: 1 });
  assert.equal(compare({ b: 110, s: 25 }, { b: 120, s: 15 }).straightT, -1);
  assert.equal(progress([{ b: 1, s: 1 }]), null);
  const p = progress([100, 104, 102, 110, 120, 122, 121].map((b, i) => ({ b, s: 30 - i * 3 }))); assert.equal(p.n, 3); assert.equal(p.bend, 19); assert.equal(p.straight, 12);
});
test('匯出再匯入，資料一模一樣；重複不會變兩筆', () => {
  const r = [{ t: +new Date(2027, 0, 5, 9, 3, 7), a: 'L', b: 128, s: 12, n: 3, m: 0 }, { t: +new Date(2027, 0, 6, 9, 3, 7), a: 'R', b: 140, s: -4, n: 1, m: 1 }];
  assert.deepEqual(fromCSV(toCSV(r)), r); assert.equal(merge(r, fromCSV(toCSV(r))).length, 2);
  assert.equal(fromCSV('時間,手臂\n亂寫,左手,1,2\n2027/1/5 9:03,左手,128,12,116,3,\n2027-01-05 09:03,左手,,5').length, 1);
});
test('中位數', () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5); });
