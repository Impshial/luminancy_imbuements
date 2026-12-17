import {blockModels} from './sample-blocks.js'
import {codes,names} from './cost.js'
import {eligibleProfile,splitKey,idValid} from './spectra-model.js'

export function indexSamples(rows) {
  const profiles=new Map(), blocks=new Set()
  for(const key of Object.keys(rows)){
    const [kind,id]=splitKey(key)
    if(kind==='blocks')blocks.add(id)
    const values=eligibleProfile(rows,key)
    if(!values)continue
    if(!idValid(id)||typeof rows[key].name!=='string')throw Error('Invalid material')
    const mix={}
    for(const [i,code] of codes.entries()){
      const amount=values[code]??0
      if(!Number.isSafeInteger(amount*10)||amount<0)throw Error('Invalid Spectra amount')
      if(amount)mix[names[i]]=amount*10
    }
    profiles.set(key,{key,kind,id,name:rows[key].name,mix})
  }
  const choices=[...profiles.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key))
  function resolve(key){
    const record=profiles.get(key)
    // BlockItems resolve the item's eligible extraction profile before the block fallback.
    if(!record)return null
    const effective=blocks.has(record.id)?profiles.get('items/'+record.id)??record:record
    return {...record,mix:effective.mix,profileKey:effective.key,block:blocks.has(record.id)||(record.id.startsWith('minecraft:')&&blockModels.has(record.id.slice(10)))}
  }
  return {choices,resolve}
}
export function sampleCatalog(request,onChange){
  let generation=0
  const state={revision:null,index:null,status:'loading',async refresh(){
    const token=++generation
    state.status='loading';onChange(state)
    try{
      const response=await request('/api/spectra',{cache:'no-store'})
      if(!response.ok)throw Error()
      const {revision,rows}=await response.json()
      if(token!==generation)return
      if(!Number.isSafeInteger(revision)||revision<0||!rows||typeof rows!=='object'||Array.isArray(rows))throw Error()
      if(state.revision!==revision){state.index=indexSamples(rows);state.revision=revision}
      state.status='current'
    }catch{if(token!==generation)return;state.status='offline'}
    onChange(state)
  }}
  return state
}
