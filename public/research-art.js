// The Catalog supplies names and yields, but no sprite URLs. Draw original 16px icons.
import {blockModels} from './sample-blocks.js'

const colors={
  cobblestone:'#9f9b99',end_stone:'#e9de9a',end_stone_brick_slab:'#efde92',brick_slab:'#ce7454',
  tuff:'#73827c',obsidian:'#463955',purpur_slab:'#c583cc',prismarine:'#54baab',ice:'#79c8ed',
  dirt:'#926342',sand:'#efcf8e',grass_block:'#75ab45',oak:'#ad7843',deepslate:'#5d5c61',
  amethyst:'#c785fc',iron:'#c7c0ba',diamond:'#39dbda',gold:'#efb644',emerald:'#47c768',coal:'#4b4241',
  warped:'#419694',crimson:'#9e4045',acacia:'#bd7140',birch:'#dec990',spruce:'#795437',cherry:'#e5a5ad',
  white:'#dddede',red:'#be4646',orange:'#e88c2b',yellow:'#f9ce40',lime:'#9fce46',green:'#628544',
  blue:'#4663ac',cyan:'#3f99a4',light_blue:'#7bcbef',magenta:'#cb64bd',pink:'#eb8eae',purple:'#9655c4',
  gray:'#606368',light_gray:'#b7b9b8',black:'#3b3b40',brown:'#895c3f'
}
function shade(hex,scale){
  const rgb=parseInt(hex.slice(1),16)
  return 'rgb('+[16,8,0].map(n=>Math.min(255,Math.round(((rgb>>n)&255)*scale))).join(',')+')'
}
function draw(id){
  const key=id.split(':')[1], canvas=document.createElement('canvas')
  canvas.width=canvas.height=16
  const g=canvas.getContext('2d')
  let seed=0
  for(const c of id)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
  const color=colors[key]??colors[key.split('_').slice(0,2).join('_')]??colors[key.split('_')[0]]??
    ['#ba8057','#9d927c','#6f9e95','#a099b0','#bec097','#a66b6f','#b99556'][seed%7]
  function pixel(x,y,c,w=1,h=1){g.fillStyle=c;g.fillRect(x,y,w,h)}
  const shape=(rows,palette)=>rows.forEach((row,y)=>[...row].forEach((c,x)=>{if(palette[c])pixel(x,y,palette[c])}))
  const base=shade(color,.63),light=shade(color,1.35),edge=shade(color,.38)
  if(/_(chest_)?boat$/.test(key)){
    pixel(1,7,edge,14,4);pixel(3,10,edge,10,3);pixel(3,10,base,9,2)
    pixel(2,7,light,12,2);pixel(3,6,edge,10,2);pixel(4,6,base,8)
    pixel(2,9,color,12);pixel(5,11,color,6)
    if(key.includes('chest')){
      pixel(5,2,edge,7,6);pixel(6,3,'#eea437',5);pixel(6,5,'#bd7529',5,2);pixel(8,4,'#fff5cb',1,2)
    }
    for(let i=0;i<6;i++)pixel(7-i,7+i,light,i<4?1:3)
  }else if(key.endsWith('_door')){
    pixel(3,1,edge,10,14);pixel(4,2,color,8,12)
    for(let x=5;x<12;x+=3){pixel(x,3,base,2,4);pixel(x,4,light,1,3);pixel(x,9,base,2,4)}
    pixel(4,8,light,8);pixel(10,8,'#43322a',2)
  }else if(/_fence(_gate)?$/.test(key)){
    for(const y of [5,9]){pixel(1,y,base,14,3);pixel(1,y,light,14)}
    for(const x of key.endsWith('gate')?[1,12]:[3,10]){
      pixel(x,2,edge,3,12);pixel(x,2,color,2,11);pixel(x,2,light,3)
    }
    if(key.endsWith('gate'))pixel(7,6,base,2,4)
  }else if(key.endsWith('_button')){
    pixel(3,6,edge,10,5);pixel(4,5,light,9,4);pixel(4,6,color,8,3);pixel(4,9,base,8)
  }else if(key.endsWith('_sign')){
    const hang=key.endsWith('hanging_sign')
    if(hang)for(const x of [3,12])for(let y=1;y<7;y++)pixel(x,y,y%2?'#c3c4cc':'#616572',2)
    else pixel(7,8,base,2,7)
    const y=hang?6:2
    pixel(1,y,edge,14,8);pixel(2,y,light,12,6);pixel(2,y+1,color,12,6)
    for(let i=1;i<=2;i++)pixel(4,y+2*i,base,9-2*i)
  }else if(/_(leaves|sapling)$/.test(key)){
    pixel(7,7,base,2,8)
    for(let i=0;i<45;i++){
      const x=(i*31)%13,y=(i*7)%11
      if(Math.abs(x-6)+Math.abs(y-5)<8)pixel(1+x,1+y,['#36662c','#709d3e','#95bf58'][i%3],2,2)
    }
  }else if(key==='glass_pane'){
    pixel(2,1,'#9bd4ed',12,14);pixel(3,2,'#244456',10,12)
    for(let i=0;i<3;i++){pixel(10-i,3+i,'#bff4ff');pixel(8-i,4+i,'#6b99af');pixel(6-i,10+i,'#6b99af')}
  }else if(key==='prismarine_shard' || key==='arrow' || /_(sword|shovel|axe|pickaxe)$/.test(key)){
    const arrow=key==='arrow'
    shape(['','            aa','           aba','          abba','         abbca','        abbca','       abbca','       abca','      abca','     abbca','    abbca','   abbca','  abbca',' abcca',' acca',' aaa'],{a:'#192b31',b:arrow?'#c38652':'#8effea',c:arrow?'#795336':'#3ba59f'})
    if(arrow){pixel(10,1,'#c1cdd3',5,4);pixel(1,11,'#d9d7c9',4,3)}
    if(key.includes('axe')){pixel(6,1,color,7,2);pixel(13,3,color,2,7)}
  }else if(key==='brick'){
    pixel(1,5,'#562e27',14,7);pixel(2,4,'#f19871',12,5);pixel(2,8,'#b8513e',12,3);pixel(3,5,'#d57455',8,2)
  }else if(blockModels.has(key)||Object.hasOwn(colors,key)){
    const slab=key.endsWith('_slab'),h=slab?4:7,base=slab?6:4
    for(let x=1;x<=14;x++){
      const d=Math.floor(Math.abs(x-7.5)/2)
      for(let y=base-3+d;y<=base+3-d+h;y++){
        const top=y<=base+3-d
        seed=(Math.imul(1664525,seed)+1013904223)>>>0
        const mortar=slab && !top && ((y+d)%3===0 || (x+Math.floor((y+d)/3)*3)%6===0)
        const shine=key==='ice' && [7,8,13].includes(x+y)
        pixel(x,y,shade(color,(top?1.12:x<8?.89:.67)*(mortar?.7:shine?1.4:.78+(seed%41)/100)))
      }
    }
  }else{
    // Small faceted token for materials with no block model.
    for(let y=1;y<15;y++)for(let x=1;x<15;x++){
      const d=Math.abs(x-7.5)+Math.abs(y-7.5)
      if(d<10)pixel(x,y,shade(color,d>8?.44:x+y<12?1.34:x>9?.74:1))
    }
    pixel(4,5,'#fff2d4',3,2);pixel(5,4,'#fff2d4',2,1)
  }
  return canvas.toDataURL()
}
const sprites=new Map()
export function sprite(id){
  if(!sprites.has(id))sprites.set(id,draw(id))
  return '<img class="sprite" alt="" src="'+sprites.get(id)+'">'
}
