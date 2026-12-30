/* 대화 글을 마크다운으로 그리기 — AI 대화 기록 팝업(static/ailog.js)이 쓴다. index.html 보다 먼저 읽힌다(함수 선언만).
   라이브러리(static/vendor/chat)는 처음 쓸 때만 불러오고, 못 불러오면 허브의 간단한 md() 로 그린다.
   대화 글은 팀원·AI 가 쓴 '데이터'다: 글에 든 HTML 은 꾸밈 태그 몇 개만 남기고 글자로 보여 주고, 만든 HTML 은 DOMPurify 로 한 번 더 거르며,
   바깥 그림은 부르지 않고 링크로만 보여 준다. 구조도(mermaid)는 분리된 틀(/viewer) 안에서 그림으로 만들어 <img> 로만 붙인다. */
const MDX={mk:null,wait:null,frame:null,ready:null,n:0,calls:{}};
const MDX_TAG=/^(br|kbd|sub|sup|u|b|i|em|strong|s|del|ins|small|mark|details|summary)$/i;
function mdxLoad(){
  if(MDX.wait)return MDX.wait;
  const add=n=>new Promise((ok,no)=>{const s=document.createElement("script");s.src="static/vendor/chat/"+n;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  return MDX.wait=Promise.all(["marked.umd.js","purify.min.js","highlight.min.js"].map(add)).then(mdxSetup).catch(e=>{console.warn(e);MDX.wait=null})}

function mdxSetup(){
  const mk=new marked.Marked({gfm:true,breaks:true}),web=h=>/^(https?:\/\/|mailto:)/i.test(h||"");
  const a=(href,body,title)=>web(href)?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${title?` title="${esc(title)}"`:""}>${body}</a>`:`<span class="cvref" title="${esc(href)}">${body}</span>`;
  const html=t=>{const tags=t.match(/<\/?[a-z][^>]*>/gi)||[];
    return tags.length&&tags.every(x=>MDX_TAG.test(x.replace(/^<\/?|[\s/>].*$/gs,"")))&&!t.includes("<!")?t.replace(/<(\/?)([a-z]+)[^>]*>/gi,"<$1$2>"):""};
  mk.use({
    extensions:[
      // **"낱말"**은 처럼 뒤에 한글이 붙어도 굵게(표준 규칙은 이때 별표를 그대로 남긴다)
      {name:"kstrong",level:"inline",start:s=>s.indexOf("**"),tokenizer(s){const m=/^\*\*(?=[^\s*])((?:[^*\n`]|`[^`\n]*`)*[^\s*])\*\*(?!\*)/.exec(s);
        return m?{type:"kstrong",raw:m[0],tokens:this.lexer.inlineTokens(m[1])}:undefined},renderer(t){return `<strong>${this.parser.parseInline(t.tokens)}</strong>`}},
      // 주소 바로 뒤에 붙은 조사(…/io/에서)는 주소에 넣지 않는다
      {name:"kurl",level:"inline",start:s=>{const i=s.search(/https?:\/\//);return i<0?undefined:i},tokenizer(s){if(this.lexer.state.inLink)return;
        const m=/^https?:\/\/[^\s<>"'`|\\\u3131-\u318e\uac00-\ud7a3]+/.exec(s);if(!m)return;let u=m[0].replace(/[.,;:!?*_~]+$/,"");while(/[)\]]$/.test(u)&&(u.match(/[)\]]/g).length>(u.match(/[(\[]/g)||[]).length))u=u.slice(0,-1).replace(/[.,;:!?*_~]+$/,"");
        return u.length>9?{type:"kurl",raw:u,href:u}:undefined},renderer:t=>a(t.href,esc(t.href))}],
    renderer:{
      code:t=>mdxCode(t.text,t.lang),
      codespan:t=>`<code>${esc(t.text)}</code>`,
      heading(t){return `<h${Math.min(6,t.depth+2)} class="h${t.depth}">${this.parser.parseInline(t.tokens)}</h${Math.min(6,t.depth+2)}>`},
      html:t=>html(t.text)||(t.block?`<p class="cvraw">${esc(t.text.trim())}</p>`:esc(t.text)),
      link(t){return a(t.href,this.parser.parseInline(t.tokens),t.title)},
      image:t=>a(t.href,`[그림${t.text?": "+esc(t.text):""}]`,t.title),
      checkbox:t=>`<span class="cvck${t.checked?" on":""}" role="img" aria-label="${t.checked?"끝난 일":"할 일"}">${t.checked?"✓":""}</span> `,
      table(t){const c=(x,g)=>`<${g}${x.align?` class="${x.align==="right"?"cvr":x.align==="center"?"cvc":"cvl"}"`:""}>${this.parser.parseInline(x.tokens)}</${g}>`;
        return `<div class="cvtbl"><table><thead><tr>${t.header.map(x=>c(x,"th")).join("")}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map(x=>c(x,"td")).join("")}</tr>`).join("")}</tbody></table></div>`}}});
  MDX.mk=mk}

const MDX_OK={ALLOWED_TAGS:"a p br hr h3 h4 h5 h6 strong em b i u s del ins small mark sub sup kbd code pre blockquote ul ol li table thead tbody tr th td div span button details summary".split(" "),
  ALLOWED_ATTR:["href","target","rel","title","class","start","type","role","aria-label"],ALLOW_DATA_ATTR:false};
/* 상자 그림(┌─┐│)이 코드 울타리 없이 붙어 있으면 울타리를 둘러 준다(두 줄 이상일 때) */
const MDX_BOX=/[\u2500-\u257f]/,MDX_ART=/[\u2500-\u257f\u2580-\u259f]|[-=]{2,}[>+]|[+][-=]{2,}/;
function mdxBox(src){
  const out=[];let fence="",run=[];
  const flush=()=>{let tail=[];while(run.length&&!MDX_BOX.test(run[run.length-1]))tail.unshift(run.pop());if(run.length>1)out.push("","```text",...run,"```","");else out.push(...run);out.push(...tail);run=[]};
  for(const l of src.split("\n")){const f=/^\s*(?:>\s*)*(`{3,}|~{3,})/.exec(l);
    if(fence){out.push(l);if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length)fence="";continue}
    if(f){flush();fence=f[1];out.push(l);continue}
    if(MDX_BOX.test(l)&&!/`/.test(l)&&!/^\s*\|.*\|\s*$/.test(l)||run.length&&/^[\s|vV^\u2190-\u21ff\u25a0-\u25ff]*$/.test(l)){run.push(l);continue}   // 상자 사이의 화살표 줄도 같이
    flush();out.push(l)}
  flush();return out.join("\n")}
function mdxHtml(src){
  const s=String(src||"").replace(/\r\n?/g,"\n");if(!MDX.mk)return md(s);
  try{return DOMPurify.sanitize(MDX.mk.parse(mdxBox(s)),MDX_OK)}catch(e){console.warn(e);return `<p class="cvraw">${esc(s)}</p>`}}

/* 글로 그린 구조도: 한글은 두 칸, 선·화살표는 한 칸으로 맞춰 글꼴이 달라도 상자가 어긋나지 않게 한다 */
const MDX_WIDE=/[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|[\ud800-\udbff][\udc00-\udfff]/;
function mdxArt(t){return t.replace(/[\ud800-\udbff][\udc00-\udfff]|[^\x00-\x7f]|[&<>"']+/g,c=>/^[&<>"']/.test(c)?esc(c):/[\ufe0e\ufe0f\u200d]/.test(c)?"":`<span class="${MDX_WIDE.test(c)?"w2":"w1"}">${c}</span>`)}
function mdxCode(text,lang){
  const l=((lang||"").trim().split(/[\s{:,]/)[0]||"").toLowerCase(),t=text.replace(/\n+$/,"");
  const bar=(n,x="")=>`<div class="cvcb"><span>${esc(n)}</span>${x}<button type="button" class="cvcopy">복사</button></div>`;
  if((l==="mermaid"||l==="svg")&&t.length<30000)return `<div class="cvcode cvdia ${l}">${bar("구조도",`<button type="button" class="cvsrc hide">원문</button><button type="button" class="cvbig hide">크게</button>`)}<div class="cvpic hide"></div><pre><code>${esc(t)}</code></pre></div>`;
  if(/^(|text|txt|plain|plaintext|ascii|diagram|console|output)$/.test(l)&&t.length<20000&&MDX_ART.test(t)&&/[^\x00-\x7f]/.test(t))return `<div class="cvcode cvart">${bar(MDX_BOX.test(t)?"구조도":l)}<pre><code>${mdxArt(t)}</code></pre></div>`;
  let body=esc(t);if(l&&t.length<40000&&window.hljs&&hljs.getLanguage(l))try{body=hljs.highlight(t,{language:l,ignoreIllegals:true}).value}catch(e){}
  return `<div class="cvcode">${bar(l)}<pre><code>${body}</code></pre></div>`}

/* ---------- 구조도: 분리된 틀이 그림(SVG)만 만들어 넘긴다 ---------- */
function mdxFrame(){
  if(MDX.ready)return MDX.ready;
  return MDX.ready=new Promise((ok,no)=>{
    const f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.title="구조도 그리기";f.tabIndex=-1;f.setAttribute("aria-hidden","true");f.className="cvframe";f.referrerPolicy="no-referrer";
    MDX.on=e=>{if(e.source!==f.contentWindow||!e.data)return;if(e.data.vh==="ready")ok(f);else if(e.data.vh==="mermaid"&&MDX.calls[e.data.id]){MDX.calls[e.data.id](e.data);delete MDX.calls[e.data.id]}};
    addEventListener("message",MDX.on);f.src="viewer.html";document.body.appendChild(f);MDX.frame=f;setTimeout(()=>no(new Error("틀이 열리지 않음")),15000)})}
function mdxStop(){if(MDX.on)removeEventListener("message",MDX.on);if(MDX.frame)MDX.frame.remove();MDX.frame=MDX.ready=MDX.on=null;MDX.calls={}}
async function mdxDraw(code){const f=await mdxFrame(),id=++MDX.n;
  return new Promise(ok=>{const t=setTimeout(()=>{delete MDX.calls[id];ok({why:"시간이 너무 오래 걸립니다"})},15000);MDX.calls[id]=d=>{clearTimeout(t);ok(d)};f.contentWindow.postMessage({vh:"mermaid",id,code},"*")})}
/* 화면에 붙인 뒤 부른다: 구조도 칸마다 그림으로 바꾸고, 못 그리면 원문을 그대로 둔다 */
async function mdxPaint(root){
  for(const box of root.querySelectorAll(".cvdia:not([data-on])")){if(!box.isConnected)return;box.dataset.on=1;   // 다른 대화로 옮겼거나 닫았으면 그만 그린다
    const code=box.querySelector("code").textContent,isSvg=box.classList.contains("svg");let svg=isSvg&&/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(code)?code:"",why="";
    if(!isSvg)try{const d=await mdxDraw(code);svg=typeof d.svg==="string"?d.svg:"";why=String(d.why||"")}catch(e){why=e.message}
    if(!box.isConnected)return;
    const fail=()=>{box.classList.add("fail");box.querySelector(".cvcb span").textContent="구조도 원문";if(!isSvg){const p=document.createElement("p");p.className="cvwhy small mute";p.textContent="그림으로 그리지 못해 원문으로 보여 줍니다"+(why?` (${why.split("\n")[0].slice(0,160)})`:"");box.appendChild(p)}};
    if(!svg){fail();continue}
    if(isSvg&&!/xmlns=/.test(svg))svg=svg.replace(/<svg/i,'<svg xmlns="http://www.w3.org/2000/svg"');
    const v=/viewBox="\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(svg),img=new Image();
    if(v){img.width=Math.ceil(Math.min(+v[1],6000));img.height=Math.ceil(Math.min(+v[2],6000))}
    img.alt="구조도: "+code.replace(/\s+/g," ").slice(0,200);
    await new Promise(r=>{img.onload=()=>{const p=box.querySelector(".cvpic");p.replaceChildren(img);p.classList.remove("hide");box.querySelector("pre").classList.add("hide");box.querySelectorAll(".cvsrc,.cvbig").forEach(b=>b.classList.remove("hide"));r()};
      img.onerror=()=>{fail();r()};img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)})}}
/* 복사·원문·크게: 글 안에 onclick 을 넣지 않고 팝업이 한 번에 받는다. 처리했으면 true */
function mdxClick(e){const b=e.target.closest&&e.target.closest(".cvcopy,.cvsrc,.cvbig,.cvpic img");if(!b)return false;const box=b.closest(".cvcode");
  if(b.matches(".cvcopy"))copy(box.querySelector("code").textContent);
  else if(b.matches(".cvsrc")){const p=box.querySelector("pre"),src=p.classList.toggle("hide");box.querySelector(".cvpic").classList.toggle("hide",!src);b.textContent=src?"원문":"그림"}
  else mdxZoom(box.querySelector(".cvpic img"));
  return true}
function mdxZoom(img){
  const back=document.activeElement,d=document.createElement("div");d.className="dv cvzoom";
  d.innerHTML=`<div class="dvbox" role="dialog" aria-modal="true" aria-label="구조도 크게 보기"><div class="dvh"><h2>구조도</h2><button class="btn sm" type="button" data-z="-1" aria-label="작게">−</button><span class="small" aria-live="polite" style="min-width:44px;text-align:center"></span><button class="btn sm" type="button" data-z="1" aria-label="크게">+</button><button class="btn sm pri" type="button" data-z="0">닫기</button></div><div class="cvz" tabindex="0" role="region" aria-label="구조도 그림"></div></div>`;
  document.body.appendChild(d);const z=d.querySelector(".cvz"),c=img.cloneNode();z.appendChild(c);
  const w=img.width||img.naturalWidth||800,W=+img.getAttribute("width")||w,H=+img.getAttribute("height")||img.naturalHeight||600;
  let k=Math.max(.2,Math.min(2.5,(z.clientWidth-32)/W,Math.max((z.clientHeight-32)/H,.6)));
  const set=()=>{c.style.width=W*k+"px";c.style.height=H*k+"px";d.querySelector(".dvh span").textContent=Math.round(k*100)+"%"};set();
  const close=()=>{document.removeEventListener("keydown",key);d.remove();if(back&&back.isConnected)back.focus({preventScroll:true})},key=e=>{if(e.key==="Escape")return close();if(e.key!=="Tab")return;
    const f=[...d.querySelectorAll("button,.cvz")],i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus()};
  document.addEventListener("keydown",key);
  d.onclick=e=>{const b=e.target.closest("[data-z]");if(b){const n=+b.dataset.z;if(!n)return close();k=Math.max(.2,Math.min(5,k*(n>0?1.25:.8)));set()}else if(e.target===d)close()};
  d.querySelector('[data-z="0"]').focus()}
