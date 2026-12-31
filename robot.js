// 兩台機甲：左手是藍色機甲，右手是金角號。每台只有三張圖（身體、上臂、前臂），用轉動來彎手肘，量的時候不佔顯示晶片
// 數字都是「佔身體寬度的比例」，由 本機的切圖程式算出：S 肩膀、E 上臂長、up／fore ＝ [圖寬, 關節在圖裡的 x, y]
const BOT = {
  L: { n: 'blue', w: 67, r: .7741, S: [.7064, .3369], E: .2064, up: [.3159, .1725, .5], fore: [.3045, -.019, .4762] },
  R: { n: 'goat', w: 51, r: .7227, S: [.839, .465], E: .2325, up: [.1956, -.4417, .4], fore: [.4, .0764, .5676] },
};
const pc = v => v * 100 + '%';
const img = (n, [w, x, y]) => `<img src="art/${n}.webp" alt="" draggable="false" style="width:${pc(w)};transform:translate(${pc(-x)},${pc(-y)})">`;

export function robot(el, who = 'L', { l = 0, r = 0, lift = 0, dial = true } = {}) {
  let q, now = { L: [l, lift], R: [r, lift] };
  // 左右以畫面為準；flex 0 ＝ 打直，up 0 ＝ 手臂抬平
  const set = (side, flex, up = lift) => {
    now[side] = [flex, up]; const p = q[side];
    for (const a of p.a) a.style.transform = `${side === 'L' ? 'scaleX(-1) ' : ''}rotate(${-up}deg)`;
    p.f.style.transform = `rotate(${-flex}deg)`;
    if (p.d) {
      const R = 40, t = flex * Math.PI / 180, on = up > -30;
      p.d.style.opacity = on ? 1 : 0;
      if (on) { p.d.querySelector('.w').setAttribute('d', `M0 0L${R} 0A${R} ${R} 0 0 ${flex > 0 ? 0 : 1} ${R * Math.cos(t)} ${-R * Math.sin(t)}Z`); p.d.querySelector('.z').setAttribute('d', `M${R} 0A${R} ${R} 0 0 ${flex > 0 ? 0 : 1} ${R * Math.cos(t)} ${-R * Math.sin(t)}`); }
    }
  };
  const build = w => {
    who = w; const b = BOT[w], at = s => `left:${pc(s === 'L' ? 1 - b.S[0] : b.S[0])};top:${pc(b.S[1])}`;
    el.innerHTML = `<div class="bot" role="img" aria-label="機器人"><div class="bw" style="width:${b.w}%;aspect-ratio:${b.r}">
      ${['L', 'R'].map(s => `<div class="a" data-s="${s}" style="${at(s)}">${img(b.n + '-up', b.up)}</div>`).join('')}
      <img class="body" src="art/${b.n}-body.webp" alt="" draggable="false">
      ${['L', 'R'].map(s => `<div class="a" data-s="${s}" style="${at(s)}"><div class="e" style="left:${pc(b.E)}">${dial ? '<svg class="d" viewBox="-50 -50 100 100"><path d="M0 0H48" class="n"/><path class="w"/><path class="z"/></svg>' : ''}<div class="f">${img(b.n + '-fore', b.fore)}</div><i></i></div></div>`).join('')}
    </div></div>`;
    q = {}; for (const s of ['L', 'R']) { const a = [...el.querySelectorAll(`[data-s=${s}]`)]; q[s] = { a, f: a[1].querySelector('.f'), d: a[1].querySelector('.d') }; set(s, ...now[s]); }
  };
  build(who);
  return { set, who: w => { if (w !== who) build(w); } };
}

// 貼紙：量過的日子掛一個霓虹圖案，同一天的煙火也是同一個圖案
export const STICKERS = 8;
export const sticker = n => `<span class="st" style="background-position:${n % 4 * 100 / 3}% ${n % 8 > 3 ? 100 : 0}%"></span>`;
