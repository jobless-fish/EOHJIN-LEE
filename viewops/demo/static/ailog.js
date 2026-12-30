/* [AI 대화 기록] 탭 — 팀원 각자의 AI 대화를 팀원·게스트 모두가 날짜별로 보고, 리더·관리자가 프롬프트에 피드백을 남긴다.
   서버: hub/ailog.py. 수집은 본인이 [내 수집 설정]에서 동의한 뒤 hubctl ailog push(또는 Claude Code 훅)나 내보내기 파일로.
   팀원을 누르면 팝업으로 그 팀원의 대화 기록이 열린다: 왼쪽 날짜별 대화 목록, 오른쪽 대화(질문은 오른쪽, AI 답은 왼쪽).
   index.html 보다 먼저 읽힌다(함수 선언만). 대화 글은 static/chatmd.js 의 mdxHtml()(거른 마크다운) 또는 esc() 로만 그린다. */
const AL={sub:"day",day:"",onlyQ:false};
const AL_SRC={"claude-code":"Claude Code","claude-ai":"claude.ai","chatgpt":"ChatGPT","other":"기타 AI"};
function alDayKo(d){if(!d)return"";const [y,m,dd]=d.split("-").map(Number);const w="일월화수목금토"[new Date(y,m-1,dd).getDay()];return `${m}월 ${dd}일 (${w})`}
function alShift(d,n){const [y,m,dd]=d.split("-").map(Number);const x=new Date(y,m-1,dd+n);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`}
function alClock(t){if(!t)return"";const d=new Date(t*1000);return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`}

async function vAilog(){
  if(ME.is_guest&&AL.sub==="setup")AL.sub="day";   // 게스트는 읽기만: 수집 설정 없음
  const seg=`<div class="segwrap"><div class="seg" data-guide="ailog-tabs">${[["day","날짜별 대화"],["models","모범 프롬프트"],["setup","내 수집 설정"]].filter(x=>!ME.is_guest||x[0]!=="setup").map(([v,n])=>`<button class="${AL.sub===v?"on":""}" onclick="AL.sub='${v}';render()">${n}</button>`).join("")}</div></div>`;
  if(AL.sub==="models")return seg+await alModels();
  if(AL.sub==="setup")return seg+await alSetup();
  return seg+await alDay()}

/* ---------- 날짜별 대화 ---------- */
async function alDay(){
  const ov=await api("GET","/api/ailog/overview?day="+(AL.day||""));
  AL.day=ov.day;
  const isToday=ov.day===ov.today;
  const nav=`<div class="row alnav" style="gap:10px;align-items:center;margin-bottom:12px">
    <div class="seg" role="group" aria-label="날짜 바꾸기"><button type="button" onclick="AL.day=alShift(AL.day,-1);render()">${I("chevron-left","s")}전날</button>
      <button type="button" class="on" onclick="const p=$('#al_day');p.showPicker?p.showPicker():p.click()">${alDayKo(ov.day)}${isToday?" · 오늘":""}</button>
      <button type="button" onclick="AL.day=alShift(AL.day,1);render()" ${isToday?"disabled":""}>다음날${I("chevron-right","s")}</button></div>
    <label class="sr" for="al_day">날짜 고르기</label><input id="al_day" type="date" class="alpick" value="${ov.day}" max="${ov.today}" onchange="AL.day=this.value;render()">
    ${isToday?"":`<button class="btn sm" type="button" onclick="AL.day='';render()">오늘로</button>`}</div>`;
  const maxD=Math.max(1,...ov.members.flatMap(m=>m.days));
  const spark=m=>`<span class="alspark" aria-label="최근 ${ov.span.length}일 질문 수: ${ov.span.map((d,i)=>`${alDayKo(d)} ${m.days[i]}개`).join(", ")}">${m.days.map((n,i)=>`<i class="${ov.span[i]===ov.day?"cur":""}" style="height:${n?Math.max(3,Math.round(n/maxD*22)):1}px" title="${alDayKo(ov.span[i])} 질문 ${n}개"></i>`).join("")}</span>`;
  const rows=ov.members.map(m=>`<tr data-mid="${m.id}" onclick="alOpen(${m.id})" aria-label="${esc(m.name)}님의 대화 기록 열기">
    <td><b>${esc(m.name)}</b>${m.consent?"":` <span class="pill">미동의</span>`}</td><td class="num">${m.sessions||"·"}</td><td class="num">${m.prompts||"·"}</td><td class="num">${m.choices||"·"}</td>
    <td class="num">${m.avg_len?m.avg_len+"자":"·"}</td><td class="num">${m.tools||"·"}</td><td class="num">${m.feedback||"·"}</td>
    <td class="small">${m.first?`${alClock(m.first)}–${alClock(m.last)}`:'<span class="mute">없음</span>'}</td><td class="small">${!m.consent?'<span class="mute">·</span>':m.auto?(m.auto_last?fmt(m.auto_last):"수집 대기"):'<span class="mute">미연결</span>'}</td><td>${spark(m)}</td></tr>`).join("");
  const table=`<div class="card" data-guide="ailog-overview" style="overflow-x:auto"><h2>팀원별 하루 <span class="small mute">${alDayKo(ov.day)}</span></h2>
    <table class="altable"><tr><th>팀원</th><th>대화</th><th>질문</th><th>다지선다</th><th>평균 질문 길이</th><th>도구</th><th>피드백</th><th>시간</th><th>자동 수집</th><th>최근 ${ov.span.length}일 질문</th></tr>${rows}</table>
    <p class="small mute" style="margin:8px 0 0">팀원을 누르면 대화 기록이 팝업으로 열립니다. ${ov.lead?"질문마다 피드백을 남기고 모범 프롬프트로 고를 수 있습니다. ":""}대화와 피드백은 팀원과 게스트 모두가 봅니다. 하루는 한국 시간 기준입니다.</p></div>`;
  return `${nav}<div class="grid">${table}</div>`}

/* 차례 아래 줄: 시각·복사·피드백 버튼과 남긴 피드백. 피드백을 남기거나 지우면 이 줄만 다시 그린다(alNotesFresh) */
function alNotes(t,canNote){
  const ns=(t.notes||[]).filter(n=>n.kind==="feedback");
  const model=(t.notes||[]).find(n=>n.kind==="model");
  const out=ns.map(n=>`<div class="alnote"><b>${esc(n.author)}</b> <span class="small mute">${fmt(n.ts)}</span>${(n.member_id===ME.id||ME.is_admin)?` <button class="btn sm quiet" type="button" onclick="alNoteDel(${n.id},${t.id})">지우기</button>`:""}<div>${esc(n.note)}</div></div>`).join("");
  const badge=model?`<div class="almodel">${I("thumbs-up","s")} 모범 프롬프트 · ${esc(model.author)}${model.note?` — ${esc(model.note)}`:""}${canNote?` <button class="btn sm quiet" type="button" onclick="alNoteDel(${model.id},${t.id})">표시 빼기</button>`:""}</div>`:"";
  const can=canNote&&t.role!=="assistant",what=t.role==="choice"?"선택":"질문";
  const act=`<div class="alact"><span class="small mute">${alClock(t.ts)}</span>${t.role==="choice"?"":`<button class="btn sm quiet" type="button" onclick="copy(CV.text[${t.id}])">복사</button>`}${can?`<button class="btn sm quiet" type="button" data-fb="${t.id}" onclick="alNoteOpen(${t.id})">피드백</button>${t.role==="user"&&!model?`<button class="btn sm quiet" type="button" onclick="alModel(${t.id})">모범 프롬프트로</button>`:""}`:""}</div>`;
  const form=can?`<div class="alnoteform hide" id="alnf${t.id}"><label class="sr" for="aln${t.id}">이 ${what}에 대한 피드백</label><textarea id="aln${t.id}" rows="2" maxlength="2000" placeholder="예: 목표·범위·완료 기준을 먼저 적으면 답이 짧아집니다"></textarea>
    <div class="row"><button class="btn sm pri" type="button" onclick="alNoteSave(${t.id})">남기기</button><button class="btn sm quiet" type="button" onclick="alNoteOpen(${t.id},false)">취소</button><span class="small mute">팀원과 게스트 모두에게 보입니다</span></div></div>`:"";
  return act+form+badge+out}

function alChoice(t,canNote){
  const qs=(t.meta&&t.meta.questions)||[];
  const body=qs.map(q=>{
    const opts=q.options.map(o=>{const on=q.chosen.includes(o.label);
      return `<li class="${on?"on":""}"><span class="mk" aria-hidden="true">${on?"✓":""}</span><span class="ol"><b>${esc(o.label)}</b>${o.description?`<span class="small">${esc(o.description)}</span>`:""}</span><span class="st small">${on?"고름":"고르지 않음"}</span></li>`}).join("");
    const other=q.other?`<li class="on other"><span class="mk" aria-hidden="true">✓</span><span class="ol"><b>기타 (직접 입력)</b><span class="small">${esc(q.other)}</span></span><span class="st small">고름</span></li>`:"";
    return `<div class="alq">${q.header?`<span class="pill">${esc(q.header)}</span>`:""}${q.multi?`<span class="pill">여러 개 선택</span>`:""}${q.answered?"":`<span class="pill wn">답하지 않음</span>`}
      <p class="alqt">${esc(q.question)}</p><ul class="alopts">${opts}${other}</ul></div>`}).join("");
  return `<div class="alturn choice"><div class="alcard"><div class="alwho">${I("clipboard-list","s")} 다지선다 <span class="small mute">보기 ${qs.reduce((a,q)=>a+q.options.length,0)}개 중 고른 것 표시</span></div>${body}</div><div class="alfoot" id="alnt${t.id}">${alNotes(t,canNote)}</div></div>`}

/* ---------- 대화 기록 팝업 ---------- */
const CV={el:null,req:0,text:{},sess:[]};
async function alOpen(mid){
  if(CV.el)cvClose();
  const m=document.createElement("div");m.className="modal cvm";
  m.innerHTML=`<div class="cvbox" role="dialog" aria-modal="true" aria-labelledby="cv_t"><div class="cvh"><button class="btn sm cvtog" type="button" aria-expanded="false">${I("menu","s")}대화 목록</button><h2 id="cv_t">대화 기록</h2>
      <label class="alq-only"><input type="checkbox" id="cv_q" ${AL.onlyQ?"checked":""}> 질문·선택만</label><button class="btn sm pri" type="button" id="cv_x">닫기</button></div>
    <div class="cvbody"><nav class="cvlist" aria-label="대화 목록" data-guide="ailog-sessions"><p class="mute">불러오는 중…</p></nav>
      <section class="cvmain${AL.onlyQ?" onlyq":""}" id="alconv" data-guide="ailog-conv" aria-label="대화 내용"><div class="cvmsg mute" role="status">불러오는 중…</div></section></div></div>`;
  Object.assign(CV,{el:m,mid,sid:0,day:"",sess:[],more:false,dirty:false,text:{},conv:null});
  CV.key=e=>{if(document.querySelector(".cvzoom"))return;
    if(e.key==="Escape")return cvClose();
    if(e.key!=="Tab")return;const f=[...m.querySelectorAll("a[href],button,input,textarea,summary,[tabindex='0']")].filter(x=>!x.disabled&&x.offsetParent);if(!f.length)return;
    const a=f[0],z=f[f.length-1],now=document.activeElement;if(!m.contains(now)||(e.shiftKey?now===a:now===z)){e.preventDefault();(e.shiftKey?z:a).focus()}};
  document.addEventListener("keydown",CV.key);document.body.appendChild(m);
  m.addEventListener("click",e=>{if(e.target===m)return cvClose();if(mdxClick(e))return;const l=e.target.closest(".cvlong");if(l){l.previousElementSibling.classList.remove("long");l.remove()}});
  m.querySelector("#cv_x").onclick=cvClose;m.querySelector(".cvtog").onclick=()=>cvPane();
  m.querySelector("#cv_q").onchange=e=>{AL.onlyQ=e.target.checked;m.querySelector(".cvmain").classList.toggle("onlyq",AL.onlyQ)};
  m.querySelector("#cv_x").focus();
  try{const [d]=await Promise.all([api("GET",`/api/ailog/sessions?member_id=${mid}&span=14&since=${AL.day}`),mdxLoad()]);if(CV.el!==m)return;
    CV.name=d.name;CV.sess=d.sessions;CV.more=d.more;CV.today=d.today;m.querySelector("#cv_t").innerHTML=`${esc(d.name)}님<span>의 대화 기록</span>`;
    if(!d.sessions.length){cvList();return cvSay("수집된 대화가 없습니다."+(d.consent?"":" 수집 미동의 팀원입니다."))}
    const s=d.sessions.find(x=>x.day===AL.day)||d.sessions[0];await cvShow(s.id,s.day)}
  catch(e){if(CV.el===m)cvSay(e.message)}}
async function cvClose(){const m=CV.el;if(!m)return;const mid=CV.mid,dirty=CV.dirty;document.removeEventListener("keydown",CV.key);CV.el=null;CV.req++;CV.text={};CV.conv=null;m.remove();mdxStop();
  if(dirty)await render(true);const r=document.querySelector(`.altable tr[data-mid="${mid}"]`);if(r){a11yFix(r.parentElement);r.focus({preventScroll:true})}}   // 새로 그린 줄은 아직 키보드 자리가 아니라서 먼저 달아 준다
function cvSay(t){const b=CV.el.querySelector(".cvmain");b.innerHTML=`<div class="cvmsg mute" role="status">${esc(t)}</div>`}
/* 휴대폰: 대화 목록과 대화를 번갈아 본다 */
function cvPane(on){const b=CV.el.querySelector(".cvbox"),v=b.classList.toggle("showlist",on);b.querySelector(".cvtog").setAttribute("aria-expanded",v);if(v){const c=b.querySelector(".alsess.on");if(c)c.scrollIntoView({block:"nearest"})}}
function cvDay(d){return d===CV.today?"오늘":d===alShift(CV.today,-1)?"어제":alDayKo(d)}
function cvList(){const n=CV.el.querySelector(".cvlist"),top=n.scrollTop;let day="",h="";
  for(const s of CV.sess){if(s.day!==day){h+=`${day?"</ul>":""}<h3>${cvDay(s.day)}</h3><ul class="alsesslist">`;day=s.day}
    const on=s.id===CV.sid&&s.day===CV.day;
    h+=`<li><button type="button" class="alsess${on?" on":""}"${on?' aria-current="true"':""} onclick="cvShow(${s.id},'${s.day}')"><span class="t">${esc(s.title||"(제목 없음)")}</span>
      <span class="small mute">${s.last?alClock(s.last)+" · ":""}${esc(s.source_ko)} · 질문 ${s.prompts_day}${s.choices_day?` · 다지선다 ${s.choices_day}`:""}${s.feedback?` · 피드백 ${s.feedback}`:""}</span></button></li>`}
  n.innerHTML=h?h+"</ul>"+(CV.more?`<button class="btn sm cvmore" type="button" onclick="cvOlder(this)">이전 대화 더 보기</button>`:""):`<p class="mute">대화가 없습니다.</p>`;n.scrollTop=top}
async function cvOlder(b){b.disabled=true;await guard(async()=>{const m=CV.el,d=await api("GET",`/api/ailog/sessions?member_id=${CV.mid}&span=14&before=${CV.sess[CV.sess.length-1].day}`);if(CV.el!==m)return;CV.sess.push(...d.sessions);CV.more=d.more;cvList()});b.disabled=false}

/* 대화 하나: 고른 날부터 보이고, 여러 날에 걸친 대화는 앞뒤 날을 이어서 부른다 */
async function cvShow(sid,day){
  const m=CV.el,req=++CV.req;CV.sid=sid;CV.day=day;cvPane(false);cvList();
  await guard(async()=>{let d;try{d=await api("GET",`/api/ailog/sessions/${sid}?day=${day}`)}catch(e){if(CV.req===req)cvSay("대화를 불러오지 못했습니다. 다시 눌러 주세요.");throw e}if(CV.req!==req)return;const s=d.session;
    CV.text={};CV.conv={s,lo:day,hi:day,can:d.can_note};
    const main=m.querySelector(".cvmain");
    main.innerHTML=`<div class="cvtop"><div style="min-width:0"><h3>${esc(s.title||"(제목 없음)")}</h3><div class="small mute">${esc(s.source_ko)}${s.model?" · "+esc(s.model):""}${s.cwd?" · 폴더 "+esc(s.cwd):""} · 질문 ${s.prompts}개${s.hidden?` · 비밀처럼 보여 가린 곳 ${s.hidden}곳`:""}</div></div>
        ${d.can_delete?`<button class="btn sm quiet" type="button" onclick="alDelSession(${s.id})">이 대화 지우기</button>`:""}</div>
      <div class="cvscroll" tabindex="0" role="region" aria-label="대화"><div class="cvcol"><div class="cvprev"></div><div class="alturns"></div><div class="cvnext"></div></div></div>`;
    const box=main.querySelector(".alturns"),sec=cvSec(day);box.appendChild(sec);cvEdge();
    await cvFill(sec,d.turns,req);if(CV.req===req)await mdxPaint(box)})}
function cvSec(day){const x=document.createElement("div");x.className="cvday";x.dataset.day=day;x.innerHTML=`<div class="cvsep"><span>${cvDay(day)}</span></div>`;return x}
function cvEdge(){const c=CV.conv,ds=c.s.days,a=ds[ds.indexOf(c.lo)-1],z=ds[ds.indexOf(c.hi)+1],b=(d,w,t)=>d?`<button class="btn sm" type="button" onclick="cvMore('${d}',${w},this)">${t}</button>`:"";
  CV.el.querySelector(".cvprev").innerHTML=b(a,-1,`${a?cvDay(a):""} 대화 이어 보기 ↑`);CV.el.querySelector(".cvnext").innerHTML=b(z,1,`${z?cvDay(z):""} 대화 이어 보기 ↓`)}
async function cvMore(day,way,b){const req=CV.req,sc=CV.el.querySelector(".cvscroll"),box=sc.querySelector(".alturns");b.disabled=true;
  await guard(async()=>{const d=await api("GET",`/api/ailog/sessions/${CV.sid}?day=${day}`);if(CV.req!==req)return;const sec=cvSec(day),h=sc.scrollHeight;
    if(way<0){await cvFill(sec,d.turns,req);if(CV.req!==req)return;box.prepend(sec);CV.conv.lo=day;cvEdge();sc.scrollTop+=sc.scrollHeight-h}
    else{box.appendChild(sec);CV.conv.hi=day;cvEdge();await cvFill(sec,d.turns,req)}
    if(CV.req===req)await mdxPaint(sec)});b.disabled=false}
/* 긴 날은 40차례씩 나눠 그려 화면이 멈추지 않게 한다 */
async function cvFill(sec,turns,req){const s=CV.conv.s,can=CV.conv.can;let who="";
  for(let i=0;i<turns.length;i+=40){if(CV.req!==req)return;
    sec.insertAdjacentHTML("beforeend",turns.slice(i,i+40).map(t=>{const h=cvTurn(t,s,can,who);who=t.role==="user"?"user":"ai";return h}).join(""));
    if(i+40<turns.length)await new Promise(r=>setTimeout(r))}
  if(!turns.length)sec.insertAdjacentHTML("beforeend",'<p class="mute">보여 줄 차례가 없습니다.</p>')}
function cvTurn(t,s,can,prev){
  const ai=s.source==="chatgpt"?"ChatGPT":s.source==="other"?"AI":"Claude",head=prev==="ai"?"":`<div class="alwho cvai">${I("sparkles","s")} ${ai}</div>`;
  if(t.role==="tool"){const n=((t.meta||{}).tools||[]).join(", "),s=t.text||(n&&"도구: "+n);return s?`<div class="alturn tool">${head}<span class="small mute">${I("wrench","s")} ${esc(s)}</span></div>`:head}
  if(t.role==="choice")return head.replace("alwho","alwho cvalone")+alChoice(t,can);
  CV.text[t.id]=t.text;const foot=`<div class="alfoot" id="alnt${t.id}">${alNotes(t,can)}</div>`;
  if(t.role==="user"){const long=t.text.length>1500||t.text.split("\n").length>24;
    return `<div class="alturn user"><span class="sr">${esc(s.name)}님의 질문</span><div class="cvb cvmd${long?" long":""}">${mdxHtml(t.text)}</div>${long?`<button class="btn sm quiet cvlong" type="button">모두 보기 (${t.text.length.toLocaleString()}자)</button>`:""}${foot}</div>`}
  return `<div class="alturn ai">${head}<div class="cvmd">${mdxHtml(t.text)}</div>${foot}</div>`}

function alNoteOpen(id,on=true){const f=$("#alnf"+id);if(!f)return;f.classList.toggle("hide",!on);if(on)$("#aln"+id).focus();else{const b=document.querySelector(`[data-fb="${id}"]`);if(b)b.focus()}}
/* 피드백이 바뀐 차례의 아래 줄만 다시 그린다. 뒤의 표(피드백 수)는 팝업을 닫을 때 새로 그린다 */
async function alNotesFresh(tid){const box=$("#alnt"+tid);if(!CV.el||!box)return render(true);CV.dirty=true;const sid=CV.sid,day=box.closest(".cvday").dataset.day;
  const turns=(await api("GET",`/api/ailog/sessions/${sid}?day=${day}`)).turns,t=turns.find(x=>x.id===tid);if(!t||!box.isConnected)return;
  box.innerHTML=alNotes(t,CV.conv.can);const b=box.querySelector("[data-fb]");if(b)b.focus({preventScroll:true});
  const s=CV.sess.find(x=>x.id===sid&&x.day===day);if(s){s.feedback=turns.reduce((a,x)=>a+x.notes.filter(n=>n.kind==="feedback").length,0);cvList()}}
async function alNoteSave(id){const v=$("#aln"+id).value.trim();if(!v)return toast("피드백 내용을 적어 주세요",true);
  await guard(async()=>{await api("POST",`/api/ailog/turns/${id}/notes`,{note:v,kind:"feedback"});toast("피드백을 남겼습니다. 본인에게 알림이 갑니다");await alNotesFresh(id)})}
async function alModel(id){const why=prompt("모범 프롬프트로 고른 까닭(선택, 팀원과 게스트 모두가 봅니다)","");if(why===null)return;
  await guard(async()=>{await api("POST",`/api/ailog/turns/${id}/notes`,{note:why,kind:"model"});toast("모범 프롬프트로 표시했습니다");await alNotesFresh(id)})}
async function alNoteDel(id,tid){if(!confirm("지울까요?"))return;await guard(async()=>{await api("DELETE",`/api/ailog/notes/${id}`);await alNotesFresh(tid)})}
async function alDelSession(id){if(!confirm("이 대화를 허브에서 지울까요? 남긴 피드백도 함께 지워집니다. (PC 의 원본은 그대로)"))return;
  await guard(async()=>{await api("DELETE",`/api/ailog/sessions/${id}`);toast("지웠습니다");CV.dirty=true;const i=CV.sess.findIndex(s=>s.id===CV.sid&&s.day===CV.day);CV.sess=CV.sess.filter(s=>s.id!==id);
    const n=CV.sess[Math.min(Math.max(i,0),CV.sess.length-1)];if(n)await cvShow(n.id,n.day);else{CV.req++;cvList();cvSay("수집된 대화가 없습니다.")}})}

/* ---------- 모범 프롬프트 ---------- */
const AL_ASK=`뷰옵스의 hub_ailog 로 최근 7일 팀 AI 대화 기록을 읽어 줘.
1. 다른 팀원이 따라 할 만한 질문을 5개 안에서 골라 고른 까닭과 함께 표로 보여 줘.
2. 고치면 좋아질 질문을 골라, 무엇을 어떻게 바꾸면 되는지 피드백 초안을 적어 줘.
내가 확인하고 고른 것만 hub_ailog_suggest 로 올려 줘. 승인은 내가 허브 화면에서 할게.`;
async function alModels(){
  const d=await api("GET","/api/ailog/models"),wait=d.lead?(await api("GET","/api/ai/proposals").catch(()=>[])).filter(p=>p.kind==="ailog"&&p.member_id===ME.id).length:0;
  const it=d.items.map(x=>`<article class="card almodelcard"><div class="row" style="gap:8px;justify-content:space-between;align-items:flex-start">
      <div class="small mute">${esc(x.owner)} · ${alDayKo(x.day)} · ${esc(x.source_ko)}${x.title?" · "+esc(x.title):""}</div>
      <div class="row" style="gap:6px"><button class="btn sm" type="button" onclick="copy(AL_MODELS[${x.id}])">복사</button>${d.lead?`<button class="btn sm quiet" type="button" onclick="alNoteDel(${x.id})">목록에서 빼기</button>`:""}</div></div>
    <div class="altext">${esc(x.text)}</div>${x.why?`<p class="small" style="margin:8px 0 0"><b>${esc(x.by)}</b>: ${esc(x.why)}</p>`:`<p class="small mute" style="margin:8px 0 0">고른 사람 ${esc(x.by)}</p>`}</article>`).join("");
  window.AL_MODELS={};d.items.forEach(x=>AL_MODELS[x.id]=x.text);
  const ask=d.lead?`<div class="card" data-guide="ailog-ask"><h2>Claude 선정 요청</h2>
      ${alSpec([["열람 동의",`${d.shared.length}/${d.shared.length+d.not_shared.length}명${d.not_shared.length?` <span class="small mute">미동의 ${d.not_shared.map(esc).join(", ")}</span>`:""}`],["절차",["요청문 복사","내 Claude 에 입력","AI 제안함에서 승인"]]])}
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn pri" type="button" onclick="copy(AL_ASK)">요청문 복사</button>${wait?`<button class="btn" type="button" onclick="aiBandOpen=true;go('ai')">승인 대기 ${wait}건</button>`:""}</div></div>`:"";
  return `${ask?`<div style="margin-bottom:14px">${ask}</div>`:""}<div class="hint-box">리더·관리자가 팀원 대화에서 고른 좋은 질문입니다. 목표·범위·완료 기준을 어떻게 적는지 참고해 팀의 질문 방식을 맞춥니다.</div>
    <div class="grid" data-guide="ailog-models">${it||`<div class="card"><p class="mute" style="margin:0">아직 고른 모범 프롬프트가 없습니다.${d.lead?" [날짜별 대화]에서 팀원을 누르고, 질문 아래 [모범 프롬프트로]를 누르면 여기에 모입니다.":""}</p></div>`}</div>`}

/* ---------- 내 수집 설정: PC 는 왼쪽 동의·오른쪽 자동 수집을 나란히(.alset), 휴대폰은 위아래 ----------
   항목은 '구분 [값], [값]' 으로만 짧게 적는다(풀어 쓴 문장을 두지 않는다). */
const alItems=a=>a.map(x=>`<span>[${esc(x)}]</span>`).join(", ");
const alSpec=rows=>`<dl class="alspec">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${Array.isArray(v)?alItems(v):v}</dd></div>`).join("")}</dl>`;
async function alSetup(){
  const m=await api("GET","/api/ailog/me"),n=v=>(v||0).toLocaleString("ko-KR");
  const consent=`<div class="card" data-guide="ailog-consent"><h2>수집 동의</h2>
    ${alSpec([["상태",m.consent?`<span class="pill ok">동의</span>${m.consent_at?` <span class="small mute">${fmt(m.consent_at)}</span>`:""}`:`<span class="pill wn">미동의</span>`],
      ["수집",["질문","AI 답변","사용 도구명","다지선다 보기·선택"]],
      ["비수집",["AI 추론 과정","도구 실행 결과","명령어 원문","하위 에이전트 대화"]],
      ["가림 처리",["토큰","API 키","비밀번호"]],
      ["열람 권한",["팀원 전원","게스트·멘토",...(m.consent&&!m.ai?[]:["리더의 Claude"])]],
      ["활용 목적",["프롬프트 피드백","모범 프롬프트 선정"]],
      ["누적",`대화 ${n(m.sessions)}건 · 질문 ${n(m.prompts)}건${m.last_upload?` · 최근 ${fmt(m.last_upload)}`:""}`]])}
    <div class="row" style="gap:8px;margin-top:12px">${m.consent?`<button class="btn" type="button" onclick="alConsent(false)">동의 철회</button>`:`<button class="btn pri" type="button" onclick="alConsent(true)">동의</button>`}
      ${!m.consent?"":m.ai?`<button class="btn quiet" type="button" onclick="alAiOff()">리더의 Claude 열람 해제</button>`:`<button class="btn pri" type="button" onclick="alConsent(true)">리더의 Claude 열람 동의</button>`}
      ${m.sessions?`<button class="btn quiet" type="button" onclick="alWipe()">수집 기록 삭제</button>`:""}</div></div>`;
  const pcs=m.pcs.map(p=>`<li><div><b>${esc(p.name)}</b>${p.old?` <span class="pill wn">재연결 필요</span>`:""}<span class="small mute">${[p.os==="Darwin"?"Mac":p.os,p.last_at?`최근 수집 ${fmt(p.last_at)}`:"수집 대기"].filter(Boolean).map(esc).join(" · ")}</span></div>
      <button class="btn sm quiet" type="button" aria-label="${esc(p.name)} 연결 해제" onclick="alPcOff(${p.id})">연결 해제</button></li>`).join("");
  const auto=`<div class="card${alCmdOn()?" oncmd":""}" data-guide="ailog-connect"><h2>자동 수집 <span class="small mute">Claude Code</span></h2>
    ${alSpec([["상태",m.consent&&m.pcs.length?`<span class="pill ok">연결</span> <span class="small mute">PC ${m.pcs.length}대</span>`:`<span class="pill wn">미연결</span>`],
      ["수집 대상",[...m.repos,"연결 시 지정한 폴더"]],
      ["제외 대상",["그 외 폴더","동의 이전 대화"]],
      ["수집 시점",["답변 완료","대화 종료"]],
      ["미지원",["Claude Code 웹","claude.ai","ChatGPT"]]])}
    ${pcs?`<ul class="alpcs">${pcs}</ul>`:""}
    <div id="alcmd">${alCmdOn()?alCmd():`<div class="row" style="margin-top:12px"><button class="btn ${m.pcs.length?"":"pri"}" type="button" onclick="alPc()" ${m.consent?"":"disabled"}>PC 연결</button>${m.consent?"":`<span class="small mute">동의 후 연결</span>`}</div>`}</div>
    <details class="almore" ${AL.up?"open":""} ontoggle="AL.up=this.open"><summary>수동 업로드 <span class="small mute">claude.ai · ChatGPT</span></summary>
      <div class="alup"><div><label for="al_file">내보내기 파일(conversations.json)</label><input id="al_file" type="file" accept=".json,application/json" ${m.consent?"":"disabled"}></div>
        <div><label for="al_since">시작일(선택)</label><input id="al_since" type="date"></div>
        <button class="btn pri" type="button" onclick="alImport()" ${m.consent?"":"disabled"}>업로드</button></div>
      <p class="small mute dnd" style="margin:8px 0 0">끌어다 놓기 지원</p></details></div>`;
  return `<div class="grid alset">${consent}${auto}</div>`}
/* PC 연결 명령(일회용, 15분): 운영체제에 맞는 것을 먼저 보여 준다 */
const alCmdOn=()=>!!AL.cmd&&AL.cmd.expires_at*1000>Date.now();
function alCmd(){const c=AL.cmd,os=AL.os||(/Win/i.test(navigator.platform||navigator.userAgent)?"windows":"unix"),left=Math.max(1,Math.round((c.expires_at*1000-Date.now())/60000)),
    run=`<div class="alrun"><code>${esc(c[os])}</code><button class="btn sm" type="button" onclick="copy(AL.cmd['${os}'])">복사</button></div>`,
    term=`<ol class="alsteps"><li>프로젝트 폴더의 터미널에서 실행 ${run}</li><li>Claude Code 재시작</li></ol>`;
  return `<div class="alcmd"><div class="row" style="justify-content:space-between;gap:8px"><div class="seg" role="group" aria-label="운영체제">${[["windows","Windows"],["unix","Mac · Linux"]].map(([k,t])=>`<button type="button" class="${os===k?"on":""}" aria-pressed="${os===k}" onclick="AL.os='${k}';$('#alcmd').innerHTML=alCmd()">${t}</button>`).join("")}</div>
      <span class="small mute">유효 ${left}분 · 1회용</span></div>
    ${os==="windows"?`<ol class="alsteps"><li><button class="btn sm pri" type="button" onclick="alBat()">연결 파일 다운로드 (.bat)</button></li><li>파일 실행 <span class="small mute">보안 경고 시 [추가 정보 → 실행]</span></li><li>수집할 프로젝트 폴더 선택</li><li>Claude Code 재시작</li></ol>
    <details class="alterm" ${AL.term?"open":""} ontoggle="AL.term=this.open"><summary>터미널 명령으로 연결</summary>${term}</details>`:term}
    <div class="row" style="gap:8px"><button class="btn sm" type="button" onclick="AL.cmd=null;render(true)">연결 확인</button><span class="small mute">필요 환경 [Python 3.8 이상]${os==="windows"?`<span class="alauto"> · 없거나 낮으면 자동 설치</span>`:""}</span></div></div>`}
/* Windows 연결 파일: 본인 전용 일회용 코드가 든 .bat 을 내려받는다 */
function alBat(){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([AL.cmd.bat],{type:"application/octet-stream"}));a.download=AL.cmd.filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
async function alPc(){await guard(async()=>{AL.cmd=await api("POST","/api/ailog/setup-code");await render(true)})}
async function alPcOff(id){if(!confirm("이 PC 의 자동 수집을 해제할까요?"))return;
  await guard(async()=>{await api("DELETE","/api/ailog/devices/"+id);toast("연결을 해제했습니다");render(true)})}
async function alAiOff(){await guard(async()=>{await api("POST","/api/ailog/consent",{on:true,ai:false});toast("리더의 Claude 열람을 해제했습니다");render(true)})}
async function alConsent(on){if(!on&&!confirm("동의를 철회할까요?\n신규 수집: 중단\n기존 기록: 삭제 전까지 보관, 모두 열람 가능"))return;
  await guard(async()=>{await api("POST","/api/ailog/consent",on?{on,ai:true}:{on});AL.cmd=null;toast(on?"동의했습니다":"동의를 철회했습니다");render(true)})}
async function alWipe(){if(!confirm("수집 기록을 삭제할까요?\n삭제 대상: 내 AI 대화 전체, 달린 피드백\n복구 불가"))return;
  await guard(async()=>{const r=await api("DELETE","/api/ailog/mine");toast(`대화 ${r.deleted}건을 삭제했습니다`);render(true)})}
async function alImport(){const f=$("#al_file").files[0];if(!f)return toast("conversations.json 파일을 골라 주세요",true);
  if(f.size>60*1024*1024)return toast("60MB 보다 큰 파일은 명령줄로 보내 주세요: hubctl ailog push --file conversations.json",true);
  const since=$("#al_since").value;
  await guard(async()=>{const r=await fetch("/api/ailog/import"+(since?`?since=${since}`:""),{method:"POST",headers:{"X-Session":SESS,"Content-Type":"application/json",...(PROJ?{"X-Project":PROJ}:{})},body:f});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||r.statusText);
    toast(`대화 ${d.sessions}개를 올렸습니다(새 차례 ${d.added}개${d.hidden?`, 가린 곳 ${d.hidden}곳`:""})`);AL.sub="day";render()})}
