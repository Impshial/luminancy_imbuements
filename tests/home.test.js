import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')

test('the homepage links to five separate tools and the Imbuements catalog remains shared',()=>{
  const home=read('index.html')
  const links=[...home.matchAll(/<a href="([^"]+)">[\s\S]*?<h2>([^<]+)<\/h2><\/a>/g)]
  assert.deepEqual(links.map(m=>[m[1],m[2]]),[
    ['/imbuements','Imbuements'],['/resonator','Resonator Simulator'],['/spectra','Spectra Catalog'],['/research','Research Designer'],['/progression','Progression Map']
  ])
  assert.doesNotMatch(home,/src="\/app.js"|id="cards"/)
  const vercel=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
  for(const [,route] of links){
    const file=route.slice(1)+'.html'
    assert(vercel.rewrites.some(rule=>rule.source===route&&rule.destination==='/'+file))
    assert.match(read(file),/href="\/progression"/)
    assert.match(read(file),/href="\/"/)
  }
  assert.match(read('imbuements.html'),/id="cards"/)
  assert.match(read('imbuements.html'),/Shared catalog · Anyone with the link can edit\./)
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
test('simulator scripts are local, external, and independent of catalog writes',()=>{
  const scripts=[...read('resonator.html').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  assert(scripts.length>=4)
  for(const [,attrs,body] of scripts){
    assert.equal(body.trim(),'')
    const path=attrs.match(/\bsrc="\/([\w.-]+)"/)?.[1]
    assert(path)
    assert.doesNotMatch(read(path),/\/api\/catalog|SUPABASE_|Authorization/)
  }
})
