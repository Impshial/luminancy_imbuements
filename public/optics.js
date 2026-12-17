const MIN=-8192,W=8192,H=8192,MIN_ZOOM=1/2048,MAX_PARTS=4096,OX=16,OY=12,PI=Math.PI,D=PI/180
const norm=a=>((Math.round(a*1000)%360000)+360000)%360000/1000
const unit=a=>[Math.sin(a*D),-Math.cos(a*D)]
const names={R:'Resonator',M:'Mirror',C:'Spectra Collector',S:'Splitter',P:'Platform',B:'Sample'}
const rot=t=>'RMSC'.includes(t), column=x=>x<0?'-'+column(-x-1):(x>=26?column(Math.floor(x/26)-1):'')+String.fromCharCode(65+x%26), label=(x,y)=>column(x)+(y+1)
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
