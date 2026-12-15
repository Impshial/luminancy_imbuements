import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')

test('the homepage contains the editable catalog and same-tab tool navigation',()=>{
  const home=read('index.html')
  assert.match(home,/id="cards"/)
  assert.match(home,/href="\/resonator"/)
  assert.match(home,/Shared catalog · Anyone with the link can edit\./)
  assert.doesNotMatch(home,/target="_blank"|data-catalog/)
  assert.match(read('resonator.html'),/href="\/"/)
  const vercel=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
  for(const source of ['/imbuements','/imbuements.html']){
    assert(vercel.rewrites.some(rule=>rule.source===source&&rule.destination==='/index.html'))
  }
})

test('legacy keys are stripped without reloading, preserving queries and unrelated anchors',()=>{
  for(const [hash,kept] of [['#key=obsolete',''],['#keep&key=obsolete','#keep'],['#%6bey=abc&section=notes','#section=notes'],['#section','#section'],['','']]){
    const calls=[], listeners={}
    const location={pathname:'/imbuements.html',search:'?view=all',hash}
    const state={current:true}
    const env={URLSearchParams,location,history:{state,replaceState:(...args)=>calls.push(args)},window:{addEventListener:(key,fn)=>listeners[key]=fn}}
    vm.runInNewContext(read('bookmark.js'),env)
    if(hash===kept)assert.equal(calls.length,0)
    else assert.deepEqual(calls,[[state,'','/imbuements.html?view=all'+kept]])
    assert.equal(typeof listeners.hashchange,'function')
  }
})
test('simulator scripts are local, external, and independent of the catalog API',()=>{
  const scripts=[...read('resonator.html').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  assert(scripts.length>=4)
  for(const [,attrs,body] of scripts){
    assert.equal(body.trim(),'')
    const path=attrs.match(/\bsrc="\/([\w.-]+)"/)?.[1]
    assert(path)
    assert.doesNotMatch(read(path),/\/api\/catalog|SUPABASE_|Authorization/)
  }
})
