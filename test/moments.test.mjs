import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,act,advance,legal} from '../dist/engine.js'
import {assess} from '../dist/coach.js'
import {initMemory,note,noteExplanation,teachingStyle,formatEvidence,calibration,probe,guidance} from '../dist/memory.js'
import {prepare,advanceLesson,check} from '../dist/learning.js'
import {journal,recapLearning,welcome} from '../dist/journal.js'
import {classroom} from '../dist/classroom.js'
import {reviewMoment,sessionMoment,liveOpportunity} from '../dist/moments.js'
import {examineReason} from '../dist/reflection.js'
import {readTask,inviteRead,answerRead,readPanel} from '../dist/recall.js'
import {panel} from '../dist/panels.js'
import {initial} from '../dist/session.js'
import {message} from '../dist/ui.js'

const now=Date.UTC(2026,0,1), day=86400000
const reload=m=>initMemory(JSON.parse(JSON.stringify(m)))
function attempt(m,key,variation,params={},time=now){
 if(!m.skills[key].introduced)note(m,key,{kind:'intro'},time)
 return note(m,key,{kind:'attempt',variation,correct:true,...params},time)
}

test('Explanation format follows observed fresh, unaided answers without learning a transcript or grading the explanation',()=>{
 for(const mode of ['words','visual']){
  let m=initMemory()
  const teach=()=>noteExplanation(m,'suit',mode,now)
  assert.equal(noteExplanation(m,'unknown','words',now),false)
  assert.equal(noteExplanation(m,'suit','untrusted text',now),false)
  teach()
  assert.equal(m.skills.suit.attempts,0)
  assert.equal(m.skills.suit.introduced,false)
  attempt(m,'suit',0,{assistance:1})
  assert.equal(m.skills.suit.after.length,0)
  attempt(m,'suit',1)
  assert.equal(teachingStyle(m,'suit',now),null)
  teach();attempt(m,'suit',1)
  assert.equal(m.skills.suit.after.length,1)
  m=reload(m)
  teach();attempt(m,'suit',2)
  assert.equal(teachingStyle(m,'suit',now),mode)
  assert.equal(teachingStyle(m,'rank',now),null)
  assert.equal(teachingStyle(m,'suit',now+91*day),null)
  assert.equal(m.skills.suit.independent,3)
  assert.match(journal(m,now),/2 of 2 right alone/)
  note(m,'suit',{kind:'invalid',retract:true,variation:2},now)
  assert.equal(teachingStyle(m,'suit',now),null)
  attempt(m,'suit',2)
  attempt(m,'suit',3,{correct:false})
  const guided=prepare(m,'suit',{phase:'guided',index:5},now)
  assert.equal(guided.hint,mode==='visual'?3:0)
  assert.equal(guided.alternate,mode==='words'?1:0)
  assert.equal(guided.assistance,mode==='visual'?3:1)
  const independent=prepare(m,'suit',{phase:'test',index:5},now)
  assert.equal(independent.hint+independent.alternate+independent.assistance,0)
  assert.equal(JSON.stringify(m).includes('untrusted text'),false)
 }
})

test('Seeing an explanation before an overdue review prevents false delayed recall. Guesses or stale cues cannot set a preferred format',()=>{
 const m=initMemory()
 attempt(m,'suit',0)
 noteExplanation(m,'suit','words',now+day)
 attempt(m,'suit',1,{confidence:'low'},now+day+1)
 assert.equal(m.skills.suit.retained,0)
 noteExplanation(m,'suit','words',now+day+2)
 attempt(m,'suit',2,{confidence:'low'},now+day+3)
 assert.equal(teachingStyle(m,'suit',now+day+4),null)
 assert.match(calibration(m,'suit',now+day+4),/unsure/)
 noteExplanation(m,'suit','words',now+day+5)
 attempt(m,'suit',3,{},now+day*2)
 assert.equal(formatEvidence(m,'suit',now+day*2).words.attempts,2)
 const demo=prepare(m,'rank',{phase:'demo',index:0},now)
 const retry=prepare(m,'rank',{phase:'test',index:demo.q.index},now+5)
 retry.selected=[...retry.q.answer]
 check(m,retry,now+10)
 assert.equal(m.skills.rank.after.length,0)
})
test('Two explicit, distinct confident misses prompt a check, never inferred from help or speed',()=>{
 const m=initMemory()
 const miss={correct:false,confidence:'high'}
 attempt(m,'rank',0,miss)
 attempt(m,'rank',0,miss)
 attempt(m,'rank',1,{...miss,assistance:1})
 assert.equal(calibration(m,'rank',now),'')
 attempt(m,'rank',2,miss)
 assert.match(calibration(m,'rank',now),/misses as sure/)
 assert.match(recapLearning(reload(m),now,now),/first answer/)
 attempt(m,'rank',3,{confidence:'high'})
 assert.equal(calibration(m,'rank',now),'')
})
test('Two distinct colour errors lead to a simpler test, an explicit shape comparison and delayed recovery',t=>{
 let m=initMemory(),l=prepare(m,'suit',{phase:'demo',index:0},now)
 l=advanceLesson(m,l,'guided',now)
 function choose(label){
  l.selected=[l.q.options.indexOf(label)]
  return check(m,l,now)
 }
 assert.ok(choose('♦ Diamonds').correct)
 l=advanceLesson(m,l,'next',now)
 assert.equal(choose('♣ Clubs').correct,false)
 assert.equal(probe(m,'suit'),'')
 l=advanceLesson(m,l,'test',now)
 assert.equal(l.q.difficulty,1)
 assert.equal(choose('♥ Hearts').correct,false)
 const seen=m.skills.suit.misconceptions[0]
 assert.deepEqual(seen.variations,[2,5])
 const response=classroom(l,m)[1].replace(/<[^>]+>/g,'')
 assert.match(response,/came up twice/)
 assert.match(response,/4♦ changes to 4♥/)
 assert.match(welcome(reload(m),now),/compare the shapes/)
 l=advanceLesson(m,l,'refresh',now)
 assert.match(l.q.changeWhy,/4♦ became 4♥/)
 const follow=advanceLesson(m,l,'test',now)
 assert.equal(follow.q.misconception,seen.name)
 t.diagnostic('Distinct missed demonstrations '+JSON.stringify(seen.variations)+' · '+response.match(/Colour and suit[^?]+\?/)[0]+' · '+l.q.changeWhy)
 for(const [index,at] of [[6,now],[10,now+day]]){
  m=reload(m)
  const retry=prepare(m,'suit',{phase:'test',index},at)
  retry.selected=[...retry.q.answer]
  check(m,retry,at)
 }
 assert.equal(m.skills.suit.misconceptions[0].resolved,true)
 assert.equal(probe(m,'suit'),'')
})

function next(g){
 if(g.actor<0)advance(g)
 else act(g,{type:legal(g).call?'call':'check'})
}
function hand(mine,theirs,board){
 const burn=['2c','3c','4c','5c','6c','7c','8c','9c','Tc','Jc','Qc','Kc','Ac'].filter(c=>![...mine,...theirs,...board].includes(c))
 const order=[theirs[0],mine[0],theirs[1],mine[1],burn[0],...board.slice(0,3),burn[1],board[3],burn[2],board[4]]
 const g=create({stacks:[1000,1000],order})
 return {num:1,decisions:[],g,mode:'guided'}
}
function finish(h){while(!h.g.result)next(h.g);return h}
test('A four-card draw offers a check on the specific draw without conflating it with winning. Unseen cards never enter the prompt',()=>{
 const h=hand(['Ah','Kh'],['5s','Ts'],['2h','6h','Js','7s','3s'])
 const g=h.g,m=initMemory()
 for(const k of ['rank','suit','streets','sequence','straight','flush','outs'])attempt(m,k,1)
 while(g.street!=='flop'||g.actor!==0)next(g)
 const v=view(g,0),before=JSON.stringify(g)
 const offer=inviteRead(h,v,m,1,now+1)
 assert.equal(offer.key,'outs')
 assert.match(offer.invitation,/next card/)
 assert.match(message(h,{invitation:offer},1),/next card/)
 assert.equal(offer.answer,'9')
 assert.match(offer.why,/9 out of 47.*19%/)
 assert.match(offer.why,/still lose/)
 assert.doesNotMatch(JSON.stringify(offer),/5s|Ts|7s|3s/)
 assert.equal(liveOpportunity(v).draw,'h')
 const variant=readTask(v,'chance','flush-draw')
 assert.equal(variant.answer,'19%')
 assert.match(readPanel(offer,v)[1].replace(/<[^>]+>/g,''),/complete a flush/)
 answerRead(h,m,{...offer,variant:undefined},v,0,now+2)
 assert.equal(m.skills.outs.liveAttempts,0)
 answerRead(h,m,offer,v,offer.choices.indexOf(offer.answer),now+3)
 assert.equal(m.skills.outs.liveSuccess,1)
 assert.equal(JSON.stringify(g),before)
 while(g.street!=='turn'||g.actor!==0)next(g)
 assert.equal(readTask(view(g,0),'chance','flush-draw').answer,'20%')
 while(g.street!=='river'||g.actor!==0)next(g)
 assert.equal(readTask(view(g,0),'chance','flush-draw'),null)
})

test('A stated pot-price confusion gets a relevant ungraded response and a different, voluntary objective check',()=>{
 const g=create({dealer:1}),v=view(g,0),m=initMemory(),s={num:1,mode:'guided',g}
 for(const k of ['pot','call'])attempt(m,k,0)
 const r=examineReason(v,{type:'call'},'I must match the pot')
 assert.match(r.feedback,/pot holds 15.*biggest bet.*10.*gap is 10/)
 assert.equal(r.reflection,'revisit')
 note(m,'call',{kind:'reason',reason:'I must match the pot',reflection:r.reflection},now+1)
 assert.equal(m.skills.call.incorrect,0)
 const offer=inviteRead(s,v,m,1,now+2)
 assert.equal(offer.answer,'10')
 assert.equal(offer.key,'call')
 assert.ok(offer.choices.includes('15'))
 answerRead(s,m,offer,v,offer.choices.indexOf('15'),now+3)
 assert.equal(m.skills.call.incorrect,1)
 assert.equal(m.skills.call.misconceptions.at(-1).name,'Pot versus call')
 assert.equal(inviteRead({...s,mode:'night'},v,m,1,now+4),null)
 assert.equal(inviteRead({...s,sim:true},v,m,1,now+4),null)
 for(const i of [1,2,3])attempt(m,'call',i,{},now+day)
 assert.equal(guidance(m,'call',now+day),4)
 assert.equal(inviteRead(s,v,m,1,now+day),null)
})

test('Review is anchored only to public, settled fives and remains optional during Poker Night',()=>{
 const m=initMemory()
 const kicker=finish(hand(['Ks','Qh'],['Kc','Ad'],['Kd','8h','6s','4s','2d']))
 const drawn=finish(hand(['Ah','Qh'],['Kc','Ad'],['Kh','8h','6h','4s','2d']))
 drawn.num=2
 const board=finish(hand(['Ks','Qh'],['Kc','Ad'],['Ts','9s','8s','7s','6s']))
 board.num=3
 assert.match(reviewMoment(kicker,m).text,/queen.*ace/)
 assert.match(reviewMoment(drawn,m).text,/five hearts/)
 assert.match(reviewMoment(board,m).text,/five shared cards/)
 const hidden=structuredClone(kicker)
 hidden.g.result.evaluations[1].best=['2d']
 assert.equal(reviewMoment(hidden,m),null)
 assert.equal(sessionMoment([kicker,drawn,board],m).num,3)
 attempt(m,'kicker',0,{correct:false})
 assert.equal(sessionMoment([kicker,drawn,board],m).num,1)
 const data={...initial(),mentor:m}
 const s={...board,mode:'night',ended:false,log:[kicker,drawn,board],events:[]}
 assert.doesNotMatch(panel('review',data,s,{})[1],/Ask about|extra card/)
 s.ended=true
 assert.match(panel('summary',data,s,{})[1],/queen.*ace/)
 assert.match(panel('past:1',data,s,{})[1],/Which extra card decided/)
})
test('A stated bluff goal is different from knowing the folded hand',()=>{
 const h=hand(['7c','2h'],['Kc','Ad'],['Kh','8h','6h','4s','2d'])
 const move={snapshot:structuredClone(h.g),action:{type:'raise',to:30}}
 h.decisions.push(move)
 act(h.g,move.action);act(h.g,{type:'fold'});advance(h.g)
 const deny=()=>{throw Error('Read a hidden holding')}
 for(const g of [h.g,move.snapshot]){
  Object.defineProperty(g.players[1],'cards',{get:deny})
  Object.defineProperty(g,'deck',{get:deny})
 }
 assert.equal(reviewMoment(h,initMemory()),null)
 move.reason='Make them fold'
 assert.match(reviewMoment(h,initMemory()).text,/everyone folded.*stayed hidden/)
})
test('A good raise that loses and a risky shove that wins lead to different reflection without changing the prior assessment',()=>{
 const m=initMemory()
 for(const strong of [true,false]){
  const h=hand(strong?['As','Ah']:['7s','2d'],['9s','9d'],[strong?'9h':'7h','2c','Qs','3d','Th'])
  const action={type:'raise',to:strong?30:1000}
  const move={snapshot:structuredClone(h.g),action,...assess(view(h.g,0),action)}
  h.decisions.push(move)
  act(h.g,action);act(h.g,{type:'call'})
  finish(h)
  const before=JSON.stringify(h)
  assert.equal(move.good,strong)
  assert.equal(h.g.result.payouts[0],strong?0:2000)
  assert.match(reviewMoment(h,m).text,strong?/guide supported/:/weaker hands/)
  assert.equal(JSON.stringify(h),before)
 }
 assert.deepEqual(m,initMemory())
})
