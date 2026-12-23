// Portable file for offline practice and visual QA, using the same source as Sites.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const source=f=>readFileSync('dist/'+f,'utf8')
const done=new Set(), scripts=[]
function pack(id){
 if(done.has(id))return
 done.add(id)
 let text=source(id+'.js')
 text=text.replace(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/([a-z-]+)\.js['"];?/g,(_,names,key)=>{
  pack(key)
  return 'const {'+names.replace(/\s+as\s+/g,':')+'}=_'+key.replaceAll('-','_')+';'
 })
 const keys=[]
 text=text.replace(/export (const|function|class|let) (\w+)/g,(_,word,name)=>{keys.push(name);return word+' '+name})
 scripts.push('const _'+id.replaceAll('-','_')+'=(()=>{\n'+text+'\nreturn {'+keys.join(',')+'}\n})();')
}
pack('app')
const html=source('index.html').replace('<link rel="stylesheet" href="price.css">',()=>'<style>'+source('price.css')+'</style>').replace('<link rel="stylesheet" href="room.css">',()=>'<style>'+source('room.css')+'</style>').replace('<script type="module" src="app.js"></script>',()=>'<script type="module">\n'+scripts.join('\n')+'\n</script>')
const all=['academy','insight','lens'].reduce((s,k)=>s.replace('<link rel="stylesheet" href="'+k+'.css">',()=>'<style>'+source(k+'.css')+'</style>'),html)
const script='\n'+scripts.join('\n')+'\n'
const hash=createHash('sha256').update(script).digest('base64')
const secured=all.replace("script-src 'self';","script-src 'sha256-"+hash+"';")
writeFileSync(process.argv[2]||'../River-Club.html',secured.replace('</body>',()=>'<template id="icon-notice">'+source('LICENSE-icons.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>'))
