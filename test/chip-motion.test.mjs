import test from 'node:test'
import assert from 'node:assert/strict'
import {transfer,previewTransfer,cancelTransfers,chipTiming,backTiming,foldTiming,dealBacks,muck} from '../dist/motion.js'

// Record the actual Web Animation keyframes, SVG transforms and lifecycle.
// Browser compositing and frame pacing are intentionally outside this test.
function stage(t,total=308,paid=false){
 const tracks=[],sprites=[],holds=[]
 class Node{
  style={}
  setAttribute(){}
  firstElementChild={style:{}}
  remove(){this.removed=true}
  animate(frames,options){
   const track={frames,options,layer:this.layer,cancel(){this.oncancel?.()}}
   tracks.push(track)
   return track
  }
  querySelectorAll(selector){
   if(selector!=='.column')return []
   const columns=this.innerHTML.matchAll(/class="column" data-value="\d+" data-count="(\d+)" transform="translate\((-?\d+) (-?\d+)\)"/g)
   return Array.from(columns,([,count,x,y])=>({
    dataset:{count},transform:{baseVal:{getItem:()=>({matrix:{e:+x,f:+y}})}},
    querySelector:layer=>Object.assign(new Node(),{layer})
   }))
  }
 }
 const rack=Object.assign(new Node(),{
  dataset:{amount:String(total)},layer:'rack',
  getScreenCTM:()=>({e:155,f:220,a:.9,b:0,d:.9}),
  getAttribute:()=>'',parentNode:{append:n=>holds.push(n)},
  closest:()=>paid?{}:null
 })
 const bank={querySelector:()=>rack}
 const player=(left,top)=>({getBoundingClientRect:()=>({width:76,height:100,left,top})})
 const targets={'.me':player(155,450),'.seat1':player(20,50),'.seat2':player(260,50),'.stage .bank':bank,'.stage':player(0,0)}
 const doc={
  querySelector:q=>targets[q],createElement:()=>new Node(),createElementNS:()=>new Node(),
  body:{append:n=>sprites.push(n)}
 }
 for(const [key,value] of Object.entries({Element:Node,document:doc})){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
 }
 t.after(cancelTransfers)
 return {tracks,sprites,holds,rack,bank,Node,by:name=>tracks.filter(t=>t.layer===name)}
}
function position(frame){
 return frame.transform.match(/translate\(([^p]+)px,([^p]+)px\)/).slice(1).map(Number)
}
const almost=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)
test('Wagers keep prior pot until impact, cast a grounded shadow, flare, rebound and settle',t=>{
 const {tracks,sprites,holds,by}=stage(t)
 transfer(1,88)
 const timing=chipTiming()
 assert.equal(sprites.length,1)
 assert.match(holds[0].innerHTML,/data-amount="220"/)
 assert.equal(by('rack')[0].options.delay,timing.impact)
 assert.equal(by('.slide').length,3)
 for(const [j,{frames,options}] of by('.slide').entries()){
  const contact=frames.findIndex(f=>Math.abs(f.offset*options.duration-timing.impact)<1e-5)
  assert.ok(contact>0)
  assert.equal(options.delay,j*timing.stagger)
  const shade=by('.shade')[j].frames,glaze=by('.glaze')[j].frames
  assert.ok(position(frames[5])[1]<position(shade[5])[1])
  almost(position(frames[contact])[1],position(shade[contact])[1])
  assert.ok(position(frames[contact+1])[1]<position(shade[contact+1])[1])
  assert.ok(glaze[5].opacity>glaze[0].opacity)
  assert.ok(by('.cap')[j].frames[contact+1].transform!==by('.cap')[j].frames[contact].transform)
  assert.deepEqual(position(frames.at(-1)),[0,0])
  assert.equal(frames.at(-1).opacity,0)
 }
 for(const item of tracks)item.onfinish?.()
 assert.ok(sprites[0].removed&&holds[0].removed)
})
test('Concurrent split awards diverge toward their own seats while preserving the odd chip',t=>{
 const {sprites,by,rack}=stage(t,201,true)
 transfer(1,101,true)
 transfer(2,100,true)
 assert.equal(rack.style.visibility,'hidden')
 assert.equal(sprites.length,2)
 assert.match(sprites[0].innerHTML,/data-amount="101"/)
 assert.match(sprites[1].innerHTML,/data-amount="100"/)
 const slides=by('.slide')
 assert.ok(position(slides.at(0).frames.at(-1))[0]<0)
 assert.ok(position(slides.at(-1).frames.at(-1))[0]>0)
 cancelTransfers()
 assert.ok(sprites.every(n=>n.removed))
})
test('A short call and refund can coexist without hiding the contested pot',t=>{
 const {sprites,rack,holds}=stage(t,200)
 transfer(1,100)
 transfer(2,100,true)
 assert.match(holds[0].innerHTML,/data-amount="100"/)
 assert.ok(sprites.length===2&&!rack.style.visibility)
 cancelTransfers()
 assert.ok(sprites.every(n=>n.removed)&&holds[0].removed)
})
test('Preview anchors accept viewport points, reject fractional transfers and interrupt cleanly',t=>{
 const {sprites,bank,by,holds}=stage(t,594)
 for(const v of [0,1.5,-1,Infinity])previewTransfer(v,{x:180,y:431},bank,true)
 assert.equal(sprites.length,0)
 previewTransfer(198,{x:180,y:431},bank,true)
 assert.match(sprites[0].innerHTML,/data-amount="198"/)
 assert.match(holds[0].innerHTML,/data-amount="396"/)
 assert.equal(by('rack')[0].options.delay,chipTiming(false,true).impact)
 cancelTransfers()
 assert.ok(sprites[0].removed&&holds[0].removed)
})
test('Card arrivals and muck share impact times with the sound engine',t=>{
 const {tracks,Node}=stage(t)
 const card=Object.assign(new Node(),{dataset:{order:7},getScreenCTM:()=>({a:1,d:1,e:243,f:151})})
 const node={querySelectorAll:()=>[card],getBoundingClientRect:()=>({left:0,top:0})}
 for(const fast of [false,true]){
  const index=tracks.length
  dealBacks(node,{x:50,y:83},fast)
  muck(2,fast)
  for(const [j,time] of [backTiming(7,fast),foldTiming(fast)].entries()){
   const {options,frames}=tracks[index+j]
   assert.equal(options.duration,time.duration)
   almost(frames.at(-2).offset*options.duration+options.delay,time.impact)
  }
  assert.equal(tracks[index+2].options.delay,foldTiming(fast).stagger)
 }
})
