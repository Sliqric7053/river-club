import {btn,ib,teach,mini} from './ui.js'
import {cardName,shorthand} from './art.js'
import {reply,checkedTool} from './converse.js'
import {visibleRows} from './course.js'
import {diagram,describeDiagram,inspectDiagram,inspectedCard,escapeText as esc} from './coach-diagram.js'
import {resultCaption} from './showdown.js'
import {priceDiagram} from './price.js'
import {countDiagram} from './scenarios.js'
import {noteExplanation} from './memory.js'
import {modelStatus,enableModel,disableModel} from './provider.js'

// Only preferences are saved. Audio, transcript, model consent and device
// capabilities are never serialized to the game or the learner profile.
const $=sel=>globalThis.document?.querySelector?.(sel)
const input=()=>$('#rcAsk')
const speech=()=>globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition
const speechOptions={langs:['en-US'],processLocally:true}
const rateOptions=[0.8,1,1.2,1.4]
const voiceRate=p=>rateOptions.includes(p.speechRate)?p.speechRate:1
const historyLimit=12
const displays9={compare:'Compare possible hands',lines:'Try different moves',edit:'Change a shared card',odds:'Explore possible outcomes'}
const prompts=['What do I have?','What could beat me?','What should I consider?']
const lessonPrompts=['What do I do here?','Explain differently','Show me an example']
const demoPrompts=['What should I notice?','Explain differently','Show me an example']
const resultPrompts=['Who won and why?','Which cards count?','What if the river was different?']
const hiddenPrompts=['Who won and why?','Can I win without showing?','Replay my decision']
const watching=ctx=>ctx.phase==='intro'||ctx.phase==='demo'
const starters=ctx=>ctx.q?(watching(ctx)?demoPrompts:lessonPrompts):
 ctx.showdown?(ctx.showdown.shown&&!ctx.showdown.folded?resultPrompts:hiddenPrompts):prompts
const toolNames={demo:'Show the example',practice:'Try it',study:'Show on the table',next:'Next example',restore:'Restore table',replay:'Open replay',night:'Set up Poker Night',hint:'Back to practice with a hint',plan:'Start five minutes',later:'Review tomorrow',guidance:'Change guidance'}
const command=tool=>tool?.type==='guidance'?({more:'More guidance',less:'Less guidance',off:'Quiet play',auto:'Adaptive guidance'})[tool.value]:toolNames[tool?.type]
const localVoice=()=>{
 try{return globalThis.speechSynthesis?.getVoices().find(v=>v.localService&&/^en\b/i.test(v.lang))}catch{return null}
}
let active,request,utterance,recognizer,micTimer,listener,previewTimer
let ai=false,model='unchecked',mic='unchecked',setup
const turn=ctx=>{
 const {ui,s,q,view}=ctx
 const table=[ctx.handNumber??s?.num,s?.sim,view?.street,view?.actor,view?.pot,view?.history?.length,view?.board?.join(''),view?.players?.[0]?.cards?.join('')].join('/')
 const subject=q?[q.key,q.index,!!ctx.changed,!!ctx.organized,ctx.phase,!!ctx.answered,ctx.selected?.join()].join('/'):['live',ctx.phase,ctx.showdown?.id,ctx.decision?.view?.history?.length].join('/')
 const prev=ui.talk
 const noteFor=ctx.thinking&&ctx.reason?ctx.proposal9||'decision':''
 if(!prev||prev.table!==table||prev.subject!==subject||prev.noteFor!==noteFor){
  // An explicitly opened demonstration can keep the question that led to it.
  // Never carry a bare pronoun, a draft or an old command across hands.
  const keep=prev?.table===table&&prev.follow?.type==='demo'&&prev.follow.key===q?.key&&prev.follow.index===q?.index
  ui.talk={table,subject,noteFor,privateEdit:!!noteFor,history:keep?prev.history:[],draft:noteFor?ctx.reasonDraft||'':'',notice:'',phase:'Ready'}
 }
 return ui.talk
}
const lineOf=t=>t.history.at(-1)?.role==='assistant'?t.history.at(-1):null
const sayable=text=>text.replace(/\b([2-9TJQKA][cdhs])\b/g,cardName)
 .replace(/(10|[2-9TJQKA])([♣♦♥♠])/g,(_,n,s)=>cardName((n==='10'?'T':n)+'cdhs'['♣♦♥♠'.indexOf(s)]))
 .replace(/[♣♦♥♠]/g,s=>['clubs','diamonds','hearts','spades']['♣♦♥♠'.indexOf(s)])
const wave=()=>'<span class="wave" aria-hidden="true">'+[7,13,22,28,18,11,6].map((h,i)=>'<i style="height:'+h+'px;animation-delay:-'+i*.19+'s"></i>').join('')+'</span>'
const action=(x,label,cls='textBtn',attrs='')=>btn('talk:'+x,label,cls,attrs)
const serviceLabel=()=>ai?'Local AI enabled':'Built-in guide · No AI'
const stateText=phase=>phase==='Ready'?(mic==='available'?'Hold to talk':'Voice & AI'):phase
const message=(t,phase,notice='')=>{
 t.phase=phase;t.notice=notice
 if(active!==t)return
 const panel=$('.rcDialogue'),status=$('#rcSpeakState'),tip=$('#rcTalkNotice'),stop=$('[data-do="talk:stop"]')
 if(panel)panel.dataset.phase=phase
 if(status)status.textContent=stateText(phase)
 if(tip)tip.textContent=notice
 if(stop)stop.hidden=phase==='Ready'
}
function subjectOf(ctx,illustrated=false){
 const {q,view}=ctx
 if(q){
  const rows=visibleRows(q,ctx)
  const hands=rows.map(({label,cards,focus})=>cards?.length?'<div><small>'+esc(label)+'</small>'+mini(cards,focus?.length?focus.map(i=>cards[i]):null)+'</div>':'').join('')
  const pot=ctx.changed&&q.changedPot||q.pot
  const stacks=pot?.amounts?.map((n,i)=>esc(pot.labels[i])+' '+esc(n)).join(' · ')
  const context=!ctx.changed&&q.context?'<small>'+esc(q.context)+'</small>':''
  // Answer buttons live in the lesson, not in this sheet. Never echo tap
  // instructions here, including when a lesson contains a worked example.
  const title=illustrated?'Lesson · '+q.title:ctx.changed?q.changeWhy:watching(ctx)?q.observe:
    ctx.answered?'Review · '+q.title:q.prompt?.match(/^[^?]+\?/)?.[0]
  return '<details class="rcSubject"'+(illustrated?'':' open')+'><summary>'+esc(title||q.title)+'</summary>'+
    context+(hands?'<div class="rcExamples">'+hands+'</div>':'')+(stacks?'<div><small>'+stacks+'</small></div>':'')+'</details>'
 }
 const cards=view?.players?.[0]?.cards
 if(illustrated||!cards?.length)return ''
 const hand=cs=>cs.map(c=>'<span aria-label="'+esc(cardName(c))+'">'+esc(shorthand(c))+'</span>').join(' ')
 const source=Number.isSafeInteger(ctx.handNumber)?'Hand '+ctx.handNumber+' · ':''
 const result=resultCaption(ctx.showdown,view)
 if(result)return '<small class="rcCurrent">'+source+esc(result)+'</small>'
 return '<small class="rcCurrent">'+source+'You '+hand(cards)+(view.board?.length?' · Shared '+hand(view.board):'')+' · Pot '+esc(view.pot)+'</small>'
}
function options(ctx,t){
 const p=ctx.data.prefs
 const status=ai?'Local AI is on for this tab.':model==='unavailable'?'This browser cannot run on-device AI here. The built-in guide still works.':model==='unchecked'?'Checking this browser…':'On-device AI is optional. Your browser may download a large model.'
 const pack=mic==='unavailable'?'Local English dictation is unavailable. On iPhone, tap the question field and use the keyboard microphone. Review the words before continuing. Your device handles keyboard dictation.':mic==='available'?'Hold the wave to talk, or tap to start and tap again to finish. Review the text before sending.':mic==='unchecked'?'Checking local dictation…':'Your browser may download an English language pack. Enabling this does not start the microphone.'
 const hasVoice=!!localVoice()
 return '<section class="rcTalkOptions">'+
  '<h3>Coach privacy</h3><p>The public edition runs your game and built-in guide entirely on this device. Optional browser-local AI is available where supported. No hosted AI service or account is connected.</p>'+
  action('options','Back to questions','textBtn full')+
  '<h3>Voice</h3>'+
  '<div class="rcTalkRow"><strong>Speech</strong>'+action('voice',p.voice?'Mute narration':'Read replies aloud','textBtn','aria-pressed="'+!!p.voice+'"')+'</div>'+
  (hasVoice?'<div class="rcTalkRow"><span>Speed</span>'+rateOptions.map((n,i)=>action('rate'+i,n+'×','textBtn','aria-pressed="'+(voiceRate(p)===n)+'"')).join('')+'</div>':'<small>No local English voice found. Text stays available.</small>')+
  '<p>'+pack+'</p>'+
  (mic==='unavailable'?action('keyboard','Use keyboard dictation','secondary full'):'')+
  (mic==='available'&&hasVoice&&!t.draft&&!ctx.reason?
   '<details><summary>Hands-free conversation</summary><p>Listen and reply for up to three turns. Speak after each answer. Tap Stop or close this sheet at any time. '+
   'Each finished phrase is handled on this device.'+
   ' Start only in a private place.</p>'+action('loop','Start three voice turns','secondary full')+'</details>':'')+
  (['downloadable','downloading'].includes(mic)?action('install','Enable local dictation','secondary full'):'')+
  '<h3>On this device</h3><p>'+status+'</p>'+
  (ai?action('disable','Use the built-in guide'):model==='unchecked'||model==='unavailable'?'':action('enable',model==='available'?'Enable local AI':'Download & enable AI','secondary full'))+
  '<small>The guide uses rules and written explanations. Optional local AI runs here. It can interpret an edit or write a short teaching prompt using the checked answer. The game checks every change. It sees up to five recent messages, a short skill summary, explanation style and either the visible lesson or your own cards, shared cards and public betting details. It can misread your intent. The game checks cards and amounts separately. The game remembers which format was shown, when, and how later practice went. Chat stays temporary.</small>'+
  '<p>Portfolio edition · No hosted requests or usage billing.</p>'+
  '<p>River Club uses only on-device voices and dictation. It never saves audio. Chat is temporary. A note you explicitly save as reasoning stays with your game.</p>'+
  (t.history.length?action('clear','Clear conversation'):'')+'</section>'
}
export function talkPanel(ctx){
 const t=turn(ctx),line=lineOf(t),p=ctx.data.prefs
 const busy=t.phase==='Processing'||t.phase==='Preparing'
 const locked=busy&&!!request
 const mode=serviceLabel()
 const prefix='<div class="rcDialogue" data-phase="'+t.phase+'"><div class="rcTalkRow">'+
 action('mic',wave(), 'rcWave',(locked?'disabled ':'')+'aria-label="'+(mic==='available'?'Push to talk':'Voice options')+'" title="'+(mic==='available'?'Push to talk':'Voice options')+'"')+
 action('options','<strong id="rcSpeakState" role="status">'+stateText(t.phase)+'</strong><small>'+mode+'</small>','rcStatus',(locked?'disabled ':'')+'aria-expanded="'+!!t.options+'" title="'+(ai?'Local AI enabled':'Built-in guide · No AI')+'"')+
 action('stop','Stop','textBtn',t.phase==='Ready'?'hidden':'')+
 (line&&!locked?ib('talk:repeat','Repeat2','Read reply again'):'')+
 (locked?'':ib('talk:options',t.options?'ChevronUp':'SlidersHorizontal','Voice, AI and privacy settings'))+'</div>'+
 '<small role="status" id="rcTalkNotice">'+esc(t.notice)+'</small>'
 if(t.options&&!busy)return prefix+options(ctx,t)+'</div>'
 if(t.privateEdit){
  const move=ctx.proposal9==='raise'&&!ctx.view?.current?'bet':ctx.proposal9||'make this move'
  return prefix+subjectOf(ctx)+'<p class="thinking9">What makes you want to '+esc(move)+'? This note stays on this device. Confirm the move to put it in your notebook.</p>'+
   '<div class="rcComposeBox"><div class="rcTalkRow rcComposer"><input id="rcAsk" maxlength="600" type="text" aria-label="Private reasoning" placeholder="I think…" autocomplete="off" enterkeyhint="done" value="'+esc(t.draft)+'">'+action('reason','Save','why')+'</div>'+
   action('exitNote','Ask a separate question')+'</div></div>'
 }
 const list=starters(ctx)
 const prior=t.history.slice(0,line&&!t.pending?-2:undefined)
 const previous=prior.length?'<details class="rcPrevious"><summary>Earlier turns</summary>'+prior.map(l=>{
  const cards=[describeDiagram(l.visual)].filter(Boolean).join(' ')
  return '<p><b>'+(l.role==='user'?'You':'Coach')+'</b> '+esc(l.text)+'</p>'+(cards?'<small>'+esc(cards)+'</small>':'')
 }).join('')+'</details>':''
 const tool=checkedTool(line?.tool),cards=diagram(line?.visual)
 const symbols=countDiagram(line)
 const example=symbols+(symbols&&cards?'<details class="rcSeparate"><summary>See the pattern with example ranks</summary>'+cards+'</details>':cards)+(line?.price?priceDiagram(line.price):'')
 const detached=!!example||!!(line&&(
  ctx.q?line.key!==ctx.q.key:tool?.type!=='study'&&tool?.type!=='replay'&&!line.outcome
 ))
 const label=tool?.type==='study'&&ctx.reviewing?'Review this decision':tool?command(tool):''
 const display=!ctx.q&&ctx.thinking&&line&&Object.hasOwn(displays9,line.display)&&!locked&&ctx.view?.actor===0?
  btn('lens9:'+line.display,line.change?'Compare the changed board':displays9[line.display],'secondary full'):''
 const confirm=display||(tool&&Object.hasOwn(toolNames,tool.type)&&!locked?action('go',label,'secondary full'):'')
 const sourceLabel=line?.source==='local'?'On-device AI + checked guide':'Built-in guide'
 const facts=line?.guideText&&line.guideText!==line.text?'<details class="rcFacts"><summary>Game explanation</summary><p>'+teach(esc(line.guideText))+'</p></details>':''
 const pending='<div class="rcAnswer rcPending"><small>'+esc(t.pending||'')+'</small><div id="rcInterim" role="status" hidden></div></div>'
 const answer=t.pending?pending:line?'<div class="rcAnswer" aria-live="polite"><small>'+esc(t.history.at(-2)?.text)+'</small>'+
   '<small class="rcSource">'+sourceLabel+(line.reason?' · '+esc(line.reason):'')+'</small>'+
   '<p id="rcReply" tabindex="-1">'+teach(esc(line.text))+'</p>'+facts+example+confirm+'</div>':''
 const placeholder=ctx.reason&&!ctx.thinking?'Your reason or a question…':mic==='available'?'Type or push the wave…':'Ask in your own words…'
 const prompt9=!line&&!ctx.q&&!busy&&ctx.thinking?
  ctx.m?.preferences?.intensity==='think'&&!ctx.showdown?'<p class="thinking9">What are you leaning towards? Tell me what you noticed.</p>':'':''
 return prefix+subjectOf(ctx,detached)+prompt9+previous+answer+
  (t.interrupted&&!busy&&!ctx.reason?action('restoreDraft','Recover interrupted question','textBtn full'):'')+
  (!line&&!busy?'<div class="rcStarters">'+list.map((v,i)=>action('ask'+i,v)).join('')+'</div>':'')+
  '<div class="rcComposeBox"><div class="rcTalkRow rcComposer"><input id="rcAsk" maxlength="600" type="text" aria-label="Ask the coach" placeholder="'+placeholder+'" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" value="'+esc(t.draft)+'">'+action('send','Ask','why',busy?'disabled':'')+'</div>'+
  (ctx.reason&&!locked&&ctx.thinking?action('editReason','Back to private note'):ctx.reason&&!locked?(ctx.reasonDraft&&!t.draft?action('editReason','Edit saved reason'):'')+action('reason','Save as my reasoning'):'')+'</div>'+
  (p.voice&&line&&!locked?action('voice','Mute narration'):'')+'</div>'
}
function quiet(){
 if(!utterance)return
 utterance=null
 try{globalThis.speechSynthesis?.cancel()}catch{}
}
function silence(){
 clearTimeout(micTimer)
 const r=recognizer;recognizer=null
 try{r?.abort()}catch{}
}
function interrupt(t,keepLoop=false){
 clearTimeout(previewTimer)
 if(t&&!keepLoop)t.loop9=0
 quiet();silence()
 request?.abort();request=null
 if(t){
  if(t.pending&&t.draft&&t.pending!==t.draft)t.interrupted=t.pending
  t.draft=t.draft||t.pending||'';t.pending='';message(t,'Ready')
 }
}
function narrate(ctx,t){
 const line=lineOf(t)
 if(!line||globalThis.document?.hidden)return
 interrupt(t,!!t.loop9)
 try{
  const voice=localVoice()
  if(!voice)throw Error()
  const u=new globalThis.SpeechSynthesisUtterance(sayable([line.text,describeDiagram(line.visual)].filter(Boolean).join(" ")))
  utterance=u;u.voice=voice;u.lang=voice.lang;u.rate=voiceRate(ctx.data.prefs)
  u.onend=u.onerror=e=>{
   if(utterance!==u)return
   utterance=null
   if(t.loop9&&e?.type!=='error'&&active===t&&!globalThis.document?.hidden&&!t.draft&&ctx.ui.talk===t&&--t.loop9>0){
    listen(ctx,t,true);return
   }
   t.loop9=0
   message(t,'Ready',e?.type==='error'?'Voice unavailable. Read the reply above.':'')
  }
  message(t,'Speaking')
  globalThis.speechSynthesis.speak(u)
 }catch{t.loop9=0;quiet();message(t,'Ready','No local English voice. Read the reply here.')}
}
function finishMic(t){
 const r=recognizer
 if(!r)return
 clearTimeout(micTimer)
 message(t,'Processing','Finishing dictation…')
 try{r.stop()}catch{silence();message(t,'Ready','Please try again or type.')}
 if(recognizer===r)micTimer=setTimeout(()=>{t.loop9=0;silence();message(t,'Ready','Review your text before sending.')},3500)
}
function listen(ctx,t,handsFree=false){
 if(recognizer){finishMic(t);return}
 if(mic!=='available'){return settings(ctx,t,true)}
 if(t.options){t.options=false;ctx.refresh()}
 interrupt(t,handsFree)
 if(globalThis.document?.hidden)return
 try{
  const R=speech(),r=new R()
  if(!('processLocally' in r))throw Error()
  r.processLocally=true
  if(r.processLocally!==true)throw Error()
  recognizer=r
  r.lang='en-US';r.interimResults=true;r.continuous=false
  const prefix=t.draft.trim()
  let finalWords=''
  const end=notice=>{
   if(recognizer!==r)return
   silence();t.loop9=0;message(t,'Ready',notice)
  }
  r.onstart=()=>{if(recognizer===r&&t.phase!=='Processing')message(t,'Listening',(t.loop9?'Voice turns left · '+t.loop9+'. ':'')+'Speak now. Tap Stop to cancel.')}
  r.onresult=e=>{
   if(recognizer!==r)return
   const words=Array.from(e.results,v=>v[0].transcript).join(' ')
   finalWords=Array.from(e.results).every(v=>v.isFinal===true)?words.trim().slice(0,600):''
   t.draft=[prefix,words].filter(Boolean).join(' ').slice(0,600)
   if(input())input().value=t.draft
  }
  r.onerror=e=>end(e.error==='not-allowed'?'Microphone permission denied. Type instead.':'Dictation unavailable. Try typing instead.')
  r.onend=()=>{
   if(recognizer!==r)return
   if(handsFree&&t.loop9&&finalWords&&active===t&&ctx.ui.talk===t&&!globalThis.document?.hidden&&!prefix){
    if(/^(?:stop|cancel|stop listening|end conversation)[.?!]?$/i.test(finalWords)){
     t.draft='';end('Voice conversation ended.');ctx.refresh();return
    }
    silence()
    void ask(ctx,t,finalWords,true);return
   }
   end(t.draft.trim()===prefix?'No speech detected. You can type instead.':'Review your text before sending.')
  }
  micTimer=setTimeout(()=>finishMic(t),30000)
  message(t,'Starting','Waiting for the local microphone…')
  r.start()
 }catch{t.loop9=0;silence();message(t,'Ready','On-device microphone unavailable. Type instead.')}
}
async function settings(ctx,t,open){
 interrupt(t)
 t.options=open
 ctx.refresh()
 if(!open)return
 const token=setup={}
 let timer
 const availability=async()=>{
  try{
   const R=speech()
   if(!R?.available||!('processLocally' in R.prototype))return 'unavailable'
   const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve('unavailable'),1800)})
   const status=await Promise.race([R.available(speechOptions),timeout])
   return ['available','downloadable','downloading'].includes(status)?status:'unavailable'
  }catch{return 'unavailable'}finally{clearTimeout(timer)}
 }
 const [pack,device]=await Promise.all([availability(),modelStatus()])
 if(token!==setup||!t.options||active!==t)return
 mic=pack;model=device;ctx.refresh()
}
async function prepare(ctx,t,modelRequested){
 interrupt(t)
 const current=request=new AbortController()
 const label=modelRequested?'Preparing on-device AI':'Preparing local English dictation'
 message(t,'Preparing',label+'…')
 ctx.refresh()
 try{
  const ok=modelRequested?await enableModel(current.signal,n=>{
   if(current===request&&Number.isFinite(n))message(t,'Preparing',label+' · '+Math.round(n*100)+'%')
  }):await speech().install(speechOptions)
  if(current!==request)return
  if(!ok)throw Error()
  if(modelRequested){ai=true;model='available'}
  else mic='available'
  message(t,'Ready',modelRequested?'Local AI enabled for this tab.':'Hold the wave to dictate, then review and send.')
  t.options=false
 }catch{
  if(current!==request)return
  message(t,'Ready','Could not finish setup. The built-in guide and text are available.')
 }finally{
  if(request===current){request=null;ctx.refresh()}
 }
}
async function ask(ctx,t,text,handsFree=false){
 if(!text){input()?.focus?.();return}
 interrupt(t,handsFree)
 const current=request=new AbortController()
 const history=t.history
 const {view,q,m,key,answered,phase,showdown,decision,handNumber}=ctx
 const inspected=inspectedCard((lineOf(t)?.counts?$('.rcSeparate .rcDiagram'):$('.rcDiagram')),lineOf(t)?.visual)
 t.draft=''
 t.pending=text;t.options=false
 message(t,'Processing','Considering your question…')
 ctx.refresh()
 try{
  const line=await reply({
   thinking:!!ctx.thinking,text,history,view,q,m,key,answered,phase,showdown,decision,handNumber,inspected,
   simple:!!ctx.simple,changed:!!ctx.changed,organized:!!ctx.organized,selected:ctx.selected,ai,signal:current.signal
  })
  if(current!==request||active!==t||current.signal.aborted)return
  clearTimeout(previewTimer)
  if(ctx.ui.talk!==t){interrupt(t);return}
  if(!line?.text)throw Error()
  if(!ctx.s?.sim&&m&&!line.ack&&!line.unclear&&!['guidance','night','later','plan','restore'].includes(line.tool?.type)&&(line.visual||line.price||line.counts||/[.!]($|\s)/.test(line.text))&&noteExplanation(m,line.key,line.visual||line.price||line.counts?'visual':'words'))ctx.save?.()
  t.follow=null
  t.history=[...history,{role:'user',text,shared:false},{...line,role:'assistant'}].slice(-historyLimit)
  request=null;t.pending=''
  message(t,'Ready')
  ctx.refresh()
  // Refresh replaces the sheet contents. Return the keyboard to the next
  // draft if it was being typed, otherwise put the reply before its tools.
  if(globalThis.document?.hidden){t.loop9=0;return}
  if(t.draft)input()?.focus?.({preventScroll:true})
  else $('#rcReply')?.focus?.({preventScroll:true})
  if(ctx.data.prefs.voice||t.loop9)narrate(ctx,t)
 }catch{
  if(current!==request)return
  request=null;interrupt(t)
  message(t,'Ready','Couldn’t answer that. Try another question or open a lesson.')
  ctx.refresh()
 }
}
export function handleTalk(ctx,arg){
 const t=turn(ctx)
 if(active!==t||typeof arg!=='string')return
 const p=ctx.data.prefs
 const text=(input()?.value??t.draft).trim().slice(0,600)
 if(arg==='stop'){
  interrupt(t);ctx.refresh();return
 }
 if(arg.startsWith('card'))return inspectDiagram((lineOf(t)?.counts?$('.rcSeparate .rcDiagram'):$('.rcDiagram')),lineOf(t)?.visual,arg)
 if(request)return
 if(arg==='keyboard'&&t.options){
  interrupt(t);t.options=false;ctx.refresh()
  input()?.focus?.()
  message(t,'Ready','Use the microphone on your keyboard. Tap '+(t.privateEdit?'Save':'Ask')+' when ready.')
  return
 }
 if(arg==='loop'&&t.options&&mic==='available'&&localVoice()&&!t.draft&&!ctx.reason){
  t.loop9=3;listen(ctx,t,true);return
 }
 if(arg==='mic')return listen(ctx,t)
 if(arg==='options')return settings(ctx,t,!t.options)
 if(arg==='enable'&&!ai&&t.options&&['available','downloadable','downloading'].includes(model))return prepare(ctx,t,true)
 if(arg==='install'&&t.options&&['downloadable','downloading'].includes(mic))return prepare(ctx,t,false)
 if(arg==='exitNote'&&t.privateEdit){
  interrupt(t);t.noteDraft=t.draft;t.draft=t.questionDraft||'';t.privateEdit=false;ctx.refresh()
  return
 }
 if(t.privateEdit&&arg==='send')arg='reason'
 if(t.privateEdit&&arg!=='reason')return
 if(arg==='restoreDraft'&&t.interrupted&&!ctx.reason){
  const previous=t.interrupted
  t.interrupted=t.draft;t.draft=previous;ctx.refresh();input()?.focus?.();return
 }
 if(arg==='send')return ask(ctx,t,text)
 if(/^ask[0-2]$/.test(arg))return ask(ctx,t,starters(ctx)[arg.at(-1)])
 if(arg==='repeat')return narrate(ctx,t)
 if(arg==='editReason'&&ctx.reason&&(ctx.reasonDraft||ctx.thinking)){
  interrupt(t);t.questionDraft=t.draft;t.privateEdit=true;t.draft=(t.noteDraft??ctx.reasonDraft??'').slice(0,600);ctx.refresh();input()?.focus?.()
  return
 }
 if(arg==='reason'&&ctx.reason){
  if(!text){message(t,'Ready','Type or dictate your reasoning first.');input()?.focus?.();return}
  interrupt(t);t.draft='';t.noteDraft=text;ctx.reason(text);return
 }
 if(arg==='go'&&lineOf(t)?.tool){
  const tool=checkedTool(lineOf(t).tool)
  if(tool&&Object.hasOwn(toolNames,tool.type)){
   interrupt(t);t.follow=tool;ctx.tool(tool)
  }
  return
 }
 interrupt(t)
 if(arg==='clear'){t.retry=null;t.interrupted='';t.history=[];t.follow=null;t.draft='';t.options=false}
 else if(arg==='disable'){disableModel();ai=false}
 else if(arg==='voice'){
  if(!p.voice&&!localVoice()){message(t,'Ready','This device has no local English voice. Text is still available.');return}
  p.voice=!p.voice;ctx.save()
 }else if(/^rate[0-3]$/.test(arg)){p.speechRate=rateOptions[arg.at(-1)];ctx.save()}
 ctx.refresh()
}
export function stopTalk(){
 const t=active
 if(!t)return
 setup=null;active=null
 listener?.abort();listener=null
 $('#modal')?.classList?.remove?.('raised9')
 interrupt(t);t.options=false
 if(t.noteFor){t.draft='';t.noteDraft=t.questionDraft=undefined;t.subject=null}
}
export function afterTalk(ctx){
 const t=turn(ctx)
 if(t!==active)stopTalk()
 active=t
 listener?.abort()
 listener=new AbortController()
 const opts={signal:listener.signal}
 globalThis.addEventListener?.('pageshow',e=>{
  if(e.persisted&&active===t)ctx.refresh()
 },opts)
 const hide=()=>{
  if(!globalThis.document?.hidden)return
  t.loop9=0
  if(request&&t.pending){quiet();silence();return}
  interrupt(t);ctx.refresh()
 }
 globalThis.document?.addEventListener?.('visibilitychange',hide,opts)
 globalThis.addEventListener?.('pagehide',e=>{
  if(e.persisted)interrupt(t)
  else stopTalk()
 },opts)
 const field=input()
 const viewport=globalThis.visualViewport
 const sheet=$('#modal')
 const fit=()=>{
  if(!sheet?.style||!viewport||active!==t)return
  const raised=globalThis.document?.activeElement===field
  const gap=raised?Math.max(0,globalThis.innerHeight-viewport.height-viewport.offsetTop):0
  sheet.classList.toggle('raised9',gap>80)
  sheet.style.setProperty('--lift9',gap+'px')
  sheet.style.setProperty('--available9',Math.max(180,viewport.height-12)+'px')
  if(gap>80)field?.scrollIntoView?.({block:'nearest'})
 }
 viewport?.addEventListener?.('resize',fit,opts)
 viewport?.addEventListener?.('scroll',fit,opts)
 field?.addEventListener?.('focus',fit,opts)
 field?.addEventListener?.('blur',fit,opts)
 fit()
 field?.addEventListener?.('input',()=>{
  if(recognizer||utterance)interrupt(t)
  t.draft=field.value.slice(0,600)
 },opts)
 field?.addEventListener?.('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing&&!e.repeat){
   e.preventDefault();handleTalk(ctx,'send')
  }
 },opts)
 // Keyboard activation and short taps toggle. Pressing and holding records
 // only until release. A second press finishes early, Stop always interrupts.
 const button=$('[data-do="talk:mic"]')
 let down=null,skip=false
 button?.addEventListener?.('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||mic!=='available'||t.options||request)return
  e.preventDefault()
  skip=true
  down={id:e.pointerId,time:e.timeStamp}
  try{button.setPointerCapture?.(e.pointerId)}catch{}
  listen(ctx,t)
 },opts)
 button?.addEventListener?.('pointerup',e=>{
  if(down?.id!==e.pointerId)return
  if(e.timeStamp-down.time>=350&&recognizer)finishMic(t)
  down=null
 },opts)
 button?.addEventListener?.('pointercancel',()=>{
  if(down){down=null;interrupt(t)}
 },opts)
 button?.addEventListener?.('click',e=>{
  if(skip&&e.detail!==0)e.stopPropagation()
  skip=false
 },opts)
}
