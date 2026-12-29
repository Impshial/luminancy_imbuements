// All graph calculations run on local data. Each route is AND, routes for a result are OR.
export const lumi = id=>id.includes(':') ? id : 'luminancy:'+id
export function catalog(items){
  const byId=new Map(items.map(v=>[v.id,v]))
  if(byId.size!==items.length)throw Error('Duplicate progression id')
  const next=new Map(items.map(v=>[v.id,new Set()]))
  for(const v of items)for(const r of v.routes){
    if(!Number.isInteger(r.out)||r.out<1)throw Error('Invalid yield '+v.id)
    for(const [id,n] of r.needs){
      if(!byId.has(id)||!Number.isInteger(n)||n<1)throw Error('Invalid ingredient '+id+' for '+v.id)
      next.get(id).add(v.id)
    }
  }
  return {items,byId,next}
}

// Relax forward twice. First find actual routes, then estimate missing steps using
// unconfirmed acquisition leaves. Never give a cycle a starting supply.
export function evaluate(db,have=new Set(),choices={}){
  const states=new Map()
  for(const id of have)if(db.byId.has(id))states.set(id,{step:0,status:'Have',ready:true})
  for(const ready of [true,false]){
    if(!ready)for(const v of db.items){
      if(v.base&&!states.has(v.id)&&choices[v.id]==null)states.set(v.id,{step:0,status:'Missing',ready:false})
    }
    let changed=true
    while(changed){
      changed=false
      for(const v of db.items){
        const prev=states.get(v.id)
        if(prev && (prev.step===0||prev.ready!==ready))continue
        v.routes.forEach((route,index)=>{
          if(choices[v.id]!=null&&choices[v.id]!==index)return
          const deps=route.needs.map(([id])=>states.get(id))
          if(deps.some(s=>!s))return
          const step=1+Math.max(0,...deps.map(s=>s.step))
          const old=states.get(v.id)
          if(old && (old.step<step||old.step===step&&old.index<=index))return
          const status=!ready?'Missing':step===1?'Can make':'Needs steps'
          states.set(v.id,{step,route,index,status,ready})
          changed=true
        })
      }
    }
  }
  for(const v of db.items)if(!states.has(v.id))states.set(v.id,{step:Infinity,status:'Missing',blocked:true})
  return states
}

export function plan(states,target,amount=1){
  // Every chosen edge decreases step. Visit every parent before rounding a shared child.
  const rows=new Map()
  function add(id,n,role){
    const row=rows.get(id)??{id,consume:0,reuse:0,spare:0,batches:0}
    if(role==='use'||role==='cost')row.consume+=n
    else row.reuse=Math.max(row.reuse,n)
    rows.set(id,row)
  }
  add(target,amount,'use')
  for(const [id,state] of [...states].sort((a,b)=>b[1].step-a[1].step)){
    const row=rows.get(id)
    if(!row)continue
    row.total=row.consume+row.reuse
    const r=state.route
    if(!r)continue
    row.batches=Math.ceil(row.total/r.out)
    row.spare=row.batches*r.out-row.total
    for(const [child,n,role] of r.needs)add(child,role==='use'||role==='cost'?n*row.batches:n,role)
  }
  return rows
}

// Hide intermediates by following only real selected dependencies. Dashed
// edges are transitive, not extra inputs to the recipe.
export function project(ids,states){
  const result=[]
  for(const target of ids){
    const seen=new Set(),links=new Map()
    function visit(id){
      if(seen.has(id))return
      seen.add(id)
      for(const [source,n,role] of states.get(id)?.route?.needs??[]){
        if(!ids.has(source))visit(source)
        else if(!links.has(source)||target===id)
          links.set(source,{source,target,direct:target===id,n,role})
      }
    }
    visit(target)
    result.push(...links.values())
  }
  // Avoid redundant long dotted paths in collapsed views. Preserve every direct input.
  const incoming=new Map()
  for(const e of result){
    if(!incoming.has(e.target))incoming.set(e.target,new Set())
    incoming.get(e.target).add(e.source)
  }
  const ancestors=new Map()
  function upstream(id){
    if(!ancestors.has(id)){
      const all=new Set()
      for(const parent of incoming.get(id)??[]){
        all.add(parent)
        for(const dep of upstream(parent))all.add(dep)
      }
      ancestors.set(id,all)
    }
    return ancestors.get(id)
  }
  return result.filter(e=>e.direct||![...incoming.get(e.target)].some(parent=>upstream(parent).has(e.source)))
}

export function search(items,q){
  const query=q.trim().toLowerCase()
  const score=v=>{
    const name=v.name.toLowerCase()
    if(v.id===query||v.id.endsWith(':'+query)||name===query)return 0
    if(name.startsWith(query))return 1
    if(name.includes(query)||v.id.includes(query))return 2
    if(v.id==='luminancy:infusing_pedestal'&&'infusing pedestal'.includes(query))return 3
    return Infinity
  }
  return items.filter(v=>Number.isFinite(score(v))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name))
}
