import dagre from '@dagrejs/dagre'
import React,{useState,useRef,useEffect,useMemo,useCallback,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import ReactFlow,{Background,Handle,Position,MarkerType,BaseEdge} from 'reactflow'
import 'reactflow/dist/style.css'
import './map.css'
import {catalog,evaluate,lumi,plan,project,search} from './progression-model.js'
import {arrange,width,height} from './progression-layout.js'

const slots={
  Overview:'minecraft:quartz minecraft:diamond binding_glass reservoir lumina_collector lumite_shard librum infusing_pedestal infused_lumite_shard empty_core lumina_core luminance_wand_head luminance_wand action:charge oculus_lens oculus action:scan action:optics spectra:orange carbonized_iron steel_ingot artisans_bench wand_crafter orrery vestments_bench alchemy_table imbuement_altar',
  'First Wand':'luminance_wand',
  'First Steel':'steel_ingot',
  Discovery:'oculus action:scan orrery action:analysis',
  Extraction:'platform_socket platform resonator white_focal_lens spectra_collector action:optics action:split splitter mirror dampener spectra:orange action:transfer',
  Storage:'binding_glass binding_glass_pane reservoir transference_vial tank spectra_tank spectra_conduit luminall_pipe',
  Workstations:'steel_ingot tank artisans_bench vestments_bench orrery wand_crafter alchemy_table imbuement_altar action:alchemy action:outfit',
  Imbuement:'ritual_platform ritual_cornerstone pylon ring_foundation imbuement_altar altar:novice catalyst_base separation_catalyst imbue:barkcraft',
  Spellcraft:'luminance_wand wand_crafter learn:mage_light cast:mage_light rank:wand_apprentice rank:wand_adept rank:wand_expert rank:wand_master',
}
const presets=Object.fromEntries(Object.entries(slots).map(([k,v])=>[k,v.split(' ').map(lumi)]))
const names={use:'Ingredients',keep:'Reusable',cost:'Resource costs',condition:'Conditions',return:'Returned containers'}
const symbols={'Have':'✓','Can make':'+','Needs steps':'↗',Missing:'◇'}
const connectors={Curve:'default',Step:'step',Line:'straight'}
const connectorKey='luminancy.progression.connector.v1'
function readConnector(){
  try{
    const saved=localStorage.getItem(connectorKey)
    if(Object.hasOwn(connectors,saved))return saved
  }catch{}
  return 'Curve'
}
function RoutedEdge({sourceX,sourceY,targetX,targetY,data,...props}){
  let path='M '+sourceX+' '+sourceY
  let x=sourceX,y=sourceY
  for(const p of [...data.bends,{x:targetX,y:targetY}]){
    const mid=(x+p.x)/2
    if(data.step)path+=' L '+mid+' '+y+' L '+mid+' '+p.y+' L '+p.x+' '+p.y
    else path+=' C '+mid+' '+y+' '+mid+' '+p.y+' '+p.x+' '+p.y
    x=p.x;y=p.y
  }
  const center=data.bends[Math.floor(data.bends.length/2)]
  return <BaseEdge {...props} path={path} labelX={center.x} labelY={center.y}/>
}
const edgeTypes={routed:RoutedEdge}
const storage='luminancy.progression.have.v1'
const paths={
  search:'M16 16l5 5M18 10a8 8 0 1 0-16 0 8 8 0 0 0 16 0',
  fit:'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5',
  close:'M5 5l14 14M5 19L19 5',add:'M12 5v14M5 12h14',minus:'M5 12h14',
  map:'M2 3h6v6H2zM16 3h6v6h-6zM9 15h6v6H9zM5 9v3h14V9m-7 3v3',
  have:'M3 6l9-4 9 4v12l-9 4-9-4zM3 6l9 4 9-4m-9 4v12M8 4l9 4',
  check:'M4 12l5 5L20 6',arrow:'M5 12h14M13 6l6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',
  drop:'M12 2C9 7 5 10 5 14a7 7 0 1 0 14 0c0-4-4-7-7-12Z',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  bench:'M3 9h18v4H3zM5 13v8m14-8v8M7 9V4h10v5M6 16h12',
  reset:'M4 4v6h6M4 10a8.5 8.5 0 1 1 .8 6',
  cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10',
}
function Icon({name,size=17}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
const themes={
  binding_glass:['#c5edee','#8ac9d5','#64929d'], reservoir:['#dae7ec','#9bc5ca','#64828c'],
  lumina_collector:['#a7a5ac','#6c6979','#403d51'],infusing_pedestal:['#aba1c9','#514469','#353049'],
  steel_ingot:['#c6cfdb','#919dae','#536578'],infused_steel_ingot:['#d5b7ed','#ab88de','#705485']
}
function Art({v}){
  const id=v.id.split(':')[1],colors=themes[id], [top,left,right]=colors??[]
  const machine=v.kind==='Station', fluid=v.kind==='mB'
  return <span className={'pm-art '+(machine?'station':fluid?'fluid':'')}>
    {v.image?<img src={v.image} alt=""/>:colors?
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M3 9l13-7 13 7-13 7z" fill={top}/><path d="M3 9l13 7v14L3 23z" fill={left}/><path d="M16 16l13-7v14l-13 7z" fill={right}/>
        {id==='lumina_collector'?<path d="M7 9l9-5 9 5-9 4z" fill="#383549"/>:id==='infusing_pedestal'?<path d="M9 8l7-4 7 4-7 4z" fill="#a950fc"/>:<path d="M6 12v9l4 2M8 9l8-4" fill="none" stroke="#ffffffbb" strokeWidth="2"/>}
      </svg>:<Icon name={machine?'bench':fluid?'drop':v.kind==='Condition'||v.id.startsWith('energy:')?'bolt':v.kind==='Setup'||v.kind==='Structure'?'map':'cube'} size={22}/>}
  </span>
}
function State({s}){
  return <span className={'pm-state s'+s.status.split(' ')[0]}><b>{symbols[s.status]}</b>{s.status}</span>
}
function Tile({data:{v,s,inspect}}){
  return <button type="button" className="pm-tile" onClick={()=>inspect(v.id)} title={v.id}>
    <Handle type="target" position={Position.Left} isConnectable={false}/>
    <Art v={v}/><span><strong>{v.name}</strong><State s={s}/></span>
    <Handle type="source" position={Position.Right} isConnectable={false}/>
  </button>
}
const nodeTypes={item:Tile}
function amount(v,n){
  return n.toLocaleString('en-US')+(['SU','mB','Lumina'].includes(v.kind)?' '+v.kind:v.kind==='smelt'?' smelt'+(n===1?'':'s'):'')
}
function Finder({items,open}){
  const [q,set]=useState(''),[active,activate]=useState(0),[focus,show]=useState(false)
  const list=useMemo(()=>search(items,q),[items,q])
  const choose=v=>{if(v){open(v.id);show(false);set('');activate(0)}}
  return <div className="pm-find" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))show(false)}}>
    <Icon name="search"/><input type="search" aria-label="Find an item" placeholder="Find an item" autoComplete="off" role="combobox" aria-expanded={focus} aria-controls="choices"
      aria-activedescendant={focus?'choice'+active:undefined}
      onFocus={()=>show(true)} onClick={()=>show(true)} value={q} onChange={e=>{set(e.target.value);show(true);activate(0)}}
      onKeyDown={e=>{
        if(e.key==='Escape'&&focus){show(false);e.stopPropagation();e.currentTarget.blur()}
        if(e.key==='Enter'&&focus){e.preventDefault();choose(list[active]);e.currentTarget.blur()}
        if(['ArrowDown','ArrowUp'].includes(e.key)){
          e.preventDefault();show(true)
          const i=Math.max(0,Math.min(list.length-1,active+(e.key==='ArrowDown'?1:-1)))
          activate(i);document.getElementById('choice'+i)?.scrollIntoView({block:'nearest'})
        }
      }}/>
    {focus&&<div id="choices" role="listbox" aria-label="Items">
      {!list.length&&<p>No matching item</p>}
      {list.map((v,i)=><button role="option" id={'choice'+i} aria-selected={active===i} tabIndex={-1} key={v.id} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(v)}>
        <Art v={v}/><span>{v.name}<small>{v.id}</small></span></button>)}
    </div>}
  </div>
}

function Details({v,db,states,have,toggle,focus,choose,choices}){
  const s=states.get(v.id), owned=have.has(v.id)
  const index=choices[v.id]??s.index??(v.base?null:0)
  const route=v.routes[index]
  const rows=[...plan(states,v.id).values()].filter(row=>row.id!==v.id)
  const missing=rows.filter(row=>{const t=states.get(row.id);return !t.ready&&!t.route})
  const producing=rows.filter(row=>states.get(row.id).route).reverse()
  const unlocks=[...db.next.get(v.id)]
  const link=(id,n,extra='')=>{
    const a=db.byId.get(id)
    return <div key={id} className="pm-line">
      <button className="pm-goto" onClick={()=>focus(id)}><Art v={a}/><span>{a.name}{extra&&<small>{extra}</small>}</span></button>
      {n!=null&&<strong>{amount(a,n)}</strong>}
      <button className="pm-toggle" aria-pressed={have.has(id)} title={(have.has(id)?'Remove ':'Mark as Have · ')+a.name} aria-label={'Have '+a.name} onClick={()=>toggle(id)}><Icon name={have.has(id)?'check':'add'} size={14}/></button>
    </div>
  }
  const blurb=v.note||(route?'Use '+route.label+' to make '+route.out+' × '+v.name+'.':'No supported route.')
  return <>
    <div className="pm-detail-head"><Art v={v}/><div><h2>{v.name}</h2><small>{v.id}</small></div></div>
    <p>{blurb}</p>
    <div className="pm-status"><State s={s}/><span>{s.blocked?'Blocked':s.step>0?(s.ready?'Step ':'Potential step ')+s.step:''}</span>
      <button className="pm-have" aria-pressed={owned} onClick={()=>toggle(v.id)}><Icon name={owned?'check':'add'}/>{owned?'Have':'Mark as Have'}</button>
    </div>
    {s.blocked&&<p role="alert">No starting supply for this route. Choose another route or confirm an existing supply.</p>}
    {v.routes.length>0&&(v.routes.length>1||v.base)&&<label className="pm-variants">Any one route
      <select value={choices[v.id]??'auto'} onChange={e=>choose(v.id,e.target.value)}>
        <option value="auto">Automatic · {v.base&&s.index==null?'Acquire':route?.label}</option>
        {v.routes.map((r,i)=><option key={i} value={i}>{r.label}</option>)}
      </select></label>}
    {route&&<section>
      <div className="pm-process"><b>{route.label}</b><span>Yield {amount(v,route.out)}</span></div>
      {route.note&&<p>{route.note}</p>}
      {Object.entries(names).map(([role,label])=>{
        const parts=route.needs.filter(a=>a[2]===role)
        return parts.length?<div key={role}><h3>{label}{role==='use'&&parts.length>1?' · all required':''}</h3>
          {parts.map(([id,n])=>link(id,n,states.get(id).status))}</div>:null
      })}
    </section>}
    {missing.length>0&&<details open><summary>Missing supplies · {missing.length}</summary>
      {missing.map(({id,total})=>link(id,total))}</details>}
    {producing.length>0&&<details><summary>Build order & quantities · {producing.length}</summary>
      {producing.map(({id,total,spare,consume,reuse,batches})=>link(id,total,[
        'Step '+states.get(id).step, batches>1?batches+' batches':'',consume&&reuse?consume+' used + '+reuse+' reused':'',spare?amount(db.byId.get(id),spare)+' left':''].filter(Boolean).join(' · ')))}</details>}
    {unlocks.length>0&&<details open><summary>Used for · {unlocks.length}</summary>{unlocks.map(id=>link(id))}</details>}
    <p className="pm-source">Source<br/>{[v.source,route?.source].filter(Boolean).join(' · ')}</p>
  </>
}

function MapPage({data,db}){
  const [have,setHave]=useState(()=>{
    try{return new Set(JSON.parse(localStorage.getItem(storage)??'[]').filter(id=>db.byId.has(id)))}catch{return new Set()}
  })
  const [connector,setConnector]=useState(readConnector)
  useEffect(()=>{try{localStorage.setItem(connectorKey,connector)}catch{}},[connector])
  const [choices,setChoices]=useState({})
  const [group,setGroup]=useState('Overview'),[target,setTarget]=useState(null)
  const [raw,setRaw]=useState(false),[selected,setSelected]=useState(null)
  const [inventory,setInventory]=useState(false),[flow,setFlow]=useState(null)
  const [sizes,setSizes]=useState({}),[hover,setHover]=useState(null)
  const [revision,resetView]=useState(0)
  const stage=useRef(),panel=useRef(),moved=useRef(false),start=useRef(null),prev=useRef(-1)
  const states=useMemo(()=>evaluate(db,have,choices),[db,have,choices])
  const roots=target?[target]:presets[group]
  const routeMode=!!target||roots.length===1
  const open=inventory||!!selected
  const ids=new Set(roots)
  if(routeMode||raw)for(const id of roots)for(const [dep] of plan(states,id)){
    const item=db.byId.get(dep)
    if(raw||!item.base||states.get(dep).route||['minecraft:diamond','minecraft:quartz',lumi('lumite_shard')].includes(dep))ids.add(dep)
  }
  if(selected)ids.add(selected)
  const links=project(ids,states)
  const idsKey=JSON.stringify([...ids])
  const {locations,bends}=useMemo(()=>{
    const bends=new Map()
    return {locations:arrange(new Set(JSON.parse(idsKey)),links,states,sizes,dagre,bends),bends}
  },[states,idsKey,sizes])
  const highlight=new Set(selected?plan(states,selected).keys():[])
  const adjacent=new Set(links.filter(e=>e.source===selected).map(e=>e.target))
  const inspect=useCallback(id=>{
    if(moved.current)return
    setSelected(id);setInventory(false)
  },[])
  function selectGroup(g){
    setGroup(g);setTarget(null);setSelected(null);setInventory(false);setRaw(false);resetView(n=>n+1)
  }
  const focus=id=>{
    setInventory(false);setSelected(id);setTarget(id);setRaw(false);resetView(n=>n+1)
  }
  const close=()=>{setSelected(null);setInventory(false)}
  function choose(id,value){
    const next={...choices}
    if(value==='auto')delete next[id]
    else next[id]=Number(value)
    setChoices(next)
  }
  function toggle(id){
    const copy=new Set(have)
    if(copy.has(id))copy.delete(id)
    else copy.add(id)
    setHave(copy)
  }
  useEffect(()=>{try{localStorage.setItem(storage,JSON.stringify([...have]))}catch{}},[have])
  useEffect(()=>{if(open){panel.current.scrollTop=0;panel.current.focus({preventScroll:true})}},[selected,inventory])
  const fit=()=>flow?.fitView({padding:.09,minZoom:.08,maxZoom:1.2,duration:220})
  const measure=useCallback(changes=>{
    const resized=changes.filter(c=>c.type==='dimensions'&&c.dimensions)
    if(resized.length)setSizes(old=>{
      const next={...old}
      let changed=false
      for(const {id,dimensions:d} of resized){
        const p=old[id]??{width,height}
        if(p.width!==d.width||p.height!==d.height){next[id]=d;changed=true}
      }
      return changed?next:old
    })
  },[])
  // Preserve the world transform on ordinary clicks. Move just enough to keep
  // the inspected node on the visible side of the drawer.
  useLayoutEffect(()=>{
    if(!flow)return
    const fresh=prev.current!==revision
    prev.current=revision
    const w=stage.current.clientWidth,h=stage.current.clientHeight
    const p=flow.getViewport()
    let {x,y,zoom}=p
    if(fresh){
      const maxX=Math.max(...[...locations.values()].map(pos=>pos.x+width))+26
      zoom=Math.max(.94,Math.min(1.06,w/maxX))
      x=Math.max(4,(w-maxX*zoom)/2)
      const visible=[...locations].filter(([,pos])=>pos.x*zoom<w-40)
      const top=Math.min(...visible.map(([,pos])=>pos.y))
      const bottom=Math.max(...visible.map(([id,pos])=>pos.y+(sizes[id]?.height??height)))
      y=Math.max(30,(h-(bottom-top)*zoom)/2)-top*zoom
    }
    if(selected){
      const pos=locations.get(selected)
      const bx=(pos.x+width/2)*zoom,by=(pos.y+(sizes[selected]?.height??height)/2)*zoom
      const pad=Math.min(w/2,width/2*zoom+22)
      x=(fresh?w/2:Math.max(pad,Math.min(w-pad,x+bx)))-bx
      y=(fresh?h/2:Math.max(58,Math.min(h-65,y+by)))-by
    }
    if(fresh||selected)flow.setViewport({x,y,zoom})
  },[revision,flow,selected,locations,open])
  const nodes=[...ids].map(id=>({
    id,type:'item',position:locations.get(id),data:{v:db.byId.get(id),s:states.get(id),inspect},
    selected:selected===id,focusable:false,
    className:selected===id?'current':!selected?'':highlight.has(id)?'prereq':adjacent.has(id)?'outbound':'muted-node'
  }))
  const edges=links.map(({source,target,direct,n,role})=>{
    const active=selected&&(source===selected||highlight.has(target))
    const color=active?(source===selected?'#177b79':'#7542b1'):selected?'#d6d1de':'#9b8ab8'
    const id=source+'>'+target
    const routed=connector!=='Line'&&bends.has(id)
    return {id,source,target,type:routed?'routed':connectors[connector],data:{bends:bends.get(id),step:connector==='Step'},selectable:false,focusable:false,
      markerEnd:{type:MarkerType.ArrowClosed,color,width:17,height:17},
      style:{stroke:color,opacity:!selected||active?1:.45,strokeWidth:active?2.7:1.7,strokeDasharray:direct?'':'5 4'},
      label:hover===id?(direct?names[role]+' × '+n:'Through intermediate steps'):undefined,
      labelBgStyle:{fill:'#fff'},labelStyle:{fill:'#352447',fontWeight:600,fontSize:13},zIndex:hover===id?2:active?1:0}
  })
  return <div className={'pm-shell'+(open?' with-panel':'')} onKeyDown={e=>{if(e.key==='Escape')close();moved.current=false}}>
    <div className="pm-toolbar">
      <h1>Progression Map</h1><span className="pm-version" title={data.commit}>v{data.version}</span>
      <Finder items={db.items} open={focus}/>
      <button className="pm-btn" aria-pressed={inventory} onClick={()=>{setSelected(null);setInventory(!inventory)}}><Icon name="have"/>Have · {have.size}</button>
      <button className="pm-btn pm-reset" aria-label="Reset" disabled={!have.size&&!Object.keys(choices).length} onClick={()=>{setHave(new Set());setChoices({})}}><Icon name="reset"/>Reset</button>
    </div>
    <div className="pm-tabs">
      <button aria-pressed={!target&&group==='Overview'} onClick={()=>selectGroup('Overview')}><Icon name="map"/>Overview</button>
      <div>{Object.keys(presets).slice(1).map(g=><button key={g} aria-pressed={!target&&group===g} onClick={()=>selectGroup(g)}>{g}</button>)}</div>
      <label><input type="checkbox" checked={raw} onChange={()=>{setRaw(!raw);resetView(n=>n+1)}}/>Materials</label>
    </div>
    <div className="pm-body">
      <div className="pm-stage" ref={stage} onPointerDownCapture={e=>{start.current=[e.clientX,e.clientY];moved.current=false}}
        onPointerMoveCapture={e=>{if(e.buttons&&start.current&&Math.hypot(e.clientX-start.current[0],e.clientY-start.current[1])>5)moved.current=true}}
        onPointerUpCapture={()=>{start.current=null;setTimeout(()=>moved.current=false,200)}}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={setFlow}
          onNodesChange={measure} onEdgeMouseEnter={(_,edge)=>setHover(edge.id)} onEdgeMouseLeave={()=>setHover(null)}
          nodesDraggable={false} nodesConnectable={false} edgesUpdatable={false} elementsSelectable={false}
          onPaneClick={()=>{if(!moved.current)close()}} zoomOnDoubleClick={false} selectNodesOnDrag={false}
          minZoom={.08} maxZoom={1.8} deleteKeyCode={null} panOnDrag zoomOnPinch>
          <Background gap={22} size={1.15} color="#d3cddd"/>
        </ReactFlow>
        <div className="pm-zoom">
          <button aria-label="Zoom out" onClick={()=>flow.zoomOut()}><Icon name="minus"/></button>
          <button aria-label="Zoom in" onClick={()=>flow.zoomIn()}><Icon name="add"/></button>
          <button onClick={fit}><Icon name="fit"/>Fit view</button>
          <label className="pm-connect"><span>Connectors</span>
            <select aria-label="Connector style" value={connector} onChange={e=>setConnector(e.target.value)}>
              {['Step','Curve','Line'].map(type=><option key={type}>{type}</option>)}
            </select>
          </label>
        </div>
        {target&&<button className="pm-context" onClick={()=>focus(target)}><Icon name="map"/>{db.byId.get(target).name}</button>}
      </div>
      {open&&<aside className="pm-side" ref={panel} tabIndex={-1} aria-label={inventory?'Available supplies':'Item details'}>
        <div className="pm-sidebar">
          {selected?<button onClick={()=>focus(selected)}><Icon name="map"/>Show path</button>:<strong>Have · {have.size}</strong>}
          <button aria-label="Close details" onClick={close}><Icon name="close" size={19}/></button>
        </div>
        {inventory?<div className="pm-inventory">
          {!have.size&&<p>Select a node and mark it as Have to record access.</p>}
          {[...have].map(id=><div className="pm-line" key={id}><button className="pm-goto" onClick={()=>focus(id)}><Art v={db.byId.get(id)}/>{db.byId.get(id).name}</button><button onClick={()=>toggle(id)} aria-label={'Remove '+id}><Icon name="close"/></button></div>)}
        </div>:<Details {...{v:db.byId.get(selected),db,states,have,toggle,focus,choices,choose}}/>}
        <p className="pm-source">Have assumes repeatable access. Amounts are per plan, independent of inventory.</p>
      </aside>}
    </div>
    <div className="pm-foot"><span>{ids.size} nodes</span><span>Solid · direct</span><span>Dashed · via steps</span><span>Have assumes repeatable access</span>
      <a href="/progression-licenses.txt">Licenses</a></div>
  </div>
}
const root=createRoot(document.getElementById('progression'))
fetch('/progression-data.json').then(r=>r.json()).then(data=>{
  for(const v of data.items)v.image=data.images[v.icon]
  root.render(<MapPage data={data} db={catalog(data.items)}/>)
}).catch(()=>root.render(<p role="alert">Map data unavailable. Reload the page.</p>))
