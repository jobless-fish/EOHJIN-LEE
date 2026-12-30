/* 홈의 공지사항·팀 자료실·업무 진행 상황(WBS 요약)과 워크스페이스의 [공지사항]·[자료실] 화면(왼쪽 목록·오른쪽 내용), 자료를 화면에서 보기(틀은 static/viewer.html·viewer.js). 서버는 hub/board.py.
   index.html 의 본 스크립트보다 먼저 읽힌다: 여기서는 함수만 만들고, api·esc·I·md 같은 도구는 불릴 때 본 스크립트 것을 쓴다. */
const HB_CATS=["기획·문서","발표","매뉴얼","데이터·모델","기타"];
const hbDay=ts=>{const d=new Date(ts*1000);return `${d.getMonth()+1}/${d.getDate()}`};
const hbSize=n=>n>=1048576?`${(n/1048576).toFixed(1)}MB`:`${Math.max(1,Math.round(n/1024))}KB`;
const hbPct=(a,b)=>b?Math.round(a/b*100):0;

/* ---------- 홈 카드 ---------- */
function hbPostRow(p,page){const fresh=Date.now()/1000-p.created_at<3*86400,on=page&&p.id===NOTICE_SEL;
  return `<button class="hb-row${on?" on":""}"${on?' aria-current="true"':""} onclick="${page?`noticeSel(${p.id})`:`hbPostOpen(${p.id})`}">${p.pinned?`<span class="badge">고정</span>`:""}<span class="t">${esc(p.title)}</span>${fresh?`<span class="badge ok">새 글</span>`:""}${hbReadTag(p)}<span class="d">${hbDay(p.created_at)}</span></button>`}
/* 공지 확인(전달률): 아직 안 누른 팀원에게는 [확인 필요], 리더에게는 확인 n/m */
function hbReadTag(p){if(ME.is_guest||!p.read_total)return "";
  if(!p.me_read)return `<span class="badge warn">확인 필요</span>`;
  return ME.is_pm?`<span class="badge${p.read_n>=p.read_total?" ok":""}" title="${p.unread&&p.unread.length?"아직: "+esc(p.unread.join(", ")):"모두 확인"}">확인 ${p.read_n}/${p.read_total}</span>`:""}
async function hbRead(id){await guard(async()=>{await api("POST",`/api/posts/${id}/read`);toast("확인했어요");render()})}
function hbItemRow(x,full,page){const act=page?`libSel(${x.id})`:`hbView(${x.id})`,on=page&&x.id===LIB_SEL;HB_ITEMS[x.id]=x;
  const sub=[x.category,x.kind==="link"?"링크":hbSize(x.size),full?x.member:""].filter(Boolean).join(" · ");
  return `<div class="hb-row${on?" on":""}"><span style="color:var(--accent)">${I(x.kind==="link"?"compass":"file-text","s")}</span><a class="t" href="#"${on?' aria-current="true"':""} title="${esc(x.filename||x.url)}" onclick="${act};return false">${esc(x.title)}</a><span class="d">${esc(sub)} · ${hbDay(x.created_at)}</span>${full&&x.kind!=="link"?`<button class="btn sm quiet" aria-label="${esc(x.title)} 내려받기" onclick="hbDown(${x.id})">내려받기</button>`:""}${full&&x.can_delete?`<button class="btn sm quiet" aria-label="${esc(x.title)} 지우기" onclick="hbDel(${x.id})">지우기</button>`:""}</div>`}
const HB_ITEMS={};
function hbAll(k){return go(k)}
function hbNotice(b){return `<div class="card"><div class="hb-h"><h3>공지사항</h3>${b.can_post?`<button class="btn sm" onclick="hbPostEdit()">공지 쓰기</button>`:""}${b.post_count?`<button class="btn sm quiet" onclick="hbAll('notice')">전체 ${b.post_count}</button>`:""}</div>
  <div class="hb-list" data-keep="notice">${b.posts.map(p=>hbPostRow(p)).join("")||`<p class="small mute" style="margin:0">${b.can_post?"아직 공지가 없습니다. [공지 쓰기]로 첫 공지를 올려 보세요.":"아직 공지가 없습니다."}</p>`}</div></div>`}
function hbLibrary(b){return `<div class="card"${ME.is_guest?"":` data-drop="library"`}><div class="hb-h"><h3>팀 자료실</h3>${ME.is_guest?"":`<button class="btn sm" onclick="hbAdd()">자료 올리기</button>`}${b.library_count?`<button class="btn sm quiet" onclick="hbAll('library')">전체 ${b.library_count}</button>`:""}</div>
  <div class="hb-list" data-keep="library">${b.library.map(x=>hbItemRow(x)).join("")||`<p class="small mute" style="margin:0">아직 자료가 없습니다. ${ME.is_guest?"":"파일이나 드라이브 링크를 올려 함께 쓰세요."}</p>`}</div></div>`}
/* 업무 진행 상황: [내 화면 | 팀 현황 | 팀원 현황] 옆에 전체 % 버튼, 누르면 아래에 펼침. 처음에는 늘 접혀 있고, 허브를 쓰는 동안에만 펼친 채로 둔다 */
let HBD=null,HBOPEN=false;
function hbProg(){if(!HBD)return "";const T=HBD.wbs.totals,pc=hbPct(T.done,T.total);
  return `<button type="button" class="btn hprog" id="hbprog" data-guide="home-wbs" aria-expanded="${HBOPEN}" aria-controls="hbprogp" onclick="hbProgToggle()">${I("chevron-right","s")}<span>업무 진행 상황</span><b>${T.total?pc+"%":"작업 없음"}</b>${T.total?`<span class="hb-bar" aria-hidden="true"><i style="width:${pc}%"></i></span>`:""}</button>
    <div class="hprogp" id="hbprogp"${HBOPEN?"":" hidden"}>${HBOPEN?hbWbs(HBD):""}</div>`}
function hbProgToggle(){HBOPEN=!HBOPEN;$("#hbprog").setAttribute("aria-expanded",HBOPEN);const p=$("#hbprogp");p.hidden=!HBOPEN;p.innerHTML=HBOPEN?hbWbs(HBD):"";fitSoon()}
function hbWbs(b){const w=b.wbs,T=w.totals,m=w.next_milestone;
  if(!T.total)return `<div class="card"><p class="small mute" style="margin:0">아직 작업이 없습니다. 리더가 WBS를 가져오면 여기에 진척이 보입니다.</p></div>`;
  const pc=hbPct(T.done,T.total),plan=hbPct(T.plan_today,T.total);
  const bad=(n,l)=>`<span class="pill ${n?"no":""}">${l} <b${n?` style="color:var(--danger)"`:""}>${n}</b></span>`;
  return `<div class="card"><div class="hb-w">
    <div><div class="small mute">전체 진척</div><div class="hb-bar" role="img" aria-label="전체 진척 ${pc}%, 오늘까지 계획 ${plan}%"><i style="width:${pc}%"></i>${T.scheduled?`<u style="left:${plan}%"></u>`:""}</div>
      <div class="small mute">완료 ${T.done} / 전체 ${T.total}${T.scheduled?` · 세로선은 오늘까지 계획 ${plan}%`:""}</div>
      <div style="margin-top:10px"><span class="pill">하는 중 <b>${T.doing}</b></span>${bad(T.late,"기한 지남")}${bad(T.blocked,"막힘")}</div>
      ${m?`<div class="small" style="margin-top:8px">다음 이정표 <b>${esc(m.title)}</b> · ${m.dday?`D-${m.dday}`:"오늘"}</div>`:""}
      <button class="btn sm" type="button" style="margin-top:12px" onclick="go('wbs')">일정관리(WBS) 열기</button></div>
    <div><div class="small mute" style="margin-bottom:6px">파트별 진척</div>${w.parts.map(p=>{const v=hbPct(p.done,p.total);return `<div class="hb-part"><span title="${esc(p.title)}">${esc(p.title)}</span><div class="hb-bar" role="img" aria-label="${esc(p.title)} ${v}%"><i style="width:${v}%"></i></div><span>${p.done}/${p.total}${p.late||p.blocked?` <b style="color:var(--danger)" title="기한 지남 ${p.late} · 막힘 ${p.blocked}">!</b>`:""}</span></div>`}).join("")}</div>
    <div><div class="small mute" style="margin-bottom:2px">다가오는 마감</div>${w.upcoming.map(t=>`<button class="hb-row" onclick="hbTask(${t.id})"><span class="t">${esc(t.title)}</span><span class="d">${esc(t.who||"담당자 없음")} · ${esc(dueTxt(t.due,w.today))}</span></button>`).join("")||`<p class="small mute" style="margin:6px 0 0">기한이 다가오는 작업이 없습니다.</p>`}</div></div></div>`}
/* 홈·달력에서 작업 자세히: 화면을 옮기지 않고 그 자리에서 연다 */
async function hbTask(id){await guard(async()=>{[TASKS,TMEM]=await Promise.all([api("GET","/api/tasks"),api("GET","/api/members")]);taskOpen(id)})}

/* ---------- [공지·자료실] 화면 ---------- */
/* ---------- [공지사항]·[자료실] 화면: 왼쪽 목록, 오른쪽 내용(자료는 오른쪽 칸 안에서 보기) ---------- */
let NOTICE_SEL=0,LIB_SEL=0,LIB_TOP=0;   // LIB_TOP: 자료 목록에서 보던 자리(자료를 골라 다시 그려도 그대로)
const hbNarrow=()=>matchMedia("(max-width:860px)").matches;
function noticeSel(id){NOTICE_SEL=id;render().then(()=>{if(hbNarrow()){const b=$("#nbody");if(b)b.scrollIntoView({block:"start"})}})}
function libSel(id){LIB_SEL=id;const l=document.querySelector('[data-guide="library-list"]');LIB_TOP=l?l.scrollTop:0;render().then(()=>{if(hbNarrow()){const b=$("#libview");if(b)b.scrollIntoView({block:"start"})}})}
async function vNotice(){const ps=await api("GET","/api/posts");
  if(!ps.some(p=>p.id===NOTICE_SEL))NOTICE_SEL=ps.length?ps[0].id:0;
  const p=NOTICE_SEL?await api("GET","/api/posts/"+NOTICE_SEL):null;
  const body=!p?`<p class="mute" style="margin:0">${ps.length?"왼쪽에서 공지를 고르세요.":ME.is_pm?"아직 공지가 없습니다. [공지 쓰기]로 첫 공지를 올려 보세요.":"아직 공지가 없습니다."}</p>`
    :`<h2 style="margin:0 0 4px;overflow-wrap:anywhere">${esc(p.title)}</h2><div class="small mute">${esc(p.author)} · ${fmt(p.created_at)}${p.updated_at>p.created_at?" · 고침":""}</div>
    <div class="nb-text">${p.body?md(p.body):`<p class="mute">내용 없음</p>`}</div>
    ${!ME.is_guest&&p.read_total?`<div class="small mute" style="margin:0 0 12px">확인 ${p.read_n}/${p.read_total}명${ME.is_pm&&p.unread&&p.unread.length?` · 아직: ${esc(p.unread.join(", "))}`:""}</div>`:""}
    <div class="row" style="justify-content:flex-end;gap:8px">${!ME.is_guest&&!p.me_read?`<button class="btn pri" onclick="hbRead(${p.id})">확인했어요</button>`:""}${ME.is_pm?`<button class="btn quiet" onclick="noticeDel(${p.id})">지우기</button><button class="btn" onclick="noticeEdit(${p.id})">고치기</button>`:""}</div>`;
  return `<div class="grid md2"><div class="card" data-guide="notice-list"><div class="hb-h"><h3>공지 <span class="small mute">${ps.length}</span></h3>${ME.is_pm?`<button class="btn sm pri" onclick="hbPostEdit()">공지 쓰기</button>`:""}</div>${ps.map(x=>hbPostRow(x,true)).join("")||`<p class="small mute" style="margin:0">아직 공지가 없습니다.</p>`}</div>
  <div class="card nbody" id="nbody" data-guide="notice-body" aria-live="polite">${body}</div></div>`}
async function noticeEdit(id){await guard(async()=>hbPostEdit(await api("GET","/api/posts/"+id)))}
async function noticeDel(id){const p=await api("GET","/api/posts/"+id);if(!await confirmBox(`'${p.title}' 공지를 지울까요? 되돌릴 수 없습니다.`,"지우기",true))return;
  await guard(async()=>{await api("DELETE","/api/posts/"+id);NOTICE_SEL=0;toast("공지를 지웠습니다");render()})}
async function vLibrary(){
  const lib=await api("GET","/api/library");lib.items.forEach(x=>HB_ITEMS[x.id]=x);
  if(!lib.items.some(x=>x.id===LIB_SEL))LIB_SEL=lib.items.length?lib.items[0].id:0;
  return `<div class="grid md2" data-fill${ME.is_guest?"":` data-drop="library"`}><div class="card" data-guide="library-list" data-nofit="wide"><div class="hb-h"><h3>자료 <span class="small mute">${lib.items.length} · ${hbSize(lib.used)} / ${hbSize(lib.max_total)}</span></h3>${ME.is_guest?"":`<button class="btn sm pri" onclick="hbAdd()">자료 올리기</button>`}</div>${ME.is_guest?"":`<p class="small mute dnd" style="margin:0 0 8px">파일을 이 화면에 끌어다 놓아도 올릴 수 있습니다.</p>`}${lib.items.map(x=>hbItemRow(x,true,true)).join("")||`<p class="small mute" style="margin:0">아직 자료가 없습니다.${ME.is_guest?"":" 파일이나 드라이브 링크를 올려 함께 쓰세요."}</p>`}</div>
  <div class="card libview" id="libview" data-guide="library-view" data-nofit>${LIB_SEL?"":`<p class="mute" style="margin:0">${lib.items.length?"왼쪽에서 자료를 고르세요.":"자료를 올리면 여기에서 바로 봅니다."}</p>`}</div></div>`}
vLibrary.after=()=>{const h=$("#libview"),l=document.querySelector('[data-guide="library-list"]');if(l&&LIB_TOP)l.scrollTop=LIB_TOP;LIB_TOP=0;if(LIB_SEL&&h&&HB_ITEMS[LIB_SEL])hbView(LIB_SEL,h)};

/* ---------- 창 ---------- */
/* outside: 바깥(어두운 곳)을 누르면 닫힘 — 읽기만 하는 창에만. 쓰는 창은 적던 글이 날아가지 않게 닫지 않는다 */
function hbModal(html,wide,outside){const back=document.activeElement,m=document.createElement("div");m.className="modal";
  m.innerHTML=`<div class="box hb-form" role="dialog" aria-modal="true" style="width:min(${wide?720:520}px,94vw)">${html}</div>`;document.body.appendChild(m);
  const key=e=>{if(e.key==="Escape"&&!document.querySelector(".modal #cbo"))close()};
  function close(){document.removeEventListener("keydown",key);m.remove();if(back&&back.focus)back.focus({preventScroll:true})}
  if(outside)m.addEventListener("mousedown",e=>{if(e.target===m)close()});
  document.addEventListener("keydown",key);const f=m.querySelector("input:not([type=file]),textarea,button");if(f)f.focus();
  return {m,close,q:s=>m.querySelector(s)}}
async function hbPostOpen(id){await guard(async()=>{const p=await api("GET","/api/posts/"+id);
  const w=hbModal(`<h2 style="margin:0 0 4px">${esc(p.title)}</h2><div class="small mute">${esc(p.author)} · ${fmt(p.created_at)}${p.updated_at>p.created_at?" · 고침":""}</div><div style="margin:14px 0;overflow-wrap:anywhere">${p.body?md(p.body):`<p class="mute">내용 없음</p>`}</div>
    ${!ME.is_guest&&p.read_total?`<div class="small mute" style="margin:-6px 0 12px">확인 ${p.read_n}/${p.read_total}명${ME.is_pm&&p.unread&&p.unread.length?` · 아직: ${esc(p.unread.join(", "))}`:""}</div>`:""}
    <div class="row" style="justify-content:flex-end;gap:8px">${!ME.is_guest&&!p.me_read?`<button class="btn pri" id="hbr">확인했어요</button>`:""}${ME.is_pm?`<button class="btn quiet" id="hbx">지우기</button><button class="btn" id="hbe">고치기</button>`:""}<button class="btn pri" id="hbc">닫기</button></div>`,true,true);
  w.q("#hbc").onclick=w.close;
  if(w.q("#hbr"))w.q("#hbr").onclick=()=>{w.close();hbRead(id)};
  if(ME.is_pm){w.q("#hbe").onclick=()=>{w.close();hbPostEdit(p)};
    w.q("#hbx").onclick=async()=>{if(!await confirmBox(`'${p.title}' 공지를 지울까요? 되돌릴 수 없습니다.`,"지우기",true))return;await guard(async()=>{await api("DELETE","/api/posts/"+id);w.close();toast("공지를 지웠습니다");render()})}}})}
function hbPostEdit(p){const w=hbModal(`<h2 style="margin:0">${p?"공지 고치기":"공지 쓰기"}</h2>
    <label for="hb_t">제목</label><input type="text" id="hb_t" maxlength="120" value="${esc(p?p.title:"")}">
    <label for="hb_b">내용 <span class="small mute">— # 제목, - 목록, **굵게** 를 쓸 수 있어요</span></label><textarea id="hb_b" maxlength="20000">${esc(p?p.body:"")}</textarea>
    <label class="row" style="gap:8px"><input type="checkbox" id="hb_p" style="width:auto" ${p&&p.pinned?"checked":""}> 맨 위에 고정</label>
    ${p?"":`<label class="row" style="gap:8px"><input type="checkbox" id="hb_n" style="width:auto"> 팀원에게 알리기 (허브 알림)</label><p class="small mute" style="margin:4px 0 0">디스코드 공지 채널이 연결돼 있으면 새 공지는 이 선택과 상관없이 그 채널에도 올라갑니다.</p>`}
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" id="hbc">취소</button><button class="btn pri" id="hbs">${p?"저장":"올리기"}</button></div>`,true);
  w.q("#hbc").onclick=w.close;
  w.q("#hbs").onclick=async e=>{const b=e.currentTarget;b.disabled=true;await guard(async()=>{const d={title:w.q("#hb_t").value,body:w.q("#hb_b").value,pinned:w.q("#hb_p").checked};
    let r;if(p)await api("PATCH","/api/posts/"+p.id,d);else r=await api("POST","/api/posts",{...d,notify:w.q("#hb_n").checked});w.close();toast(p?"공지를 고쳤습니다":r.discord?"공지를 올렸습니다. 디스코드 공지 채널에도 올라갑니다":"공지를 올렸습니다");render()});b.disabled=false}}
/* 자료 올리기: 고르거나 끌어다 놓은 파일을 목록에 모아 두고 [올리기]를 눌러야 올라간다. 못 올린 파일은 목록에 남아 다시 누를 수 있다 */
const HB_MAX=10485760;
function hbAdd(first){const w=hbModal(`<h2 style="margin:0">자료 올리기</h2><p class="small mute" style="margin:6px 0 12px">파일(하나에 10MB까지, 여러 개 가능)이나 링크를 올립니다. 비밀번호·키가 든 파일은 올리지 마세요.</p>
    <label class="dropbox" for="hb_f">${I("folder-open")}<b><span class="dnd">파일을 여기에 끌어다 놓거나 </span>눌러서 고르기</b><input type="file" id="hb_f" class="sr" aria-label="올릴 파일 고르기" multiple></label>
    <div id="hb_fl" aria-live="polite"></div>
    <label for="hb_u">또는 링크</label><input type="text" id="hb_u" placeholder="https://">
    <label for="hb_t">제목 <span class="small mute" id="hb_th">— 비우면 파일 이름</span></label><input type="text" id="hb_t" maxlength="120">
    <label for="hb_c">분류</label><select id="hb_c">${HB_CATS.map(c=>`<option>${c}</option>`).join("")}</select>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" id="hbc">취소</button><button class="btn pri" id="hbs">올리기</button></div>`);
  let files=[];const go1=w.q("#hbs"),inp=w.q("#hb_f");
  const draw=()=>{const many=files.length>1;w.q("#hb_t").disabled=many;w.q("#hb_th").textContent=many?"— 여러 개면 파일 이름이 제목이 됩니다":"— 비우면 파일 이름";
    w.q("#hb_fl").innerHTML=files.map((f,i)=>`<div class="dropfile"><span class="t">${esc(f.name)}</span><span class="d">${hbSize(f.size)}</span><button type="button" class="btn sm quiet" data-i="${i}" aria-label="${esc(f.name)} 빼기">빼기</button></div>`).join("");
    w.q("#hb_fl").querySelectorAll("button").forEach(b=>b.onclick=()=>{files.splice(+b.dataset.i,1);draw()})};
  const add=fs=>{const big=fs.filter(f=>f.size>HB_MAX);
    for(const f of fs)if(f.size<=HB_MAX&&!files.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))files.push(f);
    if(big.length)toast(`10MB를 넘어 뺐습니다: ${big.map(f=>f.name).join(", ")}. 큰 파일은 드라이브에 두고 링크로 올려 주세요`,true);draw()};
  inp.onchange=()=>{const fs=[...inp.files];inp.value="";add(fs)};
  if(Array.isArray(first))add(first);
  w.q("#hbc").onclick=w.close;
  go1.onclick=async()=>{const u=w.q("#hb_u").value.trim(),t=w.q("#hb_t").value.trim(),c=w.q("#hb_c").value,proj=PROJ;
    if(!files.length===!u)return toast("파일과 링크 중 하나만 넣어 주세요",true);
    const lock=on=>{go1.disabled=inp.disabled=on;w.q("#hb_fl").querySelectorAll("button").forEach(b=>b.disabled=on)};lock(true);
    let n=0;const all=files.length;
    await guard(async()=>{
      if(u){const r=await api("POST","/api/library/link",{title:t||u.slice(0,120),url:u,category:c});LIB_SEL=r.id;n=1}
      else while(files.length){const f=files[0];if(all>1)go1.textContent=`올리는 중 ${n+1}/${all}`;
        const r=await fetch("/api/library/file?"+new URLSearchParams({name:f.name,title:all>1?"":t,category:c}),{method:"POST",headers:{"X-Session":SESS,...(proj?{"X-Project":proj}:{}),"Content-Type":"application/octet-stream"},body:f});
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(`${all>1?f.name+": ":""}${typeof d.detail==="string"&&d.detail?d.detail:"올리지 못했습니다. 잠시 뒤 다시 해 주세요"}`);
        LIB_SEL=d.id;n++;files.shift()}
      w.close();toast(n>1?`자료 ${n}개를 올렸습니다`:"자료를 올렸습니다")});
    go1.textContent="올리기";lock(false);if(w.m.isConnected)draw();if(n)render()}}
DROP.on.library=hbAdd;
async function hbDown(id){await guard(async()=>{const r=await api("GET",`/api/library/${id}/download`,null,true),a=document.createElement("a");a.href=URL.createObjectURL(await r.blob());a.download=HB_ITEMS[id].filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)})}
/* ---------- 자료 보기 ---------- */
const HB_KIND={pdf:"pdf",docx:"docx",docm:"docx",xlsx:"sheet",xlsm:"sheet",xls:"sheet",xlsb:"sheet",ods:"sheet",csv:"sheet",tsv:"sheet",pptx:"pptx",ipynb:"ipynb",md:"html",markdown:"html"};
const HB_MEDIA={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",bmp:"image/bmp",svg:"image/svg+xml",mp4:"video/mp4",webm:"video/webm",mov:"video/mp4",mp3:"audio/mpeg",wav:"audio/wav",m4a:"audio/mp4",ogg:"audio/ogg"};
const HB_TEXT=/^(txt|log|json|jsonl|yml|yaml|toml|ini|cfg|conf|xml|html|htm|css|js|mjs|ts|tsx|jsx|py|sql|sh|bat|ps1|java|c|h|cpp|cs|go|rs|r|tex|srt|vtt|env|dockerfile|gitignore)$/;
function hbKind(name){const ext=(name.split(".").pop()||"").toLowerCase(),t=HB_MEDIA[ext];
  return {ext,type:t,kind:HB_KIND[ext]||(t?(t.startsWith("image/")?"img":t.split("/")[0]):HB_TEXT.test(ext)?"text":"")}}
/* 구글 문서·시트·슬라이드·드라이브 파일 링크는 구글의 미리보기 주소로 바꿔 허브 안에서 본다(그 파일을 볼 권한은 구글이 확인) */
function hbEmbed(url){let u;try{u=new URL(url)}catch(e){return ""}if(u.protocol!=="https:")return "";
  let m;if(u.hostname==="docs.google.com"&&(m=u.pathname.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{10,})/))&&m[2]!=="e")return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  if(u.hostname==="drive.google.com"){m=u.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/);const id=m?m[1]:u.pathname==="/open"?u.searchParams.get("id"):"";if(/^[\w-]{10,}$/.test(id||""))return `https://drive.google.com/file/d/${id}/preview`}
  return ""}
/* [전체화면]: 자료 칸(d)을 창 가득 펴고(.dvfull) 브라우저도 전체화면으로. 칸을 옮기면 틀이 새로 열리므로 그 자리에서 펴기만 한다(보던 자리 그대로).
   전체화면은 문서 전체에 걸어 알림·피드백 막대도 그 위에 보인다. 전체화면을 못 쓰는 브라우저(아이폰)는 창 가득까지만. Esc·버튼·뒤로 가기로 끝난다 */
function hbFull(d,b){if(hbFull.off)return hbFull.off();const box=d.firstChild,own=box.getAttribute("role");
  const off=()=>{if(hbFull.off!==off)return;hbFull.off=null;d.classList.remove("dvfull");b.textContent="전체화면";if(!own){box.removeAttribute("role");box.removeAttribute("aria-modal")}
    document.removeEventListener("fullscreenchange",fs);document.removeEventListener("keydown",key,true);removeEventListener("hashchange",off);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
  const fs=()=>{if(!document.fullscreenElement)off()},key=e=>{if(e.key!=="Escape"||e.target.closest&&e.target.closest("#qk,.modal"))return;e.stopImmediatePropagation();if(!FB.esc())off()};      // 구역 캡처·피드백 창이 떠 있으면 그것만 닫는다
  hbFull.off=off;d.classList.add("dvfull");b.textContent="전체화면 끝내기";if(!own){box.setAttribute("role","dialog");box.setAttribute("aria-modal","true")}
  document.addEventListener("fullscreenchange",fs);document.addEventListener("keydown",key,true);addEventListener("hashchange",off);
  const r=document.documentElement;if(r.requestFullscreen)r.requestFullscreen({navigationUI:"hide"}).then(()=>{if(hbFull.off!==off&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})},()=>{})}
async function hbView(id,host){const x=HB_ITEMS[id],link=x.kind==="link",src=link?hbEmbed(x.url):"",k=link?null:hbKind(x.filename);
  if(hbFull.off)hbFull.off();
  if(hbView.stop){hbView.stop();hbView.stop=null}
  if(link&&!src){if(!host)return hbLink(id);host.innerHTML=`<div class="dvin"><div class="dvbox"><div class="dvh"><h2>${esc(x.title)}</h2><button class="btn sm" onclick="hbLink(${id})">새 탭에서 열기</button></div><div class="dvmsg"><div>이 링크는 화면 안에서 미리 볼 수 없습니다. [새 탭에서 열기]로 여세요.</div><div class="small mute" style="overflow-wrap:anywhere">${esc(x.url)}</div></div></div></div>`;return}
  const back=document.activeElement,d=document.createElement("div");d.className=host?"dvin":"dv";
  d.innerHTML=`<div class="dvbox"${host?"":` role="dialog" aria-modal="true"`} aria-label="${esc(x.title)}"><div class="dvh"><h2 title="${esc(x.filename||x.url)}">${esc(x.title)}</h2>${link||k.kind?`<button class="btn sm" type="button" id="dvf">전체화면</button>`:""}<button class="btn sm" id="dvd">${link?"새 탭에서 열기":"내려받기"}</button>${host?"":`<button class="btn sm pri" id="dvc">닫기</button>`}</div><div class="dvmsg" role="status">여는 중…</div></div>`;
  if(host)host.replaceChildren(d);else document.body.appendChild(d);const box=d.firstChild;
  const close=()=>{if(hbFull.off)hbFull.off();removeEventListener("message",onmsg);document.removeEventListener("keydown",key);d.remove();if(!host&&back&&back.focus)back.focus({preventScroll:true})};
  if(host)hbView.stop=()=>removeEventListener("message",onmsg);
  const key=e=>{if(e.key==="Escape")close()};let frame=null,file=null;const fb=box.querySelector("#dvf");if(fb)fb.onclick=()=>hbFull(d,fb);
  const say=t=>{if(fb){if(hbFull.off)hbFull.off();fb.remove()}const m=box.querySelector(".dvmsg")||document.createElement("div");m.className="dvmsg";m.innerHTML=`<div>${esc(t)}</div>`;if(frame){frame.remove();frame=null}box.appendChild(m)};
  const onmsg=e=>{if(!d.isConnected){removeEventListener("message",onmsg);return}if(!frame||e.source!==frame.contentWindow||!e.data)return;const m=e.data.vh;
    if(m==="ready"&&file){const f=file;file=null;frame.contentWindow.postMessage(f,"*",[f.buf])}
    else if(m==="fail")say(`${e.data.why||"이 파일은 화면에서 열지 못했습니다"}. [내려받기]로 받아서 열어 주세요.`);
    else if(m==="filedrag")DROP.start();
    else if(m==="close"&&!FB.esc()){if(hbFull.off)hbFull.off();else if(!host)close()}};
  box.querySelector("#dvd").onclick=()=>link?hbLink(id):hbDown(id);
  if(!host){document.addEventListener("keydown",key);d.onclick=e=>{if(e.target===d)close()};box.querySelector("#dvc").onclick=close;box.querySelector("#dvc").focus()}
  const open=(url,sandbox)=>{frame=document.createElement("iframe");frame.title=x.title;if(sandbox)frame.setAttribute("sandbox",sandbox);frame.referrerPolicy="no-referrer";frame.src=url;box.querySelector(".dvmsg").remove();box.appendChild(frame)};
  if(link)return open(src,"");
  if(!k.kind)return say(/^(hwp|hwpx|doc|ppt)$/.test(k.ext)?`.${k.ext} 파일은 화면에서 볼 수 없습니다. PDF${k.ext==="doc"?"나 docx":k.ext==="ppt"?"나 pptx":""}로 저장해 올리면 바로 보입니다. 지금은 [내려받기]로 받아 주세요.`:"화면에서 볼 수 없는 형식입니다. [내려받기]로 받아 주세요.");
  try{const buf=await (await api("GET",`/api/library/${id}/download`,null,true)).arrayBuffer();if(!d.isConnected)return;
    file={kind:k.kind,ext:k.ext,type:k.type,buf,dark:getComputedStyle(document.documentElement).colorScheme==="dark"};
    if(k.kind==="html")file.html=md(new TextDecoder().decode(buf));
    addEventListener("message",onmsg);open("viewer.html","allow-scripts allow-popups allow-popups-to-escape-sandbox")}
  catch(e){say(e.message||"파일을 받지 못했습니다")}}
function hbLink(id){const u=HB_ITEMS[id].url;if(/^https?:\/\//i.test(u))window.open(u,"_blank","noopener,noreferrer")}
async function hbDel(id){const x=HB_ITEMS[id];if(!await confirmBox(`'${x.title}' 자료를 지울까요? 되돌릴 수 없습니다.`,"지우기",true))return;await guard(async()=>{await api("DELETE","/api/library/"+id);toast("자료를 지웠습니다");render()})}
