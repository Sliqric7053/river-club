import test from 'node:test'
import assert from 'node:assert/strict'
import {talkPanel,handleTalk,afterTalk,stopTalk} from '../dist/talk.js'
import {initial,begin} from '../dist/session.js'
import {view} from '../dist/engine.js'
import {initMemory} from '../dist/memory.js'
import {exercise} from '../dist/course.js'

function setup(t,globals={}){
 const original=Object.getOwnPropertyDescriptors(globalThis)
 for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,configurable:true})
 t.after(()=>{
  stopTalk()
  for(const key of Object.keys(globals)){
   if(original[key])Object.defineProperty(globalThis,key,original[key])
   else delete globalThis[key]
  }
 })
 const data=initial()
 begin(data,'guided',4)
 const s=data.session
 const calls=[],notes=[]
 const ctx={ui:{},s,data,m:initMemory(),view:view(s.g,0),key:'suit',tool:obj=>calls.push(obj),save(){},reason:text=>notes.push(text)}
 ctx.refresh=()=>{talkPanel(ctx);afterTalk(ctx)}
 ctx.refresh()
 return {ctx,calls,notes,click:key=>handleTalk(ctx,key),html:()=>talkPanel(ctx),draft:v=>ctx.ui.talk.draft=v}
}

test('Chat markup escapes input and generated text, keeps transcript disposable and explains fallback',async t=>{
 const {ctx,click,html,draft,notes}=setup(t)
 assert.match(html(),/Built-in guide · No AI/)
 const saved=JSON.stringify(ctx.data)
 const payload='"><img src=x onerror=alert(1)>'
 draft(payload)
 assert.doesNotMatch(html(),/<img /)
 click('reason')
 assert.deepEqual(notes,[payload])
 draft('What is a suit?')
 await click('send')
 assert.equal(ctx.ui.talk.history.length,2)
 ctx.ui.talk.history.at(-1).text=payload
 assert.doesNotMatch(html(),/<img /)
 assert.equal(JSON.stringify(ctx.data),saved)
 await click('options')
 assert.match(html(),/Local English dictation is unavailable/)
 assert.match(html(),/cannot run on-device AI/)
 click('clear')
 assert.deepEqual(ctx.ui.talk.history,[])
})

test('The answer keeps programmatic focus and a polite reading region separate from the editable question',async t=>{
 const focus=[]
 const field={value:'What is a suit?',focus:opts=>focus.push(['field',opts])}
 const destination={focus:opts=>focus.push(['reply',opts])}
 const document={hidden:false,querySelector:selector=>selector==='#rcAsk'?field:selector==='#rcReply'?destination:null}
 const {click,html}=setup(t,{document})
 await click('send')
 assert.match(html(),/<div class="rcAnswer" aria-live="polite">[\s\S]*<p id="rcReply" tabindex="-1">/)
 assert.match(html(),/<input id="rcAsk"[^>]+type="text"[^>]+aria-label="Ask the coach"/)
 assert.doesNotMatch(html(),/<p id="rcReply"[^>]*(?:contenteditable|role="textbox")/)
 assert.deepEqual(focus,[['reply',{preventScroll:true}]])
})

test('Closing, cancelling or changing the available cards invalidates pending responses and context',async t=>{
 const {ctx,click,draft,calls}=setup(t)
 draft('What is a straight?')
 const pending=click('send')
 stopTalk()
 await pending
 assert.equal(ctx.ui.talk.history.length,0)
 ctx.refresh()
 draft('What is a flush?')
 await click('send')
 assert.equal(ctx.ui.talk.history.at(-1).source,'guide')
 assert.equal(calls.length,0)
 ctx.view.board=['7s','8c','9h']
 ctx.refresh()
 assert.equal(ctx.ui.talk.history.length,0)
})

test('Only explicit tool confirmation opens a lesson and it preserves same-hand followups',async t=>{
 const {ctx,click,html,draft,calls}=setup(t)
 draft('Show me a flush')
 await click('send')
 assert.equal(calls.length,0)
 assert.match(html(),/talk:go/)
 click('go')
 assert.equal(calls.length,1)
 stopTalk()
 ctx.q=exercise('flush',0)
 ctx.refresh()
 assert.match(html(),/rcExamples/)
 assert.equal(ctx.ui.talk.history.length,2)
})

test('Input never starts on panel mount or setup. Dictation is local, one-shot, editable, and cancelled on exit',async t=>{
 const starts=[],aborts=[],installs=[]
 class SpeechRecognition{
  get processLocally(){return this.local}
  set processLocally(v){this.local=v}
  static available(opts){assert.deepEqual(opts,{langs:['en-US'],processLocally:true});return 'downloadable'}
  static install(opts){installs.push(opts);return true}
  start(){starts.push(this);this.onstart()}
  stop(){this.onend()}
  abort(){aborts.push(this)}
 }
 const {ctx,click,html}=setup(t,{SpeechRecognition})
 await click('options')
 assert.equal(starts.length,0)
 assert.equal(installs.length,0)
 await click('install')
 assert.equal(starts.length,0)
 assert.equal(installs.length,1)
 click('mic')
 assert.match(html(),/data-phase="Listening"/)
 assert.equal(starts[0].processLocally,true)
 assert.equal(starts[0].continuous,false)
 starts[0].onresult({results:[[{transcript:'Why would I call?'}]]})
 click('mic')
 assert.equal(ctx.ui.talk.draft,'Why would I call?')
 assert.equal(ctx.ui.talk.history.length,0)
 click('mic')
 starts[1].onerror({error:'not-allowed'})
 assert.match(html(),/denied/)
 click('mic')
 stopTalk()
 assert.ok(aborts.includes(starts[2]))
 starts[2].onresult({results:[[{transcript:'Late event'}]]})
 assert.equal(ctx.ui.talk.draft,'Why would I call?')
})

test('No fallback to a remote recognition service even when a vendor API is present',async t=>{
 let starts=0
 class RemoteOnly{start(){starts++}}
 const {click,html}=setup(t,{webkitSpeechRecognition:RemoteOnly})
 await click('options')
 assert.match(html(),/dictation is unavailable/)
 await click('mic')
 assert.equal(starts,0)
})

test('Voice speed, stopping, repeating and game sound are independent. Remote voices are skipped.',async t=>{
 const spoken=[]
 let cancels=0
 class SpeechSynthesisUtterance{constructor(text){this.text=text}}
 const voices=[{localService:false,lang:'en-US'},{localService:true,lang:'en-GB'}]
 const speechSynthesis={getVoices:()=>voices,speak:u=>spoken.push(u),cancel:()=>cancels++}
 const {ctx,click,html,draft}=setup(t,{speechSynthesis,SpeechSynthesisUtterance})
 Object.assign(ctx.data.prefs,{sound:false,voice:false})
 await click('options')
 click('voice')
 click('rate2')
 await click('options')
 draft('What is a suit?')
 await click('send')
 assert.equal(spoken[0].voice,voices[1])
 assert.equal(spoken[0].rate,1.2)
 assert.equal(ctx.data.prefs.sound,false)
 assert.match(html(),/data-phase="Speaking"/)
 click('stop')
 assert.equal(cancels,1)
 click('repeat')
 assert.equal(spoken.length,2)
 click('voice')
 assert.equal(cancels,2)
 assert.equal(ctx.data.prefs.voice,false)
 voices.pop()
 click('repeat')
 assert.equal(spoken.length,2)
 assert.match(html(),/No local English voice/)
})

test('Visible challenge and hypothetical chip state follow the active example, including a changed pot',t=>{
 const {ctx,html}=setup(t)
 ctx.q=exercise('pot',0)
 ctx.refresh()
 assert.match(html(),/Big blind 10/)
 assert.match(html(),/Small blind 5/)
 ctx.changed=true
 ctx.refresh()
 assert.match(html(),/Pot 15/)
 assert.doesNotMatch(html(),/Big blind 10/)
 ctx.changed=false
 ctx.q=exercise('suit',0)
 ctx.refresh()
 assert.match(html(),/card (?:red )?lit/)
})

test('Model discovery never enables or downloads without a separate gesture',async t=>{
 let checked=0,created=0
 const LanguageModel={
  availability:async()=>{checked++;return 'downloadable'},
  create:async()=>{created++;throw Error('Unavailable')}
 }
 const {click,html}=setup(t,{LanguageModel})
 assert.equal(checked,0)
 await click('options')
 assert.equal(checked,1)
 assert.equal(created,0)
 assert.match(html(),/Download & enable AI/)
 await click('enable')
 assert.equal(created,1)
 assert.match(html(),/Built-in guide · No AI/)
 assert.match(html(),/Could not finish setup/)
})

test('Guide-only colour dialogue follows confirmed card changes and offers a fresh independent example',async t=>{
 const {ctx,click,html,draft,calls}=setup(t)
 const initialGame=structuredClone(ctx.s.g)
 for(const question of ['What is a flush?', 'They’re all red', 'No']){
  draft(question)
  await click('send')
  assert.equal(ctx.ui.talk.history.at(-1).source,'guide')
  click('go')
  const tool=calls.at(-1)
  if(tool.type==='demo'){
   stopTalk()
   ctx.q=exercise(tool.key,tool.index)
   ctx.changed=tool.changed
   ctx.refresh()
  }
 }
 assert.equal(calls[0].key,'flush')
 assert.equal(calls[1].changed,true)
 assert.match(html(),/diamond/i)
 assert.equal(calls[2].type,'practice')
 assert.equal(calls[2].independent,true)
 assert.notEqual(calls[2].index,calls[1].index)
 assert.deepEqual(ctx.s.g,initialGame)
})

test('Private reasoning cannot go to Ask on Return, cancel, or changing the proposed action',async t=>{
 const {ctx,click,html,draft,notes}=setup(t)
 const net=t.mock.method(globalThis,'fetch',async()=>{throw Error('disabled')})
 Object.assign(ctx,{thinking:true,proposal9:'raise',reasonDraft:'A private note'})
 ctx.refresh()
 assert.match(html(),/Private reasoning/)
 assert.doesNotMatch(html(),/data-do="talk:send"/)
 await click('send')
 assert.deepEqual(notes,['A private note'])
 assert.equal(ctx.ui.talk.history.length,0)
 draft('Another private note')
 await click('exitNote')
 assert.doesNotMatch(html(),/Another private note/)
 assert.equal(ctx.ui.talk.draft,'')
 await click('editReason')
 assert.equal(ctx.ui.talk.draft,'Another private note')
 ctx.proposal9='call';ctx.reasonDraft='';ctx.refresh()
 assert.equal(ctx.ui.talk.draft,'')
 draft('Unsent private reason')
 stopTalk();ctx.reason=null;ctx.refresh()
 assert.doesNotMatch(html(),/Unsent private reason/)
 assert.equal(net.mock.callCount(),0)
})

function loopSetup(t){
 const starts=[],spoken=[],aborts=[]
 class SpeechRecognition{
  get processLocally(){return this.local}
  set processLocally(x){this.local=x}
  static available(){return 'available'}
  start(){starts.push(this);this.onstart()}
  stop(){this.onend()}
  abort(){aborts.push(this)}
 }
 class SpeechSynthesisUtterance{constructor(text){this.text=text}}
 const speechSynthesis={getVoices:()=>[{localService:true,lang:'en-US'}],speak:u=>spoken.push(u),cancel(){}}
 const {ctx,click,html}=setup(t,{SpeechRecognition,speechSynthesis,SpeechSynthesisUtterance})
 Object.assign(ctx,{thinking:true,reason:null})
 const say=async(text,isFinal=true,r=starts.at(-1))=>{
  const row=Object.assign([{transcript:text}],{isFinal})
  r.onresult({results:[row]});r.onend()
  await new Promise(setImmediate)
 }
 return {ctx,click,html,starts,spoken,say,aborts}
}
test('An explicit hands-free session has exactly three final turns, never auto-starts or uploads audio',async t=>{
 const {ctx,click,html,starts,spoken,say}=loopSetup(t)
 const net=t.mock.method(globalThis,'fetch',async()=>{throw Error('disabled')})
 await click('options')
 assert.match(html(),/Start three voice turns/)
 assert.equal(starts.length,0)
 await click('loop')
 for(let i=0;i<3;i++){
  assert.equal(starts.length,i+1)
  assert.equal(starts.at(-1).processLocally,true)
  await say(['What is a suit?','Why?','Explain differently'][i])
  assert.equal(spoken.length,i+1)
  assert.equal(ctx.ui.talk.history.at(-1).source,'guide')
  spoken.at(-1).onend({type:'end'})
 }
 assert.equal(starts.length,3)
 assert.equal(ctx.ui.talk.loop9,0)
 assert.equal(net.mock.callCount(),0)
})
test('Stop, interrupted speech, a late result and a spoken cancellation cannot continue a conversation',async t=>{
 const {ctx,click,starts,spoken,say,aborts}=loopSetup(t)
 await click('options');await click('loop')
 click('stop')
 assert.ok(aborts.includes(starts[0]))
 await say('Late event')
 await click('options');await click('loop');await say('stop listening')
 assert.equal(ctx.ui.talk.loop9,0)
 await click('options');await click('loop');await say('Unfinished',false)
 assert.equal(ctx.ui.talk.draft,'Unfinished')
 assert.equal(spoken.length,0)
 assert.equal(ctx.ui.talk.history.length,0)
})
