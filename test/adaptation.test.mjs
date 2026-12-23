import test from 'node:test'
import assert from 'node:assert/strict'
import {initMemory,note,recordTransfer,guidance,reviewAt,recommend,due,scheduleLater,probe,seenTransfer} from '../dist/memory.js'
import {request,prepare,advanceLesson,check,liveLevel} from '../dist/learning.js'
import {journal,welcome,recapLearning} from '../dist/journal.js'
import {create,view} from '../dist/engine.js'

const day=86_400_000, start=Date.UTC(2026,0,1)
const reload=m=>initMemory(JSON.parse(JSON.stringify(m)))
function solve(m,l,now,correct=true){
  l.selected=correct?[...l.q.answer]:[l.q.options.findIndex((_,i)=>!l.q.answer.includes(i))]
  const e=check(m,l,now)
  assert.equal(e?.eligible,true)
  assert.equal(e.correct,correct)
  return e
}
const teach=(m,key='suit')=>note(m,key,{kind:'intro'},start)
const answer=(m,key,variation,params={},time=start)=>note(m,key,{kind:'attempt',variation,correct:true,...params},time)

test('Generated lessons track a 66-day practice, lapse and recovery cycle',t=>{
  let m=initMemory(),at=start,l=request(m,'next',{},at)
  const rows=[]
  function trace(event){
    const s=m.skills.suit
    rows.push([+((at-start)/day).toFixed(3),event,l.q.index+1,s.state,guidance(m,'suit',at),
      s.independent,s.assisted,s.retained,s.misses,s.next?((s.next-at)>=day?((s.next-at)/day)+' d':((s.next-at)/60000)+' min'):'—'])
  }
  assert.equal(l.step,'intro')
  trace('Introduction')
  l=advanceLesson(m,l,'show',at)
  assert.equal(l.step,'demo')
  l=advanceLesson(m,l,'guided',at)
  solve(m,l,at)
  trace('Guided')
  l=advanceLesson(m,l,'next',at)
  solve(m,l,at)
  trace('Alone')
  l=advanceLesson(m,l,'next',at)
  assert.equal(l.step,'transfer')
  solve(m,l,at)
  trace('Transfer')
  l=prepare(m,'suit',{},at)
  solve(m,l,at)
  trace('Third independent success')
  for(const [index,d] of [1,4,11,26,56,57,59,66].entries()){
    m=reload(m)
    at=start+d*day
    assert.equal(reviewAt(m.skills.suit),at)
    assert.deepEqual(due(m,at),['suit'])
    assert.match(welcome(m,at),/suits/)
    l=request(m,'next',{},at)
    assert.equal(l.step,'recall')
    if(index===4)l.confidence='high'
    solve(m,l,at,index!==4)
    if(index!==4){
      assert.equal(m.skills.suit.lastRecall,at)
      trace('Delayed success')
    }else{
      trace('Confident miss')
      assert.equal(m.skills.suit.misses,1)
      assert.equal(m.skills.suit.recallRun,0)
      assert.equal(m.skills.suit.lastMistake,at)
      assert.equal(m.skills.suit.next,at+120000)
      assert.equal(guidance(m,'suit',at),2)
      assert.ok(probe(m,'suit'))
      l=advanceLesson(m,l,'next',at)
      assert.equal(l.step,'demo')
      l=advanceLesson(m,l,'guided',at)
      solve(m,l,at)
      trace('Guided again')
      l=advanceLesson(m,l,'next',at)
      solve(m,l,at)
      trace('Independent retry')
    }
    assert.equal(guidance(m,'rank',at),1)
  }
  assert.deepEqual(rows.map(row=>row[4]),[1,2,3,3,4,5,5,5,5,2,2,3,3,4,5])
  assert.equal(new Set(rows.map(r=>r[2])).size,rows.length)
  assert.equal(m.skills.suit.retained,7)
  assert.equal(m.skills.suit.misses,1)
  t.diagnostic('Adaptation trace '+JSON.stringify(rows))
})

test('A requested unfamiliar topic returns as teaching, with a prerequisite when necessary',()=>{
  let m=initMemory()
  const at=start+day
  assert.equal(scheduleLater(m,'not-a-key',start),null)
  assert.equal(scheduleLater(m,'flush',start),at)
  assert.equal(scheduleLater(m,'flush',start+60000),at)
  assert.equal(m.events.length,1)
  assert.equal(m.skills.flush.introduced,false)
  m=reload(m)
  assert.deepEqual(due(m,at-1),[])
  assert.deepEqual(due(m,at),['flush'])
  assert.match(welcome(m,at),/asked to revisit flushes.*suits/)
  assert.equal(recommend(m,at),'suit')
  const before=request(m,'next',{path:true},at)
  assert.equal(before.step,'intro')
  assert.equal(before.key,'suit')
  answer(m,'suit',1,{},at)
  const target=request(m,'next',{path:true},at)
  assert.equal(target.key,'flush')
  assert.equal(target.step,'intro')
  assert.equal(m.skills.flush.attempts,0)
  assert.equal(m.skills.flush.incorrect,0)
  assert.match(journal(m,at),/Requested review/)
})

test('Explicit recall coexists with an earlier review and survives retraction',()=>{
  let m=initMemory()
  teach(m)
  answer(m,'suit',1,{correct:false,confidence:'high'})
  scheduleLater(m,'suit',start)
  assert.equal(reviewAt(m.skills.suit),start+120000)
  answer(m,'suit',2,{},start+120000)
  assert.equal(reviewAt(m.skills.suit),start+day)
  assert.deepEqual(due(m,start+day),['suit'])
  answer(m,'suit',3,{},start+day)
  assert.equal(m.skills.suit.scheduled,0)
  const later=scheduleLater(m,'suit',start+day+5000)
  m=reload(m)
  note(m,'suit',{kind:'invalid',retract:true,variation:3},start+day+8000)
  assert.equal(m.skills.suit.scheduled,later)
  assert.equal(m.skills.suit.independent,1)
})

test('A cue or fresh feedback seconds before an answer cannot prove long-term retention',()=>{
  const m=initMemory()
  teach(m)
  answer(m,'suit',1)
  note(m,'suit',{kind:'help',assistance:1},start+day)
  answer(m,'suit',2,{},start+day+4000)
  assert.equal(m.skills.suit.retained,0)
  assert.equal(m.skills.suit.lastRecall,0)
  assert.equal(m.skills.suit.incorrect,0)
  assert.equal(m.skills.suit.help,1)
  answer(m,'suit',3,{},start+2*day+4000)
  assert.equal(m.skills.suit.retained,1)
})

test('Shrinking scaffolds target the actual situation, leave other skills and modes alone',()=>{
  const m=initMemory(), data={mentor:m,prefs:{level:0}}
  const v=view(create({dealer:1}),0),s={mode:'guided'}
  assert.equal(v.street,'preflop')
  assert.equal(v.actor,0)
  assert.equal(liveLevel(data,s,v,1,start),1)
  teach(m,'start')
  answer(m,'start',1)
  assert.equal(liveLevel(data,s,v,1,start),2)
  answer(m,'start',2)
  answer(m,'start',3)
  assert.equal(liveLevel(data,s,v,1,start),3)
  teach(m,'outs')
  answer(m,'outs',2,{correct:false})
  assert.equal(liveLevel(data,s,v,1,start),3)
  teach(m,'call')
  answer(m,'call',1,{correct:false})
  assert.equal(liveLevel(data,s,v,3,start),1)
  m.preferences.intensity='quiet'
  assert.equal(liveLevel(data,s,v,1,start),3)
  m.preferences.intensity='guided'
  assert.equal(liveLevel(data,s,v,3,start),1)
  assert.equal(liveLevel(data,{...s,sim:true},v,3,start),3)
  assert.equal(liveLevel(data,{mode:'night'},v,0,start),0)
})

test('Actual table checks never become classroom indices, paid bets, ambiguous advice or indexed replays',()=>{
  let m=initMemory()
  const q={id:'right/Qs/Qh/9d/4c/2h',valid:true,correct:true,tested:'Suit symbols',context:'Live hand 1',hiddenCards:['Ah'],payout:990}
  assert.equal(recordTransfer(m,'suit',q,start),null)
  teach(m)
  for(const bad of [{valid:false},{valid:null},{eligible:false},{correct:undefined},{id:''},{assistance:true}]){
    assert.equal(recordTransfer(m,'suit',{...q,...bad},start),null)
  }
  assert.equal(m.skills.suit.attempts,0)
  assert.equal(seenTransfer(m,'suit',q.id),false)
  recordTransfer(m,'suit',q,start)
  m=reload(m)
  assert.equal(seenTransfer(m,'suit',q.id),true)
  assert.equal(recordTransfer(m,'suit',{...q,correct:false},start+40000),null)
  assert.equal(m.skills.suit.liveAttempts,1)
  assert.equal(m.skills.suit.liveSuccess,1)
  assert.equal(m.skills.suit.transfer,1)
  assert.equal(m.skills.suit.incorrect,0)
  assert.doesNotMatch(JSON.stringify(m),/right\/Qs|hiddenCards|payout/)
  assert.equal(request(m,'suit',{},start+1).q.index,0)
  assert.doesNotMatch(journal(m,start),/revisit:suit-/)
  assert.match(recapLearning(m,start,start),/table question/)
  recordTransfer(m,'suit',{...q,id:'second task',assistance:1},start+1000)
  assert.equal(m.skills.suit.liveAttempts,1)
  assert.equal(m.skills.suit.liveHelped,1)
  assert.equal(m.skills.suit.liveAssisted,1)
  assert.equal(m.skills.suit.transfer,1)
  assert.equal(m.skills.suit.independent,1)
  assert.match(journal(m,start),/With guidance · 1 of 1/)
})

test('A strategic explanation asks a follow-up but has zero effect on learner estimates',()=>{
  let m=initMemory()
  const snapshot=structuredClone(m.skills)
  note(m,'odds',{kind:'reason',reason:'I already invested 20',reflection:'revisit',confidence:'high',outcome:'win'},start)
  m=reload(m)
  assert.equal(m.events.at(-1).reflection,'revisit')
  assert.equal(m.events.at(-1).confidence,'high')
  assert.equal(m.events.at(-1).outcome,undefined)
  assert.match(recapLearning(m,start,start),/someone else/)
  assert.deepEqual(m.skills,snapshot)
})

test('An older v1 profile remains readable, with its own progress, review dates and preferences',()=>{
  const source={version:1,skills:{rank:{state:'retained',introduced:true,mastery:.87,independent:4,attempts:5,
    hints:[4,1,0,0,0],assisted:1,next:start+day,retained:1,streak:3,lastIndependent:start}},
    events:[{key:'rank',kind:'attempt',variation:4,at:start,correct:true,confidence:'low'}],
    preferences:{intensity:'quiet',style:'brief'},indices:{rank:4},flagged:[{key:'rank',index:9}]}
  const m=reload(source)
  assert.equal(m.skills.rank.mastery,.87)
  assert.equal(m.skills.rank.liveAttempts,0)
  assert.equal(m.skills.rank.recallRun,1)
  assert.equal(m.skills.rank.lastAttempt,start)
  assert.equal(m.skills.rank.lastConfidence,'low')
  assert.equal(m.skills.rank.lastRecall,0)
  assert.equal(reviewAt(m.skills.rank),start+day)
  assert.equal(m.preferences.intensity,'quiet')
  assert.equal(m.preferences.style,'brief')
  assert.deepEqual(m.indices,source.indices)
  assert.deepEqual(m.flagged,source.flagged)
  assert.deepEqual(m,reload(m))
})

test('Difficulty increases after varied success, and no identical problem counts as a new situation',()=>{
  const m=initMemory()
  teach(m,'rank')
  for(const index of [0,1,3]){
    const l=prepare(m,'rank',{index,phase:'test'},start)
    assert.equal(l.q.difficulty,1)
    solve(m,l,start)
  }
  assert.equal(guidance(m,'rank',start),4)
  const harder=prepare(m,'rank',{},start)
  assert.equal(harder.q.difficulty,2)
  assert.equal(harder.q.index,5)
  const prior=m.skills.rank.mastery
  const repeat=prepare(m,'rank',{index:3,phase:'transfer'},start+day)
  solve(m,repeat,start+day)
  assert.equal(m.skills.rank.mastery,prior)
  assert.equal(m.skills.rank.retained,0)
  assert.equal(m.skills.rank.streak,3)
  assert.equal(m.skills.rank.transfer,0)
  assert.equal(m.skills.rank.transferAttempts,0)
  assert.equal(m.skills.rank.next,start+2*day)
})

test('No accidental resolution of an unrelated repeated misconception by unlabelled table questions',()=>{
  const m=initMemory()
  teach(m,'order')
  for(const i of [1,4])answer(m,'order',i,{correct:false,misconception:'Sequence versus suit'})
  assert.match(probe(m,'order'),/different examples/)
  const exercise=prepare(m,'order',{},start)
  assert.equal(exercise.q.misconception,'Sequence versus suit')
  for(let i=0;i<2;i++)recordTransfer(m,'order',{id:'other task '+i,valid:true,correct:true},start+i*day)
  assert.equal(m.skills.order.misconceptions[0].checks,0)
  for(const i of [2,3])answer(m,'order',i+20,{tested:'Sequence versus suit'},start+i*day)
  assert.equal(m.skills.order.misconceptions[0].resolved,true)
})

test('Help and missed answers retain the exact betting situation until practice resumes',()=>{
  const m=initMemory()
  teach(m,'call')
  const l=prepare(m,'call',{index:2,phase:'test'},start)
  const demo=advanceLesson(m,l,'refresh',start)
  assert.equal(demo.step,'demo')
  assert.deepEqual(demo.q,l.q)
  assert.notDeepEqual(advanceLesson(m,demo,'refresh',start).q,l.q)
  solve(m,l,start,false)
  const walkthrough=advanceLesson(m,l,'next',start)
  assert.equal(walkthrough.step,'demo')
  assert.deepEqual(walkthrough.q,l.q)
  const next=advanceLesson(m,walkthrough,'guided',start)
  assert.notEqual(next.q.index,l.q.index)
  assert.equal(next.step,'guided')
  assert.equal(m.skills.call.independent,0)
})

test('Daily mixed practice can reach every competency beyond the recent event limit',t=>{
  let m=initMemory()
  const visits=144,steps=10
  for(let n=0;n<visits;n++){
    const at=start+n*day
    m=reload(m)
    let l=request(m,'next',{},at)
    for(let i=0;i<steps;i++){
      assert.ok(l,'No lesson on day '+n+', step '+i)
      const action=l.step==='intro'?'show':l.step==='demo'?'guided':'next'
      if(action==='next')solve(m,l,at)
      l=advanceLesson(m,l,action,at)
    }
  }
  const clock=start+(visits-1)*day
  const keys=Object.keys(m.skills),results=Object.values(m.skills)
  assert.equal(m.events.length,240)
  assert.ok(results.every(s=>s.retained>0&&s.streak>=4&&s.transfer))
  assert.ok(keys.every(key=>guidance(m,key,clock)===5))
  t.diagnostic('Mixed practice '+JSON.stringify({visits,steps,competencies:keys.length,
    attempts:results.reduce((a,s)=>a+s.attempts,0),
    recalls:results.reduce((a,s)=>a+s.retained,0),min:Math.min(...results.map(s=>s.retained))}))
})
