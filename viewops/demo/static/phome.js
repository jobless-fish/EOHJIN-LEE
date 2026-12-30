/* [프로젝트 홈]과 홈의 달력: 달력(작업 마감·이정표는 WBS 에서 그대로, 일정은 직접 추가)과 파트별 진행도.
   서버: /api/wbs/ops(작업·이정표·파트별 집계), /api/calendar(직접 넣은 일정, hub/teamcal.py). index.html 보다 먼저 읽힌다. */
let PHM="",PHD="",PHC=null;                     // 보고 있는 달 'YYYY-MM', 고른 날, 받은 일정
const phFirst=m=>m+"-01";
const phShift=(m,n)=>{const d=new Date(phFirst(m)+"T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)};
/* 그 달을 담는 주들: 일요일부터, 필요한 만큼(4~6주) */
function phWeeks(m){const a=wAdd(phFirst(m),-wDow(phFirst(m))),last=wAdd(phFirst(phShift(m,1)),-1),n=Math.ceil((wGap(a,last)+1)/7);
  return [...Array(n)].map((_,w)=>[...Array(7)].map((_,i)=>wAdd(a,w*7+i)))}
/* 그 날의 것들: 이정표 → 일정 → 마감 작업(끝난 것은 뒤로) */
function phDay(d){return {ms:WOPS.milestones.filter(m=>m.date===d),ev:PHC.events.filter(e=>e.start<=d&&d<=e.end),
  due:WOPS.tasks.filter(t=>t.due===d).sort((a,b)=>(a.status==="done")-(b.status==="done")),
  run:WOPS.tasks.filter(t=>t.status!=="done"&&t.due&&t.start<=d&&d<t.due)}}
/* 보고 있는 달의 작업 마감·이정표·일정을 받는다 */
async function phLoad(){const today=tToday();if(!PHM){PHM=today.slice(0,7);PHD=today}
  const wk=phWeeks(PHM);[WOPS,PHC]=await Promise.all([api("GET","/api/wbs/ops"),api("GET",`/api/calendar?start=${wk[0][0]}&end=${wk[wk.length-1][6]}`)]);return [wk,today]}
/* 홈의 달력 카드: 날을 누르면 그 날의 일이 창으로(phDayOpen) */
async function phHome(){const [wk,today]=await phLoad();return `<div class="card phcal hcal" data-guide="home-cal" data-nofit>${phCal(wk,today)}</div>`}
async function vPhome(){
  const [[wk,today],pj]=await Promise.all([phLoad(),api("GET","/api/project")]),o=WOPS;setStage(pj.current);
  const st=pj.stages[pj.current];
  return `<div class="phome">
    <div class="card phcal" data-guide="phome-cal" data-nofit>${phCal(wk,today)}</div>
    <div class="phside"><div class="card" id="phday" data-guide="phome-day">${phDayCard(PHD)}</div>
      ${phParts(o)}
      <div class="card phstage" data-guide="phome-stage" data-nofit><div><span class="small mute">지금 단계 ${pj.current+1}/${pj.stages.length}</span><b>${esc(st.title)}</b>${pj.topic?`<span class="small mute">주제 · ${esc(pj.topic.title)}</span>`:""}</div><button class="btn sm" type="button" onclick="projView=null;go('project')">개요 열기</button></div></div></div>`}
/* 한 주의 칸 채우기: 여러 날 일정은 칸을 가로질러 이어지는 막대 하나(줄 l), 하루짜리(이정표 → 일정 → 마감)는 남는 줄에.
   칸마다 세 줄, 그러면 숨는 막대가 생기는 주만 네 줄(N, .tall). 넘치는 날은 마지막 줄이 '+n' 이고(이정표가 있으면 한 줄은 이정표 몫), 막대는 걸친 날 모두에 자리가 있을 때만 그린다 */
function phWeek(w){const end=[],bars=PHC.events.filter(e=>e.start<e.end&&e.start<=w[6]&&e.end>=w[0]).sort((p,q)=>p.start.localeCompare(q.start)||q.end.localeCompare(p.end)||p.id-q.id)
    .map(e=>{const a=Math.max(0,wGap(w[0],e.start)),z=Math.min(6,wGap(w[0],e.end));let l=0;while(end[l]>=a)l++;end[l]=z;return {e,a,z,l}});
  const days=w.map((d,i)=>{const x=phDay(d),one=[...x.ms.map(v=>["ms",v.title]),...x.ev.filter(v=>v.start===v.end).map(v=>["ev",v.title]),...x.due.map(v=>["due s-"+wState(v)[0],v.title])];
    return {d,x,one,all:one.length+bars.filter(b=>b.a<=i&&i<=b.z).length}});
  let N=3;const fit=()=>{bars.forEach(b=>b.on=days.slice(b.a,b.z+1).every(c=>b.l<(c.all<=N?N:N-(c.x.ms.length?2:1))));return bars.every(b=>b.on)};if(!fit()){N=4;fit()}
  days.forEach((c,i)=>{const at=bars.filter(b=>b.a<=i&&i<=b.z),used=at.filter(b=>b.on).map(b=>b.l),hid=at.length-used.length,free=N-used.length,
      show=hid||c.one.length>free?c.one.slice(0,free-1):c.one,more=c.one.length-show.length+hid,
      q=[...show.map(([k,t])=>`<span class="chip ${k}">${esc(t)}</span>`),...(more?[`<span class="more">+${more}</span>`]:[])];
    c.html="";for(let l=0;l<N&&q.length;l++)c.html+=used.includes(l)?`<span class="sp"></span>`:q.shift()});
  return {days,tall:N>3,bars:bars.filter(b=>b.on).map(b=>`<span class="phb${b.e.start>=w[0]?" a":""}${b.e.end<=w[6]?" z":""}" style="grid-area:${b.l+1}/${b.a+1}/auto/${b.z+2}">${esc(b.e.title)}</span>`).join("")}}
function phCal(wk,today){
  const [y,m]=PHM.split("-").map(Number);
  const cells=wk.map(w=>{const W=phWeek(w);return `<div class="phw${W.tall?" tall":""}" role="row">${W.days.map(({d,x,html})=>{const out=d.slice(0,7)!==PHM;
    const say=[x.ms.length?`이정표 ${x.ms.map(v=>v.title).join(", ")}`:"",x.ev.length?`일정 ${x.ev.map(v=>v.title).join(", ")}`:"",x.due.length?`작업 마감 ${x.due.length}개`:""].filter(Boolean).join(", ")||"일정 없음";
    return `<div role="gridcell" class="phc" aria-selected="${d===PHD}"><button type="button" class="phd${out?" out":""}${d===today?" now":""}${d===PHD?" on":""}${wDow(d)===0?" sun":wDow(d)===6?" sat":""}" data-d="${d}" tabindex="${d===PHD?0:-1}" aria-label="${mdKo(d)} ${wWd(d)}요일${d===today?" 오늘":""}, ${esc(say)}" onclick="phPick('${d}')">
      <span class="n">${+d.slice(8)}</span>${html}</button></div>`}).join("")}${W.bars?`<div class="phbars" aria-hidden="true">${W.bars}</div>`:""}</div>`}).join("");
  return `<div class="phhead"><h2 aria-live="polite">${y}년 ${m}월</h2><div class="row" style="gap:6px;flex-wrap:nowrap">
      <button class="btn sm icon" type="button" aria-label="지난달" onclick="phMove(-1)">${I("chevron-left")}</button><button class="btn sm" type="button" onclick="phToday()">오늘</button><button class="btn sm icon" type="button" aria-label="다음 달" onclick="phMove(1)">${I("chevron-right")}</button>
      ${PHC.can_add?`<button class="btn pri sm" type="button" data-guide="phome-add" onclick="phEdit(0)">+ 일정 추가</button>`:""}</div></div>
    <div class="phgrid" data-keep="cal" role="grid" aria-label="${y}년 ${m}월 달력"><div class="phw phdow" role="row">${[..."일월화수목금토"].map(x=>`<span role="columnheader">${x}</span>`).join("")}</div>${cells}</div>
    <div class="wlegend small" style="margin:10px 0 0"><span><i class="phk ev"></i>일정</span><span><i class="phk ms"></i>이정표</span><span><i class="phk due"></i>작업 마감(WBS)</span></div>`}
function phDayCard(d,win){const x=phDay(d),n=x.ms.length+x.ev.length+x.due.length;
  const task=t=>`<li><button type="button" class="linkbtn" onclick="hbTask(${t.id})">${esc(t.title)}</button><span class="small mute"><i class="sw s-${wState(t)[0]}"></i> ${wState(t)[1]} · ${esc(t.who||"담당자 없음")}</span></li>`;
  return `${win?"":`<h2>${mdKo(d)} (${wWd(d)})</h2>`}
    ${x.ms.length?`<h3>이정표</h3><ul class="phl">${x.ms.map(m=>`<li><b>${esc(m.title)}</b></li>`).join("")}</ul>`:""}
    ${x.ev.length?`<h3>일정</h3><ul class="phl">${x.ev.map(e=>`<li>${e.can_edit?`<button type="button" class="linkbtn" onclick="phEdit(${e.id})" title="고치기·지우기">${esc(e.title)}</button>`:`<b>${esc(e.title)}</b>`}<span class="small mute">${e.start!==e.end?`${mdKo(e.start)}~${mdKo(e.end)} · `:""}${esc(e.who)}</span>${e.note?`<span class="small" style="white-space:pre-wrap">${esc(e.note)}</span>`:""}</li>`).join("")}</ul>`:""}
    ${x.due.length?`<h3>마감</h3><ul class="phl">${x.due.map(task).join("")}</ul>`:""}
    ${n?"":`<p class="small mute" style="margin:0">이 날은 일정과 마감이 없습니다.</p>`}
    ${x.run.length?`<details style="margin-top:10px"><summary class="small">이 날 진행하는 작업 ${x.run.length}개</summary><ul class="phl">${x.run.map(task).join("")}</ul></details>`:""}`}
function phParts(o){const T=o.totals,bar=(name,done,total,plan,late,cls)=>{const pc=wPct(done,total),pl=wPct(plan,total);
    return `<li${cls?` class="${cls}"`:""}><div class="wp-h"><b>${esc(name)}</b><span class="small mute">${pc}% · ${done}/${total}</span></div>
      <div class="wmeter" role="img" aria-label="${esc(name)}: 완료 ${pc}%, 오늘까지 계획 ${pl}%"><i style="width:${pc}%"></i>${plan?`<b style="left:${pl}%"></b>`:""}</div>${late?`<div class="small">기한 지남 ${late}</div>`:""}</li>`};
  return `<div class="card" data-guide="phome-parts"><div class="row mhead"><h2>프로젝트 진행도</h2>${T.total?`<button class="btn sm" type="button" onclick="go('wbs')">일정관리(WBS)</button>`:""}</div>
    ${T.total?`<ul class="wparts">${bar("전체",T.done,T.total,T.plan_today,T.late,"all")}${o.parts.map(p=>bar(p.title,p.done,p.total,p.plan,p.late)).join("")}</ul>
      <div class="wlegend small" style="margin:8px 0 0"><span><i class="ln fill"></i>완료</span><span><i class="ln tick"></i>오늘까지 계획</span></div>`
    :`<p class="small mute" style="margin:0">작업이 생기면 파트별 진행도가 나타납니다. ${ME.is_pm?"WBS 를 가져오면 달력의 마감도 함께 채워집니다.":"리더가 WBS 를 가져오면 채워집니다."}</p>${ME.is_pm?`<button class="btn sm" type="button" style="margin-top:10px" onclick="wbsOpen()">WBS 가져오기</button>`:""}`}</div>`}
/* 날 고르기: 달력 표시와 오른쪽 칸만 바꾼다(다른 달의 날이면 그 달로) */
function phPick(d,focus){const win=()=>{if(!focus&&tab==="today")phDayOpen(d)};
  if(d.slice(0,7)!==PHM){PHM=d.slice(0,7);PHD=d;return render(true).then(()=>{phFocus(d);win()})}
  PHD=d;document.querySelectorAll(".phd").forEach(b=>{const on=b.dataset.d===d;b.classList.toggle("on",on);b.tabIndex=on?0:-1;b.parentElement.setAttribute("aria-selected",on)});
  const c=$("#phday");if(c)c.innerHTML=MB.on()?mbDay(d):phDayCard(d);if(focus)phFocus(d);win()}
/* 홈에서 날을 누르면: 그 날의 이정표·일정·마감을 창으로. 안의 작업·일정을 누르면 이 창은 닫고 그것을 연다 */
function phDayOpen(d){const m=guestModal(`${mdKo(d)} (${wWd(d)})`,`<div class="phdayb">${phDayCard(d,true)}</div>`,PHC.can_add?"+ 일정 추가":"",()=>{setTimeout(()=>phEdit(0));return true});
  m.querySelector("#gm_c").textContent="닫기";m.addEventListener("click",e=>{if(e.target.closest(".linkbtn"))m.close()},true)}
function phFocus(d){const b=document.querySelector(`.phd[data-d="${d}"]`);if(b)b.focus()}
function phMove(n){PHM=phShift(PHM,n);const t=tToday();PHD=t.slice(0,7)===PHM?t:phFirst(PHM);return render(true)}
function phToday(){const t=tToday();PHM=t.slice(0,7);PHD=t;return render(true)}
/* 달력 안에서 화살표로 날 옮기기(위아래 = 한 주) */
document.addEventListener("keydown",e=>{const b=e.target.closest&&e.target.closest(".phd");if(!b)return;
  const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];if(!n)return;e.preventDefault();phPick(wAdd(b.dataset.d,n),true)});
/* 일정 넣기·고치기 창 */
function phEdit(id){const e=id?PHC.events.find(x=>x.id===id):null;if(id&&!e)return;
  const m=guestModal(e?"일정 고치기":"일정 추가",`<div class="gform">
      <label for="ph_t">일정 이름</label><input type="text" id="ph_t" maxlength="80" value="${esc(e?e.title:"")}" placeholder="예) 중간 발표">
      <label for="ph_a">시작</label><input type="date" id="ph_a" value="${e?e.start:PHD}">
      <label for="ph_b">끝</label><input type="date" id="ph_b" value="${e?e.end:PHD}">
      <label for="ph_n">메모</label><textarea id="ph_n" rows="3" maxlength="1000" placeholder="장소·준비물 등(선택)">${esc(e?e.note:"")}</textarea></div>
    ${e?`<button class="btn sm danger quiet" type="button" id="ph_del" style="margin-top:10px">일정 지우기</button>`:""}`,e?"저장":"추가",async()=>{
      const body={title:$("#ph_t").value.trim(),start:$("#ph_a").value,end:$("#ph_b").value,note:$("#ph_n").value};
      if(!body.title){toast("일정 이름을 적어 주세요",true);$("#ph_t").focus();return false}
      if(!body.start){toast("시작하는 날을 골라 주세요",true);$("#ph_a").focus();return false}
      let ok=false;await guard(async()=>{await api(e?"PUT":"POST","/api/calendar/events"+(e?"/"+e.id:""),body);ok=true;toast(e?"일정을 고쳤습니다":"일정을 추가했습니다");
        PHM=body.start.slice(0,7);PHD=body.start;await render(true)});return ok});
  $("#ph_a").onchange=ev=>{const b=$("#ph_b");if(!b.value||b.value<ev.target.value)b.value=ev.target.value};
  const del=m.querySelector("#ph_del");if(del)del.onclick=async()=>{m.close();if(!await confirmBox(`'${e.title}' 일정을 지울까요?`,"지우기",true))return;
    await guard(async()=>{await api("DELETE","/api/calendar/events/"+e.id);toast("일정을 지웠습니다");render(true)})}}
