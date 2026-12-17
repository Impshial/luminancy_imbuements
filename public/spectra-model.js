import {codes, validAmount} from './cost.js'

export const metadata = 'meta/snapshot'
export const idValid = id => typeof id === 'string' && id.length <= 180 &&
  /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id) && id.split(/[:/]/).every(part=>part && part!=='.' && part!=='..')
const object = value => value !== null && typeof value==='object' && !Array.isArray(value)
const label = value => typeof value==='string' && value.length<=180 && !/[\u0000-\u001f]/.test(value)
const allowed = (row,keys) => Object.keys(row).every(k=>keys.includes(k))
export function validate(rows) {
  if(!object(rows) || Object.keys(rows).length>12000)throw Error('Catalog size limit.')
  for(const [key,row] of Object.entries(rows)) {
    if(!object(row))throw Error('Invalid record.')
    if(key===metadata) {
      if(!allowed(row,['version','source','refreshed']) || ![row.version,row.source,row.refreshed].every(label))throw Error('Invalid snapshot details.')
      continue
    }
    const [kind,id]=splitKey(key)
    if(!idValid(id) || !['items','blocks','tags'].includes(kind))throw Error('Invalid registry ID: '+key)
    if(!codes.every(c=>!(c in row)||validAmount(row[c])) || ('review' in row && !label(row.review)))throw Error('Invalid SU amount for '+id)
    if(kind==='tags') {
      if(!allowed(row,['members','enabled','review',...codes]) || !Array.isArray(row.members) || row.members.length>10000 ||
        new Set(row.members).size!==row.members.length || !row.members.every(id=>idValid(id)&&Object.hasOwn(rows,'items/'+id)) ||
        typeof row.enabled!=='boolean')throw Error('Invalid item tag: '+id)
    }else{
      if(!allowed(row,['name','excluded','link','review',...codes]) || !label(row.name) ||
        (row.excluded!==null && (!label(row.excluded)||!row.excluded.trim())))throw Error('Invalid material: '+id)
      if(row.link!==null) {
        const tag=rows['tags/'+row.link]
        if(kind!=='items'||!idValid(row.link)||!tag?.enabled||!tag.members.includes(id))throw Error('Invalid controlling tag: '+id)
      }
    }
  }
  return rows
}
export function splitKey(key){const i=key.indexOf('/');return [key.slice(0,i),key.slice(i+1)]}
export function values(rows,key) {
  const row=rows[key], parent=row.link && rows['tags/'+row.link]
  return Object.fromEntries(codes.map(c=>[c,Object.hasOwn(row,c)?row[c]:parent?.[c]??null]))
}
export function eligibleProfile(rows,key) {
  const [kind]=splitKey(key)
  if(!['items','blocks'].includes(kind)||!rows[key]||rows[key].excluded)return null
  const profile=values(rows,key)
  return codes.some(c=>profile[c]>0)?profile:null
}
export function stats(profile,excluded=false) {
  let total=0,dominant=null
  for(const c of codes){total+=profile[c]??0;if(profile[c]>0 && (!dominant||profile[c]>profile[dominant]))dominant=c}
  return {total,dominant,status:excluded?'Excluded':total?'Assigned':'Unassigned'}
}
export const blankItem = (id,name='') => ({name:name||id,link:null,excluded:null})
export const equal = (a,b) => {
  if(a===b)return true
  if(!object(a)||!object(b))return JSON.stringify(a)===JSON.stringify(b)
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
}
// An absent field uses a sentinel outside the valid SU range so an explicit blank survives JSON.
export const absent = false
function readField(row,field){return Object.hasOwn(row,field)?row[field]:absent}
export function transaction(rows, edits, watches=[]) {
  const changes=[], checks=[]
  for(const [key,next] of Object.entries(edits)){
    const prev=rows[key]
    if(!prev || next===null){if(!equal(prev??null,next))changes.push([key,'',prev??null,next]);continue}
    for(const f of new Set([...Object.keys(prev),...Object.keys(next)])){
      if(!equal(prev[f],next[f]))changes.push([key,f,readField(prev,f),readField(next,f)])
    }
  }
  for(const [key,f] of watches)checks.push([key,f,rows[key]?readField(rows[key],f):absent])
  return {changes,checks}
}
export function invert(tx){return {changes:tx.changes.map(([k,f,a,b])=>[k,f,b,a]),checks:[]}}
export function conflicts(rows,tx) {
  const result=[]
  const actual=(key,f)=>f?(rows[key]?readField(rows[key],f):absent):(rows[key]??null)
  for(const [key,f,before,after] of tx.changes){const shared=actual(key,f);if(!equal(shared,before)&&!equal(shared,after))result.push({key,field:f,local:after,shared})}
  for(const [key,f,want] of tx.checks){const shared=actual(key,f);if(!equal(shared,want)&&!tx.changes.some(([k,field])=>k===key&&field===f))result.push({key,field:f,expected:want,shared})}
  return result
}
export function apply(rows,tx) {
  const next={...rows}
  for(const [key,f,,v] of tx.changes){
    if(!f){if(v===null)delete next[key];else next[key]=v;continue}
    if(!Object.hasOwn(next,key))throw Error('Missing record: '+key)
    const row={...next[key]}
    if(v===absent && codes.includes(f))delete row[f];else row[f]=v
    next[key]=row
  }
  return next
}
export function cellEdit(rows,key,updates) {
  const row=rows[key], edits={}, watch=[]
  if(!row||!Object.keys(updates).length||!Object.entries(updates).every(([c,n])=>codes.includes(c)&&validAmount(n)))throw Error('Invalid Spectra edit.')
  const group=key.startsWith('tags/')
  if(group&&!row.enabled)throw Error('Link this tag before editing its default.')
  const next={...row};edits[key]=next
  if(group){
    watch.push([key,'members'],[key,'enabled'])
    for(const id of row.members){
      const k='items/'+id
      watch.push([k,'link'])
      if(rows[k].link!==splitKey(key)[1])continue
      const changed={...rows[k]}
      for(const c of Object.keys(updates)){watch.push([k,c]);delete changed[c]}
      edits[k]=changed
    }
  }else watch.push([key,'link'])
  for(const [c,n] of Object.entries(updates)){
    if(row.link)watch.push(['tags/'+row.link,c])
    if(row.link && n===(rows['tags/'+row.link][c]??null))delete next[c];else next[c]=n
  }
  return transaction(rows,edits,watch)
}
export function changeLink(rows,key,tag) {
  const row=rows[key], profile=values(rows,key), next={...row,...profile,link:tag}
  if(tag){
    const parent=rows['tags/'+tag]
    if(!parent?.enabled||!parent.members.includes(splitKey(key)[1]))throw Error('Choose a linked tag containing this item.')
    for(const c of codes)if(profile[c]===(parent[c]??null))delete next[c]
  }
  return next
}
export function linkDependencies(rows,key,tag){
  const watch=[[key,'link'],...codes.map(c=>[key,c])]
  for(const id of new Set([rows[key]?.link,tag].filter(Boolean))){
    const k='tags/'+id
    watch.push([k,'members'],[k,'enabled'],...codes.map(c=>[k,c]))
  }
  return watch
}
export function linkEdit(rows,key,tag){
  return transaction(rows,{[key]:changeLink(rows,key,tag)},linkDependencies(rows,key,tag))
}
export function enableTag(rows,key,profile) {
  const tag=rows[key],id=splitKey(key)[1],edits={[key]:{...tag,...profile,enabled:true}}
  const watches=[[key,'members']],withTag={...rows,...edits}
  for(const member of tag.members){
    const k='items/'+member
    watches.push(...linkDependencies(rows,k,null))
    if(rows[k].link)continue
    const old=values(rows,k),next=changeLink(withTag,k,id)
    if(codes.every(c=>old[c]===null) && !codes.some(c=>Object.hasOwn(rows[k],c)))for(const c of codes)delete next[c]
    edits[k]=next
  }
  return transaction(rows,edits,watches)
}
export function parseCSV(text) {
  const result=[];let row=[],field='',quoted=false,closed=false
  text=text.replace(/^\uFEFF/,'')
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(quoted){
      if(ch!=='"')field+=ch
      else if(text[i+1]==='"'){field+='"';i++}
      else {quoted=false;closed=true}
    }else if(ch==='"'&&!field&&!closed)quoted=true
    else if(ch===','||ch==='\n'||ch==='\r'){
      row.push(field);field='';closed=false
      if(ch!==','){if(ch==='\r'&&text[i+1]==='\n')i++;result.push(row);row=[]}
    }else{if(closed||ch==='"')throw Error('Invalid CSV quoting.');field+=ch}
  }
  if(quoted)throw Error('Unterminated CSV field.')
  if(field||row.length||closed){row.push(field);result.push(row)}
  return result
}
