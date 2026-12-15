import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
test('homepage links to both tools. Only the catalog receives the private fragment',()=>{
  assert.match(read('index.html'),/href="\/imbuements.html" data-catalog/)
  assert.match(read('index.html'),/href="\/resonator.html" data-simulator/)
  const key='a'.repeat(64)
  for (const fragment of ['','#key=invalid','#key='+key]){
    const valid=fragment.length===69?fragment:''
    const links={'[data-catalog]':{},'[data-home]':{},'[data-simulator]':{href:'/resonator.html'}}
    vm.runInNewContext(read('home.js'),{URLSearchParams,location:{hash:fragment},window:{addEventListener(){}},document:{querySelector:k=>links[k]}})
    assert.equal(links['[data-catalog]'].href,'/imbuements.html'+valid)
    assert.equal(links['[data-home]'].href,'/'+valid)
    assert.equal(links['[data-simulator]'].href,'/resonator.html')
    assert.equal(links['[data-simulator]'].target,valid?'_blank':'_self')
  }
})
test('the simulator has no inline scripts or catalog dependencies',()=>{
  const page=read('resonator.html')
  assert(!/<script(?! src=)/.test(page))
  for(const m of page.matchAll(/<script src="\/([^"]+)"/g)){
    const src=read(m[1])
    assert(!/\/api\/catalog|location\.hash|SUPABASE_/.test(src))
  }
})
