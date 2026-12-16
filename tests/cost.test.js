import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import defaults from '../public/cost-defaults.js'
import {codes,costText,effectiveCost,parseAmount} from '../public/cost.js'
import {imported,reconcile,recoverDrafts,valid} from '../public/model.js'
const html=readFileSync(new URL('../public/imbuements.html',import.meta.url),'utf8')
const ideas=JSON.parse(html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1])
test('versioned prices join only on stable IDs, including seven existing custom IDs',()=>{
  assert.equal(Object.keys(defaults).length,130);assert(ideas.every(d=>Object.hasOwn(defaults,d.id)))
  assert.equal(Object.keys(defaults).filter(k=>k.startsWith('personal-')).length,7)
  for(const [id,expected] of [['Hoe-Sowing',{G:64}],['Hoe-Resowing',{G:64}],['Shovel-Kiln',{O:128}],['Pickaxe-AutoSmelt',{O:128}],['Axe-Seasoning',{O:128}],['Pickaxe-Excavation',{R:64,B:128}],['Pickaxe-Vein Mining',{R:64,C:128,B:128}]]){
    const d=ideas.find(d=>d.id===id);assert(d);assert.deepEqual(Object.fromEntries(Object.entries(effectiveCost(d)).filter(([,n])=>n)),expected)
  }
  assert.match(costText(effectiveCost({id:'personal-new',c:'R'})),/Red SU unset.*Subtotal 0/)
})
test('zero and deliberate blank survive rename, note edits, imports, conflict resolution and offline recovery',()=>{
  const d=ideas.find(d=>d.id==='Hoe-Sowing'),id=d.id,choice={state:'Cut',note:'Existing'},payload=choice=>({ideas:[],choices:{[id]:choice}})
  assert.equal(effectiveCost(d,{cost:{C:16}}).G,64);assert.match(costText(effectiveCost(d,{cost:{C:16}})),/Total 80/)
  const base=payload(choice),a=payload({...choice,cost:{G:null}}),b=payload({...choice,note:'New note',cost:{C:16}})
  const merged=reconcile(base,a,b,()=>assert.fail('independent edits conflicted'));assert(valid(merged))
  assert.match(costText(effectiveCost(d,merged.choices[id])),/Subtotal 16/);assert.equal(merged.choices[id].note,'New note')
  assert.deepEqual(merged.choices[id].cost,{C:16,G:null})
  assert.deepEqual(recoverDrafts(b,[{base:{revision:2,payload:base},local:a}]).payload.choices[id],merged.choices[id])
  const back=imported(JSON.stringify(merged));assert.deepEqual(back.choices[id].cost,merged.choices[id].cost)
  assert.deepEqual(reconcile({ideas:[],choices:{}},base,back,()=>true,true).choices[id].cost,merged.choices[id].cost)
  let count=0;reconcile(base,a,payload({...choice,cost:{G:0}}),()=>{count++;return false});assert.equal(count,1)
  assert.match(costText(effectiveCost(d,{cost:{G:0}})),/Spectra undecided/)
  for(const n of [-1,2.3,2147483648,'3'])assert(!valid(payload({...choice,cost:{R:n}})))
  assert(!valid(payload({...choice,cost:{W:9}})))
  for(const v of ['1.0','-1','4e1','Infinity'])assert.throws(()=>parseAmount(v))
  assert.equal(codes.length,7)
})
