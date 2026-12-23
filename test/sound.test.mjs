import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chipTiming,backTiming,foldTiming} from '../dist/motion.js'
import {dealTiming} from '../dist/scene.js'
import {stackHeights} from '../dist/ceramic.js'

async function setup(t,{mono=false,latency=0}={}){
 const log={created:0,voices:[],samples:[],pan:[],events:{},buzzes:[],lines:[],cancelled:0,gains:[]}
 class Node {
  connect(node){this.output=node}
  disconnect(){delete this.output}
 }
 class Audio {
  constructor(){
   log.created++
   log.ctx=this
   this.currentTime=1
   this.outputLatency=latency
   this.state='running'
   if(mono)this.createStereoPanner=undefined
  }
  async suspend(){this.state='suspended'}
  async resume(){this.state='running'}
  createGain(){
   const gain={}
   log.gains.push(gain)
   return Object.assign(new Node(),{gain})
  }
  createStereoPanner(){
   const pan={
    setValueAtTime(value,start){this.value=value;this.start=start},
    linearRampToValueAtTime(to,end){this.to=to;this.end=end}
   }
   log.pan.push(pan)
   return Object.assign(new Node(),{pan})
  }
  createBuffer(channels,size,hz){
   assert.equal(channels,1)
   const sample=new Float32Array(size)
   log.samples.push(sample)
   return {getChannelData:()=>sample,duration:size/hz}
  }
  createBufferSource(){
   return Object.assign(new Node(),{
    playbackRate:{},
    start(at){this.at=at;log.voices.push(this)},
    stop(){this.stopped=true;this.onended()}
   })
  }
 }
 const globals={
  AudioContext:Audio,
  navigator:{vibrate:n=>log.buzzes.push(n)},
  addEventListener:(event,fn)=>{log.events[event]=fn},
  document:{addEventListener:(event,fn)=>{log.events[event]=fn}},
  speechSynthesis:{
   getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-GB',localService:true}],
   speak:line=>log.lines.push(line),
   cancel:()=>log.cancelled++
  },
  SpeechSynthesisUtterance:class {constructor(text){this.text=text}}
 }
 for(const [key,value] of Object.entries(globals)){
  const saved=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key])
 }
 return {...await import('../dist/sound.js?case='+encodeURIComponent(t.name)),log}
}

test('Sound and haptics are opt-in and independent',async t=>{
 const {cue,log}=await setup(t)
 cue('press',{})
 assert.equal(log.created,0)
 assert.deepEqual(log.buzzes,[])
 cue('press',{haptics:true})
 assert.deepEqual(log.buzzes,[9])
 assert.equal(log.created,0)
 cue('press',{sound:true})
 assert.equal(log.created,1)
 assert.deepEqual(log.buzzes,[9])
 cue('power',{sound:false})
 assert.ok(log.voices.length&&log.voices.every(node=>node.stopped))
})

test('All table sounds synthesize bounded PCM, reuse buffers and stop in the background',async t=>{
 const {cue,log}=await setup(t)
 const enabled={sound:true}
 for(const type of ['tap','cards','flip','lower','chip','payout','finish','fold','deal','press','start','power','settle','opening','showdown']){
  const before=log.voices.length
  cue(type,enabled,1)
  assert.ok(log.voices.length>before,type)
  for(const node of log.voices.slice(before))node.onended()
 }
 assert.equal(log.created,1)
 assert.equal(log.samples.length,10)
 for(const sample of log.samples){
  const peak=sample.reduce((max,n)=>Math.max(max,Math.abs(n)),0)
  assert.ok(peak>.001&&peak<1,peak)
 }
 assert.ok(log.pan.some(p=>p.value===.8))
 assert.ok(log.pan.some(p=>p.value<0))
 assert.equal(log.ctx.state,'suspended')
 cue('chip',enabled)
 assert.equal(log.ctx.state,'running')
 const count=log.voices.length
 document.hidden=true
 log.events.visibilitychange()
 assert.ok(log.voices.at(-1).stopped)
 assert.ok(log.voices.every(node=>!node.output))
 cue('finish',enabled)
 assert.equal(log.voices.length,count)
})

test('Coaching uses an on-device English voice and cancels on mute',async t=>{
 const {cue,speak,log}=await setup(t)
 const enabled={voice:true,sound:true}
 assert.equal(speak('A pair',{sound:true}),false)
 assert.equal(speak('A pair',{voice:true,sound:false}),true)
 assert.equal(speak('A pair',enabled),true)
 assert.equal(log.lines[0].lang,'en-GB')
 cue('power',{sound:false,voice:true})
 assert.equal(log.cancelled,1)
 cue('power',{sound:false,voice:false})
 assert.equal(log.cancelled,2)
 speechSynthesis.getVoices=()=>[{lang:'en-US',localService:false}]
 assert.equal(speak('A pair',enabled),false)
 assert.equal(log.lines.length,2)
})

const onset=voice=>Math.round((voice.at-1)*10000)/10
const times=voices=>voices.filter(v=>v.buffer.duration<1).map(onset)
const tenth=n=>Math.round(n*10)/10
const enabled={sound:true,haptics:true}

test('Deals track each launch, paper flip and surface contact at both speeds',async t=>{
 const {cue,log}=await setup(t)
 for(const fast of [false,true]){
  const before=log.voices.length
  cue('cards',enabled,0,{fast})
  const expected=[]
  for(let i=0;i<3;i++){
   const {delay,duration,impact}=dealTiming(false,i,fast)
   expected.push(delay,delay+.53*duration,impact)
  }
  assert.deepEqual(times(log.voices.slice(before)),expected.map(tenth))
  assert.equal(log.pan[before].value,0)
  assert.ok(log.pan[before].to<0)
  assert.equal(log.pan[before+8].value,0)
 }
 cue('deal',enabled,0,{from:4})
 assert.equal(log.pan.at(-1).value,.48)
 assert.deepEqual(log.buzzes,[])
})

test('Six seats share one dealing order, omitting the hero from back sounds',async t=>{
 const {cue,log}=await setup(t)
 const dealer=2
 cue('opening',enabled,0,{dealer,count:10})
 const expected=[]
 for(let i=0;i<2;i++){
  const {delay,duration,impact}=dealTiming(true,i,false)
  expected.push(delay,delay+.53*duration,impact)
 }
 for(let i=1;i<6;i++)for(let k=0;k<2;k++){
  const {delay,impact}=backTiming(k*6+(i-dealer+5)%6,false)
  expected.push(delay,impact)
 }
 assert.deepEqual(times(log.voices),expected.map(tenth))
 assert.deepEqual(log.buzzes,[])
})

test('Each wager and payout travels in the correct direction with timed stack impacts',async t=>{
 const {cue,log}=await setup(t,{latency:.012})
 const amount=220,delay=160
 for(const fast of [false,true])for(const back of [false,true]){
  const before=log.voices.length
  cue(back?'payout':'chip',enabled,-.58,{fast,delay,amount})
  const {impact,stagger}=chipTiming(back,fast)
  const expected=[delay,delay,...stackHeights(amount).map((_,i)=>delay+impact+i*stagger)]
  assert.deepEqual(times(log.voices.slice(before)),expected.map(n=>tenth(n-12)))
  const slide=log.pan[before+1]
  assert.equal(slide.value,back?0:-.58)
  assert.equal(slide.to,back?-.58:0)
  assert.ok(slide.end>slide.start)
  cue('clear',enabled)
 }
 assert.deepEqual(log.buzzes,[])
})

test('Folding, inspecting cards and releasing follow visual timing',async t=>{
 const {cue,log}=await setup(t)
 cue('fold',enabled,.4,{fast:true})
 cue('flip',enabled)
 cue('lower',enabled)
 cue('showdown',enabled,.7,{delay:480})
 const {impact,stagger}=foldTiming(true)
 assert.deepEqual(times(log.voices),[0,tenth(impact),tenth(impact+stagger),80,160,480])
 assert.deepEqual(log.buzzes,[5])
})

test('Reduced motion removes travel, skip suppresses cues, clear cancels delayed contacts',async t=>{
 const {cue,log}=await setup(t)
 for(const type of ['cards','chip','fold','payout','deal','opening']){
  cue(type,enabled,0,{skip:true})
  assert.equal(log.created,0)
 }
 for(const type of ['cards','chip','fold','payout','deal','opening']){
  cue(type,enabled,0,{amount:220,reduced:true,count:10,delay:345})
 }
 assert.deepEqual(times(log.voices),[0,0,0,0,0,0])
 cue('payout',enabled,.5,{delay:620,amount:220})
 assert.ok(log.voices.at(-1).at>1.62)
 cue('clear',enabled)
 assert.ok(log.voices.every(v=>v.stopped&&!v.output))
 assert.equal(log.ctx.state,'suspended')
 cue('press',enabled)
 assert.equal(log.ctx.state,'running')
 assert.equal(log.created,1)
})

test('The shared room stays bounded under load, ducks for speech and ends on pagehide',async t=>{
 const {cue,speak,log}=await setup(t)
 const prefs={sound:true,voice:true}
 for(let i=0;i<60;i++)cue('payout',prefs,.56,{amount:220})
 assert.equal(log.voices.length,32)
 assert.equal(log.voices.filter(v=>v.buffer.duration>1).length,1)
 const bus=log.gains[0],normal=bus.value
 assert.ok(speak('Three of a kind',prefs))
 assert.ok(bus.value<normal)
 log.lines[0].onend()
 assert.equal(bus.value,normal)
 assert.ok(speak('Four of a kind',prefs))
 log.events.pagehide()
 assert.equal(log.cancelled,1)
 assert.equal(log.ctx.state,'suspended')
 assert.ok(log.voices.every(v=>v.stopped&&!v.output))
})

test('Mono-only, unactivated and vibration-restricted browsers degrade gracefully',async t=>{
 const {cue,log}=await setup(t,{mono:true})
 navigator.userActivation={hasBeenActive:false}
 cue('deal',enabled)
 assert.equal(log.created,0)
 navigator.userActivation.hasBeenActive=true
 navigator.vibrate=()=>{throw new Error('device does not support haptics')}
 cue('power',enabled)
 cue('tap',enabled)
 assert.ok(log.voices.length>=3)
 assert.equal(log.pan.length,0)
 assert.ok(log.voices.every(v=>v.output))
 cue('clear',enabled)
 assert.ok(log.voices.every(v=>v.stopped))
})
