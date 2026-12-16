import {apply,cellEdit,conflicts,invert,transaction,validate} from './spectra-model.js'

const prefix='luminancy.spectra.pending.v1.'
export class SpectraSession {
  constructor({storage=localStorage,request=(...args)=>fetch(...args),onChange=()=>{},onStatus=()=>{},review=()=>null}={}){
    Object.assign(this,{storage,request,onChange,onStatus,review})
    this.queue=[];this.rows={};this.history=[];this.ready=false;this.busy=false;this.refresh=false
  }
  async api(body,operation){
    const res=await this.request('/api/spectra'+(operation?'?operation='+encodeURIComponent(operation):''),{method:body?'PUT':'GET',cache:'no-store',redirect:'error',headers:body?{'Content-Type':'application/json'}:{},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)})
    const reply=await res.json()
    if(!res.ok)throw Object.assign(Error(reply.error||'Save failed.'),{status:res.status})
    if(!Number.isSafeInteger(reply.revision)||reply.revision<0)throw Error('Invalid storage revision.')
    if(operation){if(typeof reply.acknowledged!=='boolean')throw Error('Invalid save receipt.')}else if(!body)validate(reply.rows)
    return reply
  }
  collect(){
    const entries=[]
    for(let i=0;i<this.storage.length;i++){
      const key=this.storage.key(i)
      if(key?.startsWith(prefix))entries.push(JSON.parse(this.storage.getItem(key)))
    }
    return entries.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))
  }
  project(){this.rows=this.queue.reduce((rows,p)=>apply(rows,p.tx),this.base.rows);this.onChange()}
  edit(tx,intent=null,undoable=true){
    if(!this.ready||!tx.changes.length)return
    validate(apply(this.rows,tx))
    const p={id:crypto.randomUUID(),order:Math.max(Date.now(),(this.queue.at(-1)?.order??0)+1),tx,intent}
    this.storage.setItem(prefix+p.id,JSON.stringify(p));this.queue.push(p)
    if(undoable){this.history.push(invert(tx));if(this.history.length>50)this.history.shift()}
    this.project();this.onStatus('Saving…');this.schedule()
  }
  undo(){
    const tx=this.history.at(-1)
    if(!tx)return
    if(conflicts(this.rows,tx).length)throw Error('A later edit changed this value. Review the current values before undoing.')
    this.history.pop();this.edit(tx,null,false)
  }
  schedule(delay=350,refresh=false){
    this.refresh ||= refresh
    clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),delay)
  }
  async latest(){
    while(this.busy)await new Promise(resolve=>setTimeout(resolve,25))
    this.refresh=true
    await this.sync()
    if(!this.connected || this.queue.length || this.blocked)throw Error('Sync the catalog and review pending edits before exporting.')
    return this.base.rows
  }
  async sync(review=false){
    clearTimeout(this.timer)
    if(this.busy){this.again=true;return}
    this.busy=true
    try {
      if(!this.ready||this.refresh||this.blocked){
        this.base=await this.api();this.refresh=false
        this.queue=this.collect();this.ready=true;this.project()
      }
      while(this.queue.length){
        const p=this.queue[0], issues=conflicts(this.base.rows,p.tx)
        if(issues.length && (await this.api(null,p.id)).acknowledged){
          this.storage.removeItem(prefix+p.id);this.queue.shift();this.base=await this.api();this.project();continue
        }
        if(issues.length){
          this.blocked=true
          if(!review){this.onStatus('Conflicting edits · Review changes',true);return}
          const decision=this.review(issues,p)
          if(decision===null)return
          if(decision){
            // Recompute the original group action against its current full membership.
            if(p.intent?.key && p.intent.updates)p.tx=cellEdit(this.base.rows,p.intent.key,p.intent.updates)
            else{
              const next=apply(this.base.rows,p.tx),changed=Object.fromEntries(p.tx.changes.map(([k])=>[k,next[k]]))
              p.tx=transaction(this.base.rows,changed)
            }
            this.storage.setItem(prefix+p.id,JSON.stringify(p))
          }else p.tx={changes:[],checks:[]}
        }
        const next=apply(this.base.rows,p.tx)
        {
          this.onStatus('Saving…')
          try{
            const result=await this.api({revision:this.base.revision,id:p.id,tx:p.tx})
            if(result.replayed)this.base=await this.api()
            else{
              if(result.revision!==this.base.revision+1)throw Error('Write was not acknowledged.')
              this.base={revision:result.revision,rows:next}
            }
          }catch(err){
            if(err.status!==409)throw err
            this.base=await this.api();continue
          }
        }
        this.blocked=false;this.storage.removeItem(prefix+p.id);this.queue.shift()
        this.project()
      }
      this.connected=true;this.blocked=false;this.onStatus('Synced')
    }catch(err){this.connected=false;this.onStatus('Offline or save failed · '+err.message,true)}
    finally{this.busy=false;if(this.again){this.again=false;this.schedule(50)}}
  }
}
