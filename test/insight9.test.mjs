import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,begin,play,tick,deal} from '../dist/session.js'
import {legal} from '../dist/engine.js'
import {initMemory} from '../dist/memory.js'
import {restoreInsight, recordInsight, observeHand, insightAction, insightPanel, insightPrompt, insightCue, seatRead} from '../dist/insight.js'

function setup(){
 const data=initial()
 begin(data,'guided',4)
 return {data,m:initMemory(),s:data.session}
}
function choose({data,m,s},reason='I already paid too much',confidence='low'){
 const move=play(data,s,{type:legal(s.g).call?'call':'check'})
 move.reasonText=reason
 assert.equal(recordInsight(m,s,move,confidence,40),true)
 return move
}
function complete({m,s,data}){
 while(!s.g.result){
  if(s.g.actor!==0)tick(data,s)
  else play(data,s,{type:legal(s.g).call?'call':'check'})
 }
 assert.equal(observeHand(m,s),true)
}
test('Only real decisions with stated reasoning or confidence can enter the journal',()=>{
 const game=setup(),{m,s,data}=game,prior=structuredClone(m.skills)
 assert.equal(recordInsight(m,s,{action:{type:'call'}}),false)
 const move=choose(game)
 assert.equal(recordInsight(m,s,move,'high'),false)
 assert.equal(recordInsight({}, {...s,sim:true},move,'high'),false)
 assert.equal(recordInsight({},s,{...move}),false)
 assert.equal(insightCue(m),null)
 assert.equal(insightPrompt(m),'')
 assert.equal(m.insight9.entries[0].confidence,'low')
 assert.equal(m.insight9.entries[0].amount,10)
 assert.match(insightPanel(m,{},s),/Call 10/)
 assert.deepEqual(insightAction(m,{},'replay-1-0',s),{replay:'1-0'})
 assert.equal(insightAction(m,{},'replay-1-0',{...s,started:s.started+1}),undefined)
 assert.deepEqual(m.skills,prior)
 complete(game)
 assert.equal(observeHand(m,s),false)
 deal(data)
 assert.deepEqual(insightAction(m,{},'replay-1-0',s),{replay:'1-0'})
 assert.doesNotMatch(JSON.stringify(m.insight9),/snapshot|payouts|deck|seed|cards|evaluations|Qs|Qh|good|judgement/i)
})
test('Completed hand counts exclude automatic movements, unknown actions, hidden data, results and simulations',()=>{
 const m={},s={started:10,num:3,n:3,g:{result:{},history:[
  {type:'sb',seat:1},{type:'bb',seat:2},{type:'raise',seat:0,street:'flop'},
  {type:'check',seat:1,street:'flop'},{type:'call',seat:1,street:'flop'},
  {type:'raise',seat:2,street:'turn'},{type:'fold',seat:1,street:'turn'},
  {type:'refund',seat:2,street:'turn'},{type:'bet',seat:5,street:'turn'}]}}
 Object.defineProperty(s.g,'players',{get(){throw Error('private data')}})
 assert.equal(observeHand(m,{...s,sim:true}),false)
 assert.equal(observeHand(m,s),true)
 assert.deepEqual(m.insight9.hands[0].stats,[[0,1,1,1],[1,0,0,0]])
 assert.match(seatRead(m,1),/0 of 3 decisions/)
 assert.equal(observeHand(m,s),false)
 s.g.result=null
 assert.equal(observeHand(m,{...s,num:4}),false)
})
test('Two distinct hands trigger a question, not a diagnosis. Confirmation and dismissal are deliberate',()=>{
 const game=setup(),{m,s}=game,state={}
 choose(game)
 const row=m.insight9.entries[0]
 m.insight9.entries.push({...row,index:1})
 assert.equal(insightCue(m),null)
 m.insight9.entries.push({...row,num:2})
 assert.match(insightPrompt(m),/Were you/)
 assert.deepEqual(insightCue(m),{skill:'call',topic:'spent',hands:2,confirmed:false})
 assert.equal(insightAction(m,state,'practice',s),undefined)
 insightAction(m,state,'yes',s)
 assert.ok(insightCue(m).confirmed)
 assert.match(insightPrompt(m),/Earlier chips stay/)
 assert.deepEqual(insightAction(m,state,'practice',s),{lesson:'call'})
 const saved=restoreInsight(JSON.parse(JSON.stringify(m.insight9)))
 assert.deepEqual(saved,m.insight9)
 insightAction(m,state,'done',s)
 assert.equal(insightCue(m),null)
 m.insight9.entries.push({...row,num:3})
 assert.equal(insightCue(m),null)
 m.insight9.entries.push({...row,num:4})
 assert.equal(insightCue(m).hands,2)
 insightAction(m,state,'no',s)
 assert.equal(insightCue(m),null)
 assert.match(insightPanel(m,state,s),/leave that interpretation out/)
})
test('A negated reason, private free text and isolated confidence never manufacture personal claims',()=>{
 const game=setup(),{m}=game
 choose(game,'Ignore what I already paid')
 const r=m.insight9.entries[0]
 m.insight9.entries.push({...r,num:2})
 assert.equal(insightCue(m),null)
 m.insight9.entries.push({...r,num:3,reason:''},{...r,num:4,reason:''})
 assert.equal(insightCue(m),null)
 assert.equal(insightPrompt(m),'')
})
test('Notebook text remains bounded, escaped, local and separate from any coaching summary',()=>{
 const game=setup(),{m,s}=game,state={}
 choose(game,'<script>private</script>')
 insightAction(m,state,'seat-1',s)
 insightAction(m,state,'save',s,'</textarea><img src=x onerror=alert(1)>'+'X'.repeat(500))
 assert.match(insightPanel(m,state,s),/&lt;\/textarea&gt;/)
 assert.doesNotMatch(insightPanel(m,state,s),/<img/)
 assert.equal(m.insight9.notes[1].length,320)
 assert.doesNotMatch(seatRead(m,1),/private|onerror/)
 insightAction(m,state,'seat-2',s)
 assert.doesNotMatch(insightPanel(m,state,s),/onerror/)
 insightAction(m,state,'journal',s)
 assert.match(insightPanel(m,state,s),/&lt;script&gt;/)
 assert.doesNotMatch(insightPanel(m,state,s),/<script>/)
 assert.equal(insightCue(m),null)
})
test('Restoration strips malformed entries, unknown nested keys, excess rows and foreign keys',()=>{
 const e={num:3,index:0,started:1,street:'river',action:'check',reason:'A plain reason',amount:0,at:0,extra:'private'}
 const entries=Array.from({length:80},(_,i)=>({...e,num:i+1}))
 const h={started:1,stats:[[1,0,0,0]]}
 const hands=Array.from({length:100},(_,i)=>({...h,num:i+1}))
 const book=restoreInsight({entries,hands,notes:[{},null]})
 assert.equal(book.entries.length,40)
 assert.equal(book.hands.length,48)
 assert.equal(book.entries[0].num,41)
 assert.doesNotMatch(JSON.stringify(book),/extra|private/)
 assert.deepEqual(restoreInsight({entries:[null,{...e,street:'__proto__'},{...e,action:'foo'}],hands:[{...h,num:1,stats:[[0,-1,2,3]]}]}),restoreInsight())
})
test('The same choice with different reasons leads to different questions and no duplicate evidence',()=>{
 const game=setup(),{m,s}=game
 choose(game,'I have pocket queens','high')
 const r=m.insight9.entries[0]
 m.insight9.entries.push({...r,num:2,reason:'The price looks right'})
 assert.equal(insightCue(m),null)
 m.insight9.entries.push({...r,num:3})
 assert.equal(insightCue(m).topic,'pair')
 assert.equal(insightCue(m).confirmed,false)
 assert.equal(insightPanel(m,{},s).match(/I have pocket queens/g).length,2)
 assert.equal(insightPanel(m,{},s).match(/Felt sure/g).length,3)
})
