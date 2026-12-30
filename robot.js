// 捲尺機器人「量量」：手臂就是捲尺，可以設定每隻手的角度
const INK = '#17324D';
let uid = 0;
const strip = (len, id) => `
  <rect x="0" y="-17" width="${len}" height="34" fill="#FFF6D2" stroke="${INK}" stroke-width="7"/>
  <rect x="2" y="-14" width="${len - 4}" height="28" fill="url(#t${id})"/>`;
const arm = (id, side) => `
  <g class="arm" data-side="${side}">
    <g class="up">${strip(92, id)}
      <g class="fore" transform="translate(92 0)">${strip(84, id)}
        <path d="M80 -24 h16 a6 6 0 0 1 6 6 v36 a6 6 0 0 1 -6 6 h-16z" fill="#C9D6DF" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
        <circle cx="0" cy="0" r="22" fill="#EF4B33" stroke="${INK}" stroke-width="7"/><circle r="6" fill="${INK}"/>
      </g></g>
    <circle r="22" fill="#5B8DB8" stroke="${INK}" stroke-width="7"/>
  </g>`;

export function robot(el, { l = 0, r = 0, lift = 0, look = '' } = {}) {
  const id = ++uid;
  el.innerHTML = `<svg viewBox="-20 0 640 380" role="img" aria-label="捲尺機器人量量">
  <defs><pattern id="t${id}" width="14" height="28" patternUnits="userSpaceOnUse" y="-14">
    <path d="M7 0v11" stroke="${INK}" stroke-width="3"/><path d="M0 0v7M14 0v7" stroke="${INK}" stroke-width="3"/></pattern></defs>
  <g stroke="${INK}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M258 300v36M342 300v36" stroke-width="26"/>
    <path d="M222 362q0-32 36-32h16v32zM378 362q0-32-36-32h-16v32z" fill="#EF4B33"/>
    ${arm(id, 'L')}${arm(id, 'R')}
    <path d="M272 58v-22h56v22" fill="#EF4B33"/>
    <path d="M200 110q0-54 54-54h92q54 0 54 54v140q0 58-58 58h-84q-58 0-58-58z" fill="#FFC928"/>
    <circle cx="300" cy="172" r="78" fill="#fff"/>
    <path class="eye" d="M268 152v16M332 152v16" stroke-width="17"/>
    <path class="mouth" d="M268 196q32 34 64 0" fill="none"/>
    <path d="M246 188h.1M354 188h.1" stroke="#FFB3A3" stroke-width="20"/>
    <path d="M232 282h136" stroke-width="7" stroke-dasharray="2 18"/>
  </g></svg>`;
  const q = s => el.querySelector(s);
  // 左右以畫面為準；角度 0 ＝ 打直
  const set = (side, flex, up = lift) => {
    const g = q(`[data-side="${side}"]`), m = side === 'L' ? 'translate(196 170) scale(-1 1)' : 'translate(404 170)';
    g.setAttribute('transform', m);
    g.querySelector('.up').setAttribute('transform', `rotate(${-up})`);
    g.querySelector('.fore').setAttribute('transform', `translate(92 0) rotate(${-flex})`);
  };
  set('L', l); set('R', r);
  if (look === 'happy') q('.eye').setAttribute('d', 'M258 166q10-16 20 0M322 166q10-16 20 0'), q('.eye').setAttribute('fill', 'none'), q('.eye').setAttribute('stroke-width', '9');
  return { set };
}

// 掛板上的貼紙：量過的日子掛一個
const ST = [
  '<path d="M20 4l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill="#FFC928"/>',
  '<path d="M20 34C6 24 4 16 8 11s10-3 12 2c2-5 8-7 12-2s2 13-12 23z" fill="#EF4B33"/>',
  '<path d="M23 3L8 23h10l-2 14 16-21H22z" fill="#FFC928"/>',
  '<path d="M12 5h16l8 15-8 15H12L4 20z" fill="#5B8DB8"/><circle cx="20" cy="20" r="6" fill="#fff"/>',
  '<path d="M20 4c9 7 9 17 6 25H14C11 21 11 11 20 4z" fill="#fff"/><path d="M14 22l-7 9h8M26 22l7 9h-8" fill="#EF4B33"/><circle cx="20" cy="16" r="4" fill="#5B8DB8"/>',
  '<circle cx="20" cy="20" r="15" fill="#FFC928"/><path d="M14 17v1M26 17v1M13 24q7 7 14 0" fill="none"/>',
];
export const sticker = n => `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${ST[n % ST.length]}</g></svg>`;
