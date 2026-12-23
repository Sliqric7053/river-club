// A small draw-call recorder verifies the controller without requiring a window.
// Sensor/gesture fidelity and real frame times still require a browser.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dealTiming} from '../dist/scene.js'

let run=0
async function harness(t,{supported=true,dpr=3,aniso=0,broken=false}={}){
 let now=1000,serial=0,loads=0,deleted=0,contexts=0
 const pending=new Map(),poses=[],listeners={},buffers=[],turns=[],lifts=[],paper=[]
 const images=[],rasters=[],levels=[],filter=[],lights=[],visibility={}
 const extension={MAX_TEXTURE_MAX_ANISOTROPY_EXT:1,TEXTURE_MAX_ANISOTROPY_EXT:2}
 const gl=new Proxy({
  createTexture:()=>({}),deleteTexture(){deleted++},getProgramParameter:()=>true,
  getUniformLocation:(_,name)=>name,
  getContextAttributes:()=>({antialias:true}),
  getExtension:name=>aniso&&name==='EXT_texture_filter_anisotropic'?extension:null,
  getParameter:()=>aniso,texParameterf:(target,key,value)=>filter.push([key,value]),
  texImage2D(...args){const c=args.at(-1);levels.push([c.width,c.height])},
  uniform4f(k,...args){
   const log={uPose:poses,uTurn:turns,uLift:lifts,uPaper:paper,uLight:lights}[k]
   if(log)log.push(args)
  },
  bufferData(k,data){buffers.push(data)},isContextLost:()=>false,getError:()=>broken?1:0,NO_ERROR:0
 },{get:(o,k)=>k in o?o[k]:()=>{}})
 const canvas={style:{},dataset:{},setAttribute(){},addEventListener(key,fn){listeners[key]=fn},
  getContext(){
   contexts++
   return supported?gl:null
  },
  remove(){this.parentElement=null}
 }
 const stage={clientWidth:390,clientHeight:580,isConnected:true,
  classList:new Set(),append(child){child.parentElement=this}
 }
 stage.classList.remove=stage.classList.delete
 let initial=true
 const doc={hidden:false,addEventListener:(key,handler)=>visibility[key]=handler,createElement(){
  if(initial){initial=false;return canvas}
  return {getContext:()=>({drawImage:(img,...args)=>rasters.push(args)})}
 }}
 const env={
  document:doc,performance:{now:()=>now},devicePixelRatio:dpr,
  requestAnimationFrame(fn){pending.set(++serial,fn);return serial},
  cancelAnimationFrame(id){pending.delete(id)},
  Image:class {set src(url){
   assert.match(url,/^data:image\/svg\+xml/)
   images.push(decodeURIComponent(url.slice(url.indexOf(',')+1)))
   loads++
   queueMicrotask(()=>this.onload())
  }}
 }
 for(const [key,value] of Object.entries(env)){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
 }
 const {mountScene,inspectScene}=await import('../dist/scene.js?test='+(++run))
 const hero=['Qs','Qh'].map((c,i)=>({c,x:155+80*i,y:430,w:95,angle:i?8:-8,hero:true}))
 const board=['9d','4c','2h','6d','Ks'].map((c,i)=>({c,x:67+64*i,y:285,w:56,angle:0,hero:false}))
 return {
  stage,canvas,buffers,poses,pending,listeners,inspectScene,hero,board,turns,lifts,paper,images,rasters,levels,filter,lights,
  stats:()=>({loads,deleted,contexts}),
  visibility(hidden){doc.hidden=hidden;visibility.visibilitychange()},
  async mount(options={}){
   mountScene(stage,{cards:hero,...options})
   await new Promise(resolve=>setImmediate(resolve))
  },
  frame(ms=17){
   now+=ms
   const callbacks=[...pending.values()]
   pending.clear()
   callbacks.forEach(fn=>fn(now))
  }
 }
}

test('No GPU keeps the accessible SVG table visible',async t=>{
 const h=await harness(t,{supported:false})
 await h.mount({start:true})
 assert.equal(h.stage.classList.has('live3d'),false)
 assert.equal(h.pending.size,0)
 assert.equal(h.stats().loads,0)
})

test('Card solids use separate front, reverse, bevel, and shadow geometry. Idle rendering sleeps.',async t=>{
 const h=await harness(t)
 await h.mount({start:true})
 assert.equal(h.stage.classList.has('live3d'),true)
 const [vertices,indices]=h.buffers
 const surfaces=new Set(),rows=new Set()
 for(let i=0;i<vertices.length;i+=7){
  surfaces.add(vertices[i+6])
  if(vertices[i+6]===1)rows.add(vertices[i+1])
 }
 assert.deepEqual(surfaces,new Set([2,0,1,-1]))
 assert.ok(rows.size>=20)
 assert.ok(indices.length%3===0 && Math.max(...indices)<vertices.length/7)
 // Culling must never hide an actual face, or show print through the back.
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=indices.slice(i,i+3).map(v=>v*7)
  const kind=vertices[a+6]
  assert.equal(vertices[b+6],kind)
  assert.equal(vertices[c+6],kind)
  if(kind===0)continue
  const area=(vertices[b]-vertices[a])*(vertices[c+1]-vertices[a+1])-(vertices[c]-vertices[a])*(vertices[b+1]-vertices[a+1])
  assert.equal(Math.sign(area),Math.sign(kind))
 }
 assert.equal(h.canvas.width*h.canvas.height,390*580*9)
 for(let i=0;i<16;i++)h.frame(25)
 assert.equal(h.canvas.dataset.frameMs,'25.0')
 assert.equal(h.canvas.dataset.motionFps,'40.0')
 assert.ok(+h.canvas.dataset.renderScale<2.5)
 for(let i=0;i<24;i++)h.frame(25)
 assert.equal(h.pending.size,0)
 assert.equal(+h.canvas.dataset.renderScale,3)
 assert.deepEqual(h.poses.slice(-2).map(p=>p.slice(0,3)),[[155,430,95],[235,430,95]])
 await h.mount()
 assert.deepEqual(h.stats(),{loads:3,deleted:0,contexts:1})
 assert.equal(h.pending.size,0)
 h.listeners.webglcontextlost({preventDefault(){}})
 assert.equal(h.stage.classList.has('live3d'),false)
 h.listeners.webglcontextrestored()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(h.stage.classList.has('live3d'),true)
})

test('Reduced motion settles immediately and repeated hands evict old GPU textures',async t=>{
 const h=await harness(t)
 for(const rank of '23456789TJQKA'){
  await h.mount({cards:[{...h.hero[0],c:rank+'c'},h.hero[1]],start:true,reduced:true})
  assert.equal(h.pending.size,0)
  assert.equal(h.stage.classList.has('live3d'),true)
 }
 assert.deepEqual(h.stats(),{loads:15,deleted:7,contexts:1})
 const atRest=h.turns.at(-1)
 h.inspectScene(true,1,-1);h.frame()
 assert.equal(h.pending.size,0)
 assert.ok(h.poses.at(-1)[2]>95)
 assert.ok(Math.abs(h.turns.at(-1)[2]-atRest[2])<.06)
})

test('Unscaled artwork, power-of-two mip levels, and optional anisotropy are bounded',async t=>{
 const h=await harness(t,{aniso:16,dpr:4})
 await h.mount({cards:[...h.board,...h.hero]})
 assert.equal(h.stats().loads,8)
 assert.equal(h.canvas.dataset.renderScale,'3.00')
 assert.equal(h.canvas.dataset.antialias,'true')
 for(const src of h.images)assert.match(src,/width="500" height="720"/)
 for(const args of h.rasters)assert.deepEqual(args,[6,152])
 for(const size of h.levels)assert.deepEqual(size,[512,1024])
 assert.equal(h.filter.length,8)
 for(const pair of h.filter)assert.deepEqual(pair,[2,4])
 h.stage.clientWidth=1150;h.stage.clientHeight=870
 await h.mount({cards:[...h.board,...h.hero]})
 assert.ok(h.canvas.width*h.canvas.height<3110000)
 assert.equal(h.stats().loads,8)
})

test('Upload errors dispose unbound textures and leave the vector fallback visible',async t=>{
 const h=await harness(t,{broken:true})
 await h.mount()
 assert.equal(h.stage.classList.has('live3d'),false)
 assert.deepEqual(h.stats(),{loads:3,deleted:3,contexts:1})
 assert.equal(h.pending.size,0)
})

test('The inspection gesture is damped, reversible, clamped and independent of the board',async t=>{
 const h=await harness(t,{dpr:1})
 await h.mount({cards:[...h.board,...h.hero]})
 assert.ok(+h.canvas.dataset.renderScale>1)
 const board=h.poses.slice(-7,-2),flat=h.turns.at(-1)
 h.inspectScene(true,.5,.5);h.frame(80)
 const halfway=h.poses.at(-1)[2]
 h.inspectScene(true,-1,1);h.frame(90)
 assert.ok(halfway>95 && h.poses.at(-1)[2]>halfway)
 assert.ok(h.paper.at(-1)[0]>.05)
 assert.ok(h.lifts.at(-1)[2]>.25)
 h.inspectScene(true,-10,10);h.frame(240)
 assert.ok(Math.abs(h.turns.at(-1)[2]-Math.sin(.056-.46))<1e-6)
 assert.equal(h.pending.size,0)
 assert.deepEqual(h.poses.slice(-7,-2),board)
 h.inspectScene(false);h.frame(80)
 assert.ok(h.poses.at(-1)[2]>95)
 h.inspectScene(true,1,1);h.frame(50)
 assert.ok(h.poses.at(-1)[2]>halfway)
 h.inspectScene(false);h.frame(200)
 assert.equal(h.poses.at(-1)[2],95)
 assert.deepEqual(h.turns.at(-1),flat)
 assert.equal(h.pending.size,0)
})

test('A hand launches face down, flips, lands on its audio cue and settles after interruptions',async t=>{
 const h=await harness(t)
 assert.deepEqual(dealTiming(true,0,false),{delay:50,duration:600,impact:542})
 assert.equal(dealTiming(false,2,true).delay,90)
 await h.mount({start:true})
 h.frame(55)
 assert.equal(h.poses.length,1)
 assert.ok(h.turns[0][3]<-.99)
 h.frame(313)
 assert.ok(Math.abs(h.turns.at(-2)[3])<.001)
 assert.ok(h.lifts.at(-2)[2]>.4)
 await h.mount()
 h.frame(174)
 assert.ok(h.lifts.at(-2)[2]<.001)
 h.frame(230)
 assert.equal(h.pending.size,0)
 await h.mount({start:true})
 assert.equal(h.pending.size,1)
 await h.mount({skip:true})
 assert.equal(h.pending.size,0)
})

test('Highlighted cards lift smoothly and only active animation intervals drive quality',async t=>{
 const h=await harness(t)
 await h.mount()
 await h.mount({cards:[{...h.hero[0],lit:true},{...h.hero[1],dim:true}]})
 h.frame(100)
 assert.equal(h.lights.at(-2)[1],.5)
 assert.equal(h.lights.at(-1)[2],1)
 assert.ok(h.poses.at(-2)[1]<430)
 h.frame(100)
 assert.equal(h.pending.size,0)
 h.frame(10000)
 await h.mount({start:true})
 h.visibility(true);h.frame(30);h.visibility(false)
 for(let i=0;i<20;i++)h.frame(16.7)
 assert.equal(h.canvas.dataset.frameMs,'16.7')
 assert.equal(h.canvas.dataset.worstFrameMs,'100.0')
 assert.equal(h.canvas.dataset.sampleCount,'16')
})
