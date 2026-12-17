import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {indexSamples,sampleCatalog} from '../public/sample-catalog.js'
import {packFiles} from '../public/spectra-transfer.js'
const engine=['optics','beam-route','ray-clip'].map(n=>readFileSync(new URL('../public/'+n+'.js',import.meta.url),'utf8')).join('\n')
const {part,trace,setup,conflictPoints,newShot,advanceShot,visibleRay}=vm.runInNewContext(engine+'\n;({part,trace,setup,conflictPoints,newShot,advanceShot,visibleRay})')
const row=(name,values)=>({name,link:null,excluded:null,...values})
const bricks='items/minecraft:bricks',single='items/mod:shard'
const rows={[bricks]:row('Bricks',{C:6,R:2}),'blocks/minecraft:bricks':row('Bricks',{G:1}),[single]:row('Shard',{V:.3})}
const catalog={status:'current',index:indexSamples(rows)}
const piece=(t,x,y,a=0,extras={})=>Object.assign(part(t,x,y,a),extras)
const layout=()=>[part('R',0,0,90),piece('B',2,0,0,{sample:bricks}),part('S',4,0,90),part('S',6,-2,45),part('S',6,2,135),part('C',6,-5),part('C',9,2)]
test('Bricks delivers 6 Nexus and 2 Impetus, pure branches turn only left',()=>{
 const p=layout(),r=trace(p,6,catalog)
 assert.equal(r.io.get(p[2]).left,'Cyan');assert.equal(r.gains.get(p[5]).accepted,60);assert.equal(r.gains.get(p[6]).accepted,20)
 assert.equal(r.conflicts.length,0);assert.equal(r.lines[0].x,.45)
 for(const i of [3,4])assert.equal(r.io.get(p[i]).right.length,0)
 p[1].sample=single
 assert.equal(trace(p,6,catalog).gains.get(p[5]).accepted,3)
 p[1].t='P';delete p[1].sample
 assert.equal(trace(p,6,catalog,true).ghost,true)
 assert.equal(Object.keys(trace(p,6,catalog,true).profile.mix).length,7)
 assert.equal(trace(p,6,catalog).sample,null)
})
test('bare Platform before a real Sample after a Mirror; later samples add nothing',()=>{
 const p=[part('R',0,0,90),part('M',2,0,315),part('P',2,-2),piece('B',2,-4,0,{sample:bricks}),piece('B',2,-6,0,{sample:single})]
 assert.equal(trace(p,6,catalog,true).sample,p[2]);assert.equal(trace(p,6,catalog).sample,p[3])
 p.splice(2,1);const guide=trace(p,6,catalog,true)
 assert.equal(guide.sample,p[2]);assert.equal(guide.lines.filter(l=>l.clipStart>0).length,2)
})
test('canonical ties, absent lens matches, Dampener and misalignment',()=>{
 const p=layout(),c={status:'current',index:indexSamples({...rows,[bricks]:row('Bricks',{R:3,C:3})})}
 assert.equal(trace(p,6,c).io.get(p[2]).left,'Red')
 p[2].lens='Violet';assert.equal(trace(p,6,c).io.get(p[2]).right.length,2)
 p[2].lens='Blue';p[1].sample=single;p[2].damp=true
 assert.equal(trace(p,6,c).ends[0].why,'damped')
 p[2].a=112.5;assert.equal(trace(p,6,c).ends[0].why,'face')
})
test('range, viewport clipping, diagonal misses, back face, loop and six turns',()=>{
 const p=[part('R',0,0,45),part('M',1,0,225),part('P',49,-49)]
 const r=trace(p,6,catalog,true);assert.equal(r.lines.length,1);assert(Math.abs(r.lines[0].X-48)<1e-7)
 const clipped=visibleRay(r.lines[0],{cx:10,cy:-10,zoom:1});assert(clipped.X<20)
 assert.equal(trace([part('R',0,0,90),part('M',1,0,90)]).ends[0].why,'back')
 const chain=setup('Six splitters');chain.find(o=>o.t==='B').custom={n:7,order:['Red','Orange','Yellow','Green','Cyan','Blue','Violet']}
 const six=trace(chain);assert.equal(six.depth,6);assert.equal(six.gains.size,7);assert(trace(chain,3).ends.some(e=>e.why==='limit'))
 const mirrors=[part('R',0,0,90),part('M',4,0,270)]
 const closed=trace([part('R',1,0,90),part('M',3,0,225),part('M',3,3,315),part('M',0,3,45),part('M',0,0,135)])
 assert.equal(closed.lines.length,5);assert.equal(closed.ends[0].why,'source')
 const opposed=trace(mirrors);assert.equal(opposed.ends[0].why,'source');assert(opposed.conflicts.length)
})
test('collector pass-through and terminal overflow conserve exact tenths',()=>{
 const p=[part('R',0,0,90),piece('B',1,0,0,{sample:single}),piece('C',2,0,0,{stored:'Violet',fill:20000}),piece('C',3,0,0,{stored:'Red',fill:1}),piece('C',4,0,0,{stored:'Violet',fill:19998}),part('C',5,0,0)]
 const r=trace(p,6,catalog);assert.equal(r.gains.size,1)
 const g=r.gains.get(p[4]);assert.equal(g.accepted,2);assert.equal(g.incoming,3);assert.equal(p[4].fill,19998)
 p[1].sample=bricks;p.push(part('S',6,0,90));const mixed=trace(p,6,catalog);assert.equal(mixed.gains.size,0);assert.equal(mixed.depth,1)
})
test('interference compares finite centerlines and permits only actual device joins',()=>{
 const contact={},line=(x,y,X,Y,from,hit)=>({x,y,X,Y,dist:Math.hypot(X-x,Y-y),from,hit})
 const a=line(0,0,2,2,null,contact),b=line(2,2,4,0,contact,null)
 assert.equal(conflictPoints([a,b]).length,0)
 assert.equal(conflictPoints([a,line(0,2,2,0)])[0].x,1)
 assert(Math.abs(conflictPoints([a,line(2,2,0,0)])[0].y-1)<1e-7)
 assert.equal(conflictPoints([a,line(0,.01,2,2.01)]).length,0)
 assert.equal(conflictPoints([a,line(2,2,4,0)]).length,1)
 const p=[part('R',0,0,90),piece('B',1,0,0,{sample:single}),part('M',3,0,270)]
 assert.equal(trace(p,6,catalog,true).conflicts.length,0)
 const trial=newShot(trace(p,6,catalog));advanceShot(trial,.49);assert(!trial.done);advanceShot(trial,.5);assert.equal(trial.spent,5);assert(trial.failed)
 const good=newShot(trace(layout(),6,catalog));advanceShot(good,7.99);assert(!good.done);advanceShot(good,8);assert.equal(good.spent,100)
})
test('catalog inheritance agrees with export, preserves blanks, identity, block fallback and tenths',()=>{
 const item='items/mod:ore',block='blocks/mod:ore'
 const db={[item]:row('Ore',{link:'mod:ores',R:0,C:null}),[block]:row('Ore block',{V:4}),'tags/mod:ores':{enabled:true,members:['mod:ore'],C:2,R:1,O:3},'items/mod:off':row('Off',{R:2,excluded:'Unavailable'})}
 const index=indexSamples(db),files=packFiles(db)
 assert.deepEqual(index.resolve(item).mix,{Orange:30});assert.deepEqual(JSON.parse(files.find(([p])=>p.endsWith('items/mod/ore.json'))[1]),{orange:3})
 assert.equal(index.resolve(block).profileKey,item);assert.equal(index.resolve(block).key,block)
 db[item].excluded='Removed';assert.equal(indexSamples(db).resolve(block).profileKey,block)
 assert.equal(indexSamples({[bricks]:row('Bricks',{R:1})}).resolve(bricks).block,true)
 assert.equal(index.resolve('items/mod:off'),null);assert.equal(index.resolve('tags/mod:ores'),null)
 assert.equal(catalog.index.resolve(single).block,false)
})
test('slow, offline and reconnected revisions never mutate a captured trial',async()=>{
 const pending=[],changes=[],state=sampleCatalog((url,opts)=>{assert.equal(url,'/api/spectra');assert.equal(opts.method,undefined);return new Promise(resolve=>pending.push(resolve))},s=>changes.push(s.status))
 const send=(rev,rows)=>({ok:true,json:async()=>({revision:rev,rows})})
 const old=state.refresh(),latest=state.refresh()
 pending[1](send(1,rows));await latest;pending[0](send(0,{}));await old;assert.equal(state.revision,1)
 const p=layout(),trial=newShot(trace(p,6,state))
 const offline=state.refresh();pending[2]({ok:false});await offline;assert.equal(state.status,'offline');assert.equal(trace(p,6,state).missing.length,1)
 const refresh=state.refresh();pending[3](send(2,{...rows,[bricks]:row('Renamed',{G:4})}));await refresh
 assert.equal(trace(p,6,state).profile.name,'Renamed');assert.equal(trial.result.profile.mix.Cyan,60)
 const removed=state.refresh();pending[4](send(3,{}));await removed;assert.equal(trace(p,6,state).sample,null)
})
