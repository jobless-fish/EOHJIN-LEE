/* 휴대폰 화면. 허브는 PC 작업을 기준으로 만들어서, 휴대폰에는 자주 확인하는 다섯 화면만 둔다: 홈 · 달력 · 채팅 · 보고 · 관리
   (게스트는 홈 · 달력 · 개요 · 피드백 · 내 계정).
   - MB.on(): 좁은 화면(860px 이하). 배치(윗줄 제목·아래 막대·홈·달력·공지·관리)는 창을 좁힌 PC 에도 적용한다.
   - MB.lim(): 좁은 화면이면서 손가락으로 쓰는 기기. 여기서만 PC 전용 화면을 제한한다(MB_OK 에 없는 화면은 안내 mbPc 로).
     창을 좁힌 PC 는 제한하지 않는다 — PC 에서 하던 일이 창 너비 때문에 막히면 안 된다.
   - 기존 화면을 그대로 쓰는 곳(작업·보고·피드백·팀원)은 PC 에만 필요한 부분에 pconly 를 달아 제한된 화면에서 숨긴다(mobile.css).
   - 새 화면을 만들면 휴대폰에서도 볼 화면인지 정한다: 볼 화면이면 MB_OK 에 넣고, 아니면 그대로 두면 PC 전용이 된다.
   index.html 의 본 스크립트보다 먼저 읽힌다: 여기서는 함수만 만들고 api·esc·I·go·ME 같은 것은 불릴 때 본 스크립트 것을 쓴다. */
const MB={w:matchMedia("(max-width:860px)"),t:matchMedia("(pointer:coarse)"),on(){return this.w.matches},lim(){return this.w.matches&&this.t.matches}};
const MB_BAR=[["today","house","홈"],["phome","calendar","달력"],["discord","message-square","채팅"],["report","notebook-pen","보고"],["manage","menu","관리"]];
const MB_GBAR=[["today","house","홈"],["phome","calendar","달력"],["project","compass","개요"],["feedback","message-square-text","피드백"],["manage","user","내 계정"]];
const MB_OK=["today","phome","discord","chat","report","manage","tasks","notice","feedback","ai","account"];
const MB_GOK=["today","phome","project","feedback","manage","notice","account"];
const MB_NAME={phome:"달력",discord:"채팅",chat:"작업 대화",ai:"AI 제안",report:"업무보고",tasks:"작업",dash:"팀 현황"};
const mbBar=()=>ME.is_guest?MB_GBAR:MB_BAR;
/* 설정(team)은 관리자의 팀원·게스트만 휴대폰에서 연다 */
function mbOk(k){if(ME.is_guest)return MB_GOK.includes(k);if(k==="team"||k==="settings")return !!ME.is_admin&&["members","guests",""].includes(teamSub||"");return MB_OK.includes(k)}
function mbTitle(k){
  if(k==="today")return todayView==="team"?"팀 현황":todayView==="people"?"팀원 현황":((PJ&&PJ.projects.find(p=>p.is_current))||{title:"홈"}).title;
  if(k==="manage")return ME.is_guest?"내 계정":"관리";
  if(k==="team")return {ai:"내 AI 앱 연결",projects:"프로젝트",server:"서버·디스코드",guests:"게스트"}[teamSub]||"팀원";
  if(k==="account")return "프로필과 비밀번호";
  if(k==="ai"&&!MB.lim())return "AI";
  return MB_NAME[k]||(HEADS[k]||[k])[0]}

/* ---------- 틀: 윗줄 제목 · 아래 막대 · 뒤로 ---------- */
let MBN={rev:0,ai:0};
function mbNav(){
  $("#nav").innerHTML=mbBar().map(([k,ic,n])=>`<button data-k="${k}" data-guide="nav-${k}" onclick="mbTab('${k}')"><span class="ic">${I(ic)}</span><span>${n}</span>${k==="discord"?dsBadge(dsN):k==="manage"?`<span class="badge bad${MBN.rev+MBN.ai?"":" hide"}" id="mbn">${MBN.rev+MBN.ai}<span class="sr">개의 승인 대기</span></span>`:""}</button>`).join("");
  markNav();mbCount()}
/* 아래 막대로 옮기면 그 화면의 처음 모습으로 */
function mbTab(k){if(k==="today")todayView="me";if(k==="feedback")FBOPEN=false;return go(k)}
/* 아래 막대에서 어느 칸에 속하는지: 막대에 없는 화면은 모두 [관리](게스트는 [내 계정]) */
const mbKey=k=>mbBar().some(b=>b[0]===k)?k:"manage";
function mbHead(){if(!MB.on()||!ME)return;const bar=mbBar().some(b=>b[0]===tab)&&!(tab==="today"&&todayView!=="me")&&!(tab==="feedback"&&FBOPEN);
  $("#mttl").textContent=mbTitle(tab);$("#mback").classList.toggle("hide",bar);
  const multi=tab==="today"&&todayView==="me"&&!!document.querySelector("#projbox2 select");
  $("#projbox2").classList.toggle("hide",!multi);$("#mttl").classList.toggle("sr",multi)}
/* 윗줄의 뒤로: 피드백 내용 → 목록, 안에서 옮겨 온 화면이면 앞 화면, 주소로 바로 들어왔으면 [관리] */
function mbBack(){if(tab==="feedback"&&FBOPEN){FBOPEN=false;return render()}
  if(tab==="today"){todayView="me";return render()}
  if((history.state||{}).vh>0)return history.back();
  return go(tab==="chat"?"tasks":"manage")}
/* 승인 대기 수: 내가 승인할 검토 요청과 내 AI 제안. 아래 막대 [관리]에 표시 */
async function mbCount(){if(!MB.on()||!ME||ME.is_guest)return MBN;
  const [t,a]=await Promise.all([api("GET","/api/tasks?status=review").catch(()=>[]),api("GET","/api/ai/proposals").catch(()=>[])]);
  MBN={rev:t.filter(tCanApprove).length,ai:a.filter(p=>p.member_id===ME.id).length};
  const b=$("#mbn"),n=MBN.rev+MBN.ai;if(b){b.firstChild.textContent=n;b.classList.toggle("hide",!n)}return MBN}
/* 너비나 입력 방식이 바뀌면(휴대폰을 돌림, PC 창을 좁힘) 그 자리에서 다시 그린다. 쓰던 글은 그대로 옮긴다 */
function mbBody(){document.body.classList.toggle("mb",MB.on());document.body.classList.toggle("mbl",MB.lim())}
function mbGhost(){const want=!!ME&&!ME.is_guest&&!MB.on();window.__ghostWant=want;if(window.Ghost)want?Ghost.mount():Ghost.unmount();if(!want&&!$("#gpanel").classList.contains("hide"))gToggle(false)}
function mbFlip(){mbBody();if(!ME||$("#app").classList.contains("hide"))return;
  const kept=[...document.querySelectorAll("#main textarea[id],#main input[type=text][id],#main input[type=date][id]")].map(e=>[e.id,e.value]);
  mbGhost();buildNav();if(tab==="manage"&&!MB.on())return go("manage");   // 넓은 화면에는 [관리]가 없다 → 설정으로
  return render(true).then(()=>kept.forEach(([id,v])=>{const e=document.getElementById(id);if(e)e.value=v}))}
MB.w.addEventListener("change",mbFlip);MB.t.addEventListener("change",mbFlip);document.addEventListener("DOMContentLoaded",mbBody);

/* 이 화면을 휴대폰용으로 그릴 함수. 없으면(null) 원래 화면을 그대로 쓴다 */
function mbView(k){if(!MB.on()||!ME)return null;
  if(k==="manage")return mbManage;
  if(MB.lim()&&!(k==="today"&&todayView!=="me"?false:mbOk(k)))return ()=>mbPc(k==="today"?"dash":k);
  if(k==="today")return todayView!=="me"?null:ME.is_guest?mbGuestHome:mbHome;
  if(k==="phome")return mbCal;
  if(k==="notice")return mbNotice;
  if(!MB.lim())return null;
  if(k==="discord"||k==="chat")return mbChat;
  if(k==="ai")return mbAi;
  if(k==="team"&&teamSub!=="guests")return mbMembers;
  return null}

/* ---------- 줄과 묶음 ---------- */
/* 누르는 줄: 아이콘 · 제목과 설명 · 오른쪽(숫자·화살표) */
function mbRow(ic,t,s,act,o){o=o||{};return `<button type="button" class="mrow${o.cls?" "+o.cls:""}" onclick="${act}">${ic?I(ic):""}<span class="mtx"><b>${t}</b>${s?`<small>${s}</small>`:""}</span>${o.n?`<span class="badge bad">${o.n}</span>`:""}${o.right||I("chevron-right","s")}</button>`}
/* 줄 옆에 따로 누르는 버튼이 하나 있는 줄 */
function mbRowBtn(ic,t,s,act,btn,cls){return `<div class="mrow two${cls?" "+cls:""}"><button type="button" class="mrowt" onclick="${act}">${ic?I(ic):""}<span class="mtx"><b>${t}</b>${s?`<small>${s}</small>`:""}</span></button>${btn}</div>`}
const mbSec=(t,rows,more)=>rows?`<section class="msec"><h2>${t}${more||""}</h2><div class="card mlist" data-nofit>${rows}</div></section>`:"";

/* ---------- 홈: 오늘 보고 · 확인할 것 · 내 작업 셋 ---------- */
const mbTomorrow=td=>wAdd(td,1);
/* 급한 순서: 막힘 → 지났거나 오늘까지 → 내일까지 → 하는 중 → 나머지는 기한 순 */
const mbRank=(t,td)=>t.status==="blocked"?0:t.due&&t.due<=td?1:t.due===mbTomorrow(td)?2:t.status==="doing"||t.status==="review"?3:4;
function mbWhen(t,td){return t.status==="blocked"?`<span class="mbad">막힘${t.blocked_reason?` · ${esc(t.blocked_reason)}`:""}</span>`:t.status==="review"?"검토 요청 중"
  :t.due&&t.due<td?`<span class="mbad">${esc(dueTxt(t.due,td))}</span>`:t.due===td?`<span class="mwarn">오늘까지</span>`:t.due===mbTomorrow(td)?"내일까지":t.due?`${mdKo(t.due)}까지`:t.status==="doing"?"하는 중":"기한 없음"}
function mbTaskRow(t,td){const nx=tNext(t);return mbRowBtn("",esc(t.title),mbWhen(t,td),`hbTask(${t.id})`,nx?`<button type="button" class="btn sm" onclick="moveTask(${t.id},'${nx[0]}')" aria-label="${esc(t.title)}: ${nx[1]}">${nx[1]}</button>`:"")}
async function mbHome(){
  const [o,my,reps,bd,ap]=await Promise.all([api("GET","/api/overview"),api("GET","/api/tasks?mine=true").catch(()=>[]),api("GET","/api/reports").catch(()=>[]),api("GET","/api/board").catch(()=>null),mbCount()]);
  setBell(o.unread);const td=o.today,rp=reps.find(r=>r.member_id===ME.id),n=ap.rev+ap.ai;
  const rep=rp&&rp.status==="final"
    ?`<div class="card mlist" data-nofit>${mbRow("notebook-pen","오늘 보고를 확정했습니다",`팀 보고 ${o.members.filter(m=>m.reported_today).length}/${o.members.length}명`,"repPane='team';go('report')")}</div>`
    :`<section class="card mhero" data-nofit><small>${esc(dateKo(td))}</small><b>${rp?"보고 초안이 있습니다":"오늘 보고를 아직 쓰지 않았습니다"}</b><button type="button" class="btn pri" onclick="repPane='me';repDate=null;go('report')">${rp?"확인하고 확정":"보고 쓰기"}</button></section>`;
  const unseen=bd?(bd.posts||[]).filter(p=>!p.me_read):[],blk=o.blocked||[];
  const todo=[...unseen.slice(0,2).map(p=>mbRowBtn("megaphone",esc(p.title),`공지 · ${hbDay(p.created_at)}`,`hbPostOpen(${p.id})`,`<button type="button" class="btn sm" onclick="hbPostOpen(${p.id})" aria-label="공지 확인: ${esc(p.title)}">확인</button>`)),
    unseen.length>2?mbRow("megaphone",`확인하지 않은 공지 ${unseen.length-2}개 더`,"","go('notice')"):"",
    n?mbRow("square-check-big",`승인 대기 ${n}개`,[ap.rev?`작업 검토 ${ap.rev}`:"",ap.ai?`AI 제안 ${ap.ai}`:""].filter(Boolean).join(" · "),"go('manage')"):"",
    blk.length?mbRow("octagon-alert",`막힌 작업 ${blk.length}개`,esc(blk[0].title),"mbTasks('all','blocked')",{cls:"bad"}):""].join("");
  const open=my.filter(t=>t.status!=="done").sort((a,b)=>mbRank(a,td)-mbRank(b,td)||(a.due||"9999").localeCompare(b.due||"9999")||a.id-b.id);
  return `<div class="mv">${rep}${mbSec("확인할 것",todo)}
    ${mbSec("내 작업",open.slice(0,3).map(t=>mbTaskRow(t,td)).join("")||`<p class="mempty">맡은 작업이 없습니다.</p>`,open.length>3?`<button type="button" class="linkbtn" onclick="mbTasks('mine','todo')">모두 보기 ${open.length}</button>`:"")}</div>`}
/* 작업 화면을 보기와 상태를 정해 연다 */
function mbTasks(view,col){taskView=view;taskCol=col;return go("tasks")}
/* 새 작업: 제목·담당자·기한 */
function mbTaskAdd(){guestModal("작업 추가",`<label for="nt">제목</label><input type="text" id="nt" maxlength="200">
    <label for="na">담당자</label><select id="na"><option value="${ME.id}">나 (${esc(ME.name)})</option>${TMEM.filter(m=>m.id!==ME.id).map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join("")}<option value="0">담당자 없음</option></select>
    <label for="nd">기한</label><input type="date" id="nd">`,"추가",async()=>{if(!$("#nt").value.trim()){toast("제목을 입력하세요",true);$("#nt").focus();return false}await addTask();return true})}
/* 보고: 쓰던 글을 이 휴대폰에 바로바로 저장해 두었다가 다시 열면 이어 쓴다([초안으로만 저장] 버튼이 없는 까닭).
   저장할 때의 허브 내용(b)도 함께 적어, 그 뒤에 PC 에서 확정했으면 오래된 글을 버린다. 확정하면 지운다. 다른 사람에게는 보이지 않는다 */
const mbRepKey=d=>`vh_rep_${ME.id}_${(PJ&&PJ.current)||""}_${d}`,MB_REP=["r1","r2","r3","r4"];
const mbRepVals=()=>JSON.stringify(MB_REP.map(i=>$("#"+i).value));
let mbRepBase="";
function mbRepOpen(){if(!MB.lim()||!$("#r1"))return;mbRepBase=mbRepVals();
  let o=null;try{o=JSON.parse(localStorage.getItem(mbRepKey(repDate)))}catch(e){}
  if(o&&o.b!==mbRepBase&&document.querySelector(".repme").dataset.status==="final"){mbRepDrop(repDate);o=null}
  if(o){JSON.parse(o.v).forEach((t,k)=>{$("#"+MB_REP[k]).value=t});const c=document.querySelector('.repgo [onclick="confirmDraft()"]');if(c)c.remove()}   // 화면의 글과 다른 초안을 그대로 확정하지 않게
  const n=document.createElement("p");n.className="mnote";n.id="repkeep";n.setAttribute("role","status");n.textContent=o?"작성하던 내용을 불러왔습니다.":"작성 중인 내용은 이 휴대폰에 자동 저장됩니다.";
  document.querySelector(".repme .repgo").after(n);MB_REP.forEach(i=>$("#"+i).addEventListener("input",mbRepSave))}
function mbRepSave(){const n=$("#repkeep");if(!MB.lim()||!n)return;const v=mbRepVals(),k=mbRepKey(repDate);
  try{if(v===mbRepBase)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify({b:mbRepBase,v}));n.textContent="자동 저장했습니다."}catch(e){n.textContent="이 휴대폰에 저장할 수 없습니다. 확정하기 전에 화면을 옮기지 마십시오."}}
function mbRepDrop(d){try{const now=mbRepKey(d),old=wAdd(tToday(),-14);Object.keys(localStorage).filter(k=>k===now||(k.startsWith("vh_rep_")&&k.slice(-10)<old)).forEach(k=>localStorage.removeItem(k))}catch(e){}}
/* 게스트 홈: 진척 · 최근 공지 · 다가오는 마감 */
async function mbGuestHome(){const bd=await api("GET","/api/board"),w=bd.wbs;
  return `<div class="mv">${mbSec("프로젝트 진척",mbNums(w))}
    ${mbSec("공지사항",bd.posts.slice(0,3).map(p=>mbRow("megaphone",esc(p.title),hbDay(p.created_at),`hbPostOpen(${p.id})`)).join("")||`<p class="mempty">아직 공지가 없습니다.</p>`,bd.post_count>3?`<button type="button" class="linkbtn" onclick="go('notice')">모두 보기 ${bd.post_count}</button>`:"")}
    ${mbSec("다가오는 마감",w.upcoming.slice(0,3).map(t=>`<div class="mrow"><span class="mtx"><b>${esc(t.title)}</b><small>${esc(dueTxt(t.due,w.today))}${t.who?` · ${esc(t.who)}`:""}</small></span></div>`).join(""))}</div>`}
/* 핵심 숫자 셋: 진척률 · 기한 지난 작업 · 다음 이정표 */
function mbNums(w){const T=w.totals,m=w.next_milestone;if(!T.total)return `<p class="mempty">아직 작업이 없습니다.</p>`;
  const row=(a,b,v,c)=>`<div class="mrow"><span class="mtx"><b>${a}</b>${b?`<small>${b}</small>`:""}</span><strong${c?` class="mbad"`:""}>${v}</strong></div>`;
  return row("전체 진척률",`완료 ${T.done} / 전체 ${T.total}`,hbPct(T.done,T.total)+"%")+row("기한 지난 작업","",T.late+"개",T.late>0)+(m?row("다음 이정표",`${esc(m.title)} · ${mdKo(m.date)}`,m.dday?`D-${m.dday}`:"오늘"):"")}

/* ---------- 달력: 한 달과 고른 날 ---------- */
async function mbCal(){const [wk,today]=await phLoad(),[y,m]=PHM.split("-").map(Number);
  const cell=d=>{const x=phDay(d),k=[x.ms.length?"ms":"",x.ev.length?"ev":"",x.due.length?"due":""].filter(Boolean);
    const say=[x.ms.length?`이정표 ${x.ms.length}개`:"",x.ev.length?`일정 ${x.ev.length}개`:"",x.due.length?`작업 마감 ${x.due.length}개`:""].filter(Boolean).join(", ")||"일정 없음";
    return `<div role="gridcell" class="phc" aria-selected="${d===PHD}"><button type="button" class="phd${d.slice(0,7)!==PHM?" out":""}${d===today?" now":""}${d===PHD?" on":""}${wDow(d)===0?" sun":wDow(d)===6?" sat":""}" data-d="${d}" tabindex="${d===PHD?0:-1}" aria-label="${mdKo(d)} ${wWd(d)}요일${d===today?" 오늘":""}, ${say}" onclick="phPick('${d}')"><span class="n">${+d.slice(8)}</span><span class="mdots" aria-hidden="true">${k.map(v=>`<i class="phk ${v}"></i>`).join("")}</span></button></div>`};
  return `<div class="mv mcal"><div class="mmon"><button class="btn icon quiet" type="button" aria-label="지난달" onclick="phMove(-1)">${I("chevron-left")}</button><h2 aria-live="polite">${y}년 ${m}월</h2><button class="btn icon quiet" type="button" aria-label="다음 달" onclick="phMove(1)">${I("chevron-right")}</button><button class="btn sm" type="button" onclick="phToday()">오늘</button></div>
    <div class="card phcal" data-nofit><div class="phgrid" role="grid" aria-label="${y}년 ${m}월 달력"><div class="phw phdow" role="row">${[..."일월화수목금토"].map(c=>`<span role="columnheader">${c}</span>`).join("")}</div>${wk.map(w=>`<div class="phw" role="row">${w.map(cell).join("")}</div>`).join("")}</div>
      <div class="wlegend"><span><i class="phk ev"></i>일정</span><span><i class="phk ms"></i>이정표</span><span><i class="phk due"></i>작업 마감</span></div></div>
    <section class="msec" id="phday" aria-live="polite">${mbDay(PHD)}</section>
    ${PHC.can_add?`<button type="button" class="btn pri mfab" onclick="phEdit(0)">${I("calendar")}일정 추가</button>`:""}</div>`}
function mbDay(d){const x=phDay(d),dot=k=>`<i class="phk ${k}" aria-hidden="true"></i>`,plain=(t,s,k)=>`<div class="mrow"><span class="mtx"><b>${t}</b><small>${s}</small></span>${dot(k)}</div>`;
  const task=t=>{const s=`작업 마감 · ${wState(t)[1]} · ${esc(t.who||"담당자 없음")}`;return MB.lim()&&ME.is_guest?plain(esc(t.title),s,"due"):mbRow("",esc(t.title),s,`hbTask(${t.id})`,{right:dot("due")})};
  return `<h2>${mdKo(d)} ${wWd(d)}요일</h2><div class="card mlist" data-nofit>${x.ms.map(m=>plain(esc(m.title),"이정표","ms")).join("")}${x.ev.map(e=>{const s=`일정${e.start!==e.end?` · ${mdKo(e.start)}~${mdKo(e.end)}`:""} · ${esc(e.who)}${e.note?`<br>${esc(e.note)}`:""}`;
      return e.can_edit?mbRow("",esc(e.title),s,`phEdit(${e.id})`,{right:dot("ev")}):plain(esc(e.title),s,"ev")}).join("")}${x.due.map(task).join("")}${x.ms.length+x.ev.length+x.due.length?"":`<p class="mempty">일정과 마감이 없습니다.</p>`}</div>`}

/* ---------- 채팅: 디스코드와 이은 업무 채널, 작업 대화 ---------- */
async function mbChat(){let cur,chips="";
  if(tab==="chat"){const l=await api("GET","/api/chat/channels");cur=l.find(c=>c.channel===curChan);if(!cur){curChan="general";cur=l.find(c=>c.channel===curChan)}
    chips=`<p class="mroom">${esc(cur.label)}</p>`}
  else{const l=await api("GET","/api/discord/channels").catch(()=>[]);DS_LINKS=l;dsCount(l);if(!l.find(c=>c.channel===dsChan))dsChan=l.length?l[0].channel:"";
    cur=l.find(c=>c.channel===dsChan);if(!cur)return `<div class="mv"><p class="mempty mbig">연결된 업무 채널이 없습니다.<br>${ME.is_admin?"PC의 [디스코드] 화면에서 채널을 연결하세요.":"관리자가 채널을 연결하면 여기에 표시됩니다."}</p></div>`;
    curChan=dsChan;chips=mbChips(l)}
  chatLast=0;chReadAt=cur.unread?(cur.read_id||0):null;
  return `<div class="mchat">${chips}<div class="chatbox" id="chbox"></div>
    <div class="msay"><textarea id="chin" rows="1" aria-label="메시지" placeholder="메시지 입력" oninput="mbGrow(this)" onkeydown="chatKey(event)"></textarea><button type="button" class="btn pri" onclick="chatSend().then(()=>mbGrow($('#chin')))" aria-label="보내기">${I("send")}</button></div></div>`}
mbChat.after=()=>{if(!$("#chbox"))return;mbFitChat();chatLoad(true);chatT=setInterval(()=>chatLoad(false),4000);chlistT=setInterval(dsRefresh,10000)};
function mbChips(l){return `<div class="mchips" role="group" aria-label="업무 채널">${l.map(c=>`<button type="button" class="${c.channel===dsChan?"on":""}" aria-pressed="${c.channel===dsChan}" onclick="dsOpen('${c.channel}')">${esc(c.name)}${c.unread&&c.channel!==dsChan?` <span class="badge bad dsn">${dsNum(c.unread)}</span>`:""}</button>`).join("")}</div>`}
function mbGrow(e){if(!e)return;e.style.height="auto";e.style.height=Math.min(120,e.scrollHeight+2)+"px"}
/* 대화 칸 높이: 자판이 올라오면 보이는 만큼으로 줄이고 그동안 아래 막대는 숨긴다 */
function mbFitChat(){const c=document.querySelector(".mchat");if(!c)return;const v=window.visualViewport,h=v?v.height:innerHeight,kbd=innerHeight-h>140;
  document.body.classList.toggle("mkbd",kbd);const nav=kbd?0:document.querySelector(".side").offsetHeight,b=$("#chbox"),end=b&&b.scrollHeight-b.scrollTop-b.clientHeight<70;
  c.style.height=Math.max(220,Math.floor(h-c.getBoundingClientRect().top-scrollY-nav))+"px";if(kbd)scrollTo(0,0);if(end)b.scrollTop=b.scrollHeight}
if(window.visualViewport)visualViewport.addEventListener("resize",mbFitChat);

/* ---------- 관리: 승인 대기 · 팀 · 관리자 · 내 계정 ---------- */
async function mbManage(){const g=ME.is_guest,adm=ME.is_admin;
  const [ap,bd,fb]=await Promise.all([mbCount(),api("GET","/api/board").catch(()=>null),g?null:api("GET","/api/feedback?status=open").catch(()=>null)]);
  const T=bd&&bd.wbs.totals,nf=fb?fb.counts.open:0,unseen=bd&&!g?bd.posts.filter(p=>!p.me_read).length:0,dark=themeDark(curTheme());
  const pend=(ap.rev?mbRow("square-check-big","작업 검토 요청","완료 승인 또는 돌려보내기",`mbTasks('${ME.is_pm?"all":"req"}','review')`,{n:ap.rev}):"")+(ap.ai?mbRow("bot","AI 제안","승인해야 실행됩니다","go('ai')",{n:ap.ai}):"");
  const other=TABS.filter(t=>t[0]!=="|"&&menuShown(t[0])&&t[0]!=="settings"&&(MB.lim()?!mbOk(t[0]):![...mbBar().map(b=>b[0]),"tasks","notice","feedback"].includes(t[0])));
  if(!g&&!MB.lim())other.push(["settings","settings","설정"]);
  return `<div class="mv">${g?"":mbSec("승인 대기",pend||`<p class="mempty">승인할 항목이 없습니다.</p>`)}
    ${mbSec("팀",(g?"":mbRow("clipboard-list","작업",T&&T.total?`완료 ${T.done} / 전체 ${T.total}${T.late?` · <span class="mbad">기한 지남 ${T.late}</span>`:""}`:"","go('tasks')"))
      +mbRow("megaphone","공지사항",unseen?`확인하지 않은 공지 ${unseen}개`:"","go('notice')")+(g?"":mbRow("message-square-text","피드백",nf?`열린 피드백 ${nf}개`:"","mbTab('feedback')")))}
    ${adm?mbSec("관리자",mbRow("users","팀원","권한, 비밀번호 초기화","teamSub='members';go('team')")+mbRow("eye","게스트","설정, 디스코드 연결, 접속 기록","teamSub='guests';go('team')")):""}
    ${mbSec("내 계정",mbRow("user","프로필과 비밀번호",esc(ME.name),"go('account')")+mbRow("sun","화면 밝기","","toggleTheme()",{right:`<span class="mval" data-th>${dark?"어둡게":"밝게"}</span>`})+mbRow("log-out","나가기","","logout()",{right:" "}))}
    ${other.length?`<details class="mpc"><summary>${MB.lim()?"PC 전용 화면":"다른 화면"} ${other.length}개${I("chevron-down","s")}</summary><div class="card mlist" data-nofit>${other.map(t=>mbRow(t[1],esc(t[2].replace(/ \(.*\)$/,"")),"",`go('${t[0]}')`)).join("")}</div></details>`:""}</div>`}
/* 내가 승인할 AI 제안(승인 게이트는 PC 와 같다: 본인이 승인해야 실행) */
async function mbAi(){aiBandOpen=true;const h=await aiGateCard();mbCount();
  return `<div class="mv mai" data-nofit>${/class="aiprop/.test(h)?h:`<p class="mempty mbig">승인할 AI 제안이 없습니다.</p>`}</div>`}
/* 공지: 목록만, 누르면 내용 창 */
async function mbNotice(){const ps=await api("GET","/api/posts");
  return `<div class="mv">${ME.is_pm&&!ME.is_guest?`<button type="button" class="btn pri mwide" onclick="hbPostEdit()">공지 쓰기</button>`:""}<div class="card mlist" data-nofit>${ps.map(p=>mbRow("",esc(p.title),`${p.pinned?"고정 · ":""}${esc(p.author||"")}${p.author?" · ":""}${hbDay(p.created_at)}${ME.is_guest||!p.read_total?"":p.me_read?ME.is_pm?` · 확인 ${p.read_n}/${p.read_total}`:"":` · <span class="mwarn">확인 필요</span>`}`,`hbPostOpen(${p.id})`)).join("")||`<p class="mempty">아직 공지가 없습니다.</p>`}</div></div>`}
/* 팀원(관리자): 표 대신 목록, 누르면 권한과 비밀번호 초기화 */
async function mbMembers(){MEMBERS=await api("GET","/api/members");
  return `<div class="mv"><button type="button" class="btn pri mwide" onclick="memberAdd()">팀원 추가</button><div class="card mlist" data-nofit>${MEMBERS.map(m=>`<button type="button" class="mrow" onclick="mbMember(${m.id})">${avatarHtml(m,"sm")}<span class="mtx"><b>${esc(m.name)}${m.id===ME.id?" (나)":""}</b><small>${roleTag(m)||"팀원"} · ${m.must_change?"첫 접속 대기":esc(memRole(m))}</small></span>${I("chevron-right","s")}</button>`).join("")}</div>
    <p class="mnote">역할 이름, 맡은 단계, 토큰은 PC의 [설정 → 팀원]에서 바꿉니다.</p></div>`}
function mbMember(id){const m=MEMBERS.find(x=>x.id===id);if(!m)return;const v=m.is_admin?"admin":m.is_pm?"leader":"member";
  const w=guestModal(esc(m.name),`<label for="mm_p">권한</label><select id="mm_p">${[["member","팀원"],["leader","리더"],["admin","관리자"]].map(([k,n])=>`<option value="${k}" ${k===v?"selected":""}>${n}</option>`).join("")}</select>
    <button type="button" class="btn mwide" id="mm_r" style="margin-top:14px">비밀번호 초기화</button>`,"저장",async()=>{const n=$("#mm_p").value;if(n!==v)setTimeout(()=>setPerm(id,n));return true});
  w.querySelector("#mm_r").onclick=()=>{w.close();id===ME.id?resetMyPw():resetCard(id)}}

/* ---------- PC 전용 안내 ---------- */
async function mbPc(k){const plan=["wbs","project","dash","tasks"].includes(k),bd=plan?await api("GET","/api/board").catch(()=>null):null;
  const at=location.origin+"/#"+(k==="team"?"settings":k);
  return `<div class="mv mpconly">${I("monitor","l")}<h2>PC에서 보는 화면입니다</h2><p>${k==="wbs"?"표와 차트가 넓어":"내용이 많아"} 휴대폰에서는 제공하지 않습니다.</p>
    ${bd&&bd.wbs.totals.total?`<div class="card mlist" data-nofit>${mbNums(bd.wbs)}</div>`:""}
    ${plan?`<button type="button" class="btn pri mwide" onclick="mbTab('phome')">달력에서 마감 보기</button>`:""}<button type="button" class="btn mwide" onclick="copy('${esc(at)}')">PC로 볼 주소 복사</button></div>`}
