import {test} from 'node:test'
import assert from 'node:assert/strict'

async function setup(t,{available=true,surface='browser',other=false,denied=false,audio=true}={}){
 const log={starts:0,requests:[],stops:0,downloads:[],open:false},events={},frames=new Map()
 let id=0,now=0
 class Element{
  setAttribute(name,value){this[name]=value}
  removeAttribute(name){delete this[name]}
  querySelector(name){return this[name]??=new Element()}
  showModal(){this.open=true}
  close(){this.open=false}
  click(){log.downloads.push(this.download)}
 }
 const document={
  createElement:()=>new Element(),
  body:{append:(dialog,stop)=>Object.assign(log,{dialog,stop})},
  addEventListener:(name,fn)=>{events[name]=fn}
 }
 const video={
  getSettings:()=>({displaySurface:surface}),
  getCaptureHandle:()=>({handle:other?'another tab':log.handle}),
  stop:()=>log.stops++
 }
 const mediaDevices={
  setCaptureHandleConfig:config=>{log.handle=config.handle},
  async getDisplayMedia(options){
   log.requests.push(options)
   if(denied)throw new DOMException('Permission denied','NotAllowedError')
   return {getTracks:()=>[video],getVideoTracks:()=>[video],getAudioTracks:()=>audio?[{}]:[]}
  }
 }
 class Recorder{
  static isTypeSupported(type){return type.startsWith('video/webm')}
  constructor(stream,opts){log.recorder=this;this.mimeType=opts.mimeType}
  start(){this.state='recording'}
  stop(){
   this.state='inactive'
   queueMicrotask(()=>{
    this.ondataavailable({data:new Blob(['last frame'])})
    this.onstop()
   })
  }
 }
 const globals={
  navigator:{mediaDevices:available?mediaDevices:undefined},MediaRecorder:Recorder,document,
  addEventListener:(name,fn)=>{events[name]=fn},innerWidth:390,innerHeight:844,
  requestAnimationFrame:fn=>{frames.set(++id,fn);return id},
  cancelAnimationFrame:n=>frames.delete(n),performance:{now:()=>now}
 }
 for(const [key,value] of Object.entries(globals)){
  const saved=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key])
 }
 const {studio,measure}=await import('../dist/studio.js?test='+encodeURIComponent(t.name))
 measure()
 assert.equal(frames.size,0)
 studio(sound=>{log.starts++;log.sound=sound})
 assert.equal(log.requests.length,0)
 assert.equal(log.starts,0)
 const tick=ms=>{
  now+=ms
  const queue=Array.from(frames.values())
  frames.clear()
  queue.forEach(fn=>fn(now))
 }
 t.after(()=>events.pagehide())
 const {dialog,stop}=log
 return {log,events,video,dialog,stop,measure,tick,frames,
  record:dialog['.primary'],play:dialog['.secondary'],stats:dialog['.studioStats'],status:dialog['.studioStatus']}
}

test('Studio requests a tab only after consent and downloads the final recorder data',async t=>{
 const {log,record,events,dialog,stop,status}=await setup(t)
 dialog.input.checked=true
 await record.onclick()
 const [options]=log.requests
 assert.equal(options.video.displaySurface,'browser')
 assert.equal(options.preferCurrentTab,true)
 assert.equal(options.systemAudio,'exclude')
 assert.equal(options.surfaceSwitching,'exclude')
 assert.equal(options.monitorTypeSurfaces,'exclude')
 assert.equal(options.audio,true)
 assert.equal(log.starts,1)
 assert.equal(log.sound,true)
 assert.equal(stop.hidden,false)
 assert.equal(dialog.open,false)
 events.keydown({code:'KeyS',shiftKey:true,preventDefault(){}})
 await Promise.resolve()
 assert.equal(dialog.open,true)
 assert.equal(log.stops,1)
 assert.equal(log.handle,undefined)
 assert.deepEqual(log.downloads,['River-Club-3-Gameplay.webm'])
 assert.match(status.textContent,/audio included/)
 assert.match(dialog.a.href,/^blob:/)
})

for(const [name,opts,error] of [
 ['a screen',{surface:'monitor'},/Only a browser tab/],
 ['another tab',{other:true},/Could not verify/],
 ['a denied chooser',{denied:true},/NotAllowedError.*Permission denied/]
])test('Studio refuses '+name+' and still permits unrecorded play',async t=>{
 const {log,record,play,status}=await setup(t,opts)
 await record.onclick()
 assert.match(status.textContent,error)
 assert.equal(log.starts,0)
 assert.equal(log.stops,opts.denied?0:1)
 assert.equal(log.handle,undefined)
 play.onclick()
 assert.equal(log.starts,1)
 assert.equal(log.sound,false)
 assert.equal(log.requests.length,1)
 assert.deepEqual(log.downloads,[])
})

test('Recording ends when sharing stops, including video-only sessions',async t=>{
 const {log,record,video,stop,status}=await setup(t,{audio:false})
 await record.onclick()
 video.onended()
 await Promise.resolve()
 assert.equal(stop.hidden,true)
 assert.match(status.textContent,/video only/)
 assert.equal(log.downloads.length,1)
})

test('Motion sampling merges overlapping windows, ends on hide and excludes idle time',async t=>{
 const {log,record,play,measure,tick,frames,stop,events,stats}=await setup(t,{available:false})
 assert.equal(record.disabled,true)
 play.onclick()
 measure(60)
 tick(10)
 tick(20)
 measure(45)
 assert.equal(frames.size,1)
 tick(20)
 tick(20)
 tick(20)
 assert.equal(frames.size,0)
 tick(5000)
 measure(80)
 tick(10)
 tick(20)
 document.hidden=true
 events.visibilitychange()
 assert.equal(frames.size,0)
 document.hidden=false
 stop.onclick()
 assert.match(stats.textContent,/50.0 fps average.*20.0 ms median.*20.0 ms p95.*5 frame intervals.*390 × 844/)
 assert.match(stats.textContent,/next frame callback took 20.0 ms at p95 across 3 events/)
 assert.equal(log.requests.length,0)
 play.onclick()
 stop.onclick()
 assert.match(stats.textContent,/No frame intervals/)
 assert.equal(log.starts,2)
})
