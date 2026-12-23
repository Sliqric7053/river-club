import fs from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const temp=fs.mkdtempSync(join(tmpdir(),'river-club-'))
const output=join(temp,'local.html')
execFileSync(process.execPath,['bundle.mjs',output])
const html=fs.readFileSync(output,'utf8')
fs.unlinkSync(output)
fs.rmdirSync(temp)
const source=html.split('<script type="module">')[1].split('</script>')[0]
const storage=new Map()
function load(w,h){
 const stage={clientWidth:w,clientHeight:h-270,isConnected:true}
 const room={classList:{toggle(){}},querySelector(){return null}}
 let observers,events={},tasks=[],last=0
 const doc={querySelector(q){return {'#room':room,'.stage':stage,'#modal':modal,'#toast':{}}[q]??null},body:{classList:{toggle(){}}},addEventListener(e,cb){events[e]=cb}}
 const modal={addEventListener(){},showModal(){this.open=true},close(){this.open=false}}
 Object.defineProperty(room,'innerHTML',{get(){return this.text},set(t){this.text=t;stage.dataset={}}})
 const env={document:doc,crypto,matchMedia:()=>({matches:true}),localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},setTimeout(fn){tasks.push([++last,fn]);return last},clearTimeout(i){tasks=tasks.filter(([k])=>k!==i)},ResizeObserver:class {constructor(cb){observers=cb}disconnect(){}observe(n){observers([{target:n}])}}}
 runInNewContext('"use strict";\n'+source,env)
 function click(path){
  const html=modal.open?modal.innerHTML:room.innerHTML+stage.innerHTML
  assert.ok(html.includes('data-do="'+path+'"'),path)
  events.click({target:{closest(){return {dataset:{do:path}}}}})
 }
 function drain(){let i=0;while(tasks.length){assert.ok(++i<60);tasks.shift()[1]()}}
 return {stage,room,modal,drain,click}
}
for(const [w,h] of [[375,812],[390,844],[393,852],[430,932],[768,1024],[1440,900]]){
 test('Single file game, simulated input at '+w+' x '+h,()=>{
  storage.clear()
  const a=load(w,h)
  assert.ok(a.stage.innerHTML.includes('data-card="Qs"'))
  assert.ok(a.stage.innerHTML.includes('width="'+w+'"'))
  a.click('pick:raise');a.click('confirm');a.drain()
  assert.match(a.stage.innerHTML,/data-card="9d"/)
  const b=load(w,h)
  assert.equal(a.stage.innerHTML.replace(/class="land"[^>]*/g,''),b.stage.innerHTML.replace(/class="land"[^>]*/g,''))
  for(const name of ['raise','raise','check']){b.click('pick:'+name);b.click('confirm');b.drain()}
  b.click('review');assert.match(b.modal.innerHTML,/Winning five/);b.click('close')
  b.click('rewind');b.click('branch:1-0');b.click('pick:fold');b.click('confirm')
  b.click('continue');b.drain();b.click('return')
  b.click('modes');b.click('challenges');b.click('drill:12');b.click('aid:show')
  assert.match(b.modal.innerHTML.replace(/<[^>]*>/g,''),/ace kicker/i)
 })
}
