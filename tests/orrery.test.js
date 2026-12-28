import assert from 'node:assert/strict'
import test from 'node:test'
import {subject,change,challengeCatalog,evaluate,initial,position,socket} from '../public/orrery-model.js'
import {loadSeed} from '../lib/spectra-seed.js'
import {values} from '../public/spectra-model.js'
import {readFile} from 'node:fs/promises'
test('subject matches the Imbuements catalog entry',async()=>{
  const html=await readFile(new URL('../public/imbuements.html',import.meta.url),'utf8')
  const [t,n]=subject.id.split('-')
  assert(html.includes(JSON.stringify({id:subject.id,g:'Tools',t,n}).slice(0,-1)))
})
const {catalog}=challengeCatalog()
const turn=(s,ring,step)=>change(s,{ring,step})
function solve(last='ice'){
  let s=turn(turn(turn(initial(),0,-1),1,1),2,-1)
  for(const [ring,spoke,id] of [[1,0,'glass_pane'],[0,1,'prismarine_shard'],[2,1,'purpur_slab'],[0,2,'tuff'],[1,2,'end_stone'],[2,0,last]]){
    if(id)s=change({...s,selected:socket(s,ring,spoke)},{id:'minecraft:'+id})
  }
  return s
}
test('anchored sockets move together, selection travels and turns are reversible',()=>{
  const s=initial()
  assert.equal(position(turn(s,0,1),0),1)
  for(let r=0;r<3;r++){
    for(const steps of [[1,1,1],[-1,1]]){
      const after=steps.reduce((state,n)=>turn(state,r,n),s)
      assert.deepEqual(after.slots,s.slots)
      for(let i=0;i<9;i++)assert.equal(position(after,i),i%3)
    }
  }
  assert.match(change(s,{id:s.slots[1]}).error,/Already/)
  for(const selected of [1,3,6])for(const id of [null,'minecraft:tuff'])assert.match(change({...s,selected},{id}).error,/Locked/)
})
test('simultaneous targets, alternative solutions, pending slots and affected spokes',()=>{
  for(const id of ['ice','brick']){
    const state=solve(id)
    assert(evaluate(state,catalog).every(r=>r.status==='Aligned'))
    assert(evaluate(turn(state,1,1),catalog).every(r=>r.status!=='Aligned'))
  }
  const [top,...others]=evaluate(solve(null),catalog)
  assert.equal(top.status,'Pending')
  assert.equal(top.diff.C,2)
  assert(others.every(r=>r.status==='Aligned'))
})
test('link validity is independent of signed seven-channel subtraction',()=>{
  const s=solve()
  function result(a,b,c){
    const map=new Map(catalog)
    for(const [i,su] of [a,b,c].entries())map.set(s.slots[socket(s,i,0)],{su})
    return evaluate(s,map)[0]
  }
  const broken=result({R:2},{C:1},{C:1})
  assert(Object.values(broken.diff).every(v=>v===0))
  assert.equal(broken.status,'Broken')
  assert.equal(result({R:2,C:1},{C:1},{C:3}).actual.C,-1)
  assert.equal(result({R:2,C:1},{C:1,G:1},{C:2}).status,'Imbalanced')
  assert.equal(result({R:2,C:1,O:1},{C:1,B:1,V:2},{C:2,O:1,B:1,V:2,Y:4}).diff.Y,-4)
})
test('validate all nine profiles, replace stale values once, preserve other data',async()=>{
  const rows=await loadSeed()
  const live=new Map(Object.keys(rows).filter(k=>k.startsWith('items/')).map(k=>[k.slice(6),{name:rows[k].name,su:values(rows,k)}]))
  assert.equal(challengeCatalog(live).snapshot,false)
  live.get('minecraft:ice').su.V=1
  const next=challengeCatalog(live)
  assert(next.snapshot)
  assert.equal(next.catalog.size,live.size)
  assert.equal(live.get('minecraft:ice').su.V,1)
  assert(evaluate(solve(),next.catalog).every(r=>r.status==='Aligned'))
  assert.equal(catalog.size,14)
})
