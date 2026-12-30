/* 자료 보기 틀 안에서 도는 코드. 이 틀은 sandbox(출처 없음)라 허브의 세션·토큰·화면에 손댈 수 없다(hub/board.py 의 /viewer).
   부모(static/home.js)가 파일 내용을 postMessage 로 건네면 형식에 맞는 라이브러리만 불러와 그린다(AI 대화 기록의 구조도도 여기서 그린다: static/chatmd.js). 파일은 서버 밖으로 나가지 않는다. */
const LIB = document.currentScript.src.replace(/viewer\.js.*$/, "vendor/view/");
const $ = s => document.querySelector(s), view = $("#view");
let zoom = 1, onZoom = null;
// 넓이가 바뀌어도([전체화면]·창 크기·확대) 읽던 자리 그대로: 스크롤 비율을 적어 두었다가 다시 맞춘다
const wrap = $("#wrap"); let at = 0, hold = 0;
const keep = () => { wrap.scrollTop = at * wrap.scrollHeight };
wrap.addEventListener("scroll", () => { if (!hold) at = wrap.scrollTop / wrap.scrollHeight }, { passive: true });
addEventListener("resize", () => { clearTimeout(hold); hold = setTimeout(() => { hold = 0 }, 350); requestAnimationFrame(keep) });
// 쪽·슬라이드의 폭: 980px 까지, 화면이 크면 한 쪽이 화면 높이에 꼭 맞는 폭까지(가로로 긴 자료가 전체화면에서 커진다). r = 가로/세로
const fitW = r => Math.max(280, Math.min(wrap.clientWidth - 24, Math.max(980, (wrap.clientHeight - 24) * r)));
const MAXROW = 2000, MAXCOL = 80;

const script = n => new Promise((ok, no) => { const s = document.createElement("script"); s.src = LIB + n; s.onload = ok; s.onerror = () => no(new Error("보기 도구를 불러오지 못했습니다")); document.head.appendChild(s) });
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e };
const info = t => { $("#info").textContent = t };
function decode(buf) { try { return new TextDecoder("utf-8", { fatal: true }).decode(buf) } catch (e) { return new TextDecoder("euc-kr").decode(buf) } }   // 예전 엑셀이 만든 한글 CSV
function applyZoom() { $("#zv").textContent = Math.round(zoom * 100) + "%"; if (onZoom) onZoom(); else view.style.zoom = zoom; keep() }
$("#zi").onclick = () => { zoom = Math.min(3, zoom + .2); applyZoom() };
$("#zo").onclick = () => { zoom = Math.max(.4, zoom - .2); applyZoom() };

async function pdf(buf) {
  const lib = await import(LIB + "pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = LIB + "pdf.worker.min.mjs";
  const doc = await lib.getDocument({ data: buf, cMapUrl: LIB + "cmaps/", cMapPacked: true, standardFontDataUrl: LIB + "standard_fonts/", isEvalSupported: false }).promise;
  info(doc.numPages + "쪽");
  const first = (await doc.getPage(1)).getViewport({ scale: 1 }), pages = [];
  const width = () => fitW(first.width / first.height) * zoom;
  for (let i = 1; i <= doc.numPages; i++) { const p = el("div", "page"); p.dataset.n = i; view.appendChild(p); pages.push(p) }
  const size = () => pages.forEach(p => { const r = +p.dataset.r || first.height / first.width; p.style.width = width() + "px"; p.style.height = width() * r + "px" });
  async function draw(p) {
    if (p.dataset.on) return; p.dataset.on = 1;
    const pg = await doc.getPage(+p.dataset.n), b = pg.getViewport({ scale: 1 }); p.dataset.r = b.height / b.width;
    const w = width(); p.style.height = w * b.height / b.width + "px";
    const vp = pg.getViewport({ scale: w / b.width }), dpr = Math.min(window.devicePixelRatio || 1, 2), c = el("canvas");
    c.width = vp.width * dpr; c.height = vp.height * dpr;
    await pg.render({ canvasContext: c.getContext("2d"), viewport: vp, transform: [dpr, 0, 0, dpr, 0, 0] }).promise;
    if (!p.dataset.on) return;
    const t = el("div", "textLayer"); t.style.setProperty("--scale-factor", vp.scale); p.replaceChildren(c, t);
    await new lib.TextLayer({ textContentSource: pg.streamTextContent(), container: t, viewport: vp }).render();
  }
  // 보이는 쪽과 그 앞뒤만 그리고, 멀어진 쪽은 비워 메모리를 아낀다
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target).catch(() => {}); else if (e.target.dataset.on) { delete e.target.dataset.on; e.target.replaceChildren() } }), { root: $("#wrap"), rootMargin: "1200px 0px" });
  const redo = () => { pages.forEach(p => { delete p.dataset.on; p.replaceChildren(); io.unobserve(p) }); size(); keep(); pages.forEach(p => io.observe(p)) };
  onZoom = redo; let q; addEventListener("resize", () => { clearTimeout(q); q = setTimeout(redo, 200) });
  size(); await draw(pages[0]); pages.forEach(p => io.observe(p));
}

async function docx(buf) {
  await script("jszip.min.js"); await script("docx-preview.min.js");
  await window.docx.renderAsync(buf, view, null, { className: "docx", inWrapper: true, useBase64URL: true, renderAltChunks: false, breakPages: true });
  const s = view.querySelector("section.docx"), fit = () => { if (s) { const k = Math.min(1, (view.parentElement.clientWidth - 16) / (s.offsetWidth + 24)); view.firstElementChild.parentElement.style.zoom = k * zoom } };
  onZoom = fit; if (s) { view.style.zoom = 1; fit(); addEventListener("resize", () => { view.style.zoom = 1; fit() }) }
}

async function sheet(buf, ext) {
  await script("xlsx.full.min.js"); const X = window.XLSX, text = ext === "csv" || ext === "tsv";
  const wb = X.read(text ? decode(buf) : buf, { type: text ? "string" : "array", sheetRows: MAXROW + 1, cellHTML: false, cellFormula: false, dense: true });
  const names = wb.SheetNames.filter((n, i) => !(wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[i] && wb.Workbook.Sheets[i].Hidden));
  const tabs = $("#tabs"), box = el("div", "sheet"); view.appendChild(box);
  function show(n) {
    [...tabs.children].forEach(b => b.setAttribute("aria-pressed", b.textContent === n));
    const ws = wb.Sheets[n]; box.replaceChildren(); if (!ws["!ref"]) { info("빈 시트"); return }
    const full = X.utils.decode_range(ws["!fullref"] || ws["!ref"]), r = X.utils.decode_range(ws["!ref"]);
    const R = Math.min(r.e.r, r.s.r + MAXROW - 1), C = Math.min(r.e.c, r.s.c + MAXCOL - 1), skip = new Set(), span = {};
    (ws["!merges"] || []).forEach(m => { if (m.s.r > R || m.s.c > C) return; span[m.s.r + "," + m.s.c] = [Math.min(m.e.r, R) - m.s.r + 1, Math.min(m.e.c, C) - m.s.c + 1];
      for (let a = m.s.r; a <= Math.min(m.e.r, R); a++) for (let b = m.s.c; b <= Math.min(m.e.c, C); b++) if (a !== m.s.r || b !== m.s.c) skip.add(a + "," + b) });
    const t = el("table"), h = t.createTHead().insertRow(); h.appendChild(el("th"));
    for (let c = r.s.c; c <= C; c++) h.appendChild(el("th", "", X.utils.encode_col(c)));
    const body = t.createTBody(), data = ws["!data"] || [];
    for (let a = r.s.r; a <= R; a++) { const tr = body.insertRow(); tr.appendChild(el("th", "", a + 1));
      for (let c = r.s.c; c <= C; c++) { if (skip.has(a + "," + c)) continue; const v = (data[a] || [])[c], td = tr.insertCell();
        if (v) { td.textContent = v.w !== undefined ? v.w : v.v === undefined ? "" : String(v.v); if (v.t === "n") td.className = "n" }
        const s = span[a + "," + c]; if (s) { td.rowSpan = s[0]; td.colSpan = s[1] } } }
    box.appendChild(t);
    const rows = full.e.r - full.s.r + 1, cols = full.e.c - full.s.c + 1;
    info(`${rows}줄 × ${cols}칸${rows > MAXROW || cols > MAXCOL ? ` 중 앞 ${Math.min(rows, MAXROW)}줄 × ${Math.min(cols, MAXCOL)}칸만 보임 — 전체는 내려받아 보세요` : ""}`);
  }
  if (names.length > 1) names.forEach(n => { const b = el("button", "", n); b.onclick = () => show(n); tabs.appendChild(b) });
  show(names[0]);
}

async function pptx(buf) {
  await script("pptx-preview.umd.js");
  const w = Math.max(280, Math.min(view.clientWidth - 24, 980)), box = el("div", "slides"); view.appendChild(box);
  await window.pptxPreview.init(box, { width: w, mode: "list" }).preview(buf);
  const n = box.querySelectorAll(".pptx-preview-slide-wrapper").length; if (!n) throw new Error("슬라이드를 읽지 못했습니다"); info(n + "장 · 글꼴과 배치는 파워포인트와 조금 다를 수 있습니다");
  const s = box.querySelector(".pptx-preview-slide-wrapper"), r = s.offsetWidth / s.offsetHeight, fit = () => { const k = fitW(r) / w; view.style.zoom = (Math.abs(k - 1) < .01 ? 1 : k) * zoom };
  onZoom = fit; fit(); addEventListener("resize", fit);
}

function media(tag, buf, type) { const m = el(tag, "media"); if (tag !== "img") m.controls = true; else m.alt = "올린 그림"; m.src = URL.createObjectURL(new Blob([buf], { type }));
  view.appendChild(m); return new Promise((ok, no) => { m.onload = m.onloadedmetadata = () => { if ((m.naturalWidth || m.videoWidth) >= (m.naturalHeight || m.videoHeight)) m.classList.add("whole"); ok() }; m.onerror = () => no(new Error("파일을 읽지 못했습니다")) }) }

function text(buf) { let t = decode(buf); const cut = t.length > 500000; if (cut) t = t.slice(0, 500000); view.appendChild(el("pre", "text", t)); if (cut) info("앞부분만 보임 — 전체는 내려받아 보세요") }
function ipynb(buf) { const nb = JSON.parse(decode(buf)), join = x => Array.isArray(x) ? x.join("") : x || "";
  (nb.cells || []).forEach(c => { view.appendChild(el("pre", c.cell_type === "code" ? "text code" : "text", join(c.source)));
    (c.outputs || []).forEach(o => { const d = o.data || {}; if (d["image/png"]) { const i = el("img", "media"); i.alt = "실행 결과 그림"; i.src = "data:image/png;base64," + join(d["image/png"]).replace(/\s/g, ""); view.appendChild(i) }
      else { const x = join(o.text) || join(d["text/plain"]); if (x) view.appendChild(el("pre", "text out", x)) } }) }) }

const DRAW = { pdf, docx, sheet, pptx, text, ipynb, img: (b, e, t) => media("img", b, t), video: (b, e, t) => media("video", b, t), audio: (b, e, t) => media("audio", b, t), html: (b, e, t, h) => { const d = el("div", "mdv"); d.innerHTML = h; view.appendChild(d) } };
// 문서 안의 링크: 웹 주소만 새 탭으로, 나머지(스크립트·파일 주소)는 막는다
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[href]"); if (!a) return; const h = a.getAttribute("href");
  if (h.startsWith("#")) { e.preventDefault(); const t = document.getElementById(h.slice(1)); if (t) t.scrollIntoView(); return }
  if (/^https?:\/\//i.test(a.href)) { a.target = "_blank"; a.rel = "noopener noreferrer" } else e.preventDefault() }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") parent.postMessage({ vh: "close" }, "*") });
// 파일을 이 틀 위로 끌고 오면: 브라우저가 열어 버리지 않게 막고, 허브가 받도록 알린다(파일 자체는 건드리지 않는다)
for (const k of ["dragenter", "dragover", "drop"]) addEventListener(k, e => { if (!e.dataTransfer || !e.dataTransfer.types.includes("Files")) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "none"; if (k !== "drop") parent.postMessage({ vh: "filedrag" }, "*") });
let used = false;
addEventListener("message", async e => {
  if (e.source !== parent || used || !e.data || !DRAW[e.data.kind]) return; used = true;
  const { kind, buf, ext, type, html, dark } = e.data; if (dark) document.documentElement.dataset.theme = "dark"; document.body.dataset.kind = kind;
  try { await DRAW[kind](buf, ext, type, html); $("#wait").remove(); parent.postMessage({ vh: "ok" }, "*") }
  catch (x) { console.warn(x); parent.postMessage({ vh: "fail", why: x && x.name === "PasswordException" ? "비밀번호가 걸린 파일입니다" : "" }, "*") }
});

/* ---------- 멘토 피드백의 [구역 캡처] ----------
   허브 화면은 이 틀 안을 읽을 수 없다(그래서 안전하다). 허브가 '이 구역을 그려 달라'고 하면 틀이 스스로 지금 보이는 대로 캔버스에 그려 그림만 넘긴다.
   PDF 쪽·그림·차트는 그대로 옮기고, 글은 화면에 놓인 자리에 낱말 단위로 다시 쓴다. 허브가 받는 것은 그림뿐이라 문서 내용이 허브에서 실행되지 않는다. */
async function shot(r, scale) {
  const c = el("canvas"); c.width = Math.max(1, Math.round(r.w * scale)); c.height = Math.max(1, Math.round(r.h * scale));
  const g = c.getContext("2d"); g.setTransform(scale, 0, 0, scale, -r.x * scale, -r.y * scale); g.textBaseline = "alphabetic";
  const out = b => b.right <= r.x || b.bottom <= r.y || b.left >= r.x + r.w || b.top >= r.y + r.h, seen = v => v && v !== "transparent" && !/^rgba\(.*, 0\)$/.test(v);
  const pic = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("img")); i.src = src });
  const range = document.createRange(), rectAt = (n, i) => { range.setStart(n, i); range.setEnd(n, i + 1); return range.getClientRects()[0] };
  function words(n, cs, k) {
    const s = n.data, L = s.length; let a = 0, z = L;
    if (L > 400) {     // 긴 글은 보이는 줄만: 위에서 아래로 흐르므로 반씩 좁혀 찾는다
      const find = ok => { let lo = 0, hi = L; while (lo < hi) { const m = (lo + hi) >> 1; let j = m, b; while (j < L && !(b = rectAt(n, j))) j++; if (!b || ok(b)) hi = m; else lo = j + 1 } return lo };
      a = Math.max(0, find(b => b.bottom > r.y) - 1); z = find(b => b.top >= r.y + r.h) }
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * k}px ${cs.fontFamily}`; g.fillStyle = cs.color;
    const put = (t, b) => { if (!t || out(b)) return; const m = g.measureText(t), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent, w = b.right - b.left, q = m.width > 0 ? Math.min(2, Math.max(.5, w / m.width)) : 1;
      g.save(); g.translate(b.left, b.top + (b.bottom - b.top - A - D) / 2 + A); g.scale(q, 1); g.fillText(t, 0, 0); g.restore();
      if (/underline|line-through/.test(cs.textDecorationLine)) g.fillRect(b.left, /underline/.test(cs.textDecorationLine) ? b.bottom - 2 * k : (b.top + b.bottom) / 2, w, Math.max(1, k)) };
    let t = "", b = null; const flush = () => { if (b) put(t, b); t = ""; b = null };
    for (let i = a; i < z; i++) { const ch = s[i]; if (/\s/.test(ch)) { flush(); continue }
      if (/[\uDC00-\uDFFF]/.test(ch) && b) { t += ch; continue }
      const q = rectAt(n, i); if (!q || !q.width) { if (b) t += ch; continue }
      if (b && (Math.abs(q.top - b.top) > 1 || q.left < b.right - 2)) flush();
      if (b) { t += ch; b.right = q.right } else { t = ch; b = { left: q.left, right: q.right, top: q.top, bottom: q.bottom } } }
    flush() }
  async function walk(e, k) {
    const b = e.getBoundingClientRect(), off = out(b);
    if (off && (!e.firstElementChild || /^(TD|TH|P|PRE|LI|SPAN|IMG|svg|CANVAS)$/.test(e.tagName))) return;
    if (/^(SCRIPT|STYLE)$/.test(e.tagName) || e.classList.contains("textLayer")) return;       // PDF 의 글 층은 투명(고르기용)
    const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return;
    if (e.offsetWidth > 8 && b.width) k = b.width / e.offsetWidth;        // 확대·축소, 슬라이드 맞춤 비율
    const clip = cs.overflowX !== "visible" && e !== document.body; if (clip && off) return;
    g.save(); g.globalAlpha *= +cs.opacity;
    if (!off) {
      if (seen(cs.backgroundColor)) { g.fillStyle = cs.backgroundColor; g.beginPath(); const R = Math.min((parseFloat(cs.borderTopLeftRadius) || 0) * k, b.width / 2, b.height / 2); if (g.roundRect) g.roundRect(b.left, b.top, b.width, b.height, R); else g.rect(b.left, b.top, b.width, b.height); g.fill() }
      const bg = /^url\("((?:data|blob):[^"]+)"\)/.exec(cs.backgroundImage);
      if (bg) try { const i = await pic(bg[1]), cover = cs.backgroundSize === "cover", q = Math.max(b.width / i.width, b.height / i.height); g.save(); g.beginPath(); g.rect(b.left, b.top, b.width, b.height); g.clip();
        if (cover) g.drawImage(i, b.left + (b.width - i.width * q) / 2, b.top + (b.height - i.height * q) / 2, i.width * q, i.height * q); else g.drawImage(i, b.left, b.top, b.width, b.height); g.restore() } catch (x) {}
      for (const [s, x, y, w, h] of [["Top", 0, 0, 1, 0], ["Bottom", 0, 1, 1, 0], ["Left", 0, 0, 0, 1], ["Right", 1, 0, 0, 1]]) { const n = parseFloat(cs[`border${s}Width`]) * k; if (!n || cs[`border${s}Style`] === "none" || !seen(cs[`border${s}Color`])) continue;
        g.fillStyle = cs[`border${s}Color`]; g.fillRect(x ? b.right - n : b.left, y ? b.bottom - n : b.top, w ? b.width : n, h ? b.height : n) } }
    if (/^(IMG|CANVAS|VIDEO)$/.test(e.tagName)) { try { if (b.width && b.height) g.drawImage(e, b.left, b.top, b.width, b.height) } catch (x) {} g.restore(); return }
    if (e.tagName === "svg") { try { const s = e.cloneNode(true); s.setAttribute("xmlns", "http://www.w3.org/2000/svg"); s.setAttribute("width", b.width); s.setAttribute("height", b.height); if (!s.getAttribute("viewBox")) s.setAttribute("viewBox", `0 0 ${b.width / k} ${b.height / k}`); s.style.position = "static"; s.style.transform = "none";
      g.drawImage(await pic("data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(s))), b.left, b.top, b.width, b.height) } catch (x) {} g.restore(); return }
    if (clip) { g.beginPath(); g.rect(b.left, b.top, b.width, b.height); g.clip() }
    if (cs.display === "list-item" && cs.listStyleType !== "none" && !off) { range.selectNodeContents(e); const q = range.getClientRects()[0], z = parseFloat(cs.fontSize) * k; g.fillStyle = cs.color; g.font = `${cs.fontWeight} ${z}px ${cs.fontFamily}`;
      const t = cs.listStyleType === "decimal" ? [...e.parentElement.children].indexOf(e) + (e.parentElement.start || 1) + "." : "•"; if (q) g.fillText(t, q.left - g.measureText(t).width - z * .45, q.bottom - (q.bottom - q.top) * .24) }
    const later = [];      // 붙박이 칸(표의 첫 줄·첫 칸)은 다른 칸 위에
    for (const n of e.childNodes) { if (n.nodeType === 3) { if (n.data.trim() && seen(cs.color)) words(n, cs, k) } else if (n.nodeType === 1) { if (n.tagName === "THEAD") later.push(n); else await walk(n, k) } }
    for (const n of later) await walk(n, k);
    g.restore() }
  g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fillRect(r.x, r.y, r.w, r.h);
  await walk(document.body, 1); return c.toDataURL("image/png") }
addEventListener("message", async e => { const d = e.data; if (e.source !== parent || !d || d.vh !== "shot") return;
  let image = ""; try { image = await shot(d.rect, Math.min(2, Math.max(1, +d.scale || 1))) } catch (x) { console.warn(x) }
  parent.postMessage({ vh: "shot", id: d.id, image }, "*") });
/* ---------- AI 대화 기록의 구조도(mermaid) ----------
   대화 글은 믿을 수 없으므로 허브 화면이 아니라 이 틀 안에서 그리고, 허브는 결과를 <img> 로만 붙인다(그림 안의 스크립트·바깥 주소는 돌지 않는다). */
let mm = null;
async function dia(code, id) {
  await (mm = mm || script("mermaid.min.js").then(() => window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "default", suppressErrorRendering: true,
    fontFamily: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif' })));
  const src = code.replace(/<\/?(small|b|i|u|em|strong|span|font|div|p|sub|sup|code)(\s[^<>]*)?>/gi, ""), go = (s, n) => window.mermaid.render("d" + id + n, s).then(r => r.svg);
  // 이름 안의 괄호를 따옴표로 감싸지 않은 것(A[허브 (FastAPI)])은 흔한 실수라 감싸서 한 번 더 그려 본다
  try { return await go(src, "a") } catch (x) { const q = src.replace(/([\w\uac00-\ud7a3])\[([^\]\["\n]*[()][^\]\["\n]*)\]/g, (m, a, t) => /^\(.*\)$/.test(t) ? m : `${a}["${t}"]`); if (q === src) throw x; try { return await go(q, "b") } catch (y) { throw x } } }
addEventListener("message", async e => { const d = e.data; if (e.source !== parent || !d || d.vh !== "mermaid") return;
  let svg = "", why = ""; try { svg = await dia(String(d.code || ""), +d.id || 0) } catch (x) { why = String((x && x.message) || x).slice(0, 300) }
  parent.postMessage({ vh: "mermaid", id: d.id, svg, why }, "*") });
parent.postMessage({ vh: "ready" }, "*");
