import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog,evaluate,lumi,plan,project,search} from '../tools/progression-model.js'
import {arrange} from '../tools/progression-layout.js'

const data=JSON.parse(readFileSync(new URL('../public/progression-data.json',import.meta.url)))
const db=catalog(data.items)
const initial=evaluate(db)
const get=id=>db.byId.get(lumi(id))
const route=id=>initial.get(lumi(id)).route
const need=id=>Object.fromEntries(route(id).needs.map(([id,n])=>[id,n]))
const order=id=>plan(initial,lumi(id))
const count=(rows,id)=>rows.get(lumi(id))?.total??0

test('snapshot covers all recipe files and references valid inputs',()=>{
  assert.equal(data.version,'0.9.0')
  assert.match(data.commit,/^[a-f0-9]{40}$/)
  const recipes=new Set(db.items.flatMap(v=>v.routes.map(r=>r.source)).filter(s=>s.startsWith('recipes/')))
  assert.equal(recipes.size,data.recipeCount)
  assert.equal(data.recipeCount,132)
  for(const [prefix,n] of [['learn:',25],['cast:',25],['imbue:',19],['spectra:',7]])
    assert.equal(db.items.filter(v=>v.id.startsWith(prefix)).length,n)
  for(const v of db.items){
    assert.ok(v.base||v.routes.length,v.id)
    const s=initial.get(v.id)
    assert.ok(Number.isFinite(s.step),v.id)
    assert.equal(s.status,'Missing',v.id)
    for(const [dep] of s.route?.needs??[])assert.ok(initial.get(dep).step<s.step,dep+' -> '+v.id)
  }
  assert.throws(()=>catalog([get('librum')]),/Invalid ingredient/)
  assert.throws(()=>catalog([get('librum'),get('librum')]),/Duplicate/)
  assert.equal(search(db.items,'steel_ingot')[0].name,'Steel Ingot')
  assert.equal(search(db.items,'luminancy:infusing_pedestal')[0].name,'Infuser')
})

test('Librum is shapeless with two inputs. Retracting one supply restores Missing',()=>{
  assert.match(route('librum').label,/2×2/)
  assert.match(route('librum').note,/Shapeless/)
  assert.deepEqual(need('librum'),{'minecraft:book':1,'luminancy:lumite_shard':1})
  const have=new Set(['minecraft:book',lumi('lumite_shard')])
  const state=()=>evaluate(db,have).get(lumi('librum')).status
  assert.equal(state(),'Can make')
  have.delete('minecraft:book')
  assert.equal(state(),'Missing')
  have.add(lumi('librum'))
  assert.equal(state(),'Have')
})

test('parallel Infuser and Collector routes, Reservoir yield and leftover',()=>{
  assert.deepEqual(need('infusing_pedestal'),{'minecraft:iron_ingot':2,'minecraft:polished_diorite':2,'minecraft:diamond':1,'minecraft:polished_deepslate':3,'minecraft:crafting_table':1})
  assert.deepEqual(need('lumina_collector'),{'minecraft:stone':4,'luminancy:lumite_shard':2,'luminancy:reservoir':1,'minecraft:crafting_table':1})
  const res=order('reservoir')
  assert.equal(count(res,'minecraft:glass'),12)
  assert.equal(count(res,'minecraft:quartz'),6)
  assert.equal(count(res,'minecraft:polished_deepslate_slab'),1)
  const glass=res.get(lumi('binding_glass'))
  assert.deepEqual([glass.total,glass.batches,glass.spare],[5,3,1])
  assert.equal(count(order('lumina_collector'),'minecraft:diamond'),0)
  assert.equal(count(order('infusing_pedestal'),'minecraft:quartz'),0)
})

test('first Wand sums all batches, reuses stations and has separate charging and casting routes',()=>{
  const rows=order('luminance_wand')
  for(const [id,n] of Object.entries({lumite_shard:8,infused_lumite_shard:5,empty_core:1,lumina_core:1,
    'fluid:luminall':250,'world:plants':1,lumina_collector:1,infusing_pedestal:1,'minecraft:crafting_table':1,
    'minecraft:gold_ingot':3,'minecraft:gold_nugget':3,'minecraft:leather':1,'minecraft:stick':1,
    steel_ingot:0,librum:0,wand_crafter:0,artisans_bench:0,'action:optics':0,'energy:lumina':0}))
    assert.equal(count(rows,id),n,id)
  assert.equal(need('lumina_core')[lumi('infused_lumite_shard')],4)
  assert.equal(need('infused_lumite_shard')['fluid:luminall'],50)
  assert.match(route('infused_lumite_shard').note,/eight blocks/)
  assert.deepEqual(need('action:wrench'),{'luminancy:luminance_wand':1})
  assert.ok(get('energy:lumina').routes.length>=2)
  assert.equal(need('cast:mage_light')['learn:mage_light'],1)
  assert.equal(need('cast:mage_light')['energy:lumina'],10)
  const have=new Set([...rows.keys()].filter(id=>initial.get(id).step===0))
  assert.equal(evaluate(db,have).get(lumi('luminance_wand')).status,'Needs steps')
  have.delete('minecraft:quartz')
  const after=evaluate(db,have)
  assert.equal(after.get(lumi('luminance_wand')).status,'Missing')
  assert.equal(after.get(lumi('infusing_pedestal')).status,'Can make')
})

test('first Steel consumes five Reservoirs, with a separate reusable transfer vessel',()=>{
  const rows=order('steel_ingot')
  const vessel=rows.get(lumi('reservoir'))
  assert.deepEqual([vessel.consume,vessel.reuse],[5,1])
  for(const [id,n] of Object.entries({'minecraft:bucket':1,'minecraft:coal':4,'minecraft:charcoal':4,
    'fluid:optics':400,'fluid:athanor':250,'spectra:orange':25,transference_vial:1,platform:3,
    white_focal_lens:1,spectra_collector:1,athanor:1,resonator:1,tank:0,luminall_pipe:0}))
    assert.equal(count(rows,id),n,id)
  assert.equal(rows.get('spectra:orange').spare,7)
  assert.equal(need('carbonized_iron')['minecraft:iron_ingot'],1)
  assert.equal(get('steel_ingot').routes.length,2)
  assert.equal(need('wand_crafter')[lumi('artisans_bench')],1)
  assert.equal(need('wand_crafter')[lumi('tank')],1)
  assert.equal(need('wand_crafter')['fluid:bench'],250)
  assert.equal(need('wand_crafter')['spectra:blue'],25)
  assert.equal(count(order('artisans_bench'),'wand_crafter'),0)
  assert.equal(count(order('imbuement_altar'),'pylon'),0)
  assert.equal(need('altar:novice')[lumi('pylon')],8)
})

test('tag alternatives and reversible vanilla crafting need only one real starting option',()=>{
  const blue=lumi('blue_infused_fabric')
  const s=evaluate(db,new Set([blue,'minecraft:gold_ingot']))
  assert.equal(s.get('tag:infused_fabric').status,'Can make')
  assert.deepEqual([...plan(s,'tag:infused_fabric').keys()],['tag:infused_fabric',blue])
  assert.equal(s.get('minecraft:gold_nugget').status,'Can make')
  assert.equal(plan(s,'minecraft:gold_nugget',11).get('minecraft:gold_nugget').spare,7)
  assert.equal(initial.get('minecraft:gold_ingot').ready,false)
})

test('cycles require a real source, parallel steps use the latest predecessor and aggregate before rounding',()=>{
  const recipe=(needs,out=1)=>({needs,out})
  const use=id=>[id,1,'use']
  const a={id:'a',routes:[recipe([use('b')])]},b={id:'b',routes:[recipe([use('a')])]}
  const closed=catalog([a,b])
  assert.equal(evaluate(closed).get('a').blocked,true)
  const machine=['mill',1,'keep']
  const d=catalog([a,{id:'b',routes:[...b.routes,recipe([use('ore'),machine],3)]},
    {id:'c',routes:[recipe([use('b'),machine])]},
    {id:'goal',routes:[recipe([use('a'),use('c'),use('b')])]},
    {id:'ore',base:true,routes:[]},{id:'mill',base:true,routes:[]}])
  const have=new Set(['mill','ore'])
  const s=evaluate(d,have)
  assert.deepEqual(['b','a','c','goal'].map(id=>s.get(id).step),[1,2,2,3])
  const rows=plan(s,'goal')
  assert.equal(rows.get('ore').consume,1)
  assert.equal(rows.get('mill').reuse,1)
  assert.equal(evaluate(d,have,{b:0}).get('goal').blocked,true)
})

// Keep the existing no-install suite usable on a fresh checkout.
let dagre
try{dagre=(await import('@dagrejs/dagre')).default}
catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
for(const auto of [true,false])test('measured nodes and forward connectors in '+(auto?'Dagre':'column')+' layout',
  {skip:auto&&!dagre?'Install the map development dependencies to exercise Dagre':false},()=>{
  const ids=new Set(order('steel_ingot').keys()),edges=project(ids,initial)
  const sizes=Object.fromEntries([...ids].map((id,i)=>[id,{width:180+i%3*20,height:74+i%4*10}]))
  const loc=arrange(ids,edges,initial,sizes,auto?dagre:null)
  for(const {source:a,target:b} of edges)assert.ok(loc.get(a).x+sizes[a].width<loc.get(b).x)
  for(const [a,p] of loc)for(const [b,q] of loc){
    if(a!==b)assert.ok(p.x+sizes[a].width<=q.x||q.x+sizes[b].width<=p.x||p.y+sizes[a].height<=q.y||q.y+sizes[b].height<=p.y,a+' / '+b)
  }
  const links=project(new Set(['minecraft:quartz',lumi('reservoir')]),initial)
  assert.equal(links[0].direct,false)
})
