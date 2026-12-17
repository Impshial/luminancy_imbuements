let catalogState=null,playing=null
const amountText=n=>n==null?'N/A':(n/10)+' SU'
function catalogChanged(state){
 catalogState=state
 listSamples()
 if(!info.shot){routes();runControls();draw()}
 inspect()
}
function listSamples(){
 const query=$('sampleSearch').value.trim().toLowerCase(),select=$('sampleChoices')
 const records=catalogState?.index?.choices??[]
 const matches=records.filter(r=>r.name.toLowerCase().includes(query)||r.id.toLowerCase().includes(query))
 select.replaceChildren()
 for(const r of matches.slice(0,100))select.add(new Option(r.name+' · '+r.id+' · '+r.kind.slice(0,-1),r.key))
 const active=s.selected?.sample
 if(matches.slice(0,100).some(r=>r.key===active))select.value=active
 $('applySample').disabled=!matches.length||catalogState?.status!=='current'
 const current=catalogState?.status==='current'
 $('catalogStatus').textContent=current?'Catalog revision '+catalogState.revision+(matches.length>100?' · Showing first 100':''):catalogState?.status==='offline'?'Offline · catalog results unavailable':'Refreshing catalog…'
}
function sampleInspector(o){
 $('sourceBox').hidden=o?.t!=='R';$('collectorBox').hidden=o?.t!=='C'
 if(o?.t==='R')$('tank').value=o.tank??4000
 if(o?.t==='C'){$('stored').value=o.stored||'';$('fill').value=(o.fill??0)/10}
 $('sampleBox').hidden=!o||!['B','P'].includes(o.t)
 $('customBox').hidden=o?.t!=='B'||!!o.sample
 if($('sampleBox').hidden)return
 const profile=sampleProfile(o,catalogState)
 $('clearSample').disabled=o.t==='P'
 const shown=profile??catalogState?.index?.resolve(o.sample)
 $('sampleIdentity').textContent=o.t==='P'?'Empty Platform':o.sample?(shown?.name??'Unavailable sample')+' · '+o.sample+(profile?' · '+amountText(mixTotal(profile.mix)):' · current yield unavailable'):'Custom · relative strength'
 const list=$('profile');list.replaceChildren()
 if(!profile||!o.sample)return
 for(const [i,c] of strengthOrder(profile.mix).entries()){
  const li=document.createElement('li'),dot=document.createElement('span');dot.style.backgroundColor=colors[c]
  li.append(dot,document.createTextNode(spectraNames[c]+' · '+amountText(profile.mix[c])+(i===0?' · strongest':'')));list.append(li)
 }
}
function routes(){
 info.animateContents=s.pieces.some(o=>o.t==='B'||o.fill>0)
 info.result=trace(s.pieces,s.max,catalogState,true)
 info.projection=trace(s.pieces,s.max,catalogState,false)
}
function blocked(r){
 if(!s.pieces.some(o=>o.t==='R'))return 'Place a Resonator.'
 if(r.missing.length)return 'Sample unavailable at '+r.missing.map(o=>label(o.x,o.y)).join(', ')+'. Refresh the catalog or choose another sample.'
 if(!r.sample)return 'Place a Sample in the white beam.'
 if((s.pieces.find(o=>o.t==='R').tank??4000)<100)return 'At least 100 mB of Luminall is required.'
 return ''
}
function outcomes(){
 const trial=info.shot,r=trial?.result??info.projection
 if(!r)return
 const failed=r.conflicts.length>0,reason=blocked(r),done=trial?.done
 $('resultTitle').textContent=trial?(done?(failed?'Interference shutdown':'Extraction complete'):'Extraction in progress'):'Projection'
 const list=$('gains');list.replaceChildren()
 $('trialProgress').hidden=!trial||done
 if(trial){$('trialProgress').max=trial.duration*20;$('trialProgress').value=Math.floor(trial.elapsed*20)}
 if(reason){$('summary').textContent=reason;return}
 const cost=failed?5:100,total=mixTotal(r.profile.mix)
 const collected=failed?0:total===null?null:[...r.gains.values()].reduce((sum,g)=>sum+g.accepted,0)
 const status=trial?(done?(failed?'Sample retained':'1 Sample consumed'):'Sample on Platform'):(failed?'Beam interference':'1 Sample')
 const target=r.profile.name+' · '+label(r.sample.x,r.sample.y)
 $('summary').textContent=(total===null?'Custom trial · ':'')+target+'\n'+status+' · '+(trial&&!done?'Projected ':'')+cost+' mB'+
  '\n'+(trial&&!done?'Projected collection':'Collected')+' '+amountText(collected)+' · Uncollected '+amountText(total===null?null:total-collected)
 for(const [o,g] of r.gains){
  const accepted=failed?0:g.accepted,li=document.createElement('li')
  li.textContent=label(o.x,o.y)+' · '+spectraNames[g.color]+' · Incoming '+amountText(g.incoming)+' · Accepted '+amountText(accepted)+' · Final '+amountText(accepted===null?null:g.start+accepted)
  if(trial&&!done&&!failed&&accepted!==null)li.textContent+=' · Filling '+amountText(g.start+Math.floor(accepted*trial.progress))
  if(!failed&&g.incoming!=null&&g.incoming>accepted)li.textContent+=' · Overflow '+amountText(g.incoming-accepted)
  list.append(li)
 }
}
function silence(){if(playing){playing.pause();playing=null}}
function sound(name){
 silence()
 if($('mute').checked||typeof Audio==='undefined')return
 const audio=new Audio();playing=audio
 audio.src='/audio/'+name+(audio.canPlayType('audio/ogg; codecs=vorbis')?'.ogg':'.wav')
 audio.play().catch(()=>{})
}
function cancelTrial(){
 silence();info.shot=null
}
function rotateAngle(from,to,t){
 const edge=.1,time=Math.min(1,Math.max(0,t))
 const f=time<edge?time*time/(2*edge):time>1-edge?1-edge-(1-time)**2/(2*edge):time-edge/2
 return from+(to-from)*f/(1-edge)
}
function visualAngles(now){
 const angles=new Map()
 for(const [o,r] of info.turns){
  if(now-r.start>=800){info.turns.delete(o);continue}
  angles.set(o,rotateAngle(r.from,r.to,(now-r.start)/800))
 }
 return angles
}
