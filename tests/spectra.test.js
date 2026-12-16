import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadSeed,upgrade} from '../lib/spectra-seed.js'
import {apply,blankItem,cellEdit,changeLink,conflicts,enableTag,equal,invert,parseCSV,stats,transaction,validate,values} from '../public/spectra-model.js'
import {membershipCSV,membershipPack,packFiles,refreshMembers,restore,zip} from '../public/spectra-transfer.js'
import {codes} from '../public/cost.js'
const seed=await loadSeed(), K='tags/minecraft:logs',oak='items/minecraft:oak_log'
const ids=(r)=>Object.keys(r).filter(k=>k.startsWith('items/'))
const set=(r,k,p)=>apply(r,cellEdit(r,k,p))
const edit=(r,k,delta)=>({...r,[k]:{...r[k],...delta}})
test('every bundled value, group and exclusion resolves to its exact candidate and export',async()=>{
  const [header,...records]=parseCSV(await readFile(new URL('../seed/spectra-candidates.csv',import.meta.url),'utf8'))
  const profiles=new Map(packFiles(seed));assert.equal(header.length,10);assert.equal(records.length,1297)
  const exclusions=new Set(parseCSV(await readFile(new URL('../seed/extraction-exclusions.csv',import.meta.url),'utf8')).slice(1).map(r=>r[1]))
  let vanilla=0,mod=0
  assert.equal(profiles.size,1183)
  for(const [kind,id,,...raw] of records){
    const key=kind+'/'+id,profile=values(seed,key)
    assert.deepEqual(Object.values(profile),raw.map(Number))
    const file='data/luminancy/spectra/'+kind+'/'+id.replace(':','/')+'.json'
    if(exclusions.has(id)){assert(!profiles.has(file));continue}
    const body=Object.fromEntries(raw.flatMap((v,i)=>Number(v)>0?[[header[3+i],Number(v)]]:[]))
    assert.deepEqual(JSON.parse(profiles.get(file)),body)
    if(id.startsWith('minecraft:'))vanilla++;else mod++
  }
  assert.deepEqual([vanilla,mod,exclusions.size],[1145,37,115])
  assert.equal(ids(seed).filter(k=>seed[k].link).length,302)
  for(const key of ids(seed).filter(k=>seed[k].link))assert(!codes.some(c=>Object.hasOwn(seed[key],c)))
  assert.deepEqual(JSON.parse(profiles.get('data/luminancy/spectra/items/minecraft/sugar_cane.json')),{green:4})
})
test('individual and group scopes, exact undo, reapply, overlap, exclusions and isolation',()=>{
  let r=set(seed,K,{G:100,R:8})
  r=set(r,oak,{G:125,R:3})
  const tx=cellEdit(r,K,{G:150}),next=apply(r,tx)
  assert.equal(conflicts(set(r,oak,{C:46}),tx).length,0)
  assert(conflicts(set(r,oak,{G:126}),tx).length)
  assert(conflicts(set(r,'items/minecraft:birch_log',{G:92}),tx).length)
  assert.equal(seed[K].members.length,40)
  for(const id of seed[K].members){
    const k='items/'+id;assert.equal(values(next,k).G,150);assert.equal(values(next,k).R,k===oak?3:8)
  }
  assert(!Object.hasOwn(next[oak],'G'));assert(Object.hasOwn(next[oak],'R'))
  assert(equal(apply(next,invert(tx)),r))
  const reset=set(next,K,{R:8});assert(!Object.hasOwn(reset[oak],'R'))
  const cleared=set(reset,oak,{R:null,G:0})
  assert.strictEqual(values(cleared,oak).R,null);assert.strictEqual(values(cleared,oak).G,0)
  assert(Object.hasOwn(cleared[oak],'R'));assert(Object.hasOwn(cleared[oak],'G'))
  const independent=edit(cleared,oak,changeLink(cleared,oak,null))
  assert.strictEqual(values(set(independent,K,{R:32}),oak).R,null)
  const subset=Object.fromEntries([...seed[K].members.map(id=>'items/'+id),K,'items/minecraft:sugar_cane'].map(k=>[k,reset[k]]))
  assert.equal(packFiles(subset).length-1,41);assert.equal(packFiles(edit(subset,oak,{excluded:'Test'})).length-1,40)
  assert(equal(values(cleared,'items/minecraft:green_carpet'),values(seed,'items/minecraft:green_carpet')))
})
test('membership diff, new modded member, conflict-preserving links, backup and pack tags',async()=>{
  const tags=membershipCSV('tag_id,member_id,linked_by_default\nminecraft:logs,mod:plants/log,false\nminecraft:logs,mod:plants/log,false')
  const r=set(seed,oak,{G:23}),plan=refreshMembers(r,tags,'test','2026-01-01'),next=apply(r,plan.tx)
  assert.equal(next[oak].link,null);assert.equal(values(next,oak).G,23)
  assert.equal(next['items/mod:plants/log'].link,'minecraft:logs');assert.equal(values(next,'items/mod:plants/log').G,8)
  assert.deepEqual(restore(next,{format:'luminancy-spectra-v1',rows:next}).changes,[])
  assert.throws(()=>restore(next,{ideas:[],choices:{}}))
  const added=apply(r,refreshMembers(r,new Map([['mod:woods',new Set(['minecraft:oak_log','mod:plants/log'])]]),'t','t').tx)
  let linked=apply(added,enableTag(added,'tags/mod:woods',{G:300}));assert.equal(linked[oak].link,'minecraft:logs');assert.equal(values(linked,'items/mod:plants/log').G,300)
  const read=async data=>membershipPack(seed,await zip(Object.entries(data).map(([k,v])=>['data/mod/tags/items/'+k+'.json',JSON.stringify(v)])).arrayBuffer())
  const nested=await read({logs:{values:['#minecraft:logs',{id:'#mod:absent',required:false}]},both:{replace:true,values:['#mod:logs','mod:plants/log']}})
  assert.equal(nested.get('mod:both').size,41)
  await assert.rejects(read({a:{values:['#mod:b']},b:{values:['#mod:a']}}),/Cyclic/)
  await assert.rejects(read({a:{values:['#mod:missing']}}),/Missing required/)
})
test('seed upgrade retains explicit decisions, legacy blanks, manual numbers, unlinks and custom entries',()=>{
  const old={'items/minecraft:sugar_cane':{name:'Cane',link:null,excluded:null,G:25},
    [oak]:{name:'Unlinked oak',link:null,excluded:'Review',R:null,G:0},
    'items/mod:manual':{...blankItem('mod:manual'),V:65}}
  const upgraded=upgrade(old,seed)
  assert.equal(values(upgraded,'items/minecraft:sugar_cane').G,25);assert.strictEqual(values(upgraded,oak).R,null)
  assert.equal(upgraded[oak].link,null);assert.equal(upgraded[oak].excluded,'Review');assert.equal(upgraded['items/mod:manual'].V,65)
  assert.deepEqual(upgrade(upgraded,seed),upgraded)
  assert(upgraded[oak].review.includes('blank'))
  const retired=upgrade({},seed,[oak,'tags/minecraft:planks'])
  assert(!retired[oak]);assert(!retired[K].members.includes('minecraft:oak_log'))
  assert.equal(retired['items/minecraft:oak_planks'].link,null);assert.equal(values(retired,'items/minecraft:oak_planks').G,2)
})
test('data pack encodes exact seven-color, nested, block, tie and upper-int values and excludes blank and zero profiles',async()=>{
  const key='items/tech:ore/nested',block='blocks/tech:ore/nested',p=Object.fromEntries(codes.map(c=>[c,2147483647]))
  const rows={[key]:{...blankItem('x'),...p},[block]:{...blankItem('block'),G:7},'items/tech:empty':blankItem('empty'),'items/tech:zero':{...blankItem('zero'),R:0}}
  const files=packFiles(rows);assert.equal(files.length,3);assert.equal(stats(p).dominant,'R');assert.equal(stats(p).total,15032385529)
  assert.deepEqual(Object.values(JSON.parse(files.at(-1)[1])),Object.values(p));assert.deepEqual(JSON.parse(files[1][1]),{green:7})
  assert.deepEqual(await zip(files).arrayBuffer(),await zip(packFiles(rows)).arrayBuffer())
  for(const id of ['items/mod:../escape','items/mod:a//b','blocks/mod:bad\\a','items/mod:x/./z'])assert.throws(()=>packFiles({[id]:blankItem('bad')}))
  for(const n of [-1,1.3,Infinity,2147483648,'9'])assert.throws(()=>validate(edit(rows,key,{R:n})))
})
test('seed gross outputs and reversible or lossy crafting across all channels',()=>{
  const p=id=>values(seed,'items/'+(id.includes(':')?id:'minecraft:'+id))
  for(const [id,count,c,expected] of [['sugar_cane',16,'G',64],['oak_log',8,'G',64],['coal',8,'O',144],['lapis_lazuli',16,'B',128],['iron_ingot',4,'R',72],['slime_ball',8,'C',128]])assert.equal(p(id)[c]*count,expected)
  for(const [small,big,n] of [['iron_nugget','iron_ingot',9],['gold_nugget','gold_ingot',9],['iron_ingot','iron_block',9],['raw_iron','raw_iron_block',9],['raw_gold','raw_gold_block',9],['raw_copper','raw_copper_block',9],['diamond','diamond_block',9],['netherite_ingot','netherite_block',9],['lapis_lazuli','lapis_block',9],['wheat','hay_block',9],['bone_meal','bone_block',9],['slime_ball','slime_block',9],['dried_kelp','dried_kelp_block',9]])for(const c of codes)assert.equal(p(big)[c],n*p(small)[c],big+' '+c)
  const total=id=>stats(p(id)).total
  assert(total('oak_planks')*4<=total('oak_log'));assert(total('luminancy:binding_glass_pane')*16<=total('luminancy:binding_glass')*6)
  assert(total('honey_block')+4*total('glass_bottle')<=4*total('honey_bottle'))
})
