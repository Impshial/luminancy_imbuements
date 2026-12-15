import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import handler from '../api/catalog.js'
import config from '../vercel.json' with {type:'json'}
const assets = [
  "index.html",
  "app.js",
  "model.js",
  "style.css",
  "imbuements.html",
  "home.css",
  "favicon.svg",
  "home.js",
  "book.png",
  "optics.png",
  "resonator.html",
  "resonator.css",
  "optics.js",
  "geometry.js",
  "render.js",
  "simulator.js"
]
const files = Object.fromEntries(assets.map(name=>['/'+name,name]))
files['/']='index.html'
files['/imbuements']='imbuements.html'
files['/resonator']='resonator.html'
const mime={js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',svg:'image/svg+xml'}
createServer(async (req,res)=>{
 try{
 for(const h of config.headers[0].headers)res.setHeader(h.key,h.value)
 const path=req.url.split('?')[0]
 if(path==='/api/catalog'){
  const parts=[];let n=0
  for await(const chunk of req){n+=chunk.length;if(n>2100000){res.writeHead(413).end();return}parts.push(chunk)}
  req.body=Buffer.concat(parts).toString()
  return await handler(req,res)
 }
 if(!Object.hasOwn(files,path)){res.writeHead(404).end();return}
 const file=files[path]
 res.setHeader('Content-Type',mime[file.split('.').pop()]+(file.endsWith('.png')?'':'; charset=utf-8'))
 res.end(await readFile(new URL('../public/'+file,import.meta.url)))
 }catch{res.writeHead(500).end()}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.env.PORT||3000)+'/  Open your private bookmark.'))
