const spectraOrder=['Red','Orange','Yellow','Green','Cyan','Blue','Violet']
const EPS=1e-7, collectorCapacity=20000
const qualitative=list=>Object.fromEntries(list.map(color=>[color,null]))
const strengthOrder=mix=>Object.keys(mix).sort((a,b)=>mix[a]===null?0:mix[b]-mix[a]||spectraOrder.indexOf(a)-spectraOrder.indexOf(b))
const mixTotal=mix=>Object.values(mix).includes(null)?null:Object.values(mix).reduce((a,b)=>a+b,0)
function sampleProfile(o,catalog){
 if(o.t!=='B')return null
 if(o.sample)return catalog?.status==='current'?catalog.index?.resolve(o.sample):null
 const custom=o.custom??{order,n:3}
 return {name:'Custom',mix:qualitative(custom.order.slice(0,custom.n))}
}
function trace(pieces,max=6,catalog=null,preview=false,angles=null){
 const lines=[],ends=[],gains=new Map(),used=new Set(),io=new Map(),received=new Map(),lit=new Set()
 const result={lines,ends,gains,used,io,received,lit,depth:0,sample:null,profile:null,ghost:false,missing:[],conflicts:[]}
 const source=pieces.find(o=>o.t==='R')
 if(!source)return result
 const grid=new Map(pieces.map(o=>[[o.x,o.y].join(),o]))
 const heading=o=>angles?.get(o)??o.a
 const end=(x,y,why,hit,mix)=>ends.push({x,y,why,hit,mix,beam:strengthOrder(mix)})
 function reserve(hit,beam,mix){
  if(beam.length!==1)return false
  const color=beam[0],start=hit.fill??0,prior=gains.get(hit),free=collectorCapacity-start-(prior?.accepted??0)
  if(free<=0||(start&&hit.stored!==color)||(prior&&prior.color!==color))return false
  const incoming=mix[color],gain=incoming===null?null:Math.min(free,incoming)
  gains.set(hit,{color,start,incoming:incoming===null?null:(prior?.incoming??0)+incoming,accepted:gain===null?null:(prior?.accepted??0)+gain})
  received.set(hit,color);lit.add(hit);return true
 }
 function follow(origin,x,y,a,mix,range,d,travel,history){
  if(range<EPS||lines.length>=255)return
  const [dx,dy]=unit(a).map(n=>Math.abs(n)<1e-10?0:n)
  const major=Math.max(Math.abs(dx),Math.abs(dy)),limit=range/major,beam=strengthOrder(mix)
  let cx=origin.x,cy=origin.y
  const boundary=(p,v,cell)=>v===0?Infinity:(cell+.5*Math.sign(v)-p)/v
  function segment(dist,hit){
   const X=x+dist*dx,Y=y+dist*dy
   lines.push({x,y,X,Y,dist,d,travel,beam,mix,from:origin,hit,clipStart:preview&&origin.t==='B'?.22:0,clipEnd:preview&&hit?.t==='B'?.22:0})
   return [X,Y]
  }
  while(true){
   const tx=boundary(x,dx,cx),ty=boundary(y,dy,cy),entry=Math.min(tx,ty)
   if(entry>=limit-EPS){const [X,Y]=segment(limit,null);end(X,Y,'range',null,mix);return}
   if(tx<=entry+EPS)cx+=Math.sign(dx)
   if(ty<=entry+EPS)cy+=Math.sign(dy)
   const hit=grid.get([cx,cy].join())
   if(!hit)continue
   const platform=hit.t==='P'||hit.t==='B'
   if(platform&&(result.sample||beam.length)&&(!preview||hit.t!=='B'))continue
   const vx=cx-x,vy=cy-y,[nx,ny]=unit(heading(hit)),dot=dx*nx+dy*ny
   let dist=vx*dx+vy*dy
   if(hit.t==='M'){
    if(Math.abs(dot)>EPS)dist=(vx*nx+vy*ny)/dot
    else if(Math.abs(vx*nx+vy*ny)>EPS)continue
   }
   if(dist<entry-EPS||dist>Math.min(limit,boundary(x,dx,cx),boundary(y,dy,cy))+EPS||
    Math.hypot(dx*dist-vx,dy*dist-vy)>(platform?.25:.375)+EPS)continue
   let profile=null
   if(platform&&!result.sample){
    if(hit.t==='P'&&preview)profile={name:'Preview sample',mix:qualitative(spectraOrder)}
    else profile=sampleProfile(hit,catalog)
    if(!profile&&hit.sample)result.missing.push(hit)
    if(!profile&&(!preview||hit.t==='P'))continue
   }
   if(hit.t==='C'&&!reserve(hit,beam,mix))continue
   const [X,Y]=segment(dist,hit),nextRange=range-dist*major
   used.add(hit);io.set(hit,{beam})
   const next=(angle,profile,depth=d,visited=history)=>follow(hit,X,Y,norm(angle),profile,nextRange,depth,travel+dist,visited)
   if(platform){
    if(profile){result.sample=hit;result.profile=profile;result.ghost=hit.t==='P'}
    return next(a,profile?.mix??mix)
   }
   if(hit.t==='M'){
    const key=[cx,cy,norm(a),Math.round(X*1e6),Math.round(Y*1e6)].join()
    if(dot>=-EPS||history.has(key))return end(X,Y,dot>=-EPS?'back':'loop',hit,mix)
    return next(2*heading(hit)-a+180,mix,d,new Set(history).add(key))
   }
   if(hit.t!=='S')return end(X,Y,hit.t==='C'?'collector':'source',hit,mix)
   if(!beam.length||d>=max||Math.abs(dot-1)>1e-9)return end(X,Y,!beam.length?'white':d>=max?'limit':'face',hit,mix)
   result.depth=Math.max(result.depth,d+1)
   const left=hit.lens?beam.find(color=>color===hit.lens):beam[0]
   const right=beam.filter(color=>color!==left)
   io.set(hit,{beam,left,right})
   if(left)next(a-45,{[left]:mix[left]},d+1)
   if(right.length){
    const rest=Object.fromEntries(right.map(c=>[c,mix[c]]))
    if(hit.damp)end(X,Y,'damped',hit,rest)
    else next(a+45,rest,d+1)
   }
   return
  }
 }
 const a=heading(source),[dx,dy]=unit(a)
 follow(source,source.x+.45*dx,source.y+.45*dy,a,{},48-.45*Math.max(Math.abs(dx),Math.abs(dy)),0,0,new Set())
 if(!preview)result.conflicts=conflictPoints(lines)
 return result
}
function conflictPoints(lines){
 const points=new Map(),cross=(x,y,u,v)=>x*v-y*u
 for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
  const a=lines[i],b=lines[j],dx=(a.X-a.x)/a.dist,dy=(a.Y-a.y)/a.dist,u=(b.X-b.x)/b.dist,v=(b.Y-b.y)/b.dist
  const px=b.x-a.x,py=b.y-a.y,den=cross(dx,dy,u,v)
  let t,overlap=false
  if(Math.abs(den)<EPS){
   if(Math.abs(cross(px,py,dx,dy))>EPS)continue
   const first=px*dx+py*dy,last=(b.X-a.x)*dx+(b.Y-a.y)*dy
   const low=Math.max(0,Math.min(first,last)),high=Math.min(a.dist,Math.max(first,last))
   if(high<low-EPS)continue
   t=(high+low)/2;overlap=high-low>EPS
  }else{
   t=cross(px,py,u,v)/den
   const at=cross(px,py,dx,dy)/den
   if(t< -EPS||t>a.dist+EPS||at< -EPS||at>b.dist+EPS)continue
  }
  const x=a.x+dx*t,y=a.y+dy*t
  const contact=l=>Math.hypot(l.X-x,l.Y-y)<EPS?l.hit:Math.hypot(l.x-x,l.y-y)<EPS?l.from:null
  if(!overlap&&contact(a)&&contact(a)===contact(b))continue
  points.set([Math.round(x/EPS),Math.round(y/EPS)].join(),{x,y})
 }
 return [...points.values()]
}
function newShot(result){
 const failed=result.conflicts.length>0
 return {result,sample:result.sample,failed,duration:failed?.5:8,progress:0,elapsed:0,done:false,spent:0}
}
function advanceShot(shot,seconds){
 shot.elapsed=seconds;shot.progress=Math.min(1,seconds/shot.duration);shot.done=seconds>=shot.duration
 shot.spent=shot.done?(shot.failed?5:100):0
}
