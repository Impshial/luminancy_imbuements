import {codes,names as colorNames,domains,hues,parseAmount} from './cost.js'
import {blankItem,cellEdit,linkEdit,enableTag,conflicts,equal,idValid,metadata,splitKey,stats,transaction,values} from './spectra-model.js'
import {SpectraSession} from './spectra-sync.js'
import {membershipCSV,membershipPack,packFiles,refreshMembers,restore,zip} from './spectra-transfer.js'

const $=id=>document.getElementById(id), esc=CSS.escape
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(label,action,cls){const b=el('button',label,cls);b.type='button';b.onclick=()=>safe(action);return b}
function safe(action){try{return Promise.resolve(action()).catch(report)}catch(err){report(err)}}
function report(err){$('message').textContent=err.message;if($('detail').open)alert(err.message)}
function tagKey(id){return 'tags/'+id}
function label(k){return k.startsWith('tags/')?'#'+splitKey(k)[1]:session.rows[k]?.name||splitKey(k)[1]}
function details(issues,pending){
  const display=v=>v===false?'Inherited / absent':v===null?'Unset':JSON.stringify(v)
  return issues.slice(0,12).map(i=>{
    const value=pending.intent?.updates && Object.hasOwn(pending.intent.updates,i.field)?pending.intent.updates[i.field]:Object.hasOwn(i,'local')?i.local:i.expected
    return i.key+' / '+i.field+'\nShared '+display(i.shared)+' · Draft '+display(value)
  }).join('\n')
}
const session=new SpectraSession({onStatus:(msg,retry=false)=>{$('sync').textContent=msg;$('sync').dataset.state=msg==='Synced'?'ok':retry?'error':'wait';$('retry').hidden=!retry},
  onChange:()=>{if(session.ready){$('catalog').hidden=false;paint()}},
  review:(issues,pending)=>{const choice=prompt(details(issues,pending)+'\nType draft or shared. Cancel postpones review.');return choice==='draft'?true:choice==='shared'?false:null}})
let view='items',page=0,detailKey='',fileMode='',pendingPaint=false
const viewMemory={items:{page:0,scroll:0},tags:{page:0,scroll:0}},limit=25
const names=colorNames.map(color=>spectraNames[color])
const labels=colorNames.map(spectrumLabel)
const namesFor=(p)=>codes.filter(c=>p[c]>0).sort((a,b)=>p[b]-p[a]).map(c=>labels[codes.indexOf(c)]+' '+p[c]).join(' → ')
for(const [i,c] of codes.entries()){$('color').add(new Option(labels[i],c));$('sort').add(new Option('Highest '+labels[i],c))}
const descriptions = [
  'Physical strength and impact, as in stone and anvils.',
  'Fuel and heat, as in charcoal and lava.',
  'Light, as in glowstone and glowstone dust.',
  'Growth and living material, as in wood and sugar cane.',
  'What holds materials together, as in glass and packed ice.',
  'Distance and movement through space, as in ender pearls.',
  'Magic and enchantment, as in Nether stars and bottles of enchanting.'
]
for(const i of names.keys()){
  const term=el('dt'), dot=el('i',undefined,'dot')
  dot.style.backgroundColor=hues[i]
  dot.setAttribute('aria-hidden','true')
  term.append(dot, labels[i]+' · '+domains[i])
  $('meanings').append(term,el('dd',descriptions[i]))
}
const wideGuide=matchMedia('(min-width: 1100px)')
function setGuideLayout(){ $('colorGuide').open=wideGuide.matches }
setGuideLayout()
wideGuide.addEventListener('change',setGuideLayout)

for(const title of ['Material / tag',...names,'Total SU','Status']){
  const i=names.indexOf(title),th=el('th',title,i<0?'':'color-col')
  if(i>=0){const dot=el('i',undefined,'dot');dot.style.backgroundColor=hues[i];th.prepend(dot);th.title=labels[i]}
  $('head').append(th)
}
const dirtyInputs=new Map()
function commitInput(input){
  const work=dirtyInputs.get(input)
  if(!work)return
  clearTimeout(work.timer)
  if(!input.checkValidity())return
  dirtyInputs.delete(input)
  const {key,c,n}=work,updates={[c]:n}
  const tx=cellEdit(work.base,key,updates)
  session.edit(tx,{key,updates});work.advance?.()
}
function flush(){
  for(const input of [...dirtyInputs.keys()])commitInput(input)
  session.schedule(0)
}
function numberInput(key,c){
  const row=session.rows[key],group=key.startsWith('tags/'),p=values(session.rows,key),name=labels[codes.indexOf(c)]
  const input=el('input',undefined,'su')
  input.type='text';input.inputMode='numeric';input.autocomplete='off';input.placeholder='—'
  input.dataset.key=key;input.dataset.code=c;input.value=p[c]??''
  input.setAttribute('aria-label',label(key)+' '+name+' SU')
  input.disabled=group&&!row.enabled
  if(row.link&&Object.hasOwn(row,c)){input.classList.add('modified');input.title='Individual exception'}
  let original=session.rows
  input.onfocus=()=>{original=session.rows}
  input.oninput=()=>{
    const old=dirtyInputs.get(input);clearTimeout(old?.timer);dirtyInputs.delete(input)
    try{
      const n=parseAmount(input.value);input.setCustomValidity('');session.onStatus('Editing…')
      const staged={...values(session.rows,key),[c]:n}
      for(const other of dirtyInputs.values())if(other.key===key)staged[other.c]=other.n
      updateTotals(key,staged)
      const work={key,c,n,base:original,advance:()=>{original=session.rows},timer:setTimeout(()=>safe(()=>commitInput(input)),450)}
      dirtyInputs.set(input,work)
    }catch(err){input.setCustomValidity(err.message);input.reportValidity()}
  }
  input.onpaste=e=>{
    if(!group)return
    const text=e.clipboardData.getData('text/plain').trimEnd()
    if(!text.includes('\t')&&!text.includes(','))return
    e.preventDefault()
    safe(()=>{
      const parts=e.clipboardData.getData('text/plain').replace(/[\r\n]+$/,'').split(/[\t,]/),i=codes.indexOf(c)
      if(i+parts.length>7)throw Error('Paste no more than seven colors in column order.')
      editCells(key,Object.fromEntries(parts.map((v,j)=>[codes[i+j],parseAmount(v.trim())])))
      input.blur();paint(true);if(detailKey===key)drawDetail(key)
    })
  }
  input.onblur=()=>{safe(()=>commitInput(input));session.schedule(0);setTimeout(()=>{if(pendingPaint)paint()},0)}
  input.onkeydown=e=>{if(e.key==='Enter'&&input.reportValidity()){e.preventDefault();commitInput(input);flush();input.select()}}
  return input
}
function updateTotals(key,p){
  const s=stats(p,session.rows[key]?.excluded)
  for(const t of document.querySelectorAll('[data-total="'+esc(key)+'"]'))t.textContent=String(s.total)
  for(const t of document.querySelectorAll('[data-dominant="'+esc(key)+'"]'))t.textContent=s.dominant?labels[codes.indexOf(s.dominant)]:'—'
}
function fieldSummary(key){
  const wrap=el('div',undefined,'fields'),row=session.rows[key],group=key.startsWith('tags/'),[_,id]=splitKey(key)
  const linked=group?row.members.filter(m=>session.rows['items/'+m]?.link===id):[]
  for(const [i,c] of codes.entries()){
    const field=el('div'),l=el('label',labels[i]+' SU');l.append(numberInput(key,c));field.append(l)
    if(group && row.enabled){
      const count=linked.filter(m=>Object.hasOwn(session.rows['items/'+m],c)).length
      field.append(el('small',count+' of '+linked.length+' differs '),button('Reapply',()=>{
        editCells(key,{[c]:values(session.rows,key)[c]});openDetail(key)
      },'reset'))
    }else if(row.link&&Object.hasOwn(row,c)){
      field.append(button('Reset to tag',()=>{editCells(key,{[c]:values(session.rows,tagKey(row.link))[c]});openDetail(key)},'reset'))
    }
    wrap.append(field)
  }
  return wrap
}
function editCells(key,updates){session.edit(cellEdit(session.rows,key,updates),{key,updates})}
function filtered(){
  const rows=session.rows,all=Object.keys(rows),tags=all.filter(k=>k.startsWith('tags/'))
  const q=$('search').value.trim().toLowerCase(),color=$('color').value,mode=$('sort').value
  const materials=all.filter(k=>!k.startsWith('tags/')&&k!==metadata)
  const ns=[...new Set(materials.map(k=>splitKey(k)[1].split(':')[0]))].sort()
  if(ns.join()!==$('ns').dataset.last){const selected=$('ns').value;$('ns').replaceChildren(new Option('All namespaces',''),...ns.map(n=>new Option(n,n)));$('ns').value=selected;$('ns').dataset.last=ns.join()}
  const counts={Assigned:0,Unassigned:0,Excluded:0},match=new Set(),tagMatches=new Set()
  if(q)for(const k of tags)if(('#'+splitKey(k)[1]).includes(q))for(const id of rows[k].members)tagMatches.add('items/'+id)
  const info=new Map()
  for(const k of materials){
    const [kind,id]=splitKey(k),row=rows[k],p=values(rows,k),s=stats(p,row.excluded);counts[s.status]++;info.set(k,{...s,p})
    if($('kind').value&&$('kind').value!==kind||$('ns').value&&id.split(':')[0]!==$('ns').value||
      $('status').value&&s.status!==$('status').value||color&&!(p[color]>0))continue
    if(q&&!tagMatches.has(k)&&!id.includes(q)&&!row.name.toLowerCase().includes(q))continue
    match.add(k)
  }
  $('counts').textContent=materials.length+' materials · '+counts.Assigned+' assigned · '+counts.Unassigned+' unassigned · '+counts.Excluded+' excluded'
  const list=view==='items'?[...match]:tags.filter(k=>{
    const r=rows[k],p=values(rows,k);info.set(k,{...stats(p),p})
    return r.members.some(m=>match.has('items/'+m)) || (!r.members.length && !color&&!$('status').value&&(!q||k.includes(q)))
  })
  list.sort((a,b)=>{const av=info.get(a),bv=info.get(b);return (mode==='total'?bv.total-av.total:codes.includes(mode)?(bv.p[mode]??-1)-(av.p[mode]??-1):0)||label(a).localeCompare(label(b))||a.localeCompare(b)})
  return list
}
function paint(force=false){
  if(!session.ready)return
  if(!force && (document.activeElement?.matches('.su')||dirtyInputs.size)){pendingPaint=true;return}
  pendingPaint=false
  $('undo').disabled=!session.history.length
  const rows=session.rows,list=filtered();page=Math.min(page,Math.max(0,Math.ceil(list.length/limit)-1))
  const frag=document.createDocumentFragment()
  for(const k of list.slice(page*limit,(page+1)*limit)){
    const [kind,id]=splitKey(k),row=rows[k],p=values(rows,k),s=stats(p,row.excluded),group=kind==='tags',tr=el('tr')
    const first=el('td');first.append(button(label(k),()=>openDetail(k),'name-button'))
    first.append(el('small',group?(row.enabled?'Linked':'Browse only')+' · '+row.members.filter(m=>rows['items/'+m].link===id).length+' linked / '+row.members.length+' members':id+(kind==='blocks'?' · Block fallback':'')+(row.link?' · #'+row.link:'')))
    tr.append(first)
    for(const c of codes){
      const td=el('td',undefined,'color-col');td.append(numberInput(k,c))
      if(group&&row.enabled){const diffs=row.members.filter(m=>rows['items/'+m].link===id&&Object.hasOwn(rows['items/'+m],c)).length;if(diffs)td.append(el('small',diffs+' differs'))}
      tr.append(td)
    }
    const total=el('td',String(s.total));total.dataset.total=k
    const dominant=el('small',s.dominant?labels[codes.indexOf(s.dominant)]:'—');dominant.dataset.dominant=k
    const status=el('td',group?(row.enabled?'Per item':'Browse only'):s.status);status.append(dominant);tr.append(total,status);frag.append(tr)
  }
  $('body').replaceChildren(frag);$('page').textContent=(list.length?page*limit+1:0)+'–'+Math.min(list.length,(page+1)*limit)+' of '+list.length
  $('prev').disabled=page===0;$('next').disabled=(page+1)*limit>=list.length
  const m=rows[metadata];$('snapshot').textContent=m.version+' · '+m.source+' · '+m.refreshed
  if(detailKey&&$('detail').open&&!$('detail').contains(document.activeElement))drawDetail(detailKey)
}
function switchView(next){
  flush();viewMemory[view]={page,scroll:$('tableWrap').scrollTop};view=next;page=viewMemory[view].page
  $('itemsView').setAttribute('aria-pressed',String(view==='items'));$('tagsView').setAttribute('aria-pressed',String(view==='tags'));paint(true);$('tableWrap').scrollTop=viewMemory[view].scroll
}
function modal(title){$('detailTitle').textContent=title;$('detailBody').replaceChildren();if(!$('detail').open)$('detail').showModal();return $('detailBody')}
function openDetail(key){flush();detailKey=key;drawDetail(key)}
function drawDetail(key){
  const rows=session.rows,row=rows[key],[kind,id]=splitKey(key),group=kind==='tags',p=values(rows,key),box=modal(label(key))
  box.append(el('p',group?'Default SU per linked item':kind+' / '+id),fieldSummary(key))
  const total=el('span',String(stats(p).total));total.dataset.total=key;const line=el('p','Total SU · ');line.append(total);box.append(line)
  if(group){
    box.append(el('p',row.members.length+' members · '+row.members.filter(m=>rows['items/'+m].link===id).length+' linked'))
    if(!row.enabled){
      box.append(button('Link ungrouped members',()=>{
        const candidates=row.members.map(m=>values(rows,'items/'+m)),first=candidates.find(p=>stats(p).total)||{}
        const preview=candidates.filter((p,i,a)=>a.findIndex(v=>equal(p,v))===i)
        const raw=prompt(preview.slice(0,8).map(p=>namesFor(p)||'Unassigned').join('\n')+'\nEnter default SU in this order: '+labels.join(', ')+'. Existing differences will be retained.',codes.map(c=>first[c]??'').join(','))
        if(raw===null)return
        session.edit(enableTag(rows,key,parseProfile(raw,true)));openDetail(key)
      }))
    }else box.append(button('Set multiple Spectra',()=>{
      const raw=prompt('Enter Spectrum=SU pairs, e.g. Impetus=8,Vita=100. Leave a value blank to clear it.')
      if(raw!==null){editCells(key,parseProfile(raw,false));openDetail(key)}
    }))
    const members=el('details'),summary=el('summary','Member values');members.append(summary)
    for(const m of row.members){const k='items/'+m;members.append(el('p',m+' · '+(namesFor(values(rows,k))||'Unassigned')),button('Open '+m,()=>{
      $('detail').close();switchView('items');$('search').value=m;for(const f of ['kind','status','ns','color'])$(f).value='';page=0;paint(true);openDetail(k)
    }))}
    box.append(members)
  }else{
    box.append(el('p',row.excluded?'Excluded · '+row.excluded:'Splitter order · '+(namesFor(p)||'Unassigned')))
    if(row.review)box.append(el('p',row.review))
    if(rows[(kind==='items'?'blocks/':'items/')+id])box.append(el('p','The assigned item profile takes priority over the matching block fallback.'))
    box.append(button(row.excluded?'Include in export':'Exclude from export',()=>{
      session.edit(transaction(rows,{[key]:{...row,excluded:row.excluded?null:'Excluded by editor'}}));openDetail(key)
    }))
    if(kind==='items'){
      const choices=Object.keys(rows).filter(k=>k.startsWith('tags/')&&rows[k].enabled&&rows[k].members.includes(id))
      if(choices.length||row.link){
        const select=el('select');select.setAttribute('aria-label','Controlling tag');select.add(new Option('Independent',''))
        for(const k of choices)select.add(new Option(label(k),splitKey(k)[1]));select.value=row.link??''
        box.append(el('p','Controlling tag'),select,button('Apply link',()=>{
          if((select.value||null)===row.link)return
          session.edit(linkEdit(rows,key,select.value||null));openDetail(key)
        }))
      }
    }
  }
}
function parseProfile(text,ordered){
  const parts=text.split(','),out={}
  if(ordered&&parts.length!==7)throw Error('Enter seven comma-separated values.')
  parts.forEach((part,i)=>{
    const pair=ordered?[codes[i],part]:part.split('='),key=pair[0].trim().toLowerCase()
    const c=codes.find((code,j)=>[code,colorNames[j],names[j]].some(v=>v.toLowerCase()===key))
    if(pair.length!==2||!codes.includes(c)||Object.hasOwn(out,c))throw Error('Use one entry for each selected Spectrum.')
    out[c]=parseAmount(pair[1].trim())
  })
  return out
}
function download(blob,filename){const a=el('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
$('pack').onclick=()=>safe(async()=>{
  flush()
  const files=packFiles(await session.latest());download(zip(files),'luminancy-spectra.zip');$('message').textContent=(files.length-1)+' profiles exported.'})
$('backup').onclick=()=>safe(()=>{flush();download(new Blob([JSON.stringify({format:'luminancy-spectra-v1',rows:session.rows},null,2)],{type:'application/json'}),'luminancy-spectra-backup.json')})
function preview(tx,summary){
  if(!tx.changes.length){$('message').textContent='No changes.';return}
  detailKey='';const box=modal('Review changes')
  box.append(el('p',tx.changes.length+' field or record changes.'))
  for(const s of summary)box.append(el('p',s))
  const list=el('details');list.append(el('summary','Compare shared and imported values'))
  const pre=el('pre');pre.style.whiteSpace='pre-wrap';list.ontoggle=()=>{if(list.open)pre.textContent=tx.changes.map(([k,f,a,b])=>k+' '+f+' · '+JSON.stringify(a)+' → '+JSON.stringify(b)).join('\n')};list.append(pre);box.append(list)
  box.append(button('Apply reviewed changes',()=>{if(conflicts(session.rows,tx).length)throw Error('Catalog changed. Open the import preview again.');session.edit(tx);$('detail').close()}))
}
for(const mode of ['restore','tags'])$(mode).onclick=()=>{fileMode=mode;$('upload').accept=mode==='restore'?'.json':'.csv,.zip';$('upload').click()}
$('upload').onchange=()=>safe(async()=>{
  const file=$('upload').files[0];$('upload').value='';if(!file)return
  if(file.size>5000000)throw Error('File exceeds 5 MB.')
  flush()
  if(fileMode==='restore'){preview(restore(session.rows,JSON.parse(await file.text())),[]);return}
  const tags=file.name.toLowerCase().endsWith('.zip')?await membershipPack(session.rows,await file.arrayBuffer()):membershipCSV(await file.text())
  const plan=refreshMembers(session.rows,tags,file.name,new Date().toISOString());preview(plan.tx,plan.summary)
})
$('member').onclick=()=>safe(()=>{
  const tag=prompt('Item tag ID (namespace:path)')?.replace(/^#/,'');if(!tag)return
  const id=prompt('Member item ID (namespace:path)');if(!id)return
  const plan=refreshMembers(session.rows,new Map([[tag,new Set([...(session.rows[tagKey(tag)]?.members??[]),id])]]),'Manual membership',new Date().toISOString());preview(plan.tx,plan.summary)
})
$('add').onclick=()=>{
  detailKey='';const box=modal('Add material'),form=el('form'),kind=el('select'),id=el('input'),name=el('input')
  kind.add(new Option('Item','items'));kind.add(new Option('Block fallback','blocks'));id.required=true;name.maxLength=180
  for(const [title,input] of [['Profile kind',kind],['Registry ID',id],['Display name (optional)',name]]){const l=el('label',title);l.append(input);form.append(l)}
  const submit=el('button','Add material');form.append(submit);form.onsubmit=e=>{e.preventDefault();safe(()=>{
    const key=kind.value+'/'+id.value
    if(!idValid(id.value)||session.rows[key])throw Error('Enter a unique, valid namespaced ID.')
    session.edit(transaction(session.rows,{[key]:blankItem(id.value,name.value.trim())}));openDetail(key)
  })};box.append(form)
}
$('close').onclick=()=>$('detail').close();$('detail').onclose=()=>{detailKey='';flush();paint()}
$('prev').onclick=()=>{flush();page--;paint(true);$('tableWrap').scrollTop=0}
$('next').onclick=()=>{flush();page++;paint(true);$('tableWrap').scrollTop=0}
$('itemsView').onclick=()=>switchView('items');$('tagsView').onclick=()=>switchView('tags')
for(const id of ['search','ns','kind','status','color','sort'])$(id).oninput=()=>{flush();page=0;paint(true)}
$('undo').onclick=()=>safe(()=>{flush();session.undo();paint(true)})
$('retry').onclick=()=>{session.refresh=true;session.sync(true)}
window.addEventListener('focus',()=>session.schedule(100,true));window.addEventListener('online',()=>session.schedule(0,true))
window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else session.schedule(100,true)})
setInterval(()=>{if(!document.hidden&&!session.blocked)session.schedule(0,true)},25000)
session.sync()
