/* 게스트·멘토 피드백·게스트 접속 기록 (hub/guests.py 와 짝)
   - GLOG: 게스트 화면만, 접속(방문)마다 머문 시간(보이는 창에서 2분 안에 움직임이 있을 때만 30초씩)과 연 화면·누른 버튼을 모아
         10초·30초마다 /api/guest/track 로 보낸다. 창을 닫거나 숨기면 남은 것을 keepalive 로 보낸다(세션은 헤더로만).
   - FB: 게스트(또는 관리자)용 주석 도구. 화면 글을 드래그해 고르면 [피드백 달기], 아래 막대의 [구역 캡처]는
         끌어서 고른 구역을 그림으로 잘라(html2canvas-pro, MIT — static/vendor/html2canvas-pro-LICENSE.txt) 의견과 함께 남긴다.
   - vFeedback: [피드백] 탭(팀은 답글·반영함, 멘토는 내 피드백). teamGuests: 설정 → 게스트(관리자만: 주소·만들기·목록·접속 기록).
   index.html 의 api·go·esc·toast·I·fmt·HEADS·ME·SESS·tab 을 쓴다. */
"use strict";

function isGuest(){return !!(ME&&ME.is_guest)}
function canFeedback(){return !!(ME&&(ME.is_guest||ME.is_admin))}   // 게스트는 모두 멘토와 같은 권한
const GUEST_PAGE=/^\/guest\/?$/.test(location.pathname);
const GUEST_WRITE=["/api/me/credentials","/api/logout","/api/guest/track","/api/inbox/read","/api/dash/ticket"];
function guestWriteOk(path){const p=path.split("?")[0];return GUEST_WRITE.includes(p)||(p.startsWith("/api/feedback")&&canFeedback())}
function durKo(s){s=Math.max(0,Math.round(s||0));if(s<60)return s+"초";const m=Math.floor(s/60);if(m<60)return m+"분"+(s%60&&m<10?" "+(s%60)+"초":"");const h=Math.floor(m/60);return h+"시간"+(m%60?" "+(m%60)+"분":"")}
function clockKo(t){const d=new Date(t*1000),p=n=>String(n).padStart(2,"0");return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`}
function uaKo(ua){ua=ua||"";const os=/iPhone|iPad/.test(ua)?"iPhone·iPad":/Android/.test(ua)?"안드로이드":/Windows/.test(ua)?"윈도우":/Mac OS/.test(ua)?"맥":/Linux/.test(ua)?"리눅스":"";
  const br=/Edg\//.test(ua)?"Edge":/Whale/.test(ua)?"웨일":/SamsungBrowser/.test(ua)?"삼성 인터넷":/Chrome\//.test(ua)?"크롬":/Firefox\//.test(ua)?"파이어폭스":/Safari\//.test(ua)?"사파리":"";
  return [os,br].filter(Boolean).join(" · ")||"알 수 없음"}
function tabName(k){if(k==="today"||k==="dash")return "홈";return (HEADS[k]||[({today:"홈",tasks:"작업",report:"보고",chat:"채팅",records:"기록",checks:"점검",models:"모델·데이터",handoff:"이관",contracts:"계약"})[k]||k])[0]}

/* ---------------- 게스트 접속 기록 ---------------- */
const GLOG={on:false,visit:0,q:[],act:0,last:Date.now(),timers:[],
  start(){if(this.on||!isGuest())return;this.on=true;
    try{this.visit=+sessionStorage.getItem("vh_gvisit")||0}catch(e){this.visit=0}
    this.push("login","접속 · "+((ME.project&&ME.project.title)||""),tab);
    document.addEventListener("click",this.onClick,true);
    ["pointerdown","keydown","wheel","touchstart","mousemove"].forEach(ev=>addEventListener(ev,this.onAct,{passive:true,capture:true}));
    document.addEventListener("visibilitychange",this.onVis);addEventListener("pagehide",this.onHide);
    this.timers=[setInterval(()=>this.tick(),30000),setInterval(()=>{if(this.q.length)this.flush()},10000)];
    this.flush()},
  stop(){if(!this.on)return;this.push("leave","나가기",tab);this.send(true);this.on=false;this.timers.forEach(clearInterval);this.timers=[];
    document.removeEventListener("click",this.onClick,true);document.removeEventListener("visibilitychange",this.onVis);removeEventListener("pagehide",this.onHide);
    try{sessionStorage.removeItem("vh_gvisit")}catch(e){}this.visit=0},
  onAct(){GLOG.last=Date.now()},
  tick(){if(document.visibilityState==="visible"&&Date.now()-this.last<120000)this.act+=30;this.flush()},
  push(k,label,route){if(!this.on)return;this.q.push({k,label:String(label||"").replace(/\s+/g," ").trim().slice(0,120),route:String(route||""),t:Date.now()});if(this.q.length>=40)this.flush()},
  view(k){this.push("view",tabName(k),k)},
  onClick(e){const el=e.target.closest&&e.target.closest("button,a,summary,select,[role=button],[role=tab],[onclick],label.btn");if(!el||el.closest("#fbdlg,#fbov"))return;
    let lab=el.getAttribute("aria-label")||el.getAttribute("title")||el.innerText||el.value||el.dataset.guide||el.tagName.toLowerCase();
    GLOG.push("click",lab.slice(0,80),tab)},
  onVis(){if(document.visibilityState==="hidden")GLOG.send(true)},
  onHide(){GLOG.push("leave","창 닫음",tab);GLOG.send(true)},
  flush(){return this.send(false)},
  async send(keep){if(!this.on||!SESS)return;const ev=this.q.splice(0),act=this.act;this.act=0;
    if(!ev.length&&!act&&this.visit)return;
    const body=JSON.stringify({visit:this.visit,active:act,events:ev});
    try{const r=await fetch("/api/guest/track",{method:"POST",keepalive:!!keep,headers:{"X-Session":SESS,"Content-Type":"application/json"},body});
      if(r.ok){const j=await r.json();this.visit=j.visit||0;try{sessionStorage.setItem("vh_gvisit",String(this.visit))}catch(e){}}}
    catch(e){if(!keep){this.q.unshift(...ev);this.act+=act}}}};

/* ---------------- 게스트 화면 준비(start 에서 부름) ---------------- */
function guestStart(){
  document.body.classList.toggle("guest",isGuest());
  let bar=document.getElementById("guestbar");
  if(!isGuest()){if(bar)bar.remove();}
  else{if(!bar){bar=document.createElement("div");bar.id="guestbar";bar.className="guestbar";bar.setAttribute("role","note");const m=document.getElementById("main");m.parentNode.insertBefore(bar,m)}
    bar.innerHTML=`${I("eye","s")}<span><b>보기 전용</b> · ${esc((ME.project&&ME.project.title)||"")} · 화면의 글을 고르거나 아래 [구역 캡처]로 피드백을 남길 수 있습니다</span>`;
    GLOG.start()}
  if(isGuest())FB.mount();else FB.unmount()}   // 주석 도구 막대는 게스트 화면에만(관리자는 서버 권한만 있음)
function guestStop(){GLOG.stop();FB.unmount();document.body.classList.remove("guest");const b=document.getElementById("guestbar");if(b)b.remove()}

/* 게스트 접속 주소(/guest)의 로그인: 아이디(이름)·비밀번호, 이용 기록 안내 */
function guestLoginHtml(){return `<p class="mute" style="margin:6px 0 10px">관리자에게 받은 아이디와 비밀번호로 들어오세요.</p>
  <label for="gu_id">아이디</label><input type="text" id="gu_id" autocomplete="username" spellcheck="false" autocapitalize="off" placeholder="이름" onkeydown="if(event.key==='Enter')$('#gu_pw').focus()">
  <label for="gu_pw">비밀번호</label><input type="password" id="gu_pw" autocomplete="current-password" onkeydown="if(event.key==='Enter')doGuest()">
  <button class="btn pri go" id="gobtn" onclick="doGuest()">들어가기</button>
  <p class="small mute gnote">게스트 계정은 보기만 할 수 있습니다. 처음 들어오면 새 비밀번호를 정합니다. 접속 시간과 누른 메뉴는 허브 운영 관리자에게 기록됩니다.</p>`}
async function doGuest(){const u=$("#gu_id").value.trim(),p=$("#gu_pw").value;if(!u||!p)return showLerr("아이디와 비밀번호를 넣어 주세요.");
  const b=$("#gobtn");b.disabled=true;b.textContent="확인 중…";
  try{const r=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:u,password:p})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){showLerr(typeof j.detail==="string"?j.detail:"들어갈 수 없습니다");$("#gu_pw").value="";$("#gu_pw").focus()}
    else await enter(j.session)}
  catch(e){SESS="";showLerr("허브에 연결할 수 없습니다")}
  finally{const g=$("#gobtn");if(g){g.disabled=false;g.textContent="들어가기"}}}

/* ---------------- 멘토 피드백(주석) 도구 ---------------- */
const FB={on:false,cur:null,dlg:null,
  mount(){if(this.on)return;this.on=true;
    const bar=document.createElement("div");bar.id="fbbar";bar.setAttribute("role","toolbar");bar.setAttribute("aria-label","피드백 도구");
    bar.innerHTML=`<span class="fbt">피드백</span><button class="btn sm" id="fb_text" type="button" onclick="FB.hintText()">${I("text-cursor","s")}<span>글 골라 달기</span></button><button class="btn sm" id="fb_area" type="button" onclick="FB.area()">${I("scan","s")}<span>구역 캡처</span></button><button class="btn sm pconly" type="button" onclick="FB.mine()">${I("message-square-text","s")}<span>내 피드백</span></button>`;
    document.body.appendChild(bar);
    const pop=document.createElement("button");pop.id="fbpop";pop.type="button";pop.className="hide";pop.innerHTML=`${I("message-square-text","s")} 피드백 달기`;
    pop.addEventListener("mousedown",e=>e.preventDefault());pop.onclick=()=>this.openText();document.body.appendChild(pop);
    const d=document.createElement("div");d.id="fbdlg";d.className="hide";d.setAttribute("role","dialog");d.setAttribute("aria-modal","true");d.setAttribute("aria-labelledby","fbdlg_t");
    d.addEventListener("click",e=>{if(e.target===d)this.close()});document.body.appendChild(d);this.dlg=d;
    document.addEventListener("mouseup",this.onUp);document.addEventListener("keyup",this.onUp);document.addEventListener("keydown",this.onKey);
    document.addEventListener("selectionchange",this.onSel);document.body.classList.add("has-fb");
    addEventListener("scroll",this.hidePop,{passive:true,capture:true})},
  unmount(){if(!this.on)return;this.on=false;["fbbar","fbpop","fbdlg","fbov"].forEach(id=>{const e=document.getElementById(id);if(e)e.remove()});
    document.removeEventListener("mouseup",this.onUp);document.removeEventListener("keyup",this.onUp);document.removeEventListener("keydown",this.onKey);
    document.removeEventListener("selectionchange",this.onSel);document.body.classList.remove("has-fb")},
  onUp(){setTimeout(()=>FB.sel(),10)},
  onSel(){clearTimeout(FB._st);FB._st=setTimeout(()=>{if(matchMedia("(pointer: coarse)").matches)FB.sel()},400)},   // 휴대폰: 길게 눌러 고르기
  onKey(e){if(e.key!=="Escape")return;if(FB.esc())e.stopImmediatePropagation()},      // 자료를 크게 보던 창까지 같이 닫히지 않게
  esc(){if(document.getElementById("fbov")){FB.endArea();return true}if(FB.dlg&&!FB.dlg.classList.contains("hide")){FB.close();return true}return false},
  hidePop(){const p=document.getElementById("fbpop");if(p)p.classList.add("hide")},
  mine(){const x=document.querySelector(".dv #dvc");if(x)x.click();FBOPEN=false;go("feedback")},      // 자료를 크게 보던 중이면 닫고
  hintText(){toast("화면의 글을 끌어서(휴대폰은 길게 눌러) 고르면 그 옆에 [피드백 달기]가 나옵니다")},
  sel(){if(!this.on||(this.dlg&&!this.dlg.classList.contains("hide"))||document.getElementById("fbov"))return;
    const s=getSelection(),pop=document.getElementById("fbpop");
    if(!s||s.isCollapsed||!s.rangeCount)return pop.classList.add("hide");
    const txt=s.toString().replace(/\s+/g," ").trim();
    const r=s.getRangeAt(0),n=r.commonAncestorContainer,el=n.nodeType===1?n:n.parentElement;
    if(txt.length<2||!el||!el.closest("#main")||el.closest("input,textarea,select"))return pop.classList.add("hide");
    const b=r.getBoundingClientRect();this.cur={quote:txt.slice(0,1200),place:this.placeOf(el)};
    pop.classList.remove("hide");const w=pop.offsetWidth,h=pop.offsetHeight;
    pop.style.left=Math.max(8,Math.min(innerWidth-w-8,b.right-w/2))+"px";pop.style.top=(b.bottom+8+h>innerHeight?Math.max(8,b.top-h-8):b.bottom+8)+"px"},
  placeOf(el){const h=tabName(tab);const c=el&&el.closest(".card,section,.page-head,.dvbox");const t=c&&c.querySelector("h1,h2,h3");const s=t?t.innerText.replace(/\s+/g," ").trim().slice(0,60):"";return s&&s!==h?`${h} · ${s}`:h},
  openText(){this.hidePop();if(!this.cur)return;this.open({kind:"text",quote:this.cur.quote,place:this.cur.place})},
  area(){if(document.getElementById("fbov"))return;this.hidePop();
    const ov=document.createElement("div");ov.id="fbov";ov.setAttribute("role","dialog");ov.setAttribute("aria-label","캡처할 구역 고르기");
    ov.innerHTML=`<div class="fbovhint">끌어서 캡처할 구역을 고르세요 · Esc 로 그만두기</div><div id="fbbox" class="hide"></div>`;document.body.appendChild(ov);
    let sx=0,sy=0,drag=false;const box=ov.querySelector("#fbbox");
    const pos=(x,y)=>{const l=Math.min(sx,x),t=Math.min(sy,y);Object.assign(box.style,{left:l+"px",top:t+"px",width:Math.abs(x-sx)+"px",height:Math.abs(y-sy)+"px"})};
    ov.addEventListener("pointerdown",e=>{drag=true;sx=e.clientX;sy=e.clientY;box.classList.remove("hide");pos(sx,sy);try{ov.setPointerCapture(e.pointerId)}catch(_){}});
    ov.addEventListener("pointermove",e=>{if(drag)pos(e.clientX,e.clientY)});
    ov.addEventListener("pointerup",e=>{if(!drag)return;drag=false;const x=Math.min(sx,e.clientX),y=Math.min(sy,e.clientY),w=Math.abs(e.clientX-sx),h=Math.abs(e.clientY-sy);
      this.endArea();if(w<16||h<16)return toast("구역이 너무 작습니다. 조금 더 크게 끌어 주세요",true);this.capture({x:Math.round(x),y:Math.round(y),w:Math.round(w),h:Math.round(h)})})},
  endArea(){const o=document.getElementById("fbov");if(o)o.remove()},
  async capture(r){
    const cx=r.x+r.w/2,cy=r.y+r.h/2,place=this.placeOf(document.elementFromPoint(cx,cy));
    const rect={...r,vw:innerWidth,vh:innerHeight,sx:Math.round(scrollX),sy:Math.round(scrollY)};
    let image="";document.documentElement.style.cursor="progress";
    try{
      if(!window.html2canvas)await new Promise((ok,no)=>{const s=document.createElement("script");s.src="static/vendor/html2canvas-pro.min.js";s.onload=ok;s.onerror=()=>no(new Error("load"));document.head.appendChild(s)});
      const skip=new Set(["fbbar","fbpop","fbdlg","fbov","gbtn","gpanel","gcard","gspot","guestbar-x"]);
      const bg=getComputedStyle(document.body).backgroundColor;
      const cv=await html2canvas(document.body,{x:r.x+scrollX,y:r.y+scrollY,width:r.w,height:r.h,scale:Math.min(2,devicePixelRatio||1),backgroundColor:bg,logging:false,useCORS:true,
        ignoreElements:el=>skip.has(el.id)||(el.classList&&(el.classList.contains("toast")||el.classList.contains("guide-layer")))});
      const lost=await this.frames(cv,r,cv.width/r.w);
      if(lost)toast(`'${lost}' 부분은 다른 사이트 화면이라 그림에 담지 못했습니다. 내용에 어느 부분인지 적어 주세요`,true);
      let c=cv;const max=1400;if(c.width>max){const k=max/c.width,d=document.createElement("canvas");d.width=max;d.height=Math.round(c.height*k);d.getContext("2d").drawImage(c,0,0,d.width,d.height);c=d}
      for(const q of [0.85,0.7,0.55]){image=c.toDataURL("image/jpeg",q);if(image.length<1500000)break}
      if(image.length>=1500000)image=""}
    catch(e){image=""}
    document.documentElement.style.cursor="";
    this.open({kind:"area",image,rect,place})},
  /* 캡처한 구역 안의 틀(iframe): 자료 보기 틀은 스스로 그린 그림을 받아 그 자리에 얹고, 구글 문서처럼 다른 사이트 화면은 담을 수 없어 그 자리에 적어 둔다 */
  async frames(cv,r,s){let lost="";const g=cv.getContext("2d");
    for(const f of document.querySelectorAll("iframe")){const b=f.getBoundingClientRect(),x=Math.max(r.x,b.left),y=Math.max(r.y,b.top),w=Math.min(r.x+r.w,b.right)-x,h=Math.min(r.y+r.h,b.bottom)-y;
      if(w<2||h<2||getComputedStyle(f).visibility==="hidden")continue;
      const own=new URL(f.src||"about:blank",location.href);if(own.origin===location.origin&&!own.pathname.endsWith("/viewer.html"))continue;      // 같은 출처 틀은 html2canvas 가 그린다
      const im=own.origin===location.origin?await this.frameShot(f,{x:x-b.left-f.clientLeft,y:y-b.top-f.clientTop,w,h},s):null;
      g.save();g.setTransform(1,0,0,1,0,0);const X=(x-r.x)*s,Y=(y-r.y)*s,W=w*s,H=h*s;
      if(im)g.drawImage(im,X,Y,W,H);
      else{lost=f.title||"이";g.fillStyle="#e8e8e8";g.fillRect(X,Y,W,H);g.fillStyle="#444";g.font=`${13*s}px sans-serif`;g.textAlign="center";g.fillText("이 부분은 그림에 담을 수 없는 화면입니다",X+W/2,Y+H/2,W*.9)}
      g.restore()}
    return lost},
  frameShot(f,rect,scale){return new Promise(ok=>{const id=Math.random().toString(36).slice(2);let t;
    const end=v=>{clearTimeout(t);removeEventListener("message",on);ok(v)};
    const on=e=>{if(e.source!==f.contentWindow||!e.data||e.data.vh!=="shot"||e.data.id!==id)return;const u=e.data.image;
      if(typeof u!=="string"||!u.startsWith("data:image/png;base64,"))return end(null);const i=new Image();i.onload=()=>end(i);i.onerror=()=>end(null);i.src=u};
    addEventListener("message",on);t=setTimeout(()=>end(null),8000);f.contentWindow.postMessage({vh:"shot",id,rect,scale},"*")})},
  open(o){this.cur=o;const d=this.dlg;
    const body=o.kind==="text"?`<blockquote class="fbq">${esc(o.quote)}</blockquote>`
      :o.image?`<img class="fbprev" alt="캡처한 화면 구역" src="${o.image}">`:`<div class="hint-box warn">이 구역은 그림으로 담지 못했습니다. 위치(화면·좌표)와 의견만 남깁니다.</div>`;
    d.innerHTML=`<div class="fbcard"><h2 id="fbdlg_t">피드백 남기기</h2><p class="small mute" style="margin:0 0 10px">화면: <b>${esc(o.place||tabName(tab))}</b></p>${body}
      <label for="fb_title">제목 <span class="small mute">(비우면 내용 첫 줄)</span></label><input type="text" id="fb_title" maxlength="80" autocomplete="off" placeholder="한 줄로 요약해 주세요" onkeydown="if(event.key==='Enter'&&!event.isComposing){event.preventDefault();document.getElementById('fb_note').focus()}">
      <label for="fb_note">내용</label><textarea id="fb_note" rows="5" maxlength="2000" placeholder="무엇을 어떻게 바꾸면 좋을지 적어 주세요"></textarea>
      <div class="row" style="margin-top:12px"><button class="btn pri" id="fb_send" type="button" onclick="FB.send()">보내기</button><button class="btn" type="button" onclick="FB.close()">취소</button></div></div>`;
    d.classList.remove("hide");document.getElementById("fb_title").focus()},
  close(){if(this.dlg)this.dlg.classList.add("hide");this.cur=null},
  async send(){const o=this.cur;if(!o)return;const title=document.getElementById("fb_title").value.trim(),nt=document.getElementById("fb_note"),note=nt.value.trim();if(!note){nt.focus();return toast("내용을 적어 주세요",true)}
    const b=document.getElementById("fb_send");b.disabled=true;
    try{await api("POST","/api/feedback",{kind:o.kind,route:tab,place:o.place||"",quote:o.quote||"",title,note,image:o.image||"",rect:o.rect||{}});
      GLOG.push("feedback",(o.place||tabName(tab))+" · "+(title||note).slice(0,40),tab);this.close();try{getSelection().removeAllRanges()}catch(e){}
      toast("피드백을 보냈습니다. 팀에게 알림이 갑니다");FBSEL=0;if(tab==="feedback")render(true)}
    catch(e){toast(e.message||String(e),true);b.disabled=false}},
  /* 피드백을 남긴 화면으로 가서 고른 글을 잠깐 표시한다(구역 캡처는 그때 스크롤 위치로) */
  async goTo(f){await go(f.route||"today");await new Promise(r=>setTimeout(r,350));
    if(f.kind==="area"&&f.rect&&f.rect.w){scrollTo(f.rect.sx||0,f.rect.sy||0);const m=document.createElement("div");m.className="fbmarkbox";
      Object.assign(m.style,{left:f.rect.x+"px",top:f.rect.y+"px",width:f.rect.w+"px",height:f.rect.h+"px"});document.body.appendChild(m);setTimeout(()=>m.remove(),3500);return}
    const q=(f.quote||"").replace(/\s+/g," ").trim().slice(0,30);if(!q)return;
    const w=document.createTreeWalker(document.getElementById("main"),NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode())){const t=n.nodeValue.replace(/\s+/g," ");const i=t.indexOf(q.slice(0,Math.min(q.length,20)));
      if(i>=0){const el=n.parentElement;el.scrollIntoView({block:"center",behavior:"smooth"});el.classList.add("fbflash");setTimeout(()=>el.classList.remove("fbflash"),3500);return}}
    toast("그 글이 지금 화면에는 없습니다(내용이 바뀌었을 수 있습니다)")}};

/* ---------------- [피드백] 탭: 공지사항·자료실과 같은 게시판(왼쪽 목록, 오른쪽 내용) ---------------- */
let FBF="open",FBD=null,FBSEL=0,FBOPEN=false;   // FBOPEN: 휴대폰에서 목록 대신 내용을 보는 중
const fbPill=f=>f.status==="done"?`<span class="pill ok">반영함</span>`:`<span class="pill wn">열림</span>`;
function fbSel(id){FBSEL=id;FBOPEN=MB.on();render(true).then(()=>{if(MB.on())scrollTo(0,0)})}
function fbRow(f){return `<button type="button" class="hb-row ${f.id===FBSEL?"on":""}" ${f.id===FBSEL?'aria-current="true"':""} onclick="fbSel(${f.id})"><span class="t">${esc(f.title)}</span><span class="d">${esc(f.author)} · ${fmt(f.ts)}${f.kind==="area"?" · 캡처":""}${f.reply?" · 답글":""}</span>${fbPill(f)}</button>`}
function fbView(f){
  const what=f.kind==="area"?(f.has_image?`<button type="button" class="fbimgbtn" onclick="fbZoom(${f.id})" aria-label="캡처 그림 크게 보기"><img class="fbimg" data-fbimg="${f.id}" alt="캡처한 화면 구역"></button>`:`<p class="small mute">그림 없이 위치만 남긴 피드백</p>`)
    :`<blockquote class="fbq">${esc(f.quote)}</blockquote>`;
  const reply=f.reply?`<div class="fbreply"><b>${esc(f.reply_name||"팀")}</b> <span class="small mute">${f.reply_at?fmt(f.reply_at):""}</span><div>${esc(f.reply)}</div></div>`:"";
  const manage=FBD.can_manage?`<div class="fbact"><label for="fbr${f.id}" style="margin:0">답글</label><textarea id="fbr${f.id}" rows="2" maxlength="1000" placeholder="멘토에게 남길 답글">${esc(f.reply)}</textarea>
      <div class="row" style="justify-content:flex-end;gap:8px">${ME.is_admin?`<button class="btn quiet" type="button" onclick="fbDel(${f.id})">지우기</button>`:""}<button class="btn" type="button" onclick="fbReply(${f.id})">답글 저장</button>${f.status==="done"?`<button class="btn" type="button" onclick="fbStatus(${f.id},'open')">다시 열기</button>`:`<button class="btn pri" type="button" onclick="fbStatus(${f.id},'done')">반영함</button>`}</div></div>`
    :f.mine&&f.status==="open"?`<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn quiet" type="button" onclick="fbDel(${f.id})">지우기</button></div>`:"";
  return `<div class="fbitem" id="fbi${f.id}" tabindex="-1"><div class="fbhead"><h2>${esc(f.title)}</h2>${fbPill(f)}</div>
    <div class="fbmeta small mute"><span>${esc(f.author)} · ${fmt(f.ts)} · ${f.kind==="area"?"구역 캡처":"고른 글"} · ${esc(f.place||tabName(f.route))}</span>${MB.lim()&&!mbOk(f.route||"today")?"":`<button class="btn sm" type="button" onclick="fbGo(${f.id})">그 화면 보기</button>`}</div>
    <p class="fbnote">${esc(f.note)}</p>${what}${reply}${manage}</div>`}
async function vFeedback(){
  if(FBSEE){FBF="all";FBSEL=FBSEE;FBOPEN=true}
  const d=await api("GET","/api/feedback"+(FBF==="all"?"":"?status="+FBF));FBD=d;
  if(!d.items.some(f=>f.id===FBSEL)){FBSEL=d.items.length?d.items[0].id:0;FBOPEN=false}
  const seg=`<div class="seg fbseg" role="group" aria-label="피드백 거르기" data-guide="feedback-filter">${[["open",`열림 ${d.counts.open}`],["done",`반영함 ${d.counts.done}`],["all","전체"]].map(([v,n])=>`<button class="${FBF===v?"on":""}" onclick="FBF='${v}';render()">${n}</button>`).join("")}</div>`;
  const how=d.can_write&&isGuest()?"화면의 글을 끌어서(휴대폰은 길게 눌러) 고르면 [피드백 달기]가 나오고, 아래 막대의 [구역 캡처]로 화면 일부를 잘라 제목과 내용을 적어 남길 수 있습니다. 팀이 답글을 달거나 반영하면 알림이 옵니다."
    :"답글을 달고, 반영했으면 [반영함]으로 표시하세요. 멘토에게 알림이 갑니다.";
  const none=FBF==="open"?"열린 피드백이 없습니다.":FBF==="done"?"반영한 피드백이 없습니다.":"아직 피드백이 없습니다.",cur=fbItem(FBSEL);
  return `<div class="grid md2 fbtwo${FBOPEN?" open":""}"><div class="card" data-guide="feedback-list">${seg}${d.items.map(fbRow).join("")||`<p class="small mute" style="margin:0">${none}</p>`}</div>
  <div class="card nbody" id="fbbody" data-guide="feedback-body" aria-live="polite">${cur?fbView(cur):`<p class="mute" style="margin:0">${how}</p>`}${cur&&isGuest()?`<p class="small mute" style="margin:16px 0 0">${how}</p>`:""}</div></div>`}
vFeedback.after=async()=>{
  if(FBSEE){const el=document.getElementById("fbi"+FBSEE);FBSEE=0;if(el){el.scrollIntoView({block:"nearest"});el.focus({preventScroll:true});el.classList.add("fbflash");setTimeout(()=>el.classList.remove("fbflash"),3500)}else toast("그 피드백은 지워졌거나 볼 수 없습니다",true)}
  for(const img of document.querySelectorAll("img[data-fbimg]")){try{const r=await api("GET",`/api/feedback/${img.dataset.fbimg}/image`,null,true);img.src=URL.createObjectURL(await r.blob())}catch(e){}}};
function fbItem(id){return FBD&&FBD.items.find(x=>x.id===id)}
function fbGo(id){const f=fbItem(id);if(f)FB.goTo(f)}
function fbZoom(id){const img=document.querySelector(`img[data-fbimg="${id}"]`);if(!img||!img.src)return;
  const o=document.createElement("div");o.className="fbzoom";o.setAttribute("role","dialog");o.setAttribute("aria-label","캡처 그림");o.tabIndex=-1;
  o.innerHTML=`<img alt="캡처한 화면 구역" src="${img.src}"><button class="btn sm" type="button">닫기</button>`;
  const close=()=>o.remove();o.addEventListener("click",close);o.addEventListener("keydown",e=>{if(e.key==="Escape")close()});document.body.appendChild(o);o.focus()}
async function fbReply(id){const v=document.getElementById("fbr"+id).value;await guard(async()=>{await api("PATCH",`/api/feedback/${id}`,{reply:v});toast("답글을 저장했습니다");render(true)})}
async function fbStatus(id,s){await guard(async()=>{await api("PATCH",`/api/feedback/${id}`,{status:s});toast(s==="done"?"반영함으로 표시했습니다":"다시 열었습니다");render(true)})}
async function fbDel(id){if(!confirm("이 피드백을 지울까요?"))return;await guard(async()=>{await api("DELETE",`/api/feedback/${id}`);render(true)})}

/* ---------------- 설정 → 게스트 (관리자만) ---------------- */
let GDATA=null,GSEL=0;
async function teamGuests(){
  const d=await api("GET","/api/guests");GDATA=d;GROW=0;
  const cur=(PJ&&PJ.current)||"main",sel=d.projects.some(p=>p.key==="p2")&&cur==="main"?"p2":cur;
  const add=`<div class="card pconly" data-guide="guest-add" data-nofit style="overflow-x:auto;grid-column:1/-1"><div class="row mhead"><h2>게스트 만들기</h2></div>
    <p class="small mute" style="margin:0 0 8px">한 줄에 한 명씩 칸을 채웁니다. 만들면 로그인 화면에 <b>이름 카드</b>가 팀원 뒤에 생기고('팀원' 자리에 꼬리표), 처음 비밀번호로 들어와 새 비밀번호(8자 이상)를 정합니다. 비밀번호는 암호화되어 관리자도 다시 볼 수 없습니다. 게스트는 모두 모든 화면을 보고, 피드백을 남기고, 자료를 내려받을 수 있습니다.</p>
    <table class="mtable guadd"><thead><tr><th>아이디(이름)</th><th>처음 비밀번호</th><th>카드 이름</th><th>꼬리표</th><th></th></tr></thead><tbody id="gu_rows">${guRow(0)}</tbody></table>
    <div class="row" style="margin-top:8px;justify-content:space-between"><button class="btn sm" type="button" onclick="guAddRow()">+ 한 줄 더</button>
      <span class="row" style="gap:6px"><label for="gu_proj" style="margin:0">볼 수 있는 프로젝트</label><select id="gu_proj">${d.projects.map(p=>`<option value="${esc(p.key)}" ${p.key===sel?"selected":""}>${esc(p.title)}</option>`).join("")}</select><button class="btn pri" type="button" id="gu_go" onclick="guestBulk()">만들기</button></span></div></div>`;
  const chips=d.guests.map(g=>`<button type="button" class="gchip" data-gid="${g.id}" onclick="guestOpen(${g.id})" aria-label="${esc(g.name)} 설정 열기">${avatarHtml({name:g.card_name||g.name})}<b>${esc(g.card_name||g.name)}</b><small>${esc(g.badge||"게스트")}</small>${g.first?`<span class="gdot" title="첫 접속 대기"></span>`:""}</button>`).join("");
  const list=`<div class="card" data-guide="guest-list" style="grid-column:1/-1"><div class="row mhead"><h2>게스트 <span class="small mute">${d.guests.length}명</span></h2>
      <button class="btn sm icon" type="button" data-guide="guest-activity" onclick="guestLog(0)" aria-label="게스트 접속 기록 보기" title="접속 기록 보기">${I("clock")}</button></div>
    ${d.guests.length?`<div class="gchips" role="list">${chips}</div><p class="small mute" style="margin:6px 0 0">아이콘을 누르면 그 게스트의 설정이 열립니다. 점은 아직 처음 접속 전입니다.<span class="mbonly">게스트 만들기는 PC의 [설정 → 게스트]에서 합니다.</span></p>`:`<p class="mute" style="margin:0">아직 게스트가 없습니다.</p>`}</div>`;
  return `<div class="grid setg">${add}${list}</div>`}
/* 게스트 만들기 칸: 한 줄 = 아이디·처음 비밀번호·카드 이름·꼬리표(고르기) */
const GBADGES=[["","기본(게스트)"],["MENTOR","MENTOR · 멘토"],["COACH","COACH · 코치"],["MTR","MTR · 멘토"],["MGR","MGR · 매니저"]];
function badgeOpt(v){const has=GBADGES.some(b=>b[0]===(v||""));return (has?"":`<option value="${esc(v)}" selected>${esc(v)}</option>`)+GBADGES.map(([k,l])=>`<option value="${k}" ${k===(v||"")?"selected":""}>${esc(l)}</option>`).join("")}
let GROW=0;
function guRow(i){return `<tr class="gurow">
  <td><input type="text" class="gu-name" maxlength="30" autocomplete="off" spellcheck="false" aria-label="${i+1}번째 게스트 아이디(이름)" placeholder="예) 김유진"></td>
  <td><input type="text" class="gu-pw" maxlength="100" autocomplete="off" spellcheck="false" aria-label="${i+1}번째 게스트 처음 비밀번호" placeholder="처음 비밀번호"></td>
  <td><input type="text" class="gu-card" maxlength="30" autocomplete="off" spellcheck="false" aria-label="${i+1}번째 게스트 카드에 보일 이름(비우면 아이디)" placeholder="비우면 아이디"></td>
  <td><select class="gu-badge" aria-label="${i+1}번째 게스트 카드 꼬리표">${badgeOpt("")}</select></td>
  <td><button class="btn sm quiet" type="button" aria-label="${i+1}번째 줄 지우기" onclick="guDelRow(this)">✕</button></td></tr>`}
function guAddRow(){GROW++;const b=document.querySelector("#gu_rows");b.insertAdjacentHTML("beforeend",guRow(GROW));b.lastElementChild.querySelector(".gu-name").focus()}
function guDelRow(b){const box=document.querySelector("#gu_rows");if(box.children.length<=1){b.closest("tr").querySelectorAll("input[type=text]").forEach(x=>x.value="");return}b.closest("tr").remove()}
function guestModal(title,body,okText,onOk,wide){const m=document.createElement("div");m.className="modal";
  m.innerHTML=`<div class="box" role="dialog" aria-modal="true" aria-labelledby="gm_t" style="width:min(${wide?760:520}px,96vw);max-height:88vh;overflow:auto"><h2 id="gm_t" style="margin-top:0">${title}</h2>${body}
    <div class="row" style="margin-top:12px;justify-content:flex-end;gap:8px"><button class="btn" type="button" id="gm_c">${okText?"취소":"닫기"}</button>${okText?`<button class="btn pri" type="button" id="gm_ok">${okText}</button>`:""}</div></div>`;
  document.body.appendChild(m);const back=document.activeElement;
  const close=()=>{document.removeEventListener("keydown",key);m.remove();if(back&&back.isConnected&&back.focus)back.focus({preventScroll:true})};
  const key=e=>{if(e.key==="Escape")close()};document.addEventListener("keydown",key);
  m.addEventListener("click",e=>{if(e.target===m)close()});
  m.querySelector("#gm_c").onclick=close;if(okText)m.querySelector("#gm_ok").onclick=async()=>{if(await onOk(m))close()};
  m.close=close;const f=m.querySelector("input,select,button");if(f)f.focus();return m}
/* 게스트 하나의 설정 창: 카드 이름·꼬리표·볼 프로젝트 + 상태·접속 요약 + 비밀번호 다시 정하기·접속 기록·지우기 */
function guestOpen(id){const d=GDATA,g=(d.guests||[]).find(x=>x.id===id);if(!g)return;
  const projOpt=d.projects.map(p=>`<option value="${esc(p.key)}" ${p.key===g.project?"selected":""}>${esc(p.title)}</option>`).join("");
  const m=guestModal(`${avatarHtml({name:g.card_name||g.name},"sm")} ${esc(g.name)} <span class="small mute">아이디 ${esc(g.username||g.name)}</span>`,`
    <div class="gform">
      <label for="gs_card">카드 이름</label><input type="text" id="gs_card" maxlength="30" value="${esc(g.card_name)}" placeholder="${esc(g.name)}">
      <label for="gs_badge">꼬리표</label><select id="gs_badge">${badgeOpt(g.badge)}</select>
      <label for="gs_proj">볼 수 있는 프로젝트</label><select id="gs_proj">${projOpt}</select>
      <label for="gs_pw">처음 비밀번호 다시 정하기</label><input type="text" id="gs_pw" maxlength="100" autocomplete="off" spellcheck="false" placeholder="비우면 그대로">
    </div>
    <p class="small" style="margin:10px 0 0">${g.first?`<span class="pill wn">첫 접속 대기</span>`:`<span class="pill ok">사용 중</span>`} 마지막 접속 ${g.last_seen?fmt(g.last_seen):"없음"} · 접속 ${g.visits}번 · 머문 시간 ${g.active_sec?durKo(g.active_sec):"없음"}</p>
    <p class="small" style="margin:8px 0 0">피드백 디스코드 <button class="btn sm" type="button" id="gs_hook" data-guide="guest-discord">${g.discord?`연결됨 ${esc(g.discord)}`:"웹훅 잇기"}</button></p>
    <div class="row" style="margin-top:10px;gap:8px"><button class="btn sm" type="button" id="gs_log">${I("clock")} 접속 기록</button><button class="btn sm danger quiet" type="button" id="gs_del">지우기</button></div>`,"저장",async()=>{
      const card=$("#gs_card").value.trim(),badge=$("#gs_badge").value,proj=$("#gs_proj").value,pw=$("#gs_pw").value;
      if(pw&&pw.trim()!==pw){toast("비밀번호 앞뒤에 빈칸을 쓸 수 없습니다",true);return false}
      let ok=false;await guard(async()=>{
        const body={};if(card!==(g.card_name||""))body.card_name=card;if(badge!==(g.badge||""))body.badge=badge;if(proj!==g.project)body.project=proj;
        if(Object.keys(body).length)await api("PATCH",`/api/guests/${g.id}`,body);
        if(pw)await api("POST","/api/guests/bulk",{guests:[{name:g.name,password:pw}],project:proj});
        ok=true;toast(pw?"저장하고 처음 비밀번호를 다시 정했습니다":"저장했습니다");render(true)});return ok});
  if(MB.lim())m.querySelector("#gm_c").focus();   // 휴대폰: 자판을 바로 띄우지 않는다
  $("#gs_log").onclick=()=>{m.close();guestLog(g.id)};
  $("#gs_hook").onclick=()=>{m.close();guestHook(g.name,!!g.discord)};
  $("#gs_del").onclick=async()=>{m.close();await guestDel(g.id)}}
/* 접속 기록 창(모든 게스트 또는 한 명) */
async function guestLog(id){let act;try{act=await api("GET","/api/guests/activity"+(id?`?member_id=${id}`:""))}catch(e){return toast(e.message||"접속 기록을 불러올 수 없습니다",true)}
  const KO={login:"접속",view:"화면",click:"누름",feedback:"피드백",leave:"떠남"};
  const who=id?((GDATA.guests||[]).find(g=>g.id===id)||{}).name||"지운 게스트":"";
  const visits=act.visits.map(v=>{const nv=v.items.filter(e=>e.kind==="view").length,nc=v.items.filter(e=>e.kind==="click").length;
    return `<details class="gvisit"><summary><b>${esc(v.name)}</b> <span>${fmt(v.started_at)}</span> <span class="pill">머문 시간 ${durKo(v.active_sec)}</span> <span class="small mute">접속 유지 ${durKo(v.duration_sec)} · 화면 ${nv} · 누름 ${nc} · ${esc(uaKo(v.ua))}${v.project_title?" · "+esc(v.project_title):""}</span></summary>
      <ol class="gev">${v.items.map(e=>`<li><span class="t">${clockKo(e.ts)}</span><span class="k k-${esc(e.kind)}">${KO[e.kind]||esc(e.kind)}</span><span class="l">${esc(e.label)}</span>${e.route?`<span class="r small mute">${esc(tabName(e.route))}</span>`:""}</li>`).join("")||'<li class="mute">기록 없음</li>'}</ol></details>`}).join("");
  const m=guestModal(`접속 기록${who?` · ${esc(who)}`:" · 모든 게스트"}`,`<p class="small mute" style="margin:0 0 10px">관리자에게만 보입니다. 머문 시간은 창을 띄워 두고 2분 안에 움직임이 있던 시간만 셉니다. 30분 넘게 신호가 없으면 다음 접속으로 나눕니다.</p>
    <div class="glog">${visits||'<p class="mute" style="margin:0">아직 접속 기록이 없습니다.</p>'}</div>
    ${id?`<button class="btn sm" type="button" id="gl_all" style="margin-top:8px">모든 게스트</button>`:""}`,"",null,true);
  const all=m.querySelector("#gl_all");if(all)all.onclick=()=>{m.close();guestLog(0)}}
async function guestBulk(){const proj=document.querySelector("#gu_proj").value;const guests=[];
  for(const r of document.querySelectorAll("#gu_rows .gurow")){
    const name=r.querySelector(".gu-name").value.trim(),pw=r.querySelector(".gu-pw").value,card=r.querySelector(".gu-card").value.trim(),badge=r.querySelector(".gu-badge").value;
    if(!name&&!pw&&!card)continue;
    if(!name){toast("아이디(이름)를 적어 주세요",true);return false}
    if(pw&&pw.trim()!==pw){toast(`${name}: 비밀번호 앞뒤에 빈칸을 쓸 수 없습니다`,true);return false}
    const g={name,password:pw,badge};if(card)g.card_name=card;guests.push(g)}
  if(!guests.length){toast("게스트를 한 명 이상 적어 주세요",true);return false}
  let ok=false;await guard(async()=>{const r=await api("POST","/api/guests/bulk",{guests,project:proj});ok=true;
    toast(`게스트 ${r.created}명을 만들고 ${r.guests.length-r.created}명을 고쳤습니다`);render(true)});return ok}
async function guestPatch(id,body){await guard(async()=>{await api("PATCH",`/api/guests/${id}`,body);toast("바꿨습니다");render(true)})}
/* 멘토가 피드백을 남기면 이 웹훅의 이름·사진으로 디스코드 채널에 카드가 올라간다 */
function guestHook(name,on){const m=document.createElement("div");m.className="modal";m.setAttribute("role","dialog");m.setAttribute("aria-label",name+" 디스코드 웹훅");
  m.innerHTML=`<div class="box"><h2 style="margin-top:0">${esc(name)} · 디스코드 웹훅</h2><p class="small mute">이 멘토가 피드백을 남기면 의견·고른 글·캡처 그림과 바로가기가 이 채널에 올라갑니다. 보낸 이름과 사진은 디스코드의 웹훅 설정을 따릅니다. 같은 주소를 여러 사람에게 이으면 카드에 작성자가 함께 표시됩니다.</p>
    <label for="gh_url">웹훅 주소</label><input type="password" id="gh_url" autocomplete="off" placeholder="${on?"바꿀 때만 새 주소를 붙여 넣으세요":"https://discord.com/api/webhooks/…"}">
    <div class="row" style="margin-top:12px"><button class="btn pri" data-a="save" type="button">저장</button>${on?'<button class="btn" data-a="test" type="button">시험 발송</button><button class="btn bad" data-a="off" type="button">해제</button>':""}<button class="btn quiet" data-a="x" type="button">닫기</button></div></div>`;
  const put=async(u,t)=>guard(async()=>{await api("PUT","/api/settings",{mentor_webhooks:{[name]:u}});m.remove();toast(t);await render(true);const g=(GDATA.guests||[]).find(x=>x.name===name);if(g)guestOpen(g.id)});
  m.addEventListener("keydown",e=>{if(e.key==="Escape")m.remove()});
  m.addEventListener("click",async e=>{const a=e.target===m?"x":e.target.dataset&&e.target.dataset.a;
    if(a==="x")m.remove();else if(a==="save"){const u=m.querySelector("#gh_url").value.trim();if(!u)return toast("웹훅 주소를 넣어 주세요",true);await put(u,"이었습니다")}
    else if(a==="off")await put("","해제했습니다");
    else if(a==="test")await guard(async()=>{const r=await api("POST","/api/settings/test-discord?mentor="+encodeURIComponent(name));r.ok?toast("디스코드로 시험 카드를 보냈습니다"):toast("실패: "+r.error,true)})});
  document.body.appendChild(m);m.querySelector("#gh_url").focus()}
async function guestDel(id){const g=((GDATA&&GDATA.guests)||[]).find(x=>x.id===id),name=g?g.name:"이";if(!await confirmBox(`${name} 게스트를 지울까요? 접속 기록과 남긴 피드백은 남습니다.`,"지우기",true))return;await guard(async()=>{await api("DELETE",`/api/guests/${id}`);render(true)})}
