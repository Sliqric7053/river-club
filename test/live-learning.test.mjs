import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readTask,inviteRead,readPanel,answerRead,finishInvitation} from '../dist/recall.js'
import {view,legal,act,advance} from '../dist/engine.js'
import {initial,begin,play,tick} from '../dist/session.js'
import {initMemory,note,scheduleLater} from '../dist/memory.js'
import {examineReason} from '../dist/reflection.js'
import {deck,evaluate} from '../dist/cards.js'
import {study,studyDock,turnPage,studyCopy} from '../dist/study.js'
import {btn} from '../dist/ui.js'
import {request,advanceLesson,toggle,check} from '../dist/learning.js'
const day=86400000,clock=day*7000
function deal(){
 const data=initial()
 begin(data,'guided',4)
 const s=data.session
 while(s.g.street==='preflop'||s.g.actor!==0){
  if(s.g.actor<0)advance(s.g)
  else act(s.g,{type:legal(s.g).call?'call':'check'})
 }
 return {s,v:view(s.g,0)}
}
function taught(){
 const m=initMemory()
 const l=request(m,'suit',{},clock)
 const demo=advanceLesson(m,l,'show',clock+20)
 const guide=advanceLesson(m,demo,'guided',clock+50)
 toggle(guide,guide.q.options.findIndex(x=>String(x).toLowerCase().includes('diamonds')))
 assert.equal(check(m,guide,clock+80)?.correct,true)
 return m
}
test('The same first deal offers a suit check only after teaching. Hints, repeats, and progress stay separate from the pot',()=>{
 const {s,v}=deal(),before=JSON.stringify(s)
 assert.equal(inviteRead(s,v,initMemory(),1,clock+100),null)
 for(const help of [0,2]){
  const m=taught(),q=inviteRead(s,v,m,1,clock+100)
  assert.equal(q.key,'suit')
  assert.equal(q.answer,'♥ Hearts')
  assert.doesNotMatch(readPanel(q,v)[1],/Shared cards/)
  assert.match(readPanel(q,v)[1],/lit/)
  q.help=help
  answerRead(s,m,q,v,q.choices.indexOf(q.answer),clock+200)
  const saved=initMemory(JSON.parse(JSON.stringify(m)))
  assert.equal(saved.skills.suit.liveSuccess,help?0:1)
  assert.equal(saved.skills.suit.liveAssisted,help?1:0)
  assert.equal(saved.skills.suit.independent,help?0:1)
  assert.equal(inviteRead(s,v,saved,1,clock+3*day),null)
  assert.equal(JSON.stringify(s),before)
 }
})
test('No result evidence from a changed deal, altered answer or prompt, poker night, simulation, or unintroduced skill',()=>{
 const {s,v}=deal(),m=taught()
 const q=inviteRead(s,v,m,1,clock+100)
 const initial=JSON.stringify(m)
 for(const tweak of [{answer:'clubs'},{prompt:'wrong?'},{choices:[]},{id:'invalid'},{why:'wrong'}])
  answerRead(s,m,{...q,...tweak},v,0)
 answerRead({...s,sim:true},m,{...q},v,0)
 answerRead({...s,mode:'night'},m,{...q},v,0)
 answerRead(s,m,{...q},{...v,board:['8c','4c','2h']},0)
 answerRead(s,m,{...readTask(v,'pair')},v,0)
 assert.equal(JSON.stringify(m),initial)
 assert.equal(inviteRead(s,v,m,3),null)
 assert.equal(inviteRead({...s,mode:'night'},v,m,1),null)
 assert.equal(inviteRead({...s,readTaken:true},v,m,1),null)
 assert.equal(readTask({...v,board:['9c','9c','2h']},'suit'),null)
})
test('Live challenge answers agree with explicit five-card enumeration from public cards only',()=>{
 const {v}=deal()
 const pool=deck()
 for(let n=0;n<100;n++){
  const cards=Array.from({length:7},(_,i)=>pool[(n*9+i*(n%2?7:5))%52])
  const w={...v,street:'river',board:cards.slice(2),players:[{...v.players[0],cards:cards.slice(0,2)},...v.players.slice(1)]}
  const hands=cards.flatMap((c,i)=>cards.slice(i+1).map(d=>evaluate(cards.filter(x=>x!==c&&x!==d))))
  assert.equal(readTask(w,'order').answer,evaluate(cards).name)
  assert.equal(readTask(w,'straight').answer==='Yes',hands.some(h=>[4,8].includes(h.rank)))
  assert.equal(readTask(w,'flush').answer==='Yes',hands.some(h=>[5,8].includes(h.rank)))
  for(const key of ['five','pair','rank','suit','streets','order','straight','flush']){
   const q=readTask(w,key)
   assert.equal(q.choices.filter(x=>x===q.answer).length,1)
  }
 }
 for(const key of ['outs','chance']){
  const cs=[...v.players[0].cards,...v.board]
  const outs=pool.filter(x=>!cs.includes(x)&&evaluate([...cs,x]).rank>evaluate(cs).rank)
  assert.equal(readTask(v,key).answer,key==='outs'?String(outs.length):Math.round(100*outs.length/47)+'%')
 }
})
test('Pricing, help and explanation rely on the current betting round. A saved reason is never a skill grade',()=>{
 const {s,v}=deal()
 act(s.g,{type:'check'})
 act(s.g,{type:'raise',to:30})
 while(s.g.actor!==0)act(s.g,{type:'call'})
 const bet=view(s.g,0),action={type:'call'}
 assert.equal(readTask(bet,'odds').answer,Math.round(3000/(bet.pot+30))+'%')
 assert.equal(readTask(bet,'raise').answer,''+legal(bet).min)
 assert.equal(readTask({...bet,pot:bet.pot+1},'odds'),null)
 assert.equal(examineReason(bet,action,'I already committed chips').reflection,'revisit')
 assert.equal(examineReason(bet,action,'It costs 30 to call').reflection,'considered')
 assert.equal(examineReason(bet,action,'It costs 300 to call').reflection,'revisit')
 assert.equal(examineReason(bet,action,'I ignore my earlier invested chips').reflection,'considered')
 assert.equal(examineReason(v,action,'idk').reflection,'unclear')
 const m=taught()
 note(m,'call',{kind:'reason',reason:'I already committed chips',reflection:'revisit'},clock+200)
 assert.equal(m.skills.call.attempts,0)
 assert.equal(m.skills.call.introduced,false)
 assert.equal(scheduleLater(m,'call',clock+500),clock+500+day)
 assert.equal(scheduleLater(m,'call',clock+800),clock+500+day)
 const ui={teaching:study(v)}
 turnPage(ui,2)
 assert.match(studyDock(ui,btn),/Show me/)
 ui.teaching.answers[ui.teaching.index]='shown'
 assert.doesNotMatch(studyCopy(ui)[0],/Correct|Look again/)
})

import {reply} from '../dist/converse.js'
import {create} from '../dist/engine.js'

test('Conversation previews current actions, limits and a possible opponent without reading another seat',async()=>{
 const data=initial()
 begin(data)
 const g=data.session.g,v=view(g,0),m=initMemory(),history=[]
 const before=JSON.stringify(g)
 const ask=async text=>{
  const line=await reply({text,view:v,m,key:'start',history})
  history.push({role:'user',text},{role:'assistant',...line})
  return line
 }
 const choices=await ask('What are my choices right now?')
 assert.match(choices.text,/call.*10.*fold.*raise.*20/i)
 assert.match((await ask('What if I call?')).text,/10.*15.*990.*25/)
 assert.match((await ask('What about raising?')).text,/20.*1000/)
 assert.match((await ask('Can I raise to 15?')).text,/cannot raise to 15/)
 assert.match((await ask('If I call, can I still raise later?')).text,/full raise.*reopen/i)
 assert.match((await ask('Which two cards should I keep?')).text,/keep both/i)
 assert.match((await ask('What good is a pair of queens?')).text,/Q♠.*Q♥/)
 const opponent=await ask('Can you show me a possible hand for Maya?')
 assert.match(opponent.text,/hidden.*could hold/i)
 assert.match(opponent.visual.title,/hypothetical/i)
 assert.equal(opponent.visual.rows.length,2)
 const other=await reply({text:'Can you show me a possible hand for Maya?',view:g,m,key:'start'})
 assert.deepEqual(other.visual,opponent.visual)
 assert.equal(JSON.stringify(g),before)
})
test('Conversation uses a stack-capped call, never promises a raise to a player with no chips left',async()=>{
 const g=create({dealer:0,stacks:[8,1000]})
 const v=view(g,0)
 assert.equal(legal(v).call,3)
 for(const [text,pattern] of [['What if I call?',/3.*0 left.*all-in/i],['Can I raise?',/cannot raise/i],['Can I still raise later if I call?',/could not raise/i]]){
  const line=await reply({text,view:v})
  assert.match(line.text,pattern)
 }
})
test('A real win after a fold suggestion keeps its original price and risk across a follow-up',async()=>{
 const data=initial()
 begin(data)
 const s=data.session
 for(const x of [{type:'raise',to:30},{type:'check'},{type:'check'}]){
  play(data,s,x)
  while(s.g.actor!==0&&!s.g.result)tick(data,s)
 }
 const decision={view:view(s.g,0),action:{type:'call'}}
 play(data,s,decision.action)
 while(!s.g.result)tick(data,s)
 assert.equal(s.g.result.payouts[0],208)
 const text='Why did you recommend folding when I won?'
 const first=await reply({text,view:view(s.g,0),decision})
 assert.match(first.text,/folding.*54.*100.*king|folding.*54.*100.*K♠/)
 assert.doesNotMatch(first.text,/9♣|10♣|Theo had/)
 const history=[{role:'user',text},{role:'assistant',...first}]
 const second=await reply({text:'But why a fold?',view:view(s.g,0),decision,history})
 assert.match(second.text,/54.*208.*26%/)
 assert.match(second.text,/weaker/)
 assert.doesNotMatch(second.text,/9♣|10♣|Theo had/)
})

test('Playing on declines the question without hiding later advice or affecting evidence',()=>{
 const {s,v}=deal(),m=taught()
 const before=JSON.stringify(m)
 assert.ok(inviteRead(s,v,m,1,clock+100))
 finishInvitation(s)
 assert.equal(inviteRead(s,v,m,1,clock+200),null)
 for(const num of [2,3])assert.equal(inviteRead({...s,num,readTaken:false},v,m,1,clock+day*num),null)
 assert.ok(inviteRead({...s,num:4,readTaken:false},v,m,1,clock+day*4))
 assert.equal(inviteRead({...s,num:4,readTaken:false},v,m,2,clock+day*4),null)
 assert.equal(JSON.stringify(m),before)
})
