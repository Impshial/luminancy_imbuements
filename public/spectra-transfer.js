import {codes,names} from './cost.js'
import {blankItem,changeLink,equal,idValid,linkDependencies,metadata,parseCSV,splitKey,stats,transaction,validate,values} from './spectra-model.js'

const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0})
function crc(bytes){let n=0xffffffff;for(const b of bytes)n=(n>>>8)^crcTable[(n^b)&255];return (n^0xffffffff)>>>0}
function header(n,sig){const a=new Uint8Array(n),v=new DataView(a.buffer);v.setUint32(0,sig,true);return {a,u16:(at,x)=>v.setUint16(at,x,true),u32:(at,x)=>v.setUint32(at,x,true)}}
export function zip(files){
  const pieces=[],directory=[];let offset=0,centralSize=0
  for(const [path,txt] of files){
    const name=enc.encode(path),data=enc.encode(txt),sum=crc(data)
    const l=header(30,0x04034b50),c=header(46,0x02014b50)
    l.u16(4,20);l.u16(6,2048);l.u16(12,33);l.u32(14,sum);l.u32(18,data.length);l.u32(22,data.length);l.u16(26,name.length)
    c.u16(4,20);c.u16(6,20);c.u16(8,2048);c.u16(14,33);c.u32(16,sum);c.u32(20,data.length);c.u32(24,data.length);c.u16(28,name.length);c.u32(42,offset)
    pieces.push(l.a,name,data);directory.push(c.a,name);offset+=30+name.length+data.length;centralSize+=46+name.length
  }
  const end=header(22,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,centralSize);end.u32(16,offset)
  return new Blob([...pieces,...directory,end.a],{type:'application/zip'})
}
export function packFiles(rows) {
  validate(rows)
  const files=[['pack.mcmeta',JSON.stringify({pack:{pack_format:15,description:'Luminancy Spectra profiles'}})]]
  for(const key of Object.keys(rows).sort()){
    const [kind,id]=splitKey(key)
    if(!['items','blocks'].includes(kind)||rows[key].excluded)continue
    const profile=values(rows,key)
    if(!stats(profile).total)continue
    const body=Object.fromEntries(codes.flatMap((c,i)=>profile[c]>0?[[names[i].toLowerCase(),profile[c]]]:[]))
    files.push(['data/luminancy/spectra/'+kind+'/'+id.replace(':','/')+'.json',JSON.stringify(body)])
  }
  return files
}
export function restore(rows,backup){
  if(backup?.format!=='luminancy-spectra-v1'||!backup.rows?.[metadata])throw Error('Choose a Spectra catalog backup.')
  validate(backup.rows)
  // Preserve unrelated live entries. A restored membership list cannot strand a newer member.
  const combined={...rows,...backup.rows}
  for(const [key,row] of Object.entries(combined)){
    if(row.link && !combined['tags/'+row.link]?.members.includes(splitKey(key)[1])){
      if(backup.rows[key])throw Error('Inconsistent membership: '+key)
      combined[key]=changeLink(rows,key,null)
    }
  }
  validate(combined)
  return transaction(rows,combined)
}
export function membershipCSV(text){
  const [head,...lines]=parseCSV(text)
  if(!equal(head,['tag_id','member_id','linked_by_default']))throw Error('Use the resolved item tag CSV header.')
  const tags=new Map()
  for(const [tag,id,flag,...extra] of lines){
    if(extra.length||!idValid(tag)||!idValid(id)||!['true','false'].includes(flag))throw Error('Invalid tag/member pair.')
    if(!tags.has(tag))tags.set(tag,new Set())
    tags.get(tag).add(id)
  }
  if(!tags.size)throw Error('No item tags found.')
  return tags
}
async function readTagZip(buffer){
  const bytes=new Uint8Array(buffer),v=new DataView(buffer),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true)
  let end=bytes.length-22
  while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--
  if(end<0||u32(end)!==0x06054b50||u16(end+10)>12000)throw Error('Invalid data pack.')
  const definitions=new Map();let pos=u32(end+16),total=0
  for(let i=0;i<u16(end+10);i++){
    if(u32(pos)!==0x02014b50)throw Error('Invalid ZIP directory.')
    const size=u32(pos+20),length=u32(pos+24),method=u16(pos+10),local=u32(pos+42),sum=u32(pos+16)
    const n=u16(pos+28),path=dec.decode(bytes.subarray(pos+46,pos+46+n))
    pos+=46+n+u16(pos+30)+u16(pos+32)
    const match=/^data\/([^/]+)\/tags\/items\/(.+)\.json$/.exec(path)
    if(!match)continue
    const id=match[1]+':'+match[2]
    if(!idValid(id)||definitions.has(id)||length>500000||(total+=length)>5000000||u32(local)!==0x04034b50)throw Error('Invalid or oversized tag file.')
    const start=local+30+u16(local+26)+u16(local+28)
    if(start+size>bytes.length||![0,8].includes(method))throw Error('Unsupported ZIP entry.')
    const compressed=bytes.subarray(start,start+size)
    let data=compressed
    if(method===8){
      const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      data=new Uint8Array(length);let written=0
      for(;;){const {value,done}=await reader.read();if(done)break;if(written+value.length>length){await reader.cancel();throw Error('Oversized tag.')};data.set(value,written);written+=value.length}
      if(written!==length)throw Error('Incomplete tag file.')
    }
    if(data.length!==length||crc(data)!==sum)throw Error('Corrupt tag file.')
    const def=JSON.parse(dec.decode(data))
    if(!Array.isArray(def.values)||(def.replace!==undefined&&typeof def.replace!=='boolean'))throw Error('Invalid tag JSON.')
    definitions.set(id,def)
  }
  if(!definitions.size)throw Error('No data/<namespace>/tags/items files found.')
  return definitions
}
export async function membershipPack(rows,buffer){
  const defs=await readTagZip(buffer),result=new Map(),active=new Set()
  function expand(id){
    if(result.has(id))return result.get(id)
    if(active.has(id))throw Error('Cyclic tag: '+id)
    const def=defs.get(id),existing=rows['tags/'+id]
    if(!def){if(!existing)throw Error('Missing required tag: '+id);return new Set(existing.members)}
    active.add(id)
    const members=new Set(def.replace?[]:existing?.members||[])
    for(const entry of def.values){
      const value=typeof entry==='string'?entry:entry?.id
      if(typeof value!=='string'||!idValid(value.replace(/^#/,'')) || (typeof entry==='object'&&entry.required!==undefined&&typeof entry.required!=='boolean'))throw Error('Invalid tag entry.')
      if(value.startsWith('#')){
        const nested=value.slice(1)
        if(entry.required===false&&!defs.has(nested)&&!rows['tags/'+nested])continue
        for(const child of expand(nested))members.add(child)
      }else if(entry.required!==false||rows['items/'+value])members.add(value)
    }
    active.delete(id);result.set(id,members);return members
  }
  for(const id of defs.keys())expand(id)
  return result
}
export function refreshMembers(rows,tags,source,time){
  const next={...rows},summary=[],watches=[]
  for(const [tag,members] of tags){
    if(!idValid(tag))throw Error('Invalid tag ID.')
    const key='tags/'+tag,old=rows[key]??{members:[],enabled:false},before=new Set(old.members)
    const added=[...members].filter(id=>!before.has(id)),removed=old.members.filter(id=>!members.has(id))
    for(const id of [...added,...removed])if(rows['items/'+id])watches.push(...linkDependencies(rows,'items/'+id,tag))
    for(const id of removed){
      const k='items/'+id
      if(next[k]?.link===tag)next[k]=changeLink(rows,k,null)
    }
    next[key]={...old,members:[...members].sort()}
    for(const id of added){
      if(!idValid(id))throw Error('Invalid member ID.')
      const k='items/'+id,existing=next[k]
      if(!existing)next[k]=blankItem(id)
      if(old.enabled&&!next[k].link){
        const saved=existing && codes.some(c=>Object.hasOwn(existing,c))
        next[k]=saved?changeLink(next,k,tag):{...next[k],link:tag}
      }
    }
    if(added.length||removed.length||!rows[key])summary.push('#'+tag+' +'+added.length+' / −'+removed.length)
  }
  if(summary.length)next[metadata]={...rows[metadata],source,refreshed:time}
  validate(next)
  return {tx:transaction(rows,next,watches),summary}
}
