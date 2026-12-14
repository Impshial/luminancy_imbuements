import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import handler from '../api/catalog.js'
import config from '../vercel.json' with {type:'json'}
const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/model.js':'model.js','/style.css':'style.css'}
const mime={js:'text/javascript',html:'text/html',css:'text/css'}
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
 res.setHeader('Content-Type',mime[file.split('.').pop()]+'; charset=utf-8')
 res.end(await readFile(new URL('../public/'+file,import.meta.url)))
 }catch{res.writeHead(500).end()}
}).listen(3000,'127.0.0.1',()=>console.log('http://localhost:3000/  Open your private bookmark.'))
