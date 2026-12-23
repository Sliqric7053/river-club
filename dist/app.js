import {academyAction,academyPanel,nextAcademy9,recordNight9} from './academy.js'
import {insightAction,insightPanel,recordInsight,observeHand,insightCue,insightPrompt} from './insight.js'
import {lensPanel,lensAction} from './lens.js'
import {modes9} from './thinking.js'
import {initial,begin,level,deal,tick,play,rewind,evidence,streets,outcome} from './session.js'
import {top,gameTable,message,controls,btn,ib,actionDraft,teach} from './ui.js'
import {panel} from './panels.js'
import {inviteRead,readPanel,answerRead,finishInvitation} from './recall.js'
import {publicShowdown} from './showdown.js'
import {initMemory,note,skills,scheduleLater} from './memory.js'
import {welcome} from './journal.js'
import {request,advanceLesson,toggle,help,check,liveSkill,liveLevel} from './learning.js'
import {validate} from './course.js'
import {checkedTool} from './converse.js'
import {talkPanel,handleTalk,afterTalk,stopTalk} from './talk.js'
import {reflection,examineReason} from './reflection.js'
import {legal,view} from './engine.js'
import {explain,record,reflect,intentions} from './coach.js'
import {improvements,evaluate,deck} from './cards.js'
import {table,forecast} from './table.js'
import {cue,speak} from './sound.js'
import {mountScene,inspectScene} from './scene.js'
import {transfer,muck,dealBacks,previewTransfer,cancelTransfers} from './motion.js'
import {study,reference,turnPage,projection,pricing} from './study.js'
import {studio,measure} from './studio.js'

const $=sel=>document.querySelector(sel)
const room=$('#room'),modal=$('#modal'),toast=$('#toast')
const key='river.club.portfolio.v1'
const mode=globalThis.location?.search||''
const demoMode=/(?:^\?|&)studio=1(?:&|$)/.test(mode)
const isolated=demoMode||/(?:^\?|&)practice=1(?:&|$)/.test(mode)
let data,unavailable=false
try{if(!isolated)data=JSON.parse(localStorage.getItem(key))}catch{unavailable=true}
if(!data?.session?.g){data=initial();begin(data)}
data.mentor=initMemory(data.mentor)
let s=data.session
const levelHere=()=>liveLevel(data,s,view(s.g,0),level(data,s))
const lastStudy=data.mentor.events.at(-1)?.at

let ui={start:true,welcome:lastStudy&&Date.now()-lastStudy>86400000?welcome(data.mentor):null},timer,notice,stack=[],picking=false
const current=()=>stack.at(-1)?.key
const reduced=()=>data.prefs.slow||matchMedia('(prefers-reduced-motion: reduce)').matches
const fast=()=>data.prefs.fast||ui.skip
function notify(text){
 clearTimeout(notice)
 toast.textContent=text;toast.className='on'
 notice=setTimeout(()=>toast.className='',3200)
}
function save(){
 if(isolated)return
 try{localStorage.setItem(key,JSON.stringify(data))}
 catch{if(!unavailable)notify('Storage unavailable. Keep this tab open to keep playing.');unavailable=true}
}
function tone(type,i=0,more={}){
 const pan=i?(i/s.n-.5)*1.6:0
 cue(type,data.prefs,pan,{fast:fast(),reduced:reduced(),skip:ui.skip,count:2*(s.n-1),dealer:s.g.dealer,...more})
}
function movement(i,amount,back=false){
 if(reduced()||ui.skip||!globalThis.window)return
 if(amount>0)transfer(i,amount,back,fast())
 else if(amount===0&&s.g.players[i]?.folded)muck(i,fast())
}
// A fold or short call may also return unmatched chips to another player.
// Animate the ledger entries separately so the net change cannot hide either.
function animateEntries(g,start){
 let sounded=false
 for(const entry of g.history.slice(start)){
  const {type,seat,amount}=entry
  if(type==='fold'){
   tone('fold',seat);movement(seat,0);sounded=true
  }else if(amount>0){
   tone(type==='refund'?'payout':'chip',seat,{amount});movement(seat,amount,type==='refund');sounded=true
  }
 }
 if(!sounded&&!ui.skip)tone('tap')
}
function endLesson(){
 cancelTransfers()
 if(ui.teaching)speak('',data.prefs)
 ui.teaching=null;ui.page=0
}
function explainHere(page){
 if(s.mode==='night'||s.g.actor!==0||s.g.result||ui.draft)return
 if(page==='off'){endLesson();render();return}
 ui.assisted=true
 ui.peek=false
 ui.teaching??=study(view(s.g,0))
 turnPage(ui,Number(page)||0)
 changeStudy()
}
function fly(price){
 if(!price||!price.cost||reduced()||ui.skip||!globalThis.window)return
 const dest=$('.resultStack'),hero=$('.me')
 if(!dest||!hero)return
 const amount=price.extra||price.call
 previewTransfer(amount,hero,dest,fast())
 tone('chip',0,{amount})
}
function changeStudy(flip=true){
 cancelTransfers()
 ui.reveal=flip
 render()
 const {h,price,next,guess}=projection(ui)
 if(h&&!guess)ui.teaching.seen.add(ui.teaching.index)
 const caption=$('.announce')
 if(caption)caption.textContent=reference(ui)
 if((h||next)&&flip)tone('flip')
 if(price)fly(price)
 if(data.prefs.voice){
  const line=reference(ui)
  if(!speak(line,data.prefs))notify('No on-device English voice available.')
 }
}
function explore(page,x){
 const t=ui.teaching
 if(!t)return
 const a=Number(x)
 if(page==='cycle'||page==='case'){
  const n=t.hands.length
  t.index=page==='case'?a:(t.index+a+n)%n
 }else if(page==='guess')t.answers[t.index]=x
 else if(page==='math')t.size=a
 else if(page==='sample'){t.sample=!t.sample;t.size=0}
 else if(page==='topic')t.topic=a
 else if(page==='out'){
  const d=t.draw
  d.choice=(d.choice+a+d.outs.length)%d.outs.length
 }
 changeStudy(page!=='guess')
}
let cashout
const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
 for(const {target} of entries)if(target.isConnected)paint(target)
})
function paint(node){
 const width=node.clientWidth,height=node.clientHeight
 const size=width+'x'+height
 if(node.dataset.size!==size&&width&&height){
  node.dataset.size=size
  node.style?.setProperty('--rc-time',-Math.round(performance.now())+'ms')
  if(demoMode)document.body.style.setProperty('--stage-end',node.getBoundingClientRect().bottom+'px')
  const projection=table(s,ui,width,height)
  node.innerHTML=projection.svg+projection.hits
  const {cards,dealer}=projection
  mountScene(node,{cards,dealer,fast:fast(),reduced:reduced(),skip:ui.skip,
   start:ui.start,dealt:ui.dealt,from:ui.from,fold:s.g.players[0].folded&&!ui.peek})
  if(ui.start&&!reduced()&&!ui.skip&&node.querySelectorAll)dealBacks(node,dealer,fast())
  if(ui.start)node.classList?.add('powerOn')
  if(s.g.result&&(!ui.showdown||ui.skip))node.classList?.add('settled')
  if(fast())node.classList?.add('fast')
  if(ui.dealt)node.classList?.add('newStreet')
 }
}
function render(){
 clearTimeout(cashout)
 release()
 if(lock)lower()
 measure(850)
 clearTimeout(timer)
 const g=s.g,lev=levelHere()
 ui.guide=lev===1
 const cue=lev===2&&!s.sim&&g.actor===0&&s.num%3===0&&insightCue(data.mentor)
 const relevant=cue?.confirmed&&(
  ['call','odds'].includes(cue.skill)?legal(g).call>0:
  cue.skill==='outs'?[3,4].includes(g.board.length):
  cue.skill==='streets'?g.street==='river':
  cue.skill==='danger'?g.board.length>=3:true)
 if(relevant&&ui.remindAt9==null&&!ui.draft&&!ui.feedback)ui.remindAt9=g.history.length
 ui.cue9=relevant&&ui.remindAt9===g.history.length?insightPrompt(data.mentor):''
 ui.quiet=data.mentor.preferences.intensity==='quiet'||s.mode==='practice'&&data.prefs.level===3
 ui.first=!Object.values(data.mentor.skills).some(k=>k.introduced)
 const v=view(g,0)
 if(ui.readStreet!==g.street){ui.readStreet=g.street;ui.assisted=false}
 ui.invitation=ui.welcome||ui.first||ui.draft||ui.peek||ui.teaching||ui.predict||ui.feedback||ui.assisted?null:inviteRead(s,v,data.mentor,lev)
 const focus=document.activeElement?.dataset?.do
 const field=document.activeElement?.classList?.contains?.('me')?'.me':document.activeElement?.classList?.contains?.('board')?'.board':''
 document.body.classList.toggle('reduce',!!data.prefs.slow)
 room.classList.toggle('sizing',ui.draft?.type==='raise')
 const overlay=s.ended?btn('summary','Open session review','full primary'):
 ui.draft?actionDraft(g,ui.draft.type,ui.draft.to,lev,ui.why,(lev===1&&s.num%3===0||lev===2)&&!s.decisions.length,ui.confidence9,!!ui.reasonText):
 ui.predict?prediction():message(s,ui,lev)+controls(s,ui,lev)
 resize?.disconnect()
 room.innerHTML=top(s,data.prefs)+'<section class="stage" aria-label="Poker table">'+(resize?'':gameTable(s,ui))+'</section>'+
 '<div class="dock" aria-live="polite">'+(s.sim?'<div class="simLabel">Simulation · Original result saved '+btn('return','Exit')+'</div>':'')+overlay+'</div>'
 if(resize){const node=$('.stage');paint(node);resize.observe(node)}
 if(focus&&!modal.open){
  const selector=field+'[data-do="'+focus+'"]'
  const next=room.querySelector(selector)||(ui.teaching&&room.querySelector('.lab .step.isOn'))||room.querySelector(ui.teaching?'.lab .step':ui.draft?'#range, [data-do="cancel"]':'.why,.dock button')
  next?.focus?.({preventScroll:true})
 }
 ui.start=ui.dealt=ui.showdown=false
 if(s.ended||ui.feedback||ui.predict||ui.peek||g.result||modal.open)return
 if(g.actor===0){ui.skip=false;return}
 timer=setTimeout(step,ui.skip?40:fast()?260:g.actor===-1?820:920)
}
function step(){
 if(modal.open||s.ended||s.g.result||s.g.actor===0)return
 const g=s.g,at=g.history.length,from=g.board.length
 tick(data,s)
 if(g.result&&!s.sim){
  observeHand(data.mentor,s)
  if(s.mode==='night'&&s.num===5)recordNight9(data.mentor,s)
 }
 if(g.board.length!==from){ui.from=from;ui.dealt=true}
 ui.showdown=!!g.result?.showdown
 render()
 if(g.result){
  if(g.result.showdown)g.players.forEach((p,i)=>{
   if(i&&!p.folded)tone('showdown',i,{delay:115+45*i})
  })
  const delay=g.result.showdown&&!ui.skip&&!reduced()?(fast()?150:520):0
  tone('finish',0,{delay:delay*.62})
  g.result.payouts.forEach((amount,i)=>{
   if(amount>0)tone('payout',i,{amount,delay})
  })
  const settle=()=>g.result.payouts.forEach((amount,i)=>{if(amount>0)movement(i,amount,true)})
  if(delay)cashout=setTimeout(settle,delay)
  else settle()
  ui.skip=false
 }
 else if(g.board.length!==from)tone(from?'deal':'cards',0,{from})
 else animateEntries(g,at)
 save()
}
function pick(type){
 const g=s.g,lev=levelHere()
 if(g.actor!==0||s.ended||ui.draft||ui.feedback||ui.predict)return
 if(ui.invitation)finishInvitation(s)
 const l=legal(g),advisor=lev===1?explain(view(g,0)):null
 ui.welcome=null
 const to=advisor?.suggested?.type==='raise'?advisor.suggested.to:l.min
 ui.peek=false
 ui.confidence9=null;ui.why=null;ui.reasonText=null
 ui.draft=type==='raise'?{type,to}:{type}
 if(lev===1||lev===2||type==='raise'||(type==='call'&&l.call===g.players[0].stack)||type==='fold'&&l.check){
  render()
  if(type==='raise'&&lev)fly(pricing(g,to))
  if(globalThis.visualViewport&&room.scrollHeight>visualViewport.height+1)requestAnimationFrame(()=>$('.dock').scrollIntoView({block:'end'}))
 }else commit()
}
let rangeFrame=0
function size(to,slide=false){
 if(rangeFrame){cancelAnimationFrame(rangeFrame);rangeFrame=0}
 if(ui.draft?.type!=='raise')return
 const l=legal(s.g)
 ui.draft.to=Math.max(l.min,Math.min(l.max,to))
 const el=$('#range')
 el.value=ui.draft.to
 const template=document.createElement('template')
 template.innerHTML=actionDraft(s.g,'raise',ui.draft.to,levelHere())
 for(const sel of ['#amount','.preview','[data-do="confirm"]'])$(sel).innerHTML=template.content.querySelector(sel).innerHTML
 const box=$('.forecast'),stage=$('.stage')
 if(box&&stage){
  const price=pricing(s.g,ui.draft.to)
  cancelTransfers()
  box.innerHTML=forecast(price,stage.clientWidth,stage.clientHeight)
  if(!slide)fly(price)
  measure(500)
 }
}
function commit(){
 if(!ui.draft||s.g.actor!==0||picking)return
 cancelTransfers()
 picking=true
 try{
  const lev=levelHere(),action=ui.draft,at=s.g.history.length
  const thought=ui.why==null?null:reflect(view(s.g,0),action,ui.why)
  const v=view(s.g,0)
  const move=play(data,s,action)
  if(thought){
   move.reason=intentions(action.type)[ui.why]
   move.thought=thought
  }
  if(ui.reasonText){
   move.reasonText=ui.reasonText
   const analysis=examineReason(v,action,ui.reasonText)
   move.thought=analysis.feedback
   move.reflection=analysis.reflection
   move.skill=analysis.skill
  }
  if(!s.sim&&(move.reason||move.reasonText)){
   note(data.mentor,move.skill||liveSkill(v),{kind:'reason',reason:move.reasonText||move.reason,reflection:move.reflection,context:'Hand '+s.num+' · '+streets[v.street]+' · '+move.label})
  }
  recordInsight(data.mentor,s,move,ui.confidence9)
  ui.draft=null
  if(lev===2||lev===1&&(move.good===false||move.thought))ui.feedback=move.thought||move.feedback
  if(!s.sim&&lev===2&&action.type!=='fold'&&!s.asked&&!s.readTaken&&['flop','turn'].includes(move.snapshot.street)&&s.num%2===0&&s.g.players.filter(p=>!p.folded).length>1){
   ui.pending=true;s.asked=true
  }
  save();render()
  animateEntries(s.g,at)
 }finally{picking=false}
}
function prediction(){
 const m=ui.predict
 return '<div class="bubble"><div class="bubbleHead">Predict the next card</div><div class="message">'+teach(m.reply||'You have '+evaluate([...s.g.players[0].cards,...s.g.board]).detail.toLowerCase()+'. Is the chance of moving up a hand category on the next card at least 50%?')+'</div></div>'+
 (m.reply?btn('continue','Continue','primary full'):btn('predict:show','Show me how · unscored','textBtn')+'<div class="buttons end">'+btn('predict:yes','50% or more','secondary')+btn('predict:no','Under 50%','secondary')+'</div>')
}
function proceed(){
 ui.feedback=null;ui.peek=false
 if(ui.pending){ui.pending=false;ui.predict={}}
 else ui.predict=null
 render()
}
function show(path,replace=false,restore=false){
 if(path!=='talk')stopTalk()
 if(['coach','talk','hand','ranks','pot','history','lesson','seat','lens9'].includes(path.split(':')[0]))ui.assisted=true
 if(current()==='read'&&path!=='read'&&ui.read&&!ui.read.result)ui.read.help=2
 if(current()==='lesson'&&path!=='lesson'&&!restore&&ui.lesson&&!['demo','intro'].includes(ui.lesson.step))help(data.mentor,ui.lesson,path==='ranks'?3:1)

 if(ui.teaching)speak('',data.prefs)
 clearTimeout(timer)
 if(stack.length&&!restore)stack.at(-1).scroll=modal.scrollTop
 if(restore&&path==='lesson')ui.lesson=stack.at(-1)?.lesson
 if(replace)stack.pop()
 if(!restore)stack.push({key:path,scroll:0,...(path==='lesson'?{lesson:ui.lesson}:{})})
 const isTalk=path==='talk'
 const context=isTalk?mentorContext():null
 const extra=path==='academy9'?['Academy',academyPanel(data.mentor,ui.academy9,s)]:
 path==='insight9'?['My notebook',insightPanel(data.mentor,ui.insight9,s)]:
 path==='lens9'?['Explore this hand',lensPanel(ui.lensView9,ui.lens9)]:null
 modal.classList?.toggle('rcExtended9',!!extra||path==='pace9')
 const [title,html]=extra?extra:path==='read'?readPanel(ui.read,view(s.g,0)):isTalk?['Ask the coach',talkPanel(context)]:path.startsWith('snapshot:')?inspectDecision(path.slice(9)):panel(path,data,s,ui)
 let content=html
 modal.classList?.toggle('rcTalk',isTalk)
 modal.classList?.toggle('classroom',path==='lesson')

 if(s.mode==='night'&&!s.ended)content=content.replace(/<button [^>]+class="term"[^>]*>([^<]+)<\/button>/g,'$1')
 modal.classList?.toggle('reader',['coach','hand','pot','street','blinds','decision','seat'].includes(path.split(':')[0]))
 modal.innerHTML='<div class="bar">'+(stack.length>1?btn('back','Back','textBtn'):'')+'<h2 id="modalTitle">'+title+'</h2>'+ib('close','X','Close')+'</div><div class="content">'+content+'</div>'
 if(!modal.open)modal.showModal()
 modal.scrollTop=stack.at(-1)?.scroll||0
 if(isTalk)afterTalk(context)
}
function back(){
 stack.pop()
 if(stack.length)show(current(),false,true)
 else close()
}
function close(redraw=true){
 stopTalk();ui.lesson=null
 stack=[]
 if(modal.open)modal.close()
 if(redraw)render()
}
function refresh(){show(current(),true)}
function resetUI(){
 endLesson();tone('clear')
 close(false);ui={start:true};save();render();tone('opening')
}
// Review stays attached to the selected hand. A snapshot can only see the
// decision as it was, even after the rest of that hand has been dealt.
function coachSeat(){
 const section=stack.findLast(a=>/^(past:|snapshot:|review$|decision$)/.test(a.key))?.key||''
 const [n,i]=(section.split(':')[1]||'').split('-').map(Number)
 const hand=s.sim?s:n&&n!==s.num?s.log?.find(h=>h.num===n):s
 const snapshot=section.startsWith('snapshot:')||section==='decision'
 const index=Number.isInteger(i)?i:hand?.decisions.length-1
 const d=hand?.decisions[index]
 return {hand,index,d,snapshot,g:snapshot&&d?d.snapshot:hand?.g||s.g}
}
function mentorContext(){
 const {hand,d,snapshot,g}=coachSeat()
 const v=view(g,0),l=stack.some(a=>a.key==='lesson')?ui.lesson:null
 const q=l&&validate(l.q)?l.q:null
 const decision=!q&&d?{view:view(d.snapshot,0),action:{...d.action},label:d.label}:null
 const showdown=!q&&!snapshot?publicShowdown(g):null
 return {s,data,ui,show,refresh,close,notify,save,tool:coachTool,view:v,q,m:data.mentor,thinking:true,
  reasonDraft:ui.reasonText||'', proposal9:ui.draft?.type,
  handNumber:hand?.num,phase:l?.step,decision,showdown,reviewing:!q&&g!==s.g&&!!d,
  key:q?.key||liveSkill(v),simple:!!(q&&['straight','sequence','flush'].includes(q.key)&&!l.change&&(l.step==='intro'||l.step==='demo'&&q.index===0)),changed:!!l?.change,organized:!!l?.organize,selected:l?.result||q?.type==='sort'?l.selected:undefined,answered:!!l?.result,
  reason:ui.draft&&!q&&hand===s&&!snapshot?text=>{ui.why=null;ui.reasonText=text.slice(0,600);close();notify('Reason saved with this draft.')}:null}
}
function coachTool(raw){
 const t=checkedTool(raw)
 if(!t)return
 const l=mentorContext().q?ui.lesson:null
 switch(t.type){
 case 'later':{
  const due=scheduleLater(data.mentor,t.key)
  if(due){
   save();back();notify('Review · '+skills[t.key].title+' · '+new Date(due).toLocaleDateString(undefined,{month:'short',day:'numeric'}))
  }
  return
 }
 case 'guidance':{
  data.mentor.preferences.intensity=({more:'guided',less:'quiet',off:'quiet',auto:'adaptive'})[t.value]
  if(s.mode==='practice')data.prefs.level=0
  ui.welcome=null
  save();back()
  notify(({more:'Guided coaching',less:'Ask whenever you want a hand.',off:'Coaching on demand',auto:'Adaptive coaching'})[t.value])
  return
 }
 case 'restore':close(false);endLesson();render();return
 case 'night':action('setup:night');return
 case 'replay':{
  const focus=coachSeat()
  const hand=focus.d?focus.hand:[...(s.log||[])].reverse().find(h=>h.decisions.length)
  if(hand)show('snapshot:'+hand.num+'-'+(focus.d?focus.index:hand.decisions.length-1))
  else notify('Make a decision first. You can compare alternatives afterwards.')
  return
 }
 case 'study':{
  if(coachSeat().g!==s.g){
   const {hand,d,index}=coachSeat()
   if(d)show('snapshot:'+hand.num+'-'+index)
   else openLesson(request(data.mentor,({0:'five',1:'danger',3:'odds',4:'outs'})[t.page],{phase:'demo'}))
   return
  }
  if(s.g.actor!==0||s.g.result||ui.draft||s.mode==='night')return t.page===0?show('hand'):openLesson(request(data.mentor,({1:'danger',3:'odds',4:'outs'})[t.page],{phase:'demo'}))
  close(false);endLesson()
  ui.teaching=study(view(s.g,0))
  const v=ui.teaching.v
  if(t.rank&&[3,4].includes(v.board.length)){
   const seen=[...v.board,...v.players[0].cards]
   const all=deck().filter(c=>!seen.includes(c)),outs=all.filter(c=>c[0]===t.rank)
   if(outs.length)ui.teaching.draw={all,outs,choice:0,hypothetical:true}
  }
  explainHere(t.page)
  return
 }
 case 'hint':if(l){back();assist('hint')}return
 case 'next':if(l){back();assist('another')}else action('learn:next');return
 case 'plan':action('plan');return
 case 'demo':case 'practice':{
  const index=t.index??(l?.key===t.key?l.q.index+1:undefined)
  const opts=t.type==='demo'?{phase:'demo',index}:t.independent?{phase:'test',diagnostic:true,index}:t.harder?{phase:'transfer',diagnostic:true,index:Math.max(4,index||0)}:{index,path:false}
  const next=request(data.mentor,t.key,opts)
  if(t.changed&&next)next.change=true
  if(l)back()
  openLesson(next);return
 }
 }
}
function openLesson(l,retain=false){
 if(!l){notify('This example couldn’t be verified. Please try another.');return}
 const focus=retain&&document.activeElement?.dataset?.do
 const scroll=retain?modal.scrollTop:0
 ui.lesson=l
 save();show('lesson',current()==='lesson')
 if(retain){
  modal.querySelector?.('.lesson')?.classList?.add('steady')
  if(focus&&/^[a-z0-9:-]+$/.test(focus))modal.querySelector?.('[data-do="'+focus+'"]:not(:disabled)')?.focus?.({preventScroll:true})
  modal.scrollTop=scroll
 }
}
function assist(what){
 const l=ui.lesson,m=data.mentor
 if(!l||current()!=='lesson'||!validate(l.q))return
 l.excluded=false
 const q=l.q
 switch(what){
 case 'flag':{
  if(l.result?.eligible&&(!m.undo||m.undo.key!==l.key||m.undo.variation!==q.index)){
   l.flagMessage='There is a newer response. Only the most recent response can be undone.'
   openLesson(l);return
  }
  note(m,l.key,{kind:'invalid',variation:q.index,retract:!!l.result})
  if(l.undo){
   data.progress[l.undo.topic]=l.undo.progress
   if(l.undo.event&&s.events.at(-1)===l.undo.event)s.events.pop()
  }
  m.flagged=[...(m.flagged||[]),{key:l.key,index:q.index,at:Date.now()}].slice(-30)
  const fresh=advanceLesson(m,l,'another')
  if(fresh)fresh.excluded=true;openLesson(fresh);return
 }
 case 'menu':l.help=!l.help;openLesson(l,true)
  if(l.help)modal.querySelector?.('.lessonHelp')?.scrollIntoView?.({block:'nearest'})
  return
 case 'check':{
  const e=check(m,l)
  if(!e)return
  const topic=l.key==='duel'?1:skills[l.key].topic
  if(e.eligible&&!e.assistance&&!s.sim){
   const progress=JSON.parse(JSON.stringify(data.progress[topic]))
   if(!s.ended)evidence(data,s,topic,e.correct)
   else record(data.progress,topic,e.correct)
   l.undo={topic,progress,event:!s.ended?s.events.at(-1):null}
  }
  data.indices[l.key==='duel'?12:topic]=q.index+1
  tone('flip');openLesson(l,true)
  modal.querySelector?.('.lessonHint')?.scrollIntoView?.({block:'nearest'})
  return
 }
 case 'hint':
  if(['intro','demo'].includes(l.step)||l.result)return assist('alt')
  l.hint=Math.min(4,Math.max(l.hint,l.step==='guided'?1:0)+1)
  l.help=false;help(m,l,l.hint);l.alternate=0;break
 case 'lost':case 'alt':
  l.alternate=l.alternate%3+1;l.help=false
  if(l.alternate===3&&l.step!=='demo'){
   const simple=advanceLesson(m,l,'show')
   if(simple)simple.alternate=1
   openLesson(simple);return
  }
  if(l.step==='demo'&&l.alternate===2&&(q.changed||q.changedPot))l.change=!l.change
  help(m,l,Math.min(4,l.alternate+1));break
 case 'organize':if(l.step==='demo'&&l.key==='house'){l.organize=!l.organize;tone('cards')}break
 case 'change':if(l.step==='demo'){l.change=!l.change;tone('flip')}break
 case 'next':
  if(l.plan&&Date.now()>=l.plan){show('practiceReview',true);return}
  if(l.plan&&l.result?.correct&&!l.assistance&&l.result.eligible&&['transfer','recall'].includes(l.step)){
   const key=nextAcademy9(m,l.plan,l.key)
   if(key){openLesson(request(m,key,{path:true,plan:l.plan}));return}
  }
  // fall through
 default:{
  const next=advanceLesson(m,l,what)
  if(!next)return
  tone('cards');openLesson(next);return
 }
 }
 openLesson(l)
}
function manageMemory(x){
 const m=data.mentor
 if(x==='export'){
  const url=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='River-Club-learning.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
 }else if(x==='reset')show('clearLearning')
 else if(x==='confirm'){
  data.mentor=initMemory();ui.lesson=null;ui.talk=null;ui.welcome=null;ui.academy9=null;ui.insight9=null
  save();close();notify('Mentor memory cleared.')
 }else if(x==='style'||x==='intensity'){
  const values=x==='style'?['visual','brief','detail']:['adaptive','guided','quiet','think']
  m.preferences[x]=values[(values.indexOf(m.preferences[x])+1)%values.length];save();refresh();const d=modal.querySelector?.('[data-do="memory:style"]')?.closest('details');if(d)d.open=true
 }
}
function inspectDecision(x){
 const [n,i]=x.split('-').map(Number)
 const hand=s.sim?s.original:n===s.num?s:s.log?.find(h=>h.num===n)
 const d=hand?.decisions?.[i]
 if(!d)return ['Decision unavailable',btn('back','Back','textBtn')]
 return ['Hand '+n+' · At your turn',(!s.sim?btn('talk','Ask about this decision','secondary full'):'')+btn('lens9:lines','Try another decision','secondary full')+reflection(view(d.snapshot,0),d.action,d.label)+(hand.g.result?btn('branch:'+x,'Replay from here','primary full'):'')]
}

function action(path,arg){
 const [page,x]=path.split(':'),a=Number(x)
 const g=s.g
 if(s.mode==='night'&&!s.ended&&['pace9','insight9','academy9','lens9','confidence9'].includes(page))return
 switch(page){
 case 'pace9':{
  if(!x){if(!s.sim)show(page);return}
  if(!Object.hasOwn(modes9,x))return
  data.mentor.preferences.intensity=x
  if(s.mode==='practice')data.prefs.level=0
  ui.welcome=null
  save();close();notify(modes9[x][0]);return
 }
 case 'lens9':{
  if(current()==='lens9'&&typeof arg==='string'){
   if(lensAction(ui.lensView9,ui.lens9,arg)){
    if(/^(?:flop|rival|predict|reset|card)/.test(arg))tone('flip')
    refresh()
   }
   return
  }
  const {g:source}=coachSeat()
  const v=view(source,0)
  const line=current()==='talk'?ui.talk?.history.at(-1):null
  ui.lensView9=v
  ui.lens9=x==='edit'&&line?.change?{index:line.change.index,card:line.change.card}:
    {pane:['lines','odds','edit'].includes(x)?x:'compare'}
  show(page);return
 }
 case 'insight9':
 case 'academy9':{
  if(s.sim)return
  const m=data.mentor,academy=page==='academy9'
  if(current()!==page||!ui[page])ui[page]={}
  const choice=arg||x||(academy?'home':'journal')
  const result=academy?academyAction(m,ui[page],choice,s,$('#teachBack9')?.value):
   insightAction(m,ui[page],choice,s,$('#note9')?.value)
  save()
  if(result?.lesson&&Object.hasOwn(skills,result.lesson)){
   if(result.plan)ui.practiceStart=Date.now()
   openLesson(request(m,result.lesson,{path:true,plan:result.plan||0}));return
  }
  if(result?.graduate){action('setup:night');return}
  if(result?.replay){show('snapshot:'+result.replay);return}
  show(page,current()===page)
  if(choice==='save')modal.querySelector?.('.rcInsight [role="status"]')?.scrollIntoView?.({block:'nearest'})
  return
 }
 case 'confidence9':if(ui.draft&&['high','low'].includes(x)){ui.confidence9=ui.confidence9===x?null:x;render()}break
 case 'read':{
  if(s.sim||s.mode==='night'||s.ended||g.actor!==0)return
  if(!x&&ui.invitation&&!s.readTaken){
   finishInvitation(s);ui.read={...ui.invitation,askConfidence:s.num%5===2};save();show('read')
  }else if(current()==='read'&&ui.read&&!ui.read.result){
   if(x==='hint'||x==='show')note(data.mentor,ui.read.key,{kind:'help',assistance:x==='show'?4:2,context:'Live hand '+s.num+' · '+g.street})
   if(x==='high'||x==='low')ui.read.confidence=ui.read.confidence===x?null:x
   else if(x==='hint')ui.read.help=2
   else if(x==='show')ui.read.result={shown:true}
   else if(/^[0-3]$/.test(x))answerRead(s,data.mentor,ui.read,view(g,0),a)
   save();refresh()
  }
  break
 }
 case 'reveal':if(ui.teaching&&projection(ui).guess){ui.teaching.answers[ui.teaching.index]='shown';changeStudy()}break
 case 'look':inspect();break
 case 'case':case 'cycle':case 'guess':case 'math':case 'sample':case 'topicStudy':case 'out':explore(page==='topicStudy'?'topic':page,x);break
 case 'teach':explainHere(x);break
 case 'pick':endLesson();pick(x);break
 case 'reason':ui.confidence9=null;ui.reasonText=null;ui.why=ui.why===a?null:a;render();break
 case 'confirm':commit();break
 case 'cancel':cancelTransfers();ui.draft=null;render();break
 case 'less':case 'more':case 'size':size(page==='size'?a:ui.draft.to+(page==='less'?-1:1));break
 case 'peek':ui.assisted=true;endLesson();if(!ui.draft&&!ui.predict&&!ui.feedback){ui.peek=!ui.peek;render()}else show('hand');break
 case 'highlight':endLesson();ui.draft=null;ui.peek=true;close();break
 case 'continue':proceed();break
 case 'predict':{
  if(!ui.predict||ui.predict.reply)return
  const all=[...g.board,...g.players[0].cards],p=improvements(all)
  const correct=(p.next>=.5)===(x==='yes')
  if(x!=='show'&&data.mentor.skills.chance.introduced)evidence(data,s,7,correct)
  ui.predict.reply=(x==='show'?'Count the cards that move you up a category. ':correct?'Good read. ':'Take another look. ')+p.outs.length+' of '+(52-all.length)+' unseen cards improve your category. That’s '+(p.next*100).toFixed(1)+'% on the next card. This is separate from winning.'
  save();render();break
 }
 case 'skip':cancelTransfers();tone('clear');ui.peek=false;ui.skip=true;render();break
 case 'next':
  if(!g.result||s.sim||s.ended)break
  deal(data);resetUI()
  if(s.refills.length)notify('Refilled to 1,000 · '+s.refills.join(', '))
  break
 case 'branch':{
  const [num,i]=x.split('-').map(Number)
  const hand=s.sim?s.original:data.session.log.find(h=>h.num===num)
  if(!hand)break
  s=rewind(hand,i);resetUI();break
 }
 case 'again':show('rewind');break
 case 'return':s=data.session;resetUI();if(s.ended)show('summary');break
 case 'end':s.ended=true;ui={};close(false);save();render();show('summary');break
 case 'start':begin(data,x,ui.count);s=data.session;resetUI();break
 case 'setup':ui.count=x==='night'?5:s.n;show(path);break
 case 'level':data.prefs.level=a;save();refresh();break
 case 'count':ui.count=a;refresh();break
 case 'sound':data.prefs.sound=!data.prefs.sound;tone('power');save();render();notify(data.prefs.sound?'Sound on':'Sound off');break
 case 'pref':data.prefs[x]=!data.prefs[x];if(x==='voice'&&!data.prefs.voice)speak('',data.prefs);save();refresh();if(['sound','voice','haptics'].includes(x))tone('power');break
 case 'talk':
  if(s.mode==='night'&&!s.ended)return
  if(x&&current()==='talk')handleTalk(mentorContext(),x)
  else show('talk')
  break
 case 'drill':
  if(a===12)openLesson(request(data.mentor,'duel'))
  else if(Number.isInteger(a)&&a>=0&&a<12)show(path)
  break
 case 'revisit':{
  const [skill,n]=x.split('-')
  openLesson(request(data.mentor,skill,{phase:'demo',index:Number(n)}));break
 }
 case 'pattern':openLesson(request(data.mentor,'order',{phase:'guided',index:a}));break
 case 'learn':case 'test':{
  ui.welcome=null
  openLesson(request(data.mentor,x,page==='test'?{diagnostic:true}:{path:x==='next'||x==='weak'}))
  break
 }
 case 'plan':ui.practiceStart=Date.now();openLesson(request(data.mentor,'next',{plan:ui.practiceStart+300000,path:true}));break
 case 'aid':assist(x);break
 case 'memory':manageMemory(x);break
 case 'mark':if(current()==='lesson'&&ui.lesson){toggle(ui.lesson,a);tone(ui.lesson.q.type==='chips'?'chip':'tap');openLesson(ui.lesson,true)}break
 case 'certainty':if(current()==='lesson'&&ui.lesson){ui.lesson.confidence=x;openLesson(ui.lesson,true)}break
 case 'tutor':if(s.g.actor===0&&!s.g.result&&!ui.draft){close(false);explainHere(x)}else notify('You can explore the table on your turn.');break
 case 'back':back();break
 case 'close':close();break
 default:show(path)
 }
}
// A short tap still opens the hand reader. A hold is purely an inspection.
let hold=null,suppress=null,lock=null
function lower(){
 if(!lock)return
 lock.stage.classList.remove('inspecting')
 lock.stage.querySelector?.('[data-do="look"]')?.setAttribute('aria-pressed','false')
 inspectScene(false)
 lock=null
 tone('lower')
}
function inspect(){
 if(lock){lower();return}
 if(s.g.players[0].folded||hold||modal.open)return
 const stage=$('.stage')
 if(!stage?.classList)return
 stage.style?.setProperty('--tilt','0deg')
 lock={stage,x:0,y:0}
 stage.querySelector?.('[data-do="look"]')?.setAttribute('aria-pressed','true')
 stage.classList.add('inspecting')
 inspectScene(true);tone('flip');measure(600)
 notify(reduced()?'Inspecting · Tap again to lower':matchMedia('(pointer:coarse)').matches?'Drag on your cards to tilt':'Arrow keys tilt · Esc to lower')
}
function tilt(target,x,y){
 if(reduced())return
 inspectScene(true,x,y)
 target.stage.style.setProperty('--tilt',Math.max(-8,Math.min(8,x*8))+'deg')
 measure(550)
}
function release(){
 if(!hold)return
 clearTimeout(hold.timer)
 if(hold.on){
  inspectScene(false);tone('lower');measure(500)
  hold.stage.classList.remove('inspecting')
  suppress=hold.button
  setTimeout(()=>{suppress=null},450)
 }
 hold=null
}
document.addEventListener('pointerdown',e=>{
 if(e.button!==0||hold||!e.isPrimary)return
 suppress=null
 const button=e.target.closest('.me')
 if(lock&&button){
  hold={stage:lock.stage,button,id:e.pointerId,x:e.clientX,y:e.clientY,on:true}
  lock.stage.querySelector?.('[data-do="look"]')?.setAttribute('aria-pressed','false')
  lock=null
  try{button.setPointerCapture?.(e.pointerId)}catch{release()}
  return
 }
 if(lock&&!e.target.closest?.('[data-do="look"]'))lower()
 if(!button||s.g.players[0].folded||modal.open)return
 const stage=button.closest('.stage')
 hold={stage,button,id:e.pointerId,x:e.clientX,y:e.clientY}
 hold.timer=setTimeout(()=>{
  if(!button.isConnected){release();return}
  hold.on=true
  stage.classList.add('inspecting')
  try{button.setPointerCapture?.(hold.id)}catch{release();return}
  stage.style?.setProperty('--tilt','0deg')
  inspectScene(true);tone('flip');measure(700)
 },280)
})
document.addEventListener('pointermove',e=>{
 if(lock&&e.pointerType==='mouse'){
  const r=lock.stage.getBoundingClientRect()
  tilt(lock,2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1)
 }
 if(!hold||e.pointerId!==hold.id)return
 const dx=(e.clientX-hold.x)/94,dy=(e.clientY-hold.y)/86
 if(!hold.on&&Math.hypot(dx,dy)>.17){release();return}
 if(hold.on)tilt(hold,dx,dy)
})
for(const type of ['pointercancel','pointerup','lostpointercapture'])document.addEventListener(type,e=>{if(hold?.id===e.pointerId)release()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();lower()}})
document.addEventListener('contextmenu',e=>{if(e.target.closest('.me'))e.preventDefault()})
document.addEventListener('click',e=>{
 const target=e.target.closest('button[data-do]')
 if(target&&!target.disabled){
  if(target===suppress){suppress=null;return}
  if(!/^(sound|pref:(voice|haptics|sound))$/.test(target.dataset.do))tone('press')
  action(target.dataset.do,target.dataset.arg)
 }
 else if(e.target===modal){
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }
})
document.addEventListener('change',e=>{
 if(e.target.id==='range'&&ui.draft?.type==='raise'){
  if(rangeFrame)size(+e.target.value,true)
  if(s.mode!=='night')fly(pricing(s.g,ui.draft.to))
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='range'&&ui.draft?.type==='raise'){
  const draft=ui.draft
  draft.to=+e.target.value
  if(typeof requestAnimationFrame!=='function')size(draft.to,true)
  else if(!rangeFrame)rangeFrame=requestAnimationFrame(()=>{
   rangeFrame=0
   if(ui.draft===draft)size(draft.to,true)
  })
 }
 if(e.target.id==='find'){
  const filter=e.target.value.toLowerCase().trim()
  for(const t of modal.querySelectorAll('.grid button'))t.hidden=!t.textContent.includes(filter)
 }
})
modal.addEventListener('cancel',e=>{e.preventDefault();back()})
document.addEventListener('keydown',e=>{
 if(modal.open||$('.rcStudio[open]')||e.altKey||e.ctrlKey||e.metaKey||(e.target?.tagName==='INPUT'&&e.key!=='Escape'))return
 if(e.key==='i'||e.key==='I'){if(!e.repeat)inspect();return}
 if(lock){
  if(e.key==='Escape'){lower();return}
  if(e.key?.startsWith('Arrow')){
   e.preventDefault()
   const clamp=x=>Math.min(1,Math.max(-1,x))
   lock.x=clamp(lock.x+(e.key==='ArrowRight'?.6:e.key==='ArrowLeft'?-.6:0))
   lock.y=clamp(lock.y+(e.key==='ArrowDown'?.6:e.key==='ArrowUp'?-.6:0))
   tilt(lock,lock.x,lock.y);return
  }
 }
 if(e.key==='Escape'){endLesson();ui.draft=null;ui.peek=false;render()}
})
let moved
document.addEventListener('dragstart',e=>{moved=e.target.closest?.('[data-sort]')?.dataset.sort})
document.addEventListener('dragover',e=>{if(moved!=null&&e.target.closest?.('[data-sort]'))e.preventDefault()})
document.addEventListener('drop',e=>{
 const target=e.target.closest?.('[data-sort]')?.dataset.sort,l=ui.lesson
 if(moved==null||target==null||!l||l.result||l.q.type!=='sort')return
 e.preventDefault()
 const order=[...new Set([...l.selected,...l.q.options.map((_,i)=>i)])]
 if(moved===target)return
 const position=order.indexOf(+target)
 order.splice(order.indexOf(+moved),1);order.splice(position,0,+moved)
 l.selected=order;moved=null;openLesson(l,true)
})
document.addEventListener('dragend',()=>{moved=null})
save()
if(demoMode)studio(sound=>{data=initial();data.mentor=initMemory();data.prefs.sound=sound;begin(data);s=data.session;resetUI()})
else render()
if(s.ended)show('summary')
if(isolated&&typeof URLSearchParams!=='undefined'){
 const params=new URLSearchParams(mode),subject=params.get('lesson')
 if(Object.hasOwn(skills,subject))openLesson(request(data.mentor,subject,{index:Math.min(999,Math.max(0,parseInt(params.get('example'))||0)),diagnostic:true}))
}
if(unavailable)notify('Storage unavailable. Keep this tab open to keep playing.')
