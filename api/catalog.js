import {createHash,timingSafeEqual} from 'node:crypto'
import {valid} from '../public/model.js'
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0')
 res.setHeader('Vary','Authorization')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 const reply=(code,value)=>{res.statusCode=code;res.end(JSON.stringify(value))}
 const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key,CATALOG_LINK_SHA256:hash}=process.env
 if(!url||!key?.startsWith('sb_secret_')||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)||!/^[a-f0-9]{64}$/i.test(hash||''))return reply(503,{error:'Configuration required'})
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
 if(!token||!timingSafeEqual(createHash('sha256').update(token).digest(),Buffer.from(hash,'hex')))return reply(403,{error:'Private link required'})
 if(!['GET','PUT'].includes(req.method))return reply(405,{error:'Method not allowed'})
 let path=url.replace(/\/$/,'')+'/rest/v1/luminancy_imbuements_v1?id=eq.1&select=revision,payload,updated_at'
 const options={method:'GET',headers:{apikey:key,Accept:'application/json'},signal:AbortSignal.timeout(9000),redirect:'error'}
 if(req.method==='PUT'){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{error:'Use JSON'})
  let input
  try{input=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return reply(400,{error:'Invalid JSON'})}
  if(!Number.isSafeInteger(input?.revision)||input.revision<0||!valid(input.payload))return reply(400,{error:'Invalid revision or edits'})
  if(Buffer.byteLength(JSON.stringify(input.payload))>2000000)return reply(413,{error:'Catalog size limit'})
  path+='&revision=eq.'+input.revision
  options.method='PATCH';options.headers['Content-Type']='application/json';options.headers.Prefer='return=representation'
  options.body=JSON.stringify({payload:input.payload,revision:input.revision+1,updated_at:new Date().toISOString()})
 }
 try{
  const response=await fetch(path,options)
  if(!response.ok)return reply(502,{error:'Storage request failed'})
  const rows=await response.json()
  if(!rows.length)return reply(req.method==='GET'?503:409,{error:'Missing record or revision changed'})
  if(!valid(rows[0].payload)||!Number.isSafeInteger(rows[0].revision))return reply(502,{error:'Unexpected data'})
  return reply(200,rows[0])
 }catch{return reply(502,{error:'Database unavailable'})}
}
