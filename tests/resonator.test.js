import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const file = name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
function check(code){
  vm.runInNewContext(file('optics.js')+'\n'+code,{assert})
}
test('white light reflects before the sample, then a single pulse deposits three colors',()=>check(`
  const r=trace(setup('White light'),6,order.slice(0,3))
  assert.deepEqual(r.lines.map(seg=>seg.beam.length),[0,0,3,1,2,1,1])
  const shot=newShot(r)
  assert.equal(shot.sample.t,'B')
  assert.equal(shot.hitAt,9)
  assert.equal(shot.arrivals.size,3)
  advanceShot(shot,0.2)
  assert(shot.head<shot.hitAt)
  advanceShot(shot,1.3)
  assert(shot.head>shot.hitAt)
  assert([...shot.arrivals.values()].every(t=>t>shot.head))
  advanceShot(shot,shot.duration)
  assert(shot.done)
  assert([...shot.arrivals.values()].every(t=>t<=shot.head))
  assert.equal(shot.sample.t,'B')
`))
test('six splitters peel off colors and forward the remainder, with no extra branch',()=>check(`
  for(let n=1;n<=7;n++){
    const r=trace(setup('Six splitters'),6,order.slice(0,n))
    assert.equal(r.ends.length,n)
    assert.equal(r.depth,Math.min(6,n))
    assert.deepEqual([...r.received.values()],order.slice(0,n))
    for(const [o,u] of r.io)if(o.t==='S'){
      assert.equal(u.left,u.beam[0])
      assert.deepEqual(u.right,u.beam.slice(1))
    }
  }
  const t=trace(setup('Three collectors'),3,order.slice(0,3))
  assert.equal(t.ends.length,3)
  assert.equal(t.lit.size,3)
  assert.equal(trace(setup('Six splitters'),3,order).lit.size,3)
`))
test('no white or mixed collection, and mirrors can reflect either beam',()=>check(`
  for(const input of [[],['Green','Red']]){
    const r=trace([part('R',1,1,90),part(input.length?'B':'P',2,1),part('C',4,1)],6,input)
    assert.equal(r.lit.size,0)
    assert.equal(newShot(r).arrivals.size,0)
  }
  const t=trace(setup('Around the corner'),6,['Red','Green'])
  assert.deepEqual(t.lines.slice(0,4).map(l=>l.beam.length),[0,0,2,2])
  assert.equal(t.lit.size,2)
`))
test('all color subsets, lens choices and Dampener settings conserve the input',()=>check(`
  for(let mask=1;mask<128;mask++){
    const input=order.filter((_,i)=>mask&(1<<i))
    for(const lens of [null,...order])for(const damp of [true,false]){
      const a={...part('S',5,5,90),lens,damp}
      const r=trace([part('R',1,5,90),part('B',3,5),a,part('C',7,3),part('C',7,7)],6,input)
      const left=input.length===1||!lens?input[0]:input.includes(lens)?lens:undefined
      const rest=input.filter(v=>v!==left)
      assert.equal(r.io.get(a).left,left)
      assert.deepEqual(r.io.get(a).right,rest)
      assert.deepEqual(r.ends.flatMap(e=>e.beam).sort(),input.slice().sort())
      assert.equal(r.lit.size,Number(!!left)+Number(!damp&&rest.length===1))
      assert.equal(r.ends.filter(e=>e.why==='damped').length,Number(damp&&!!rest.length))
    }
  }
`))
test('a long ray is clipped for drawing without truncating the simulation',()=>check(`
  const r=trace([part('R',-7500,-20,90),part('B',-5000,-20),part('C',7500,-20)],6,['Blue'])
  assert.equal(r.lit.size,1)
  const ray=visibleRay(r.lines[1],{cx:-1100,cy:-20,zoom:1},null)
  assert(Math.abs(ray.x+1108.5)<1e-6&&Math.abs(ray.X+1091.5)<1e-6)
  assert.equal(visibleRay(r.lines[1],{cx:0,cy:100,zoom:1},null),null)
`))
// Use real input handlers with a deterministic frame queue. No DOM package needed.
test('pan and edge scrolling work outside the old board, including at minimum manual zoom',()=>{
  const html=file('resonator.html'),els={},frames=[]
  let time=0
  const context=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  function el(){return {
    children:[],style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){}},
    clientWidth:960,clientHeight:685,getBoundingClientRect(){return {left:0,top:0,width:960,height:685}},
    getContext:()=>context,append(v){this.children.push(v)},appendChild(v){this.children.push(v)},
    setAttribute(){},addEventListener(){},add(){},focus(){},setPointerCapture(){},click(){this.onclick()}
  }}
  for(const m of html.matchAll(/ id="(\w+)"/g))els[m[1]]=el()
  const document={createElement:el,createTextNode:t=>t,getElementById:id=>els[id],addEventListener(){}}
  const env=vm.createContext({document,assert,window:{},Option:class{},matchMedia:()=>({matches:false}),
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
  assert(run("s.pieces[1].x<0&&s.pieces[1].t==='B'"))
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
  els.home.click()
  assert(run("s.cx===17&&s.cy===21&&s.zoom===1"))
  run("preset('White light')")
  const before=run('serial()')
  els.extract.click()
  for(let i=0;i<130;i++)tick()
  assert(run('info.shot.done'))
  assert.equal(before,run('serial()'))
})
