import test from 'node:test'
import assert from 'node:assert/strict'
import {exercise,grade} from '../dist/course.js'
import {request,advanceLesson,check} from '../dist/learning.js'
import {skills,nextVariation,initMemory,note,recommend,weakest,prerequisite,probe,due,guidance,summary} from '../dist/memory.js'
import {journal,recapLearning,welcome} from '../dist/journal.js'

const d=86_400_000, now=Date.UTC(2026,0,1)
const copy=m=>initMemory(JSON.parse(JSON.stringify(m)))
const hit=(m,k,n,params={},time=now)=>note(m,k,{kind:'attempt',variation:n,correct:true,...params},time)

test('B. New learners start with the shape on a playing card, all topics are reachable',()=>{
  const m=initMemory()
  assert.match(welcome(m),/single card/)
  assert.equal(recommend(m),'suit')
  assert.equal(guidance(m,'suit'),1)
  assert.equal(prerequisite(m,'flush'),'suit')
  assert.equal(prerequisite(m,'straight'),'rank')
  assert.equal(prerequisite(m,'odds'),'pot')
  assert.equal(Object.keys(skills).length,24)
  assert.deepEqual(new Set(Object.values(skills).map(s=>s.topic)),new Set(Array.from({length:13},(_,i)=>i)))
  for(const key of Object.keys(skills)){
    let depth=0
    while(prerequisite(m,key)){
      assert.ok(++depth<=Object.keys(skills).length,'Cyclic prerequisite at '+key)
      const p=prerequisite(m,key)
      assert.ok(skills[p])
      hit(m,p,0,{diagnostic:true})
    }
  }
})
test('C. Hints, unintroduced topics, failed diagnostics and strategic differences never imply inability',()=>{
  const m=initMemory(), k='suit'
  const fresh=copy(m)
  assert.equal(hit(m,k,1),null)
  assert.equal(hit(m,k,1,{diagnostic:true,correct:false}),null)
  assert.deepEqual(m,fresh)
  note(m,k,{kind:'intro'},now)
  assert.equal(m.skills[k].state,'introduced')
  note(m,k,{kind:'demo'},now)
  assert.equal(m.skills[k].state,'demonstrated')
  for(let i=1;i<=4;i++)note(m,k,{kind:'help',assistance:i},now)
  hit(m,k,1,{assistance:4})
  assert.equal(m.skills[k].state,'assisted')
  assert.deepEqual(m.skills[k].hints,[0,0,0,0,1])
  assert.equal(m.skills[k].help,4)
  assert.equal(m.skills[k].independent,0)
  assert.equal(m.skills[k].incorrect,0)
  assert.equal(guidance(m,k,now),2)
  assert.equal(prerequisite(m,'flush'),k)
  const before=copy(m)
  assert.equal(hit(m,k,2,{eligible:false,correct:false,misconception:'Outcome'}),null)
  assert.deepEqual(m,before)
  note(m,k,{kind:'reason',reason:'I was unsure',correct:false,hiddenDeck:['Ah']},now)
  assert.deepEqual(m.skills,before.skills)
  assert.equal(m.events.at(-1).hiddenDeck,undefined)
})
test('D/F. Time, variation, transfer and delayed checks move each skill independently',t=>{
  let m=initMemory()
  const k='suit'
  const stages=[]
  function trace(at){
    const s=m.skills[k]
    stages.push([Math.round((at-now)/d),s.state,guidance(m,k,at),s.independent,s.assisted,s.retained,s.next?+(Math.round((s.next-now)/d*1000)/1000):null])
  }
  trace(now)
  note(m,k,{kind:'intro'},now)
  note(m,k,{kind:'demo'},now)
  hit(m,k,0,{assistance:2})
  trace(now)
  hit(m,k,1)
  assert.ok(m.skills[k].mastery<=.6)
  trace(now)
  hit(m,k,2,{transfer:true})
  hit(m,k,3,{transfer:true})
  trace(now)
  assert.equal(guidance(m,'rank',now),1)
  assert.equal(prerequisite(m,'flush'),null)
  assert.deepEqual(due(m,now+d-1),[])
  const gap=[]
  for(const days of [1,4,11,26]){
    const at=now+days*d
    m=copy(m)
    assert.deepEqual(due(m,at),[k])
    assert.equal(recommend(m,at),k)
    assert.match(welcome(m,at),/again/)
    hit(m,k,3+days,{transfer:true},at)
    gap.push((m.skills[k].next-at)/d)
    trace(at)
  }
  assert.deepEqual(gap,[3,7,15,30])
  assert.deepEqual(stages.map(a=>a[2]),[1,2,3,4,5,5,5,5])
  assert.equal(m.skills[k].retained,4)
  const finish=now+56*d
  hit(m,k,35,{correct:false,confidence:'high',misconception:'Suit versus colour'},finish)
  trace(finish)
  assert.equal(guidance(m,k,finish),2)
  assert.equal(m.skills[k].misses,1)
  assert.equal(m.skills[k].state,'reinforce')
  assert.equal(m.skills[k].next-finish,120_000)
  assert.equal(weakest(m,finish),k)
  assert.match(probe(m,k),/diamond/)
  t.diagnostic('Columns: day, status, support stage, independent, assisted, delayed recall count, next due day. '+JSON.stringify(stages))
})
test('D. Identical repetitions cannot substitute for fresh examples',()=>{
  const m=initMemory()
  hit(m,'rank',1,{diagnostic:true})
  const first=m.skills.rank.mastery
  for(let i=0;i<6;i++)hit(m,'rank',1,{},now+i*d)
  assert.equal(m.skills.rank.streak,1)
  assert.equal(m.skills.rank.mastery,first)
  assert.equal(m.skills.rank.retained,0)
  assert.equal(guidance(m,'rank',now+6*d),3)
})
test('E. Repeated, varied misses prompt a check, then fresh delayed recall can resolve it',()=>{
  let m=initMemory()
  note(m,'order',{kind:'intro'},now)
  const miss={correct:false,misconception:'Sequence versus suit'}
  hit(m,'order',1,miss)
  assert.equal(probe(m,'order'),'')
  hit(m,'order',1,miss)
  assert.equal(probe(m,'order'),'')
  hit(m,'order',2,miss)
  m=copy(m)
  const issue=m.skills.order.misconceptions[0]
  assert.equal(issue.count,2)
  assert.match(probe(m,'order'),/straight or a flush/)
  assert.match(recapLearning(m,now,now),/Sequence versus suit/)
  hit(m,'order',3,{tested:'Comparing pairs'})
  hit(m,'order',4,{tested:'Sequence versus suit'})
  assert.equal(issue.checks,1)
  hit(m,'order',5,{tested:'Sequence versus suit',transfer:true})
  assert.equal(issue.resolved,false)
  hit(m,'order',6,{tested:'Sequence versus suit',transfer:true},now+d)
  assert.equal(issue.resolved,true)
  assert.equal(probe(m,'order'),'')
  assert.doesNotMatch(recapLearning(m,now,now+d),/Sequence versus suit/)
})
test('K. Invalid evidence is inert and a disputed most recent answer is retractable across reloads',()=>{
  let m=initMemory()
  note(m,'order',{kind:'intro'},now)
  const baseline=copy(m)
  for(const bad of [{valid:false},{eligible:false},{kind:'invalid'},{correct:3},{variation:-1},{variation:1.2}]){
    assert.equal(hit(m,'order',0,bad),null)
    assert.deepEqual(m,baseline)
  }
  assert.equal(hit(m,'__proto__',1),null)
  hit(m,'order',0,{correct:false,confidence:'high',misconception:'Sequence versus suit'})
  m=copy(m)
  note(m,'order',{kind:'invalid',variation:1,retract:true})
  assert.equal(m.skills.order.incorrect,1)
  note(m,'order',{kind:'invalid',variation:0,retract:true})
  assert.deepEqual(m,baseline)
})
test('Personalised recap and journal escape public annotations, bound history and preserve settings',()=>{
  let m=initMemory()
  m.preferences.style='brief'
  m.preferences.intensity='quiet'
  for(let i=0;i<260;i++)note(m,'suit',{kind:'intro'},now)
  hit(m,'suit',1,{correct:false,misconception:'<img onload="bad">'})
  hit(m,'suit',2,{correct:false,misconception:'<img onload="bad">'})
  note(m,'suit',{kind:'reason',reason:'<script>bad()</script>',context:'<iframe>'},now)
  m=copy(m)
  assert.equal(m.events.length,240)
  assert.equal(m.preferences.style,'brief')
  assert.equal(m.preferences.intensity,'quiet')
  const html=journal(m,now)+recapLearning(m,now,now)
  assert.doesNotMatch(html,/<script|<iframe|<img/)
  assert.match(html,/&lt;script&gt;/)
  assert.match(html,/data-do="memory:export"/)
  assert.match(html,/data-do="memory:reset"/)
  assert.match(summary(m,'suit',now),/2 to revisit/)
  assert.equal(initMemory({skills:{suit:{state:'<script>'}},events:[null,{}]}).skills.suit.state,'unseen')
})



test('E. Real comparison mistakes select a new, relevant visual exercise',()=>{
  const m=initMemory()
  note(m,'order',{kind:'intro'},now)
  for(const n of [1,4]){
    const q=exercise('order',n)
    const result=grade(q,[q.options.indexOf('Straight')])
    assert.equal(result.correct,false)
    hit(m,'order',n,{...result,tested:q.misconception})
  }
  assert.match(probe(m,'order'),/straight or a flush/)
  const n=nextVariation(m,'order',5,exercise,now)
  assert.ok(n>5&&n<23)
  const fresh=exercise('order',n)
  assert.equal(fresh.misconception,'Sequence versus suit')
  assert.notDeepEqual(fresh.rows,exercise('order',4).rows)
  assert.equal(nextVariation(m,'order',5,()=>{throw Error('invalid')},now),5)
  hit(m,'order',n,{tested:fresh.misconception})
  assert.equal(nextVariation(m,'order',5,exercise,now),5)
  assert.equal(nextVariation(m,'order',5,exercise,now+d),n+1)
})
test('B. A beginner can reach every skill via demonstrations, guided practice, retrieval and transfer',()=>{
  const m=initMemory(), seen=new Set()
  let at=now,l=request(m,'next',{},at)
  for(let i=0;i<200 && Object.values(m.skills).some(s=>!s.independent);i++){
    assert.ok(l)
    const s=m.skills[l.key]
    assert.equal(prerequisite(m,l.key),null,'No missing dependency for '+l.key)
    if(l.step==='intro')seen.add(l.key)
    const action=l.step==='intro'?'show':l.step==='demo'?'guided':'next'
    if(action==='next'){
      assert.ok(seen.has(l.key))
      assert.ok(s.demos>0)
      if(!s.attempts)assert.equal(l.step,'guided')
      l.selected=[...l.q.answer]
      const e=check(m,l,at+=3000)
      assert.ok(e?.eligible && e.correct,l.key+' '+l.q.index)
    }
    l=advanceLesson(m,l,action,at+=1000)
  }
  assert.deepEqual(seen,new Set(Object.keys(skills)))
  assert.ok(Object.values(m.skills).every(s=>s.independent))
})


test('The same call with different reasons elicits different review questions without changing mastery',()=>{
  const m=initMemory()
  const before=copy(m)
  note(m,'odds',{kind:'reason',reason:'I already invested 20',context:'Hand 1 · Call 5'},now)
  const a=recapLearning(m,now,now)
  note(m,'odds',{kind:'reason',reason:'Chase a draw',context:'Hand 2 · Call 5'},now)
  const b=recapLearning(m,now,now)
  assert.match(a,/someone else/)
  assert.match(b,/rival’s hand/)
  assert.equal(m.skills.odds.mastery,before.skills.odds.mastery)
  assert.equal(m.skills.odds.incorrect,0)
  assert.equal(m.skills.odds.misconceptions.length,0)
})
test('A correct guess deserves reinforcement before reducing guidance',()=>{
  const m=initMemory()
  note(m,'suit',{kind:'intro'},now)
  for(let i=0;i<4;i++)hit(m,'suit',i,{confidence:'low'})
  assert.equal(guidance(m,'suit',now),3)
  hit(m,'suit',4,{confidence:'high'})
  assert.equal(guidance(m,'suit',now),4)
})

