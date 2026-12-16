import {codes,effectiveCost,costText,costEditor} from './cost.js'
import {valid,validRecord,same,imported,reconcile,recoverDrafts} from './model.js'
import {draftKey,readDrafts,writeDraft} from './drafts.js'

const $=id=>document.getElementById(id), data=JSON.parse($('data').textContent), choices=Object.create(null)
const colors={R:['Red','Force','#E53935'],O:['Orange','Heat','#FF8800'],Y:['Yellow','Radiance','#FFE135'],G:['Green','Life','#35D04F'],C:['Cyan','Cohesion','#00E5E5'],B:['Blue','Space','#2855FF'],V:['Violet','Essence','#A020F0']}
const groups=['All',...new Set(data.map(d=>d.g))],states=['Review','Keep','Revise','Later','Cut']

const categories=groups.slice(1), initialCount=data.length
let mineOnly=false,editing="",pending=""
const safe=x=>String(x).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const norm=v=>v.trim().replace(/\s+/g,' ')
const key=v=>norm(v).toLowerCase()
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
function selectMine(v){mineOnly=v;$('mine').setAttribute('aria-pressed',String(v))}
function resetFilters(){group='All';item='';$('color').value=$('state').value=$('search').value='';selectMine(false)}
function editorTargets(){
 $('targets').replaceChildren()
 for(const t of new Set(data.filter(d=>d.g===$('cat').value).map(d=>d.t)))$('targets').appendChild(new Option(t,t))
}
for(const g of categories)$('cat').add(new Option(g,g))
for(const s of states)$('verdict').add(new Option(s,s))
let dialogCost, dialogChanges
$('cat').onchange=()=>{$('target').value='';editorTargets()}
function openEditor(d){
 editing=d?.id||''
 const current=data.find(r=>r.t===item&&(group==='All'||r.g===group))
 $('cat').value=d?.g||current?.g||(group==='All'?'Tools':group)
 editorTargets()
 $('target').value=d?.t||item
 $('titleField').value=d?.n||''
 $('effectField').value=d?.effect||''
 $('bounds').value=d?.limit||''
 $('verdict').value=d?decisionFor(d):'Review'
 dialogCost=effectiveCost(d||{id:'',c:''},choices[d?.id]);dialogChanges={}
 const host=$('picks');costEditor(host,dialogCost,(c,v)=>{dialogChanges[c]=v})
 $('formHeading').textContent=d?'Edit Imbuement':'New Imbuement'
 $('commit').textContent=d?'Save changes':'Add Imbuement'
 $('warning').textContent=''
 $('editor').showModal()
 $('editor').scrollTop=0
 $(item||d?'titleField':'target').focus()
}
function commit(e){
 e.preventDefault()
 let t=norm($('target').value), n=norm($('titleField').value), g=$('cat').value, effect=$('effectField').value.trim(),limit=$('bounds').value.trim()
 const fail=(s,id)=>{$('warning').textContent=s;$(id).focus()}
 if(!t)return fail('Choose an item or type its name.','target')
 if(!n)return fail('Give this Imbuement a name.','titleField')
 if(!effect)return fail('Describe the effect first.','effectField')
 if(!editing&&data.length-initialCount>=2000)return fail('The catalog already has 2,000 custom ideas.','titleField')
 const same=data.find(d=>key(d.t)===key(t)&&d.id!==editing)
 if(same&&same.g!==g)return fail('This item is listed under '+same.g+'. Choose that category.','cat')
 if(same)t=same.t
 if(data.some(d=>key(d.t)===key(t)&&key(d.n)===key(n)&&d.id!==editing))return fail('That Imbuement already exists for this item. Choose a different name.','titleField')
 const c=codes.filter(k=>dialogCost[k]!==0).join('')
 const d={id:editing||'personal-'+uid(),mine:true,n,t,g,effect,limit,c}
 if(editing){const i=data.findIndex(r=>r.mine&&r.id===editing);if(i<0)return;data[i]=d}else data.push(d)
 choices[d.id]={...choices[d.id],state:$('verdict').value,note:note(d)}
 if(Object.keys(dialogChanges).length)choices[d.id].cost={...choices[d.id].cost,...dialogChanges}
 $('editor').close()
 const wasMine=mineOnly; resetFilters();selectMine(wasMine)
 group=d.g;item=d.t;nav();render();persist()
 $('card-'+d.id)?.scrollIntoView({block:'center'})
}
function removeIdea(){
 const i=data.findIndex(d=>d.id===pending&&d.mine)
 if(i<0)return
 data.splice(i,1);delete choices[pending];pending=''
 $('confirmRemove').close()
 if(!data.some(d=>d.t===item))item=''
 nav();render();persist()
}
function customControls(d,a){
 a.id='card-'+d.id
 const box=document.createElement('div');box.className='customactions'
 box.innerHTML='<small>Custom idea</small><button>Edit</button><button>Delete</button>'
 box.querySelector('button').onclick=()=>openEditor(d)
 box.querySelector('button:last-child').onclick=()=>{
 pending=d.id;$('deleting').textContent=d.n+' on '+d.t+' and its notes will be removed from this catalog.'
 $('confirmRemove').showModal();$('back').focus()
 }
 a.appendChild(box)
}
$('closeForm').onclick=$('cancel').onclick=()=>$('editor').close()
$('back').onclick=()=>{$('confirmRemove').close();pending=''}
$('remove').onclick=removeIdea
$('newIdea').onclick=()=>openEditor()
$('draft').onsubmit=commit
$('mine').onclick=()=>{const v=!mineOnly;resetFilters();selectMine(v);nav();render()}
let group='Tools',item='Pickaxe'
const rules={
All:'Use the item and Spectra filters together. An Imbuement changes how the original item works. The target keeps its identity, wear, existing enchantments and other compatible abilities.',
Tools:'Apply one gathering pattern per action. Affected blocks each count toward durability and must be valid for the original tool. Sneak for a precise single action. Only process the resulting drops once.',
Adventuring:'These effects belong to equipped items. Removing the item ends its passive benefit. Use positioning, timing and trade-offs to give each ability a purpose beyond a numerical bonus.',
Utility:'Bind destinations and samples deliberately. An Imbuement can remember a place the player has visited or a material they have analyzed. It cannot find hidden resources.',
'Functional blocks':'These are optional candidates. Imbue the empty block as an inventory item. Preserve its abilities on placement and pickup. Verify access before moving any contents.',
Luminancy:'These are future options, including devices still in design. Extraction stays a single shot. Mixed beams cannot fill collectors and vials can never hold partial measures.',
Automatons:'Optional add-on only. Attach the magic to equipment or a component. Ordinary Automaton jobs remain available without Imbuements.'
}
function swatch(c,legend=false){let [name,domain,hex]=colors[c];return '<span class="tag"><i class="dot" style="background:'+hex+'"></i>'+name+(legend?' <small>· '+domain+'</small>':'')+'</span>'}
$('legend').innerHTML=Object.keys(colors).map(k=>swatch(k,true)).join('')
for(let [c,[name,domain]] of Object.entries(colors))$('color').add(new Option(name+' · '+domain,c))
for(let s of states)$('state').add(new Option(s,s))
function decisionFor(d){return choices[d.id]?.state||(d.fixed?'Keep':'Review')}
function note(d){return choices[d.id]?.note||''}
function stats(){$('stats').innerHTML=[['items',new Set(data.map(d=>d.t)).size],['ideas',data.length],['kept',data.filter(d=>decisionFor(d)==='Keep').length],['to review',data.filter(d=>decisionFor(d)==='Review').length]].map(([w,n])=>'<span><strong>'+n+'</strong> '+w+'</span>').join('')}
function nav(){
 $('nav').replaceChildren()
 for(let g of groups){let b=document.createElement('button');b.textContent=g;b.className=g===group?'active':'';b.setAttribute('aria-pressed',g===group);b.onclick=()=>{group=g;item='';$('search').value='';nav();render()};$('nav').appendChild(b)}
 $('items').replaceChildren(new Option('All items',''))
 for(let t of new Set(data.filter(d=>group==='All'||group===d.g).map(d=>d.t)))$('items').add(new Option(t,t))
 $('items').value=item
}
function render(){
 $('mine').textContent='Custom ideas ('+(data.length-initialCount)+')'
 stats();let q=$('search').value.toLowerCase().trim(),filter=$('state').value,c=$('color').value
 let list=data.filter(d=>(!mineOnly||d.mine)&&(group==='All'||group===d.g)&&(!item||d.t===item)&&(!filter||decisionFor(d)===filter)&&(!c||effectiveCost(d,choices[d.id])[c]!==0)&&[d.g,d.t,d.n,d.effect,d.limit,note(d)].join(' ').toLowerCase().includes(q))
 $('rule').textContent=item==='Pickaxe'?'Proposed combination rule • A direct hit sets the 3×3 plane. Only the original ore can start a vein. Count overlapping blocks once, then apply Fortune, AutoSmelt and Magnetism in that order. Silk Touch bypasses smelting.':rules[group]
 $('heading').textContent=(item|| (group==='All'?'All items':group))+'  ·  '+list.length+ (list.length===1?' idea':' ideas')
 $('cards').replaceChildren()
 if(!list.length)$('cards').textContent=mineOnly&&data.length===initialCount?'Use + New Imbuement to add a custom idea.':'No matches. Clear filters to see the full catalog.'
 for(let d of list){
 let a=document.createElement('article'),title=safe(d.n),target=safe(d.t)
 a.dataset.entryId=d.id
 a.innerHTML='<div class="row"><span class="label">'+target+'</span><select aria-label="Decision for '+target+' '+title+'"></select></div><h2>'+title+'</h2><details class="cost"><summary aria-label="Edit Spectra cost"><b>Spectra cost</b></summary><div class="amounts"></div></details><p>'+safe(d.effect)+'</p>'+(d.limit?'<div class="limit">'+safe(d.limit)+'</div>':'')+(d.fixed?'<div class="line"><span class="baseline">Original choice</span> · '+safe(d.fixed)+'</div>':'')+'<details class="note"><summary></summary><textarea aria-label="Notes for '+target+' '+title+'" placeholder="What would you change?"></textarea></details>'
 if(d.mine)customControls(d,a)
 let sel=a.querySelector('select'),ta=a.querySelector('textarea'),sm=a.querySelector('.note summary')
 for(let state of states)sel.add(new Option(state,state))
 sel.dataset.v=sel.value=decisionFor(d);ta.maxLength=30000;ta.value=note(d);sm.textContent=ta.value?'View note':'Add note'
 const price=effectiveCost(d,choices[d.id])
 const costBox=a.querySelector('.cost')
 const summary=costEditor(a.querySelector('.amounts'),price,(c,value)=>{
   choices[d.id]={state:decisionFor(d),note:note(d),...choices[d.id],cost:{...choices[d.id]?.cost,[c]:value}}
   persist(500)
 },()=>{if(dirty)queue(0)})
 costBox.querySelector('summary').appendChild(summary)
 costBox.ontoggle=()=>{if(!costBox.open && c && price[c]===0)render()}
 function change(){choices[d.id]={...choices[d.id],state:sel.value,note:ta.value};sm.textContent=ta.value?'View note':'Add note';sel.dataset.v=sel.value;persist(500);stats()}
 sel.onchange=()=>{change();if(filter)render()};ta.oninput=change;ta.onblur=()=>{if(dirty)queue(0)};$('cards').appendChild(a)
 }
}
$('search').oninput=()=>{if(group!=='All'||item){group='All';item='';nav()}render()}
$('color').onchange=$('state').onchange=render
$('items').onchange=()=>{item=$('items').value;render()}
$('clear').onclick=()=>{resetFilters();nav();render()}
function dl(txt,name,mime){const url=URL.createObjectURL(new Blob([txt],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)}
const md=value=>value.replace(/[!-/:-@\[-`{-~]/g,ch=>'&#'+ch.charCodeAt(0)+';')
$('export').onclick=()=>{
 let text='# Luminancy Imbuements\n\nSpectra and tuning are proposals.\n',last=''
 for(let d of [...data].sort((a,b)=>groups.indexOf(a.g)-groups.indexOf(b.g)||a.t.localeCompare(b.t))){if(d.t!==last){text+='\n## '+d.g+' / '+md(d.t)+'\n\n';last=d.t}
 text+='- **'+decisionFor(d)+' · '+md(d.n)+'** '+(d.mine?'[Custom idea] ':'')+'('+costText(effectiveCost(d,choices[d.id]))+') '+md(d.effect)+' '+md(d.limit)+(note(d)?'\n  - Note · '+md(note(d)).replaceAll('\n','\n    '):'')+'\n'}
 dl(text,'Luminancy-Imbuement-Notes.md','text/markdown;charset=utf-8')
}

const writer=uid()
const empty=()=>({ideas:[],choices:{}})
let heldDrafts=[], acknowledged=[], reviewRequested=false, pendingCacheWrites=0
let base,ready=false,busy=false,dirty=false,timer,again=false,cacheOK=true,needsRefresh=false
function banner(msg,state='wait',retry=false){
 $('sync').textContent=msg;$('sync').dataset.state=state;$('retry').hidden=!retry
}
function snapshot(){return structuredClone({ideas:data.slice(initialCount),choices})}
function cache(){
 const draft=dirty?{base,local:snapshot()}:null
 const retire=dirty?[]:acknowledged.slice()
 const write=()=>{
  writeDraft(localStorage,writer,draft,retire)
  acknowledged=acknowledged.filter(entry=>!retire.includes(entry))
  cacheOK=true
 }
 const failed=()=>{
  cacheOK=false
  if(dirty)banner('Unsaved changes. Keep this tab open or download a backup.','error',true)
 }
 // Serialize updates to the shared draft list, including between tabs.
 if(globalThis.navigator?.locks){
  pendingCacheWrites++
  navigator.locks.request(draftKey,write).catch(failed).finally(()=>pendingCacheWrites--)
 }else{try{write()}catch{failed()}}
}
function recover(drafts,resolve){
 const plan=recoverDrafts(base.payload,drafts,resolve)
 if(!valid(plan.payload)){
  heldDrafts=drafts
  $('recover').hidden=false
  apply(base.payload)
  $('toast').textContent='Pending edits exceed the catalog limits and are still saved on this device.'
  return
 }
 heldDrafts=[]
 for(const source of drafts){
  const remainder=plan.leftovers.get(source)
  const keep=remainder?{id:source.id||uid(),...remainder}:null
  if(keep)heldDrafts.push(keep)
  if(!keep||!same(source,keep))acknowledged.push({source,keep})
 }
 $('recover').hidden=!heldDrafts.length
 apply(plan.payload)
 dirty=!same(plan.payload,base.payload)
 if(dirty)banner('Saving changes…')
 if(dirty||acknowledged.length)cache()
}
function apply(p){
 if(!valid(p))throw new Error('Invalid catalog')
 data.splice(initialCount,data.length-initialCount,...structuredClone(p.ideas))
 for(const k of Object.keys(choices))delete choices[k]
 Object.assign(choices,structuredClone(p.choices))
 if(item&&!data.some(d=>d.t===item&& (group==='All'||d.g===group)))item=''
 nav();render()
}
function persist(delay=0){
 dirty=true;cache()
 banner(cacheOK?'Saving changes…':'Saving changes… Local fallback is unavailable.')
 queue(delay)
}
function queue(delay=0){clearTimeout(timer);timer=setTimeout(sync,delay)}
async function api(input){
 const r=await fetch('/api/catalog',{method:input?'PUT':'GET',cache:'no-store',redirect:'error',
 headers:input?{'Content-Type':'application/json'}:{},
 body:input?JSON.stringify(input):undefined,signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Object.assign(new Error('Load or save failed'),{code:r.status})
 const state=await r.json()
 if(!validRecord(state))throw Error('Invalid catalog response')
 return state
}
function conflict(id,a,b,importing=false){
 const display=x=>x?JSON.stringify(x,null,1):'Removed'
 return confirm('Two versions of '+id+' exist.\n\n'+(importing?'Imported':'This device')+'\n'+display(a)+'\n\nExisting version\n'+display(b)+'\n\nOK keeps the '+(importing?'imported':'local')+' version. Cancel keeps the existing version.')
}
let composing=false
document.addEventListener('compositionstart',()=>{composing=true})
document.addEventListener('compositionend',()=>{composing=false;if(needsRefresh||dirty)queue()})
function dialogOpen(){return composing||document.activeElement?.closest?.('.cost')||$('editor').open||$('confirmRemove').open}
function refreshCatalog(payload){
 const active=document.activeElement
 const id=active?.matches('article textarea,article select')&&active.closest('article').dataset.entryId
 const selection=active?.tagName==='TEXTAREA'?[active.selectionStart,active.selectionEnd]:null
 apply(payload)
 if(!id)return
 const control=document.querySelector('article[data-entry-id="'+CSS.escape(id)+'"] '+active.tagName.toLowerCase())
 if(!control)return
 if(selection){control.closest('details').open=true;control.setSelectionRange(...selection)}
 control.focus({preventScroll:true})
}
async function sync(){
 if(busy){again=true;return}
 if(!ready)banner('Opening your catalog…')
 busy=true
 try{
  const opening=!ready
  if(opening){
   base=await api()
   let drafts=[]
   try{drafts=readDrafts(localStorage)}catch{cacheOK=false}
   recover(drafts);ready=true
   $('content').hidden=$('actions').hidden=false
  }
  if(!dirty&&!opening){
   if(dialogOpen()){needsRefresh=true;return}
   const incoming=await api()
   if(incoming.revision!==base.revision){
    if(dirty||dialogOpen()){needsRefresh=true;return}
    base=incoming;refreshCatalog(base.payload)
   }
   needsRefresh=false
   if(reviewRequested&&!dirty&&!dialogOpen()){
    reviewRequested=false
    recover(heldDrafts,conflict)
   }
  }else if(dirty){
   const current=snapshot()
   banner('Saving changes…')
   try{
    const updated=await api({revision:base.revision,payload:current})
    if(updated.revision!==base.revision+1||!same(updated.payload,current))throw Error('Write verification failed')
    base=updated
    dirty=!same(current,snapshot());cache()
   }catch(err){
    if(err.code!==409)throw err
    const incoming=await api()
    if(dialogOpen()){banner('Another device edited the catalog. Finish editing to merge changes.','error',true);return}
    const combined=reconcile(base.payload,snapshot(),incoming.payload,conflict)
    refreshCatalog(combined);base=incoming;dirty=!same(combined,base.payload);cache()
   }
  }
  if(dirty||reviewRequested){again=true;return}
  if(heldDrafts.length){banner('Pending edits need review.');return}
  banner('Synced · '+(base.revision?'Last change '+new Date(base.updated_at).toLocaleString():'Ready for edits'),'ok')
 }catch(err){
  let msg=err.code===403?'Open this site directly to save changes.':err.code===503?'The shared catalog is unavailable. Retry to load it.':err.code===413?'Catalog too large. Download a backup.':err.code===400?'Changes could not be validated. Download a backup.':'Cannot reach the database.'
  if(dirty)msg+=cacheOK?' Pending edits are on this device.':' Unsaved edits. Keep this window open and download a backup.'
  banner(msg,'error',true)
 }finally{busy=false;if(again){again=false;queue(150)}}
}
$('retry').onclick=()=>queue()
$('save').onclick=()=>dl(JSON.stringify({...snapshot(),costDefaultsVersion:1,resolvedCosts:Object.fromEntries(data.map(d=>[d.id,effectiveCost(d,choices[d.id])]))},null,2),'Luminancy-backup.json','application/json')
$('load').onclick=()=>$('importer').click()
$('importer').onchange=async()=>{
 const file=$('importer').files[0];$('importer').value=''
 if(!file)return
 try{
  if(file.size>10000000)throw Error()
  const importedData=imported(await file.text())
  const n=importedData.ideas.length,m=Object.keys(importedData.choices).length
  if(!n&&!m){alert('This file contains no personal edits. Try the reviewed HTML saved from the original browser.');return}
  if(!confirm('Import '+n+' custom ideas and '+m+' review records? Existing unrelated edits will stay in place.'))return
  const merged=reconcile(empty(),importedData,snapshot(),conflict,true)
  if(!valid(merged))throw Error()
  if(same(merged,snapshot())){$('toast').textContent='No new changes to import.';return}
  resetFilters();apply(merged);persist()
 }catch{alert('Could not import this file. Choose a valid JSON backup or a reviewed catalog HTML file.')}
}
$('recover').onclick=()=>{reviewRequested=true;queue()}
window.addEventListener('online',()=>queue())
window.addEventListener('focus',()=>{queue(250)})
window.addEventListener('beforeunload',e=>{if(dirty&&(!cacheOK||pendingCacheWrites)){e.preventDefault();e.returnValue=''}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty)queue()})
document.addEventListener('close',()=>{if(needsRefresh||dirty)queue()},true)
setInterval(()=>{if(!document.hidden&&ready&&!busy&&(dirty||!dialogOpen()))queue()},25000)
sync()
