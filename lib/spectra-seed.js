import {readFile} from 'node:fs/promises'
import {codes,names,parseAmount} from '../public/cost.js'
import {equal,parseCSV,metadata,values,validate} from '../public/spectra-model.js'

async function csv(file,header) {
  const input=await readFile(new URL('../seed/'+file,import.meta.url),'utf8')
  const [first,...rows]=parseCSV(input)
  if(!equal(first,header)||rows.some(row=>row.length!==header.length))throw Error('Invalid seed columns: '+file)
  return rows
}
export async function loadSeed() {
  const [items,exclusions,members]=await Promise.all([
    csv('spectra-candidates.csv',['kind','id','name',...names.map(n=>n.toLowerCase())]),
    csv('extraction-exclusions.csv',['kind','id','reason']),
    csv('item-tag-memberships.csv',['tag_id','member_id','linked_by_default'])
  ])
  const rows={},seen=new Set(),links=new Set()
  for(const [kind,id,name,...raw] of items){
    const key=kind+'/'+id,profile=Object.fromEntries(codes.map((c,i)=>[c,parseAmount(raw[i])]))
    if(rows[key]||!codes.every(c=>Number.isInteger(profile[c]))||!codes.some(c=>profile[c]>0))throw Error('Invalid seed item: '+key)
    rows[key]={name,link:null,excluded:null,...profile}
  }
  for(const [kind,id,reason] of exclusions){
    const row=rows[kind+'/'+id]
    if(!row||row.excluded)throw Error('Invalid exclusion: '+id)
    row.excluded=reason
  }
  for(const [tag,id,linked] of members){
    const key='tags/'+tag,row=rows['items/'+id],pair=tag+' '+id
    if(seen.has(pair)||!row||!['true','false'].includes(linked))throw Error('Invalid tag member: '+pair)
    seen.add(pair)
    const group=rows[key]??={members:[],enabled:false}
    group.members.push(id)
    if(linked==='false')continue
    if(row.link)throw Error('Two controlling groups: '+id)
    const profile=values(rows,'items/'+id)
    if(group.enabled&&!codes.every(c=>profile[c]===group[c]))throw Error('Inconsistent group seed: '+tag)
    Object.assign(group,profile,{enabled:true});row.link=tag;links.add(id)
    for(const c of codes)delete row[c]
  }
  if(items.length!==1297||exclusions.length!==115||seen.size!==488||links.size!==302||
    Object.keys(rows).length!==1350||Object.values(rows).filter(r=>r.enabled).length!==29)throw Error('Incomplete seed.')
  rows[metadata]={version:'Java 1.20.1 · Luminancy 0.3.6',source:'Minecraft and Forge item tags',refreshed:'Bundled snapshot v1'}
  return validate(rows)
}
// Missing fields in an older seed are untouched. Explicit nulls, zeros, link choices
// and exclusions are user decisions. New linked members honor the saved group.
export function upgrade(old,source,removed=[]) {
  const retired=new Set(removed)
  const seed=Object.fromEntries(Object.entries(source).filter(([k])=>!retired.has(k)))
  for(const [key,base] of Object.entries(seed)){
    if(key.startsWith('tags/'))seed[key]={...base,members:base.members.filter(id=>!retired.has('items/'+id))}
    else if(base.link && retired.has('tags/'+base.link))seed[key]={...base,...values(source,key),link:null}
  }
  const next={...seed,...old}
  for(const [key,base] of Object.entries(seed)){
    const previous=old[key]
    if(previous){next[key]={...base,...previous}
      if(codes.some(c=>previous[c]===null) && !previous.review)next[key].review='Earlier blank retained for review.'

      if(previous.link!==undefined && previous.link!==base.link){
        for(const c of codes)if(!Object.hasOwn(previous,c))delete next[key][c]
      }
    }
    const row=next[key]
    if(row.link && (!next['tags/'+row.link]?.enabled || !next['tags/'+row.link].members.includes(key.slice(6)))){
      next[key]={...values(seed,key),...row,link:null}
    }
  }
  return validate(next)
}
