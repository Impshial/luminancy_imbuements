import assert from 'node:assert/strict'

export async function checkSimulator(browser,url){
 const context=await browser.newContext({viewport:{width:1100,height:820},reducedMotion:'reduce'})
 try{
  const page=await context.newPage(),errors=[],reads=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
   window.soundEvents=[]
   window.Audio=class{
    canPlayType(){return 'probably'}
    play(){window.soundEvents.push(this.src);return Promise.resolve()}
    pause(){window.soundEvents.push('stop')}
   }
  })
  let revision=1,offline=false
  const bricks='items/minecraft:bricks',row=(name,values)=>({name,link:null,excluded:null,...values})
  const rows={[bricks]:row('Bricks',{C:6,R:2}),'blocks/minecraft:bricks':row('Bricks',{C:6,R:2}),'items/fixture:shard':row('Shard',{V:.3})}
  await page.route('**/api/spectra',route=>{
   reads.push(route.request().method())
   return route.fulfill({status:offline?503:200,json:{rows,revision}})
  })
  await page.goto(url+'/resonator.html')
  const el=id=>page.locator('#'+id)
  for(const ext of ['ogg','wav'])for(const name of ['resonator_beam','resonator_shutdown']){
   const response=await page.request.get(url+'/audio/'+name+'.'+ext)
   assert.equal(response.status(),200);assert.match(response.headers()['content-type'],/^audio\//)
  }

  await el('sampleSearch').fill('MINECRAFT:BRI')
  await el('sampleChoices').selectOption(bricks)
  await el('applySample').click()
  assert.match(await el('sampleIdentity').innerText(),/Bricks.*8 SU/)
  assert.match(await el('profile').innerText(),/Nexus · 6 SU · strongest/)
  if(process.env.TEST_SCREENSHOTS)await page.screenshot({path:process.env.TEST_SCREENSHOTS+'/simulator-desktop.png',fullPage:true})
  assert(await el('customBox').isHidden());assert.match(await el('summary').innerText(),/Collected 8 SU/)
  await el('extract').click();assert.equal(await el('extract').innerText(),'Stop')
  rows[bricks]=row('Fired bricks',{C:7,R:2});revision++
  await el('refreshCatalog').click();await el('catalogStatus').getByText(/revision 2/).waitFor()
  assert.match(await el('summary').innerText(),/Bricks[\s\S]*8 SU/)
  await el('extract').click();assert.match(await el('summary').innerText(),/Fired bricks[\s\S]*9 SU/)
  await el('sampleSearch').fill('shard');await el('sampleSearch').press('Enter')
  assert.match(await el('sampleIdentity').innerText(),/0.3 SU/)
  await el('clearSample').click();assert.equal(await el('current').innerText(),'Platform')
  assert.equal(await page.evaluate(()=>info.result.ghost),true)
  await el('undo').click();assert.match(await el('sampleIdentity').innerText(),/Shard/)
  await page.reload();await el('sampleIdentity').getByText(/Shard.*0.3 SU/).waitFor()
  offline=true;await el('refreshCatalog').click();await el('catalogStatus').getByText(/Offline/).waitFor();assert(await el('extract').isDisabled())
  offline=false;await el('refreshCatalog').click();await el('catalogStatus').getByText(/revision 2/).waitFor()
  await el('extract').click();await el('resultTitle').getByText('Extraction complete').waitFor({timeout:12000});assert.match(await el('summary').innerText(),/1 Sample consumed · 100 mB/)
  await el('extract').click();await el('extract').click();assert.equal(await el('resultTitle').innerText(),'Projection')
  // A reflecting mirror sends the pure beam back along its own centerline.
  const blueprint=await page.evaluate(()=>JSON.parse(serial()))
  blueprint.pieces=[{t:'R',x:20,y:17,a:90},{t:'B',x:22,y:17,a:0,sample:'items/fixture:shard'},{t:'M',x:24,y:17,a:270}];blueprint.sel=1
  await el('file').setInputFiles({name:'crossing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(blueprint))})
  await el('summary').getByText(/Beam interference/).waitFor();await el('extract').click()
  await el('resultTitle').getByText('Interference shutdown').waitFor({timeout:2500})
  assert.match(await el('summary').innerText(),/Sample retained · 5 mB[\s\S]*Collected 0 SU/)
  assert.deepEqual(await page.evaluate(()=>soundEvents.filter(v=>v!=='stop').map(v=>v.split('/').pop())),['resonator_beam.ogg','resonator_beam.ogg','resonator_beam.ogg','resonator_shutdown.ogg'])
  await el('mute').check();await el('extract').click();await el('extract').click()
  assert.equal(await page.evaluate(()=>soundEvents.filter(v=>v!=='stop').length),4)
  await el('mute').uncheck()
  await el('extract').click();await el('reset').click()
  await page.waitForTimeout(650)
  assert.equal(await el('resultTitle').innerText(),'Projection')
  assert.equal(await page.evaluate(()=>soundEvents.filter(v=>v.endsWith('shutdown.ogg')).length),1)
  for(const version of [1,2,3,4]){
   const legacy={...blueprint,v:version,pieces:[{t:'R',x:1,y:4,a:90},{t:'B',x:3,y:4,a:0}],sel:1}
   await el('file').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))})
   await el('customBox').waitFor();assert.equal(await page.evaluate(()=>JSON.parse(serial()).v),5)
  }
  assert(reads.length<20&&reads.every(x=>x==='GET'));assert.deepEqual(errors,[])
 }finally{await context.close()}
 const phone=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 try{
  const p=await phone.newPage();await p.route('**/api/spectra',r=>r.fulfill({json:{revision:1,rows:{}}}));await p.goto(url+'/resonator')
  await p.locator('#layouts').selectOption('Empty bench')
  await p.locator('#cw').tap();assert.equal(await p.locator('#manualAngle').innerText(),'112.5°')
  await p.locator('#board').focus();await p.keyboard.press('Shift+ArrowLeft');assert.equal(await p.locator('#manualAngle').innerText(),'90°')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(process.env.TEST_SCREENSHOTS)await p.screenshot({path:process.env.TEST_SCREENSHOTS+'/simulator-phone.png',fullPage:true})
 }finally{await phone.close()}
}
