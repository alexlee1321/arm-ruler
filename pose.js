// 載入動作辨識：live 給即時畫面用；fine 給停住後精算用，多輸出人形輪廓（同一個模型檔）
let ready = null;
export const loadPose = onProg => (ready ||= load(onProg).catch(e => { ready = null; throw e; }));

const FILE = 'pose_landmarker_full.task', SIZE = 9398198;
const url = f => new URL('pose/' + f, document.baseURI).href;

async function grab(f, size, add) {
  let store = null;
  try { store = await caches.open('pose-v1'); const hit = await store.match(url(f)); if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); if (b.length === size) { add(size); return b; } } } catch {}
  const r = await fetch(url(f));
  if (!r.ok) throw new Error('下載失敗 ' + r.status);
  const out = new Uint8Array(size), rd = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    if (n + value.length > size) throw new Error('檔案大小不對');
    out.set(value, n); n += value.length; add(value.length);
  }
  if (n !== size) throw new Error('下載不完整');
  try { await store?.put(url(f), new Response(out)); } catch {}
  return out;
}

async function load(onProg) {
  let got = 0;
  const add = n => onProg?.((got += n) / SIZE);
  const mod = await import('./pose/vision_bundle.mjs');
  const [vision, buf] = await Promise.all([mod.FilesetResolver.forVisionTasks(url('wasm')), grab(FILE, SIZE, add)]);
  const make = (mode, seg, delegate) => mod.PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: mode, numPoses: 1, outputSegmentationMasks: seg,
    minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5,
  });
  const cpuOnly = new URLSearchParams(location.search).has('cpu');
  const best = async (...a) => { if (!cpuOnly) try { return await make(...a, 'GPU'); } catch {} return make(...a, 'CPU'); };
  const P = {
    live: await best('VIDEO', false), fine: await best('IMAGE', true),
    // 顯示晶片中途出錯時，換成用處理器算
    async slow(which) { try { P[which].close(); } catch {} P[which] = await make(which === 'live' ? 'VIDEO' : 'IMAGE', which === 'fine', 'CPU'); },
  };
  return P;
}
