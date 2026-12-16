import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import * as model from '../public/model.js'
import * as cost from '../public/cost.js'
import * as drafts from '../public/drafts.js'
import {webcrypto} from 'node:crypto'
const src=readFileSync(new URL('../public/app.js',import.meta.url),'utf8').replace(/^(?:import[^\n]*\n)+/,'').replace(/\nsync\(\)\s*$/,'')
const html=readFileSync(new URL('../public/imbuements.html',import.meta.url),'utf8')
class El{
 constructor(){this.options=[];this.children=[];this.els={};this.value='';this.dataset={};this.textContent=''}
 add(x){this.options.push(x)}
 setAttribute(){}
 scrollIntoView(){}
 focus(){}
 showModal(){this.open=true}
 close(){this.open=false}
 replaceChildren(...x){this.children=x;this.options=x;this.value=x[0]?.value||''}
 appendChild(c){this.children.push(c)}
 querySelector(s){return this.els[s]??=new El()}
}
function device(db,storage=new Map(),confirm=()=>{throw Error('unexpected conflict')}){
 const all={}
 for(const x of html.matchAll(/ id="([^"]+)"/g))all[x[1]]=new El()
 for(const c of 'ROY GCBV'.replace(' ',''))all['pick'+c]=new El()
 all.data.textContent=html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1]
 const ctx=vm.createContext({...model,...drafts,...cost,costEditor:()=>new El(),crypto:webcrypto,console,AbortSignal,structuredClone,URLSearchParams,location:{hash:''},
 window:{addEventListener(){}},document:{addEventListener(){},getElementById:id=>all[id],createElement:()=>new El()},
 Option:class{constructor(n,v){this.value=v}},localStorage:{get length(){return storage.size},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 setTimeout(){},clearTimeout(){},setInterval(){},confirm,
 fetch:async(url,options)=>{
 assert.equal(options.headers.Authorization,undefined)
 if(options.method==='PUT'){
 const input=JSON.parse(options.body)
 if(db.rev!==input.revision)return new Response('',{status:409})
 db.rev++;db.payload=input.payload
 }
 return Response.json({revision:db.rev,payload:db.payload,updated_at:new Date().toISOString()})
 }})
 vm.runInContext(src,ctx)
 return code=>vm.runInContext(code,ctx)
}
test('two simulated clients sync independent changes, add a custom idea, and restore on refresh',async()=>{
 const db={rev:0,payload:{ideas:[],choices:{}}}
 const a=device(db),b=device(db)
 await a('sync()');await b('sync()')
 assert.equal(a("$('cards').children.length"),6)
 await a("choices['Pickaxe-Excavation']={state:'Revise',note:'tunnel'};persist();sync()")
 await b("openEditor();$('titleField').value='Test';$('effectField').value='Example';commit({preventDefault(){}});sync()")
 await b('sync()')
 assert.equal(db.payload.ideas.length,1)
 assert.equal(db.payload.choices['Pickaxe-Excavation'].note,'tunnel')
 const c=device(db);await c('sync()');assert.equal(c('data.length'),124)
 assert.equal(c("note(data[0])"),'tunnel')
 await c('pending=data.at(-1).id;removeIdea();sync()')
 await a('sync()');assert.equal(a('data.length'),123)
 assert.equal(a("note(data[0])"),'tunnel')
})

test('reviewed edits report saving until the server acknowledges the selected version',async()=>{
 const db={rev:2,payload:{ideas:[],choices:{x:{state:'Keep',note:'server'}}}}
 const original={base:{revision:0,payload:{ideas:[],choices:{}}},local:{ideas:[],choices:{x:{state:'Later',note:'from draft'}}}}
 const storage=new Map([['luminancy.pending.v1.old',JSON.stringify(original)]])
 const tab=device(db,storage,()=>true)
 await tab('sync()')
 assert.equal(tab("$('sync').textContent"),'Pending edits need review.')
 assert.equal(db.rev,2)
 assert(storage.has(drafts.draftKey))
 await tab('reviewRequested=true;sync()')
 assert.equal(tab("$('sync').textContent"),'Saving changes…')
 assert.equal(db.rev,2)
 assert(storage.has(drafts.draftKey))
 await tab('sync()')
 assert.equal(db.rev,3)
 assert.equal(db.payload.choices.x.note,'from draft')
 assert.match(tab("$('sync').textContent"),/^Synced/)
 assert.equal(storage.size,0)
})
