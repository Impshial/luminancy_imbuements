const MIN=-8192,W=8192,H=8192,MIN_ZOOM=1/2048,MAX_PARTS=4096,OX=16,OY=12,PI=Math.PI,D=PI/180
const norm=a=>((Math.round(a*1000)%360000)+360000)%360000/1000
const unit=a=>[Math.sin(a*D),-Math.cos(a*D)]
const names={R:'Spectra Resonator',M:'Mirror',C:'Spectra Collector',S:'Splitter',P:'Pedestal',B:'Resource Block'}
const rot=t=>'RMS'.includes(t), column=x=>x<0?'-'+column(-x-1):(x>=26?column(Math.floor(x/26)-1):'')+String.fromCharCode(65+x%26), label=(x,y)=>column(x)+(y+1)
const colors={Green:'#50f298',Red:'#ff465e',Yellow:'#ffe158',Cyan:'#26e8ff',Blue:'#4084ff',Orange:'#ff912d',Violet:'#bf75ff'}
const order=Object.keys(colors)
const counts={'White light':3,'Single color':4,'Three collectors':3,'Around the corner':2,'Twin branches':4,'Six splitters':7,'Empty bench':3}
const part=(t,x,y,a=0)=>({t,x,y,a})
const examples={
 'White light':[['R',1,9,0],['M',1,4,135],['B',5,4],['S',8,4,90],['C',11,1],['S',10,6,135],['C',14,6],['C',10,10]],
 'Three collectors':[['R',1,5,90],['B',3,5],['S',5,5,90],['M',6,4,247.5],['M',0,4,45],['C',0,0],['M',6,6,0],['S',8,4,45],['M',8,3,225],['M',1,3,45],['C',1,0],['S',10,4,90],['M',12,2,247.5],['M',2,2,45],['C',2,0]],
 'Single color':[['R',2,7,90],['B',5,7],['S',8,7,90,'Violet',true],['C',12,3]],
 'Twin branches':[['R',1,5,90],['B',3,5],['S',5,5,90],['M',7,3,157.5],['C',13,3],['S',7,7,135],['C',13,7],['M',7,9,45],['S',10,9,90],['C',11,8],['C',11,10]],
 'Around the corner':[['R',1,8,0],['M',1,2,135],['B',4,2],['M',7,2,225],['S',7,5,180],['M',10,8,337.5],['M',4,8,22.5],['C',10,2],['C',4,4]],
 'Six splitters':[['R',0,2,90],['B',3,2],['S',7,2,90],['C',9,0],['S',10,5,135],['C',14,5],['S',10,8,180],['C',12,10],['S',8,10,225],['C',8,12],['S',5,10,270],['C',3,12],['S',2,7,315],['C',0,7],['C',2,4]],
 'Empty bench':[['R',1,5,90]]
}
const setup=name=>examples[name].map(([t,x,y,a,lens,damp])=>({...part(t,x+OX,y+OY,a),...(lens?{lens}:{}),...(damp?{damp}:{})}))
function trace(pieces,max,input=order){
 const io=new Map(),received=new Map()
 const lines=[],lit=new Set(),ends=[],used=new Set()
 let depth=0
 const emit=pieces.find(o=>o.t==='R')
 if(!emit)return {lines,lit,ends,used,depth,io,received}
 function path(x,y,a,d,history,travel,beam){
  const [dx,dy]=unit(a)
  let dist=Math.min(dx>1e-8?(W-.5-x)/dx:dx< -1e-8?(MIN-.5-x)/dx:1e8,dy>1e-8?(H-.5-y)/dy:dy< -1e-8?(MIN-.5-y)/dy:1e8)
  let hit=null,kind='edge',side=0,inc=0
  for(const o of pieces){
   if(o.t==='P')continue
   const vx=o.x-x,vy=o.y-y,along=vx*dx+vy*dy
   if(Math.hypot(vx,vy)<.49||along<-.45)continue
   const [nx,ny]=unit(o.a)
   let t=along, cross=dx*vy-dy*vx, dot=nx*dx+ny*dy
   let r=o.t==='M'?.31:o.t==='C'?.32:o.t==='B'?.25:.37
   if(o.t==='M'){
    if(Math.abs(dot)<1e-7)continue
    t=(vx*nx+vy*ny)/dot
    cross=(dx*t-vx)*ny-(dy*t-vy)*nx
   }
   if(Math.abs(cross)>r+1e-6||t<1e-5||t>dist)continue
   dist=t;hit=o;side=cross;inc=dot
  }
  const X=x+dx*dist,Y=y+dy*dist
  lines.push({x,y,X,Y,d,travel,dist,beam,hit});travel+=dist
  const stop=why=>ends.push({x:X,y:Y,why,hit,beam})
  if(!hit)return stop('edge')
  used.add(hit);io.set(hit,{beam})
  const id=[hit.x,hit.y,norm(a),Math.round(side*10000),d].join('/')
  if(history.has(id)||history.size>60)return stop('loop')
  const h=new Set(history);h.add(id)
  if(hit.t==='R')return stop('source')
  if(hit.t==='B'){
   // Only the first resource can load the white carrier. Keep its angle and offset.
   return path(X,Y,a,d,h,travel,beam.length?beam:input)
  }
  if(hit.t==='C'){
   if(!beam.length)return stop('white')
   if(beam.length>1)return stop('mixed')
   if(received.has(hit)&&received.get(hit)!==beam[0])return stop('conflict')
   received.set(hit,beam[0]);lit.add(hit);return stop('collector')
  }
  if(hit.t==='M'){
   if(inc>=-1e-7)return stop('back')
   const [nx,ny]=unit(hit.a)
   const reflected=Math.atan2(dx-2*inc*nx,-dy+2*inc*ny)/D
   return path(X,Y,norm(reflected),d,h,travel,beam)
  }
  if(!beam.length)return stop('white')
  if(d>=max)return stop('limit')
  if(inc<.9999999)return stop('face')
  depth=Math.max(d+1,depth)
  const pure=beam.length===1
  const left=pure||!hit.lens?beam[0]:beam.find(c=>c===hit.lens)
  const right=beam.filter(c=>c!==left)
  io.set(hit,{beam,left,right,pure})
  if(left)path(X,Y,norm(a-45),d+1,h,travel,[left])
  if(right.length){
   if(hit.damp)ends.push({x:X,y:Y,why:'damped',hit,beam:right})
   else path(X,Y,norm(a+45),d+1,h,travel,right)
  }
 }
 path(emit.x,emit.y,emit.a,0,new Set(),0,[])
 return {lines,lit,ends,depth,used,io,received}
}

// The editor is the blueprint. Each extraction works on a transient copy of its optical state.
function newShot(result){
 const arrivals=new Map()
 let sample=null,hitAt=Infinity,furthest=0
 for(const seg of result.lines){
  if(seg.hit?.t==='B'&&!seg.beam.length&&sample===null){
   sample=seg.hit
   hitAt=seg.travel+seg.dist
  }
  if(seg.hit?.t==='C'&&seg.beam.length===1&&result.received.get(seg.hit)===seg.beam[0]){
   arrivals.set(seg.hit,Math.min(arrivals.get(seg.hit)??Infinity,seg.travel+seg.dist))
  }
  furthest=Math.max(furthest,seg.travel+(seg.hit?seg.dist:Math.min(25,seg.dist)))
 }
 const speed=Math.max(8,furthest/5)
 return {arrivals,sample,hitAt,speed,head:0,tail:0,duration:furthest/speed+.56,done:false}
}
function advanceShot(shot,seconds){
 shot.head=seconds*shot.speed
 shot.tail=Math.max(0,(seconds-.55)*shot.speed)
 shot.done=seconds>=shot.duration
}
// Clip before drawing. A missed beam can travel thousands of cells, but drawing
// it should cost no more than drawing the part visible through the viewport.
function visibleRay(l,state,shot){
 if(shot?.done)return null
 let low=shot?Math.max(0,(shot.tail-l.travel)/l.dist):0
 let high=shot?Math.min(1,(shot.head-l.travel)/l.dist):1
 if(low>=high)return null
 const dx=l.X-l.x, dy=l.Y-l.y
 for(const [point,delta,extent] of [[l.x-state.cx,dx,8.5/state.zoom],[l.y-state.cy,dy,6.5/state.zoom]]){
  if(Math.abs(delta)<1e-9){if(Math.abs(point)>extent)return null;continue}
  const a=(-extent-point)/delta,b=(extent-point)/delta
  low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b))
  if(low>=high)return null
 }
 return {...l,x:l.x+dx*low,y:l.y+dy*low,X:l.x+dx*high,Y:l.y+dy*high,offset:l.dist*low}
}
