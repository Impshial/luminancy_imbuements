import test from 'node:test'
import assert from 'node:assert/strict'
import {loadSeed} from '../lib/spectra-seed.js'
import {apply,cellEdit,conflicts,values} from '../public/spectra-model.js'
import {SpectraSession} from '../public/spectra-sync.js'

const seed=await loadSeed(),oak='items/minecraft:oak_log',logs='tags/minecraft:logs',birch='items/minecraft:birch_log'
const storage=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
function fixture(){
  const receipts=new Set();let rows=structuredClone(seed),revision=1,gate
  async function request(path,options){
    if(path.includes('?operation='))return Response.json({acknowledged:receipts.has(path.split('=')[1]),revision})
    if(!options.body)return Response.json({rows,revision})
    if(gate)await gate
    const input=JSON.parse(options.body)
    if(receipts.has(input.id))return Response.json({revision,replayed:true})
    if(input.revision!==revision||conflicts(rows,input.tx).length)return Response.json({error:'stale'},{status:409})
    rows=apply(rows,input.tx);revision++;receipts.add(input.id)
    return Response.json({revision})
  }
  return {get rows(){return rows},get revision(){return revision},set gate(v){gate=v},request}
}
const client=(db,opts={})=>{
  const c=new SpectraSession({request:db.request,storage:storage(),...opts})
  c.schedule=()=>{} // Tests explicitly release each scheduled transaction.
  return c
}
const write=(c,key,updates)=>c.edit(cellEdit(c.rows,key,updates),{key,updates})
test('late write acknowledgements preserve ordered group and individual scopes',async()=>{
  const db=fixture(),a=client(db);await a.sync()
  let release;db.gate=new Promise(r=>release=r)
  write(a,oak,{G:125,R:3});const started=a.sync()
  write(a,logs,{G:150});write(a,oak,{G:151})
  assert.equal(db.revision,1);release();await started;assert.equal(db.revision,4)
  assert.equal(values(db.rows,oak).G,151);assert.equal(values(db.rows,birch).G,150);assert.equal(values(db.rows,oak).R,3)
  assert.equal(a.storage.length,0);assert.equal(a.queue.length,0)
})
test('independent concurrent amounts merge; overlapping group edits wait for a decision',async()=>{
  const db=fixture(),a=client(db),b=client(db,{review:issues=>{
    assert(issues.some(i=>i.key===oak&&i.field==='G'&&i.shared===127));return false
  }})
  await Promise.all([a.sync(),b.sync()])
  write(a,oak,{R:2,G:127});write(b,birch,{V:11})
  await Promise.all([a.sync(),b.sync()])
  const c=client(db);await c.sync();write(c,logs,{G:150});await c.sync()
  // Reload at a known baseline, then introduce a competing individual exception.
  b.refresh=true;await b.sync();a.refresh=true;await a.sync()
  write(b,logs,{G:175});write(a,oak,{G:127});await a.sync();await b.sync()
  assert(b.blocked);assert.equal(b.storage.length,1);assert.equal(values(db.rows,oak).G,127)
  await b.sync(true);assert.equal(b.storage.length,0)
  assert.equal(values(db.rows,birch).G,150);assert.equal(values(db.rows,birch).V,11)
})
test('offline drafts retain explicit blank and zero after a new session and fetch latest before export',async()=>{
  const db=fixture(),saved=storage(),a=client(db,{storage:saved})
  await a.sync();write(a,oak,{G:null,R:0});a.request=async()=>{throw Error('offline')};await a.sync()
  assert.equal(saved.length,1)
  const b=client(db,{storage:saved});await b.sync();assert.equal(saved.length,0);assert.strictEqual(values(db.rows,oak).G,null);assert.equal(values(db.rows,oak).R,0)
  const c=client(db);await c.sync();write(c,birch,{G:29});await c.sync()
  assert.equal(values(await b.latest(),birch).G,29)
})

test('retrying a lost acknowledgement cannot resurrect an exception cleared by a later group edit',async()=>{
  const db=fixture(),saved=storage(),a=client(db,{storage:saved})
  await a.sync()
  a.request=async(path,opts)=>{const result=await db.request(path,opts);if(opts.body)throw Error('reply lost');return result}
  write(a,oak,{G:55});await a.sync();assert.equal(saved.length,1)
  const b=client(db);await b.sync();write(b,logs,{G:8});await b.sync()
  assert(!Object.hasOwn(db.rows[oak],'G'))
  const recovered=client(db,{storage:saved});await recovered.sync()
  assert(!recovered.blocked);assert.equal(saved.length,0);assert(!Object.hasOwn(db.rows[oak],'G'))
})
