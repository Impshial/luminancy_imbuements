import test from 'node:test'
import assert from 'node:assert/strict'
import {readDrafts,writeDraft,draftKey} from '../public/drafts.js'
import {recoverDrafts,same} from '../public/model.js'
const choice=note=>({state:'Keep',note})
const payload=choices=>({ideas:[],choices})
const draft=(before,after)=>({base:{revision:4,payload:payload(before)},local:payload(after)})
function store(){
  const map=new Map()
  return {get length(){return map.size},key:i=>Array.from(map.keys())[i],
    getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
}
test('recover only changed entries and preserve competing drafts until explicitly reviewed',()=>{
  const a=draft({old:choice('outdated')},{old:choice('outdated'),x:choice('left'),y:choice('first')})
  const b=draft({},{y:choice('second')})
  const remote=payload({old:choice('live'),z:choice('new')})
  const plan=recoverDrafts(remote,[a,b])
  assert(same(plan.payload,payload({...remote.choices,x:choice('left')})))
  assert.deepEqual([...plan.leftovers.keys()],[a,b]);assert.equal(plan.leftovers.get(a).local.choices.x,undefined)
  const reviewed=recoverDrafts(plan.payload,[...plan.leftovers.values()],(_id,left)=>left.choice.note==='second')
  assert.equal(reviewed.payload.choices.y.note,'second')
  assert.equal(reviewed.leftovers.size,0)
})
test('local pending list preserves other tabs, malformed legacy data and simulator storage',()=>{
  const storage=store(),a=draft({},{x:choice('first')}),b=draft({},{y:choice('second')})
  const legacy='luminancy.pending.v1.0123456789abcdef'
  storage.setItem(legacy,JSON.stringify(a))
  storage.setItem('luminancy.pending.v1.invalid','unreadable')
  storage.setItem('luminancy.optical.lab.v4','layout')
  const captured=readDrafts(storage)
  assert.equal(captured.length,1)
  writeDraft(storage,'tab-a',a,[])
  writeDraft(storage,'tab-b',b,[])
  assert.equal(readDrafts(storage).length,3)
  storage.setItem(legacy,JSON.stringify(b))
  writeDraft(storage,'tab-a',null,captured.map(source=>({source})))
  assert.equal(readDrafts(storage).length,2)
  writeDraft(storage,'tab-b',null,readDrafts(storage).map(source=>({source})))
  assert.equal(storage.getItem(draftKey),null)
  assert.equal(storage.getItem(legacy),null)
  assert.equal(storage.getItem('luminancy.pending.v1.invalid'),'unreadable')
  assert.equal(storage.getItem('luminancy.optical.lab.v4'),'layout')
})
test('a local removal never deletes a concurrently updated remote entry without review',()=>{
  const d=draft({x:choice('from base')},{})
  const remote=payload({x:choice('newer')})
  const held=recoverDrafts(remote,[d]);assert.equal(held.leftovers.size,1);assert(same(held.payload,remote))
  assert(same(recoverDrafts(remote,[d],()=>true).payload,payload({})))
  assert(same(recoverDrafts(remote,[d],()=>false).payload,remote))
})
