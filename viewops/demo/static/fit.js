/* 화면 맞춤 — 허브 모든 화면의 규칙: 페이지는 되도록 스크롤되지 않고, 넘치는 칸은 그 칸 안에서만 넘긴다.
   - PC(861px 이상): 페이지가 창보다 길면 긴 칸부터 높이를 줄여 창에 맞춘다. 줄인 칸은 안에서 스크롤된다.
     다 줄여도(칸마다 MIN) 안 들어가면 읽기 좋은 높이(ROOMY)까지만 줄이고 페이지가 조금 스크롤된다.
   - 휴대폰: 긴 칸은 접어 두고, 아래 흐린 부분을 누르면 펼친다(칸 안 스크롤은 손가락으로 쓰기 어려워서). 입력칸이 있는 칸은 접지 않는다.
   - 내용이 더 있으면 칸 아래를 흐리게만 한다(버튼 글자는 두지 않는다). 끝까지 보면 사라진다.
   새 화면을 만들 때 따로 할 일은 없다(.card 가 자동으로 맞춰짐). 여러 카드를 한 칸으로 묶으려면 .hcell, 빼려면 data-nofit 을 단다.
   한 칸이 너무 낮아지면 못 읽는 화면(글이 긴 개요)은 data-fitmin="높이" 로 가장 낮은 높이를 올린다(그보다 좁으면 ROOMY 로 두고 페이지가 조금 스크롤된다).
   왼쪽 목록·오른쪽 내용을 창 아래까지 같은 높이로 채우려면 그리드에 data-fill, 목록 카드에 data-nofit="wide"(자료실).
   높이를 CSS 로 이미 정해 둔 안쪽 스크롤 칸(홈의 공지·자료 목록·달력)은 data-keep="이름": 넘칠 때만 아래를 흐리게 하고, 다시 그려도 보던 자리를 지킨다. */
const FIT={MIN:140,ROOMY:240,pos:{},open:new Set(),page:"",busy:false,q:0};
const FIT_SEL=".hcell,#ctdetail,.clist,.kcol,.gscroll,.card";
function fitItems(main,pc){const out=[];
  for(const e of main.querySelectorAll(FIT_SEL)){
    const no=e.closest("[data-nofit]");if(no&&(no.dataset.nofit!=="wide"||innerWidth>1000))continue;      // data-nofit="wide": 넓은 화면에서만 뺀다
    if(e.querySelector(".chatbox")||e.classList.contains("chatbox"))continue;
    if(!pc&&e.classList.contains("hcell"))continue;                      // 휴대폰: 묶음이 아니라 카드 하나씩
    if(e.querySelector(".gscroll,.kan"))continue;                        // 일정표·작업 보드는 카드가 아니라 그 안의 칸을 줄인다
    if(out.some(o=>o.contains(e)))continue;                              // 이미 고른 칸의 안쪽
    if(e.classList.contains("card")&&!e.classList.contains("hcell")&&e.querySelector(".card"))continue;
    const d=getComputedStyle(e).display;if(d!=="block"&&d!=="flow-root")continue;
    if(!e.offsetHeight)continue;
    out.push(e)}
  return out}
/* 여러 줄을 차지하는 칸(--fitrows: WBS 일정표)은 옆에 쌓인 칸들만큼 높게: 높이 L 짜리 rows 개에서 자기 카드의 제목·안내 몫을 뺀다 */
function fitSpan(e){const c=e.closest(".wgantt"),rows=c?+getComputedStyle(c).getPropertyValue("--fitrows")||1:1;if(rows<2)return null;
  const rest=[...c.children].filter(x=>!x.contains(e)).reduce((n,x)=>{const m=getComputedStyle(x);return n+x.offsetHeight+(parseFloat(m.marginTop)||0)+(parseFloat(m.marginBottom)||0)},34);
  return L=>Math.max(L,Math.round(rows*L+(rows-1)*14-rest))}
function fitKey(e,i){const h=e.querySelector("h1,h2,h3,summary,.k");return i+"|"+(h?h.textContent.trim().slice(0,60):"")}
function fitClear(main){main.querySelectorAll(".fitfade").forEach(x=>x.remove());
  main.querySelectorAll(".fit").forEach(e=>{e.classList.remove("fit","fitclip","fitend");e.style.maxHeight="";e.onscroll=null;if(e.dataset.fitTab){e.removeAttribute("tabindex");delete e.dataset.fitTab}})}
function fitEnd(e){e.classList.toggle("fitend",e.scrollTop+e.clientHeight>=e.scrollHeight-6)}
/* 흐림의 색은 그 칸의 바탕색에서 읽는다. 밝기를 바꾸면 남아 있던 흐림도 새 바탕색으로(안 바꾸면 어두운 화면에 밝은 띠가 남는다) */
function fitTint(e,f){const bg=getComputedStyle(e).backgroundColor;f.style.setProperty("--fb",/^rgba\(.*, 0\)$|^transparent$/.test(bg)?"var(--bg)":bg)}
function fitTheme(){document.querySelectorAll(".fitfade").forEach(f=>fitTint(f.parentElement,f))}
function fitFade(e,key,clip){const f=document.createElement("div"),cs=getComputedStyle(e);f.className="fitfade";
  f.style.setProperty("--pb",cs.paddingBottom);f.style.setProperty("--px",cs.paddingLeft);
  fitTint(e,f);
  if(e.classList.contains("gscroll"))f.style.width=e.clientWidth+"px";
  if(clip){f.innerHTML=`<button type="button" class="fitopen" aria-label="이 칸 펼치기"></button>`;   // 휴대폰: 흐린 부분 전체가 누르는 자리(글자 없음)
    f.firstChild.onclick=ev=>{ev.stopPropagation();FIT.open.add(key);fitPage()}}
  e.appendChild(f)}
/* data-fill: 두 칸을 창 아래까지 같은 높이로(자료실). 멘토의 피드백 막대가 떠 있으면 그만큼 비워 둔다 */
function fitFill(main){const g=main.querySelector("[data-fill]");if(!g)return;const bar=document.getElementById("fbbar"),b=bar&&bar.offsetHeight?bar.offsetHeight+10:0;
  g.style.setProperty("--fillh",Math.max(+g.dataset.fill||420,Math.floor(innerHeight-(g.getBoundingClientRect().top+scrollY)-Math.max(parseFloat(getComputedStyle(main.closest(".main")||main).paddingBottom)||0,b&&b+18)))+"px")}
function fitPage(){const main=document.getElementById("main");if(!main||FIT.busy||!main.offsetHeight||!main.firstElementChild)return;
  FIT.busy=true;fitObs.disconnect();
  try{const page=tab+"|"+(tab==="today"?todayView:"")+"|"+(typeof teamSub==="string"?teamSub:"");
    if(page!==FIT.page){FIT.page=page;FIT.pos={};FIT.open.clear()}
    const y=scrollY,foc=document.activeElement;fitClear(main);fitFill(main);
    const pc=innerWidth>860,items=fitItems(main,pc),H=items.map(e=>e.offsetHeight),keys=items.map(fitKey),root=document.documentElement;
    const cut=[];
    if(pc){const span=items.map(fitSpan),cap=(i,L)=>span[i]?span[i](L):L,over=()=>root.scrollHeight>innerHeight+1;
      if(items.length&&over()){
        const set=L=>items.forEach((e,i)=>{const M=cap(i,L),c=H[i]>M+24;e.style.maxHeight=c?M+"px":"";e.classList.toggle("fit",c)});
        let lo=+(main.querySelector("[data-fitmin]")||{dataset:{}}).dataset.fitmin||FIT.MIN,hi=Math.max(...H);set(lo);
        if(over())lo=FIT.ROOMY;
        else while(hi-lo>6){const m=(lo+hi)>>1;set(m);if(over())hi=m;else lo=m}
        set(lo);items.forEach((e,i)=>{if(H[i]>cap(i,lo)+24)cut.push([e,keys[i],false])})}}
    else items.forEach((e,i)=>{const cap=Math.round(innerHeight*.6);if(H[i]<=cap*1.35||FIT.open.has(keys[i]))return;
      const inner=e.classList.contains("gscroll");
      if(!inner&&(e.querySelector("textarea,input:not([type=checkbox]):not([type=radio]):not([type=hidden])")||e.contains(foc)))return;
      e.style.maxHeight=cap+"px";cut.push([e,keys[i],!inner])});
    if(pc)main.querySelectorAll("[data-keep]").forEach(e=>{if(/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+6)cut.push([e,"keep|"+e.dataset.keep,false])});
    for(const [e,k,clip] of cut){e.classList.add("fit");if(clip)e.classList.add("fitclip");fitFade(e,k,clip)}
    for(const [e,k,clip] of cut)if(!clip){
      if(!e.hasAttribute("tabindex")){e.tabIndex=0;e.dataset.fitTab="1"}
      const on=e.dataset.keep&&!(k in FIT.pos)&&e.querySelector('[aria-selected="true"]');if(on)e.scrollTop=on.offsetTop+on.offsetHeight-e.clientHeight+8;   // 달력: 처음에는 고른 날이 보이게
      if(FIT.pos[k])e.scrollTop=FIT.pos[k];fitEnd(e);e.onscroll=()=>{FIT.pos[k]=e.scrollTop;fitEnd(e)}}
    if(scrollY!==y)scrollTo(0,y);
  }finally{FIT.busy=false;fitObs.observe(main,{childList:true,subtree:true})}}
/* 새로 그린 화면은 눈에 보이기 전에(같은 틱에) 맞추고, 안쪽의 작은 변화는 한 번에 모아서 */
const fitSoon=()=>{cancelAnimationFrame(FIT.q);FIT.q=requestAnimationFrame(fitPage)};
const fitObs=new MutationObserver(ms=>{if(ms.some(m=>m.target.id==="main"))fitPage();else fitSoon()});
addEventListener("resize",fitSoon);
document.addEventListener("toggle",e=>{if(!FIT.busy&&e.target.closest&&e.target.closest("#main"))fitSoon()},true);
document.addEventListener("load",e=>{if(e.target.tagName==="IMG"&&e.target.closest("#main"))fitSoon()},true);
document.addEventListener("DOMContentLoaded",()=>{const m=document.getElementById("main");if(m)fitObs.observe(m,{childList:true,subtree:true})});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitSoon);
