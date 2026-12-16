import {allowsWrite} from './catalog.js'
import {apply,conflicts,equal,splitKey,validate,metadata} from '../public/spectra-model.js'
import {codes} from '../public/cost.js'
import {loadSeed,upgrade} from '../lib/spectra-seed.js'

let seeds
async function storage(path,options={}) {
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url||'')||!key?.startsWith('sb_secret_'))throw Error('Unavailable')
  const response=await fetch(new URL('/rest/v1/'+path,url),{...options,headers:{apikey:key,'Content-Type':'application/json',...options.headers},
    signal:AbortSignal.timeout(12000),redirect:'error'})
  if(!response.ok)throw Error('Storage failed')
  return response.json()
}
async function meta() {
  const [m]=await storage('luminancy_spectra_meta_v1?id=eq.1&select=revision,seed_version,removed')
  if(!Number.isSafeInteger(m?.revision)||m.revision<0||![0,1].includes(m.seed_version))throw Error('Invalid metadata')
  return m
}
async function commit(revision,rows,seed,request_id=null) {
  const records=Object.entries(rows).map(([k,body])=>{const [kind,registry_id]=splitKey(k);return {kind,registry_id,body}})
  const result=await storage('rpc/luminancy_spectra_commit',{method:'POST',body:JSON.stringify({expected:revision,records,seed,request_id})})
  if(result!==-2&&result!==-1&&result!==revision+1)throw Error('Invalid revision')
  return result
}
async function snapshot() {
  for(let attempt=0;attempt<4;attempt++){
    const m=await meta(),rows=Object.create(null)
    for(let offset=0;offset<=12000;offset+=500){
      const page=await storage('luminancy_spectra_v1?select=kind,registry_id,body&order=kind,registry_id&limit=500&offset='+offset)
      if(!Array.isArray(page)||page.length>500)throw Error('Invalid page')
      for(const r of page)rows[r.kind+'/'+r.registry_id]=r.body
      if(page.length<500)break
    }
    if((await meta()).revision!==m.revision)continue
    if(!m.seed_version){
      seeds??=loadSeed().catch(e=>{seeds=undefined;throw e})
      const merged=upgrade(rows,await seeds,m.removed??[])
      if(!rows[metadata])merged[metadata]={...merged[metadata],refreshed:new Date().toISOString()}
      const revision=await commit(m.revision,Object.fromEntries(Object.entries(merged).filter(([k,v])=>!equal(v,rows[k]))),1)
      if(revision<0)continue
      return {revision,rows:merged}
    }
    if(!rows[metadata])throw Error('Missing snapshot metadata')
    return {revision:m.revision,rows:validate(rows)}
  }
  throw Error('Catalog busy')
}
const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
async function acknowledged(id){
  const rows=await storage('luminancy_spectra_receipts_v1?select=revision&operation=eq.'+id)
  if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid receipt')
  return rows.length===1
}
const fields=['',...codes,'name','link','excluded','members','enabled','review','version','source','refreshed']
function validTx(tx){
  return tx && Array.isArray(tx.changes)&&tx.changes.length<=40000&&Array.isArray(tx.checks)&&tx.checks.length<=60000&&
    [tx.changes,tx.checks].every((list,i)=>list.every(t=>Array.isArray(t)&&t.length===(i?3:4)&&typeof t[0]==='string'&&
    /^(items|blocks|tags|meta)\//.test(t[0])&&fields.includes(t[1])))
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8')
  const reply=(code,data)=>{res.statusCode=code;res.end(JSON.stringify(data))}
  let input
  if(!['GET','PUT'].includes(req.method))return reply(405,{error:'Method not allowed'})
  if(req.method==='PUT'){
    if(!allowsWrite(req))return reply(403,{error:'Open this site to save edits.'})
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{error:'Use JSON.'})
    try {
      const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body)
      if(Buffer.byteLength(raw)>2100000)return reply(413,{error:'Update too large.'})
      input=JSON.parse(raw)
      if(!uuid(input?.id)||!Number.isSafeInteger(input?.revision)||input.revision<0||!validTx(input.tx))throw Error()
    }catch{return reply(400,{error:'Invalid material catalog update.'})}
  }
  try{
    const operation=new URL(req.url||'/api/spectra','http://localhost').searchParams.get('operation')
    if(!input && operation!==null){
      if(!uuid(operation))return reply(400,{error:'Invalid operation ID.'})
      return reply(200,{acknowledged:await acknowledged(operation),revision:(await meta()).revision})
    }
    const state=await snapshot()
    if(!input)return reply(200,state)
    if(input.revision!==state.revision||conflicts(state.rows,input.tx).length){
      if(await acknowledged(input.id))return reply(200,{revision:state.revision,replayed:true})
      return reply(409,{error:'Shared data changed.'})
    }
    let next
    try{next=validate(apply(state.rows,input.tx));if(!next[metadata])throw Error('Missing snapshot metadata.')}
    catch(err){return reply(400,{error:err.message})}
    const changed=Object.fromEntries([...new Set(input.tx.changes.map(t=>t[0]))].filter(k=>!equal(next[k],state.rows[k])).map(k=>[k,next[k]??null]))
    const revision=await commit(state.revision,changed,0,input.id)
    if(revision===-2)return reply(200,{revision:(await meta()).revision,replayed:true})
    return revision<0?reply(409,{error:'Shared data changed.'}):reply(200,{revision})
  }catch{return reply(503,{error:'Spectra storage unavailable. Check the migration and retry.'})}
}
