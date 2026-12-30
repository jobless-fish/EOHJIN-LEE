/* 체험판의 가상 서버. 화면(app.html)이 /api/… 로 보내는 요청을 가로채 이 창 안에서 답한다. 밖으로 나가는 요청은 없다.
   - 자료: data.js(window.VH_TRIAL) = 더미 자료의 표(db)와 사람마다 미리 받아 둔 응답(get). 바뀐 표는 sessionStorage 에만 둔다.
   - 규칙(권한·알림·집계)은 허브 서버(hub/*.py)를 옮긴 것이다. 서버 규칙을 바꾸면 여기도 고친다 — tests/run_flow55.py 가 둘을 비교한다.
   - 외부 연동(디스코드 발송, GitHub 조회, 백업)과 서버 설정은 동작하지 않고 안내만 한다. */
(function(G){
"use strict";
const T=G.VH_TRIAL,KEY="vh_trial",NONE="none";
const PK={chat:"채팅 글 (디스코드로도 전달됨)",decision:"결정 기록",task:"할 일(작업 추가)",ailog:"AI 대화 피드백·모범 프롬프트"};
const ST={todo:"할 일",doing:"하는 중",review:"검토 요청",blocked:"막힘",done:"완료"};
const OFF="체험판에서는 제공하지 않는 기능입니다. 실제 허브에서는 서버와 연결되어 동작합니다.";
const AIOFF="체험판에서는 AI가 답변하지 않습니다. 실제 허브에서는 작업, 보고, 계약을 읽고 초안을 작성합니다. 이 화면 위의 [승인을 기다리는 AI 제안]에서 승인 절차를 확인할 수 있습니다.";
const clone=x=>JSON.parse(JSON.stringify(x));
const mem={};let S=null;
const box={get(k){try{return G.sessionStorage.getItem(k)}catch(e){return mem[k]||null}},set(k,v){try{G.sessionStorage.setItem(k,v)}catch(e){mem[k]=v}},del(k){delete mem[k];try{G.sessionStorage.removeItem(k)}catch(e){}}};
/* ---------- 시각: 자료를 담은 날 오후 3시에서 시작해 실제로 흐른 만큼 간다(그날을 넘기지 않음) ---------- */
const RealDate=G.Date,realNow=()=>RealDate.now();
function clock(){const s=S?S.t0:realNow();return Math.min(T.now*1000+(realNow()-s),T.now*1000+8.5*3600e3)}
const now=()=>clock()/1000;
function FakeDate(...a){if(!(this instanceof FakeDate))return new RealDate(clock()).toString();
  const d=a.length?new RealDate(...a):new RealDate(clock());Object.setPrototypeOf(d,FakeDate.prototype);return d}
FakeDate.prototype=Object.create(RealDate.prototype,{constructor:{value:FakeDate,writable:true}});
FakeDate.now=clock;FakeDate.parse=RealDate.parse;FakeDate.UTC=RealDate.UTC;
/* ---------- 자료 ---------- */
const one=(u,id)=>{const w=T.get[u];return w?(id in w?w[id]:w["*"]):undefined};
function fresh(){const d=clone(T.db),any=u=>clone(one(u,2)),vers=[],recs=[];
  const cons=any("/api/contracts").map(c=>{const x=any("/api/contracts/"+c.key);vers.push(...x.versions);d["names:"+c.key]=x.names;return {key:x.key,title:x.title,producers:x.producers,consumers:x.consumers,ord:x.ord}});
  Object.keys(T.get).forEach(u=>{const m=u.match(/^\/api\/records\/(\d+)$/);if(m){const v=Object.values(T.get[u]).find(x=>!x.__err);if(v)recs.push(clone(v))}});
  const ses={};Object.keys(T.get).forEach(u=>{const m=u.match(/^\/api\/ailog\/sessions\/(\d+)$/);if(m)ses[m[1]]=clone(one(u,1))});
  return Object.assign(d,{t0:realNow(),contracts:cons,versions:vers,records:recs,project:any("/api/project"),topics:any("/api/topics").topics,models:any("/api/models"),profiles:any("/api/data/profiles"),
    handoff:any("/api/handoff"),ailog:ses,aimodels:any("/api/ailog/models").items,milestones:any("/api/wbs/ops").milestones,title:any("/api/projects").projects[0].title,serving:any("/api/serving"),blobs:{},touched:{}})}
function load(){try{S=JSON.parse(box.get(KEY)||"null")}catch(e){S=null}if(!S||!S.t0){S=fresh();save()}}
function save(){try{box.set(KEY,JSON.stringify(S))}catch(e){const b=S.blobs;S.blobs={};try{box.set(KEY,JSON.stringify(S))}catch(e2){}S.blobs=b}}
const fail=(code,detail)=>{throw {code,detail}};
const next=a=>a.reduce((m,x)=>Math.max(m,x.id),0)+1;
const who=id=>S.members.find(m=>m.id===id),name=id=>(who(id)||{}).name||"";
const team=()=>S.members.filter(m=>!m.is_guest),leads=()=>team().filter(m=>m.is_pm).map(m=>m.id);
const role=k=>(S.roles.find(r=>r.key===k)||{}).title||(k===NONE||!k?"":k);
const add=(iso,n)=>{const d=new RealDate(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const gap=(a,b)=>Math.round((RealDate.parse(b+"T00:00:00Z")-RealDate.parse(a+"T00:00:00Z"))/864e5);
const dayOf=ts=>new RealDate(ts*1000+9*3600e3).toISOString().slice(0,10);
const stamp=ts=>new RealDate(ts*1000+9*3600e3).toISOString().slice(5,16).replace("T"," ");
const today=()=>dayOf(now());
const log=(me,kind,text)=>S.activity.push({id:next(S.activity),ts:now(),member_id:me.id,kind,text});
const notify=(ids,kind,text,ref)=>{const t=[...new Set(ids)].filter(Boolean);t.forEach(i=>S.notices.push({id:next(S.notices),member_id:i,ts:now(),kind,text,ref:ref||"",is_read:0}));return t.length};
const lead=me=>me.is_pm||fail(403,"프로젝트 리더만 할 수 있습니다"),admin=me=>me.is_admin||fail(403,"허브 관리자만 할 수 있습니다");
const cut=(s,n)=>(s||"").trim().slice(0,n);
const titled=s=>{s=(s||"").split(/\s+/).filter(Boolean).join(" ");if(!s)fail(400,"제목을 적어 주세요");if(s.length>120)fail(400,"제목은 120자까지 쓸 수 있습니다");return s};
/* ---------- 작업·일정(hub/wbs.py ops) ---------- */
const NOSTART="9999";
function idKey(s){return (s||"").split(/[.\-]/).map(x=>/^\d+$/.test(x)?[0,+x]:[1,x])}
function cmpKey(a,b){a=idKey(a);b=idKey(b);for(let i=0;i<Math.max(a.length,b.length);i++){if(!a[i])return -1;if(!b[i])return 1;if(a[i][0]!==b[i][0])return a[i][0]-b[i][0];if(a[i][1]!==b[i][1])return a[i][1]<b[i][1]?-1:1}return 0}
function ops(q){q=q||{};const t0=today(),byW={},ord=k=>{const r=S.roles.find(x=>x.key===k);return r?r.ord:999},rt=k=>role(k)||"파트 없음";
  S.tasks.forEach(t=>{if(t.wbs_id)byW[t.wbs_id]=t});
  const roles={},people={};S.tasks.forEach(t=>{const k=t.role_key||NONE;roles[k]={key:k,title:rt(k),ord:ord(k)};if(t.assignee_id)people[t.assignee_id]=name(t.assignee_id)});
  const soon=add(t0,6),rows=S.tasks.filter(t=>(!q.role||(t.role_key||NONE)===q.role)&&(!q.who||String(t.assignee_id||0)===q.who));
  const tasks=rows.map(r=>{const due=r.due||"";let start=r.start||due;if(start&&due&&start>due)start=due;const done=r.status==="done",k=r.role_key||NONE;
    return {id:r.id,wbs_id:r.wbs_id||"",title:r.title,role_key:k,role_title:rt(k),assignee_id:r.assignee_id||null,who:name(r.assignee_id)||r.who_raw||"",status:r.status,start,due,deps:r.deps||"",day:r.day||"",blocked_reason:r.blocked_reason||"",
      late:!!(due&&!done&&due<t0),wait:(r.deps||"").split(",").map(x=>x.trim()).filter(d=>d&&byW[d]&&byW[d].status!=="done"),done_day:done?dayOf(r.done_at||r.updated_at||r.created_at||0):""}});
  tasks.sort((a,b)=>ord(a.role_key)-ord(b.role_key)||(a.role_key<b.role_key?-1:a.role_key>b.role_key?1:0)||(!a.wbs_id-!b.wbs_id)||cmpKey(a.wbs_id,b.wbs_id)||((a.due||NOSTART)<(b.due||NOSTART)?-1:(a.due||NOSTART)>(b.due||NOSTART)?1:0)||a.id-b.id);
  const sched=tasks.filter(t=>t.due),ms=S.milestones.slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0),n=(f,a)=>(a||tasks).filter(f).length;
  const span=[...sched.map(t=>t.start),...sched.map(t=>t.due),...ms.map(m=>m.date),t0].sort(),r0=span[0],r1=span[span.length-1],days=Array.from({length:gap(r0,r1)+1},(_,i)=>add(r0,i));
  const curve=days.map(d=>({date:d,plan:n(t=>t.due<=d,sched),actual:d<=t0?n(t=>t.done_day&&t.done_day<=d,sched):null})),open=tasks.filter(t=>t.status!=="done"),mid=t=>t.status==="doing"||t.status==="review";
  const totals={total:tasks.length,scheduled:sched.length,unscheduled:n(t=>!t.due,open),done:n(t=>t.status==="done"),doing:n(mid),review:n(t=>t.status==="review"),todo:n(t=>t.status==="todo"),blocked:n(t=>t.status==="blocked"),late:n(t=>t.late),
    due_week:n(t=>t.due&&t0<=t.due&&t.due<=soon,open),unassigned:n(t=>!t.assignee_id,open),plan_today:n(t=>t.due<t0,sched),done_sched:n(t=>t.status==="done",sched)};
  const parts=[...new Set(tasks.map(t=>t.role_key))].map(k=>{const ts=tasks.filter(t=>t.role_key===k);return {key:k,title:rt(k),total:ts.length,done:n(t=>t.status==="done",ts),doing:n(mid,ts),blocked:n(t=>t.status==="blocked",ts),late:n(t=>t.late,ts),plan:n(t=>t.due&&t.due<t0,ts)}});
  const ld=Array.from({length:14},(_,i)=>add(t0,i)),busy=(t,d)=>t.status!=="done"&&!!t.due&&t.start<=d&&(d<=t.due||(t.late&&d===t0));
  const load=[...new Set(open.filter(t=>t.due).map(t=>t.assignee_id))].map(a=>{const ts=open.filter(t=>t.assignee_id===a&&t.due);return {id:a||0,name:a?name(a)||"?":"담당자 없음",cells:ld.map(d=>n(t=>busy(t,d),ts)),open:ts.length,late:n(t=>t.late,ts)}});
  load.sort((a,b)=>(a.id===0)-(b.id===0)||Math.max(...b.cells)-Math.max(...a.cells)||b.open-a.open||(a.name<b.name?-1:1));
  const risks=[],seen=new Set(),put=(t,kind,text)=>{if(!seen.has(t.id)){seen.add(t.id);risks.push({id:t.id,wbs_id:t.wbs_id,title:t.title,who:t.who,role_title:t.role_title,due:t.due,kind,text})}},byDue=(a,b)=>a.due<b.due?-1:a.due>b.due?1:0;
  open.filter(t=>t.status==="blocked").forEach(t=>put(t,"blocked","막힘"+(t.blocked_reason?": "+t.blocked_reason:"")));
  open.filter(t=>t.late).sort(byDue).forEach(t=>put(t,"late",`기한 ${gap(t.due,t0)}일 지남`));
  open.filter(t=>t.status==="todo"&&t.wait.length&&t.start&&t.start<=t0).forEach(t=>put(t,"wait",`선행 작업 ${t.wait.join(", ")} 완료 대기`));
  open.filter(t=>t.status==="todo"&&t.due&&t0<=t.due&&t.due<=add(t0,2)).sort(byDue).forEach(t=>put(t,"soon",`마감이 ${["오늘","내일","모레"][gap(t0,t.due)]}인데 아직 시작 전`));
  open.filter(t=>!t.assignee_id&&t.due&&t.due<=soon).forEach(t=>put(t,"unassigned","담당자 없음"));
  const nx=ms.find(m=>m.date>=t0);
  return {today:t0,range:{start:r0,end:r1,days:days.length},milestones:ms,next_milestone:nx?{...nx,dday:gap(t0,nx.date)}:null,totals,curve,parts,load:{days:ld,people:load},risks:risks.slice(0,40),tasks,
    filters:{roles:Object.values(roles).sort((a,b)=>a.ord-b.ord||(a.key<b.key?-1:1)),people:Object.entries(people).map(([i,x])=>({id:+i,name:x})).sort((a,b)=>a.name<b.name?-1:1)}}}
const talk=ch=>S.chat.filter(m=>m.channel===ch);
const taskOut=t=>({...t,comments:talk("task:"+t.id).filter(m=>m.source!=="system").length});
/* ---------- 공지·자료 ---------- */
const postOrder=()=>S.posts.slice().sort((a,b)=>b.pinned-a.pinned||b.created_at-a.created_at||b.id-a.id);
function reads(me,p,d){const got=S.post_reads.filter(r=>r.post_id===p.id).map(r=>r.member_id),want=team().map(m=>m.id).filter(i=>i!==p.author_id);
  d.pinned=!!p.pinned;d.author=name(p.author_id);d.read_n=want.filter(i=>got.includes(i)).length;d.read_total=want.length;d.me_read=got.includes(me.id)||me.id===p.author_id;if(me.is_pm&&!me.is_guest)d.unread=want.filter(i=>!got.includes(i)).map(name);return d}
const postRow=(me,p)=>{const {body,...d}=p;return reads(me,p,{...d})};
const libRow=(me,x)=>({...x,member:name(x.member_id),can_delete:!!me.is_pm||x.member_id===me.id});
/* ---------- 계약 ---------- */
const con=k=>S.contracts.find(c=>c.key===k)||fail(404,"없는 계약입니다"),vers=k=>S.versions.filter(v=>v.contract_key===k).sort((a,b)=>a.version-b.version),pub=k=>vers(k).filter(v=>v.status==="published").pop();
const rel=c=>[...new Set([...c.producers,...c.consumers])],acked=(k,v,i)=>S.acks.some(a=>a.contract_key===k&&a.version===v&&a.member_id===i);
function conf(c){const v=pub(c.key).version,miss=[];let n=0;rel(c).forEach(r=>team().filter(m=>m.role_key===r).forEach(m=>{n++;if(!acked(c.key,v,m.id))miss.push(`${m.name}(${role(r).split(". ").pop()})`)}));return {ok:!miss.length,missing:miss,version:v,total:n,done:n-miss.length}}
function conRow(me,c){const f=conf(c),v=pub(c.key);return {...c,latest_version:v.version,has_schema:!!v.schema_json,pending:vers(c.key).filter(x=>x.status==="pending").map(x=>({version:x.version,summary:x.summary,author_id:x.author_id})),confirmed:f.ok,unconfirmed:f.missing,ack_total:f.total,ack_done:f.done,acked_by_me:acked(c.key,v.version,me.id),mine:rel(c).includes(me.role_key)}}
function conOut(k){const c=con(k),v=pub(k);return {...c,latest_version:v.version,confirmation:conf(c),acked_by:S.acks.filter(a=>a.contract_key===k&&a.version===v.version).map(a=>name(a.member_id)),
  versions:vers(k).map(x=>{const {impact,...y}=x;return {...y,author:name(x.author_id),approved_by_name:name(x.approved_by),...(x.status==="pending"&&impact?{impact}:{})}}),names:S["names:"+k]||{}}}
function matrix(){const ms=team(),rows=S.contracts.map(c=>{const v=pub(c.key).version,cells={};ms.forEach(m=>{const got=Math.max(0,...S.acks.filter(a=>a.contract_key===c.key&&a.member_id===m.id).map(a=>a.version));cells[m.id]=!rel(c).includes(m.role_key)?"":got===v?"ok":got?"old":"need"});
    const r=Object.values(cells).filter(Boolean);return {key:c.key,title:c.title,version:v,cells,ok:r.filter(x=>x==="ok").length,total:r.length}}),need={};
  ms.forEach(m=>{const t=rows.filter(r=>["need","old"].includes(r.cells[m.id])).map(r=>r.title);if(t.length)need[m.id]=t});
  return {members:ms.filter(m=>rows.some(r=>r.cells[m.id])).map(m=>({id:m.id,name:m.name,role:(m.role_key===NONE?"담당 단계 없음(기타)":role(m.role_key)).split(". ").pop()})),rows,need}}
function diff(a,b,label){if(a===b)return "";a=(a||"").split("\n");b=(b||"").split("\n");let i=0,j=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;while(j<a.length-i&&j<b.length-i&&a[a.length-1-j]===b[b.length-1-j])j++;
  return [`--- ${label} (이전)`,`+++ ${label} (이후)`,`@@ -${i+1},${a.length-i-j} +${i+1},${b.length-i-j} @@`,...a.slice(Math.max(0,i-2),i).map(x=>" "+x),...a.slice(i,a.length-j).map(x=>"-"+x),...b.slice(i,b.length-j).map(x=>"+"+x),...(j?a.slice(a.length-j,a.length-j+2).map(x=>" "+x):[])].join("\n")}
/* ---------- 채팅 ---------- */
function label(ch){if(ch==="general")return "팀 공용방";const i=ch.indexOf(":"),k=ch.slice(0,i),a=ch.slice(i+1);
  if(k==="room"){const r=S.rooms.find(x=>x.id===+a&&!x.archived);return r&&r.name}
  if(k==="contract"){const c=S.contracts.find(x=>x.key===a);return c&&"계약 · "+c.title}
  if(k==="topic"){const t=S.topics.find(x=>x.id===+a);return t&&"주제 후보 · "+t.title}
  if(k==="task"){const t=S.tasks.find(x=>x.id===+a);return t&&`작업 #${t.id} · ${t.title}`}return null}
const readOf=(me,ch)=>(S.reads.find(r=>r.member_id===me.id&&r.channel===ch)||{}).last_id||0,lastOf=ch=>talk(ch).reduce((m,x)=>Math.max(m,x.id),0);
function setRead(me,ch,id,force){const r=S.reads.find(x=>x.member_id===me.id&&x.channel===ch);if(r)r.last_id=force?id:Math.max(r.last_id,id);else S.reads.push({member_id:me.id,channel:ch,last_id:id})}
function channels(me){const l=["general",...S.rooms.filter(r=>!r.archived).map(r=>"room:"+r.id),...S.contracts.map(c=>"contract:"+c.key),...S.topics.filter(t=>t.status!=="dropped").map(t=>t.id).sort((a,b)=>a-b).map(i=>"topic:"+i),...S.tasks.filter(t=>t.status!=="done").map(t=>"task:"+t.id)];
  S.chat.forEach(m=>{if(m.channel.startsWith("task:")&&!l.includes(m.channel))l.push(m.channel)});
  return l.filter(label).map(ch=>{const last=lastOf(ch),rd=readOf(me,ch),room=ch.startsWith("room:"),d={channel:ch,label:label(ch),last_id:last,unread:me.is_guest?0:talk(ch).filter(m=>m.id>rd&&m.member_id!==me.id).length,empty:!last,read_id:rd,group:room||ch==="general"?"room":"work"};
    if(room){const r=S.rooms.find(x=>x.id===+ch.slice(5));d.description=r.description||"";d.can_archive=r.created_by===me.id||!!me.is_pm}return d})}
function say(me,ch,text,source){text=(text||"").trim();if(!text)fail(400,"내용이 비었습니다");if(text.length>4000)fail(400,"너무 깁니다 (4000자 이내)");const lb=label(ch);if(!lb)fail(404,"없는 채팅방입니다");
  const id=next(S.chat);S.chat.push({id,ts:now(),channel:ch,member_id:me.id,text,source:source||"web",ext_id:null});const end="(?![\\w가-힣])",hit=new Set();
  if(new RegExp("@(전체|all)"+end).test(text))team().forEach(m=>hit.add(m.id));if(new RegExp("@(PM|pm|리더)"+end).test(text))leads().forEach(i=>hit.add(i));
  team().forEach(m=>{if(new RegExp("@"+m.name+end).test(text))hit.add(m.id)});hit.delete(me.id);
  const n=notify([...hit],"mention",`${me.name}님이 [${lb}] 채팅에서 불렀습니다: ${text.slice(0,120)}`,"chat:"+ch);setRead(me,ch,id,true);return {ok:true,id,notified:n}}
function decide(me,title,body){title=(title||"").trim();if(!title)fail(400,"제목이 비었습니다");S.decisions.push({id:next(S.decisions),ts:now(),member_id:me.id,title,body:body||""});return {ok:true}}
/* ---------- 현황 ---------- */
const reps=d=>S.reports.filter(r=>r.date===d);
function overview(me){const t=today(),fin=reps(t).filter(r=>r.status==="final").map(r=>r.member_id),dr=reps(t).filter(r=>r.status==="draft").map(r=>r.member_id),base=one("/api/overview",me.id),tk={};Object.keys(ST).forEach(k=>tk[k]=S.tasks.filter(x=>x.status===k).length);
  return {today:t,members:team().map(m=>({id:m.id,name:m.name,role_key:m.role_key,role_label:m.role_label,ai_tool:m.ai_tool,reported_today:fin.includes(m.id),draft_today:dr.includes(m.id)&&!fin.includes(m.id)})),tasks:tk,
    blocked:S.tasks.filter(x=>x.status==="blocked").map(x=>({id:x.id,role_key:x.role_key,title:x.title,blocked_reason:x.blocked_reason})),pending:S.versions.filter(v=>v.status==="pending").map(v=>({contract_key:v.contract_key,version:v.version,summary:v.summary,author_id:v.author_id,author:name(v.author_id)})),
    unconfirmed:S.contracts.map(c=>[c,conf(c)]).filter(x=>!x[1].ok).map(([c,f])=>({key:c.key,title:c.title,version:f.version,missing:f.missing})),check:base.check,unread:S.notices.filter(x=>x.member_id===me.id&&!x.is_read).length,
    activity:S.activity.slice(-15).reverse().map(a=>({...a,member:name(a.member_id)})),handoff:{done:S.handoff.filter(h=>h.done).length,total:S.handoff.length}}}
function dashboard(me){const base=clone(one("/api/dashboard",me.id)),t=today(),days=Array.from({length:7},(_,i)=>add(t,i-6)),ms=team(),n=Math.max(1,ms.length),wd=(new RealDate(t+"T00:00:00Z").getUTCDay()+6)%7,w0=RealDate.parse(add(t,-wd)+"T00:00:00+09:00")/1000;
  base.trend=days.map(d=>({date:d,final:reps(d).filter(r=>r.status==="final").length,draft:reps(d).filter(r=>r.status==="draft").length,total:ms.length}));
  const last={};S.activity.forEach(a=>last[a.member_id]=Math.max(last[a.member_id]||0,a.ts));
  base.members=ms.map((m,i)=>{const mine=S.tasks.filter(x=>x.assignee_id===m.id),r=S.reports.filter(x=>x.member_id===m.id&&x.date>=days[0]),td=r.filter(x=>x.date===t);return {id:m.id,name:m.name,role:(m.role_label||"").trim()||(m.role_key===NONE?"—":role(m.role_key)),ai_connected:!!m.ai_seen_at,ai_seen_at:m.ai_seen_at||0,
    report_today:td.some(x=>x.status==="final")?"final":td.length?"draft":"",reports_7d:r.filter(x=>x.status==="final").length,tasks_open:mine.filter(x=>x.status!=="done").length,tasks_done_week:mine.filter(x=>x.status==="done"&&(x.updated_at||0)>=w0).length,last_activity:last[m.id]||0}});
  const c={};["todo","doing","review","blocked","done"].forEach(k=>c[k]=S.tasks.filter(x=>x.status===k).length);const tot=S.tasks.length,ft=base.trend[6].final,py=x=>{const f=Math.floor(x),d=x-f;return d===.5?(f%2?f+1:f):Math.round(x)};
  Object.assign(base.kpi,{members:ms.length,report_today:ft,report_rate_today:py(ft/n*100),report_rate_7d:py(base.trend.reduce((s,d)=>s+d.final,0)/(n*7)*100),ai_connected:ms.filter(m=>m.ai_seen_at).length,tasks:{...c,total:tot,done_rate:tot?py(c.done/tot*100):0},contracts:{confirmed:S.contracts.filter(x=>conf(x).ok).length,total:S.contracts.length},
    records_waiting:S.records.filter(r=>r.status==="submitted").length,records_total:S.records.filter(r=>r.status==="approved").length});
  const byU=(a,b)=>b.updated_at-a.updated_at;base.blocked=S.tasks.filter(x=>x.status==="blocked").map(x=>({title:x.title,reason:x.blocked_reason}));base.waiting=S.records.filter(r=>r.status==="submitted").sort((a,b)=>a.submitted_at-b.submitted_at).map(recRow);
  base.recent=S.records.filter(r=>r.status!=="draft").sort(byU).slice(0,6).map(recRow);base.mine_open=S.records.filter(r=>r.author_id===me.id&&["draft","rejected"].includes(r.status)).sort(byU).slice(0,6).map(recRow);return base}
function digest(d){const b=clone(one("/api/digest",1)),fin=reps(d).filter(r=>r.status==="final"),ms=team(),miss=ms.filter(m=>!fin.some(r=>r.member_id===m.id)).map(m=>m.name);if(d===today()&&!S.touched.reports)return b;
  const line=(k,v)=>(v||"").trim()?`  - ${k}: ${v.trim().split("\n").join(" / ")}`:"",blocked=S.tasks.filter(t=>t.status==="blocked");
  const rs=S.roles.map(r=>({role:r.key,title:r.title,reports:fin.filter(x=>(who(x.member_id)||{}).role_key===r.key).map(x=>({...x,member:name(x.member_id)}))}));
  b.date=d;b.submitted=fin.length;b.missing=miss;b.blocked=blocked.length;b.roles=rs;
  b.markdown=[`# 일일 보고 취합 — ${d}`,"","## 한눈에",`- 보고 제출: ${fin.length}/${ms.length}명${miss.length?` (미제출: ${miss.join(", ")})`:""}`,`- 막힌 작업: ${blocked.length}건${blocked.length?" — "+blocked.map(t=>`${t.title}(${t.blocked_reason})`).join(", "):""}`,"","## 역할별 보고",
    ...rs.flatMap(r=>[`### ${r.title}`,...(r.reports.length?r.reports.flatMap(x=>[`- **${x.member}** · AI: ${x.ai_tool||"-"}`,line("한 일",x.done),line("바꾼 것",x.changes),line("막힌 점",x.blockers),line("다음 할 일",x.next)].filter(Boolean)):["- (보고 없음)"]),""])].join("\n");return b}
/* 파트별 점수표(hub/scorecard.py): 샘플과 이름 표준은 담아 둔 값, 나머지는 지금 표에서 다시 센다 */
function scorecard(me){const b=clone(one("/api/scorecard",me.id)),t=today(),fin=reps(t).filter(r=>r.status==="final").map(r=>r.member_id);
  b.parts.forEach(p=>{const own=team().filter(m=>m.role_key===p.key),ids=own.map(m=>m.id),rs=S.contracts.filter(c=>rel(c).includes(p.key)),miss=own.map(m=>[m.name,rs.filter(c=>!acked(c.key,pub(c.key).version,m.id)).length]).filter(x=>x[1]),n=miss.reduce((s,x)=>s+x[1],0);
    const ts=S.tasks.filter(x=>x.role_key===p.key||ids.includes(x.assignee_id)),nb=ts.filter(x=>x.status==="blocked").length,nl=ts.filter(x=>x.status!=="done"&&x.due&&x.due<t).length,left=own.filter(m=>!fin.includes(m.id)).map(m=>m.name);
    const put=(k,state,detail,short,tab,target,at)=>{const i=p.items.find(x=>x.key===k);Object.assign(i,{state,detail,short:state==="fail"?short:"",tab:state==="na"?"":tab,target:state==="na"?"":target,at:state==="na"?"":at})};
    p.owners=own.map(m=>m.name);put("owner",own.length?"pass":"fail",own.length?p.owners.join(", "):"아직 아무도 안 맡았어요","없음","project","role-list","project/roles");
    if(!rs.length)put("contracts","na","관련 계약 없음");else if(!own.length)put("contracts","na",`관련 계약 ${rs.length}개 · 담당자가 생기면 셉니다`);
    else put("contracts",n?"fail":"pass",n?`관련 ${rs.length}개 중 안 읽음: ${miss.map(x=>`${x[0]} ${x[1]}개`).join(" · ")}`:`관련 계약 ${rs.length}개 모두 읽음`,n+"개 안 읽음","contracts","contract-matrix","contracts");
    if(!ts.length){put("blocked","na","작업 없음");put("late","na","작업 없음")}
    else{put("blocked",nb?"fail":"pass",nb?`막힌 작업 ${nb}개`:"막힌 작업 없음",nb+"개 막힘","tasks","task-view","tasks");put("late",nl?"fail":"pass",nl?`기한 지난 작업 ${nl}개`:"기한 지난 작업 없음",nl+"개 지남","tasks","task-view","tasks")}
    if(!own.length)put("report","na","담당자 없음");else put("report",left.length?"fail":"pass",left.length?"안 씀: "+left.join(", "):"담당자 모두 확정",own.length>1?left.length+"명 안 씀":"안 씀","report","report-team","report/team");
    const on=p.items.filter(i=>i.state!=="na");p.passed=on.filter(i=>i.state==="pass").length;p.total=on.length;p.level=!on.length?"none":p.passed===on.length?"good":p.passed/on.length>=.6?"ok":"bad";p.tasks={done:ts.filter(x=>x.status==="done").length,total:ts.length}});return b}
/* ---------- 기록 ---------- */
const RST={draft:"작성 중",submitted:"검토 요청",approved:"확정",rejected:"반려"};
function recRow(r){const {data,form,versions,log:l,...d}=r;return {...d,author:name(r.author_id)}}
const rec=(id,me)=>{const r=S.records.find(x=>x.id===+id);if(!r||(r.status==="draft"&&r.author_id!==me.id))fail(404,"없는 기록입니다");return r};
const recSet=(r,st)=>{r.status=st;r.status_ko=RST[st]||st;r.updated_at=now()},recLog=(r,me,a,n)=>r.log.push({ts:now(),member:me.name,action:a,note:n||""});
/* ---------- 프로젝트 ---------- */
function project(){const p=clone(S.project);
  p.stages.forEach((s,i)=>{s.state=i<p.current?"done":i===p.current?"current":"later"});const c=S.topics.find(t=>t.status==="chosen");
  p.topic=c?{id:c.id,title:c.title}:null;p.topic_detail=c?{summary:c.summary,data_idea:c.data_idea,ml_idea:c.ml_idea,risk:c.risk}:null;return p}
function topics(me){const o={chosen:0,proposed:1};return {topics:S.topics.slice().sort((a,b)=>(o[a.status]??2)-(o[b.status]??2)||a.id-b.id).map(t=>{const v=S.votes.filter(x=>x.topic_id===t.id).sort((a,b)=>a.ts-b.ts);return {...t,member:name(t.member_id),votes:v.length,voters:v.map(x=>name(x.member_id)),my_vote:v.some(x=>x.member_id===me.id),comments:talk("topic:"+t.id).length,channel:"topic:"+t.id}}),
  my_votes_left:3-S.votes.filter(x=>x.member_id===me.id).length,max_votes:3}}
/* ---------- 피드백·AI 대화 ---------- */
const fbTitle=f=>f.title||(f.note||"").trim().split("\n")[0].slice(0,60);
function fbOut(f,me){const d={};["id","member_id","author","ts","kind","route","place","quote","note","status","reply","reply_at","done_at"].forEach(k=>d[k]=f[k]);let r={};try{r=typeof f.rect==="string"?JSON.parse(f.rect||"{}"):f.rect||{}}catch(e){}
  return Object.assign(d,{title:fbTitle(f),has_image:!!f.image,rect:r,mine:f.member_id===me.id})}
function ailogTurn(id){for(const s of Object.values(S.ailog)){const t=s.turns.find(x=>x.id===+id);if(t)return [s,t]}fail(404,"없는 대화입니다")}
function ailogList(q,me){const id=+q.member_id||me.id,b=clone(one(`/api/ailog/sessions?member_id=${id}&span=14`,me.id)||{member_id:id,name:name(id),consent:false,day:"",today:today(),more:false,sessions:[]});
  if(q.before)b.sessions=b.sessions.filter(s=>s.day<q.before);if(!+q.span){b.day=q.day||today();b.sessions=b.sessions.filter(s=>s.day===b.day)}
  b.sessions=b.sessions.filter(s=>S.ailog[s.id]);b.sessions.forEach(s=>s.feedback=S.ailog[s.id].turns.filter(t=>t.day===s.day).reduce((n,t)=>n+t.notes.filter(x=>x.kind==="feedback").length,0));return b}
/* ---------- 요청 ---------- */
const GETS={
"/api/me":me=>({...one("/api/me",me.id),...pick(me),...(me.is_guest?{}:{role_title:pick(me).role_display}),avatar:me.avatar||"",unread:S.notices.filter(x=>x.member_id===me.id&&!x.is_read).length,project:{key:"main",title:S.title}}),
"/api/members":me=>one("/api/members",me.id).map(m=>({...m,...pick(who(m.id))})),
"/api/projects":me=>{const p=clone(one("/api/projects",me.id));p.projects.forEach(x=>{x.title=S.title;if("unread" in x)x.unread=S.notices.filter(n=>n.member_id===me.id&&!n.is_read).length});return p},
"/api/tasks":(me,q)=>S.tasks.filter(t=>(!q.status||t.status===q.status)&&(!q.role||t.role_key===q.role)&&(q.mine!=="true"||t.assignee_id===me.id||(!t.assignee_id&&t.role_key===me.role_key))&&(q.requested!=="true"||(t.requester_id===me.id&&t.assignee_id!==me.id))).map(taskOut),
"/api/wbs/ops":(me,q)=>ops(q),
"/api/board":me=>{const o=ops(),nx=o.tasks.filter(t=>t.status!=="done"&&t.due&&!t.late).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:a.id-b.id);return {posts:postOrder().slice(0,10).map(p=>postRow(me,p)),post_count:S.posts.length,library:S.library.slice().reverse().slice(0,10).map(x=>libRow(me,x)),library_count:S.library.length,can_post:!!me.is_pm,
  wbs:{today:o.today,totals:o.totals,parts:o.parts,next_milestone:o.next_milestone,upcoming:nx.slice(0,4).map(t=>({id:t.id,title:t.title,who:t.who,due:t.due,status:t.status}))}}},
"/api/overview":overview,"/api/scorecard":scorecard,
"/api/next":me=>S.project.current===one("/api/project",me.id).current?one("/api/next",me.id):fail(404,"단계를 옮긴 뒤의 할 일은 실제 허브에서 계산합니다"),
"/api/dashboard":dashboard,
"/api/reports":(me,q)=>reps(q.date||today()).sort((a,b)=>a.member_id-b.member_id).map(r=>({...r,member:name(r.member_id)})),
"/api/reports/previous":(me,q)=>{const r=S.reports.filter(x=>x.member_id===me.id&&x.date<(q.date||today())&&x.status==="final"&&(x.next||"").trim()).sort((a,b)=>a.date<b.date?1:-1)[0];return r?{date:r.date,items:[...new Set(r.next.split("\n").map(x=>x.replace(/^\s*(?:[-*•]|\d+[.)])?\s*(?:\[[ xX]?\])?\s*/,"").trim()).filter(Boolean))].slice(0,15)}:{date:null,items:[]}},
"/api/digest":(me,q)=>digest(q.date||today()),
"/api/inbox":me=>S.notices.filter(n=>n.member_id===me.id).reverse().slice(0,100),
"/api/chat":(me,q)=>{const ch=q.channel||"general";if(!label(ch))fail(404,"없는 채팅방입니다");let r=talk(ch);if(+q.after)r=r.filter(m=>m.id>+q.after);else r=r.slice(-(+q.limit||100));
  return r.map(m=>{const w=who(m.member_id);return {...m,member:w?w.name:"허브",role:w?(w.role_label||"").trim()||role(w.role_key):""}})},
"/api/chat/channels":channels,
"/api/discord/channels":me=>{if(me.is_guest)fail(403,"게스트는 디스코드 업무 채팅을 볼 수 없습니다");return one("/api/discord/channels",me.id).map(d=>{const ch=d.channel,rd=readOf(me,ch);return {...d,last_id:lastOf(ch),read_id:rd,unread:talk(ch).filter(m=>m.id>rd&&m.source!=="system"&&m.member_id!==me.id).length}})},
"/api/ai/proposals":(me,q)=>S.proposals.filter(p=>((q.status||"open")!=="open"||p.status==="proposed")&&(me.is_pm||p.member_id===me.id)).reverse().map(p=>{const pl=typeof p.payload==="string"?JSON.parse(p.payload||"{}"):p.payload,d={...p,payload:pl,flagged:!!p.flagged,member:name(p.member_id),kind_label:PK[p.kind]||p.kind};
  if(p.kind==="chat")d.channel_label=label(pl.channel)||pl.channel;return d}),
"/api/contracts":me=>S.contracts.map(c=>conRow(me,c)),"/api/contracts-matrix":matrix,
"/api/calendar":(me,q)=>({today:today(),can_add:!me.is_guest,events:S.calendar.filter(e=>e.day<=q.end&&e.day_end>=q.start).sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:a.id-b.id).map(e=>({id:e.id,title:e.title,start:e.day,end:e.day_end,note:e.note||"",who:name(e.member_id),can_edit:!me.is_guest&&(e.member_id===me.id||!!me.is_pm)}))}),
"/api/posts":me=>postOrder().map(p=>postRow(me,p)),
"/api/library":me=>({...one("/api/library",me.id),items:S.library.slice().reverse().map(x=>libRow(me,x)),used:S.library.reduce((n,x)=>n+(x.size||0),0)}),
"/api/feedback":(me,q)=>{const all=S.feedback.filter(f=>!me.is_guest||f.member_id===me.id);return {items:all.filter(f=>!["open","done"].includes(q.status)||f.status===q.status).sort((a,b)=>b.ts-a.ts).map(f=>({...fbOut(f,me),reply_name:name(f.reply_by),done_name:name(f.done_by)})),counts:{open:all.filter(f=>f.status==="open").length,done:all.filter(f=>f.status==="done").length},can_write:!!(me.is_guest||me.is_admin),can_manage:!me.is_guest}},
"/api/records":(me,q)=>S.records.filter(r=>(r.status!=="draft"||r.author_id===me.id)&&(!q.form||r.form_key===q.form)&&(!q.status||r.status===q.status)&&(q.mine!=="true"||r.author_id===me.id)&&(!+q.author||r.author_id===+q.author)&&(!(q.q||"").trim()||(r.title+r.number+JSON.stringify(r.data)).toLowerCase().includes(q.q.trim().toLowerCase()))).sort((a,b)=>b.updated_at-a.updated_at||b.id-a.id).map(recRow),
"/api/decisions":()=>S.decisions.slice().reverse().map(d=>({...d,member:name(d.member_id)})),
"/api/topics":topics,"/api/project":project,"/api/models":()=>S.models,"/api/data/profiles":()=>S.profiles,"/api/handoff":()=>S.handoff,"/api/serving":()=>S.serving,
"/api/ailog/sessions":(me,q)=>ailogList(q,me),
"/api/ailog/models":me=>({...one("/api/ailog/models",me.id),items:S.aimodels}),
"/api/ailog/overview":(me,q)=>{const b=clone(one("/api/ailog/overview?day="+(q.day||today()),me.id));if(!b){const x=clone(one("/api/ailog/overview",me.id));x.day=q.day;x.members.forEach(m=>["sessions","prompts","choices","answers","avg_len","first","last","tools","feedback"].forEach(k=>m[k]=0));return x}
  b.members.forEach(m=>m.feedback=Object.values(S.ailog).filter(s=>s.session.member_id===m.id).reduce((n,s)=>n+s.turns.filter(t=>t.day===b.day).reduce((k,t)=>k+t.notes.filter(x=>x.kind==="feedback").length,0),0));return b},
};
function pick(m){const o={};["name","role_key","role_label","ai_tool","github_login"].forEach(k=>o[k]=m[k]||"");o.is_pm=!!m.is_pm;o.is_admin=!!m.is_admin;if(!m.is_guest){o.role_display=(m.role_label||"").trim()||(m.role_key===NONE?"담당 단계 없음(기타)":role(m.role_key));}o.avatar=m.avatar||"";Object.keys(o).forEach(k=>o[k]===undefined&&delete o[k]);return o}
const pyJson=x=>"{"+Object.entries(x).map(([k,v])=>`"${k}": ${JSON.stringify(v)}`).join(", ")+"}";
function addTask(me,b){const title=(b.title||"").trim(),id=next(S.tasks),k=b.role_key||NONE;if(!title)fail(400,"제목이 비었습니다");if(k!==NONE&&!role(k))fail(400,"역할 키가 올바르지 않습니다");
  const t={id,role_key:k,title,detail:b.detail||"",status:"todo",assignee_id:b.assignee_id||null,due:b.due||"",blocked_reason:"",created_at:now(),updated_at:now(),wbs_id:"",start:"",day:"",deps:"",output:"",done_when:"",note:"",who_raw:"",done_at:null,requester_id:me.id};S.tasks.push(t);
  log(me,"task",`작업 추가 #${id} ${k===NONE?"":`[${role(k)}] `}${title}`);if(t.assignee_id&&t.assignee_id!==me.id)notify([t.assignee_id],"task",`${me.name}님이 작업 #${id} '${title}'을(를) 맡겼습니다`,"task:"+id);return {...t}}
const task=id=>S.tasks.find(t=>t.id===+id)||fail(404,"없는 작업"),post=id=>S.posts.find(p=>p.id===+id)||fail(404,"없는 공지입니다");
const RX=[   // 메서드, 주소, 할 일(me, [번호…], body, 쿼리)
["GET",/^\/api\/contracts\/([^/]+)$/,(me,a)=>conOut(a[0])],
["GET",/^\/api\/posts\/(\d+)$/,(me,a)=>{const p=post(a[0]);return reads(me,p,{...p})}],
["GET",/^\/api\/records\/(\d+)$/,(me,a)=>{const r=rec(a[0],me);return {...r,author:name(r.author_id)}}],
["GET",/^\/api\/ailog\/sessions\/(\d+)$/,(me,a,b,q)=>{const s=S.ailog[a[0]]||fail(404,"없는 대화입니다"),r=clone(s);if(q.day)r.turns=r.turns.filter(t=>t.day===q.day);r.can_note=!!me.is_pm&&!me.is_guest;r.mine=s.session.member_id===me.id;r.can_delete=r.mine||!!me.is_admin;return r}],
["GET",/^\/api\/feedback\/(\d+)\/image$/,(me,a)=>{const f=S.feedback.find(x=>x.id===+a[0]);return f&&f.image?{image:f.image}:fail(404,"그림이 없습니다")}],
["POST",/^\/api\/tasks$/,(me,a,b)=>addTask(me,b)],
["PATCH",/^\/api\/tasks\/(\d+)$/,(me,a,b)=>{const t=task(a[0]),old={...t},v={};Object.keys(b).forEach(k=>{if(b[k]!==null&&k in t)v[k]=b[k]});
  if("status" in v&&!ST[v.status])fail(400,"상태는 ['todo', 'doing', 'review', 'blocked', 'done'] 중 하나");if("title" in v&&!(v.title=v.title.trim()))fail(400,"제목이 비었습니다");if("assignee_id" in v)v.assignee_id=v.assignee_id||null;
  const st=v.status||t.status;if(st==="blocked"&&!(v.blocked_reason||t.blocked_reason))fail(400,"막힘 상태에는 이유가 필요합니다 (--reason)");if(st!=="blocked"&&"status" in v)v.blocked_reason="";
  if("status" in v&&v.status!==old.status)v.done_at=v.status==="done"?now():null;if(!Object.keys(v).length)return {...t};Object.assign(t,v,{updated_at:now()});const nm=`작업 #${t.id} '${old.title}'`,ref="task:"+t.id;
  if("status" in v&&v.status!==old.status){log(me,"task",`${nm}: ${ST[old.status]} → ${ST[v.status]}${v.status==="blocked"?` (${t.blocked_reason})`:""}`);
    if(v.status==="blocked")notify(leads().filter(i=>i!==me.id),"blocked",`${me.name}: ${nm}이(가) 막혔습니다 — ${t.blocked_reason}`,ref);
    const rq=old.requester_id,as=old.assignee_id;
    if(v.status==="review")notify((rq&&rq!==me.id?[rq]:leads()).filter(i=>i!==me.id),"task",`${me.name}님이 ${nm} 검토를 요청했습니다`,ref);
    else if((v.status==="done"||v.status==="blocked")&&rq&&rq!==me.id&&rq!==as)notify([rq],"task",`${me.name}: 요청하신 ${nm} — ${ST[v.status]}`,ref);
    else if(v.status==="doing"&&old.status==="review"&&as&&as!==me.id)notify([as],"task",`${me.name}님이 ${nm}을(를) 다시 손보도록 돌려보냈습니다`,ref)}
  else log(me,"task",`작업 #${t.id} 수정`);
  if("assignee_id" in v&&v.assignee_id!==old.assignee_id&&v.assignee_id&&v.assignee_id!==me.id)notify([v.assignee_id],"task",`${me.name}님이 작업 #${t.id} '${t.title}'을(를) 맡겼습니다`,ref);return {...t}}],
["DELETE",/^\/api\/tasks\/(\d+)$/,(me,a)=>{const t=task(a[0]);S.tasks=S.tasks.filter(x=>x!==t);log(me,"task",`작업 삭제 #${t.id} '${t.title}'`);return {ok:true}}],
["PUT",/^\/api\/wbs\/milestones$/,(me,a,b)=>{lead(me);S.milestones=(b.items||[]).map(m=>({date:m.date,title:cut(m.title,40)})).filter(m=>m.date&&m.title);log(me,"task","이정표: "+(S.milestones.map(m=>`${m.title} ${m.date.slice(5).replace("-","/")}`).join(", ")||"모두 지움"));return {milestones:S.milestones}}],
["POST",/^\/api\/chat$/,(me,a,b)=>say(me,b.channel||"general",b.text)],
["POST",/^\/api\/chat\/read$/,(me,a,b)=>{setRead(me,b.channel,b.last_id);return {ok:true}}],
["POST",/^\/api\/chat\/rooms$/,(me,a,b)=>{const n=(b.name||"").split(/\s+/).filter(Boolean).join(" ");if(!n)fail(400,"채팅방 이름을 입력하세요");if(S.rooms.some(r=>!r.archived&&r.name===n))fail(409,"같은 이름의 채팅방이 이미 있습니다");const id=next(S.rooms);S.rooms.push({id,name:n,description:b.description||"",created_by:me.id,created_at:now(),archived:0});
  S.chat.push({id:next(S.chat),ts:now(),channel:"general",member_id:null,text:`🆕 ${me.name}님이 채팅방 '${n}'을(를) 만들었습니다`,source:"system",ext_id:null});log(me,"chat",`${me.name} 채팅방 만듦: ${n}`);return {ok:true,id,channel:"room:"+id,name:n}}],
["POST",/^\/api\/chat\/rooms\/(\d+)\/archive$/,(me,a)=>{const r=S.rooms.find(x=>x.id===+a[0])||fail(404,"없는 채팅방입니다");if(r.created_by!==me.id&&!me.is_pm)fail(403,"만든 사람이나 리더만 보관할 수 있습니다");r.archived=1;return {ok:true}}],
["POST",/^\/api\/chat\/(\d+)\/decision$/,(me,a)=>{const m=S.chat.find(x=>x.id===+a[0])||fail(404,"없는 메시지입니다"),f=m.text.trim().split("\n")[0],title=f.slice(0,60)+(f.length>60?"…":"");decide(me,title,`${m.text}\n\n(채팅 ${m.channel} · ${name(m.member_id)||"허브"} · ${stamp(m.ts)}에서 결정으로 옮김: ${me.name})`);log(me,"decision",`결정 기록(채팅에서): ${title}`);
  S.chat.push({id:next(S.chat),ts:now(),channel:m.channel,member_id:null,text:`📌 ${me.name}님이 결정으로 기록했습니다: ${title}`,source:"system",ext_id:null});return {ok:true,title}}],
["POST",/^\/api\/decisions$/,(me,a,b)=>{const r=decide(me,b.title,b.body);log(me,"decision",`결정 기록: ${b.title.trim()}`);return r}],
["POST",/^\/api\/ai\/proposals\/(\d+)\/decision$/,(me,a,b)=>{const p=S.proposals.find(x=>x.id===+a[0])||fail(404,"없는 제안입니다"),own=p.member_id===me.id,pl=typeof p.payload==="string"?JSON.parse(p.payload):p.payload,ed=b.edits||{};
  if(!own&&!(me.is_pm&&!b.approve))fail(403,"본인 이름으로 나가는 글이라 본인만 승인할 수 있습니다 (리더는 반려만 가능)");if(p.status!=="proposed")fail(409,`이미 처리된 제안입니다 (${p.status})`);if(b.approve&&p.flagged&&!b.confirm_flagged)fail(409,"명령처럼 보이는 문구가 들어 있습니다. 내용을 확인하고 '확인했다'를 체크한 뒤 승인하세요");p.decided_by=me.id;p.decided_at=now();
  if(!b.approve){p.status="rejected";log(me,"ai_proposal","AI 제안 반려: "+p.summary.slice(0,60));return {ok:true,status:"rejected"}}
  let res;const v=k=>ed[k]??pl[k];if(p.kind==="chat")res=say(me,pl.channel||"general",v("text"),"cli");else if(p.kind==="task"){const t=addTask(me,{role_key:v("role_key"),title:v("title"),detail:v("detail"),due:v("due"),assignee_id:+v("assignee_id")||null});res={ok:true,task_id:t.id}}
  else{res=decide(me,v("title"),v("body"));log(me,"decision",`결정 기록: ${v("title").trim()}`)}p.status="approved";p.result=pyJson(res).slice(0,200);log(me,"ai_proposal","AI 제안 승인·실행: "+p.summary.slice(0,60));return {ok:true,status:"approved",result:res}}],
["POST",/^\/api\/contracts\/([^/]+)\/ack$/,(me,a)=>{const v=pub(con(a[0]).key).version;if(!acked(a[0],v,me.id))S.acks.push({contract_key:a[0],version:v,member_id:me.id,ts:now()});log(me,"contract",`${a[0]} v${v} 읽고 반영함`);return {key:a[0],version:v,acked:true}}],
["POST",/^\/api\/contracts\/([^/]+)\/propose$/,(me,a,b)=>{const c=con(a[0]),l=pub(c.key),sum=(b.summary||"").trim();if(!sum)fail(400,"summary(무엇을 왜 바꾸는지)가 필요합니다");const body=b.body_md??l.body_md;let sj=l.schema_json;const raw=b.contract_schema;
  if(raw!==undefined&&raw!=="KEEP"&&raw!==null){try{sj=raw===""?null:JSON.stringify(typeof raw==="string"?JSON.parse(raw):raw)}catch(e){fail(400,"스키마가 올바른 JSON 이 아닙니다")}if(sj&&l.schema_json&&sj===JSON.stringify(JSON.parse(l.schema_json)))sj=l.schema_json}
  if(body===l.body_md&&sj===l.schema_json)fail(400,"현재 게시본과 달라진 내용이 없습니다");const now_=!!b.publish_now;if(now_)me.is_pm||fail(403,"즉시 게시는 리더만 할 수 있습니다 (일반 구성원은 제안 후 리더 승인)");
  const ver=Math.max(...vers(c.key).map(v=>v.version))+1,t=now(),tg=team().filter(m=>rel(c).includes(m.role_key)&&m.id!==me.id).map(m=>m.id);
  S.versions.push({id:next(S.versions),contract_key:c.key,version:ver,status:now_?"published":"pending",body_md:body,schema_json:sj,summary:sum,author_id:me.id,approved_by:now_?me.id:null,created_at:t,decided_at:now_?t:null,urgent:now_?1:0,reject_reason:"",schema:sj?JSON.parse(sj):null,diff:diff(l.body_md,body,c.key),schema_diff:diff(l.schema_json,sj,c.key+".schema")});
  let n;if(now_){n=notify(tg,"contract_published",`[긴급 게시] 계약 '${c.title}' v${ver}: ${sum} — 읽고 반영한 뒤 [읽고 반영함]을 눌러 주세요`,`contract:${c.key}@${ver}`);log(me,"contract",`${c.key} v${ver} 즉시 게시: ${sum} (알림 ${n}명)`)}
  else{n=notify([...tg,...leads().filter(i=>i!==me.id)],"contract_proposed",`${me.name}이(가) 계약 '${c.title}' 변경을 제안했습니다 (v${ver}): ${sum}`,`contract:${c.key}@${ver}`);log(me,"contract",`${c.key} v${ver} 변경 제안: ${sum} (알림 ${n}명)`)}
  return {key:c.key,version:ver,status:now_?"published":"pending",notified:n}}],
["POST",/^\/api\/contracts\/([^/]+)\/versions\/(\d+)\/(approve|reject)$/,(me,a,b)=>{lead(me);const c=con(a[0]),v=vers(c.key).find(x=>x.version===+a[1])||fail(404,"없는 버전입니다"),ref=`contract:${c.key}@${v.version}`;if(v.status!=="pending")fail(400,`대기 중인 제안이 아닙니다 (현재 ${v.status})`);
  if(a[2]==="reject"){Object.assign(v,{status:"rejected",decided_at:now(),approved_by:me.id,reject_reason:b.reason||""});if(v.author_id!==me.id)notify([v.author_id],"contract_rejected",`계약 '${c.key}' v${v.version} 제안이 반려되었습니다: ${b.reason||"(사유 없음)"}`,ref);log(me,"contract",`${c.key} v${v.version} 반려: ${b.reason||""}`);return {key:c.key,version:v.version,status:"rejected"}}
  if(pub(c.key).version>v.version)fail(409,`더 새로운 버전 v${pub(c.key).version} 이 이미 게시되었습니다. 최신본 위에서 다시 제안하세요`);Object.assign(v,{status:"published",decided_at:now(),approved_by:me.id});
  const n=notify([...team().filter(m=>rel(c).includes(m.role_key)).map(m=>m.id),v.author_id].filter(i=>i!==me.id),"contract_published",`계약 '${c.title}' v${v.version} 게시됨: ${v.summary} — 읽고 반영한 뒤 [읽고 반영함]을 눌러 주세요`,ref);log(me,"contract",`${c.key} v${v.version} 승인·게시: ${v.summary} (알림 ${n}명)`);return {key:c.key,version:v.version,status:"published",notified:n}}],
["POST",/^\/api\/contracts-matrix\/nudge$/,me=>{lead(me);const need=Object.entries(matrix().need).filter(([k])=>+k!==me.id);need.forEach(([k,t])=>notify([+k],"contract",`[계약 확인 요청] ${me.name}님: 아직 확인하지 않은 계약 ${t.length}개 — ${t.slice(0,5).join(", ")}${t.length>5?` 외 ${t.length-5}개`:""}. [계약]에서 읽고 [읽고 반영함]을 눌러 주세요.`,"contracts"));if(need.length)log(me,"notice",`계약 확인 요청: ${need.length}명`);return {notified:need.length}}],
["POST",/^\/api\/posts$/,(me,a,b)=>{lead(me);const title=titled(b.title),id=next(S.posts);S.posts.push({id,title,body:(b.body||"").trim(),pinned:b.pinned?1:0,author_id:me.id,created_at:now(),updated_at:now()});log(me,"notice","공지 올림: "+title);return {id,notified:!b.notify?0:notify(team().map(m=>m.id).filter(i=>i!==me.id),"notice","[공지] "+title,""),discord:false}}],
["PATCH",/^\/api\/posts\/(\d+)$/,(me,a,b)=>{lead(me);const p=post(a[0]);if(b.title!=null)p.title=titled(b.title);if(b.body!=null)p.body=b.body.trim();if(b.pinned!=null)p.pinned=b.pinned?1:0;p.updated_at=now();log(me,"notice","공지 고침: "+p.title);return {ok:true}}],
["DELETE",/^\/api\/posts\/(\d+)$/,(me,a)=>{lead(me);const p=post(a[0]);S.posts=S.posts.filter(x=>x!==p);S.post_reads=S.post_reads.filter(r=>r.post_id!==p.id);log(me,"notice","공지 지움: "+p.title);return {ok:true}}],
["POST",/^\/api\/posts\/(\d+)\/read$/,(me,a)=>{const p=post(a[0]);if(!S.post_reads.some(r=>r.post_id===p.id&&r.member_id===me.id))S.post_reads.push({post_id:p.id,member_id:me.id,ts:now()});return {ok:true}}],
["POST",/^\/api\/library\/link$/,(me,a,b)=>{const url=(b.url||"").trim();if(!/^https?:\/\/[^\s/]+\S*$/.test(url))fail(400,"http:// 또는 https:// 로 시작하는 주소를 넣어 주세요");const title=titled(b.title),id=next(S.library);S.library.push({id,kind:"link",title,category:cut(b.category,30),filename:"",url,size:0,member_id:me.id,created_at:now()});log(me,"library","자료 올림: "+title);return {id}}],
["DELETE",/^\/api\/library\/(\d+)$/,(me,a)=>{const x=S.library.find(l=>l.id===+a[0])||fail(404,"없는 자료입니다");if(!me.is_pm&&x.member_id!==me.id)fail(403,"올린 사람이나 리더만 지울 수 있습니다");S.library=S.library.filter(l=>l!==x);delete S.blobs[x.id];log(me,"library","자료 지움: "+x.title);return {ok:true}}],
["POST",/^\/api\/calendar\/events$/,(me,a,b)=>{const e=event(b),id=next(S.calendar);S.calendar.push({id,...e,member_id:me.id,created_at:now(),updated_at:now()});log(me,"calendar",`일정 추가: ${e.title} (${e.day}${e.day_end!==e.day?"~"+e.day_end:""})`);return {id}}],
["PUT",/^\/api\/calendar\/events\/(\d+)$/,(me,a,b)=>{const x=ev(me,a[0]);Object.assign(x,event(b),{updated_at:now()});log(me,"calendar",`일정 고침: ${x.title} (${x.day}${x.day_end!==x.day?"~"+x.day_end:""})`);return {ok:true}}],
["DELETE",/^\/api\/calendar\/events\/(\d+)$/,(me,a)=>{const x=ev(me,a[0]);S.calendar=S.calendar.filter(e=>e!==x);log(me,"calendar",`일정 지움: ${x.title} (${x.day})`);return {ok:true}}],
["POST",/^\/api\/reports$/,(me,a,b)=>{const date=b.date||today(),g=k=>(b[k]||"").trim();if(!["done","changes","blockers","next"].some(g))fail(400,"보고 내용이 비었습니다");let r=S.reports.find(x=>x.member_id===me.id&&x.date===date);
  if(b.draft&&r&&r.status==="final")return {date,saved:false,status:"final",reason:"이미 확정된 보고가 있어 초안은 저장하지 않았습니다"};const st=b.draft?"draft":"final";S.touched.reports=1;
  if(!r){r={id:next(S.reports),member_id:me.id,date,created_at:now()};S.reports.push(r)}Object.assign(r,{done:b.done||(b.draft&&r.done)||"",changes:b.changes||(b.draft&&r.changes)||"",blockers:b.blockers||(b.draft&&r.blockers)||"",next:b.next||(b.draft&&r.next)||"",ai_tool:b.ai_tool||"",updated_at:now(),status:st,source:b.source||"manual"});
  if(b.draft)log(me,"report",`보고 초안 저장 (${date}, ${r.source})`);else finalReport(me,r);return {date,saved:true,status:st}}],
["POST",/^\/api\/reports\/([\d-]+)\/confirm$/,(me,a)=>{const r=S.reports.find(x=>x.member_id===me.id&&x.date===a[0])||fail(404,"그 날짜의 보고가 없습니다");if(r.status==="final")return {date:a[0],status:"final",already:true};r.status="final";r.updated_at=now();S.touched.reports=1;finalReport(me,r);return {date:a[0],status:"final"}}],
["POST",/^\/api\/inbox\/read$/,(me,a,b)=>{S.notices.forEach(n=>{if(n.member_id===me.id&&(b.all||(b.ids||[]).includes(n.id)))n.is_read=1});return {ok:true}}],
["POST",/^\/api\/feedback$/,(me,a,b)=>{if(!me.is_guest&&!me.is_admin)fail(403,"피드백은 게스트(멘토)가 남깁니다");const note=cut(b.note,2000);if(!note)fail(400,"내용을 적어 주세요");if(b.kind!=="area"&&!cut(b.quote,1200))fail(400,"피드백을 달 글을 골라 주세요");const id=next(S.feedback),title=cut((b.title||"").replace(/\s+/g," "),80);
  S.feedback.push({id,member_id:me.id,author:me.name,ts:now(),kind:b.kind==="area"?"area":"text",route:cut(b.route,40),place:cut(b.place,120),quote:cut(b.quote,1200),note,image:b.image||"",rect:b.rect||{},status:"open",reply:"",reply_by:null,reply_at:null,done_by:null,done_at:null,title});
  if(me.is_guest)notify(team().filter(m=>m.is_pm||m.is_admin).map(m=>m.id),"feedback",`멘토 피드백 · ${me.name}: ${title||(note.length<=60?note:note.slice(0,60)+"…")}`,"feedback");return {id}}],
["PATCH",/^\/api\/feedback\/(\d+)$/,(me,a,b)=>{const f=S.feedback.find(x=>x.id===+a[0])||fail(404,"없는 피드백입니다"),m=[];if(b.reply!=null){f.reply=cut(b.reply,1000);f.reply_by=f.reply?me.id:null;f.reply_at=f.reply?now():null;if(f.reply)m.push("답글")}
  if(b.status==="done"){f.status="done";f.done_by=me.id;f.done_at=now();m.push("반영함")}else if(b.status==="open"){f.status="open";f.done_by=f.done_at=null}
  if(m.length&&f.member_id!==me.id)notify([f.member_id],"feedback",`${me.name}님이 피드백에 ${m.join("·")}: ${fbTitle(f).slice(0,40)}`,"feedback");return fbOut(f,me)}],
["DELETE",/^\/api\/feedback\/(\d+)$/,(me,a)=>{const f=S.feedback.find(x=>x.id===+a[0])||fail(404,"없는 피드백입니다");if(f.member_id!==me.id&&!me.is_pm)fail(403,"쓴 사람이나 리더만 지울 수 있습니다");S.feedback=S.feedback.filter(x=>x!==f);return {ok:true}}],
["POST",/^\/api\/models\/(\d+)\/(promote|reject)$/,(me,a,b)=>{lead(me);const L=S.models.models,m=L.find(x=>x.id===+a[0])||fail(404,"없는 모델입니다"),why=(b.reason||"").trim();
  if(a[1]==="reject"){if(m.status!=="candidate")fail(409,`후보만 반려할 수 있습니다 (지금: ${m.status_label})`);Object.assign(m,{status:"rejected",status_label:"반려",decided_by:me.id,decided_by_name:me.name,decided_at:now(),note:why});log(me,"model",`모델 후보 반려: ${m.name} v${m.version}${why?" — "+why:""}`);return {ok:true,status:"rejected"}}
  if(m.status==="production")fail(409,"이미 운영 중인 모델입니다");if(m.status==="rejected")fail(409,"반려된 모델입니다. 다시 쓰려면 새 버전으로 등록하세요");
  if(m.compare.needs_confirm&&!(b.confirm&&why))fail(409,"확인이 필요한 문제가 있습니다: "+m.compare.issues.filter(i=>i.level!=="info").map(i=>i.text).join(" / ")+" — 그래도 올리려면 이유를 적고 확인하세요");
  const cmp=m.compare,p=L.find(x=>x.name===m.name&&x.status==="production"),back=m.status==="archived",title=`모델 ${back?"되돌리기":"운영 승격"}: ${m.name} v${m.version}${p?` (이전 v${p.version})`:""}`,ks=["recall","precision","f1","ap"];
  if(p)Object.assign(p,{status:"archived",status_label:"이전 운영"});Object.assign(m,{status:"production",status_label:"운영 중",decided_by:me.id,decided_by_name:me.name,decided_at:now(),note:why});
  L.filter(x=>x.name===m.name).forEach(x=>x.compare=x===m?{base_version:null,deltas:{},issues:[],needs_confirm:false}:compare(x.meta,m.meta));S.models.production=S.models.production.filter(x=>x.name!==m.name).concat(clone(m));
  decide(me,title,["지표: "+ks.map(k=>`${k} ${m.meta.metrics[k]}`).join(", "),`평가셋 ${m.meta.eval_set} · 데이터 ${m.meta.data_version} · 임계값 ${m.meta.threshold}`,...(p?["운영 대비: "+ks.map(k=>`${k} ${cmp.deltas[k]<0?"":"+"}${cmp.deltas[k].toFixed(3)}`).join(", ")]:[]),...cmp.issues.filter(i=>i.level!=="info").map(i=>"확인한 문제: "+i.text),...(why?["이유: "+why]:[])].join("\n"));
  log(me,"model",title);const cm=S.contracts.find(c=>c.key==="model_meta"),n=notify(team().filter(x=>cm&&cm.consumers.includes(x.role_key)&&x.id!==me.id).map(x=>x.id),"model",title+" — 서빙·이벤트가 새 모델 버전을 쓰도록 바꿔 주세요","model:"+m.id);return {ok:true,status:"production",title,notified:n,mlflow_hint:""}}],
["POST",/^\/api\/data\/profiles\/(\d+)\/reference$/,(me,a)=>{lead(me);const P=S.profiles,p=P.profiles.find(x=>x.id===+a[0])||fail(404,"없는 데이터입니다");P.profiles.forEach(x=>x.is_reference=x===p);P.reference={id:p.id,name:p.name,data_version:p.data_version};log(me,"data","데이터 기준 변경: "+p.name);return {ok:true}}],
["POST",/^\/api\/topics$/,(me,a,b)=>{const title=(b.title||"").trim();if(!title)fail(400,"주제 이름은 1~120자입니다");if(S.topics.some(t=>t.title===title&&t.status!=="dropped"))fail(409,"같은 이름의 후보가 이미 있습니다");const id=next(S.topics);S.topics.push({id,title,summary:cut(b.summary,2000),data_idea:cut(b.data_idea,2000),ml_idea:cut(b.ml_idea,2000),risk:cut(b.risk,2000),member_id:me.id,ts:now(),status:"proposed",source:"web",decided_by:null,decided_at:null});log(me,"topic","주제 후보: "+title);return {id,title,channel:"topic:"+id}}],
["POST",/^\/api\/topics\/(\d+)\/(vote|choose|drop)$/,(me,a)=>{const t=S.topics.find(x=>x.id===+a[0])||fail(404,"없는 후보입니다");
  if(a[1]==="vote"){if(t.status!=="proposed")fail(409,"투표할 수 없는 후보입니다(확정되었거나 접힘)");const i=S.votes.findIndex(v=>v.topic_id===t.id&&v.member_id===me.id);if(i>=0){S.votes.splice(i,1);return {ok:true,voted:false}}if(S.votes.filter(v=>v.member_id===me.id).length>=3)fail(409,"표는 3개까지입니다. 다른 후보의 표를 거둔 뒤 다시 누르세요");S.votes.push({topic_id:t.id,member_id:me.id,ts:now()});return {ok:true,voted:true}}
  if(a[1]==="drop"){if(!me.is_pm&&t.member_id!==me.id)fail(403,"낸 사람이나 리더만 접을 수 있습니다");if(t.status!=="proposed")fail(409,"후보 상태인 것만 접을 수 있습니다");t.status="dropped";S.votes=S.votes.filter(v=>v.topic_id!==t.id);log(me,"topic","주제 후보 접음: "+t.title);return {ok:true}}
  lead(me);if(t.status!=="proposed")fail(409,"후보 상태인 것만 확정할 수 있습니다");const p=S.topics.find(x=>x.status==="chosen"),title=`주제 확정: ${t.title}${p?` (이전 주제 '${p.title}' 대신)`:""}`;if(p)Object.assign(p,{status:"proposed",decided_at:null});Object.assign(t,{status:"chosen",decided_by:me.id,decided_at:now()});decide(me,title,t.summary);log(me,"topic",title);
  notify(team().map(m=>m.id).filter(i=>i!==me.id),"project",`${title} (${S.votes.filter(v=>v.topic_id===t.id).length}표) — 다음은 '문제 정의'입니다`,"topic:"+t.id);return {ok:true,title:t.title}}],
["POST",/^\/api\/project\/stage$/,(me,a,b)=>{lead(me);const p=S.project,c=p.current,to=b.to,st=p.stages;if(!(to>=0&&to<st.length)||to===c)fail(400,"옮길 단계가 올바르지 않습니다");if(to>c+1)fail(400,"한 번에 한 단계씩만 넘길 수 있습니다");const bad=to>c?st[c].conditions.filter(x=>!x.ok).map(x=>x.text):[],why=(b.reason||"").trim();
  if(bad.length&&!why)fail(409,"아직 채워지지 않은 완료 조건이 있습니다: "+bad.join(" / ")+" — 그래도 넘기려면 이유를 적으세요");const title=`프로젝트 단계: ${c+1}. ${st[c].title} → ${to+1}. ${st[to].title}${to<c?" (되돌림)":""}`;p.current=to;p.history.unshift({ts:now(),from_stage:c,to_stage:to,reason:why,member:me.name});decide(me,title,why?"이유: "+why:"");log(me,"project",title);
  notify(team().map(m=>m.id).filter(i=>i!==me.id),"project",`${title} — 허브 [프로젝트] 탭에서 이번 단계에 할 일을 확인하세요`,"stage:"+to);return {ok:true,current:to,title}}],
["PUT",/^\/api\/project\/intro$/,(me,a,b)=>{lead(me);Object.keys(S.project.intro).forEach(k=>{if(k in b)S.project.intro[k]=Array.isArray(b[k])?b[k].map(x=>x.split(/\s+/).join(" ").trim()).filter(Boolean):cut(b[k],300)});log(me,"project","개요 고침");return S.project.intro}],
["PUT",/^\/api\/problem$/,(me,a,b)=>{const o=S.project.problem,n={};S.project.problem_fields.forEach(f=>n[f.key]=cut((b.body||{})[f.key],3000));if(o&&JSON.stringify(o.body)===JSON.stringify(n))return {ok:true,changed:false,id:o.id};S.project.problem={...(o||{}),id:(o?o.id:0)+1,ts:now(),member_id:me.id,body:n};log(me,"project","문제 정의 수정: "+S.project.problem_fields.filter(f=>((o&&o.body[f.key])||"")!==n[f.key]).map(f=>f.label).join(", "));return {ok:true,changed:true,id:S.project.problem.id}}],
["POST",/^\/api\/ailog\/turns\/(\d+)\/notes$/,(me,a,b)=>{lead(me);const [s,t]=ailogTurn(a[0]),note=cut(b.note,1000),kind=b.kind==="model"?"model":"feedback";if(kind==="feedback"&&!note)fail(400,"피드백 내용을 적어 주세요");if(kind==="model"){t.notes=t.notes.filter(n=>n.kind!=="model");S.aimodels=S.aimodels.filter(x=>x.turn_id!==t.id)}
  S.touched.notes=(S.touched.notes||0)+1;const nid=1000+S.touched.notes;t.notes.push({id:nid,kind,note,author:me.name,ts:now(),member_id:me.id});if(kind==="model")S.aimodels.unshift({id:nid,turn_id:t.id,session_id:s.session.id,owner:s.session.name,owner_id:s.session.member_id,day:t.day,text:t.text,why:note,by:me.name,ts:now(),source_ko:s.session.source_ko,title:s.session.title});
  if(s.session.member_id!==me.id)notify([s.session.member_id],"ailog",`${me.name}님이 내 AI 대화(${t.day})에 ${kind==="model"?"모범 프롬프트로 표시":"피드백"}: ${(note||t.text).slice(0,80)}`,`ailog:${s.session.id}:${t.id}`);return {ok:true,id:nid}}],
["DELETE",/^\/api\/ailog\/notes\/(\d+)$/,(me,a)=>{lead(me);Object.values(S.ailog).forEach(s=>s.turns.forEach(t=>t.notes=t.notes.filter(n=>n.id!==+a[0])));S.aimodels=S.aimodels.filter(x=>x.id!==+a[0]);return {ok:true}}],
["POST",/^\/api\/records$/,(me,a,b)=>{const f=one("/api/record-forms",me.id).find(x=>x.key===b.form_key)||fail(400,"없는 양식입니다"),y=today().slice(0,4),n=S.records.filter(r=>r.form_key===f.key).length+1,id=next(S.records),t=now(),number=`${f.prefix}-${y}-${String(n).padStart(3,"0")}`;
  S.records.push({id,number,form_key:f.key,title:cut(b.title,120)||f.title,status:"draft",status_ko:RST.draft,author_id:me.id,author:me.name,version:1,created_at:t,updated_at:t,submitted_at:null,decided_by:"",decided_at:null,decision_note:"",data:b.data||{},form:f,versions:[],log:[{ts:t,member:me.name,action:"작성",note:number+" 초안 만듦"}]});return {id,number,status:"draft"}}],
["PATCH",/^\/api\/records\/(\d+)$/,(me,a,b)=>{const r=rec(a[0],me);if(r.author_id!==me.id)fail(403,"작성자만 고칠 수 있습니다");if(!["draft","rejected"].includes(r.status))fail(409,"제출된 기록은 고칠 수 없습니다. 검토 중이면 '취하'하고, 확정된 기록은 '개정'하세요");if(b.data)r.data=b.data;if((b.title||"").trim())r.title=cut(b.title,120);r.updated_at=now();return {ok:true}}],
["DELETE",/^\/api\/records\/(\d+)$/,(me,a)=>{const r=rec(a[0],me);if(r.author_id!==me.id||r.status!=="draft")fail(403,"작성 중인 내 기록만 지울 수 있습니다");S.records=S.records.filter(x=>x!==r);return {ok:true}}],
["POST",/^\/api\/records\/(\d+)\/(submit|withdraw|approve|reject)$/,(me,a,b)=>{const r=rec(a[0],me),act=a[1],own=r.author_id===me.id,note=cut(b.note,500);
  if(act==="submit"){if(!own)fail(403,"작성자만 제출할 수 있습니다");if(!["draft","rejected"].includes(r.status))fail(409,"이미 제출된 기록입니다");const miss=r.form.fields.filter(f=>f.required&&!(Array.isArray(r.data[f.key])?r.data[f.key].length:String(r.data[f.key]??"").trim())).map(f=>f.label);if(miss.length)fail(400,"필수 항목이 비었습니다: "+miss.join(", "));
    if(r.versions.some(v=>v.version===r.version))r.version++;r.versions.unshift({version:r.version,title:r.title,edited_by:me.name,edited_at:now(),note:"제출",data:clone(r.data)});r.submitted_at=now();
    if(r.form.needs_approval){recSet(r,"submitted");Object.assign(r,{decided_by:"",decided_at:null,decision_note:""});recLog(r,me,"검토 요청","");notify(leads().filter(i=>i!==me.id),"record",`검토 요청: ${r.number} ${r.title} (${me.name})`,r.number)}
    else{recSet(r,"approved");r.decided_by=me.name;r.decided_at=now();recLog(r,me,"확정","승인이 필요 없는 양식 — 제출과 동시에 확정");notify((r.data.attendees||[]).filter(i=>i!==me.id),"record",`기록 확정: ${r.number} ${r.title} (${me.name})`,r.number)}return {status:r.status,status_ko:r.status_ko}}
  if(act==="withdraw"){if(!own||r.status!=="submitted")fail(409,"작성자가 검토 요청 중인 기록만 취하할 수 있습니다");recSet(r,"draft");recLog(r,me,"취하","검토 요청을 거두고 작성 중으로 되돌림");return {ok:true}}
  lead(me);if(r.status!=="submitted")fail(409,`검토 요청 상태의 기록만 ${act==="approve"?"승인":"반려"}할 수 있습니다`);if(act==="reject"&&!note)fail(400,"반려 사유를 적어 주세요");recSet(r,act==="approve"?"approved":"rejected");r.decided_by=me.name;r.decided_at=now();r.decision_note=note;recLog(r,me,act==="approve"?"확정":"반려",note);if(!own)notify([r.author_id],"record",`${act==="approve"?"확정":"반려"}되었습니다: ${r.number} ${r.title}`,r.number);return {ok:true,self_approved:own}}],
["POST",/^\/api\/records\/(\d+)\/actions-to-tasks$/,(me,a)=>{const r=rec(a[0],me);if(r.form_key!=="meeting"||r.status!=="approved")fail(409,"확정된 회의록만 작업으로 옮길 수 있습니다");let n=0;(r.data.actions||[]).forEach(x=>{if(x.task_id)return;const o=who(x.owner),id=next(S.tasks);
    S.tasks.push({id,role_key:o?o.role_key:NONE,title:x.text.slice(0,200),detail:`회의록 ${r.number}에서 옮김`,status:"todo",assignee_id:x.owner||null,due:x.due||"",blocked_reason:"",created_at:now(),updated_at:now(),wbs_id:"",start:"",day:"",deps:"",output:"",done_when:"",note:"",who_raw:"",done_at:null,requester_id:null});x.task_id=id;n++;
    if(x.owner&&x.owner!==me.id)notify([x.owner],"task",`회의록 ${r.number}의 할 일이 작업에 올라왔습니다: ${x.text.slice(0,60)}`,r.number)});if(n)recLog(r,me,"작업 생성",`액션 아이템 ${n}건을 작업으로 옮김`);return {created:n}}],
["PATCH",/^\/api\/handoff\/(\w+)$/,(me,a,b)=>{const h=S.handoff.find(x=>x.id===a[0])||fail(404,"없는 항목");if(b.done!=null){if(h.auto)fail(400,"자동 판정 항목은 직접 체크할 수 없습니다 (조건을 채우면 자동으로 체크됩니다)");h.done=!!b.done}if(b.note!=null)h.note=b.note;log(me,"handoff",`이관 항목 ${h.id} 수정`);return {ok:true}}],
["POST",/^\/api\/checks\/run$/,()=>one("/api/checks/latest",1)],
["PATCH",/^\/api\/members\/(\d+)$/,(me,a,b)=>{const m=who(+a[0])||fail(404,"없는 구성원"),self=m.id===me.id&&Object.keys(b).every(k=>["ai_tool","github_login","role_label"].includes(k)),ld=me.is_pm&&Object.keys(b).every(k=>k==="role_key");if(!me.is_admin&&!self&&!ld)fail(403,"허브 관리자만 바꿀 수 있습니다 (리더는 맡은 단계, 본인은 역할 이름·사용 AI·GitHub 아이디만 바꿀 수 있음)");
  ["name","role_key","role_label","ai_tool","github_login"].forEach(k=>{if(b[k]!=null)m[k]=String(b[k]).trim()});["is_pm","is_admin"].forEach(k=>{if(b[k]!=null)m[k]=b[k]?1:0});
  log(me,"member",`구성원 수정: ${m.name} → {${["name","ai_tool","github_login","is_pm","is_admin","role_key","role_label"].filter(k=>b[k]!=null).map(k=>`'${k}': '${m[k]}'`).join(", ")}}`);return {...pick(m),id:m.id}}],
["PATCH",/^\/api\/projects\/main$/,(me,a,b)=>{admin(me);if(b.title)S.title=cut(b.title,40);else fail(403,OFF);return GETS["/api/projects"](me)}],
["POST",/^\/api\/me\/avatar$/,(me,a,b)=>{who(me.id).avatar=b.data_url||"";return {avatar:b.data_url||""}}],
["POST",/^\/api\/guidebot\/chat$/,(me,a,b)=>{const m=(b.message||"").toLowerCase(),ks=Object.keys(T.get).filter(k=>k.startsWith("ask:")),hit=ASK.find(([w])=>w.some(x=>m.includes(x))),k=hit&&ks.find(x=>x.includes(hit[1]));
  return (k&&one(k,me.id))||{reply:"체험판의 길잡이는 화면 위치에 관한 질문에만 답합니다. '계약은 어디에서 봐?', '내가 할 일이 뭐야?'처럼 물어보세요.",actions:[]}}],
["POST",/^\/api\/(guest\/track|me\/ai-skip|logout)$/,()=>({ok:true})],
];
const ASK=[[["안녕","도움","무엇을 할 수","뭐 할 수"],"안녕"],[["할 일","다음","지금"],"내가 할 일"],[["제안","ai"],"AI 제안"],[["승격","모델"],"모델 승격"],[["계약"],"계약은"],[["보고"],"업무보고"],[["일정","wbs","간트","달력"],"일정은"],[["공지"],"공지는"],[["자료"],"자료실"],[["권한","리더","관리자"],"권한"],[["채팅","대화"],"채팅은"],[["점수표","현황"],"점수표"]];
function event(b){const title=titled(b.title),day=b.start||"",day_end=b.end||day;if(!/^\d{4}-\d\d-\d\d$/.test(day)||!/^\d{4}-\d\d-\d\d$/.test(day_end))fail(400,"시작하는 날을 YYYY-MM-DD 로 적어 주세요");if(day_end<day)fail(400,"끝나는 날이 시작하는 날보다 빠릅니다");return {title,day,day_end,note:cut(b.note,500)}}
function ev(me,id){const e=S.calendar.find(x=>x.id===+id)||fail(404,"없는 일정입니다");if(e.member_id!==me.id&&!me.is_pm&&!me.is_admin)fail(403,"일정은 넣은 사람과 리더·관리자만 고치거나 지울 수 있습니다");return e}
function finalReport(me,r){log(me,"report",`일일 보고 확정 (${r.date})`);if((r.blockers||"").trim())notify(leads().filter(i=>i!==me.id),"blocked",`${me.name} 보고의 막힌 점: ${r.blockers.trim()}`,"report:"+r.date)}
function compare(meta,base){const m=meta.metrics,b=base.metrics,ds={},iss=[];["recall","precision","f1","ap"].forEach(k=>ds[k]=Math.round((m[k]-b[k])*1e4)/1e4);if(ds.recall<-.01)iss.push({level:"error",text:`재현율이 ${Math.abs(ds.recall).toFixed(3)} 떨어졌습니다 — 놓치는 위험 상황이 늘어납니다`});
  ["precision","f1","ap"].forEach(k=>{if(ds[k]<-.02)iss.push({level:"warn",text:`${k} 가 ${Math.abs(ds[k]).toFixed(3)} 떨어졌습니다`})});return {base_version:base.version,deltas:ds,issues:iss,needs_confirm:iss.some(i=>i.level!=="info")}}
const GUEST_OK=/^\/api\/(feedback$|guest\/track|inbox\/read|me\/credentials|logout)/;
/* 요청 하나: {code, body} */
function handle(id,method,url,body){load();const [path,qs]=url.split("?"),q={};new G.URLSearchParams(qs||"").forEach((v,k)=>q[k]=v);
  try{
    if(path==="/api/ping")return {code:200,body:{ok:true,name:"viewops",version:"2.0",hub_id:"체험판",host:"체험판"}};
    if(path==="/api/namecards")return {code:200,body:T.cards.map(c=>({...c,avatar:(who(c.id)||{}).avatar||""}))};
    if(path==="/api/namecard-login"){return who(body.member_id)?{code:200,body:{session:"trial-"+body.member_id}}:{code:404,body:{detail:"없는 카드입니다"}}}
    const me=who(id);if(!me)fail(401,"다시 로그인해 주세요");
    if(method!=="GET"&&me.is_guest&&!GUEST_OK.test(path))fail(403,"게스트 계정은 보기만 할 수 있습니다");
    if(method==="GET"){const blocked=one(url,id)||one(path,id);if(blocked&&blocked.__err)fail(...blocked.__err);if(GETS[path])return {code:200,body:clone(GETS[path](me,q))}}
    for(const [m,rx,fn] of RX){const g=m===method&&path.match(rx);if(g){const out=fn(me,g.slice(1).map(G.decodeURIComponent),body||{},q);if(method!=="GET")save();return {code:200,body:clone(out)}}}
    if(method==="GET"){const x=one(url,id)??one(path,id);if(x!==undefined)return x&&x.__text!==undefined?{code:200,text:x.__text}:{code:200,body:clone(x)};
      (T.missing=T.missing||[]).push(url);fail(404,"체험판에 포함되지 않은 자료입니다")}
    fail(403,OFF)
  }catch(e){if(e&&e.code)return {code:e.code,body:{detail:e.detail}};throw e}}
const api={handle,reset(){box.del(KEY);S=null},state:()=>(load(),S),OFF,clock};
if(typeof module!=="undefined"&&module.exports){module.exports=api;return}
/* ---------- 화면에 잇기 ---------- */
load();G.Date=FakeDate;G.TRIAL=api;
const realFetch=G.fetch.bind(G),json=(x,code)=>new G.Response(JSON.stringify(x),{status:code||200,headers:{"content-type":"application/json"}});
const sessId=h=>{const s=h&&(h["X-Session"]||(h.get&&h.get("X-Session")))||"";return +(s.match(/^trial-(\d+)$/)||[])[1]||0};
const dataUrl=b=>new Promise((ok,no)=>{const r=new G.FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
async function file(id,path){const n=path.match(/library\/(\d+)\//)[1],b=S.blobs[n],f=T.files[n],x=S.library.find(l=>l.id===+n);if(!x||(!b&&!f))return json({detail:"파일을 찾을 수 없습니다. 창을 닫거나 처음 상태로 되돌리면 직접 올린 파일은 사라집니다"},404);
  try{return await realFetch(b||f.src)}catch(e){return json({detail:"파일을 직접 열어 보는 경우(file://)에는 미리보기를 제공하지 않습니다. 웹 주소로 접속해 주세요"},404)}}
G.fetch=async function(u,o){o=o||{};const url=String(u&&u.url||u);if(!url.startsWith("/api/"))return /^(https?:)?\/\/(127\.0\.0\.1|localhost)/.test(url)&&!url.startsWith(G.location.origin)?Promise.reject(new TypeError("체험판")):realFetch(u,o);
  const id=sessId(o.headers),m=(o.method||"GET").toUpperCase();
  if(/^\/api\/library\/\d+\/download/.test(url)){load();return file(id,url)}
  if(url==="/api/ai/chat")return new G.Response(["delta","done"].map(t=>JSON.stringify({t,text:AIOFF})+"\n").join(""),{status:200});
  if(url.startsWith("/api/library/file")&&m==="POST"){load();const q=new G.URLSearchParams(url.split("?")[1]),me=who(id);if(!me||me.is_guest)return json({detail:"게스트 계정은 보기만 할 수 있습니다"},403);const b=o.body;if(b.size>3e6)return json({detail:"체험판에는 3MB 이하의 파일만 올릴 수 있습니다"},413);
    const n=next(S.library),fn=q.get("name")||"파일";S.library.push({id:n,kind:"file",title:(q.get("title")||fn.replace(/\.[^.]+$/,"")).slice(0,120),category:q.get("category")||"",filename:fn,url:"",size:b.size,member_id:me.id,created_at:now()});S.blobs[n]=await dataUrl(b);log(me,"library","자료 올림: "+fn);save();return json({id:n})}
  let body=null;try{body=o.body?JSON.parse(o.body):null}catch(e){}
  const im=url.match(/^\/api\/feedback\/(\d+)\/image/),r=handle(id,m,url,body);
  if(im&&r.code===200)return realFetch(r.body.image);
  return r.text!==undefined?new G.Response(r.text,{status:200,headers:{"content-type":"text/markdown; charset=utf-8"}}):json(r.body,r.code)};
/* 처음 여는 창은 리더로 들어간다. 바깥 틀(index.html)이 보는 사람·테마·처음 상태로를 이 창에 전한다 */
const ls=(k,v)=>{try{if(v===undefined)return G.localStorage.getItem(k);v===null?G.localStorage.removeItem(k):G.localStorage.setItem(k,v)}catch(e){return null}};
const wanted=new G.URLSearchParams(G.location.search).get("as"),cur=ls("vh_sess")||"";
if(wanted&&who(+wanted))ls("vh_sess","trial-"+wanted);else if(!/^trial-\d+$/.test(cur)||!who(+cur.slice(6)))ls("vh_sess","trial-2");
ls("vh_tour","1");ls("vh_ghost_hello","1");ls("vh_token",null);
const tell=start=>{try{if(G.parent!==G)G.parent.postMessage({trial:"now",start:start===true,id:+((ls("vh_sess")||"").slice(6))||0,dark:G.document.documentElement.dataset.theme==="dark"},"*")}catch(e){}};
G.addEventListener("message",e=>{if(e.source!==G.parent||!e.data)return;const d=e.data;
  if(d.trial==="as"){ls("vh_sess","trial-"+d.id);G.location.replace(G.location.pathname+"#today");G.location.reload()}
  /* [휴대폰]을 고르면 손가락으로 쓰는 기기처럼 휴대폰 화면의 규칙(PC 전용 안내)까지 적용한다 */
  if(d.trial==="phone")try{const real=G.matchMedia("(pointer:coarse)").matches,on=!!d.on||real;if(MB.t.matches!==on){MB.t={matches:on,addEventListener(){}};mbFlip()}}catch(e){}
  if(d.trial==="reset"){api.reset();G.location.replace(G.location.pathname+"#today");G.location.reload()}});
G.document.addEventListener("DOMContentLoaded",()=>{tell(true);new G.MutationObserver(()=>tell()).observe(G.document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  /* 비밀번호 칸은 비워 두어도 들어간다 */
  const go=G.doCard;if(go)G.doCard=function(){const p=G.document.getElementById("lp");if(p&&!p.value)p.value="trial";return Promise.resolve(go.apply(this,arguments)).then(()=>tell())};
  /* 더미 자료의 링크(예시 주소·저장소)는 열지 않는다 */
  G.document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[href]");if(a&&/^https?:\/\/(example\.com|github\.com\/example-team|hub\.example\.com)/.test(a.href)){e.preventDefault();e.stopPropagation();if(G.toast)G.toast("체험판의 예시 링크입니다")}},true)});
/* 창을 닫을 때 보내는 기록은 받지 않는다 */
if(G.navigator&&G.navigator.sendBeacon)try{G.navigator.sendBeacon=()=>true}catch(e){}
})(typeof window!=="undefined"?window:globalThis);
