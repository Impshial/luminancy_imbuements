// Loaded only by the explicit browser test command. All data lives in memory.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import defaults from '../public/cost-defaults.js'
const require=createRequire(import.meta.url)
const {PGlite}=require(process.env.TEST_PGLITE || '@electric-sql/pglite')
const db=new PGlite()
await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
for(const name of ['setup','spectra','spectra'])await db.exec(await readFile(new URL('../supabase/'+name+'.sql',import.meta.url),'utf8'))
const ideas=Object.keys(defaults).filter(id=>id.startsWith('personal-')).map((id,i)=>({id,mine:true,n:'Fixture '+i,t:'Browser fixture',g:'Tools',c:'V',effect:'Disposable test',limit:''}))
await db.query('update public.luminancy_imbuements_v1 set payload=$1::jsonb',[JSON.stringify({ideas,choices:{'Hoe-Sowing':{state:'Cut',note:'Existing test note'}}})])
await db.exec('set role anon;')
await assert.rejects(db.query('select * from public.luminancy_spectra_v1'),/permission denied/)
await assert.rejects(db.query("select public.luminancy_spectra_commit(0,'[]',1)"),/permission denied/)
await db.exec('reset role; set role service_role')
process.env.SUPABASE_URL='https://fixture.supabase.co'
process.env.SUPABASE_SECRET_KEY='sb_secret_disposable'
delete process.env.VERCEL
const realFetch=globalThis.fetch
globalThis.fetch=async(input,options={})=>{
  const url=new URL(input)
  if(url.hostname!=='fixture.supabase.co') {
    if(url.hostname==='127.0.0.1')return realFetch(input,options)
    throw Error('External request in disposable test')
  }
  assert.equal(options.headers.apikey,process.env.SUPABASE_SECRET_KEY)
  let result
  try { switch(url.pathname){
    case '/rest/v1/luminancy_spectra_meta_v1':
      result=(await db.query('select revision::double precision,seed_version,removed from public.luminancy_spectra_meta_v1 where id=1')).rows;break
    case '/rest/v1/luminancy_spectra_v1':
      result=(await db.query('select kind,registry_id,body from public.luminancy_spectra_v1 order by kind,registry_id limit $1 offset $2',
        [url.searchParams.get('limit'),url.searchParams.get('offset')])).rows;break
    case '/rest/v1/luminancy_spectra_receipts_v1':
      result=(await db.query('select revision::double precision from public.luminancy_spectra_receipts_v1 where operation=$1',[url.searchParams.get('operation').slice(3)])).rows;break
    case '/rest/v1/rpc/luminancy_spectra_commit':{
      const {expected,records,seed,request_id}=JSON.parse(options.body)
      result=(await db.query('select public.luminancy_spectra_commit($1,$2::jsonb,$3,$4)::double precision as n',[expected,JSON.stringify(records),seed,request_id])).rows[0].n;break
    }
    case '/rest/v1/luminancy_imbuements_v1':{
      const fields='revision::double precision,payload,updated_at'
      if(options.method==='PATCH'){
        const b=JSON.parse(options.body)
        result=(await db.query('update public.luminancy_imbuements_v1 set revision=$1,payload=$2::jsonb,updated_at=$3 where id=1 and revision=$4 returning '+fields,
          [b.revision,JSON.stringify(b.payload),b.updated_at,Number(url.searchParams.get('revision').slice(3))])).rows
      }else result=(await db.query('select '+fields+' from public.luminancy_imbuements_v1 where id=1')).rows
      break
    }
    default:throw Error('Unexpected storage endpoint')
  }
  }catch(err){console.error(url.pathname,err.message);throw err}
  return Response.json(result)
}
