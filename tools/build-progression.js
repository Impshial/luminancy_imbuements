import {build} from 'esbuild'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'

const result=await build({
  entryPoints:['tools/progression.jsx'],outfile:'public/progression.js',
  bundle:true,minify:true,metafile:true,legalComments:'eof',target:'es2020',
  define:{'process.env.NODE_ENV':'"production"'}
})
// Include the notices for every shipped dependency, including transitive modules.
const notices=new Map()
for(const file of Object.keys(result.metafile.inputs)){
  if(!file.includes('node_modules/'))continue
  let dir=dirname(resolve(file))
  while(dir!==dirname(dir)){
    const manifest=dir+'/package.json'
    if(existsSync(manifest)){
      const pkg=JSON.parse(readFileSync(manifest,'utf8'))
      if(pkg.name){
        const name=pkg.name+' '+pkg.version
        const license=['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT','LICENSE.MIT','LICENSE.md.txt','License','license'].map(f=>dir+'/'+f).find(existsSync)
        if(!license)throw new Error('Check license for '+name)
        notices.set(name,readFileSync(license,'utf8').trim().replace(/[ \t]+$/gm,'').replace(/\r\n/g,'\n'))
        break
      }
    }
    dir=dirname(dir)
  }
}
writeFileSync('public/progression-licenses.txt',[...notices.keys()].sort().map(k=>k+'\n\n'+notices.get(k)).join('\n\n-----\n\n')+'\n')
