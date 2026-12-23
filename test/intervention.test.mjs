import test from 'node:test'
import assert from 'node:assert/strict'
import {initMemory,note,noteExplanation,interventionEvidence,recordTransfer,prerequisite,guidance,summary,teachingStyle} from '../dist/memory.js'
import {prepare,help,check} from '../dist/learning.js'
import {journal,recapLearning} from '../dist/journal.js'
import {create,view} from '../dist/engine.js'
import {readTask,answerRead} from '../dist/recall.js'

const now=Date.UTC(2026,0,1), day=86_400_000
const reload=m=>initMemory(JSON.parse(JSON.stringify(m)))
function lesson(m,key,index,at,{hint=0,correct=true,confidence=null}={}){
  const l=prepare(m,key,{phase:'test',index},at)
  if(hint){
    l.hint=hint
    help(m,l,hint,at)
  }
  l.selected=correct?[...l.q.answer]:[l.q.options.findIndex((_,i)=>!l.q.answer.includes(i))]
  l.confidence=confidence
  const answer=check(m,l,at)
  assert.equal(answer.eligible,true)
  assert.equal(answer.correct,correct)
}

test('A missed call price, hints and unaided checks link to delayed recall and public-table transfer',t=>{
  let m=initMemory()
  const follow=at=>interventionEvidence(m,'call',at)
  note(m,'call',{kind:'intro'},now)
  lesson(m,'call',0,now,{correct:false})
  lesson(m,'call',5,now+1,{hint:3})
  assert.equal(follow(now+1).pending,1)
  assert.deepEqual(follow(now+1).assisted,{right:1,checks:1})
  assert.equal(follow(now+1).demonstrated,0)
  m=reload(m)
  lesson(m,'call',8,now+2)
  const alone=follow(now+2)
  assert.deepEqual(alone.independent,{right:1,checks:1})
  assert.deepEqual(alone.lighter,{right:1,checks:1})
  assert.deepEqual(alone.correction,{right:1,checks:1})
  assert.equal(alone.pending,0)
  assert.equal(alone.demonstrated,0)
  m=reload(m)
  lesson(m,'call',10,now+day+2)
  assert.deepEqual(follow(now+day+2).recall,{right:1,checks:1})
  assert.equal(follow(now+day+2).demonstrated,1)
  const g=create({dealer:1}),v=view(g,0),r=readTask(v,'call')
  const s={mode:'guided',num:1}
  const before=JSON.stringify(g)
  answerRead(s,m,r,v,r.choices.indexOf(r.answer),now+day+3)
  assert.equal(before,JSON.stringify(g))
  m=reload(m)
  const done=follow(now+day+3)
  assert.deepEqual(done.table,{right:1,checks:1})
  assert.equal(done.episodes,1)
  assert.equal(interventionEvidence(m,'suit',now+day+3).episodes,0)
  const digest=journal(m,now+day+3)
  assert.match(digest,/Right at the table without help · 1 of 1/)
  assert.match(digest,/Corrected a missed betting rule · 1 of 1/)
  t.diagnostic('Call-price intervention '+JSON.stringify(done))
})

test('Guesses stay separate from a real correction, long-term recall and a successful table application',()=>{
  let m=initMemory()
  prepare(m,'suit',{phase:'demo',index:0},now)
  lesson(m,'suit',1,now+1,{confidence:'low'})
  m=reload(m)
  const s=m.skills.suit
  assert.equal(s.mastery,0)
  assert.equal(s.guessedRight,1)
  assert.equal(s.verified,0)
  assert.equal(s.state,'checking')
  assert.equal(guidance(m,'suit',now+1),3)
  assert.equal(prerequisite(m,'flush'),'suit')
  assert.match(summary(m,'suit',now+1),/marked unsure/)
  assert.match(recapLearning(m,now,now+1),/right while unsure/)
  lesson(m,'suit',1,now+2,{confidence:'high'})
  assert.equal(s.verified,0)
  assert.equal(interventionEvidence(m,'suit',now+2).pending,1)
  lesson(m,'suit',2,now+3)
  assert.equal(s.verified,1)
  assert.equal(prerequisite(m,'flush'),null)
  recordTransfer(m,'suit',{id:'visible hand',valid:true,correct:true,confidence:'low'},now+day+3)
  assert.equal(s.liveUnsure,1)
  assert.equal(s.retained,0)
  assert.equal(s.transfer,0)
  const n=interventionEvidence(reload(m),'suit',now+day+3)
  assert.equal(n.guessed,1)
  assert.equal(n.demonstrated,0)
  assert.equal(n.table.checks,0)
  assert.equal(n.recall.checks,0)
})

test('Replays, invalid tasks, explicit exclusions and learner rationales provide no new evidence',()=>{
  let m=initMemory()
  prepare(m,'suit',{phase:'demo',index:0},now)
  lesson(m,'suit',0,now+1)
  assert.equal(m.skills.suit.verified,0)
  assert.equal(interventionEvidence(m,'suit',now+1).pending,1)
  const before=interventionEvidence(m,'suit',now+1)
  for(const e of [
    {kind:'attempt',variation:8,correct:true,valid:false,recall:true},
    {kind:'attempt',variation:8,correct:true,eligible:false,live:true},
    {kind:'reason',reason:'I won the hand',reflection:'considered',correct:true}
  ])note(m,'suit',e,now+2)
  assert.deepEqual(interventionEvidence(m,'suit',now+2),before)
  lesson(m,'suit',2,now+3)
  assert.equal(interventionEvidence(m,'suit',now+3).independent.right,1)
  m=reload(m)
  note(m,'suit',{kind:'invalid',retract:true,variation:2},now+4)
  assert.deepEqual(interventionEvidence(m,'suit',now+4),before)
})

test('First fresh misses remain observable after success, with no credit for easier or different rules',()=>{
  let m=initMemory()
  note(m,'call',{kind:'intro'},now)
  lesson(m,'call',3,now+1,{correct:false})
  lesson(m,'call',8,now+2,{hint:2})
  lesson(m,'call',0,now+3)
  let n=interventionEvidence(m,'call',now+3)
  assert.equal(n.correction.checks,0)
  assert.equal(n.lighter.checks,0)
  lesson(m,'call',1,now+4,{hint:1})
  lesson(m,'call',10,now+5,{correct:false})
  lesson(m,'call',2,now+6)
  n=interventionEvidence(reload(m),'call',now+6)
  assert.deepEqual(n.independent,{right:1,checks:2})
  assert.equal(n.demonstrated,0)
  assert.equal(n.lighter.checks,0)
})

test('Coaching observations are bounded, age out, and survive event trimming without copying notes or chat',()=>{
  const legacy=initMemory({skills:{rank:{introduced:true,independent:4}}})
  assert.equal(legacy.skills.rank.verified,4)
  assert.equal(interventionEvidence(legacy,'rank',now).episodes,0)
  for(let i=0;i<20;i++){
    noteExplanation(legacy,'rank','words',now+i)
    noteExplanation(legacy,'rank','visual',now+i)
    note(legacy,'rank',{kind:'attempt',correct:true,variation:i,context:'personal note'},now+i)
  }
  for(let i=0;i<260;i++)note(legacy,'rank',{kind:'reason',reason:'private'},now+21)
  const m=reload(legacy)
  assert.equal(m.events.some(e=>e.kind==='attempt'),false)
  assert.equal(m.skills.rank.effects.length,16)
  assert.equal(interventionEvidence(m,'rank',now+21).independent.right,16)
  assert.equal(interventionEvidence(m,'rank',now+91*day).episodes,0)
  assert.doesNotMatch(JSON.stringify(m.skills.rank.effects),/private|personal note/)
  assert.equal(interventionEvidence(initMemory(),'rank',now+21).episodes,0)
  const imported=initMemory({skills:{suit:{effects:[null,{at:now,form:'words',independent:'yes',learner:'name'},{at:now,form:'<img>'}]}}})
  assert.deepEqual(imported.skills.suit.effects,[{at:now,form:'words',item:0}])
})

test('A requested live walkthrough starts a follow-up even when the learner skips the question',()=>{
  let m=initMemory()
  note(m,'suit',{kind:'intro'},now)
  note(m,'suit',{kind:'help',assistance:1},now)
  assert.equal(interventionEvidence(m,'suit',now).episodes,0)
  note(m,'suit',{kind:'help',assistance:4},now+1)
  m=reload(m)
  assert.equal(interventionEvidence(m,'suit',now+1).pending,1)
  assert.equal(m.skills.suit.attempts,0)
  lesson(m,'suit',0,now+2)
  assert.deepEqual(interventionEvidence(m,'suit',now+2).independent,{right:1,checks:1})
})

test('A cue that works immediately loses priority after two distinct delayed misses',()=>{
  let m=initMemory()
  note(m,'suit',{kind:'intro'},now)
  for(let i=0;i<2;i++){
    const at=now+2*day*i
    noteExplanation(m,'suit','words',at)
    lesson(m,'suit',2*i,at+1)
    if(i===1)assert.equal(teachingStyle(m,'suit',at+1),'words')
    lesson(m,'suit',2*i+1,at+day+1,{correct:false})
    m=reload(m)
  }
  const at=now+3*day+1
  assert.deepEqual(interventionEvidence(m,'suit',at).recall,{right:0,checks:2})
  assert.equal(teachingStyle(m,'suit',at),null)
  assert.equal(m.preferences.style,'visual')
})
