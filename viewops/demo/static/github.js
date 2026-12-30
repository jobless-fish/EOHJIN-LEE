/* [GitHub] 탭(주소 이름은 예전 그대로 repo). 팀 저장소와 허브 작업이 맞는지 본다. 읽기만 하고 작업 상태는 사람이 바꾼다.
   맞춰 보기는 서버(hub/gitcheck.py)가 하고, 여기서는 위 한 줄 요약(폴더 구조는 여기서 펼침)과 세 칸(작업과 코드·열린 PR·최근 커밋)을 그린다.
   PR 제목·커밋 글·파일 이름은 저장소에 쓸 수 있는 누구나 적은 데이터라 늘 esc() 로 글자만 보인다. 게스트에게는 이 탭이 없다. index.html 보다 먼저 읽힌다. */
const GH_KIND={merged_open:["wn","합쳐짐"],done_open:["wn","PR 열림"],done_empty:["no","코드 없음"],code_todo:["ac","코드 있음"]};
const GH_CI={pass:["ok","검사 통과"],fail:["no","검사 실패"],run:["","검사 중"]};
const ghA=(url,t)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${t}</a>`;
const ghRule=`PR 제목이나 커밋 앞에 작업 번호를 적으면(예: <b>4.1.2 저장소 뼈대</b>) 그 작업과 이어집니다.`;
function ghState(a){return a.state==="wait"?["","확인 전"]:a.n?["wn",`확인할 것 ${a.n}건`]:a.linked||a.folders_code||a.pulls.length?["ok","맞음"]:["","아직 맞춰 볼 코드가 없음"]}
/* 자동 확인은 서버가 정해진 시각(업무 시간 09:00~18:00)에 한다. 그 시각까지 [지금 확인]은 눌리지 않고, 지나면 화면을 새로 읽어 결과와 다음 시각을 보인다 */
const ghDue=r=>r.next_check*1000<=Date.now();
function ghWhen(ts){const d=new Date(ts*1000),t=new Date();t.setDate(t.getDate()+1);const s=fmt(ts);return d.toDateString()===t.toDateString()?"내일 "+s.split(" ").pop():s.replace("오늘 ","")}
let ghTimer=null;
function ghWait(r){clearTimeout(ghTimer);if(!r.configured)return;const left=r.next_check*1000-Date.now();
  ghTimer=setTimeout(async()=>{if(tab!=="repo")return;const b=$("#ghnow");if(b){b.disabled=false;b.title=""}
    if(document.hidden||document.querySelector(".modal")||document.querySelector("#main input:focus"))return ghWait({...r,next_check:Date.now()/1000});
    await render(true)},left>0?left+5000:15000)}
function ghSum(r,fs){const a=r.audit,c=a.connection,s=ghState(a),cs=r.contract_state||{};
  const facts=[a.numbered?`PR·커밋과 이어진 작업 ${a.linked}개`:"",a.folders?`산출물 폴더가 있는 작업 ${a.folders}개 중 ${a.folders_code}개에 코드`:"",
    cs._ts&&!cs._off&&!a.contract_bad.length?"계약 파일은 허브와 같음":""].filter(Boolean);
  return `<div class="card ghsum" data-guide="repo-status" data-nofit><div class="row mhead"><h2>${ghA(r.url,esc(r.repo))}${r.branch?` <span class="small mute">${esc(r.branch)}</span>`:""} <span class="pill ${s[0]}">${s[1]}</span></h2>
    ${ME.is_admin?`<div class="ghbt"><button class="btn sm" type="button" id="ghnow" onclick="pollRepo(this)" ${ghDue(r)?"":`disabled title="다음 확인(${ghWhen(r.next_check)})이 지나면 누를 수 있습니다"`}>지금 확인</button><button class="btn sm" type="button" data-guide="repo-setup" onclick="ghSetup()">연결 설정</button></div>`:""}</div>
    ${c.issues.map(x=>`<p class="ghwarn">${I("triangle-alert","s")} <span>${esc(x)}</span></p>`).join("")}
    ${a.contract_bad.length?`<p class="ghwarn">${I("triangle-alert","s")} <span>계약 파일이 허브와 다릅니다: ${esc(a.contract_bad.join(", "))}. 허브 최신본을 저장소의 <code>${esc(r.contract_dir)}/</code>에 올려 주세요. <button class="btn sm" type="button" onclick="dl('/api/repo/contracts')">허브 최신 계약 받기</button></span></p>`:""}
    <div class="row ghfoot"><p class="small mute">${[...facts,`마지막 확인 ${c.ts?fmt(c.ts):"아직 안 함"}`,`다음 확인 ${ghWhen(r.next_check)}`].filter(Boolean).join(" · ")}</p>
      <div class="ghbt"><button class="btn sm" type="button" data-guide="repo-readme" aria-haspopup="dialog" onclick="ghReadme()">README</button><button class="btn sm ghfb" type="button" data-guide="repo-tree" aria-expanded="${GHTREE}" aria-controls="ghfold" onclick="ghFold(this)">폴더 구조 ${I("chevron-right","s")}</button></div></div>
    <div id="ghfold" data-keep="ghfold" ${GHTREE?"":"hidden"}>${GHTREE?ghTree(r,fs):""}</div></div>`}
function ghTasks(a){return `<div class="card" data-guide="repo-tasks" data-nofit="wide" data-keep="ghtasks"><h2>작업과 코드${a.tasks.length?` <span class="badge">${a.tasks.length}</span>`:""}</h2>
  ${a.tasks.length?`<ul class="wrisk">${a.tasks.map(t=>{const k=GH_KIND[t.kind];return `<li><span class="pill ${k[0]}">${k[1]}</span><div class="wr-b"><div class="wr-t"><code>${esc(t.wbs_id)}</code> ${esc(t.title)}</div>
      <div class="small mute">${esc(t.who||"담당자 없음")}</div><div class="small">${esc(t.why)}${t.url?` · ${ghA(t.url,"PR 보기")}`:""}</div></div><button class="btn sm" type="button" onclick="taskOpen(${t.id})" aria-label="${esc(t.title)} 열기">열기</button></li>`}).join("")}</ul>`
    :`<p class="small">${a.numbered?"어긋난 작업이 없습니다.":"WBS 번호가 있는 작업이 없어 맞춰 보지 않습니다."}</p>`}
  <p class="small mute">${ghRule}</p>
  ${a.loose.length?`<h3>작업 번호 없이 합쳐진 PR ${a.loose.length}개</h3><ul class="ghlist">${a.loose.map(p=>`<li>${ghA(p.url,`#${p.number} ${esc(p.title)}`)}<span class="small mute">${esc(p.who||"?")} · ${fmt(p.merged_at)}${p.unknown.length?` · WBS에 없는 번호 ${esc(p.unknown.join(", "))}`:""}</span></li>`).join("")}</ul>`:""}</div>`}
function ghPulls(a){const ps=[...a.pulls].sort((x,y)=>(y.why.length>0)-(x.why.length>0)||y.number-x.number);
  return `<div class="card" data-guide="repo-pulls" data-nofit="wide" data-keep="ghpulls"><h2>열린 PR${ps.length?` <span class="badge">${ps.length}</span>`:""}</h2>
  ${ps.length?`<ul class="ghlist">${ps.map(p=>{const ci=GH_CI[p.ci];return `<li>${ghA(p.url,`#${p.number} ${esc(p.title)}`)}
      <span class="small mute">${esc(p.who||"?")} · ${p.tasks.length?`작업 ${esc(p.tasks.map(t=>t.wbs_id).join(", "))}`:p.unknown.length?`WBS에 없는 번호 ${esc(p.unknown.join(", "))}`:"작업 번호 없음"}</span>
      <span>${p.draft?`<span class="pill">초안</span>`:""}${ci?`<span class="pill ${ci[0]}">${ci[1]}</span>`:""}${p.idle_days>=a.stale_days&&!p.draft?`<span class="pill wn">${p.idle_days}일째 그대로</span>`:""}</span>
      ${p.ci==="fail"&&p.why[0]?`<span class="small">${esc(p.why[0])}</span>`:""}</li>`}).join("")}</ul>`
    :`<p class="small mute">열린 PR이 없습니다. ${a.stale_days}일 넘게 그대로이거나 자동 검사가 실패한 PR은 여기서 위로 올라옵니다.</p>`}</div>`}
/* 내 GitHub 아이디: 정해 두었으면 한 줄로만, [바꾸기]를 누르면 칸이 나온다 */
function ghId(login){return `<div class="ghid" data-guide="github-id">${login?`<p class="small"><span class="mute">내 GitHub 아이디</span> <b>${esc(login)}</b> <button class="btn sm quiet" type="button" onclick="this.closest('.ghid').innerHTML=ghIdForm(this.previousElementSibling.textContent);$('#mygh').focus()">바꾸기</button></p>`:ghIdForm("")}</div>`}
const ghIdForm=login=>`<label for="mygh">내 GitHub 아이디</label><div class="row"><input type="text" id="mygh" value="${esc(login)}" placeholder="GitHub 아이디" autocomplete="off" onkeydown="if(event.key==='Enter')ghIdSave()"><button class="btn" type="button" onclick="ghIdSave()">저장</button></div>
  <p class="small mute">커밋과 PR이 내 이름으로 보이고, 보고 초안에 내 커밋이 들어갑니다.</p>`;
async function ghIdSave(){await setGH(ME.id,$("#mygh").value.trim());render()}
/* README 팝업: 글은 GitHub 가 그린 HTML 을 열 때마다 새로 받아(바뀐 것이 없으면 GitHub 가 그렇다고만 답함) DOMPurify 로 거르고,
   허브 화면과 서식·이름이 섞이지 않게 섀도 DOM 안에서 GitHub 서식(static/vendor/ghmd)으로 보인다. 그림은 GitHub 주소만, 구조도는 분리된 틀(/viewer)에서 그린다 */
const GHMD_CLASS=/^(octicon(-[\w-]+)?|mr-2|highlight(-[\w-]+)?|pl-[\w-]+|markdown-alert[\w-]*|contains-task-list|task-list-item[\w-]*|footnotes|data-footnote[\w-]*|sr-only)$/;
const GHMD_CSS=`:host{all:initial;display:block}.markdown-body{box-sizing:border-box;max-width:1012px;margin:0 auto;padding:32px}.markdown-body [id]{scroll-margin-top:16px}.markdown-body a[href]{text-decoration:underline;text-underline-offset:.2rem}
  .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.ghdia{margin:0 0 16px;text-align:center}.ghdia img{max-width:100%;height:auto;padding:12px;box-sizing:border-box;border-radius:6px;background:#fff;cursor:zoom-in}
  a:focus-visible,summary:focus-visible,.ghdia img:focus-visible{outline:2px solid currentColor;outline-offset:2px}@media(max-width:767px){.markdown-body{padding:16px}}`;
function ghMd(d,dark){
  const ref=GHR.branch?GHR.branch.split("/").map(encodeURIComponent).join("/"):"HEAD",page=`${GHR.url}/blob/${ref}/`,raw=`https://raw.githubusercontent.com/${GHR.repo}/${ref}/`,dir=d.path.split("/").slice(0,-1).map(x=>encodeURIComponent(x)+"/").join("");
  const at=(u,to)=>{try{return /^[a-z][a-z\d+.-]*:/i.test(u)?new URL(u):u.startsWith("//")?new URL("https:"+u):/^\/[^/]+\/[^/]+\/(blob|raw|tree)\//.test(u)?new URL(u,"https://github.com"):u[0]==="/"?new URL(u.slice(1),to):new URL(u,to+dir)}catch(e){return null}};
  const pic=u=>{const x=at((u||"").trim(),raw);if(!x||x.protocol!=="https:")return null;if(x.hostname==="github.com")x.pathname=x.pathname.replace(/^(\/[^/]+\/[^/]+)\/blob\//,"$1/raw/");return x.hostname==="github.com"||x.hostname.endsWith(".githubusercontent.com")?x.href:null};
  const f=DOMPurify.sanitize(d.html,{USE_PROFILES:{html:true,svg:true},FORBID_TAGS:["style","form","button","textarea","select","option","dialog","video","audio","image","foreignobject","link","meta","title"],FORBID_ATTR:["style","name","action","usemap"],ALLOW_DATA_ATTR:false,RETURN_DOM_FRAGMENT:true}),each=(q,fn)=>f.querySelectorAll(q).forEach(fn);
  each("pre[lang=mermaid]",e=>{const b=document.createElement("div"),p=document.createElement("pre");b.className="ghdia";p.textContent=e.textContent;b.append(p);(e.closest("section")||e).replaceWith(b)});
  each(".markdown-heading",e=>{const h=e.querySelector("h1,h2,h3,h4,h5,h6"),a=e.querySelector(".anchor");if(h){if(a)h.id=a.id;e.replaceWith(h)}});each("a.anchor",e=>e.remove());
  each("[id]",e=>{if(!e.id.startsWith("user-content-"))e.removeAttribute("id")});
  each("[class]",e=>{if(e.className==="ghdia")return;const c=[...e.classList].filter(x=>GHMD_CLASS.test(x));c.length?e.setAttribute("class",c.join(" ")):e.removeAttribute("class")});
  each("input",e=>{if(e.getAttribute("type")!=="checkbox")return e.remove();e.disabled=true;e.setAttribute("aria-label",e.hasAttribute("checked")?"끝난 일":"할 일")});
  each("a",e=>{const h=e.getAttribute("href");if(h==null||h[0]==="#")return;const x=at(h,page);if(!x||!/^(https?|mailto):$/.test(x.protocol))return e.removeAttribute("href");e.href=x.href;e.target="_blank";e.rel="noopener noreferrer"});
  each("source",e=>{const m=e.getAttribute("media")||"",s=pic((e.getAttribute("srcset")||"").split(/[\s,]/)[0]),w=/prefers-color-scheme:\s*(dark|light)/.exec(m);if(!s||w&&(w[1]==="dark")!==dark)return e.remove();e.setAttribute("srcset",s);if(w)e.removeAttribute("media")});
  each("img",e=>{const s=pic(e.getAttribute("src"));e.removeAttribute("srcset");if(!s){const t=document.createElement("span");t.textContent=e.alt||"[그림]";return e.replaceWith(t)}e.src=s;e.loading="lazy";e.referrerPolicy="no-referrer"});
  const art=document.createElement("article");art.className="markdown-body";art.lang="ko";art.append(...(f.querySelector("article")||f.querySelector("#readme")||f).childNodes);return art}
async function ghDraw(art){
  for(const b of art.querySelectorAll(".ghdia")){let d;try{d=await mdxDraw(b.textContent)}catch(e){d={}}if(!b.isConnected)return;if(typeof d.svg!=="string"||!d.svg)continue;      // 못 그리면 원문 그대로
    const v=/viewBox="\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(d.svg),img=new Image();if(v){img.width=Math.ceil(Math.min(+v[1]+24,6000));img.height=Math.ceil(Math.min(+v[2]+24,6000))}
    img.alt="구조도: "+b.textContent.replace(/\s+/g," ").slice(0,200);img.tabIndex=0;img.setAttribute("role","button");img.title="크게 보기";img.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();img.click()}};img.onload=()=>b.replaceChildren(img);img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(d.svg)}}
async function ghReadme(){
  const m=document.createElement("div"),back=document.activeElement;m.className="modal";
  m.innerHTML=`<div class="box ghrd" role="dialog" aria-modal="true" aria-labelledby="ghrdt"><div class="ghrdh"><h2 id="ghrdt">README</h2><span class="small mute" id="ghrds"></span><button class="btn sm" type="button" aria-label="닫기">✕</button></div><div class="ghrdb" tabindex="0" role="region" aria-label="README 내용"><p class="mute small">불러오는 중…</p></div></div>`;
  document.body.appendChild(m);const x=m.querySelector("button"),body=m.querySelector(".ghrdb"),zoom=()=>document.querySelector(".cvzoom");
  const close=()=>{document.removeEventListener("keydown",key);document.removeEventListener("focusin",keep);m.remove();mdxStop();if(back&&back.isConnected)back.focus({preventScroll:true})},
    key=e=>{if(e.key==="Escape"&&!zoom())close()},keep=e=>{if(!m.contains(e.target)&&!zoom())x.focus()};
  document.addEventListener("keydown",key);document.addEventListener("focusin",keep);m.addEventListener("mousedown",e=>{if(e.target===m)close()});x.onclick=close;body.focus();
  const say=t=>{body.innerHTML=`<p class="mute small">${esc(t)}</p>`},dark=themeDark(curTheme());
  const [d]=await Promise.all([api("GET","/api/repo/readme").catch(e=>({html:"",path:"",error:e.message||"불러오지 못했습니다."})),mdxLoad()]);
  if(!m.isConnected)return;
  if(d.path)m.querySelector("#ghrdt").textContent=d.path;
  if(!d.html)return say(d.error);if(!window.DOMPurify)return say("보기 도구를 불러오지 못했습니다. 새로고침한 뒤 다시 열어 주세요.");
  m.querySelector("#ghrds").textContent=`${fmt(d.ts)} 기준${d.error?` · ${d.error}`:""}`;
  const host=document.createElement("div"),root=host.attachShadow({mode:"open"}),css=document.createElement("link"),st=document.createElement("style"),art=ghMd(d,dark);
  css.rel="stylesheet";css.href=`static/vendor/ghmd/github-markdown-${dark?"dark":"light"}.css`;st.textContent=GHMD_CSS;const ready=new Promise(r=>{css.onload=css.onerror=r});root.append(css,st);host.style.visibility="hidden";
  body.append(host);await ready;if(!m.isConnected)return;root.append(art);body.firstChild.remove();host.style.visibility="";body.classList.toggle("dark",dark);body.scrollTop=0;
  root.addEventListener("click",e=>{const a=e.target.closest("a[href^='#']"),i=e.target.closest(".ghdia img");if(i)return mdxZoom(i);if(!a)return;e.preventDefault();
    let id=a.getAttribute("href").slice(1);try{id=decodeURIComponent(id)}catch(_){}const t=["user-content-"+id,"user-content-"+id.toLowerCase(),id].map(k=>root.getElementById(k)).find(Boolean);if(t)t.scrollIntoView({block:"start"});else if(!id)body.scrollTop=0});
  ghDraw(art)}
/* 폴더 구조: 맨 위 카드의 버튼 아래에서 접고 편다(처음에는 늘 접힘, 새로고침하면 다시 접힘). 허브에는 파일 이름과 크기만 있고,
   폴더는 펼칠 때 그리고, 파일을 누르면 GitHub 페이지가 새 탭으로 열린다 */
let GHTREE=false,GHR=null,GHROOT=null,GHBASE="";const GHOPEN=new Set(),ghFiles=()=>api("GET","/api/repo/files").catch(()=>null);
async function ghFold(b){GHTREE=!GHTREE;b.setAttribute("aria-expanded",GHTREE);const x=$("#ghfold");x.hidden=!GHTREE;
  if(GHTREE){x.innerHTML=`<p class="mute small">불러오는 중…</p>`;const fs=await ghFiles();if(GHTREE&&x.isConnected)x.innerHTML=ghTree(GHR,fs)}else x.innerHTML="";
  fitSoon()}
function ghRoot(files){const mk=()=>({d:new Map(),f:[],n:0}),root=mk();
  for(const [path,size] of files){const a=path.split("/"),name=a.pop(),keep=name===".gitkeep";let c=root;
    for(const x of a){if(!c.d.has(x))c.d.set(x,mk());c=c.d.get(x);if(!keep)c.n++}
    if(!keep)c.f.push([name,size])}
  return root}
const ghNode=path=>path.split("/").reduce((c,x)=>c&&c.d.get(x),GHROOT);
const ghUrl=(kind,path)=>`${GHBASE.replace("{}",kind)}/${path.split("/").map(encodeURIComponent).join("/")}`;
const ghSize=b=>b==null?"":b<1024?`${b}B`:b<1048576?`${Math.round(b/1024)}KB`:`${(b/1048576).toFixed(1)}MB`;
function ghRows(c,at){const by=(a,b)=>a[0].localeCompare(b[0]);
  return `<ul class="ghtree">${[...c.d].sort(by).map(([name,k])=>{const p=at+name,open=GHOPEN.has(p);
      return `<li><details data-p="${esc(p)}" ontoggle="ghToggle(this)" ${open?"open":""}><summary>${I("chevron-right","s")}${I("folder","s")}<span class="nm">${esc(name)}</span><span class="small mute">${k.n?`${k.n}개`:"비어 있음"}</span></summary>${open?ghRows(k,p+"/"):""}</details><a class="ghgo" href="${esc(ghUrl("tree",p))}" target="_blank" rel="noopener" aria-label="${esc(name)} 폴더를 GitHub에서 열기" title="GitHub에서 열기">↗</a></li>`}).join("")}${
    [...c.f].sort(by).map(([name,size])=>`<li><a class="ghf" href="${esc(ghUrl("blob",at+name))}" target="_blank" rel="noopener">${I("file-text","s")}<span class="nm">${esc(name)}</span></a><span class="small mute">${ghSize(size)}</span></li>`).join("")}</ul>`}
function ghToggle(d){const p=d.dataset.p;d.open?GHOPEN.add(p):GHOPEN.delete(p);if(d.open&&!d.querySelector("ul")){const k=ghNode(p);if(k)d.insertAdjacentHTML("beforeend",ghRows(k,p+"/"))}}
function ghTree(r,fs){if(!fs||!fs.files.length)return `<p class="mute small">${fs?"아직 읽은 파일이 없습니다. 다음 확인 때 채워집니다.":"폴더 구조를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."}</p>`;
  GHROOT=ghRoot(fs.files);GHBASE=`${r.url}/{}/${r.branch?r.branch.split("/").map(encodeURIComponent).join("/"):"HEAD"}`;
  return `${ghRows(GHROOT,"")}${fs.truncated||fs.n>fs.files.length?`<p class="small mute">파일이 많아 ${fs.truncated?"일부":`${fs.n.toLocaleString()}개 중 ${fs.files.length.toLocaleString()}개`}만 보입니다. 나머지는 ${ghA(r.url,"GitHub")}에서 확인하세요.</p>`:""}`}
function ghCommits(r,id){return `<div class="card" data-guide="repo-commits" data-nofit="wide" data-keep="ghcommits"><h2>최근 커밋</h2>${id}${r.commits.length?`<ul class="ghlist">${r.commits.map(c=>`<li><span>${esc((c.message||"").split("\n")[0])||"(글 없음)"}</span>
    <span class="small mute">${ghA(`${r.url}/commit/${encodeURIComponent(c.sha)}`,`<code>${esc(c.sha.slice(0,7))}</code>`)} · ${esc(c.member||c.author_login||c.author_name||"?")} · ${fmt(c.ts)}${c.files.length?` · 파일 ${c.files.length}개`:""}${c.files.some(f=>f.startsWith(r.contract_dir+"/"))?` · <b class="ghc">계약 폴더 변경</b>`:""}</span></li>`).join("")}</ul>`:`<p class="mute small">아직 없음</p>`}</div>`}
/* 연결 칸(관리자): 연결 전에는 화면에, 연결 뒤에는 [연결 설정] 창에 */
function ghForm(c){return `<label for="gr">저장소 주소</label><input type="text" id="gr" value="${esc(c.github_repo)}" placeholder="https://github.com/소유자/저장소" autocomplete="off">
  <p class="small mute" style="margin:4px 0 0">공개 저장소면 주소만 넣으면 됩니다. 허브는 읽기만 합니다.</p>
  <details style="margin-top:10px" ${c.github_token_set||c.github_branch?"open":""}><summary class="small" style="cursor:pointer;font-weight:600">비공개 저장소·세부 설정</summary>
    <label for="gt">읽기 전용 토큰 ${c.github_token_set?`<span class="pill ok">저장됨</span>`:""}</label><input type="text" id="gt" placeholder="${c.github_token_set?"바꿀 때만 입력 (비우고 저장하면 그대로)":"github_pat_…"}" autocomplete="off">
    <p class="small mute" style="margin:4px 0 0">GitHub 설정 → Developer settings → Fine-grained tokens에서 이 저장소만 골라 Contents·Pull requests를 <b>Read-only</b>로 만듭니다. 자동 확인은 09:00~18:00에 하고, 토큰이 없으면 GitHub가 한 시간에 60번만 받아 주므로 5분보다 자주 확인하지 않습니다.</p>
    <div class="row"><div style="flex:1;min-width:120px"><label for="gb">브랜치 (비우면 기본)</label><input type="text" id="gb" value="${esc(c.github_branch)}"></div>
    <div style="flex:1;min-width:120px"><label for="gd">계약 폴더</label><input type="text" id="gd" value="${esc(c.github_contract_dir)}"></div>
    <div style="width:110px"><label for="gp">확인 간격(초)</label><input type="text" id="gp" inputmode="numeric" value="${c.github_poll_sec}"></div></div>
    <p class="small" style="margin:12px 0 0">저장소를 새로 만든다면 <button class="btn sm" type="button" onclick="dl('/api/repo/skeleton')">골격 내려받기</button>로 README·작업 규칙·역할별 폴더를 받아 올릴 수 있습니다.</p></details>`}
async function vRepo(){
  const [r,cfg,ts,mem,fs]=await Promise.all([api("GET","/api/repo"),ME.is_admin?api("GET","/api/settings"):null,api("GET","/api/tasks"),api("GET","/api/members"),GHTREE?ghFiles():null]);GHR=r;ghWait(r);TASKS=ts;TMEM=mem;GHCFG=cfg;
  const me=mem.find(m=>m.id===ME.id)||{};
  const id=ghId(me.github_login||"");
  if(!r.configured)return `<div class="grid g2"><div class="card" data-guide="${cfg?"repo-setup":"repo-status"}"><h2>저장소 연결</h2>${cfg?`${ghForm(cfg)}<div class="row" style="margin-top:12px"><button class="btn pri" type="button" onclick="saveRepo()">저장하고 확인</button></div>`
    :`<p class="mute">아직 연결된 저장소가 없습니다. 관리자가 이 화면에서 저장소 주소를 넣으면, 작업과 코드가 맞는지와 열린 PR을 여기서 봅니다.</p>`}</div><div class="card"><h2>커밋을 내 이름으로</h2>${id}</div></div>`;
  return `${ghSum(r,fs)}<div class="ghcols" data-fill="280">${ghTasks(r.audit)}${ghPulls(r.audit)}${ghCommits(r,id)}</div>`}
let GHCFG=null;
function ghSetup(){const m=document.createElement("div");m.className="modal";const back=document.activeElement;
  m.innerHTML=`<div class="box" role="dialog" aria-modal="true" aria-label="GitHub 연결 설정" style="width:min(560px,94vw)"><div class="row" style="align-items:center"><h2 style="margin:0;flex:1">연결 설정</h2><button class="btn sm" id="ghx" type="button" aria-label="닫기">✕</button></div>
    ${ghForm(GHCFG)}<div class="row" style="margin-top:16px;gap:8px"><span style="flex:1"></span><button class="btn" id="ghn" type="button">취소</button><button class="btn pri" id="gho" type="button">저장하고 확인</button></div></div>`;
  document.body.appendChild(m);
  const close=()=>{document.removeEventListener("keydown",kd);m.remove();if(back&&back.isConnected)back.focus()};const kd=e=>{if(e.key==="Escape")close()};document.addEventListener("keydown",kd);
  m.addEventListener("mousedown",e=>{if(e.target===m)close()});m.querySelector("#ghx").onclick=close;m.querySelector("#ghn").onclick=close;
  m.querySelector("#gho").onclick=()=>saveRepo(close);m.querySelector("#gr").focus()}
async function saveRepo(done){const v=k=>$(k).value.trim(),body={github_repo:v("#gr"),github_branch:v("#gb"),github_contract_dir:v("#gd"),github_poll_sec:parseInt(v("#gp"))||120};if(v("#gt"))body.github_token=v("#gt");
  if(!body.github_repo&&GHCFG.github_repo&&!await confirmBox("저장소 연결을 끊을까요?\n허브에 모아 둔 커밋·PR 기록이 지워집니다. GitHub의 저장소는 그대로입니다.","끊기",true))return;
  await guard(async()=>{await api("PUT","/api/settings",body);if(done)done();
    if(body.github_repo){const r=await api("POST","/api/repo/poll");r.ok?toast(`연결됐습니다 · 커밋 ${r.new}건 확인`):toast(r.error||"확인 실패",true)}else toast("저장소 연결을 끊었습니다");render()})}
async function pollRepo(b){if(b)b.disabled=true;await guard(async()=>{const r=await api("POST","/api/repo/poll");r.ok?toast(`확인 완료 · 새 커밋 ${r.new}건`):toast(r.error||"확인 실패",true);render()});if(b)b.disabled=false}
