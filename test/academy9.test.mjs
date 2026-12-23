import test from 'node:test'
import assert from 'node:assert/strict'
import {initMemory,skills} from '../dist/memory.js'
import {academyAction,academyPanel,dailyPlan9,nextAcademy9,recordNight9,rehearsal9} from '../dist/academy.js'
import {begin,initial,play,tick,deal} from '../dist/session.js'
import {legal} from '../dist/engine.js'

test('Fresh plan teaches foundations, respects prerequisites and never replaces an existing non-academy plan',()=>{
 const m=initMemory(),now=50000
 assert.equal(dailyPlan9(m,now)[0].key,'suit')
 m.skills.odds.next=1
 assert.equal(dailyPlan9(m,now)[0].key,'pot')
 const a=academyAction(m,{},'plan',null,'',now)
 assert.equal(a.lesson,'pot')
 assert.equal(a.plan,now+300000)
 assert.equal(nextAcademy9(m,a.plan+1,'pot',now+1),null)
 assert.equal(nextAcademy9(m,a.plan,'pot',a.plan),null)
 assert.equal(nextAcademy9(m,a.plan,'pot',now+1),'suit')
 assert.equal(new Set(m.academy9.plan.keys).size,m.academy9.plan.keys.length)
})
test('Previous misses surface without silently grading an untouched concept',()=>{
 const m=initMemory()
 Object.assign(m.skills.rank,{introduced:true,state:'reinforce',lastMistake:1200})
 m.events.push({kind:'attempt',key:'rank',at:1200,correct:false})
 assert.deepEqual(dailyPlan9(m,2000)[0],{key:'rank',label:'Revisit a tricky spot'})
 m.skills.rank.lastIndependent=1800
 assert.ok(!dailyPlan9(m,2000).find(x=>x.label==='Revisit a tricky spot'))
})
test('The learner sees an introduction before role play. Text is escaped, ephemeral and ungraded',()=>{
 const m=initMemory(),state={}
 const ask=(arg,text)=>academyAction(m,state,arg,null,text)
 ask('teach')
 assert.match(academyPanel(m,state).replace(/<[^>]+>/g,''),/symbol is its suit/)
 ask('reason-yes')
 assert.equal(m.academy9,undefined)
 ask('role')
 assert.match(academyPanel(m,state),/teachBack9/)
 ask('compare','Look at the shapes <script>alert("test")</script>')
 const page=academyPanel(m,state)
 assert.match(page,/&lt;script&gt;/)
 assert.doesNotMatch(page,/<script>/)
 assert.doesNotMatch(JSON.stringify(m),/script>|shapes &lt;/)
 assert.equal(m.skills.suit.attempts,0)
 ask('reason-no')
 assert.match(academyPanel(m,state).replace(/<[^>]+>/g,''),/heart and a diamond/)
 ask('reason-yes')
 assert.equal(m.academy9,undefined)
 ask('teach');ask('role');ask('reason-yes');ask('reason-yes')
 assert.equal(m.academy9.spoken.suit,1)
 ask('again')
 assert.equal(state.key,'rank')
 assert.equal(m.skills.suit.verified,0)
 assert.equal(initMemory(JSON.parse(JSON.stringify(m))).academy9.spoken.suit,1)
})
test('Four-seat rehearsals always give a single answer and honour blind positions',()=>{
 const names=['You','Maya','Theo','Jules']
 for(let turn=0;turn<120;turn++)for(let i=0;i<8;i++){
  const q=rehearsal9(i,turn)
  assert.equal(q.answers.length,3)
  assert.equal(new Set(q.answers).size,3)
  assert.ok(q.answers.includes(q.correct))
  if([1,2,3,6].includes(i))assert.equal(q.correct,names[(q.dealer+({1:2,2:1,3:3,6:1})[i])%4])
 }
})
test('Rehearsal feedback and retries record only completed skills once',()=>{
 const m=initMemory(),st={}
 const act=x=>academyAction(m,st,x)
 act('rehearse');act('role')
 const question=()=>rehearsal9(st.index,st.turn)
 const answer=()=>question().answers.indexOf(question().correct)
 act('seat-'+((answer()+1)%3))
 assert.equal(st.verdict,'no')
 assert.match(academyPanel(m,st),/Try again/)
 act('retry')
 for(let i=0;i<8;i++){
  assert.equal(st.index,i)
  assert.ok(academyPanel(m,st).includes('Try this at the table'))
  act('role')
  assert.match(academyPanel(m,st),/Explain this first/)
  act('seat-'+answer());act('seat-'+answer())
  assert.equal(st.verdict,'yes')
  assert.equal(m.academy9.passed.length,i+1)
  if(i<7)act('rehearse')
 }
 assert.match(academyPanel(m,st),/Review my readiness/)
 assert.equal(m.events.length,0)
})
test('A complete night retains one public arithmetic question, never a private hand or payout',()=>{
 const m=initMemory(),st={},data=initial()
 begin(data,'night',5)
 const s=data.session
 assert.equal(recordNight9(m,s),false)
 assert.equal(academyAction(m,st,'plan',s),undefined)
 for(let hand=1;hand<=5;hand++){
  if(hand>1)deal(data)
  while(!s.g.result){
   if(s.g.actor===0)play(data,s,{type:legal(s.g).check?'check':'call'})
   else tick(data,s)
  }
  if(hand<5)assert.equal(recordNight9(m,s),false)
 }
 assert.equal(recordNight9(m,{...s,sim:true}),false)
 assert.equal(recordNight9(m,s),true)
 assert.doesNotMatch(JSON.stringify(m.academy9),/cards|snapshot|payout|board|deck|reason|opponent/)
 const p=m.academy9.night.price
 assert.equal(p.call,legal(s.log[p.hand-1].decisions[p.index].snapshot).call)
 s.ended=true
 const act=x=>academyAction(m,st,x,s)
 act('exam')
 assert.match(academyPanel(m,st,s).replace(/<[^>]+>/g,''),/highest bet/)
 act('price-help')
 assert.equal(m.academy9.night.explained,false)
 assert.match(academyPanel(m,st,s),/Subtract/)
 act('exam');act('price-ok')
 assert.equal(m.academy9.night.explained,true)
 assert.match(academyPanel(m,st,s),/Review the original decision/)
 assert.equal(recordNight9(m,s),false)
 assert.equal(m.academy9.night.explained,true)
 assert.deepEqual(act('graduate'),{graduate:true})
 act('journey')
 assert.match(academyPanel(m,st,s),/1 of 10 milestones/)
})
test('Readiness excludes single lucky answers, withheld assistance and reinforcement',()=>{
 const m=initMemory(),st={page:'journey'}
 for(const key of Object.keys(skills))Object.assign(m.skills[key],{verified:1,state:'independent'})
 assert.match(academyPanel(m,st),/0 of 10 milestones/)
 m.skills.suit.verified=m.skills.rank.verified=2
 assert.match(academyPanel(m,st),/1 of 10 milestones/)
 m.skills.suit.state='reinforce'
 assert.match(academyPanel(m,st),/0 of 10 milestones/)
})

test('Home game steps vary the correct position during a full first visit and on repeat practice',()=>{
 for(let first=1;first<=9;first++){
  const slots=new Set()
  for(let i=0;i<8;i++){
   const q=rehearsal9(i,first+i)
   slots.add(q.answers.indexOf(q.correct))
  }
  assert.deepEqual(slots,new Set([0,1,2]))
 }
})
