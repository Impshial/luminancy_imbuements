import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomBytes,createHash } from 'node:crypto'
import { imported,reconcile,valid,same } from '../public/model.js'
import handler from '../api/catalog.js'
const raw=readFileSync(new URL('./fixture.json',import.meta.url),'utf8')
const fixture=imported(raw)
const empty={ideas:[],choices:{}}
test('123 built-in entries with stable IDs across 50 targets',()=>{
 const html=readFileSync(new URL('../public/imbuements.html',import.meta.url),'utf8')
 const items=JSON.parse(html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1])
 assert.deepEqual(items.filter(item=>item.fixed&&item.t==='Pickaxe').map(item=>item.n),['Excavation','AutoSmelt','Vein Mining','Magnetism'])
 assert.equal(items.length,123);assert.equal(new Set(items.map(x=>x.id)).size,123);assert.equal(new Set(items.map(x=>x.t)).size,50)
})
test('import legacy saved file, JSON backup, multiline notes, and repeat import',()=>{
 const p=imported('<script>throw new Error()</script><script id="personal" type="application/json">'+raw+'</script>')
 assert.deepEqual(p,fixture);assert.ok(same(imported(JSON.stringify(p)),p))
 assert.ok(same(reconcile(empty,p,p,()=>assert.fail('conflict')),p))
 assert.equal(imported('<script id="record" type="application/json">'+JSON.stringify(p.choices)+'</script>').choices['Pickaxe-Excavation'].state,'Revise')
 assert.throws(()=>imported('<script>alert(1)</script>'))
 assert(!valid({...fixture,choices:{a:{state:'Bad',note:''}}}))
 assert(!valid({...fixture,ideas:[{...fixture.ideas[0],id:'Pickaxe-Excavation'}]}))
})
test('merge independent edits, deletion and simultaneous decisions',()=>{
 const left=structuredClone(fixture),right=structuredClone(fixture)
 left.choices['Pickaxe-Excavation'].note='My changes'
 right.ideas=[];delete right.choices['personal-test-demo']
 const merged=reconcile(fixture,left,right,()=>assert.fail('conflict'))
 assert.equal(merged.ideas.length,0);assert.equal(merged.choices['Pickaxe-Excavation'].note,'My changes')
 right.choices['Pickaxe-Excavation'].note='Remote'
 for(const choose of [true,false]){
  let n=0;const m=reconcile(fixture,left,right,()=>{n++;return choose})
  assert.equal(n,1);assert.equal(m.choices['Pickaxe-Excavation'].note,choose?'My changes':'Remote')
 }
})
test('server rejects wrong links, saves, reads back, denies stale updates and fails closed',async t=>{
 const link=randomBytes(32).toString('hex')
 process.env.CATALOG_LINK_SHA256=createHash('sha256').update(link).digest('hex')
 process.env.SUPABASE_URL='https://fixture.supabase.co'
 process.env.SUPABASE_SECRET_KEY='sb_secret_test_only'
 let row={revision:0,payload:empty},calls=0
 const old=global.fetch;t.after(()=>{global.fetch=old})
 global.fetch=async(url,opt)=>{
   calls++
   assert.equal(opt.headers.apikey,process.env.SUPABASE_SECRET_KEY)
   assert.equal(new URL(url).searchParams.get('id'),'eq.1')
   if(opt.method==='PATCH'){
    if(new URL(url).searchParams.get('revision')!=='eq.'+row.revision)return Response.json([])
    row=JSON.parse(opt.body)
   }
   return Response.json([row])
 }
 async function call(method,key,body){
  let result
  const res={setHeader(){},end(v){result=JSON.parse(v);assert(!v.includes('sb_secret_'))}}
  await handler({method,headers:{authorization:'Bearer '+key,'content-type':'application/json'},body},res)
  return [res.statusCode,result]
 }
 assert.equal((await call('GET',''))[0],403)
 assert.equal((await call('PUT','0'.repeat(64),{}))[0],403)
 assert.equal((await call('PUT',link,{revision:1,payload:{}}))[0],400)
 assert.equal(calls,0)
 assert.equal((await call('PUT',link,{revision:0,payload:fixture}))[0],200)
 assert.deepEqual((await call('GET',link))[1].payload,fixture)
 assert.equal((await call('PUT',link,{revision:0,payload:empty}))[0],409)
 assert.deepEqual(row.payload,fixture)
 global.fetch=async()=>{throw new Error('down')}
 assert.equal((await call('GET',link))[0],502)
 delete process.env.SUPABASE_SECRET_KEY
 assert.equal((await call('GET',link))[0],503)
})

test('database readback tolerates reordered keys inside custom idea arrays',()=>{
 const idea=Object.fromEntries(Object.entries(fixture.ideas[0]).reverse())
 const stored={choices:fixture.choices,ideas:[idea]}
 assert(same(fixture,stored))
 assert(!same(fixture,{...stored,ideas:[{...idea,effect:'Changed'}]}))
})

test('partial imports preserve custom definitions and review records',()=>{
 const idea=fixture.ideas[0],choice={state:'Later',note:'Check balance'}
 const partial={ideas:[],choices:{[idea.id]:choice}}
 const merged=reconcile(empty,partial,fixture,()=>true,true)
 assert.deepEqual(merged.ideas,[idea])
 assert.deepEqual(merged.choices[idea.id],choice)
 const revised={...idea,effect:'Updated effect'}
 const definitionsOnly={ideas:[revised],choices:{}}
 const restored=reconcile(empty,definitionsOnly,merged,()=>true,true)
 assert.deepEqual(restored.ideas,[revised])
 assert.deepEqual(restored.choices[idea.id],choice)
})
