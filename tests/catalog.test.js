import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { imported,reconcile,valid,same,recoverDrafts } from '../public/model.js'
import handler from '../api/catalog.js'
const raw=readFileSync(new URL('./fixture.json',import.meta.url),'utf8')
const fixture=imported(raw)
const empty={ideas:[],choices:{}}
function workerCatalog(g){
 const catalog=structuredClone(fixture)
 catalog.ideas[0].g=g
 catalog.choices[catalog.ideas[0].id].cost={R:12}
 return catalog
}
test('the renamed group keeps saved reviews and merges old drafts without a category conflict',()=>{
 const old=workerCatalog('Automatons'),current=workerCatalog('Luminancy Automatons')
 assert.deepEqual(imported(JSON.stringify(old)),current)
 assert.deepEqual(imported('<script id="personal" type="application/json">'+JSON.stringify(old)+'</script>'),current)
 assert(!valid(workerCatalog('Unknown group')))
 const local=structuredClone(old)
 local.ideas[0].effect='Edited offline'
 const draft={base:{revision:1,payload:old},local}
 const result=recoverDrafts(current,[draft])
 assert.equal(result.leftovers.size,0)
 assert.deepEqual(result.payload.ideas,[{...current.ideas[0],effect:'Edited offline'}])
 assert.deepEqual({...result.payload.choices},current.choices)
 assert.equal(local.ideas[0].g,'Automatons')
})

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
test('shared API validates anonymous writes, their origin, size and revision before saving',async t=>{
 const savedEnv={...process.env}
 process.env.SUPABASE_URL='https://fixture.supabase.co'
 process.env.SUPABASE_SECRET_KEY='sb_secret_test_only'
 delete process.env.VERCEL
 delete process.env.CATALOG_LINK_SHA256
 const stamp='2026-01-01T00:00:00Z'
 let row={revision:0,payload:empty,updated_at:stamp},calls=0
 const old=global.fetch
 t.after(()=>{
   global.fetch=old
   for(const name of ['SUPABASE_URL','SUPABASE_SECRET_KEY','CATALOG_LINK_SHA256','VERCEL']){
     if(savedEnv[name]===undefined)delete process.env[name]
     else process.env[name]=savedEnv[name]
   }
 })
 global.fetch=async(url,opt)=>{
   calls++
   assert.equal(opt.headers.apikey,process.env.SUPABASE_SECRET_KEY)
   assert.equal(url.pathname,'/rest/v1/luminancy_imbuements_v1')
   assert.equal(url.searchParams.get('id'),'eq.1')
   assert.equal(url.searchParams.get('select'),'revision,payload,updated_at')
   if(opt.method==='PATCH'){
     if(url.searchParams.get('revision')!=='eq.'+row.revision)return Response.json([])
     row=JSON.parse(opt.body)
   }
   return Response.json([row])
 }
 async function call(method,body,headers={}){
   let result
   const output={}
   const res={setHeader:(k,v)=>output[k]=v,end:v=>{assert(!v.includes('sb_secret_'));result=JSON.parse(v)}}
   await handler({method,headers:{host:'localhost:3000','content-type':'application/json',...headers},body},res)
   assert.match(output['Cache-Control'],/no-store/)
   assert.equal(output['Access-Control-Allow-Origin'],undefined)
   return [res.statusCode,result]
 }
 const input={revision:0,payload:fixture}
 assert.equal((await call('DELETE'))[0],405)
 assert.equal((await call('PUT',input,{origin:'https://other.test'}))[0],403)
 assert.equal((await call('PUT',input,{origin:'null'}))[0],403)
 assert.equal((await call('PUT',input,{'sec-fetch-site':'cross-site'}))[0],403)
 assert.equal((await call('PUT',input,{origin:'https://localhost:3000'}))[0],403)
 assert.equal((await call('PUT',input,{'content-type':'text/plain'}))[0],415)
 assert.equal((await call('PUT','invalid'))[0],400)
 assert.equal((await call('PUT',{...input,table:'other'}))[0],400)
 assert.equal((await call('PUT',{revision:0,payload:{}}))[0],400)
 assert.equal((await call('PUT',' '.repeat(2100001)))[0],413)
 assert.equal(calls,0)
 assert.equal((await call('GET'))[0],200)
 assert.equal((await call('PUT',input,{origin:'http://localhost:3000','sec-fetch-site':'same-origin'}))[0],200)
 process.env.CATALOG_LINK_SHA256='unused'
 assert.deepEqual((await call('GET'))[1].payload,fixture)
 assert.equal((await call('PUT',input))[0],409)
 assert.deepEqual(row.payload,fixture)
 // Older rows and open tabs may still use the original group.
 row.payload=workerCatalog('Automatons')
 const priorRevision=row.revision
 const [status,read]=await call('GET')
 assert.equal(status,200)
 assert.deepEqual(read.payload,workerCatalog('Luminancy Automatons'))
 assert.equal(row.revision,priorRevision)
 assert.equal(row.payload.ideas[0].g,'Automatons')
 assert.equal((await call('PUT',{revision:priorRevision,payload:row.payload}))[0],200)
 assert.deepEqual(row.payload,workerCatalog('Luminancy Automatons'))
 global.fetch=async()=>Response.json([])
 assert.equal((await call('GET'))[0],503)
 global.fetch=async()=>Response.json([{revision:0,payload:empty,updated_at:'invalid'}])
 assert.equal((await call('GET'))[0],502)
 global.fetch=async()=>{throw Error('down')}
 assert.equal((await call('GET'))[0],502)
 delete process.env.SUPABASE_SECRET_KEY
 assert.equal((await call('GET'))[0],503)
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
