import {codes,hues,names} from './cost.js'
import {splitKey,values,idValid} from './spectra-model.js'
import {sprite} from './research-art.js'
import {orrery} from './orrery.js'

const games=[{id:'orrery',label:'Orrery Alignment',board:orrery}]
const $=id=>document.getElementById(id)
const selected=new Set(), colors=codes.map((c,i)=>spectraNames[names[i]])
const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
function gem(code){
  const i=codes.indexOf(code)
  return `<i class="gem" aria-hidden="true" style="--hue:${hues[i]}"></i>`
}
function summary(su){
  return codes.filter(c=>su[c]).map(c=>su[c]+' '+colors[codes.indexOf(c)]).join(', ')||'0 SU'
}
function amounts(su){
  return codes.filter(c=>su[c]).map(c=>{
    const name=colors[codes.indexOf(c)]
    return `<span class="amount" title="${name}">${gem(c)}<span class="sr">${name} </span>${su[c]}</span>`
  }).join('')||'0 SU'
}
const picker=$('picker'),list=$('materials')
const feedback=document.createElement('div')
feedback.id='pickerFeedback'
feedback.setAttribute('role','status')
list.before(feedback)
const narrow=matchMedia('(max-width: 900px)')
let focusBack
function closePicker(){
  if(!picker.classList.contains('open'))return
  picker.classList.remove('open')
  document.querySelector('header').inert=$('gameBoard').inert=$('game').inert=document.querySelector('.heading').inert=false
  focusBack?.focus({preventScroll:true})
  board.preview(null)
}
function openPicker(){
  if(!narrow.matches){$('search').focus();return}
  focusBack=document.activeElement
  picker.classList.add('open')
  document.querySelector('header').inert=$('gameBoard').inert=$('game').inert=document.querySelector('.heading').inert=true
  $('search').focus()
}
$('closePicker').onclick=closePicker
narrow.addEventListener('change',closePicker)
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePicker()})
for(const [i,c] of codes.entries()){
  const button=document.createElement('button')
  button.innerHTML=gem(c)
  button.setAttribute('aria-label',colors[i]+' ('+names[i]+')')
  button.dataset.name=colors[i]
  button.style.setProperty('--hue',hues[i])
  button.setAttribute('aria-pressed','false')
  button.onclick=()=>{
    if(selected.has(c))selected.delete(c)
    else selected.add(c)
    button.setAttribute('aria-pressed',String(selected.has(c)))
    filter()
  }
  $('filters').append(button)
}
$('clear').onclick=()=>{
  $('search').value=''
  selected.clear()
  for(const b of $('filters').children)b.setAttribute('aria-pressed','false')
  filter()
}
$('search').oninput=filter
let board,live,all=[],matches=[],shown=0,used=new Set()
function updateUsed(ids){
  used=new Set(ids)
  for(const row of list.querySelectorAll('button')){
    const on=used.has(row.dataset.id)
    row.classList.toggle('inUse',on)
    row.querySelector('b').textContent=on?'In use':'+'
  }
}
function more(){
  const chunk=matches.slice(shown,shown+60)
  shown+=chunk.length
  for(const item of chunk){
    const row=document.createElement('button')
    row.dataset.id=item.id
    row.title=item.id+' - '+summary(item.su)
    row.innerHTML=`${sprite(item.id)}<span class="materialName">${escape(item.name)}</span><span class="yield">${amounts(item.su)}</span><b>+</b>`
    row.onmouseenter=row.onfocus=()=>board.preview(item)
    row.onmouseleave=row.onblur=()=>board.preview(null)
    row.onclick=()=>{if(board.place(item.id))closePicker()}
    list.append(row)
  }
  updateUsed(used)
}
list.onscroll=()=>{
  if(shown<matches.length && list.scrollHeight-list.scrollTop-list.clientHeight<250)more()
}
function filter(){
  board?.preview(null)
  const q=$('search').value.trim().toLowerCase()
  matches=all.filter(item=>(item.name.toLowerCase().includes(q)||item.id.includes(q))
      && [...selected].every(c=>item.su[c]>0))
  shown=0
  list.replaceChildren()
  list.scrollTop=0
  if(matches.length)more()
  else list.textContent='No matching materials. Clear filters or change the search.'
}
function index(rows){
  const catalog=new Map()
  for(const [key,row] of Object.entries(rows)){
    const [kind,id]=splitKey(key)
    if(!['items','blocks'].includes(kind)||!idValid(id)||typeof row.name!=='string')continue
    // One choice per registry ID. As in the Simulator, prefer the item over its block.
    if(kind==='blocks' && catalog.has(id))continue
    const su=values(rows,key)
    if(codes.every(c=>su[c]===null||Number.isSafeInteger(su[c]) && su[c]>=0))
      catalog.set(id,{id,name:row.name,su})
  }
  if(!catalog.size)throw Error('No Catalog')
  return catalog
}
function start(){
  const game=games.find(g=>g.id===$('game').value)
  const ui={root:$('gameBoard'),actions:$('gameActions'),subject:$('subject'),openPicker,feedback,
    updateUsed,escape,summary,amounts,gem,colors}
  board=game.board(ui,live)
  all=[...board.catalog.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
  $('source').textContent=board.snapshot?(live?'Local playtest snapshot + Catalog':'Offline - local playtest snapshot'):all.length+' materials'
  $('retry').hidden=!board.snapshot
  filter()
}
async function load(){
  $('retry').disabled=true
  $('source').textContent='Loading Catalog...'
  try{
    const response=await fetch('/api/spectra',{cache:'no-store',signal:AbortSignal.timeout(12000)})
    if(!response.ok)throw Error()
    const data=await response.json()
    live=index(data.rows)
    if(board){
      // Don't change the active profiles halfway through a game.
      if(board.dirty()){
        $('source').textContent='Catalog available. Reset to reload.'
        $('retry').hidden=true
        board.onReset(start)
        return
      }
    }
    start()
  }catch{
    if(!live)$('source').textContent='Offline - local playtest snapshot'
    else $('source').textContent='Local playtest snapshot - retry failed'
    $('retry').hidden=false
  }finally{$('retry').disabled=false}
}
for(const game of games)$('game').add(new Option(game.label,game.id))
$('game').onchange=start
$('retry').onclick=load
start()
load()
