/* 파일 끌어다 놓기 — 허브에서 파일을 첨부하는 모든 곳의 규칙: [고르기] 버튼이 있으면 그 자리에 끌어다 놓아도 된다.
   - 화면에 보이는 input[type=file] 은 자동으로 받는 자리가 된다(그 칸이 든 창·카드 전체). 놓으면 그 칸에 파일을 넣고 change 를 보내므로
     고르기로 넣은 것과 똑같이 처리된다. 형식(accept)·개수(multiple)도 그 칸의 것을 따른다. 새 첨부 칸을 만들 때 따로 할 일은 없다.
   - 고르기 칸이 창을 열어야 나오는 곳은 data-drop="이름" 을 달고 DROP.on.이름 = 파일들을 받아 창을 여는 함수로 적는다(자료실).
   - 창이 떠 있으면 그 창만, 받는 자리가 화면에 하나뿐이면 어디에 놓아도 그 자리로 간다.
   - 받는 자리가 아닌 곳에 놓아도 브라우저가 그 파일을 열어 허브 화면이 사라지지 않게 막는다. 놓기만으로 서버에 올라가지는 않는다. */
const DROP={on:{},marks:[],zones:[],timer:0,inner:false,
  has(e){return !DROP.inner&&!!e.dataTransfer&&[...e.dataTransfer.types].includes("Files")},
  seen(el){const r=el.getBoundingClientRect();return r.width>0&&r.height>0},
  find(){
    const top=[...document.querySelectorAll('.modal,[aria-modal="true"]')].filter(DROP.seen).pop(),root=top||document,out=[];
    for(const el of root.querySelectorAll("[data-drop]"))if(DROP.on[el.dataset.drop]&&DROP.seen(el))out.push({el,many:true,accept:"",put:DROP.on[el.dataset.drop]});
    for(const inp of root.querySelectorAll("input[type=file]:not(:disabled)")){const el=inp.closest(".box,.card")||inp.parentElement;
      if(DROP.seen(el))out.push({el,many:inp.multiple,accept:inp.accept,put:fs=>{const d=new DataTransfer();fs.forEach(f=>d.items.add(f));inp.files=d.files;inp.dispatchEvent(new Event("change",{bubbles:true}))}})}
    return out},
  at(e){return DROP.zones.find(z=>z.el.contains(e.target))||(DROP.zones.length===1?DROP.zones[0]:null)},
  show(){DROP.marks.forEach(m=>m.remove());
    DROP.marks=DROP.zones.map(z=>{const r=z.el.getBoundingClientRect(),m=document.createElement("div"),t=Math.max(0,r.top),l=Math.max(0,r.left);m.className="dropmark";m.setAttribute("aria-hidden","true");
      Object.assign(m.style,{left:l+"px",top:t+"px",width:Math.min(innerWidth,r.right)-l+"px",height:Math.max(44,Math.min(innerHeight,r.bottom)-t)+"px"});
      m.innerHTML="<span>여기에 파일을 놓으세요</span>";document.body.appendChild(m);return m})},
  end(){clearTimeout(DROP.timer);DROP.marks.forEach(m=>m.remove());DROP.marks=[];DROP.zones=[];document.body.classList.remove("filedrag")},
  /* 자료 보기 틀 위로 바로 들어온 끌기도 허브가 받도록 틀이 잠깐 비켜 선다(viewer.js 가 알려 줌) */
  start(){document.body.classList.add("filedrag");const zs=DROP.find(),same=zs.length===DROP.zones.length&&zs.every((z,i)=>z.el===DROP.zones[i].el);
    DROP.zones=zs;if(!same)DROP.show();             // 끄는 도중 화면이 새로 그려져도 지금 있는 자리로
    clearTimeout(DROP.timer);DROP.timer=setTimeout(DROP.end,1200)},
  fits(f,accept){const a=accept.split(",").map(s=>s.trim().toLowerCase()).filter(Boolean),n=f.name.toLowerCase(),t=(f.type||"").toLowerCase();
    return !a.length||a.some(x=>x[0]==="."?n.endsWith(x):x.endsWith("/*")?t.startsWith(x.slice(0,-1)):t===x)},
  kind(accept){if(/image\//.test(accept))return "사진(PNG·JPG·WebP)";return accept.split(",").map(s=>s.trim()).filter(s=>s[0]===".").map(s=>s.slice(1).toUpperCase()).join("·")},
  drop(e){const z=DROP.at(e),dt=e.dataTransfer,items=[...dt.items||[]].filter(i=>i.kind==="file");
    const dir=items.some(i=>{const n=i.webkitGetAsEntry&&i.webkitGetAsEntry();return n&&n.isDirectory}),fs=[...dt.files];DROP.end();
    if(!z)return;
    if(dir)return toast("폴더는 올릴 수 없습니다. 안의 파일을 골라 놓거나 압축해서 올려 주세요",true);
    if(!fs.length)return;
    if(!z.many&&fs.length>1)return toast("여기에는 파일을 하나만 놓아 주세요",true);
    if(!fs.every(f=>DROP.fits(f,z.accept)))return toast(`여기에는 ${DROP.kind(z.accept)} 파일만 넣을 수 있습니다`,true);
    z.put(fs)}};
/* 화면 안의 그림·글을 끄는 것(작업 카드 옮기기 포함)은 파일이 아니다 */
addEventListener("dragstart",()=>{DROP.inner=true},true);
addEventListener("dragend",()=>{DROP.inner=false},true);
addEventListener("pointermove",()=>{DROP.inner=false},true);      // 끌던 것이 사라져 dragend 가 안 와도 풀리게(끄는 동안에는 pointermove 가 없다)
for(const k of ["dragenter","dragover"])addEventListener(k,e=>{if(!DROP.has(e))return;e.preventDefault();DROP.start();
  const z=DROP.at(e);e.dataTransfer.dropEffect=z?"copy":"none";DROP.marks.forEach((m,i)=>m.classList.toggle("on",DROP.zones[i]===z))});
addEventListener("dragleave",e=>{if(DROP.has(e)&&!e.relatedTarget&&(e.clientX<=0||e.clientY<=0||e.clientX>=innerWidth||e.clientY>=innerHeight))DROP.end()});
addEventListener("drop",e=>{if(!DROP.has(e))return;e.preventDefault();DROP.zones=DROP.find();DROP.drop(e)});
