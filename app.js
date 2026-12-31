import { median, dist, signedAngle, refine, Hold, compare, progress, stamp, toCSV, fromCSV, merge } from './core.js';
import { robot, sticker, STICKERS } from './robot.js?v=2';
import { firework, stopFx } from './fx.js?v=2';
import { loadPose } from './pose.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const INK = '#17324D', TAPE = '#FFC928', RED = '#EF4B33', TEAL = '#0F7C86';
const HAND = { L: '左手', R: '右手' };
const deg = n => { const v = Math.round(n); return (v < 0 ? '−' + -v : v) + '°'; };

/* ---------- 存檔 ---------- */
const KEY = 'armruler_v1';
let db = { recs: [], set: { reps: 3, voice: 1, cam: 'user' }, seen: 0 };
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.recs)) db = { ...db, ...d, set: { ...db.set, ...d.set } }; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { toast('存不進去，這台裝置的空間可能滿了'); return false; } };
const of = a => db.recs.filter(r => r.a === a);

/* ---------- 聲音 ---------- */
let ac = null;
const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} };
// iPad 規定第一句話要在手指按下的當下說，所以先說一句無聲的，等鏡頭開好後才說得出聲音
function primeVoice() {
  if (!db.set.voice || !window.speechSynthesis) return;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'zh-TW'; speechSynthesis.speak(u); } catch {}
}
function boom() { // 煙火聲
  if (!ac || !db.set.voice) return;
  const t = ac.currentTime, n = ac.sampleRate * .9 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(90, t + .8); g.gain.value = .5;
  s.connect(f).connect(g).connect(ac.destination); s.start(t);
}
function beep(...notes) {
  if (!ac || !db.set.voice) return;
  notes.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .11;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .25);
  });
}
let lastSay = '';
function say(text, spoken = text, force) {
  $('#say').textContent = text;
  if (!db.set.voice || !window.speechSynthesis || (spoken === lastSay && !force)) return;
  lastSay = spoken;
  try {
    const u = new SpeechSynthesisUtterance(spoken), vs = speechSynthesis.getVoices();
    const v = vs.find(v => /zh[-_](TW|Hant)/i.test(v.lang)) || vs.find(v => /^(zh|cmn)/i.test(v.lang));
    if (v) u.voice = v;
    u.lang = v?.lang || 'zh-TW'; u.rate = .95; u.pitch = 1.15;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch {}
}
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }

/* ---------- 換頁 ---------- */
function go(id) {
  if (id !== 'cam') stopCam();
  stopFx(); document.body.dataset.at = id;
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  scrollTo(0, 0);
  ({ home: showHome, log: showLog, set: showSet }[id])?.();
}
let next = null;
$$('[data-go]').forEach(b => b.onclick = () => {
  if (next && b.id === 'helpOK') { const a = next; next = null; return startCam(a); }
  next = null; go(b.dataset.go);
});

/* ---------- 首頁 ---------- */
const DOWN = [10, -76]; // 手臂自然垂下
const hero = robot($('#hero'), 'L'), helpBot = robot($('#helpBot'), 'L', { l: 78 }), resBot = robot($('#resBot'), 'L', { l: 112, r: 112, lift: 14, dial: false }), loadBot = robot($('#loadBot'), 'L', { dial: false });
helpBot.set('R', ...DOWN);
// 首頁的機甲重演上次的角度：彎到最多、伸到最直；還沒量過就示範動作。點一下換另一台
let heroArm = 'L', heroRun = 0;
function showHero(arm) {
  heroArm = arm; const id = ++heroRun, side = arm, other = arm === 'L' ? 'R' : 'L', r = of(arm).at(-1), hi = Math.min(150, r ? r.b : 128), lo = Math.max(-10, r ? r.s : 0), ease = k => k * k * (3 - 2 * k), c = k => ease(Math.min(1, Math.max(0, k)));
  hero.who(arm); hero.set(other, ...DOWN);
  const T = $('#heroT'), put = (v, w) => { hero.set(side, v, 0); const s = r ? w : HAND[arm]; if (T.textContent !== s) T.textContent = s; };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return put(hi, r && `彎到 ${deg(r.b)}`);
  const t0 = performance.now();
  (function f(t) {
    if (id !== heroRun || !$('#home').classList.contains('on')) return;
    const s = Math.max(0, (t - t0) / 1000) % 7.2, k = s < 3.6 ? c((s - .5) / 1.4) : 1 - c((s - 3.6) / 1.4);
    put(lo + (hi - lo) * k, r && (s > 1 && s < 4.2 ? `彎到 ${deg(r.b)}` : `伸到 ${deg(r.s)}`)); requestAnimationFrame(f);
  })(t0);
}
$('#heroB').onclick = () => showHero(heroArm === 'L' ? 'R' : 'L');
const stickerNo = t => { const d = new Date(t); return (d.getDate() * 5 + d.getMonth()) % STICKERS; };
const dayKey = t => stamp(t).slice(0, 10);
function showHome() {
  for (const b of $$('.go')) {
    const r = of(b.dataset.arm).at(-1);
    b.querySelector('span').textContent = r ? `上次 彎\u00a0${deg(r.b)} 伸\u00a0${deg(r.s)}` : '還沒量過';
  }
  const now = new Date(), days = new Set(db.recs.map(r => dayKey(r.t))), y = now.getFullYear(), m = now.getMonth();
  const today = days.has(dayKey(now)), key = d => dayKey(new Date(y, m, d));
  $('#hello').textContent = today ? '今天的貼紙已經掛上去了！' : '練完了嗎？來掛今天的貼紙！';
  $('.board h2').textContent = `${m + 1} 月量過的日子`;
  document.body.classList.toggle('dawn', today); // 今天量過，天就亮了
  let h = '', got = 0;
  for (let d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++) {
    const hit = days.has(key(d)); got += hit;
    h += `<i class="${hit ? 'hit' : ''}${d === now.getDate() ? ' now' : ''}" title="${m + 1}/${d}">${hit ? sticker(stickerNo(new Date(y, m, d))) : d}</i>`;
  }
  $('.pegs').innerHTML = h + `<b>${got} 天</b>`;
  const did = a => { const r = of(a).at(-1); return r && dayKey(r.t) === dayKey(now); };
  showHero(did('L') && !did('R') ? 'R' : 'L');
}
const showDawn = () => document.body.classList.toggle('dawn', db.recs.some(r => dayKey(r.t) === dayKey(Date.now())));
$$('.go').forEach(b => b.onclick = () => {
  if (!db.seen) { db.seen = 1; store(); next = b.dataset.arm; return go('help'); }
  startCam(b.dataset.arm);
});

/* ---------- 相機 ---------- */
const video = $('#video'), over = $('#over'), oc = over.getContext('2d'), tape = $('#tape'), tc = tape.getContext('2d');
let P = null, stream = null, run = 0, lock = null, M = null, mini = robot($('#mini'), 'L', { dial: false });

const camErr = e => ({
  NotAllowedError: '相機沒有開放。請到「設定 → Safari → 相機」選「允許」，再重新整理這一頁。',
  NotFoundError: '這台裝置找不到相機。', NotReadableError: '相機正被其他程式使用，請關掉那個程式再試。',
}[e?.name] || (navigator.mediaDevices ? '相機打不開，請重新整理這一頁再試一次。' : '這個瀏覽器不能用相機，請用 Safari 或 Chrome 開 https 開頭的網址。'));

async function openStream() {
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  const v = { facingMode: { ideal: db.set.cam }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } };
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); }
  catch (e) { if (e?.name !== 'OverconstrainedError') throw e; s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
  return s;
}
async function attach(s) {
  stream = s;
  const face = s.getVideoTracks()[0].getSettings?.().facingMode;
  M.mir = (face || db.set.cam) !== 'environment';
  video.classList.toggle('mir', M.mir);
  video.srcObject = s;
  await video.play().catch(() => {});
}

async function startCam(arm) {
  wake(); primeVoice(); lastSay = '';
  const id = ++run;
  M = { arm, mir: true, phase: 'ready', dir: arm === 'L' ? -1 : 1, reps: [], cur: {}, pool: [], okAt: null, med: [], fails: 0 };
  mini.who(arm); loadBot.who(arm); for (const s of ['L', 'R']) loadBot.set(s, 0);
  go('cam'); $('#cam').className = 'screen on';
  $('#load').classList.add('on'); $('#loadB').style.width = 0; $('#loadB').parentNode.style.visibility = '';
  $('#loadT').textContent = P ? '開啟相機…' : '量量正在準備，第一次要下載約 20 MB，之後就很快。';
  $('#deg').textContent = '--'; $('#degL').textContent = HAND[arm]; dots();
  try {
    if (!navigator.mediaDevices) throw new Error('no camera');
    const s = await openStream();
    if (id !== run) return s.getTracks().forEach(t => t.stop());
    await attach(s);
  } catch (e) { if (id === run) fail(camErr(e)); return; }
  try {
    P = await loadPose(p => { if (id !== run) return; $('#loadB').style.width = p * 100 + '%'; loadBot.set('L', p * 130); loadBot.set('R', p * 130); if (p >= 1) $('#loadT').textContent = '快好了…'; });
  } catch (e) { console.error(e); if (id === run) fail('準備的檔案沒有下載完整，請確認網路後再試一次。'); return; }
  if (id !== run) return;
  $('#load').classList.remove('on');
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  say('站好，手往旁邊抬平，手心朝天花板', `我們來量${HAND[arm]}。站好，手往旁邊抬平，手心朝天花板。`);
  loop(id);
}
function fail(m) { $('#loadT').textContent = m; $('#loadB').parentNode.style.visibility = 'hidden'; stream?.getTracks().forEach(t => t.stop()); stream = null; }
function stopCam() {
  run++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
  lock?.release?.().catch?.(() => {}); lock = null;
  try { speechSynthesis.cancel(); } catch {}
}
$('#camX').onclick = $('#loadX').onclick = () => go('home');
$('#flip').onclick = async () => {
  db.set.cam = db.set.cam === 'user' ? 'environment' : 'user'; store();
  const id = run;
  try { const s = await openStream(); if (id !== run) return s.getTracks().forEach(t => t.stop()); await attach(s); M.okAt = null; } catch (e) { if (id === run) { $('#load').classList.add('on'); fail(camErr(e)); } }
};
document.addEventListener('visibilitychange', () => { if (document.hidden && $('#cam').classList.contains('on')) go('home'); });

/* ---------- 每一格畫面 ---------- */
let lastT = -1, errs = 0;
function loop(id) {
  if (id !== run) return;
  if (M.phase !== 'calc' && video.readyState >= 2 && video.currentTime !== lastT) {
    lastT = video.currentTime;
    let res = null;
    try { res = P.live.detectForVideo(video, performance.now()); errs = 0; }
    catch (e) { if (++errs === 3) { const ph = M.phase; M.phase = 'calc'; P.slow('live').then(() => { if (id === run) M.phase = ph; }); } }
    frame(res?.landmarks?.[0], performance.now());
  }
  requestAnimationFrame(() => loop(id));
}

// 只看要量的那隻手：肩膀、手肘、手腕
function pick(lm, W, H, arm) { return (arm === 'L' ? [11, 13, 15] : [12, 14, 16]).map(i => Object.assign([lm[i].x * W, lm[i].y * H], { v: lm[i].visibility ?? 1 })); }

function problem(p, W, H) {
  if (!p || p.some(q => q.v < .5)) return ['讓我看到整隻手', '讓我看到整隻手'];
  const mg = .015;
  if (p.some(q => q[0] < W * mg || q[0] > W * (1 - mg) || q[1] < H * mg || q[1] > H * (1 - mg))) return ['手跑出畫面了，退後一點', '手跑出畫面了，退後一點'];
  if (dist(p[0], p[1]) < Math.max(W, H) * .06) return ['太遠了，靠近一點', '太遠了，靠近一點'];
  const up = Math.acos((p[1][1] - p[0][1]) / dist(p[0], p[1])) * 180 / Math.PI; // 0 ＝ 手臂垂在身邊
  if (up < 45) return [`把${HAND[M.arm]}往旁邊抬高`, `把${HAND[M.arm]}往旁邊抬高`];
  return null;
}

function frame(lm, t) {
  const W = video.videoWidth, H = video.videoHeight, p = lm ? pick(lm, W, H, M.arm) : null;
  const bad = problem(p, W, H);
  let a = null, prog = 0;
  if (p && !p.some(q => q.v < .3)) {
    const raw = signedAngle(...p);
    // 手臂明顯彎起來的方向就是「彎」；伸直階段沿用同一個方向，才分得出過伸
    if (Math.abs(raw) > 30 && M.phase !== 'straight') M.dir = Math.sign(raw);
    M.med.push(raw * M.dir); if (M.med.length > 5) M.med.shift();
    const m = median(M.med); M.ema = M.ema == null || Math.abs(m - M.ema) > 25 ? m : M.ema + (m - M.ema) * .4;
    a = M.ema;
  } else { M.med = []; M.ema = null; }

  if (bad) {
    M.okAt = null; M.pool = []; if (M.hold) M.hold.buf = [];
    M.badAt ??= t;
    if (t - M.badAt > 900) say(...bad);
  } else {
    if (M.badAt != null && t - M.badAt > 900 && M.phase !== 'ready') ask(true);
    M.badAt = null;
    if (M.phase === 'ready') { M.okAt ??= t; if (t - M.okAt > 1200) begin('bend'); }
    else if (M.hold) {
      prog = M.hold.push(t, a);
      if (prog > .3 && t - (M.snapAt || 0) > 260) { M.snapAt = t; snap(p); }
      if (prog < .1) M.pool = [];
      if (prog >= 1) { snap(p); calc(); }
    }
  }
  $('#shot').disabled = !!bad || !M.hold;
  M.lastP = bad ? null : p;
  draw(p, a, prog, W, H, bad);
}

function begin(phase) {
  M.phase = phase; M.hold = new Hold(phase); M.pool = []; M.snapAt = 0;
  $('#cam').className = 'screen on ' + phase;
  $('#degL').textContent = phase === 'bend' ? '彎曲' : '伸直（0° 是全直）';
  ask(true); dots();
}
const ask = f => M.phase === 'bend' ? say('彎到最多，停住！', '慢慢彎，用手去摸肩膀。彎到最多，停住！', f)
  : say('伸到最直，停住！', '慢慢伸直，像要去摸牆壁。伸到最直，停住！', f);

function dots() {
  let h = ''; for (let i = 0; i < db.set.reps; i++) h += `<i class="${i < M.reps.length ? 'full' : i === M.reps.length && M.cur.bend ? 'half' : ''}"></i>`;
  $('#dots').innerHTML = h;
}

// 停住時留下幾張照片，最後用較準的模型精算
function snap(p) {
  const W = video.videoWidth, H = video.videoHeight, c = M.pool.length >= 4 ? M.pool.shift().c : document.createElement('canvas');
  const k = Math.min(1, 1280 / Math.max(W, H)); c.width = Math.round(W * k); c.height = Math.round(H * k);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  M.pool.push({ c, p: p.map(q => [q[0] * k, q[1] * k]) });
}
$('#shot').onclick = () => { if (M.hold && M.lastP && M.phase !== 'calc') { M.pool = []; snap(M.lastP); calc(); } };

// 同一張照片正著看一次、左右翻轉再看一次。兩次看到的位置一致才採用，角度取平均。
const flipC = document.createElement('canvas');
function look(c, arm, flip) {
  let src = c;
  if (flip) { flipC.width = c.width; flipC.height = c.height; const x = flipC.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); src = flipC; }
  const r = P.fine.detect(src), lm = r.landmarks?.[0], mk = r.segmentationMasks?.[0];
  try {
    if (!lm) return null;
    const q = pick(lm, c.width, c.height, flip ? (arm === 'L' ? 'R' : 'L') : arm);
    if (q.some(x => x.v < .3)) return null;
    let mask = null; try { mask = mk?.getAsFloat32Array(); } catch {}
    const o = refine(q.map(x => [x[0], x[1]]), mask, mk?.width, mk?.height, (mk?.width || 1) / c.width), back = p => (flip ? [c.width - p[0], p[1]] : p);
    return { lm: q.map(x => back([x[0], x[1]])), pts: o.pts.map(back), loose: o.loose };
  } finally { r.segmentationMasks?.forEach(m => m.close()); }
}
function measure(f, arm) {
  const a = look(f.c, arm, false), b = a && look(f.c, arm, true);
  if (!b) return null;
  const lim = dist(f.p[0], f.p[1]) * .35, far = (x, y) => x.some((q, i) => dist(q, y[i]) > lim);
  if (far(a.lm, b.lm) || far(a.lm, f.p) || Math.abs(signedAngle(...a.pts) - signedAngle(...b.pts)) > 15) return null;
  const pts = a.pts.map((q, i) => [(q[0] + b.pts[i][0]) / 2, (q[1] + b.pts[i][1]) / 2]);
  return { c: f.c, pts, raw: signedAngle(...pts), loose: a.loose || b.loose };
}

async function calc() {
  const id = run, phase = M.phase, pool = M.pool;
  M.phase = 'calc'; M.hold = null; M.pool = [];
  beep(660, 880); say('好，記住了！', '好！'); $('#shot').disabled = true;
  await new Promise(r => setTimeout(r, 60));
  let got = [], err = 0;
  for (const f of pool) {
    try { const m = measure(f, M.arm); if (m) got.push(m); } catch (e) { console.error(e); err++; }
    await new Promise(r => setTimeout(r)); if (id !== run) return;
  }
  if (err === pool.length) {
    try { await P.slow('fine'); if (id !== run) return; for (const f of pool) { const m = measure(f, M.arm); if (m) got.push(m); } } catch (e) { console.error(e); }
    if (id !== run) return;
  }
  let guess = false;
  if (!got.length) {
    if (++M.fails < 2) { begin(phase); say('這張沒看清楚，再停一次！', '這張沒看清楚，再停一次！', true); return; }
    got = pool.map(f => ({ c: f.c, pts: f.p, raw: signedAngle(...f.p) })); guess = true; // 連兩次看不清楚：先用即時的點，請大人調整
  }
  M.fails = 0;
  const raw = median(got.map(g => g.raw));
  if (phase === 'bend' && Math.abs(raw) > 30) M.dir = Math.sign(raw);
  const v = raw * M.dir, rep = got.reduce((x, y) => Math.abs(y.raw - raw) < Math.abs(x.raw - raw) ? y : x);
  M.cur[phase] = { v, c: rep.c, pts: rep.pts, dir: M.dir, guess, loose: rep.loose };
  if (phase === 'bend') return begin('straight');
  M.reps.push(M.cur); M.cur = {}; dots();
  if (M.reps.length < db.set.reps) return begin('bend');
  finish();
}

/* ---------- 相機上的圖 ---------- */
function fit(cv, cx) {
  const r = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h); return [w, h];
}
// 把捲尺貼在手臂上
function strips(cx, s, e, w, col) {
  const th = Math.max(8, Math.min(26, dist(s, e) * .15));
  for (const [a, b] of [[s, e], [e, w]]) {
    const L = dist(a, b); cx.save(); cx.translate(...a); cx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
    cx.globalAlpha = .88; cx.fillStyle = TAPE; cx.fillRect(0, -th / 2, L, th); cx.globalAlpha = 1;
    cx.strokeStyle = INK; cx.lineWidth = Math.max(2, th * .13); cx.strokeRect(0, -th / 2, L, th);
    cx.beginPath(); for (let i = 1, st = th * .5; i * st < L; i++) { cx.moveTo(i * st, -th / 2); cx.lineTo(i * st, -th / 2 + th * (i % 5 ? .3 : .55)); } cx.stroke(); cx.restore();
  }
  for (const [q, f] of [[s, '#fff'], [w, '#fff'], [e, col]]) { cx.beginPath(); cx.arc(...q, th * .62, 0, 7); cx.fillStyle = f; cx.fill(); cx.lineWidth = Math.max(2, th * .16); cx.strokeStyle = INK; cx.stroke(); }
}
// 量角器：從「完全伸直」的虛線到現在的前臂
function fan(cx, s, e, w, col) {
  const a0 = Math.atan2(e[1] - s[1], e[0] - s[0]), d = signedAngle(s, e, w) * Math.PI / 180, R = dist(e, w) * .62;
  cx.beginPath(); cx.moveTo(...e); cx.arc(...e, R, a0, a0 + d, d < 0); cx.closePath(); cx.globalAlpha = .4; cx.fillStyle = col; cx.fill(); cx.globalAlpha = 1;
  cx.setLineDash([9, 8]); cx.lineWidth = 4; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(...e); cx.lineTo(e[0] + Math.cos(a0) * R * 1.5, e[1] + Math.sin(a0) * R * 1.5); cx.stroke(); cx.setLineDash([]);
}
function draw(p, a, prog, W, H, bad) {
  const [w, h] = fit(over, oc), k = Math.min(w / W, h / H), ox = (w - W * k) / 2, oy = (h - H * k) / 2;
  const col = M.phase === 'straight' ? TEAL : RED, map = q => [ox + (M.mir ? W - q[0] : q[0]) * k, oy + q[1] * k];
  if (p && !p.some(q => q.v < .3)) {
    const [s, e, r] = p.map(map); oc.globalAlpha = bad ? .45 : 1;
    if (!bad) fan(oc, s, e, r, col); strips(oc, s, e, r, col);
    if (prog > 0) { oc.beginPath(); oc.arc(...e, Math.max(34, dist(s, e) * .34), -Math.PI / 2, -Math.PI / 2 + prog * 2 * Math.PI); oc.lineWidth = 12; oc.lineCap = 'round'; oc.strokeStyle = INK; oc.stroke(); oc.lineWidth = 7; oc.strokeStyle = '#fff'; oc.stroke(); }
    oc.globalAlpha = 1;
  }
  $('#deg').textContent = a == null || M.phase === 'ready' ? '--' : deg(a);
  const side = (M.arm === 'L') === M.mir ? 'L' : 'R'; // 機器人舉和畫面同一邊的手
  mini.set(side, Math.max(-10, Math.min(150, a ?? 0)), 0); mini.set(side === 'L' ? 'R' : 'L', ...DOWN);
  drawTape(a ?? 0, col);
}
function drawTape(a, col) {
  const [w, h] = fit(tape, tc), px = Math.max(8, w / 90), x = d => w / 2 + (d - a) * px;
  tc.fillStyle = TAPE; tc.fillRect(0, 0, w, h); tc.fillStyle = INK; tc.fillRect(0, 0, w, 4);
  tc.font = `${h * .36}px LiangLiang,sans-serif`; tc.textAlign = 'center'; tc.textBaseline = 'alphabetic';
  for (let d = Math.ceil(a - w / 2 / px); d <= a + w / 2 / px; d++) {
    if (d < -30 || d > 170) continue;
    const big = d % 10 === 0, mid = d % 5 === 0; tc.fillRect(x(d) - 1.5, 4, 3, h * (big ? .4 : mid ? .3 : .18));
    if (big) tc.fillText(d < 0 ? '−' + -d : d, x(d), h * .86);
  }
  tc.fillStyle = col; tc.beginPath(); tc.moveTo(w / 2 - 14, 0); tc.lineTo(w / 2 + 14, 0); tc.lineTo(w / 2, h * .5); tc.fill(); tc.strokeStyle = INK; tc.lineWidth = 3; tc.stroke();
}

/* ---------- 結果 ---------- */
let R = null;
function finish() {
  const pickRep = k => { const v = median(M.reps.map(r => r[k].v)), all = M.reps.map(r => r[k]); const near = all.reduce((x, y) => Math.abs(y.v - v) < Math.abs(x.v - v) ? y : x); return { ...near, p0: near.pts, v, v0: v, spread: Math.max(...all.map(x => x.v)) - Math.min(...all.map(x => x.v)), guess: all.some(x => x.guess), loose: all.some(x => x.loose) }; };
  R = { arm: M.arm, mir: M.mir, n: M.reps.length, bend: pickRep('bend'), straight: pickRep('straight'), manual: 0 };
  beep(523, 659, 784, 1047); const a = HAND[M.arm];
  go('result'); say('', `量好了！${a}彎到${Math.round(R.bend.v)}度，伸到${Math.round(R.straight.v) < 0 ? '負' : ''}${Math.abs(Math.round(R.straight.v))}度。做得好！`, true);
  resBot.who(R.arm); showResult();
  const land = innerWidth > innerHeight; // 放在機甲旁邊，不蓋住照片
  (land ? [[.17, .34], [.06, .16], [.29, .14]] : [[.5, .2], [.16, .12], [.84, .14]]).forEach((p, i) => firework(p, i ? .17 : .28, null, i * .5, boom));
}
function showResult() {
  $('#resT').textContent = `${HAND[R.arm]}量好了！`;
  for (const k of ['bend', 'straight']) { const f = $(`#result .${k}`); f.querySelector('b').textContent = deg(R[k].v); photo(f.querySelector('canvas'), R[k], k); }
  const prev = of(R.arm).at(-1), lines = [];
  if (R.bend.guess || R.straight.guess) lines.push('有照片看不太清楚，請按「調整三個點」確認位置。');
  else if (!R.manual && Math.max(R.bend.spread, R.straight.spread) > 10) lines.push(`${R.n} 次之間差了 ${Math.round(Math.max(R.bend.spread, R.straight.spread))}°，建議看一下照片上的點，或再量一次。`);
  if (!R.manual && (R.bend.loose || R.straight.loose)) lines.push('袖子好像有點寬，捲到肩膀附近會更準。');
  if (prev) {
    const c = compare({ b: R.bend.v, s: R.straight.v }, prev);
    const w = (t, d, up, dn) => t > 0 ? up.replace('#', Math.abs(d)) : t < 0 ? dn.replace('#', Math.abs(d)) : null;
    const b = w(c.bendT, c.bend, '比上次多彎 #°', '比上次少彎 #°'), s = w(c.straightT, c.straight, '比上次更直 #°', '離伸直比上次多 #°');
    lines.push(b || s ? [b, s].filter(Boolean).join('，') + '。' + (c.bendT < 0 || c.straightT < 0 ? '每天有高低很正常，看好幾次的趨勢就好。' : '') : '和上次差不多（相差 5° 以內當作沒有變化）。');
  } else lines.push('這是第一次紀錄，之後每次練完再量，就看得到變化。');
  $('#resN').textContent = lines.join('');
}
// 裁出手臂附近的正方形；回傳座標轉換給調整畫面用
function view(o, w, h) {
  const xs = o.p0.map(p => p[0]), ys = o.p0.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const L = dist(o.p0[0], o.p0[1]), k = Math.min(w / (Math.max(...xs) - Math.min(...xs) + L * .9), h / (Math.max(...ys) - Math.min(...ys) + L * .9));
  const m = R.mir ? -1 : 1;
  return { k, m, to: p => [w / 2 + (p[0] - cx) * k * m, h / 2 + (p[1] - cy) * k], from: q => [(q[0] - w / 2) / k / m + cx, (q[1] - h / 2) / k + cy], cx, cy };
}
function paint(cx, o, v, w, h) { cx.fillStyle = INK; cx.fillRect(0, 0, w, h); cx.save(); cx.translate(w / 2, h / 2); cx.scale(v.k * v.m, v.k); cx.translate(-v.cx, -v.cy); cx.drawImage(o.c, 0, 0); cx.restore(); }
function photo(cv, o, kind) { cv.width = cv.height = 800; const cx = cv.getContext('2d'), v = view(o, 800, 800); paint(cx, o, v, 800, 800); const q = o.pts.map(v.to), c = kind === 'bend' ? RED : TEAL; fan(cx, ...q, c); strips(cx, ...q, c); }

$('#again').onclick = () => startCam(R.arm);
$('#save').onclick = () => {
  db.recs = merge(db.recs, [{ t: Date.now(), a: R.arm, b: Math.round(R.bend.v), s: Math.round(R.straight.v), n: R.n, m: R.manual }]);
  if (!store()) return;
  navigator.storage?.persist?.().catch(() => {});
  toast('存好了，貼紙掛上去囉！'); beep(784, 1047); R = null; M = null; go('home');
  const land = innerWidth > innerHeight, n = stickerNo(Date.now()); // 今天的貼紙變成煙火，放完天亮
  document.body.classList.remove('dawn'); document.body.classList.add('party'); setTimeout(() => document.body.classList.remove('party'), 3900); setTimeout(showDawn, 4200);
  firework(land ? [.74, .44] : [.5, .27], land ? .36 : .4, n, 0, boom); firework([.2, .2], .22, null, .7, boom); firework([.88, .18], .2, null, 1.2, boom);
};
async function give(blob, name) { // iPad 用分享選單，其他裝置直接下載
  const f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
const day = () => dayKey(Date.now());
$('#pic').onclick = () => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1640; c.height = 1000; x.fillStyle = '#fff'; x.fillRect(0, 0, 1640, 1000);
  x.fillStyle = INK; x.textBaseline = 'middle'; x.font = '44px LiangLiang,sans-serif'; x.fillText(`${HAND[R.arm]}　${stamp(Date.now()).slice(0, 16)}`, 40, 52);
  $$('#result figure canvas').forEach((s, i) => { x.drawImage(s, 20 + i * 800, 100); x.font = '64px LiangLiang,sans-serif'; x.fillStyle = i ? TEAL : RED; x.fillText(`${i ? '伸到' : '彎到'} ${deg(i ? R.straight.v : R.bend.v)}`, 40 + i * 800, 950); });
  c.toBlob(b => give(b, `手臂角度_${day()}.jpg`), 'image/jpeg', .9);
};

/* ---------- 手動調整 ---------- */
const fc = $('#fixC'), fx = fc.getContext('2d');
let F = null;
$$('[data-fix]').forEach(b => b.onclick = () => { const k = b.dataset.fix, o = R[k]; F = { k, o, pts: o.pts.map(p => [...p]), on: -1, moved: false }; go('fix'); drawFix(); });
const fixV = () => signedAngle(...F.pts) * F.o.dir;
function drawFix() {
  const [w, h] = fit(fc, fx), v = F.v = view(F.o, w, h); paint(fx, F.o, v, w, h);
  const q = F.pts.map(v.to), col = F.k === 'bend' ? RED : TEAL;
  fx.lineWidth = 4; fx.strokeStyle = TAPE; fx.beginPath(); fx.moveTo(...q[0]); fx.lineTo(...q[1]); fx.lineTo(...q[2]); fx.stroke();
  q.forEach((p, i) => { fx.beginPath(); fx.arc(...p, 20, 0, 7); fx.lineWidth = 6; fx.strokeStyle = INK; fx.stroke(); fx.lineWidth = 3; fx.strokeStyle = i === 1 ? col : '#fff'; fx.stroke(); fx.beginPath(); fx.arc(...p, 3, 0, 7); fx.fillStyle = i === 1 ? col : '#fff'; fx.fill(); });
  if (F.on >= 0) { // 放大鏡：手指會蓋住點，所以放到對角
    const p = q[F.on], r = Math.min(w, h) * .19, c = [p[0] < w / 2 ? w - r - 12 : r + 12, r + 12];
    fx.save(); fx.beginPath(); fx.arc(...c, r, 0, 7); fx.clip(); fx.fillStyle = INK; fx.fillRect(c[0] - r, c[1] - r, 2 * r, 2 * r);
    fx.translate(...c); fx.scale(v.k * v.m * 2.6, v.k * 2.6); fx.translate(-F.pts[F.on][0], -F.pts[F.on][1]); fx.drawImage(F.o.c, 0, 0); fx.restore();
    fx.beginPath(); fx.arc(...c, r, 0, 7); fx.lineWidth = 5; fx.strokeStyle = '#fff'; fx.stroke();
    fx.beginPath(); fx.moveTo(c[0] - 14, c[1]); fx.lineTo(c[0] + 14, c[1]); fx.moveTo(c[0], c[1] - 14); fx.lineTo(c[0], c[1] + 14); fx.lineWidth = 2.5; fx.strokeStyle = RED; fx.stroke();
  }
  $('#fixD').textContent = deg(F.moved ? fixV() : F.o.v);
}
const at = e => { const b = fc.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
fc.onpointerdown = e => { const q = at(e), d = F.pts.map(p => dist(F.v.to(p), q)), i = d.indexOf(Math.min(...d)); if (d[i] > 60) return; F.on = i; const p = F.v.to(F.pts[i]); F.off = [p[0] - q[0], p[1] - q[1]]; try { fc.setPointerCapture(e.pointerId); } catch {} drawFix(); };
fc.onpointermove = e => { if (!F || F.on < 0) return; const q = at(e); F.pts[F.on] = F.v.from([Math.max(0, Math.min(fc.clientWidth, q[0] + F.off[0])), Math.max(0, Math.min(fc.clientHeight, q[1] + F.off[1]))]); F.moved = true; drawFix(); };
fc.onpointerup = fc.onpointercancel = () => { if (F) { F.on = -1; drawFix(); } };
$('#fixR').onclick = () => { F.pts = F.o.p0.map(p => [...p]); F.o.v = F.o.v0; F.moved = false; F.back = true; drawFix(); };
$('#fixOK').onclick = () => { if (F.moved) { F.o.v = fixV(); F.o.guess = false; F.o.fixed = 1; } else if (F.back) F.o.fixed = 0; F.o.pts = F.pts; R.manual = R.bend.fixed || R.straight.fixed ? 1 : 0; F = null; go('result'); showResult(); };

/* ---------- 紀錄 ---------- */
let tab = 'L';
$$('#seg button').forEach(b => b.onclick = () => { tab = b.dataset.arm; showLog(); });
function progText(arm) {
  const g = progress(of(arm)); if (!g) return null;
  const f = (n, t, d, up, dn, same) => t > 0 ? up.replace('#', Math.abs(d)) : t < 0 ? dn.replace('#', Math.abs(d)) : same;
  return `一開始和最近各 ${g.n} 次平均：` + f(0, g.bendT, g.bend, '多彎 #°', '少彎 #°', '彎曲差不多') + '，' + f(0, g.straightT, g.straight, '伸直進步 #°', '伸直退步 #°', '伸直差不多');
}
function showLog() {
  if (!of(tab).length && db.recs.length) tab = db.recs.at(-1).a;
  $$('#seg button').forEach(b => { b.classList.toggle('on', b.dataset.arm === tab); b.setAttribute('aria-pressed', b.dataset.arm === tab); });
  const rs = of(tab);
  $('#sum').textContent = progText(tab) || (rs.length ? '再量一次就能比較前後變化。' : `${HAND[tab]}還沒有紀錄，回首頁量第一次吧。`);
  $('#list').innerHTML = rs.length ? '<div class="hd"><span>時間</span><span>彎到</span><span>伸到</span><span>範圍</span><span></span></div>' + [...rs].reverse().map(r =>
    `<div><span>${stamp(r.t).slice(5, 16).replace('-', '/')}</span><span>${deg(r.b)}</span><span>${deg(r.s)}</span><span>${deg(r.b - r.s)}</span><button data-del="${r.t}" aria-label="刪除這筆">×</button></div>`).join('') : '';
  const cv = $('#chart'), cx = cv.getContext('2d'), [w, h] = fit(cv, cx); chart(cx, w, h, tab, DARK);
  for (const k of ['#share', '#out']) $(k).disabled = !db.recs.length;
}
$('#list').onclick = e => { const t = e.target.dataset?.del; if (t && confirm('刪除這筆紀錄？刪掉就找不回來了。')) { db.recs = db.recs.filter(r => !(r.t === +t && r.a === tab)); store(); showLog(); } };

// 黃色帶子 ＝ 手臂活動的範圍，帶子越寬越好
const LIGHT = { ink: INK, grid: '#D5E6E0', b: RED, s: TEAL, dot: '#fff' }, DARK = { ink: '#FFF7E8', grid: 'rgba(190,196,255,.22)', b: '#FF7B5C', s: '#45D9EC', dot: '#12163F' }; // 存成圖片給醫生看時用白底
function chart(cx, w, h, arm, C = LIGHT) {
  const rs = of(arm).slice(-60), l = 52, r = 74, t = 16, b = w < 560 ? 62 : 34, fs = Math.max(14, Math.min(20, w / 42));
  const top = Math.max(150, ...rs.map(x => x.b + 5)), bot = Math.min(0, ...rs.map(x => x.s - 5)), y = v => t + (top - v) / (top - bot) * (h - t - b);
  cx.font = `${fs}px LiangLiang,sans-serif`; cx.textBaseline = 'middle'; cx.textAlign = 'right';
  for (let v = 0; v <= top; v += 30) { cx.strokeStyle = C.grid; cx.lineWidth = v ? 1.5 : 3; cx.beginPath(); cx.moveTo(l, y(v)); cx.lineTo(w - r, y(v)); cx.stroke(); cx.fillStyle = C.ink; cx.fillText(v + '°', l - 8, y(v)); }
  if (!rs.length) return;
  const a = rs[0].t, z = rs.at(-1).t, x = i => rs.length === 1 ? (l + w - r) / 2 : l + 12 + (w - r - l - 24) * (z > a ? (rs[i].t - a) / (z - a) : 0);
  const path = k => rs.forEach((q, i) => cx[i ? 'lineTo' : 'moveTo'](x(i), y(q[k])));
  const other = of(arm === 'L' ? 'R' : 'L').at(-1);
  if (other) { cx.setLineDash([7, 7]); cx.lineWidth = 2.5; for (const k of ['b', 's']) { cx.strokeStyle = C[k]; cx.beginPath(); cx.moveTo(l, y(other[k])); cx.lineTo(w - r, y(other[k])); cx.stroke(); } cx.setLineDash([]); }
  if (rs.length > 1) { cx.beginPath(); path('b'); for (let i = rs.length - 1; i >= 0; i--) cx.lineTo(x(i), y(rs[i].s)); cx.closePath(); cx.fillStyle = TAPE; cx.globalAlpha = .55; cx.fill(); cx.globalAlpha = 1; }
  for (const k of ['b', 's']) {
    const c = C[k]; cx.strokeStyle = c; cx.lineWidth = 4; cx.lineJoin = 'round'; cx.beginPath(); path(k); cx.stroke();
    rs.forEach((q, i) => { cx.beginPath(); cx.arc(x(i), y(q[k]), rs.length > 30 ? 4 : 6.5, 0, 7); cx.fillStyle = C.dot; cx.fill(); cx.lineWidth = 3.5; cx.stroke(); });
    cx.fillStyle = c; cx.textAlign = 'left'; cx.fillText((k === 'b' ? '彎 ' : '伸 ') + deg(rs.at(-1)[k]), w - r + 4, y(rs.at(-1)[k]));
  }
  cx.fillStyle = C.ink; const md = q => stamp(q).slice(5, 10).replace('-', '/'), dy = h - b + 20, one = md(a) === md(z);
  if (one) { cx.textAlign = 'center'; cx.fillText(md(a), (l + w - r) / 2, dy); }
  else { cx.textAlign = 'left'; cx.fillText(md(a), l, dy); cx.textAlign = 'right'; cx.fillText(md(z), w - r, dy); }
  if (other) { // 窄畫面放第二行，免得和日期疊在一起
    const s = `虛線是${HAND[arm === 'L' ? 'R' : 'L']}上次的角度`, low = w < 560;
    cx.textAlign = low || !one ? 'center' : 'left'; cx.fillText(s, low || !one ? (l + w - r) / 2 : l, low ? h - 14 : dy);
  }
}
$('#share').onclick = () => {
  const arms = ['L', 'R'].filter(a => of(a).length), W = 1400, c = document.createElement('canvas'), x = c.getContext('2d');
  const rows = a => of(a).slice(-10).reverse(), bh = a => 620 + rows(a).length * 44; c.width = W; c.height = 150 + arms.reduce((s, a) => s + bh(a), 0) + 60;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
  const T = (s, X, Y, z, col = INK) => { x.fillStyle = col; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `${z}px LiangLiang,sans-serif`; x.fillText(s, X, Y); };
  T('手肘角度紀錄', 50, 58, 54); T(`製作日期 ${day()}　0° 是完全伸直，負數是超過伸直`, 50, 112, 26);
  let Y = 150;
  for (const a of arms) {
    T(HAND[a], 50, Y + 34, 42); T(progText(a) || '', 170, Y + 36, 26);
    x.save(); x.translate(30, Y + 66); chart(x, W - 60, 460, a); x.restore();
    let y = Y + 560; ['時間', '彎到', '伸到', '活動範圍', '備註'].forEach((s, i) => T(s, [50, 430, 620, 810, 1040][i], y, 26, '#5b7186'));
    for (const r of rows(a)) { y += 44; [stamp(r.t).slice(0, 16), deg(r.b), deg(r.s), deg(r.b - r.s), `${r.n} 下取中間值${r.m ? '，手動調整' : ''}`].forEach((s, i) => T(s, [50, 430, 620, 810, 1040][i], y, 28)); }
    Y += bh(a);
  }
  T('在家用鏡頭測量，會有幾度誤差，僅供參考。', 50, c.height - 34, 24, '#5b7186');
  c.toBlob(b => give(b, `手肘角度紀錄_${day()}.png`), 'image/png');
};
$('#out').onclick = () => give(new Blob([toCSV(db.recs)], { type: 'text/csv' }), `手肘角度紀錄_${day()}.csv`);
$('#in').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const r = fromCSV(await f.text()), n = db.recs.length; if (!r.length) return toast('這個檔案裡沒有可以用的紀錄');
  db.recs = merge(db.recs, r); store(); showLog(); toast(`匯入了 ${db.recs.length - n} 筆紀錄`);
};

/* ---------- 設定 ---------- */
function showSet() { $$('[data-set]').forEach(g => g.querySelectorAll('button').forEach(b => { const on = db.set[g.dataset.set] === +b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.onclick = () => { db.set[g.dataset.set] = +b.dataset.v; store(); showSet(); }; })); }
addEventListener('resize', () => { if ($('#log').classList.contains('on')) showLog(); if ($('#fix').classList.contains('on') && F) drawFix(); });
document.fonts?.ready.then(() => $('#log').classList.contains('on') && showLog());
showHome();
