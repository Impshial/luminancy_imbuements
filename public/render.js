const meshCache=new Map(),tileCache=new Map()
const spectraTile=typeof Image==='function'?new Image():null
if(spectraTile)spectraTile.src='/bound_spectra.png'
function fluidTile(color,frame){
 if(!spectraTile?.naturalWidth)return null
 const key=color+frame
 if(tileCache.has(key))return tileCache.get(key)
 const tile=document.createElement('canvas');tile.width=tile.height=16
 const c=tile.getContext('2d');c.drawImage(spectraTile,0,16*frame,16,16,0,0,16,16)
 c.globalCompositeOperation='multiply';c.fillStyle=colors[color];c.fillRect(0,0,16,16)
 tileCache.set(key,tile);return tile
}
function sprite(t,a,tilt,spin,o={},level=0,color=null,time=0){
 const phase=Math.floor(time/150)%64
 const key=[t,a,tilt,spin,o.lens,o.tank===0,level,color,level?phase:0].join()
 if(meshCache.has(key))return meshCache.get(key)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256
 const c=canvas.getContext('2d'),angle=(a+spin)*D,cos=Math.cos(angle),sin=Math.sin(angle),u=Math.sin(tilt*D),v=Math.cos(tilt*D)
 function project([x,y,z]){
  const X=x*cos-z*sin,Z=x*sin+z*cos
  return [128+110*X,128+110*(Z*v-y*u),Z*u+y*v]
 }
 const mesh=GEOMETRY.mesh[t],verts=mesh.v.map(project),polys=[]
 for(const [material,...indices] of mesh.f){
  if(material==='lens'&&!o.lens)continue
  const points=indices.map(i=>verts[i])
  const [p,b,d]=points
  const area=(b[0]-p[0])*(d[1]-p[1])-(d[0]-p[0])*(b[1]-p[1])
  if(Math.abs(area)<.001)continue
  const depth=points.reduce((sum,pt)=>sum+pt[2],0)/points.length
  const rgb=GEOMETRY.colors[material==='glass'?(t==='R'&&o.tank!==0?'chamber_fueled':'splitter_glass'):material==='lens'?o.lens.toLowerCase():material]
  const shade=.78+.19*Math.min(1,Math.abs(area)/Math.max(1,Math.hypot(b[0]-p[0],b[1]-p[1])*Math.hypot(d[0]-p[0],d[1]-p[1])))
  polys.push({depth,points,material,paint:'rgba('+rgb.map(n=>Math.round(n*shade)).join(',')+','+(material==='glass'?.19:1)+')'})
 }
 if(level&&color){
  const bottom=1.96/16,top=bottom+5.78/16*level/collectorCapacity,r=2.38/16
  const ring=h=>[[-r,h,-r],[-r,h,r],[r,h,r],[r,h,-r]]
  const lo=ring(bottom),hi=ring(top),tile=fluidTile(color,phase)
  const fluid=[hi,...hi.map((p,i)=>[p,hi[(i+1)%4],lo[(i+1)%4],lo[i]])]
  for(const face of fluid){
   const points=face.map(project)
   polys.push({points,depth:points.reduce((s,p)=>s+p[2],0)/4,paint:colors[color],tile})
  }
 }
 polys.sort((a,b)=>a.depth-b.depth)
 for(const {points,paint,material,tile} of polys){
  const [p,b,,d]=points
  c.beginPath();for(const pt of points)c.lineTo(pt[0],pt[1]);c.closePath()
  if(material==='splitter_mark'&&d){
   c.save();c.transform(b[0]-p[0],b[1]-p[1],d[0]-p[0],d[1]-p[1],p[0],p[1])
   c.lineWidth=.035;c.strokeStyle=c.fillStyle='#101019';c.beginPath();c.arc(.5,.5,.36,0,2*PI);c.stroke();c.beginPath();c.arc(.5,.5,.08,0,2*PI);c.fill();c.restore()
  }else if(tile){
   c.save();c.transform((b[0]-p[0])/16,(b[1]-p[1])/16,(d[0]-p[0])/16,(d[1]-p[1])/16,p[0],p[1]);c.imageSmoothingEnabled=false;c.drawImage(tile,0,0);c.restore()
  }else{c.fillStyle=paint;c.fill();if(material!=='glass'){c.strokeStyle=paint;c.lineWidth=.4;c.stroke()}}
 }
 if(meshCache.size>=220)meshCache.delete(meshCache.keys().next().value)
 meshCache.set(key,canvas);return canvas
}
function sampleArt(c,x,y,size,tilt,angle,profile,ghost=false){
 const block=ghost||profile?.block||!profile?.key
 const id=profile?.id??'',bricks=/bricks$/.test(id),wood=/(_log|_planks|_wood)$/.test(id)
 const sides=bricks?['#a25846','#b96b52','#cc856a']:wood?['#72523c','#976d47','#bb9465']:['#786c70','#958781','#beb0a1']
 const w=size*(block?.62:.468),time=angle*D
 c.save();c.translate(x,y-size*.25*Math.sin(tilt*D)+Math.sin(time*2)*size*.024)
 if(block){
  const pts=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[(a*Math.cos(time)-b*Math.sin(time))*w*.42,(a*Math.sin(time)+b*Math.cos(time))*w*.18])
  const bottom=pts.map(([x,y])=>[x,y+w*.53])
  const face=(points,fill)=>{c.beginPath();points.forEach(p=>c.lineTo(...p));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=ghost?'#ffffff':'#282431';c.lineWidth=1;c.stroke()}
  c.translate(0,-w*.36)
  const side=[0,1,2,3].sort((a,b)=>pts[a][1]+pts[(a+1)%4][1]-pts[b][1]-pts[(b+1)%4][1])
  for(const i of side){
   const j=(i+1)%4;face([pts[i],pts[j],bottom[j],bottom[i]],ghost?'#ffffff28':sides[i%2])
   if(bricks&&!ghost){
    c.save();const [x,y]=pts[i];c.transform(pts[j][0]-x,pts[j][1]-y,0,w*.53,x,y)
    c.fillStyle='#e5c5a8'
    for(let row=0;row<3;row++){
     c.fillRect(0,row/3,1,.035)
     for(let k=row%2?.24:.48;k<1;k+=.5)c.fillRect(k,row/3,.035,1/3)
    }c.restore()
   }
  }
  face(pts,ghost?'#ffffff42':sides[2])
 }else{
  c.scale(.3+.7*Math.abs(Math.cos(time)),1);c.fillStyle=/diamond/.test(id)?'#46d5d1':/emerald/.test(id)?'#69bc75':/redstone/.test(id)?'#b53c38':/iron/.test(id)?'#c2c5cc':'#d2b777';c.strokeStyle='#392f33'
  c.beginPath();c.moveTo(0,-w*.5);c.lineTo(w*.36,-w*.18);c.lineTo(w*.29,w*.31);c.lineTo(-w*.12,w*.48);c.lineTo(-w*.4,0);c.closePath();c.fill();c.stroke()
 }
 c.restore()
}
function showPart(c,t,x,y,size,a,tilt=0,spin=0,o={},level=o.fill??0,color=o.stored,time=0){
 if(t==='B'){sampleArt(c,x,y,size,tilt,a+spin,sampleProfile(o,catalogState));return}
 const w=size*256/110;c.drawImage(sprite(t,a,tilt,spin,o,level,color,time),x-w/2,y-w/2,w,w)
}
function hero(canvas,t,a,spin=0,o={}){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h)
 const view=(t==='M'?158:t==='S'?145:38)+spin,size=h*.62,x=w/2,y=h*.38
 showPart(c,'P',x,y,size,0,52,view)
 if(t!=='P')showPart(c,t,x,y,size,a,52,view,o)
}

function background(c,b,yScale,ox,oy){
 const h=b*yScale
 const grad=c.createRadialGradient(640,480*yScale,75,640,480*yScale,800)
 grad.addColorStop(0,'#292835');grad.addColorStop(1,'#13151e')
 c.fillStyle=grad;c.fillRect(0,0,c.canvas.width,c.canvas.height)
 let seed=2751;function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const stride=2**Math.max(0,Math.ceil(Math.log2(16/b)))
 const half=b/2, x0=ox-half,y0=oy-h/2,bw=b*stride,bh=h*stride
 const left=Math.max(MIN,Math.floor(-x0/bw)*stride),top=Math.max(MIN,Math.floor(-y0/bh)*stride)
 for(let j=top;j<H&&y0+j*h<960;j+=stride)for(let i=left;i<W&&x0+i*b<1280;i+=stride){
  const x=x0+i*b,y=y0+j*h
  seed=2751+31*(i-MIN)+975*(j-MIN)
  c.fillStyle='rgba(174,170,220,'+(rand()*.022+.018)+')';c.fillRect(x+1,y+1,bw-2,bh-2)
  c.fillStyle='#9495cd24';c.fillRect(x,y,bw,1);c.fillRect(x,y,1,bh)
  if(b>42)for(let n=0;n<10;n++){
   c.fillStyle=rand()>.5?'#ffffff06':'#00000010'
   c.fillRect(x+Math.floor(rand()*14+1)*b/16,y+Math.floor(rand()*14+1)*h/16,b/16,h/16)
  }
  c.fillStyle='#83819c66';c.fillRect(x-1,y-1,3,3)
 }
}
function rulers(c,s){
 const q=Math.cos(s.tilt*D),b=80*s.zoom,h=b*q
 c.save()
 c.fillStyle='#11101af0';c.fillRect(0,0,1280,21);c.fillRect(0,21,42,960)
 c.fillStyle='#bab6cd';c.font='bold 13px monospace';c.textAlign='center';c.textBaseline='middle'
 const skip=2**Math.max(0,Math.ceil(Math.log2(42/b)))
 for(let i=Math.floor((s.cx-8/s.zoom)/skip)*skip;i<=s.cx+8/s.zoom;i+=skip){
  const x=640+(i-s.cx)*b;if(x>53&&x<1275&&i>=MIN&&i<W)c.fillText(column(i),x,11)
 }
 for(let j=Math.floor((s.cy-6/s.zoom)/skip)*skip;j<=s.cy+6/s.zoom;j+=skip){
  const y=q*480+(j-s.cy)*h;if(y>26&&y<c.canvas.height-4&&j>=MIN&&j<H)c.fillText(String(j+1),21,y)
 }
 c.restore()
}
function drawScene(c,state,info){
 const {pieces,selected,hover,shift,tilt,tool}=state
 const moving=!matchMedia('(prefers-reduced-motion: reduce)').matches,time=moving?info.now:0
 const shot=info.shot,sim=state.sim||!!shot,color=!!shot||state.color
 const b=80,q=Math.cos(tilt*D),h=b*q,x0=80,y0=h,raise=b*Math.sin(tilt*D)/4
 let xx=x=>x0+b*x,yy=y=>y0+h*y
 c.clearRect(0,0,c.canvas.width,c.canvas.height)
 c.drawImage(info.bg,0,0)
 c.save()
 const z=state.zoom
 c.translate(640,480*q);c.scale(z,z);c.translate(-b*(state.cx+1),-h*(state.cy+1))
 const visible=pieces.filter(o=>Math.abs(o.x-state.cx)<8/z+1&&Math.abs(o.y-state.cy)<6/z+1)

 function segment(x,y,X,Y,col,w){
  c.beginPath();c.lineWidth=w;c.strokeStyle=col;c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
 }
 function ring(x,y,r,color,w){c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.ellipse(x,y,r,r*q,0,0,2*PI);c.stroke()}
 const result=info.result
 const square=(x,y,color)=>{
  c.fillStyle=color;c.fillRect(xx(x)-39,yy(y)-h/2+1,78,h-2)
 }
 if(hover)square(hover.x,hover.y,'#b199fa20')
 if(selected){
  let x=xx(selected.x),y=yy(selected.y)
  square(selected.x,selected.y,'#c29afb15')
  c.fillStyle='#c8acff'
  for(let i of [-1,1])for(let j of [-1,1]){
   let a=x+39*i,f=y+(h/2-1)*j;c.fillRect(a,f,-i*13,-j*2.6);c.fillRect(a,f,-i*2.6,-j*12)
  }
 }
 for(let o of visible){
  let x=xx(o.x),y=yy(o.y)+raise
  c.save();c.shadowColor='#03020a';c.shadowBlur=13*z;c.shadowOffsetY=7*z
  if(z<.13){c.fillStyle='#ffdb93';c.fillRect(x-3/z,y-3/z,6/z,6/z)}else showPart(c,'P',x,y,80,0,tilt)
  c.restore()
 }
 function laser(l,width,color,blur){
  c.save();c.lineCap='round';c.shadowColor=color;c.shadowBlur=blur*z
  segment(xx(l.x),yy(l.y),xx(l.X),yy(l.Y),color,Math.max(width,.85/z))
  c.restore()
 }
 function mixed(l){
  const n=l.beam.length,x=xx(l.x),y=yy(l.y),vx=xx(l.X)-x,vy=yy(l.Y)-y,len=Math.hypot(vx,vy)
  c.save();c.translate(x,y);c.rotate(Math.atan2(vy,vx))
  c.lineCap='round';c.lineJoin='round'
  const amp=3+n*.68
  for(let k=0;k<n;k++){
   c.strokeStyle=colors[l.beam[k]];c.lineWidth=Math.max(2.4,4.6-n*.34)
   c.shadowColor=c.strokeStyle;c.shadowBlur=6*z
   c.beginPath()
   const step=Math.max(3,2/z)
   for(let j=0;j<=Math.ceil(len/step);j++){
    const u=Math.min(j*step,len),v=amp*Math.sin(((u+(l.travel+l.offset)*80)/90+k/n-time/6000)*2*PI)
    c.lineTo(u,v)
   }
   c.stroke()
  }
  c.restore()
 }
 if(sim)for(const seg of result.lines){
  const l=visibleRay(seg,state,shot)
  if(!l)continue
  if(shot){const tint=l.beam.length?colors[l.beam[0]]:'#ffffff';laser(l,28,tint+'12',12)}
  const strands=color&&l.beam.length>1&&z>.18
  if(strands)mixed(l)
  const col=color&&l.beam.length?colors[l.beam[0]]:'#ffffff'
  if(!strands){laser(l,shot?14:8,col+'48',10);laser(l,shot?8:4,col,5)}
  if(shot&&moving){
   const f=(time/1200+l.travel*.13)%1,dx=xx(l.X)-xx(l.x),dy=yy(l.Y)-yy(l.y)
   const x=xx(l.x)+dx*f,y=yy(l.y)+dy*f
   const len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len
   c.strokeStyle='#ffffffbc';c.lineWidth=1.2;c.beginPath();c.moveTo(x,y);c.lineTo(x+ux*3-uy*3,y+uy*3+ux*3);c.lineTo(x+ux*7,y+uy*7);c.stroke()
  }
 }
 for(const o of visible){
  const {t,x:i,y:j}=o,a=info.angles.get(o)??o.a,x=xx(i),y=yy(j)
  const ghost=!shot&&sim&&result.ghost&&result.sample===o
  if(t==='P'&&!ghost)continue
  c.save()
  if(t==='B'||ghost){
   const model=shot?.sample===o?shot.result.profile:sampleProfile(o,catalogState)
   if(shot?.sample===o&&shot.done&&!shot.failed)c.globalAlpha=moving?Math.max(0,1-(shot.elapsed-shot.duration)/.35):0
   sampleArt(c,x,y+raise,80,tilt,time*.045+i,model,ghost)
   const title=ghost?'Sample preview':(model?.name??o.sample??'Custom')
   if(z>.48){c.font='bold 10px system-ui';c.textAlign='center';c.strokeStyle='#191622';c.lineWidth=3;c.strokeText(title,x,y+26,92);c.fillStyle='white';c.fillText(title,x,y+26,92)}
   if(shot?.sample===o&&shot.done&&!shot.failed&&moving&&shot.elapsed<shot.duration+.35){
    const progress=(shot.elapsed-shot.duration)/.35
    c.fillStyle='#ece0cf'
    for(let k=0;k<12;k++){
     const [dx,dy]=unit(k*137.5),spread=progress*(18+k%3*4)
     c.fillRect(x+dx*spread,y+dy*spread+progress*progress*8,2,2)
    }
   }
   if(shot?.sample===o&&!shot.done){
    const g=c.createRadialGradient(x,y,0,x,y,23);g.addColorStop(0,'white');g.addColorStop(.34,'#ffffffda');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(x-23,y-23,46,46)
   }
  }else{
   const gain=shot&&!shot.failed?result.gains.get(o):null
   const level=(o.fill??0)+Math.round((gain?.accepted??0)*(shot?.progress??0))
   showPart(c,t,x,y+raise,80,a,tilt,0,o,level,(o.fill?o.stored:gain?.color)||o.stored,time)
  }
  c.restore()
  if(t==='S'&&o.damp){
   c.save();c.translate(x,y);c.scale(1,q);c.rotate((a+45)*D)
   c.fillStyle='#0d0c18';c.fillRect(-14,-36,28,16)
   c.fillStyle='#c19961';c.fillRect(-12,-34,24,12)
   c.fillStyle='#38354d';c.fillRect(-9,-34,18,12)
   c.fillStyle=sim&&!shot?.done&&result.io.get(o)?.right?.length?'#fcd384':'#898495'
   c.fillRect(-6,-30,12,3);c.restore()
  }
 }
 if(shot?.failed&&shot.done&&shot.elapsed<shot.duration+.27){
  const radius=moving?3+36*(shot.elapsed-shot.duration):7
  for(const p of result.conflicts)for(let i=0;i<8;i++){
   const [dx,dy]=unit(i*45);segment(xx(p.x)+dx*radius,yy(p.y)+dy*radius,xx(p.x)+dx*(radius+6),yy(p.y)+dy*(radius+6),'#ff4545',2)
  }
 }
 if(hover&&tool!=='pick'&&tool!=='del'&&hover.o?.t!=='R'){
  c.save();c.globalAlpha=.58
  if(!hover.o)showPart(c,'P',xx(hover.x),yy(hover.y)+raise,73,0,tilt)
  if(tool!=='P')showPart(c,tool,xx(hover.x),yy(hover.y)+raise,73,90,tilt)
  c.restore()
 }
 if(shift&&hover?.o&&rot(hover.o.t)){
  let o=hover.o,x=xx(o.x),y=yy(o.y)
  ring(x,y,48,'#14111cef',9);ring(x,y,48,'#f9d999',2)
  for(let i=0;i<16;i++){
   let [u,v]=unit(i*22.5);segment(x+u*43,y+v*43*q,x+u*51,y+v*51*q,'#ffe4a9',i%4?1.8:3)
  }
  let [u,v]=unit(o.a)
  segment(x+u*34,y+v*34*q,x+u*64,y+v*64*q,'#fff4bf',4)
 }
 c.restore()
 rulers(c,state)
}
