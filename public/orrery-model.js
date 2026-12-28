import {codes} from './cost.js'

// Existing Imbuements catalog ID. Only the playtest tier and puzzle rules live here.
export const subject={id:'Pickaxe-Vein Mining',tier:'Master'}
export const rings=['Inner','Middle','Outer']
export const spokes=['Top','Lower right','Lower left']
export const targets=[{R:2},{C:4},{B:4}]
const preset={1:'minecraft:cobblestone',3:'minecraft:end_stone_brick_slab',6:'minecraft:brick_slab'}
export const locked=i=>Object.hasOwn(preset,i)
export const mod=n=>((n%3)+3)%3
export const position=(state,i)=>mod(i+state.turns[Math.floor(i/3)])
export const socket=(state,ring,spoke)=>ring*3+mod(spoke-state.turns[ring])

// Store signed, unwrapped turns so three quick clicks animate in the requested direction.
export function initial(){
  return {slots:Array.from({length:9},(_,i)=>preset[i]??null),turns:[0,0,0],selected:0}
}
export function change(state,action){
  const {slots,selected,turns}=state
  if(action.ring!==undefined){
    const next=turns.slice()
    next[action.ring]+=action.step
    return {...state,turns:next}
  }
  if(locked(selected))return {error:'Locked to this ring. Select another socket.'}
  if(action.id && slots.includes(action.id))return {error:'Already in use. Choose another material.'}
  if(!action.id && !slots[selected])return {error:'This socket is empty.'}
  const next=slots.slice()
  next[selected]=action.id
  return {...state,slots:next}
}
export function evaluate(state,catalog){
  return targets.map((target,spoke)=>{
    const items=rings.map((_,i)=>catalog.get(state.slots[socket(state,i,spoke)]))
    const links=[0,1].map(i=>{
      const a=items[i],b=items[i+1]
      return a && b ? codes.filter(c=>a.su[c]>0 && b.su[c]>0) : null
    })
    const actual={},diff={}
    for(const c of codes){
      const [inside,middle,outside]=items.map(item=>item?.su[c]??0)
      actual[c]=inside+middle-outside
      diff[c]=actual[c]-(target[c]??0)
    }
    const status=links.some(link=>link?.length===0)?'Broken':items.includes(undefined)?'Pending':
      codes.some(c=>diff[c]!==0)?'Imbalanced':'Aligned'
    return {items,links,actual,diff,target,status}
  })
}

// Challenge inputs only. The checker never compares a move with an answer key.
const required={
  cobblestone:{R:2,C:1}, glass_pane:{C:1}, ice:{C:2}, prismarine_shard:{C:4,B:2},
  end_stone_brick_slab:{C:1,B:2}, purpur_slab:{C:1,B:4}, tuff:{R:1,C:1},
  end_stone:{C:2,B:4}, brick_slab:{R:1,C:3}
}
const extras={brick:{C:2},sand:{C:3},arrow:{R:1},dirt:{G:1},obsidian:{R:12,C:24,B:4}}
export function challengeCatalog(live){
  const catalog=new Map(live)
  const snapshot=Object.entries(required).some(([key,su])=>{
    const item=catalog.get('minecraft:'+key)
    return !item || codes.some(c=>(item.su[c]??0)!==(su[c]??0))
  })
  if(snapshot)for(const [key,su] of Object.entries({...required,...extras})){
    const id='minecraft:'+key
    if(catalog.has(id) && Object.hasOwn(extras,key))continue
    const name=catalog.get(id)?.name??key.split('_').map(word=>word[0].toUpperCase()+word.slice(1)).join(' ')
    catalog.set(id,{id,name,su})
  }
  return {catalog,snapshot}
}
