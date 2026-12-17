import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const file = name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
// Use real input handlers with a deterministic frame queue. No DOM package needed.
test('pan and edge scrolling work outside the old board, including at minimum manual zoom',()=>{
  const html=file('resonator.html'),els={},frames=[]
  let time=0
  const context=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  function el(){return {
    children:[],value:'',replaceChildren(){this.children=[]},style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){}},
    clientWidth:960,clientHeight:685,getBoundingClientRect(){return {left:0,top:0,width:960,height:685}},
    getContext:()=>context,append(v){this.children.push(v)},appendChild(v){this.children.push(v)},
    setAttribute(){},addEventListener(){},add(){},focus(){},setPointerCapture(){},click(){this.onclick()}
  }}
  for(const m of html.matchAll(/ id="(\w+)"/g))els[m[1]]=el()
  const document={createElement:el,createTextNode:t=>t,getElementById:id=>els[id],addEventListener(){}}
  const env=vm.createContext({document,assert,window:{addEventListener(){}},Option:class{},matchMedia:()=>({matches:false}),
    performance:{now:()=>time},localStorage:{getItem(){},setItem(){}},requestAnimationFrame:f=>frames.push(f)})
  function tick(){time+=50;for(const fn of frames.splice(0))fn(time)}
  const run=code=>vm.runInContext(code,env)
  for(const m of html.matchAll(/<script src="\/([^"]+)"/g))run(file(m[1]))
  tick()
  run("preset('Empty bench');choose('B');zoomTo(.125)")
  const e={pointerId:8,button:0,clientX:310,clientY:290,isPrimary:true,preventDefault(){}}
  const b=els.board
  b.onpointerdown(e)
  const far={...e,clientX:900,clientY:545}
  b.onpointermove(far);b.onpointerup(far)
  assert(run("s.cx<-50&&s.cy<-16&&s.pieces.length===1"))
  b.onpointerdown(e);b.onpointerup(e)
  assert(run("s.pieces[1].x<0&&s.pieces[1].t==='P'"))
  run("restore(unpack(serial()));center()")
  assert(run("s.pieces.every(o=>Math.abs(o.x-s.cx)<8/s.zoom&&Math.abs(o.y-s.cy)<6/s.zoom)"))
  run("preset('White light')")
  const down={...e,clientX:360,clientY:685*5/12}
  b.onpointerdown(down)
  const move={...down,clientX:948}
  b.onpointermove(move)
  for(let n=0;n<20;n++)tick()
  assert(run('s.cx>28'))
  b.onpointerup(move)
  assert(run("s.pieces.find(o=>o.t==='B').x>35"))
  run("s.pieces.find(o=>o.t==='B').sample='items/mod:shard';delete s.pieces.find(o=>o.t==='B').custom;restore(unpack(serial()))")
  assert.equal(run("s.pieces.find(o=>o.t==='B').sample"),'items/mod:shard')
  els.home.click()
  assert(run("s.cx===17&&s.cy===21&&s.zoom===1"))
  run("preset('White light')")
  const before=run('serial()')
  els.extract.click()
  for(let i=0;i<175;i++)tick()
  assert(run('info.shot.done'))
  assert.equal(before,run('serial()'))
})
