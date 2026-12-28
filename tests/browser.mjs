import assert from 'node:assert/strict'
import {checkSimulator} from './simulator-browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir, readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {setTimeout as delay} from 'node:timers/promises'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.TEST_PLAYWRIGHT || 'playwright')
const port=process.env.TEST_PORT||'31037',url='http://127.0.0.1:'+port
const server=spawn(process.execPath,['--import','./tests/disposable-postgres.mjs','tools/server.js'],{env:{...process.env,PORT:port},cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],windowsHide:true})
let browser
const screens=process.env.TEST_SCREENSHOTS
const shot=async(p,name)=>{if(screens){await mkdir(screens,{recursive:true});await p.screenshot({path:screens+'/'+name+'.png'})}}
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Fixture failed to start')})])
  browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM||undefined})
  const ca=await browser.newContext({viewport:{width:1420,height:900}}),cb=await browser.newContext({viewport:{width:390,height:844}})
  const a=await ca.newPage(),b=await cb.newPage(),errors=[]
  for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000)}
  const synced=async p=>{
    try{await p.waitForFunction(()=>document.querySelector('#sync')?.textContent.startsWith('Synced'))}
    catch(err){throw Error(p.url()+' '+await p.locator('#sync').textContent()+' '+errors.join(' / '),{cause:err})}
  }
  await Promise.all([a.goto(url),b.goto(url)])
  for(const page of [a,b]){
    assert.deepEqual(await page.locator('main nav a h2').allTextContents(),['Imbuements','Resonator Simulator','Spectra Catalog','Research Designer'])
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  await shot(a,'home-desktop');await shot(b,'home-mobile')
  await Promise.all([a.getByRole('link',{name:'Imbuements',exact:true}).click(),b.getByRole('link',{name:'Spectra Catalog',exact:true}).click()])
  await Promise.all([synced(a),synced(b)])
  const fresh=await(await fetch(url+'/api/spectra')).json();assert.equal(Object.keys(fresh.rows).length,1351)
  assert.equal(fresh.revision,1)
  assert.equal((await(await fetch(url+'/api/catalog')).json()).revision,0)
  await a.getByLabel('Search the entire catalog').fill('Sowing')
  const card=a.locator('article[data-entry-id="Hoe-Sowing"]')
  await card.locator('.cost summary').click();await card.getByLabel('Cyan SU',{exact:true}).fill('16')
  await card.getByLabel('Cyan SU',{exact:true}).press('Tab');await synced(a)
  assert.match(await card.locator('.cost-summary').innerText(),/80 SU/);assert.equal(await card.locator('select').inputValue(),'Cut')
  assert.equal(await card.locator('textarea').inputValue(),'Existing test note')
  await card.getByLabel('Green SU',{exact:true}).fill('');await card.getByLabel('Green SU',{exact:true}).press('Tab');await synced(a)
  await shot(a,'imbuement-cost')
  await b.goto(url+'/imbuements.html');await synced(b);await b.getByLabel('Search the entire catalog').fill('Sowing')
  assert.match(await b.locator('article[data-entry-id="Hoe-Sowing"] .cost-summary').innerText(),/SU unset.*Subtotal 16 SU/s)
  await a.getByLabel('Search the entire catalog').fill('Fixture 0')
  const custom=a.locator('article').first(),stable=await custom.getAttribute('data-entry-id')
  await custom.getByRole('button',{name:'Edit',exact:true}).click()
  const form=a.locator('#editor'),colors=['Red','Orange','Yellow','Green','Cyan','Blue','Violet']
  await form.locator('#titleField').fill('Renamed fixture')
  for(const [i,name] of colors.entries())await form.getByLabel(name+' SU',{exact:true}).fill(String(i+1))
  await form.locator('#verdict').selectOption('Later');await form.locator('#commit').click();await synced(a)
  const savedCard=a.locator('article[data-entry-id="'+stable+'"]')
  await savedCard.locator('.note summary').click();await savedCard.locator('textarea').fill('Browser note');await savedCard.locator('textarea').press('Tab');await synced(a)
  await savedCard.getByRole('button',{name:'Edit',exact:true}).click()
  await form.getByLabel('Blue SU',{exact:true}).fill('-1');assert.equal(await form.locator('form').evaluate(f=>f.checkValidity()),false)
  await form.locator('#cancel').click()
  const saved=(await(await fetch(url+'/api/catalog')).json()).payload
  assert.equal(saved.ideas.find(i=>i.id===stable).n,'Renamed fixture');assert.equal(saved.choices[stable].state,'Later')
  assert.equal(saved.choices[stable].note,'Browser note');assert.deepEqual(Object.fromEntries('ROYGCBV'.split('').map((c,i)=>[c,i+1])),saved.choices[stable].cost)
  const file=a.waitForEvent('download');await a.locator('#export').click()
  const markdown=await readFile(await(await file).path(),'utf8');assert.match(markdown,/Total 28 SU/);assert.match(markdown,/Subtotal 16 SU/)
  const backupFile=a.waitForEvent('download');await a.locator('#save').click()
  const backup=JSON.parse(await readFile(await(await backupFile).path(),'utf8'));assert.deepEqual(backup.resolvedCosts[stable],saved.choices[stable].cost)
  await Promise.all([a.getByRole('link',{name:'Spectra Catalog'}).click(),b.getByRole('link',{name:'Spectra Catalog'}).click()])
  await Promise.all([synced(a),synced(b)])
  const meanings=['Impetus (Red) · Force','Ignis (Orange) · Heat','Lux (Yellow) · Radiance','Vita (Green) · Life','Nexus (Cyan) · Cohesion','Spatium (Blue) · Space','Essentia (Violet) · Essence']
  assert.deepEqual(await a.locator('#meanings dt').allTextContents(),meanings)
  assert.equal(await a.locator('#meanings dd').count(),7)
  const guide=await a.locator('.spectra-guide').boundingBox(),table=await a.locator('#tableWrap').boundingBox()
  assert(guide.x+guide.width<=table.x)
  assert.equal(await b.locator('#colorGuide').evaluate(el=>el.open),false)
  await b.getByText('Color guide',{exact:true}).click()
  assert(await b.locator('#meanings dd').last().isVisible())
  assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await b.getByText('Color guide',{exact:true}).click()
  assert.match(await a.locator('#counts').innerText(),/1297 materials · 1182 assigned/);await shot(a,'spectra-desktop')
  await b.locator('#search').fill('minecraft:oak_log');await b.getByRole('button',{name:'Oak Log',exact:true}).click()
  const mobile=b.locator('#detail');await mobile.getByLabel('Oak Log Vita (Green) SU',{exact:true}).fill('125');await mobile.getByLabel('Oak Log Vita (Green) SU',{exact:true}).press('Tab')
  await synced(b);await shot(b,'spectra-phone');assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await mobile.getByRole('button',{name:'Close',exact:true}).click()
  await a.reload();await synced(a);await a.locator('#search').fill('minecraft:oak_log')
  assert.equal(await a.getByLabel('Oak Log Vita (Green) SU',{exact:true}).inputValue(),'125')
  await a.getByRole('button',{name:'Group by tag',exact:true}).click()
  await a.locator('#search').fill('#minecraft:logs')
  const group=a.getByLabel('#minecraft:logs Vita (Green) SU',{exact:true})
  await group.fill('150');await group.press('Tab');await synced(a);await a.getByRole('button',{name:'Undo',exact:true}).click();await synced(a)
  await b.reload();await synced(b);await b.locator('#search').fill('minecraft:oak_log');await b.getByRole('button',{name:'Oak Log',exact:true}).click()
  assert.equal(await mobile.getByLabel('Oak Log Vita (Green) SU',{exact:true}).inputValue(),'125')
  await cb.setOffline(true);const red=mobile.getByLabel('Oak Log Impetus (Red) SU',{exact:true});await red.fill('55');await red.press('Tab')
  await b.waitForFunction(()=>document.querySelector('#sync').textContent.includes('Offline'))
  await cb.setOffline(false);await synced(b);await mobile.getByRole('button',{name:'Close',exact:true}).click()
  const shared=await(await fetch(url+'/api/spectra')).json();assert.equal(shared.rows['items/minecraft:oak_log'].R,55)
  const invalid={id:crypto.randomUUID(),revision:shared.revision,tx:{changes:[['items/minecraft:oak_log','R',55,-1]],checks:[]}}
  assert.equal((await fetch(url+'/api/spectra',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(invalid)})).status,400)
  assert.equal((await fetch(url+'/api/spectra',{method:'PUT',headers:{'Content-Type':'application/json',origin:'https://other.example'},body:JSON.stringify(invalid)})).status,403)
  const downloadPromise=a.waitForEvent('download');await a.getByRole('button',{name:'Download data pack'}).click();const download=await downloadPromise
  assert.equal(download.suggestedFilename(),'luminancy-spectra.zip');const archive=await readFile(await download.path())
  const member=Buffer.from('data/luminancy/spectra/items/minecraft/oak_log.json')
  const at=archive.indexOf(member)+member.length
  assert.equal(JSON.parse(archive.subarray(at,archive.indexOf(125,at)+1).toString()).red,55)
  if(screens)await download.saveAs(screens+'/spectra-test-world.zip')
  await a.getByRole('link',{name:'Resonator Simulator'}).click();await a.locator('#layouts').waitFor();assert((await a.locator('#layouts option').count())>0)
  assert.deepEqual(await a.locator('#palette button').allTextContents(),['Vita','Impetus','Lux','Nexus','Spatium','Ignis','Essentia'])
  await a.getByRole('button',{name:/Nexus \(Cyan\)/}).click()
  assert.equal(await a.locator('#palette button').first().textContent(),'Nexus')
  assert.equal(await a.locator('#lens option[value="Violet"]').textContent(),'Essentia (Violet)')
  await a.reload()
  assert.equal(await a.locator('#palette button').first().textContent(),'Nexus')
  await a.goBack();await synced(a);assert.equal(new URL(a.url()).pathname,'/spectra')
  await checkSimulator(browser,url)
  assert.deepEqual(errors,[]);console.log('Browser checks passed in two isolated sessions with disposable PostgreSQL.')
}finally{await browser?.close();server.kill()}
