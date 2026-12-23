import {stackHeights} from './ceramic.js'
import {chipTiming,foldTiming,backTiming} from './motion.js'
import {dealTiming} from './scene.js'

// Render a small bank of mono strokes once. Web Audio schedules, pans and
// mixes them, including the space between impacts, without per-frame JS.
const seconds={room:5.8,slide:.3,flip:.12,land:.1,chip:.13,stack:.16,sweep:.31,press:.1,tap:.12,light:.48}
let ctx,bus,narration,listening=false,sleeping=false,room=null
const samples=new Map(),voices=new Set()

function sample(kind){
 if(samples.has(kind))return samples.get(kind)
 const hz=kind==='room'?12000:24000
 const buffer=ctx.createBuffer(1,Math.ceil(hz*seconds[kind]),hz)
 const pcm=buffer.getChannelData(0)
 // Difference of two low passes gives each material its own band of noise.
 function rub(start,duration,level,low,high,attack){
  let a=0,b=0
  for(let i=0,k=Math.floor(start*hz);i<duration*hz&&k<pcm.length;i++,k++){
   const x=Math.random()*2-1,t=i/(duration*hz)
   a+=low*(x-a)
   b+=high*(x-b)
   pcm[k]+=level*(b-a)*Math.min(t/attack,(1-t)/(1-attack))
  }
 }
 function ring(start,pitch,level,decay,bend=0){
  const step=Math.PI*2*pitch/hz
  for(let i=0,k=Math.floor(start*hz);k<pcm.length&&i<decay*hz*7;i++,k++){
   const t=i/hz
   pcm[k]+=Math.sin(step*i*(1+bend*t))*level*Math.min(t/.0007,1)*Math.exp(-t/decay)
  }
 }
 function ceramic(at,power,rate){
  // Glazed edge, two inharmonic modes and a shorter, brighter overtone.
  rub(at,.014,.21*power,.25,.94,.06)
  ring(at,1520*rate,.205*power,.015)
  ring(at,3297*rate,.149*power,.011)
  ring(at+.001,5090*rate,.064*power,.008)
 }
 switch(kind){
 case 'slide':
  // The leading edge leaves the deck, then a soft hiss tapers across velvet.
  rub(0,.026,.26,.25,.86,.09)
  rub(.006,.286,.39,.033,.31,.29)
  rub(.056,.157,.093,.37,.93,.36)
  rub(.164,.084,.085,.09,.63,.24)
  break
 case 'flip':
  // A paper snap followed by a much lighter recoil.
  rub(0,.042,.38,.17,.91,.08)
  ring(0,610,.18,.015,-4)
  ring(.002,1320,.092,.008,-3)
  rub(.022,.086,.32,.045,.58,.21)
  ring(.033,346,.106,.014,-2)
  break
 case 'land':
  rub(0,.051,.48,.06,.52,.06)
  ring(0,193,.225,.012,-3)
  rub(.012,.049,.17,.25,.82,.09)
  break
 case 'chip':
  ceramic(0,1,1)
  ring(.002,410,.13,.012,-1)
  break
 case 'stack':
  ceramic(0,.88,.92)
  ring(0,217,.227,.018,-2)
  ceramic(.014,.56,1.08)
  ceramic(.036,.32,1.14)
  ceramic(.063,.15,.98)
  break
 case 'sweep':
  rub(0,.301,.51,.026,.17,.38)
  rub(.02,.22,.11,.08,.51,.46)
  ceramic(.04,.31,.84)
  ceramic(.091,.24,1.03)
  ceramic(.16,.18,.91)
  break
 case 'press':
  rub(0,.016,.24,.14,.92,.08)
  ring(0,268,.29,.012,-3)
  ring(.001,1780,.105,.006)
  rub(.032,.024,.185,.16,.86,.07)
  ring(.033,628,.147,.008,1.6)
  ring(.034,1231,.065,.005)
  break
 case 'tap':
  ring(0,746,.117,.017,1.8)
  ring(.004,1492,.052,.012)
  ring(.023,1119,.04,.011)
  break
 case 'light':
  ring(0,330,.155,.066)
  ring(.003,664,.07,.042)
  ring(.011,1320,.025,.048)
  break
 case 'room':
  // Air and distant, diffuse movement, fading into silence when idle.
  rub(0,5.8,.048,.013,.105,.21)
  rub(.7,3.8,.021,.041,.219,.52)
  rub(1.63,.69,.012,.09,.4,.32)
  rub(3.21,1.05,.014,.038,.24,.54)
  break
 }
 samples.set(kind,buffer)
 return buffer
}

function mix(){
 if(!bus)return
 const gain=bus.gain,level=narration ? .27 : .62
 if(gain.setTargetAtTime)gain.setTargetAtTime(level,ctx.currentTime,.018)
 else gain.value=level
}
function quiet(){
 if(!narration)return
 narration=null
 mix()
 globalThis.speechSynthesis?.cancel()
}
function silence(stopVoice=true){
 if(stopVoice)quiet()
 for(const source of voices){
  try{source.stop()}catch{/* A finished source can already be stopped. */}
  source.onended?.()
 }
}
function watchPage(){
 if(listening)return
 listening=true
 globalThis.document?.addEventListener('visibilitychange',()=>{
  if(document.hidden)silence()
 })
 globalThis.addEventListener?.('pagehide',silence)
}

function startAudio(){
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
 if(!Audio||globalThis.navigator?.userActivation?.hasBeenActive===false)return false
 watchPage()
 if(!ctx||ctx.state==='closed'){
  ctx=new Audio({latencyHint:'interactive'})
  bus=ctx.createGain()
  bus.gain.value=narration ? .27 : .62
  bus.connect(ctx.destination)
 }
 if(sleeping||ctx.state!=='running'){
  sleeping=false
  ctx.resume()?.catch(()=>{if(ctx.state!=='running')silence()})
 }
 return true
}

function play(kind,at,level,rate=1,from=0,to=from){
 // Enough for six seats being dealt, with a hard limit on overlapping cues.
 if(voices.size>=32)return
 const buffer=sample(kind)
 const source=ctx.createBufferSource(),gain=ctx.createGain()
 const stereo=ctx.createStereoPanner?.()
 source.buffer=buffer
 source.playbackRate.value=rate
 gain.gain.value=level
 source.connect(gain)
 if(stereo){
  const limit=x=>Math.max(-.8,Math.min(.8,x))
  const p=stereo.pan
  p.value=limit(from)
  if(from!==to&&p.setValueAtTime&&p.linearRampToValueAtTime){
   p.setValueAtTime(limit(from),at)
   p.linearRampToValueAtTime(limit(to),at+seconds[kind]*.95/rate)
  }
  gain.connect(stereo)
  stereo.connect(bus)
 }else gain.connect(bus)
 source.onended=()=>{
  source.onended=null
  source.disconnect()
  gain.disconnect()
  stereo?.disconnect()
  voices.delete(source)
  if(room===source)room=null
  if(!voices.size&&ctx.state==='running'){
   sleeping=true
   ctx.suspend()?.catch(()=>{})
  }
 }
 source.start(at)
 voices.add(source)
 return source
}

// Motion timings are milliseconds. Use a single audio clock per visual
// event so startup cost and optional rate variation never move later impacts.
export function cue(type,prefs={},pan=0,options={}){
 if(globalThis.document?.hidden)return
 const {fast=!!prefs.fast,reduced=!!prefs.slow,skip=false,amount,delay=0,count=0,dealer=0,at}=options
 if(prefs.haptics&&!skip){
  // Local gestures only. Automatic deals and opponents never buzz.
  const pulse=type==='press'?9:type==='power'?[8,28,5]:type==='flip'?5:0
  try{if(pulse)globalThis.navigator?.vibrate?.(pulse)}catch{/* Restricted device. */}
 }
 try{
  if(!prefs.sound||type==='clear'){silence(type==='clear'||!prefs.voice);return}
  if(!prefs.voice)quiet()
  if(skip||!startAudio())return
  const now=ctx.currentTime
  const latency=Math.min(.12,(ctx.outputLatency||0)+(ctx.baseLatency||0))
  const elapsed=Number.isFinite(at)?Math.max(0,performance.now()-at):0
  const anchor=now+((reduced?0:delay)-elapsed)/1000-latency
  const playAt=(kind,ms,...args)=>play(kind,Math.max(now,anchor+ms/1000),...args)
  const speed=.965+.07*Math.random()

  const n=Math.min(6,1+Math.floor(count/2))
  const seatPan=i=>i?(i/n-.5)*1.6:0
  const origin=n>1?seatPan(dealer):0
  function deal(hero,index,side){
   const t=dealTiming(hero,index,fast)
   playAt('slide',t.delay,.75,300/(t.duration*.60),origin,side)
   playAt('flip',t.delay+t.duration*.53,.66,speed+.027*index,side)
   playAt('land',t.impact,.68,speed-.022*index,side)
  }
  switch(type){
  case 'opening':case 'cards':case 'deal':{
   if(reduced){playAt('land',0,.76,speed,pan);break}
   const hero=type==='opening',total=hero?2:type==='cards'?3:1
   const first=options.from??(type==='deal'?3:0)
   for(let i=0;i<total;i++)deal(hero,i,hero?i*.28-.14:(first+i-2)*.24)
   if(hero){
    for(let i=1;i<n;i++)for(let k=0;k<2;k++){
     const side=seatPan(i)
     const t=backTiming(k*n+(i-dealer+n-1)%n,fast)
     playAt('slide',t.delay,.25,300/(t.impact-t.delay),origin,side)
     playAt('land',t.impact,.36,.91+i*.03+k*.02,side)
    }
   }
   break
  }
  case 'fold':{
   if(reduced){playAt('land',0,.55,.88,pan);break}
   const t=foldTiming(fast)
   playAt('slide',t.delay,.96,300/(t.impact-t.delay),pan,0)
   playAt('land',t.impact,.52,.82,-.04)
   playAt('land',t.impact+t.stagger,.34,.89,.04)
   break
  }
  case 'showdown':case 'flip':
   playAt('flip',reduced?0:type==='flip'?80:0,.83,speed,pan)
   break
  case 'lower':
   playAt('land',reduced?0:160,.59,.92,pan)
   break
  case 'chip':case 'payout':{
   const back=type==='payout',from=back?0:pan,to=back?pan:0
   if(reduced){playAt('stack',0,.71,speed,to);break}
   const t=chipTiming(back,fast)
   const stacks=Number.isSafeInteger(amount)&&amount>0?stackHeights(amount):[2]
   playAt('chip',t.delay,.61,speed,from)
   const stroke=back?'sweep':'slide'
   playAt(stroke,t.delay,back ? .77 : .52,seconds[stroke]*1000/(t.impact-t.delay),from,to)
   stacks.forEach((size,i)=>{
    const side=to+(i-(stacks.length-1)/2)*.057
    playAt(size>1?'stack':'chip',t.impact+i*t.stagger,.83/(1+.24*i),speed*(1+.045*i),side)
   })
   break
  }
  case 'settle':playAt('stack',0,.75,speed,pan);break
  case 'finish':
   // Identical, restrained resolution regardless of the result.
   playAt('light',0,.8)
   playAt('light',9,.42,1.5)
   break
  case 'power':case 'start':playAt('press',0,.92);playAt('light',55,.66,1.2);break
  case 'press':playAt('press',0,.92,speed);break
  case 'tap':playAt('tap',0,1,1,pan);break
  }
  if(!room)room=play('room',now,1,1,-.28,.28)
 }catch{/* Web Audio is optional on restricted browsers. */}
}

export function speak(text,prefs={}){
 try{
  quiet()
  if(!prefs.voice||!text||globalThis.document?.hidden)return false
  const synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance
  if(!synth||!Utterance)return false
  // Keep the private table on device. Never queue a network voice.
  const voice=synth.getVoices().find(v=>v.localService&&/^en\b/i.test(v.lang))
  if(!voice)return false
  watchPage()
  const line=new Utterance(text)
  line.voice=voice
  line.lang=voice.lang
  line.rate=Number.isFinite(prefs.speechRate)?Math.min(1.4,Math.max(.8,prefs.speechRate)):.97
  line.onend=line.onerror=()=>{
   if(narration===line){narration=null;mix()}
  }
  narration=line
  mix()
  synth.speak(line)
  return true
 }catch{narration=null;mix();return false}
}
