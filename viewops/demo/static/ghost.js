/* 길잡이 유령 — 노웨어(project-nowhere)의 노워 유령(web/src/guide/Guide.tsx · GhostView.tsx)을 허브용 순수 JS 로 옮긴 것.
 *
 * - 3D 유령 모델 "Ghost Game Ready" (BarnusModels, CC BY 4.0) 를 three.js 로 그린다. 뼈대가 없는 모델이라
 *   꼭짓점 셰이더로 옷자락 물결·움직이는 반대쪽으로 끌리는 옷자락·몸 흔들림을 만든다.
 * - 화면 위를 날아다닌다: 살짝 튕기는 용수철 + 이동할 때마다 번갈아 휘는 호 + 가만히 있어도 둥실거림.
 * - 짚을 곳 옆에 멈추고(가리지 않게), 그 요소에 고리를 두르고, 말풍선으로 설명한다. 여러 곳(둘러보기)이면 짚은 곳만 밝히고
 *   나머지를 어둡게 한 뒤 "2 / 7"·[이전]·[다음]·[그만](← → Esc)으로 한 곳씩 넘긴다. 다른 탭에 있는 곳은 그 탭으로 옮겨 간 뒤 짚는다.
 * - 유령은 늘 나온다(숨기기 없음). 이 PC 에서 유령을 그리지 못하면(WebGL·모델 불러오기 실패) 유령을 접고
 *   화면의 🤖 버튼(index.html #gbtn)이 대신 길잡이를 연다. 움직임 줄이기 설정이면 날지 않고 바로 옮겨 간다.
 * - 쉬는 자리는 화면 오른쪽 아래. 알림(저장 완료 등)이 뜨면 몇 개든, 몇 줄이든 그 위로 올라갔다가 알림이 사라지면 내려온다.
 *   유령을 끌어서(또는 유령에 초점을 두고 ↑ ↓) 위아래로 옮길 수 있고, 옮긴 높이는 이 브라우저에 기억한다(넓은 화면·휴대폰 따로).
 *   끌고 놓은 것은 누름(길잡이 열기)으로 치지 않는다.
 * - 실행(보내기·투표·승인)은 하지 않는다. 짚기와 탭 이동만 한다(서버 guidebot.py 가 화면 지도로 검증한 표적만 온다).
 * - 표적이 지금 화면에 없으면 화면(index.html)의 window.ghostFind 가 그 표적이 있는 화면(at)으로 옮겨 찾아 준다
 *   (다른 탭·설정 하위 화면·프로젝트 단계). 그래도 없으면 대신 짚을 곳(alt), 그것도 없으면 말로만 안내한다.
 *
 * 화면(index.html)과는 window.Ghost(mount/unmount, setChat(열림), run(actions), talk(), clear())와
 * 화면이 내놓는 window.ghostGo(탭 이동)·window.ghostFind(표적 찾기)로만 주고받는다.
 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
const ssSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* 저장 막힘 */ } };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 막힘 */ } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function visible(el) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest(".hide");
}
function findTarget(id) {
  for (const el of document.querySelectorAll(`[data-guide="${CSS.escape(id)}"]`)) if (visible(el)) return el;
  return null;
}
function overlap(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }

/** 유령이 표적 옆(가리지 않는 곳)에 떠 있을 자리. */
function placeNear(r, s, vw, vh) {
  const m = 10, gap = 14, h = s / 2;
  const cx = clamp(r.left + r.width / 2, h + m, vw - h - m), cy = clamp(r.top + Math.min(r.height / 2, 70), h + m, vh - h - m);
  const opts = [
    { x: r.right + gap + h, y: cy, ok: r.right + gap + s + m <= vw }, { x: r.left - gap - h, y: cy, ok: r.left - gap - s - m >= 0 },
    { x: cx, y: r.top - gap - h, ok: r.top - gap - s - m >= 0 }, { x: cx, y: r.bottom + gap + h, ok: r.bottom + gap + s + m <= vh },
  ];
  const pick = opts.find((o) => o.ok);
  return pick ? { x: pick.x, y: pick.y } : { x: clamp(r.right - h, h + m, vw - h - m), y: clamp(r.top + h, h + m, vh - h - m) };
}

/* ---------------------------------------------------------------- 3D 유령 (GhostView) */
async function startGL(canvas, size, ctl, isReduced) {
  const THREE = await import(document.baseURI.replace(/[^/]*$/,"")+"static/vendor/three/three.module.min.js");
  const { GLTFLoader } = await import(document.baseURI.replace(/[^/]*$/,"")+"static/vendor/three/addons/loaders/GLTFLoader.js");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  cam.position.set(0, 0.02, 3.1);
  scene.add(new THREE.AmbientLight(0xffffff, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.0); rim.position.set(-3, 1, -2); scene.add(rim);

  const U = { uTime: { value: 0 }, uVel: { value: new THREE.Vector2() }, uFlutter: { value: 1 } };
  const gltf = await new GLTFLoader().loadAsync("static/ghost/scene.gltf");
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material;
    mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = 0.12;   // 어두운 화면에서도 보이게 살짝 빛남
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec2 uVel; uniform float uFlutter;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          // 모델 좌표: z 가 옷자락(-88)에서 머리 꼭대기(+40)까지, x·y 는 수평면
          float h = clamp((40.0 - position.z) / 128.0, 0.0, 1.0);       // 머리 0, 옷자락 1
          float hem = h * h;
          float ang = atan(position.y, position.x);
          float w1 = sin(uTime * 2.6 + ang * 3.0 + position.z * 0.06);
          float w2 = sin(uTime * 1.7 - ang * 5.0 + position.z * 0.09);
          transformed.x += (w1 * 3.4 + w2 * 1.6) * hem * uFlutter;
          transformed.y += (cos(uTime * 2.1 + ang * 4.0) * 3.0) * hem * uFlutter;
          transformed.z += (sin(uTime * 3.1 + ang * 6.0) * 2.4) * hem * uFlutter;      // 천처럼 들렸다 내려앉음
          transformed.x -= uVel.x * 16.0 * hem;                                          // 움직이는 반대쪽으로 끌림
          transformed.y += uVel.y * 9.0 * hem;
          transformed.z += uVel.y * 8.0 * hem;
          transformed.x += sin(uTime * 1.05) * 3.0 * h;                                  // 느린 몸 흔들림
          transformed.y += cos(uTime * 0.8) * 2.0 * h;`);
    };
    mat.needsUpdate = true;
  });
  const pivot = new THREE.Group();
  pivot.add(gltf.scene);
  scene.add(pivot);

  let raf = 0, last = performance.now(), t = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const c = ctl, calm = isReduced();
    U.uTime.value = t;
    U.uVel.value.set(calm ? 0 : c.vx, calm ? 0 : c.vy);
    const target = calm ? 0.25 : 1 + Math.min(1.2, c.speed / 500) + (c.talking ? 0.35 : 0);
    U.uFlutter.value += (target - U.uFlutter.value) * Math.min(1, dt * 4);
    pivot.rotation.y += ((calm ? 0 : c.look) - pivot.rotation.y) * Math.min(1, dt * 5);   // 짚는 쪽으로 몸을 돌림
    pivot.rotation.z = calm ? 0 : c.roll + Math.sin(t * 1.3) * 0.06;
    pivot.position.y = calm ? 0 : Math.sin(t * 1.6) * 0.035;
    const stretch = calm ? 0 : Math.min(0.1, c.speed / 6000);
    pivot.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      ["map", "normalMap", "metalnessMap", "roughnessMap"].forEach((k) => o.material[k] && o.material[k].dispose && o.material[k].dispose());
      o.material.dispose();
    });
    renderer.dispose();
  };
}

/* ---------------------------------------------------------------- 유령 (Guide) */
const G = {
  mounted: false, hidden: false, failed: false, chat: false, size: 110,
  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  ctl: { look: 0, roll: 0, vx: 0, vy: 0, speed: 0, talking: false },
  S: { x: -200, y: -200, vx: 0, vy: 0, gx: 0, gy: 0, target: null, lost: 0, init: false, sx: 0, sy: 0, fx: 1e9, fy: 1e9, sign: 1, total: 1 },
  steps: { list: [], i: 0 }, stepSeq: 0, bubble: null, side: "", raf: 0, glStop: null, el: {}, talkT: 0, helloT: [],
  gap: {}, drag: null, noClick: false,
};

function sizeNow() { return innerWidth < 860 ? 84 : 110; }

/* ---- 쉬는 자리의 높이(화면 아래에서 유령 칸 아래쪽까지의 거리) ----
 * 기본은 오른쪽 아래(휴대폰은 아래 메뉴 줄 위). 끌어서 옮기면 그 높이를 기억한다.
 * 알림(index.html toast, 오른쪽 아래에서 위로 쌓임)과 겹치면 aboveToasts 가 그때만 알림 위로 올린다. */
const GAP_DEFAULT = { wide: 20, mobile: 74 };
const GAP_KEY = { wide: "vh_ghost_gap", mobile: "vh_ghost_gap_m" };
const GAP_MIN = { wide: 8, mobile: 70 };          // 휴대폰은 아래 메뉴 줄 위로
const GAP_TOP = 64;                               // 위쪽 머리줄은 가리지 않게
const gapKind = () => (innerWidth < 860 ? "mobile" : "wide");
function gapLimit(k, g, size, vh) { return clamp(g, GAP_MIN[k], Math.max(GAP_MIN[k], vh - size - GAP_TOP)); }
function homeGap(size, vh) {
  const k = gapKind();
  if (G.gap[k] === undefined) { const v = Number(lsGet(GAP_KEY[k])); G.gap[k] = Number.isFinite(v) && v > 0 ? v : null; }
  return gapLimit(k, G.gap[k] === null ? GAP_DEFAULT[k] : G.gap[k], size, vh);
}
/** 유령 칸(가운데 x·y, 크기 size)이 떠 있는 알림과 겹치면, 겹치는 알림들 위로 올린 y. 아래 알림부터 차례로 넘는다(쌓인 알림·두 줄 알림도). */
function aboveToasts(x, y, size) {
  const h = size / 2, l = x - h, r = x + h;
  const ts = [...document.querySelectorAll(".toast")].map((t) => t.getBoundingClientRect())
    .filter((b) => b.height > 0 && b.left < r && b.right > l).sort((a, b) => b.bottom - a.bottom);
  for (const b of ts) if (b.top < y + h && b.bottom > y - h) y = b.top - 4 - h;
  return y;
}
/* ---- 쉬는 자리에서 버튼·입력칸 비켜 가기 ----
 * 쉬는 자리(오른쪽 아래)가 버튼·입력칸·링크를 덮으면, 같은 줄에서 위아래로 가장 가까운 빈자리로 옮긴다(알림 비켜 가기와 같은 식).
 * 유령보다 훨씬 큰 칸(눌리는 카드 등)은 되도록 피하되, 빈자리가 전혀 없으면 제자리에서 흐려지고 누름이 아래 버튼으로 그대로 간다(thru).
 * 그 자리에서 실제로 눌리는 것만 센다(스크롤 상자 밖으로 잘린 것·다른 것에 덮인 것·안 보이는 것은 뺌). 0.25초마다 다시 잰다. */
const CTRL_SEL = "button,a[href],input:not([type=hidden]),textarea,select,summary,[role=button],[tabindex='0']";
const WOBBLE = 12;                                // 둥실거림(몸만 ±12px 안팎으로 흔들림)까지 넉넉히 비킨다
const AV = { t: 0, x: -1, rects: [] };
function controlRects(x, size) {
  const now = performance.now();
  if (now - AV.t < 250 && Math.abs(AV.x - x) < 2) return AV.rects;
  if (AV.t && document.documentElement.classList.contains("thfade")) return AV.rects;   // 밝기 디졸브 중에는 화면이 그림으로 덮여 무엇이 있는지 잴 수 없으므로 직전 값을 그대로
  AV.t = now; AV.x = x;
  const h = size / 2 + WOBBLE, l = x - h, r = x + h, vw = innerWidth, vh = innerHeight, panel = document.getElementById("gpanel"), layer = G.el.layer;
  const out = [];
  for (const e of document.querySelectorAll(CTRL_SEL)) {
    if (layer.contains(e) || (panel && panel.contains(e))) continue;
    const b = e.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0 || b.right <= l || b.left >= r || b.bottom <= 0 || b.top >= vh) continue;
    const cx = clamp((Math.max(b.left, l) + Math.min(b.right, r)) / 2, 0, vw - 1), cy = clamp((Math.max(b.top, 0) + Math.min(b.bottom, vh)) / 2, 0, vh - 1);
    const top = document.elementsFromPoint(cx, cy).find((t) => !layer.contains(t));
    if (!top || !(top === e || e.contains(top))) continue;
    if (getComputedStyle(e).opacity === "0") continue;
    out.push({ top: b.top, bottom: b.bottom, big: b.height > size * 1.6 });
  }
  AV.rects = out;
  return out;
}
/** 쉬는 자리 y(가운데)에서 가장 가까운 빈자리 y 와, 못 비켜 누름을 통과시킬지(thru). lo·hi 는 가운데가 갈 수 있는 위·아래 끝,
 *  maxY 는 알림을 피해 올라가 있을 때 다시 알림 쪽으로 내려가지 않게 하는 아래 끝. */
function avoidControls(x, y, size, vh, maxY) {
  const rs = controlRects(x, size);
  if (!rs.length) return { y, thru: false };
  const h = size / 2 + WOBBLE, k = gapKind();
  const lo = GAP_TOP + size / 2, hi = Math.max(lo, Math.min(maxY, vh - GAP_MIN[k] - size / 2));
  const hits = (yy, all) => rs.some((b) => (all || !b.big) && b.top < yy + h && b.bottom > yy - h);
  for (const all of [true, false]) {             // 먼저 큰 칸까지 피하는 자리, 없으면 보통 버튼만 피하는 자리
    for (let d = 0; d <= vh; d += 8) {
      for (const yy of d ? [y - d, y + d] : [y]) if (yy >= lo && yy <= hi && !hits(yy, all)) return { y: yy, thru: !all && hits(yy, true) };
      if (y - d < lo && y + d > hi) break;
    }
  }
  return { y, thru: true };
}
function setThru(on) {
  if (G.thru === on) return;
  G.thru = on;
  G.el.wrap.classList.toggle("thru", on);
}
function setGap(g, save) {
  const k = gapKind();
  G.gap[k] = Math.round(gapLimit(k, g, G.size, innerHeight));
  if (save) lsSet(GAP_KEY[k], String(G.gap[k]));
}
/** 지금 끌어서 옮길 수 있나: 무엇을 짚고 있거나(그 옆에 붙어 있어야 함) 휴대폰에서 길잡이 창이 열려 있으면(창 위에 붙음) 옮기지 않는다. */
function canMove() {
  if (G.S.target) return false;
  const panel = G.chat ? document.getElementById("gpanel") : null;
  if (panel && visible(panel) && (innerWidth < 860 || panel.getBoundingClientRect().left < G.size + 30)) return false;
  return true;
}
function bindDrag() {
  const body = G.el.body;
  body.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !canMove()) return;
    // 지금 보이는 자리(알림 위로 올라가 있으면 그 자리)에서부터 끈다
    G.drag = { id: e.pointerId, y0: e.clientY, gap0: innerHeight - G.S.gy - G.size / 2, moved: false };
    try { body.setPointerCapture(e.pointerId); } catch (err) { /* 이미 놓음 */ }
  });
  body.addEventListener("pointermove", (e) => {
    const d = G.drag;
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.abs(dy) < 6) return;      // 살짝 흔들린 누름은 그대로 누름
    if (!d.moved) { d.moved = true; G.el.wrap.classList.add("drag"); if (G.bubble && G.bubble.n === undefined) setBubble(null); }
    e.preventDefault();
    setGap(d.gap0 - dy, false);
  });
  const end = (e) => {
    const d = G.drag;
    if (!d || e.pointerId !== d.id) return;
    G.drag = null;
    G.el.wrap.classList.remove("drag");
    try { body.releasePointerCapture(e.pointerId); } catch (err) { /* 이미 놓음 */ }
    if (!d.moved) return;
    setGap(G.gap[gapKind()], true);
    G.noClick = true;                              // 끌고 놓은 뒤 따라오는 누름(click)은 길잡이를 열지 않는다
    setTimeout(() => { G.noClick = false; }, 0);
  };
  body.addEventListener("pointerup", end);
  body.addEventListener("pointercancel", end);
  // 키보드: 유령에 초점을 두고 ↑ ↓ 로 24px 씩
  body.addEventListener("keydown", (e) => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.altKey || e.ctrlKey || e.metaKey || !canMove()) return;
    e.preventDefault(); e.stopPropagation();
    setGap(homeGap(G.size, innerHeight) + (e.key === "ArrowUp" ? 24 : -24), true);
  });
}

function build() {
  const layer = document.createElement("div");
  layer.className = "guide-layer";
  layer.innerHTML = `<div class="sr-only" aria-live="polite" id="gsr"></div><div class="gring hide" aria-hidden="true"></div>
    <div class="ghost"><div class="gbubble hide" role="group" aria-label="길잡이의 안내"></div><div class="gshadow" aria-hidden="true"></div>
      <div class="gfloat"><button class="gbody" type="button" aria-label="길잡이에게 묻기 (위아래 화살표로 자리 옮기기)" aria-expanded="false" title="길잡이에게 묻기 · 끌어서 위아래로 옮길 수 있어요"></button></div></div>`;
  document.body.appendChild(layer);
  const q = (s) => layer.querySelector(s);
  G.el = { layer, ring: q(".gring"), wrap: q(".ghost"), bubble: q(".gbubble"), float: q(".gfloat"), body: q(".gbody"), sr: q("#gsr") };
  G.el.body.addEventListener("click", () => {
    if (G.noClick) { G.noClick = false; return; }  // 방금 끌어서 옮긴 것
    if (G.bubble && G.bubble.n === undefined) setBubble(null); window.gToggle && window.gToggle();
  });
  bindDrag();
  G.el.bubble.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    if (b.dataset.a === "next") showStep(G.steps.i + 1, 1);
    else if (b.dataset.a === "prev") showStep(G.steps.i - 1, -1);
    else clearPoint();
  });
}

function paintBody() {
  G.size = sizeNow();
  const s = G.size;
  Object.assign(G.el.wrap.style, { width: s + "px", height: s + "px" });
  if (G.glStop) { G.glStop(); G.glStop = null; }
  const canvas = document.createElement("canvas");
  canvas.width = s; canvas.height = s; canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { width: s + "px", height: s + "px", display: "block" });
  G.el.body.innerHTML = "";
  G.el.body.appendChild(canvas);
  let alive = true;
  startGL(canvas, s, G.ctl, () => G.reduced).then((stop) => { if (alive) G.glStop = stop; else stop(); })
    .catch(() => { if (alive) fail(); });       // 이 PC 에서 유령을 못 그리면 🤖 버튼으로
  G.glStop = () => { alive = false; };
}

function setBubble(b) {
  G.bubble = b;
  const el = G.el.bubble;
  if (!b) { el.classList.add("hide"); el.innerHTML = ""; return; }
  let btns = "", top = "";
  if (b.n !== undefined && b.n > 1) {          // 둘러보기: 몇 번째인지, [이전] [다음] [그만]
    const last = b.i >= b.n - 1;
    top = `<div class="gstep" aria-hidden="true"><span>${b.i + 1} / ${b.n}</span><span class="gdots">${Array.from({ length: b.n }, (_, k) => `<i class="${k === b.i ? "on" : k < b.i ? "past" : ""}"></i>`).join("")}</span></div>`;
    btns = (b.i > 0 ? `<button class="btn sm" data-a="prev">← 이전</button>` : "")
      + (last ? `<button class="btn sm pri" data-a="stop">알겠어요 ✓</button>` : `<button class="btn sm pri" data-a="next">다음 →</button><button class="btn sm quiet" data-a="stop">그만</button>`);
  } else if (b.n !== undefined) btns = `<button class="btn sm" data-a="stop">알겠어요</button>`;
  else btns = `<button class="btn sm" data-a="stop">닫기</button>`;
  el.innerHTML = `${top}<p>${esc(b.text)}</p><div class="gbtns">${btns}</div>`;
  el.classList.remove("hide");
  G.el.sr.textContent = (b.n > 1 ? `${b.n}개 중 ${b.i + 1}번째. ` : "") + b.text;
}

function talk(ms = 1600) { G.ctl.talking = true; clearTimeout(G.talkT); G.talkT = setTimeout(() => { G.ctl.talking = false; }, ms); }

function clearPoint() {
  G.S.target = null; G.steps = { list: [], i: 0 }; G.stepSeq++;
  G.el.ring.classList.add("hide"); G.el.ring.classList.remove("dim");
  setBubble(null); G.ctl.talking = false;
}

/** 표적(그 화면으로 옮겨서라도)을 찾아 짚는다. a = {target, text, at, alt, alt_at}.
 *  둘러보기(quiet)에서는 끝내 못 찾으면 말없이 false 를 돌려 다음 곳으로 건너뛰게 한다. seq 가 바뀌었으면(그사이 [다음]·[그만]) 멈춘다. */
async function pointAt(a, i, n, quiet, seq) {
  let found = null;
  if (window.ghostFind) found = await window.ghostFind(a);
  else {
    let el = findTarget(a.target);
    for (let k = 0; !el && k < 25; k++) { await sleep(100); el = findTarget(a.target); }      // 방금 옮겨 간 탭이 그려질 때까지
    if (el) found = { el, id: a.target };
  }
  if (G.steps.list[i] !== a || (seq !== undefined && seq !== G.stepSeq)) return false;   // 찾는 사이 다른 안내로 바뀜
  if (!found) {                                                // 정말 없는 곳(내용이 비어 안 그려짐 등)
    G.S.target = null; G.el.ring.classList.add("hide"); G.el.ring.classList.remove("dim");
    if (quiet) return false;                                   // 둘러보기는 다음 곳으로 건너뜀
    setBubble({ text: `${a.text} (지금은 화면에 나와 있지 않아요)`, i, n }); talk(1200);   // 한 곳만이면 말로라도 안내
    return false;
  }
  const el = found.el;
  el.scrollIntoView({ block: "center", behavior: G.reduced ? "auto" : "smooth" });
  const panel = document.getElementById("gpanel");
  if (G.chat && panel && (innerWidth < 860 || overlap(el.getBoundingClientRect(), panel.getBoundingClientRect()))) window.gToggle && window.gToggle(false);
  G.S.target = found.id; G.S.lost = 0; G.el.ring.classList.remove("hide");
  G.el.ring.classList.toggle("dim", n > 1);       // 둘러보기는 짚은 곳만 밝고 나머지는 어둡게
  setBubble({ text: a.text, i, n }); talk(1800);
  return true;
}

/** i 번째 곳으로: 그곳이 있는 탭으로 옮긴 뒤 짚는다. 화면에 없는 곳은 가던 방향(dir)으로 건너뛴다. */
async function showStep(i, dir = 1) {
  const L = G.steps.list;
  if (i < 0) { i = 0; dir = 1; }
  const s = L[i];
  if (!s) { clearPoint(); return; }
  const seq = ++G.stepSeq;
  G.steps.i = i;
  // 짚기마다 서버가 위치(at)를 붙여 보내면 ghostFind 가 그 화면으로 옮겨 찾는다. 위치가 없는 옛 동작만 앞의 탭 이동(route)으로 옮긴다.
  if (s.route && !s.at && window.ghostGo) { await window.ghostGo(s.route); await sleep(150); }
  if (seq !== G.stepSeq) return;                 // 그사이 [그만]·[다음]을 눌렀으면 멈춤
  const ok = await pointAt(s, i, L.length, L.length > 1, seq);
  if (!ok && L.length > 1 && seq === G.stepSeq) showStep(i + dir, dir);
}

/** 서버가 검증한 동작: 짚을 곳마다 바로 앞의 탭 이동을 붙여 두고, 말풍선 [이전]·[다음]으로 한 곳씩(탭을 오가며) 짚는다. */
async function run(actions) {
  const pts = [];
  let route = null;
  for (const a of actions || []) {
    if (a.type === "navigate") route = a.route;
    else if (a.type === "point") pts.push({ ...a, route });
  }
  clearPoint();
  if (pts.length) { G.steps = { list: pts, i: 0 }; showStep(0); }
  else if (route && window.ghostGo) await window.ghostGo(route);
}

/* ---- 비행: 살짝 튕기는 용수철, 이동할 때 휘는 호, 끝없이 둥실거림 ---- */
function loop() {
  let last = performance.now(), t = 0;
  const step = (now) => {
    G.raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const st = G.S, vw = innerWidth, vh = innerHeight, size = G.size, red = G.reduced;
    let tx = null, rest = false;
    const el = st.target ? findTarget(st.target) : null;
    if (el) {
      st.lost = 0;
      const r = el.getBoundingClientRect(), g = placeNear(r, size, vw, vh);
      st.gx = g.x; st.gy = g.y; tx = r.left + r.width / 2;
      const ring = G.el.ring.style;
      ring.transform = `translate(${r.left - 6}px, ${r.top - 6}px)`; ring.width = `${r.width + 12}px`; ring.height = `${r.height + 12}px`;
    } else {
      if (st.target && (st.lost += dt) > 1.5) { st.target = null; G.el.ring.classList.add("hide"); }
      const mobile = vw < 860;
      const panel = G.chat ? document.getElementById("gpanel") : null;
      if (panel && visible(panel)) {
        const pr = panel.getBoundingClientRect();
        if (mobile || pr.left < size + 30) { st.gx = vw - size / 2 - 12; st.gy = Math.max(size / 2 + 8, pr.top - size / 2 - 6); }
        else {                                      // 창 왼쪽, 쉬는 자리 높이(창 높이 안에서)
          st.gx = pr.left - size / 2 - 12;
          st.gy = clamp(vh - homeGap(size, vh) - size / 2, pr.top + size / 2, Math.max(pr.top + size / 2, pr.bottom - size / 2));
        }
      } else { st.gx = vw - size / 2 - (mobile ? 10 : 22); st.gy = vh - size / 2 - homeGap(size, vh); rest = true; }
      // 알림이 떠 있으면 그 위로(끄는 중에는 손을 따름). 알림이 사라지면 다시 제자리로 내려온다.
      // 쉬는 자리에서는 버튼·입력칸도 비켜 간다(못 비키면 흐려지고 누름 통과).
      if (!(G.drag && G.drag.moved)) {
        const y0 = Math.max(size / 2 + 8, aboveToasts(st.gx, st.gy, size));
        const a = rest ? avoidControls(st.gx, y0, size, vh, y0 < st.gy - 1 ? y0 : Infinity) : { y: y0, thru: false };
        st.gy = a.y; G.avoid = Math.round(y0 - a.y); setThru(a.thru);
      } else setThru(false);
    }
    if (el) setThru(false);
    if (!st.init) { st.x = st.gx; st.y = vh + size; st.init = true; }      // 처음엔 화면 아래에서 떠오름
    if (red || (G.drag && G.drag.moved)) { st.x = st.gx; st.y = st.gy; st.vx = st.vy = 0; }   // 끄는 동안은 손을 바로 따라옴
    else {
      const K = 16, C = 4.4;                                               // 일부러 덜 감쇠: 살짝 지나쳤다 자리 잡음(떠다니는 느낌)
      st.vx += (K * (st.gx - st.x) - C * st.vx) * dt; st.vy += (K * (st.gy - st.y) - C * st.vy) * dt;
      const sp0 = Math.hypot(st.vx, st.vy); if (sp0 > 1000) { st.vx *= 1000 / sp0; st.vy *= 1000 / sp0; }
      st.x += st.vx * dt; st.y += st.vy * dt;
    }
    // 날아갈 때마다 번갈아 한쪽으로 크게 휘었다가 도착하면 정확히 닫히는 호(도착하면 가만히 있음)
    if (Math.hypot(st.gx - st.fx, st.gy - st.fy) > 60) { st.fx = st.gx; st.fy = st.gy; st.sx = st.x; st.sy = st.y; st.sign = -st.sign; st.total = Math.max(1, Math.hypot(st.gx - st.x, st.gy - st.y)); }
    const fdx = st.fx - st.sx, fdy = st.fy - st.sy, fl = Math.hypot(fdx, fdy) || 1;
    const prog = clamp(1 - Math.hypot(st.gx - st.x, st.gy - st.y) / st.total, 0, 1);
    const arc = red ? 0 : Math.sin(prog * Math.PI) * Math.min(150, st.total * 0.16) * st.sign;
    const ax = (-fdy / fl) * arc, ay = (fdx / fl) * arc;
    const speed = Math.hypot(st.vx, st.vy);
    const nx = speed > 1 ? -st.vy / speed : 0, ny = speed > 1 ? st.vx / speed : 0;
    const weave = red ? 0 : Math.sin(t * 4.2) * Math.min(24, speed * 0.05);
    const dx = red ? 0 : Math.sin(t * 0.7) * 9 + Math.sin(t * 1.9) * 3, dy = red ? 0 : Math.sin(t * 1.1) * 8 + Math.sin(t * 2.3) * 2.5;
    // 말풍선이 붙은 기준점은 용수철+호만 따라가 도착하면 멈추고, 흔들림·둥실거림은 몸만 움직인다
    const px = st.x + ax, py = st.y + ay;
    G.el.wrap.style.transform = `translate3d(${px - size / 2}px, ${py - size / 2}px, 0)`;
    G.el.float.style.transform = `translate3d(${nx * weave + dx}px, ${ny * weave + dy}px, 0)`;
    const c = G.ctl;
    c.vx = clamp(st.vx / 700, -1, 1); c.vy = clamp(st.vy / 700, -1, 1); c.speed = speed; c.roll = clamp(-st.vx / 2600, -0.35, 0.35);
    c.look = tx !== null ? clamp((tx - px) / 600, -0.55, 0.55) : Math.sin(t * 0.6) * 0.18;   // 표적 쪽으로 돌되 사용자를 보고 있음
    const side = `${py < size + 110 ? "below" : "above"} ${px > vw / 2 ? "right" : "left"}`;
    if (side !== G.side) { G.side = side; G.el.bubble.className = `gbubble ${side}${G.bubble ? "" : " hide"}`; }
  };
  G.raf = requestAnimationFrame(step);
}

function show() {
  if (G.failed) return;
  G.hidden = false;
  G.el.wrap.classList.remove("hide");
  document.body.classList.add("has-ghost");
  G.S.init = false;
  if (!G.raf) loop();
  if (!G.glStop) paintBody();
}
/* 유령을 그리지 못했을 때만: 유령을 접고 🤖 버튼(#gbtn)이 길잡이를 맡는다. 다시 불러오면(새로고침) 또 시도한다. */
function fail() {
  G.failed = true; G.hidden = true;
  clearPoint();
  cancelAnimationFrame(G.raf); G.raf = 0;
  if (G.glStop) { G.glStop(); G.glStop = null; }
  G.el.wrap.classList.add("hide");
  document.body.classList.remove("has-ghost");
}

function mount() {
  if (G.mounted) return;
  G.mounted = true;
  if (!G.el.layer) build();
  G.el.layer.classList.remove("hide");
  if (G.failed) { G.el.wrap.classList.add("hide"); return; }
  show();
  // 인사는 이 브라우저에서 처음 한 번만, 짧게(첫 화면의 버튼을 오래 가리지 않게). 화면을 누르면 바로 접힌다.
  if (!lsGet("vh_ghost_hello") && !ssGet("vh_ghost_hello")) {
    lsSet("vh_ghost_hello", "1"); ssSet("vh_ghost_hello", "1");
    const bye = () => { if (G.bubble && G.bubble.n === undefined) setBubble(null); };
    G.helloT = [setTimeout(() => { setBubble({ text: "안녕하세요, 길잡이예요. 궁금하면 저를 눌러 물어보세요." }); talk();
        addEventListener("pointerdown", bye, { once: true }); }, 1500),
      setTimeout(bye, 5500)];
  }
}
function unmount() {
  if (!G.mounted) return;
  G.mounted = false;
  G.helloT.forEach(clearTimeout);
  clearPoint();
  cancelAnimationFrame(G.raf); G.raf = 0;
  if (G.glStop) { G.glStop(); G.glStop = null; }
  G.el.layer.classList.add("hide");
  document.body.classList.remove("has-ghost");
}

matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => { G.reduced = e.matches; });
let rzT = 0;
addEventListener("resize", () => { clearTimeout(rzT); rzT = setTimeout(() => { if (G.mounted && !G.hidden && sizeNow() !== G.size) paintBody(); }, 200); });
addEventListener("keydown", (e) => {
  if (!G.mounted) return;
  if (e.key === "Escape" && (G.S.target || G.steps.list.length)) clearPoint();
  // 둘러보기 중에는 ← → 로 넘긴다(글을 쓰는 중이면 그대로 둔다)
  else if (G.steps.list.length > 1 && !e.target.closest("input,textarea,select,[contenteditable]")) {
    if (e.key === "ArrowRight") { e.preventDefault(); if (G.steps.i < G.steps.list.length - 1) showStep(G.steps.i + 1, 1); else clearPoint(); }
    else if (e.key === "ArrowLeft" && G.steps.i > 0) { e.preventDefault(); showStep(G.steps.i - 1, -1); }
  }
});

window.Ghost = {
  mount, unmount, run, talk, clear: clearPoint,
  setChat(open) { G.chat = !!open; if (G.el.body) G.el.body.setAttribute("aria-expanded", G.chat); },
  get active() { return G.mounted && !G.hidden; },
  /** 쉬는 자리에서 버튼을 비켜 올라간 높이(px)와, 못 비켜 누름을 통과시키는 중인지. */
  get rest() { return { avoid: G.avoid || 0, thru: !!G.thru }; },
};
// 모듈이 늦게 불러와졌으면(이미 로그인된 뒤) 바로 붙는다
if (window.__ghostWant) mount();
