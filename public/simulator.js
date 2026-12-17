const $=id=>document.getElementById(id),board=$('board'),ctx=board.getContext('2d'),storage='luminancy.optical.lab.v5'
const s={pieces:[],selected:null,hover:null,sim:true,shift:false,tilt:18,tool:'pick',step:22.5,max:6,name:'White light',n:3,order:order.slice(),color:false,zoom:1,cx:23,cy:17}
const info={bg:document.createElement('canvas'),result:null,turns:new Map()}
let drag=null,manual=false,cam=0,historyList=[],future=[],keyboard={x:1,y:5},messageTimer,frame=0
const zoomLevels=[MIN_ZOOM,1/1024,1/512,1/256,1/128,1/64,1/32,1/16,.125,.175,.25,1/3,.4,.5,.625,.75,.875,1,1.125,1.25,1.5,1.75,2,2.5,3]
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
let pan=null
function clampView(){
 s.zoom=clamp(s.zoom,MIN_ZOOM,3)
 s.cx=clamp(s.cx,MIN,W-1)
 s.cy=clamp(s.cy,MIN,H-1)
}
function refreshView(){
 clampView()
 const q=Math.cos(s.tilt*D),h=Math.round(960*q),b=80*s.zoom
 if(info.bg.height!==h){board.height=info.bg.height=h;info.bg.width=1280}
 const id=[s.zoom,s.cx,s.cy,h].join()
 if(info.key!==id){
  info.key=id
  background(info.bg.getContext('2d'),b,q,640-b*s.cx,(480-b*s.cy)*q)
 }
 $('zoomLevel').textContent=(s.zoom<.01?(s.zoom*100).toFixed(2):Math.round(s.zoom*100))+'%'
 $('zoomIn').disabled=s.zoom>=3
 $('zoomOut').disabled=s.zoom<=.125
}
function zoomTo(z,e){
 const r=board.getBoundingClientRect()
 if(e){
  s.cx+=((e.clientX-r.left)/r.width-.5)*16*(1/s.zoom-1/z)
  s.cy+=((e.clientY-r.top)/r.height-.5)*12*(1/s.zoom-1/z)
 }
 s.zoom=z;refreshView()
 if(e)locate(e);else s.hover=null
 persist();draw()
}
function zoomStep(dir,e){
 if(dir<0&&s.zoom<=.125)return
 const z=dir>0?zoomLevels.find(v=>v>s.zoom+.00001):zoomLevels.slice().reverse().find(v=>v<s.zoom-.00001)
 if(z)zoomTo(z,e)
}
function center(){
 if(!s.pieces.length){s.cx=23;s.cy=17;zoomTo(1);return}
 const x=s.pieces.map(o=>o.x),y=s.pieces.map(o=>o.y)
 s.cx=(Math.min(...x)+Math.max(...x))/2;s.cy=(Math.min(...y)+Math.max(...y))/2
 const z=Math.min(1.5,16/(Math.max(...x)-Math.min(...x)+4),12/(Math.max(...y)-Math.min(...y)+4))
 zoomTo(zoomLevels.filter(n=>n<=z).pop()||MIN_ZOOM)
}
function setNumber(n){
 const custom=s.selected?.custom
 if(!custom||n<1||n>7||n===custom.n)return
 remember();custom.n=n;update()
}
function setMode(v){s.color=v;update()}
function tune(o,k,v){
 if(o?.t!=='S')return
 remember()
 if(v)o[k]=v;else delete o[k]
 update()
}
function splitterControls(o){
 $('lensBox').hidden=$('dampBox').hidden=o?.t!=='S'
 $('lens').value=o?.lens||'';$('damp').checked=!!o?.damp
}
function palette(){
 const custom=s.selected?.custom??{n:s.n,order:s.order}
 $('num').textContent=custom.n;$('nminus').disabled=custom.n===1;$('nplus').disabled=custom.n===7
 $('colorMode').setAttribute('aria-pressed',s.color)
 $('ghostMode').setAttribute('aria-pressed',!s.color)
 custom.order.forEach((v,i)=>{
  const b=$('palette').children[i]
  b.style.setProperty('--ink',colors[v]);b.classList.toggle('inactive',i>=custom.n)
  b.textContent=spectraNames[v]
  b.title=spectrumLabel(v)+(i<custom.n?' · active':' · inactive')+'. Click to make strongest.'
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',i<custom.n)
 })
}
for(let i=0;i<order.length;i++){
 const b=document.createElement('button')
 b.onclick=()=>{const custom=s.selected?.custom;if(custom&&i){remember();custom.order.unshift(custom.order.splice(i,1)[0]);update()}}
 $('palette').append(b)
}
for(const color of Object.keys(spectraNames))$('lens').add(new Option(spectrumLabel(color),color))
$('lens').onchange=e=>tune(s.selected,'lens',e.target.value)
$('damp').onchange=e=>tune(s.selected,'damp',e.target.checked)
$('zoomOut').onclick=()=>zoomStep(-1)
$('zoomIn').onclick=()=>zoomStep(1)
$('zoomLevel').onclick=()=>zoomTo(1)
$('zoomFit').onclick=center
$('home').onclick=()=>{const o=s.pieces.find(p=>p.t==='R')||s.selected;if(!o){center();return} s.cx=o.x;s.cy=o.y;zoomTo(1)}
$('nplus').onclick=()=>setNumber(s.selected.custom.n+1)
$('nminus').onclick=()=>setNumber(s.selected.custom.n-1)
$('colorMode').onclick=()=>setMode(true)
$('ghostMode').onclick=()=>setMode(false)

function notify(msg){$('message').textContent=msg;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('message').textContent='',3900)}
function at(x,y){return s.pieces.find(o=>o.x===x&&o.y===y)}
function serial(){return JSON.stringify({v:5,n:s.n,order:s.order,color:s.color,cx:s.cx,cy:s.cy,zoom:s.zoom,name:s.name,pieces:s.pieces,max:s.max,sim:s.sim,step:s.step,tilt:s.tilt,sel:s.pieces.indexOf(s.selected)})}
function persist(){try{localStorage.setItem(storage,serial());$('saveState').textContent='Saved locally'}catch{$('saveState').textContent='Save layout to keep edits'}}
function remember(){historyList.push(serial());if(historyList.length>180)historyList.shift();future.length=0}
function unpack(str){
 const v=JSON.parse(str)
 if(!v||![1,2,3,4,5].includes(v.v)||!Array.isArray(v.pieces)||v.pieces.length>MAX_PARTS||!Number.isInteger(v.max)||v.max<1||v.max>6||![0,18].includes(v.tilt)||![1,5,22.5].includes(v.step)||!Object.hasOwn(examples,v.name)||typeof v.sim!=='boolean')throw Error()
 if(v.v===1){
  for(const o of v.pieces){
   if(!o||!Number.isInteger(o.x)||!Number.isInteger(o.y)||o.x<0||o.y<0||o.x>=15||o.y>=11)throw Error()
   o.x+=OX;o.y+=OY
  }
  Object.assign(v,{v:2,n:clamp(v.pieces.filter(o=>o.t==='C').length||3,1,7),order:order.slice(),color:true,cx:23,cy:17,zoom:1})
 }
 if(!Number.isInteger(v.n)||v.n<1||v.n>7||typeof v.color!=='boolean'||!Array.isArray(v.order)||v.order.length!==7||!order.every(k=>v.order.includes(k))||![v.zoom,v.cx,v.cy].every(Number.isFinite)||v.zoom<MIN_ZOOM||v.zoom>3)throw Error()
 let keys=new Set(),r=0
 for(let o of v.pieces){
  if(!o||typeof o.t!=='string'||!Object.hasOwn(names,o.t)||!Number.isInteger(o.x)||!Number.isInteger(o.y)||o.x<MIN||o.x>=W||o.y<MIN||o.y>=H||!Number.isFinite(o.a)||o.a<0||o.a>360||keys.has(label(o.x,o.y)))throw Error()
  if(o.lens!==undefined&&(o.t!=='S'||!order.includes(o.lens))||o.damp!==undefined&&(o.t!=='S'||typeof o.damp!=='boolean'))throw Error()
  if(o.sample!==undefined&&(o.t!=='B'||typeof o.sample!=='string'||o.sample.length>188||! /^(items|blocks)\/[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(o.sample)))throw Error()
  if(o.custom!==undefined&&(o.t!=='B'||o.sample||!Array.isArray(o.custom?.order)||o.custom.order.length!==7||!order.every(c=>o.custom.order.includes(c))||!Number.isInteger(o.custom.n)||o.custom.n<1||o.custom.n>7))throw Error()
  if(o.tank!==undefined&&(o.t!=='R'||!Number.isInteger(o.tank)||o.tank<0||o.tank>4000))throw Error()
  if(o.fill!==undefined&&(o.t!=='C'||!Number.isInteger(o.fill)||o.fill<0||o.fill>collectorCapacity||o.fill>0&&!order.includes(o.stored)))throw Error()
  if(o.stored!==undefined&&(o.t!=='C'||!order.includes(o.stored)))throw Error()
  keys.add(label(o.x,o.y));if(o.t==='R')r++
 }
 if(r>1)throw Error()
 // Older layouts used an empty socket to stand in for the sample.
 // Only fill the first bare Platform crossed by the actual source beam.
 if(v.v<3&&!v.pieces.some(o=>o.t==='B')){
  const lines=trace(v.pieces,v.max,null,true).lines
  for(const line of lines){
   const dx=(line.X-line.x)/line.dist,dy=(line.Y-line.y)/line.dist
   let nearest=null,d=line.dist
   for(const o of v.pieces){
    if(o.t!=='P')continue
    const x=o.x-line.x,y=o.y-line.y,t=x*dx+y*dy
    if(t>0&&t<=d+1e-7&&Math.abs(x*dy-y*dx)<=.25){d=t;nearest=o}
   }
   if(nearest){nearest.t='B';break}
  }
 }
 v.v=5
 return v
}
function restore(v){
 info.turns.clear()
 s.pieces=v.pieces.map(o=>{
  const device=part(o.t,o.x,o.y,o.a)
  for(const k of ['lens','damp','sample','tank','stored','fill'])if(o[k]!==undefined)device[k]=o[k]
  if(o.t==='B'&&!o.sample)device.custom={n:o.custom?.n??v.n,order:[...(o.custom?.order??v.order)]}
  return device
 })
 Object.assign(s,{n:v.n,order:v.order.slice(),color:v.color,cx:v.cx,cy:v.cy,zoom:v.zoom,name:v.name,max:v.max,step:v.step,tilt:v.tilt,sim:v.sim})
 s.selected=Number.isInteger(v.sel)&&s.pieces[v.sel]||s.pieces[0]||null
 keyboard=s.selected?{x:s.selected.x,y:s.selected.y}:{x:1,y:5}
 cam=0;pan=null;s.hover=null;$('sampleSearch').value='';listSamples();drag=null;$('stage').classList.remove('drag');s.shift=false;manual=false;choose('pick');update()
}
function preset(name){
 const parts=setup(name),one=name==='Single color'
 restore({name,pieces:parts,n:counts[name],order:one?['Green','Red','Yellow','Violet','Cyan','Blue','Orange']:order.slice(),color:s.color,cx:23,cy:name==='Six splitters'?18:17,zoom:name==='Six splitters'?0.75:1,sel:one||name==='White light'?2:0,max:name==='Three collectors'?3:6,step:s.step,tilt:s.tilt,sim:true})
}
function back(list,target){
 if(!list.length)return
 target.push(serial());restore(unpack(list.pop()))
}
function hover(x,y){s.hover=x<MIN||x>=W||y<MIN||y>=H?null:{x,y,o:at(x,y)}}
function choose(tool){
 s.tool=tool
 for(const el of $('tools').children){el.classList.toggle('active',el.dataset.t===tool);el.setAttribute('aria-pressed',el.dataset.t===tool)}
 draw()
}
function select(o){
 if(o!==s.selected){cam=0;$('sampleSearch').value=''}
 s.selected=o||null
 if(o)keyboard={x:o.x,y:o.y}
 if(!rot(o?.t||'-'))manual=false
 listSamples();palette();inspect()
}
function inspect(){
 let o=s.selected
 splitterControls(o)
 const a=$('model').getContext('2d')
 if(o)hero($('model'),o.t,o.a,cam,o);else a.clearRect(0,0,400,340)
 $('modelBox').hidden=!o;$('current').textContent=o?names[o.t]:'Choose a device'
 sampleInspector(o)
 $('details').textContent=o?{P:'Choose a Sample or mount a device.',R:'Aim the white beam at a Sample.',B:'The first Sample in the beam supplies its Spectra.',M:'The reflective face redirects the beam.',S:'The input mark faces the incoming beam.',C:'Receives compatible pure Spectra from any direction.'}[o.t]:'Select or place a device.'
 $('pos').textContent=o?label(o.x,o.y):''
 $('manual').hidden=!o||!rot(o.t)||!(manual||matchMedia('(pointer: coarse)').matches)
 $('manualAngle').textContent=o?o.a+'°':''
 $('rotate').disabled=!o||!rot(o.t);$('detach').disabled=!o
 $('rotate').textContent=manual?'Hide rotation':'Rotate'
 $('detach').textContent=o?.t==='P'?'Remove base':'Detach'
}
function runControls(){
 const shot=info.shot
 $('extract').disabled=!shot&&!!blocked(info.projection)
 $('extract').textContent=shot?(shot.done?'Run again':'Stop'):'Extract'
 $('sim').setAttribute('aria-pressed',!shot&&s.sim)
 $('toggle').textContent=!shot&&s.sim?'ON':'OFF'
 $('simIcon').textContent=!shot&&s.sim?'Ⅱ':'▶'
 $('simBox').classList.toggle('off',!shot&&!s.sim)
 $('live').textContent=shot?(shot.done?(shot.failed?'Shutdown':'Complete'):'Running'):s.sim?'Preview':'Off'
 outcomes()
}
function extract(){
 const stop=info.shot&&!info.shot.done
 cancelTrial();routes()
 if(stop||blocked(info.projection)){runControls();draw();return}
 info.turns.clear()
 const shot=info.shot=newShot(info.projection),start=performance.now()
 sound('resonator_beam')
 function tick(now){
  if(info.shot!==shot)return
  const wasDone=shot.done,lastTick=Math.floor(shot.elapsed*10)
  advanceShot(shot,(now-start)/1000)
  if(shot.done&&!wasDone){
   if(shot.failed)sound('resonator_shutdown')
   runControls()
  }else if(!shot.done&&lastTick!==Math.floor(shot.elapsed*10))outcomes()
  draw()
  if(shot.elapsed<shot.duration+.4)requestAnimationFrame(tick)
 }
 runControls();requestAnimationFrame(tick)
}

function update(){
 cancelTrial()
 refreshView();palette()
 if(s.hover)hover(s.hover.x,s.hover.y)
 routes()
 runControls()
 $('max').textContent=s.max+(s.max<6?' (experimental)':'');$('minus').disabled=s.max<=1;$('plus').disabled=s.max>=6
 $('layouts').value=s.name;$('view').textContent=s.tilt?'Top view':'Tilt view'
 $('undo').disabled=!historyList.length;$('redo').disabled=!future.length
 for(const el of $('steps').children)el.classList.toggle('chosen',+el.dataset.v===s.step)
 inspect();persist();draw()
}
function draw(){
 if(!info.result)return
 if(frame)return
 frame=requestAnimationFrame(()=>{
 frame=0
 const o=s.hover?.o
 let show=!!(s.shift&&o&&rot(o.t))
 const hud=$('hud');hud.hidden=!show
 if(show){
  const ratio=.5+(o.x-s.cx)*s.zoom/16,vert=.5+(o.y-s.cy)*s.zoom/12
  $('hudName').textContent=names[o.t];$('angle').textContent=o.a+'°';$('delta').textContent=s.step+'° per step'
  $('ticks').style.backgroundPosition='calc(50% + '+(o.a/s.step%1*12)+'px) bottom'
  let w=board.clientWidth,h=board.clientHeight
  const x=Math.max(5,Math.min(w-hud.offsetWidth-5,ratio*w-hud.offsetWidth/2))
  const y=vert*h,gap=Math.max(20,h*s.zoom/15)
  hud.style.left=x+'px';hud.style.top=clamp(y>hud.offsetHeight+gap+8?y-hud.offsetHeight-gap:y+gap,2,h-hud.offsetHeight-3)+'px'
 }
 let target=s.hover||s.selected
 $('coords').textContent=target?label(target.x,target.y):'·'
 $('hint').textContent=show?'Release Shift to hide rotation.':(drag?.moved?'Release on a free tile or bare Platform.':s.tool==='pick'?(o?names[o.t]+'  ·  ':'')+(matchMedia('(pointer: coarse)').matches?'Tap a device to select it. Drag to move.':'Wheel to zoom · Shift + wheel to rotate · Drag empty space to pan'):s.tool==='del'?'Click to detach. Click a bare Platform to remove it.':'Place '+names[s.tool]+' on an empty tile or socket. Esc to finish.')
 const now=performance.now(),angles=visualAngles(now)
 const guide=angles.size&&s.sim&&!info.shot?trace(s.pieces,s.max,catalogState,true,angles):info.result
 drawScene(ctx,s,{...info,result:info.shot?.result??guide,angles,now})
 if(angles.size||(!document.hidden&&!info.shot&&(guide.sample||info.animateContents)&&!matchMedia('(prefers-reduced-motion: reduce)').matches))draw()
 if(drag?.moved&&s.hover){
  let q=Math.cos(s.tilt*D),x=640+(s.hover.x-s.cx)*80*s.zoom,y=480*q+((s.hover.y-s.cy)*80*q+Math.sin(s.tilt*D)*20)*s.zoom
  ctx.globalAlpha=.66;showPart(ctx,'P',x,y,73*s.zoom,0,s.tilt)
  if(drag.o.t!=='P')showPart(ctx,drag.o.t,x,y,73*s.zoom,drag.o.a,s.tilt)
  ctx.globalAlpha=1
 }
 })
}
function rotate(o,dir){
 if(!o||!rot(o.t))return
 const now=performance.now(),from=visualAngles(now).get(o)??o.a,pos=o.a/s.step
 const next=(dir>0?Math.floor(pos+1e-8)+1:Math.ceil(pos-1e-8)-1)*s.step
 if(next>360||next<0)return
 remember();o.a=next
 const delta=((o.a-from+540)%360)-180
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)info.turns.set(o,{from,to:from+delta,start:now})
 if(s.tool!=='pick')choose('pick')
 select(o);update()
}
function emptyPlatform(o){
 const {x,y}=o;for(const key of Object.keys(o))delete o[key];Object.assign(o,part('P',x,y))
}
function detach(o){
 if(!o)return
 remember()
 if(o.t==='P'){s.pieces.splice(s.pieces.indexOf(o),1);select(null)}
 else{emptyPlatform(o);select(o)}
 update()
}
function act(x,y){
 let o=at(x,y)
 if(s.tool==='del'){detach(o);return}
 if(s.tool==='pick'){select(o);draw();return}
 if(o&&o.t!=='P'){select(o);choose('pick');notify('Socket occupied. Detach first.');return}
 if(o&&s.tool==='P'){select(o);draw();return}
 remember()
 if(!o&&s.pieces.length>=MAX_PARTS){notify('Layout full. Remove a Platform to place another.');return}
 if(!o){o=part('P',x,y);s.pieces.push(o)}
 if(s.tool==='R'){
  let old=s.pieces.find(v=>v.t==='R')
  o.a=old?old.a:90;if(old){o.tank=old.tank;emptyPlatform(old)}
 }else o.a=s.tool==='M'?225:s.tool==='S'?90:0
 const sampleTool=s.tool==='B';o.t=sampleTool?'P':s.tool;select(o);update();if(sampleTool)$('sampleSearch').focus()
}
function locate(e){
 const r=board.getBoundingClientRect()
 const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height
 if(u<0||u>=1||v<0||v>=1){s.hover=null;return}
 const x=Math.round(s.cx+(u-.5)*16/s.zoom),y=Math.round(s.cy+(v-.5)*12/s.zoom)
 hover(x,y)
}
// Auto-scroll the camera while the pointer carries a Platform near any edge.
function edgePan(e){
 const d=drag
 if(!d||!d.moved)return
 d.pointer={clientX:e.clientX,clientY:e.clientY}
 if(d.scrolling)return
 const tick=now=>{
  if(d!==drag||!d.moved)return
  d.scrolling=false
  const r=board.getBoundingClientRect(),p=d.pointer
  const velocity=v=>Math.sign(v)*Math.min(1,Math.max(0,(Math.abs(v)-.415)/.085))**2
  const dx=velocity((p.clientX-r.left)/r.width-.5),dy=velocity((p.clientY-r.top)/r.height-.5)
  if(!dx&&!dy){d.last=0;return}
  const dt=d.last?clamp(now-d.last,0,50)/1000:1/60
  d.last=now
  s.cx+=dx*10*dt/s.zoom;s.cy+=dy*8*dt/s.zoom
  refreshView();locate(p);draw()
  d.scrolling=true;requestAnimationFrame(tick)
 }
 d.scrolling=true;requestAnimationFrame(tick)
}

let spacePan=false
board.onpointermove=e=>{
 if(pan){
  if(pan.id!==e.pointerId)return
  const dx=e.clientX-pan.x,dy=e.clientY-pan.y
  if(!pan.moved&&Math.hypot(dx,dy)<3)return
  pan.moved=true;s.hover=null
  s.cx=pan.cx-dx*16/(board.clientWidth*s.zoom);s.cy=pan.cy-dy*12/(board.clientHeight*s.zoom)
  clampView()
  if(!pan.pending){
   const p=pan;p.pending=true
   requestAnimationFrame(()=>{p.pending=false;if(pan===p){refreshView();draw()}})
  }
  return
 }
 const prev=s.hover
 locate(e)
 let changed=s.shift!==e.shiftKey;s.shift=e.shiftKey
 if(drag&&(!s.hover||drag.o!==s.hover.o)){drag.moved=true;$('stage').classList.add('drag')}
 if(drag)edgePan(e)
 if(prev?.x!==s.hover?.x||prev?.y!==s.hover?.y||drag||changed)draw()
}
board.onpointerleave=()=>{if(!drag){s.hover=null;draw()}}
board.oncontextmenu=e=>{e.preventDefault();locate(e);detach(s.hover?.o)}
board.onpointerdown=e=>{
 if(![0,1].includes(e.button)||!e.isPrimary||drag||pan)return
 board.focus({preventScroll:true});locate(e)
 if(e.button===1||spacePan||!s.hover?.o){
  e.preventDefault();pan={click:!spacePan&&e.button===0,x:e.clientX,y:e.clientY,cx:s.cx,cy:s.cy,id:e.pointerId,button:e.button}
  board.setPointerCapture(e.pointerId);$('stage').classList.add('drag');return
 }
 if(!s.hover)return
 const o=s.hover.o;s.shift=e.shiftKey
 if(o&&s.tool==='pick'){
  select(o);drag={o,moved:false,id:e.pointerId};board.setPointerCapture(e.pointerId);draw()
 }else act(s.hover.x,s.hover.y)
}
function endDrag(){if(drag?.moved)persist();if(pan){pan=null;refreshView();persist()}drag=null;$('stage').classList.remove('drag');draw()}
board.onpointercancel=endDrag
board.onpointerup=e=>{
 if(pan&&e.pointerId===pan.id){
  const click=!pan.moved&&pan.click&&Math.hypot(e.clientX-pan.x,e.clientY-pan.y)<4
  endDrag();locate(e);if(click&&s.hover)act(s.hover.x,s.hover.y);return
 }
 if(!drag||e.pointerId!==drag.id)return
 locate(e)
 if(drag.moved&&s.hover){
  const {x,y,o}=s.hover,from=drag.o
  if(!o||o.t==='P'&&from.t!=='P'){
   remember()
   if(o){Object.assign(o,from,{x,y});emptyPlatform(from);select(o)}
   else{from.x=x;from.y=y;select(from)}
   update()
  }else if(o!==from)notify('That position is occupied.')
 }
 endDrag()
}
let remainder=0,lastWheel=0,lastO
board.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||pan||drag)return
 if(!e.shiftKey){
  if(!e.deltaY)return
  e.preventDefault();s.shift=false
  const now=performance.now()
  if(now-lastWheel>160||lastO||remainder*e.deltaY<0)remainder=0
  lastO=null;lastWheel=now
  remainder+=e.deltaMode?Math.sign(e.deltaY)*80:e.deltaY
  if(Math.abs(remainder)>=40){zoomStep(-Math.sign(remainder),e);remainder=0}
  return
 }
 locate(e);s.shift=true
 const o=s.hover?.o
 if(!o||!rot(o.t))return
 e.preventDefault()
 const delta=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX
 const now=performance.now()
 if(now-lastWheel>170||lastO!==o||remainder*delta<0)remainder=0
 lastWheel=now;lastO=o
 remainder+=e.deltaMode?Math.sign(delta)*80:delta
 if(Math.abs(remainder)>=28){rotate(o,-Math.sign(remainder));remainder=0}
 draw()
},{passive:false})
document.addEventListener('keydown',e=>{
 if($('guide').open)return
 if(e.key==='Shift'){s.shift=true;draw();return}
 if(e.key==='Escape'){choose('pick');manual=false;inspect();endDrag();return}
 if(e.ctrlKey||e.metaKey){
  if(['z','y'].includes(e.key.toLowerCase())){e.preventDefault();(e.key.toLowerCase()==='y'||e.shiftKey?$('redo'):$('undo')).click()}
  return
 }
 if(e.code==='Space'&&(e.target===board||e.target===document.body)){
  e.preventDefault();spacePan=true;return
 }
 if(e.target!==board)return
 if(e.key.startsWith('Arrow')){
  e.preventDefault()
  if(e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){rotate(s.hover?.o||s.selected,e.key==='ArrowRight'?1:-1);return}
  let x=Math.max(MIN,Math.min(W-1,keyboard.x+(e.key==='ArrowRight')-(e.key==='ArrowLeft')))
  let y=Math.max(MIN,Math.min(H-1,keyboard.y+(e.key==='ArrowDown')-(e.key==='ArrowUp')))
  keyboard={x,y}
  s.cx=clamp(s.cx,x-8/s.zoom+1,x+8/s.zoom-1);s.cy=clamp(s.cy,y-6/s.zoom+1,y+6/s.zoom-1)
  refreshView();hover(x,y);draw()
 }else if(e.key==='Enter'){e.preventDefault();act(keyboard.x,keyboard.y)}
 else if(e.key==='Delete')detach(s.selected)
 else if(e.key==='e'||e.key==='E'){e.preventDefault();extract()}
})
document.addEventListener('keyup',e=>{if(e.code==='Space')spacePan=false;if(e.key==='Shift'){s.shift=false;remainder=0;$('hud').hidden=true;draw()}})
window.onblur=()=>{spacePan=false;s.shift=false;s.hover=null;endDrag();$('hud').hidden=true}
window.onresize=draw
for(let [type,title] of [['pick','Select'],['P','Platform'],['R','Resonator'],['B','Sample'],['S','Splitter'],['M','Mirror'],['C','Spectra Collector'],['del','Detach']]){
 const b=document.createElement('button');b.dataset.t=type;b.title=names[type]||title
 if(names[type]){
  const icon=document.createElement('canvas');icon.width=icon.height=100
  const c=icon.getContext('2d')
  showPart(c,type,50,type==='P'?23:65,type==='P'?78:109,0,type==='P'?37:42,type==='M'||type==='S'?155:40)
  b.append(icon)
 }else b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="26" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="'+(type==='pick'?'M4 3L20 13L12 14L8 21Z':'M4 14L15 3L22 10L11 21H8L4 17Z M9 9L16 16 M11 21H22')+'"/></svg>'
 b.append(document.createTextNode(title));b.onclick=()=>choose(type);$('tools').appendChild(b)
}
for(let n of Object.keys(examples))$('layouts').add(new Option(n,n))
$('layouts').onchange=e=>{remember();preset(e.target.value)}
$('reset').onclick=()=>{remember();preset(s.name)}
$('undo').onclick=()=>back(historyList,future)
$('redo').onclick=()=>back(future,historyList)
$('sim').onclick=()=>{if(info.shot){s.sim=true;update();return}remember();s.sim=!s.sim;update()}
$('extract').onclick=extract
$('minus').onclick=()=>{if(s.max>1){remember();s.max--;update()}}
$('plus').onclick=()=>{if(s.max<6){remember();s.max++;update()}}
$('detach').onclick=()=>detach(s.selected)
$('rotate').onclick=()=>{manual=!manual;inspect()}
$('ccw').onclick=()=>rotate(s.selected,-1)
$('cw').onclick=()=>rotate(s.selected,1)
$('inspect').onclick=()=>{cam=norm(cam+45);inspect()}
$('view').onclick=()=>{s.tilt=s.tilt?0:18;update()}
for(const el of $('steps').children)el.onclick=()=>{s.step=+el.dataset.v;update()}
$('help').onclick=()=>$('guide').showModal()
$('close').onclick=()=>$('guide').close()
$('download').onclick=()=>{
 const a=document.createElement('a')
 a.download='Luminancy-Layout.json';a.href=URL.createObjectURL(new Blob([serial()],{type:'application/json'}))
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 let f=$('file').files[0];$('file').value=''
 if(!f)return
 try{if(f.size>2100000)throw Error();let v=unpack(await f.text());remember();restore(v);notify('Layout loaded.')}
 catch{notify('Invalid layout. Current setup unchanged.')}
}
$('sampleSearch').oninput=listSamples
$('sampleSearch').onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();$('sampleChoices').focus()}else if(e.key==='Enter')$('applySample').click()}
$('sampleChoices').onkeydown=e=>{if(e.key==='Enter')$('applySample').click()}
function assignSample(key){
 const o=s.selected
 if(!o||!['P','B'].includes(o.t))return
 remember();emptyPlatform(o)
 if(key){o.t='B';if(key==='custom')o.custom={order:s.order.slice(),n:s.n};else o.sample=key}
 update()
}
$('applySample').onclick=()=>{const key=$('sampleChoices').value;if(catalogState?.status==='current'&&catalogState.index.resolve(key))assignSample(key)}
$('customSample').onclick=()=>assignSample('custom')
$('clearSample').onclick=()=>assignSample(null)
$('stored').add(new Option('Empty',''))
for(const color of spectraOrder)$('stored').add(new Option(spectrumLabel(color),color))
$('stored').onchange=e=>{remember();const o=s.selected;if(e.target.value)o.stored=e.target.value;else{delete o.stored;o.fill=0}update()}
$('fill').onchange=e=>{const o=s.selected,n=e.target.valueAsNumber*10;if(!Number.isInteger(n)||n<0||n>collectorCapacity||n&&!o.stored){inspect();notify('Select a color and enter 0–2,000 SU in tenths.');return}remember();o.fill=n;update()}
$('tank').onchange=e=>{const n=e.target.valueAsNumber;if(!Number.isInteger(n)||n<0||n>4000){inspect();return}remember();s.selected.tank=n;update()}
try{$('mute').checked=localStorage.getItem('luminancy.optics.mute')==='1'}catch{}
$('mute').onchange=()=>{silence();try{localStorage.setItem('luminancy.optics.mute',$('mute').checked?'1':'0')}catch{}}
window.addEventListener('pagehide',()=>{cancelTrial();routes();runControls()})
try{const current=localStorage.getItem(storage)
 const val=current||localStorage.getItem('luminancy.optical.lab.v4')||localStorage.getItem('luminancy.optical.lab.v3')||localStorage.getItem('luminancy.optical.lab.v2')||localStorage.getItem('luminancy.optical.lab.v1');if(!val)throw Error()
 const v=unpack(val)
 if(!current&&v.name==='Six splitters'&&v.pieces.map(o=>[o.t,o.x-OX,o.y-OY,o.a].join()).join('|')==='R,1,8,90|S,3,8,90|S,5,6,45|S,7,6,90|S,9,4,45|S,11,4,90|S,13,2,45|C,5,10,0|C,5,2,0|C,9,8,0|C,9,1,0|C,13,6,0|C,13,0,0|C,14,2,0')preset('Six splitters')
 else restore(v)}catch{preset('White light')}
