/* [개요]의 첫 두 보기. 처음 설정(주제·문제 정의·역할)이 끝나면 개요의 첫 화면이 된다.
   - 한눈에 보기: 주제·기간·다음 이정표와 목표·성공 지표, 파트와 담당, 산출물 마감
   - 구조와 범위: 구조, 꼭 보여 줄 시연, 팀이 정할 것, 데이터와 모델, 지킬 것과 하지 않을 것
   주제·목표·파트별 담당과 진척은 있는 자료(/api/project, /api/wbs/ops)에서 그대로 모으고,
   여기에만 있는 글(한 줄 소개·구조·시연 흐름·산출물 마감·팀이 정할 것·근거 자료)은 PUT /api/project/intro — 리더가 화면에서만 고친다.
   index.html 보다 먼저 읽힌다. */
let IN_P=null;
const inLines=s=>String(s||"").split("\n").map(x=>x.trim()).filter(Boolean);
/* 여러 줄이면 목록, 한 줄이면 문단 */
function inText(s){const l=inLines(s);return l.length>1?`<ul class="inl">${l.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:l.length?`<p>${esc(l[0])}</p>`:""}
const inCells=s=>s.split("|").map(x=>x.trim());
function inBlock(t,s){const b=inText(s);return b?`<h3>${t}</h3>${b}`:""}
/* 파트의 주 담당: 그 파트 작업을 가장 많이 맡은 사람(비슷하게 나눠 맡았으면 함께). 작업이 없으면 그 역할을 맡은 구성원 */
function inPeople(key,tasks,mem){const n={};tasks.forEach(t=>{if(t.role_key===key&&t.who)n[t.who]=(n[t.who]||0)+1});
  const top=Object.entries(n).sort((a,b)=>b[1]-a[1]);if(top.length)return top.filter(x=>x[1]*2>=top[0][1]).map(x=>x[0]);
  return mem.filter(m=>m.role_key===key).map(m=>m.name)}
function inDue(line,o){const [d,name,no]=inCells(line),ok=/^\d{4}-\d{2}-\d{2}$/.test(d),t=no?o.tasks.find(x=>x.wbs_id===no):null;
  return ok?{d,name:name||"",t,done:!!t&&t.status==="done"}:{d:"",name:inCells(line).join(" · "),t:null,done:false}}
function inPart(key){wbsRole=key;wbsWho="";go("wbs")}
const inHead=(t,btn)=>`<div class="row mhead"><h2>${t}</h2>${btn||""}</div>`;
const inEditBtn=()=>ME.is_pm?`<button class="btn sm" type="button" data-guide="intro-edit" onclick="introEdit()">개요 고치기</button>`:"";
const inStage=(p,k,t)=>MB.lim()?"":`<button class="btn sm" type="button" onclick="projView=${p.stages.findIndex(s=>s.key===k)};render()">${t}</button>`;
/* 한눈에 보기 */
async function introView(p){IN_P=p;
  const [o,ts,mem,rl]=await Promise.all([api("GET","/api/wbs/ops"),api("GET","/api/tasks"),api("GET","/api/members"),api("GET","/api/roles")]);
  WOPS=o;TASKS=ts;TMEM=mem;
  const it=p.intro,b=p.problem.body,td=p.topic_detail||{},T=o.totals,nm=o.next_milestone,today=o.today;
  const facts=[it.period?["기간",esc(it.period)]:null,
    nm?["다음 이정표",`${esc(nm.title)} <span class="mute">${mdKo(nm.date)} · <span style="white-space:nowrap">${nm.dday?`D-${nm.dday}`:"오늘"}</span></span>`]:null,
    T.total?["작업",`${T.done}/${T.total} 완료${T.late?` <span class="inlate">기한 지남 ${T.late}</span>`:""}`]:null,
    it.decide.length?["팀이 정할 것",`<button type="button" class="linkbtn" onclick="projView='scope';render()">${it.decide.length}개 보기</button>`]:null].filter(Boolean);
  const hero=`<div class="card inhero" data-guide="intro-card" data-nofit>
    <div class="inh"><div><h2>${esc(p.topic.title)}</h2><p>${esc(it.tagline||td.summary)}</p></div>${inEditBtn()}</div>
    ${facts.length?`<dl class="infacts">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`:""}</div>`;
  const goal=`<div class="card" data-guide="intro-goal">${inHead("목표와 성공 지표",inStage(p,"problem","문제 정의"))}${inLines(b.goal).map(x=>`<p>${esc(x)}</p>`).join("")}${inBlock("성공 지표",b.success)}${inBlock("사용자",b.users)}</div>`;
  const parts=rl.filter(r=>r.key!=="none").map(r=>({r,s:o.parts.find(x=>x.key===r.key),who:inPeople(r.key,o.tasks,mem)}));
  const part=parts.length?`<div class="card" data-guide="intro-parts">${inHead("파트와 담당",inStage(p,"roles","역할 나누기"))}<ul class="inparts">${parts.map(({r,s,who})=>`<li><button type="button" onclick="inPart('${esc(r.key)}')" title="${esc(r.desc||"")}"${s?"":" disabled"}>
      <b>${esc(r.title)}</b><span>${esc(who.join(", ")||"담당 없음")}</span><span class="n">${s?`${s.done}/${s.total}`:""}</span></button></li>`).join("")}</ul></div>`:"";
  const due=it.deliver.map(l=>inDue(l,o)).sort((x,y)=>x.done-y.done||(x.d||"9999").localeCompare(y.d||"9999"));
  const dl=due.length?`<div class="card" data-guide="intro-deliver">${inHead("산출물 마감",T.total?`<button class="btn sm" type="button" onclick="wbsRole='';wbsWho='';go('wbs')">일정관리(WBS)</button>`:"")}<ul class="indue">${due.map(x=>{const late=!!x.t&&!x.done&&!!x.d&&x.d<today,left=x.d?wGap(today,x.d):99;
      return `<li class="${x.done?"done":late?"late":left>=0&&left<=7?"soon":""}"><span class="when">${x.d?`${+x.d.slice(5,7)}/${+x.d.slice(8)}`:""}</span>${x.t?`<button type="button" class="linkbtn" onclick="taskOpen(${x.t.id})">${esc(x.name)}</button>`:`<b>${esc(x.name)}</b>`}
        <span class="st">${x.t?esc((x.done?"완료":late?"기한 지남":(WST[x.t.status]||["",""])[1])+(x.t.who?` · ${x.t.who}`:"")):""}</span></li>`}).join("")}</ul></div>`:"";
  return `${hero}<div class="ingrid" data-fitmin="210">${goal}${part}${dl}</div>`}
/* 구조와 범위 */
function introScope(p){IN_P=p;const it=p.intro,b=p.problem.body,td=p.topic_detail||{};
  const card=(g,head,body)=>body?`<div class="card" ${g}>${head}${body}</div>`:"";   // 빈 칸은 그리지 않는다
  const list=a=>a.length?`<ul class="inl">${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:"";
  return `<div class="card inhero" data-guide="intro-flow" data-nofit>${inHead("구조",inEditBtn())}
    ${it.flow.length?`<ol class="inflow" aria-label="데이터가 흐르는 순서">${it.flow.map(l=>{const [n,...d]=inCells(l);return `<li><b>${esc(n)}</b><span>${esc(d.join(" · "))}</span></li>`}).join("")}</ol>`:`<p class="small mute" style="margin:0">${ME.is_pm?"[개요 고치기]에서 데이터가 흐르는 순서대로 적으면 여기에 그려집니다.":"리더가 구조를 적으면 여기에 그려집니다."}</p>`}</div>
  <div class="ingrid two" data-fitmin="210">${card('data-guide="intro-demo"',inHead("꼭 끝까지 보여 줄 시연"),it.demo.length?`<ol class="insteps">${it.demo.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>`:"")}
    ${card('data-guide="intro-decide"',inHead(`팀이 정할 것 <span class="small mute">${it.decide.length}</span>`),list(it.decide))}
    ${card('data-guide="intro-data"',inHead("데이터와 모델",inStage(p,"topic","주제")),inBlock("모델",td.ml_idea)+inBlock("데이터",b.data||td.data_idea))}
    ${card('data-guide="intro-limits"',inHead("지킬 것과 하지 않을 것",inStage(p,"problem","문제 정의")),inBlock("지킬 것",b.constraints)+inBlock("하지 않을 것",b.out_of_scope)+inBlock("걱정되는 점",td.risk))}</div>
  ${it.sources.length?`<p class="small mute insrc">근거 자료: ${it.sources.map(esc).join(", ")}</p>`:""}`}
/* 개요 고치기(리더): 칸마다 한 줄에 하나씩 */
function introEdit(){const p=IN_P;if(!p)return;const it=p.intro;
  guestModal("개요 고치기",`<p class="small mute" style="margin:0 0 10px">주제·목표·성공 지표는 [단계별 설정]에서, 담당과 진척은 WBS 에서 그대로 가져옵니다.</p>
    <label for="in_tagline">한 줄 소개</label><input type="text" id="in_tagline" maxlength="300" value="${esc(it.tagline)}">
    <label for="in_period">기간</label><input type="text" id="in_period" maxlength="80" value="${esc(it.period)}" placeholder="예) 2026.12.29 ~ 2027.2.23 (9주)">
    ${p.intro_fields.map(f=>`<label for="in_${f.key}">${esc(f.label)}</label><textarea id="in_${f.key}" rows="${Math.min(8,Math.max(3,it[f.key].length+1))}" aria-describedby="inh_${f.key}">${esc(it[f.key].join("\n"))}</textarea><p class="small mute" id="inh_${f.key}" style="margin:4px 0 0">한 줄에 하나씩. ${esc(f.hint)}</p>`).join("")}`,
    "저장",async()=>{const body={tagline:$("#in_tagline").value,period:$("#in_period").value};
      p.intro_fields.forEach(f=>{body[f.key]=inLines($("#in_"+f.key).value)});
      const bad=body.deliver.find(l=>l.includes("|")&&!/^\d{4}-\d{2}-\d{2}$/.test(inCells(l)[0]));
      if(bad){toast(`산출물 마감의 날짜는 YYYY-MM-DD 로 적어 주세요: ${bad.slice(0,40)}`,true);$("#in_deliver").focus();return false}
      let ok=false;await guard(async()=>{await api("PUT","/api/project/intro",body);ok=true;toast("개요를 고쳤습니다");await render(true)});return ok},true)}
