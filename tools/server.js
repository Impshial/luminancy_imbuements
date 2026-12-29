import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import spectra from '../api/spectra.js'
import handler from '../api/catalog.js'
import config from '../vercel.json' with {type:'json'}
const assets = [
  "progression.html","progression.css","progression.js","progression-data.json","progression-licenses.txt",
  "research.html","research.css","research.js","orrery.js","orrery-model.js","research-art.js","OrreryPixel.woff",
  "index.html", "imbuements.html", "home.css", "book.png", "optics.png", "transference_vial.png", "transference_vial_fill.png",
  "app.js", "cost.js", "cost-defaults.js", "spectra.html", "spectra.js", "spectra-names.js", "spectra-model.js", "spectra-sync.js", "spectra-transfer.js", "spectra.css",
  "model.js",
  "style.css",
  "bookmark.js",
  "drafts.js",
  "favicon.svg",
  "resonator.html",
  "resonator.css",
  "optics.js",
  "geometry.js",
  "bound_spectra.png","beam-route.js","ray-clip.js","trial-panel.js","catalog-loader.js","sample-catalog.js","sample-blocks.js",
  ...["resonator_beam","resonator_shutdown"].flatMap(name=>["ogg","wav"].map(ext=>"audio/"+name+"."+ext)),
  "render.js",
  "simulator.js"
]
const files = Object.fromEntries(assets.map(name=>['/'+name,name]))
files['/']='index.html'
files['/progression']='progression.html'
files['/imbuements']='imbuements.html'
files['/research']='research.html'
files['/spectra']='spectra.html'
files['/resonator']='resonator.html'
const mime={txt:'text/plain',json:'application/json',woff:'font/woff',js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',svg:'image/svg+xml',ogg:'audio/ogg',wav:'audio/wav'}
createServer(async (req,res)=>{
 try{
 for(const h of config.headers[0].headers)res.setHeader(h.key,h.value)
 const path=req.url.split('?')[0]
 if(path==='/api/catalog'||path==='/api/spectra'){
  const parts=[];let n=0
  for await(const chunk of req){n+=chunk.length;if(n>2100000){res.writeHead(413).end();return}parts.push(chunk)}
  req.body=Buffer.concat(parts).toString()
  return await (path==='/api/spectra'?spectra:handler)(req,res)
 }
 if(!Object.hasOwn(files,path)){res.writeHead(404).end();return}
 const file=files[path]
 res.setHeader('Content-Type',mime[file.split('.').pop()]+(/\.(png|wav|ogg|woff)$/.test(file)?'':'; charset=utf-8'))
 res.end(await readFile(new URL('../public/'+file,import.meta.url)))
 }catch{res.writeHead(500).end()}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.env.PORT||3000)+'/'))
