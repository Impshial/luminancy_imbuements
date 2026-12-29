import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.TEST_PLAYWRIGHT||'playwright')
const port=process.env.TEST_PORT||'31387'
const server=spawn(process.execPath,['tools/server.js'],{env:{...process.env,PORT:port},windowsHide:true})
const base='http://127.0.0.1:'+port
const path='node_modules/.map-check/'
mkdirSync(path,{recursive:true})
let browser
try{
  await once(server.stdout,'data')
  browser=await chromium.launch({headless:true,executablePath:process.env.TEST_CHROMIUM||undefined})
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const errors=[]
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,180));errors.push(m.text())}})
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push(r.url())})
  await page.route('**/*',route=>{
    const u=route.request().url()
    if(!u.startsWith(base+'/')||u.startsWith(base+'/api/')||route.request().method()!=='GET'){
      errors.push(u);return route.abort()
    }
    return route.continue()
  })
  const shoot=async name=>{
    await page.waitForTimeout(370)
    await page.screenshot({path:path+name+'.png'})
  }
  await page.goto(base+'/')
  await shoot('home')
  await page.getByRole('link',{name:'Progression Map'}).click()
  await page.waitForSelector('.react-flow__edge-path',{state:'attached'})
  await shoot('overview')
  const geom=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('.react-flow__node')].map(n=>n.getBoundingClientRect())
    const edges=[...document.querySelectorAll('.react-flow__edge-path')]
    const aligned=edges.every(path=>{
      const mat=path.getScreenCTM()
      return [0,path.getTotalLength()].every((dist,i)=>{
        const p=path.getPointAtLength(dist).matrixTransform(mat)
        return nodes.some(r=>Math.abs((i?r.left:r.right)-p.x)<2&&Math.abs(r.y+r.height/2-p.y)<2)
      })
    })
    return [aligned,nodes.every(a=>nodes.every(b=>a===b||a.left>=b.right||a.top>=b.bottom||a.right<=b.left||a.bottom<=b.top)),nodes[0].width>172]
  })
  assert.deepEqual(geom,[true,true,true])
  await page.getByText('First Wand',{exact:true}).click()
  await page.setViewportSize({width:2140,height:830})
  await page.waitForTimeout(180)
  await page.getByText('Fit view',{exact:true}).click()
  await shoot('wand')
  const connects=page.getByLabel('Connector style')
  const tile=page.locator('.react-flow__node[data-id="luminancy:luminance_wand"] button.pm-tile')
  const vp=()=>page.locator('.react-flow__viewport').evaluate(el=>el.style.transform)
  const orig=await vp()
  for(const [name,code] of [['Step',/L/],['Line',/L/],['Curve',/C/]]){
    await connects.selectOption(name)
    const paths=await page.locator('.react-flow__edge-path').evaluateAll(els=>els.map(e=>e.getAttribute('d')))
    assert.ok(paths.length>0&&paths.every(d=>code.test(d)),name+' '+paths[0])
    if(name==='Line')assert.ok(paths.every(d=>d.split('L').length===2))
    if(name==='Step')assert.ok(paths.some(d=>d.split('L').length>2))
    assert.equal(await vp(),orig)
  }
  await tile.click()
  await page.waitForSelector('.current .pm-tile')
  assert.ok(await page.locator('.prereq').count()>0)
  assert.match(await page.locator('.pm-side').innerText(),/250 mB/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.pm-side').count(),0)
  await page.mouse.move(300,350)
  await page.mouse.down()
  await page.mouse.move(220,390,{steps:8})
  await page.mouse.up()
  assert.notEqual(await vp(),orig)
  assert.equal(await page.locator('.pm-side').count(),0)
  await connects.selectOption('Step')
  const search=async s=>{
    const input=page.getByRole('combobox',{name:'Find an item'})
    await input.fill(s)
    await input.press('Enter')
    await page.waitForSelector('.pm-side')
  }
  await page.setViewportSize({width:1440,height:900})
  await search('luminancy:luminance_wand')
  await shoot('detail')
  await page.getByText('Fit view',{exact:true}).click()
  await shoot('fit')
  assert.match(await page.locator('.pm-side').innerText(),/250 mB/)
  await page.getByRole('button',{name:'Mark as Have'}).click()
  await page.reload()
  await page.getByText('Have · 1',{exact:true}).waitFor()
  assert.equal(await connects.inputValue(),'Step')
  await page.locator('.pm-reset').click()
  await page.goto(base+'/progression.html')
  await page.reload()
  await page.waitForSelector('.pm-tile')
  await page.setViewportSize({width:390,height:820})
  await search('steel_ingot')
  await shoot('mobile')
  assert.equal(await page.locator('.pm-side h2').innerText(),'Steel Ingot')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.pm-side').count(),0)
  assert.deepEqual(errors,[])
  console.log('Progression browser checks passed')
}finally{await browser?.close();server.kill()}