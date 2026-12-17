const GEO=GEOMETRY
const cache=new Map(),faces={}
function surface(vox){
 let a=new Set(vox.map(q=>q.slice(0,3).join())),list=[]
 const normals=[[0,1,0],[0,0,-1],[-1,0,0],[1,0,0],[0,0,1]]
 for(const [x,y,z,p] of vox)for(let f=0;f<5;f++){
  let [i,j,k]=normals[f]
  if(a.has([x+i,y+j,z+k].join()))continue
  list.push([x+.5+i*.5,y+.5+j*.5,z+.5+k*.5,i,j,k,p[f]])
 }
 return list
}
faces.P=surface(GEO.pedestal)
for(let [t,v] of Object.entries(GEO.vox))faces[t]=surface(v.filter(q=>q[1]>=0))
function sprite(t,a,tilt=0,spin=0){
 let key=[t,a,tilt,spin].join()
 if(cache.has(key))return cache.get(key)
 const s=document.createElement('canvas');s.width=s.height=360
 const c=s.getContext('2d'),k=10
 const ang=(a+spin)*D,cos=Math.cos(ang),sin=Math.sin(ang),v=Math.cos(tilt*D),u=Math.sin(tilt*D)
 let polys=[]
 for(let [x,y,z,i,j,l,p] of faces[t]){
  let X=x*cos-z*sin,Z=x*sin+z*cos,nz=i*sin+l*cos,nx=i*cos-l*sin
  if(nz*u+j*v<.0001)continue
  const h=j?[cos*.5,sin*v*.5]:l?[cos*.5,sin*v*.5]:[-sin*.5,cos*v*.5]
  const w=j?[-sin*.5,cos*v*.5]:[0,-u*.5]
  let col=GEO.atlas[p],light=j?1.06:1-.14*nx-.12*nz
  // Only the Splitter's cyan and violet prism texels transmit light. The frame stays solid.
  const glass=t==='S'&&p>=16&&p<=24
  const alpha=glass?(p===19||p===20||p===24 ? .92 : .72):1
  const rgb=col.match(/../g).map(ch=>Math.min(255,Math.round(parseInt(ch,16)*light)))
  const color='rgba('+rgb.join(',')+','+alpha+')'
  polys.push([y*v+Z*u,180+k*X,180+k*(Z*v-y*u),h,w,color])
 }
 polys.sort((a,b)=>a[0]-b[0])
 c.lineWidth=1.05;c.lineJoin='round'
 for(let [,x,y,[a1,a2],[b1,b2],color] of polys){
  c.fillStyle=c.strokeStyle=color;c.beginPath()
  for(let [j,l] of [[-1,-1],[1,-1],[1,1],[-1,1]])c.lineTo(x+k*(a1*j+b1*l),y+k*(a2*j+b2*l))
  c.closePath();c.fill();c.stroke()
 }
 if(cache.size>110)cache.delete(cache.keys().next().value)
 cache.set(key,s);return s
}
function showPart(c,t,x,y,size,a,tilt=0,spin=0){
 let w=size*2.25;c.drawImage(sprite(t,a,tilt,spin),x-w/2,y-w/2,w,w)
}
function hero(canvas,t,a,spin=0){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h)
 const x=w/2,y=h*.384,s=h*.49
 c.save();c.fillStyle='#08071488';c.beginPath();c.ellipse(x,y+s*.82,s*.55,s*.16,0,0,PI*2);c.fill()
 const view=(t==='M'?158:t==='S'?145:38)+spin
 showPart(c,'P',x,y,s,0,52,view)
 if(t!=='P')showPart(c,t,x,y,s,a,52,view)
 c.restore()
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
  if(z<.13){c.fillStyle='#ffdb93';c.fillRect(x-3/z,y-3/z,6/z,6/z)}else showPart(c,'P',x,y,73,0,tilt)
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
    const u=Math.min(j*step,len),v=amp*Math.sin(((u+l.offset*80)/90+k/n)*2*PI)*Math.min(1,u/16,(len-u)/16)
    c.lineTo(u,v)
   }
   c.stroke()
  }
  c.restore()
 }
 if(sim)for(const seg of result.lines){
  const l=visibleRay(seg,state,shot)
  if(!l)continue
  if(color&&l.beam.length>1&&z>.18){mixed(l);continue}
  const col=color&&l.beam.length?colors[l.beam[0]]:'#ffffff'
  laser(l,12,col+'38',16);laser(l,6,col,8);laser(l,2.1,color&&l.beam.length?'#ffffffad':'white',0)
 }
 for(const o of visible){
  const {t,x:i,y:j,a}=o,x=xx(i),y=yy(j)
  if(t==='P'||(shot&&o===shot.sample&&shot.head>=shot.hitAt))continue
  c.save();c.shadowColor='#080617bb';c.shadowBlur=4;c.shadowOffsetY=3
  showPart(c,t,x,y+raise,73,a,tilt)
  c.restore()
  if(t==='M'||t==='S'||t==='R'){
   const [dx,dy]=unit(t==='S'?a+180:a)
   c.save();c.translate(x+dx*30,y+dy*q*30);c.scale(1,q);c.rotate((t==='S'?a+180:a)*D)
   c.fillStyle=t==='M'?'#b7efff':t==='R'?'#f3d3ff':'#fff0b8'
   c.strokeStyle='#14111f';c.lineWidth=1.5
   c.beginPath();c.moveTo(-5,t==='S'?-4:4);c.lineTo(0,t==='S'?3:-5);c.lineTo(5,t==='S'?-4:4);c.closePath();c.stroke();c.fill();c.restore()
  }
  if(t==='S'&&o.damp){
   c.save();c.translate(x,y);c.scale(1,q);c.rotate((a+45)*D)
   c.fillStyle='#0d0c18';c.fillRect(-14,-36,28,16)
   c.fillStyle='#c19961';c.fillRect(-12,-34,24,12)
   c.fillStyle='#38354d';c.fillRect(-9,-34,18,12)
   c.fillStyle=sim&&result.io.get(o)?.right?.length?'#fcd384':'#898495'
   c.fillRect(-6,-30,12,3);c.restore()
  }
  if(t==='S'&&o.lens){
   c.fillStyle=colors[o.lens];c.strokeStyle='#17131f';c.lineWidth=3
   c.beginPath();c.arc(x,y-raise,8,0,2*PI);c.stroke();c.fill()
  }
  if(sim&&result.lit.has(o)&&(!shot||shot.head>=shot.arrivals.get(o))){
   const col=color?colors[result.received.get(o)]:'#ffffff'

   let g=c.createRadialGradient(x,y-raise*.25,0,x,y-raise*.25,35)
   g.addColorStop(0,'#fff');g.addColorStop(.23,col);g.addColorStop(.55,col+'b0');g.addColorStop(1,col+'00')
   c.fillStyle=g;c.fillRect(x-38,y-38,76,76);ring(x,y,34,col,3.5)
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
