import {codes,hues} from './cost.js'
import {sprite} from './research-art.js'
import {subject,rings,spokes,targets,initial,locked,position,socket,evaluate,change,challengeCatalog} from './orrery-model.js'

const radii=[16,29,42]
function tracks(canvas){
  const g=canvas.getContext('2d')
  // Draw on a low-resolution grid for hard, stepped copper highlights.
  for(const radius of radii){
    for(let y=0;y<300;y++)for(let x=0;x<300;x++){
      const d=Math.hypot(x-150,y-150)-radius*3
      if(Math.abs(d)>1.8)continue
      g.fillStyle=d<-.9?'#552d1e':d<0?'#ffce84':d<1?'#c47943':'#6b3c23'
      g.fillRect(x,y,1,1)
    }
  }
}
export function orrery(ui,live){
  const {root,colors,summary,gem,escape,amounts}=ui
  const {catalog,snapshot}=challengeCatalog(live)
  let state=initial(),history=[],reload=null
  const $=selector=>root.querySelector(selector)
  const name=c=>colors[codes.indexOf(c)]
  const hue=c=>hues[codes.indexOf(c)]
  const slotName=i=>spokes[position(state,i)]+' - '+rings[Math.floor(i/3)]
  const breakdown=su=>codes.filter(c=>su[c]).map(c=>`<span style="--hue:${hue(c)}">${gem(c)} ${su[c]} ${name(c)}</span>`).join('')||'0 SU'
  const [tool,ability]=subject.id.split('-')
  ui.subject.innerHTML=`<span>${tool}</span> <em>/</em> ${ability} <b>${subject.tier}</b>`
  ui.actions.innerHTML='<button>Reset</button>'
  root.innerHTML=`<div class="boardMain">
    <div class="stage">
      <div class="board">
        <canvas width="300" height="300" aria-hidden="true"></canvas>
        <span class="goal">Align all spokes</span>
        <output id="score" aria-live="polite"></output>
        <div class="links"></div>
        <div class="center" aria-hidden="true"></div>
        ${targets.map((target,i)=>`<div class="target t${i}" style="--hue:${hue(Object.keys(target)[0])}">${summary(target)}</div>`).join('')}
        ${state.slots.map((_,i)=>`<button class="socket" data-slot="${i}" style="--radius:${radii[Math.floor(i/3)]}cqw"></button>`).join('')}
        <span class="equation">Inner + Middle - Outer</span>
      </div>
    </div>
    <div class="instruments">
      <div class="rotate"><h2>Rotate</h2>
        ${rings.map((ring,i)=>`<div><span>${ring}</span>
          <button aria-label="Rotate ${ring} counterclockwise" data-ring="${i}" data-step="-1">&lt;</button>
          <button aria-label="Rotate ${ring} clockwise" data-ring="${i}" data-step="1">&gt;</button></div>`).join('')}
      </div>
      <div class="details"><div id="preview" role="status"></div><div id="reading"></div></div>
    </div>
  </div>
  <div class="foot">
    <div><div id="hint" role="status"></div><button id="rulesButton">How to play</button></div>
    <button id="choose">Catalog</button><button id="undo">Undo</button><button id="remove">Remove</button>
  </div>
  <dialog><h2>Orrery Alignment</h2>
    <p>Select a socket, then choose a material. Use each material once. A padlock fastens a material to its ring. It turns with the ring.</p>
    <p>Turn a ring 120 degrees at a time. Read each straight spoke from the center out. Each neighboring pair must share a positive Spectra type. Dashes mark a broken link.</p>
    <p>Add the inner and middle SU, then subtract the outer SU by type. For example, 3 Nexus + 1 Nexus - 2 Nexus leaves 2 Nexus.</p>
    <p>Fill every socket. Match all three fixed targets at once, with zero left over in every other type.</p>
    <form method="dialog"><button>Close</button></form>
  </dialog>`
  tracks($('canvas'))
  const buttons=[...root.querySelectorAll('.socket')]
  const lines=[]
  for(let s=0;s<3;s++)for(let j=0;j<2;j++){
    const link=document.createElement('button')
    link.className='link'
    link.style.cssText=`--angle:${s*120}deg;--radius:${(radii[j]+radii[j+1])/2}cqw`
    link.onclick=()=>select(socket(state,j+1,s))
    link.onfocus=link.onmouseenter=()=>hint(link.title)
    link.onblur=link.onmouseleave=()=>hint()
    $('.links').append(link)
    lines.push(link)
  }
  function hint(text){
    if(root.classList.contains('solved'))text=ability+' researched'
    $('#hint').textContent=text??(locked(state.selected)?'Locked to this ring. Turn it or select another socket.':
      rings[Math.floor(state.selected/3)]+' socket selected. '+(state.slots[state.selected]?'Choose a replacement or remove it.':'Choose a material.'))
  }
  function describe(link,j){
    return rings[j]+' + '+rings[j+1]+(link===null?' - missing material':link.length?' share '+link.map(name).join(', '):' share no Spectra')
  }
  function delta(result){
    const {target,actual,diff}=result
    return codes.filter(c=>target[c]||actual[c]).map(c=>{
      const d=diff[c]
      return `<div class="difference">${gem(c)} ${name(c)} ${actual[c]} / ${target[c]??0}
        ${d?`<strong>${Math.abs(d)} ${d>0?'excess':'short'}</strong>`:'<strong class="good">Exact</strong>'}</div>`
    }).join('')
  }
  function preview(item){
    const el=$('#preview')
    ui.feedback.textContent=''
    if(!item){el.replaceChildren();return}
    const next=change(state,{id:item.id})
    if(next.error){el.textContent=ui.feedback.textContent=next.error;return}
    const result=evaluate(next,catalog)[position(state,state.selected)]
    ui.feedback.textContent=result.status+' - '+summary(result.actual)
    $('.details').scrollTop=0
    el.innerHTML=`<h3>Preview - ${result.status}</h3>${delta(result)}`
  }
  function paint(message){
    const results=evaluate(state,catalog)
    const count=results.filter(r=>r.status==='Aligned').length
    $('#score').textContent=count+' / 3'
    $('.center').textContent=count+' / 3'
    root.classList.toggle('solved',count===3)
    for(const [s,result] of results.entries()){
      const target=$('.t'+s)
      target.textContent=(result.status==='Aligned'?'OK ':'')+summary(result.target)
      target.dataset.status=result.status
      target.title=spokes[s]+' - '+result.status
      result.links.forEach((link,j)=>{
        const line=lines[s*2+j]
        line.dataset.status=link===null?'pending':link.length?'shared':'broken'
        line.style.setProperty('--hue',link?.length?hue(link[0]):'#966340')
        line.title=spokes[s]+': '+describe(link,j)
        line.setAttribute('aria-label',line.title)
      })
    }
    buttons.forEach((button,i)=>{
      const ring=Math.floor(i/3), item=catalog.get(state.slots[i])
      const label=slotName(i)+(locked(i)?' - locked':'')+' - '+(item?item.name+' - '+summary(item.su):'empty')
      button.style.setProperty('--angle',120*(i%3+state.turns[ring])+'deg')
      button.style.setProperty('--hue',hue(Object.keys(targets[position(state,i)])[0]))
      button.classList.toggle('matched',results[position(state,i)].status==='Aligned')
      button.setAttribute('aria-pressed',String(state.selected===i))
      button.setAttribute('aria-label',label)
      button.title=label
      button.innerHTML=(item?sprite(item.id):'+')+(locked(i)?'<i class="padlock"></i>':'')
    })
    const s=position(state,state.selected),result=results[s]
    $('#reading').innerHTML=`<h2>${spokes[s]} spoke</h2><div class="status" data-status="${result.status}">${result.status}</div>
      <h3>Target</h3>${breakdown(result.target)}
      <h3>Current / Target</h3>${delta(result)}
      ${result.links.map((link,j)=>link?.length===0?`<div class="bad">${describe(link,j)}</div>`:'').join('')}
      <details><summary>Contributions</summary>${result.items.map((item,i)=>`<div>${i===2?'-':'+'} ${item?escape(item.name):rings[i]+' empty'}<div class="yield">${item?amounts(item.su):''}</div></div>`).join('')}</details>`
    $('#remove').disabled=locked(state.selected)||!state.slots[state.selected]
    $('#undo').disabled=!history.length
    $('#choose').disabled=locked(state.selected)
    preview(null)
    hint(count===3?ability+' researched':message)
    ui.updateUsed(state.slots.filter(Boolean))
  }
  function select(i){
    state={...state,selected:i}
    paint()
    if(!locked(i)&&matchMedia('(max-width: 900px)').matches)ui.openPicker()
  }
  function apply(action){
    const next=change(state,action)
    if(next.error){hint(next.error);ui.feedback.textContent=next.error;return false}
    history.push(state)
    state=next
    paint()
    return true
  }
  buttons.forEach((button,i)=>button.onclick=()=>select(i))
  for(const button of root.querySelectorAll('[data-ring]')){
    button.onclick=()=>apply({ring:+button.dataset.ring,step:+button.dataset.step})
  }
  $('#rulesButton').onclick=()=>$('dialog').showModal()
  $('#choose').onclick=ui.openPicker
  $('#remove').onclick=()=>apply({id:null})
  $('#undo').onclick=()=>{if(history.length){state=history.pop();paint()}}
  ui.actions.firstChild.onclick=()=>{
    if(reload){reload();return}
    state=initial()
    history=[]
    root.classList.add('resetting')
    paint()
    void root.offsetWidth
    root.classList.remove('resetting')
  }
  paint()
  return {catalog,snapshot,preview,place:id=>apply({id}),dirty:()=>history.length>0,onReset:fn=>{reload=fn}}
}
