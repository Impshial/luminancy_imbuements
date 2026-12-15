const states=['Review','Keep','Revise','Later','Cut']
const groups=['Tools','Adventuring','Utility','Functional blocks','Luminancy','Automatons']
const str=(s,max,min=0)=>typeof s==='string'&&s.length<=max&&s.trim().length>=min&&!s.includes('\0')
const obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o)
const only=(o,keys)=>Object.keys(o).every(k=>keys.includes(k))
export function valid(p){
 if(!obj(p)||!only(p,['ideas','choices'])||!Array.isArray(p.ideas)||!obj(p.choices)||p.ideas.length>2000||Object.keys(p.choices).length>2500)return false
 const ids=new Set()
 for(const d of p.ideas){
  if(!obj(d)||!only(d,['id','mine','t','n','g','c','effect','limit'])||d.mine!==true||!groups.includes(d.g)||!str(d.id,100)||!/^personal-[a-z0-9-]+$/.test(d.id)||ids.has(d.id)||!str(d.n,70,1)||!str(d.t,70,1)||!str(d.effect,1600,1)||!str(d.limit,1600)||!str(d.c,7)||!/^[ROYGCBV]*$/.test(d.c))return false
  ids.add(d.id)
 }
 return Object.entries(p.choices).every(([k,v])=>str(k,180,1)&&!Object.hasOwn(Object.prototype,k)&&obj(v)&&only(v,['state','note'])&&states.includes(v.state)&&str(v.note,30000))
}
function flat(p){
 const m=new Map(p.ideas.map(d=>[d.id,{idea:d}]))
 for(const [id,v] of Object.entries(p.choices))m.set(id,{...m.get(id),choice:v})
 return m
}
function unflat(m){
 const ideas=[],choices=Object.create(null)
 for(const [id,v] of m){if(v?.idea)ideas.push(v.idea);if(v?.choice)choices[id]=v.choice}
 return {ideas,choices}
}
function sorted(value){
 if(Array.isArray(value))return value.map(sorted)
 if(!value||typeof value!=='object')return value
 return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])]))
}
export const same=(x,y)=>JSON.stringify(sorted(x))===JSON.stringify(sorted(y))
// Reconcile changed entries by stable ID. Keep edits to different entries independent.
export function reconcile(base,local,remote,resolve,importing=false){
 const b=flat(base),l=flat(local),r=flat(remote),out=new Map(r)
 for(const id of new Set([...b.keys(),...l.keys()])){
  const old=b.get(id),left=l.get(id),right=r.get(id)
  if(importing&&left&&right){
   // Reviewed HTML can carry a decision without the matching idea definition.
   const merged={...right,...left}
   const conflicts=Object.keys(left).some(key=>key in right&&!same(left[key],right[key]))
   if(!conflicts||resolve(id,merged,right,true))out.set(id,merged)
   continue
  }
  if(same(old,left)||same(left,right))continue
  if(!same(old,right)&&!resolve(id,left,right,importing))continue
  if(left)out.set(id,left);else out.delete(id)
 }
 return unflat(out)
}
export function imported(raw){
 const text=raw.trim()
 let p
 if(text.startsWith('{'))p=JSON.parse(text)
 else{
  const read=id=>{
   const pattern=new RegExp('<script\\s+id=["\\x27]'+id+'["\\x27]\\s+type=["\\x27]application/json["\\x27]\\s*>([\\s\\S]*?)<\\/script>','i')
   const m=text.match(pattern)
   return m?JSON.parse(m[1]):null
  }
  const personal=read('personal'),records=read('record')
  if(!personal&&!records)throw new Error('No catalog data found.')
  p={ideas:personal?.ideas??[],choices:{...(records||{}),...(personal?.choices||{})}}
 }
 const result={ideas:p.ideas,choices:p.choices}
 if(!valid(result))throw new Error('Invalid catalog data.')
 return result
}

export function validRecord(record) {
  return Number.isSafeInteger(record?.revision) && record.revision >= 0 && valid(record.payload) &&
    typeof record.updated_at === 'string' && Number.isFinite(Date.parse(record.updated_at))
}

// Only the delta from each draft's saved base is eligible for recovery.
export function recoverDrafts(remote, drafts, resolve) {
  const current = flat(remote)
  const merged = new Map(current)
  const proposals = new Map()
  const disputedIds = new Set()
  for (const draft of drafts) {
    const before = flat(draft.base.payload)
    const after = flat(draft.local)
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const old = before.get(id), value = after.get(id)
      if (same(old, value) || same(current.get(id), value)) continue
      if (!proposals.has(id)) proposals.set(id, [])
      proposals.get(id).push({draft, value, old})
    }
  }
  for (const [id, changes] of proposals) {
    const existing = current.get(id)
    let selected = changes[0].value
    const disputed = changes.some(change => !same(change.old, existing) || !same(change.value, selected))
    if (disputed) {
      if (!resolve) {
        disputedIds.add(id)
        continue
      }
      selected = existing
      const seen = []
      for (const {value} of changes) {
        if (!seen.some(previous => same(previous, value)) && resolve(id, value, selected)) selected = value
        seen.push(value)
      }
    }
    if (selected) merged.set(id, selected)
    else merged.delete(id)
  }
  // Once the safe changes are acknowledged, retain only the disputed deltas.
  const leftovers = new Map()
  for (const draft of drafts) {
    const before = flat(draft.base.payload), after = flat(draft.local)
    const old = new Map(), next = new Map()
    for (const id of disputedIds) {
      if (same(before.get(id), after.get(id)) || same(after.get(id), current.get(id))) continue
      if (before.has(id)) old.set(id, before.get(id))
      if (after.has(id)) next.set(id, after.get(id))
    }
    if (old.size || next.size) leftovers.set(draft, {base:{revision:draft.base.revision,payload:unflat(old)},local:unflat(next)})
  }
  return {payload:unflat(merged), leftovers}
}
