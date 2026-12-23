import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view} from '../dist/engine.js'
import {initMemory,skills} from '../dist/memory.js'
import {exercise} from '../dist/course.js'
import {reply} from '../dist/converse.js'
import {enableModel,disableModel} from '../dist/provider.js'

const trainingDeal=()=>create({dealer:1,order:['2d','9h','6s','3c','7d','Jh','8h','Qd']})

function thread(position){
  let history=[]
  return async (text,options={})=>{
    const line=await reply({text,view:position,history,...options})
    if(line)history=[...history,{role:'user',text},{role:'assistant',...line}].slice(-12)
    return line
  }
}

test('The real price and actual private cards never replace a partial hand in progress',async()=>{
  const v=view(trainingDeal(),0)
  const original=structuredClone(v)
  const ask=thread(v)
  const start=await ask('I have three diamonds and two hearts. Is this a flush?')
  const changed=await ask('Change one heart into a diamond.')
  const cost=await ask('Why is the call 10?')
  assert.equal(cost.price.ledger.call,10)
  assert.equal(cost.counts,undefined)
  assert.equal((await ask('What if I already put in five?')).price.ledger.call,5)
  const resumed=await ask('Back to my earlier suit example')
  assert.equal(resumed.scenarios.id,start.scenarios.id)
  assert.deepEqual(resumed.counts,changed.counts)
  assert.match(resumed.text,/four diamonds and one heart/i)
  const actual=await ask('What is my actual hand?')
  assert.deepEqual(new Set(actual.visual.rows[0].cards),new Set(v.players[0].cards))
  assert.deepEqual((await ask('Back to my earlier suit example')).counts,changed.counts)
  assert.deepEqual((await ask('Undo that')).counts,start.counts)
  assert.deepEqual(v,original)
})

test('A fresh exercise, another variation and the return to play each clear undo history',async()=>{
  const ask=thread(view(trainingDeal(),0))
  for(const options of [{},{q:exercise('suit',0)},{q:exercise('suit',1)},{}]){
    const reset=await ask('Undo that',options)
    assert.equal(reset.scenarios.branch,null)
    assert.equal(reset.counts,undefined)
    assert.equal(reset.visual,undefined)
    await ask('I have 2h 3s 4c 5h 6d. What do I have?',options)
    const edit=await ask('Change 6d to 7c.',options)
    assert.deepEqual(edit.visual.rows.at(-1).cards,['2h','3s','4c','5h','7c'])
  }
})

test('A quick question tests the current topic. Acknowledgement gives control back to the learner',async()=>{
  const ask=thread(view(trainingDeal(),0))
  await ask('What is a straight?')
  const quiz=await ask('Give me a quick question to see if I get it.')
  assert.deepEqual(quiz.tool,{type:'practice',key:'straight',independent:true,index:0})
  const q=exercise('straight',quiz.tool.index)
  assert.ok(quiz.text.startsWith(q.prompt))
  assert.deepEqual(quiz.visual.rows.map(r=>r.cards),q.rows.map(r=>r.cards))
  assert.deepEqual(quiz.visual.rows[1].highlight,[])
  const done=await ask('Got it, let me play.')
  assert.deepEqual(done.tool,{type:'restore'})
  assert.equal(done.ack,true)
  const lesson=await ask('Got it, let me play.',{q:exercise('straight',1)})
  assert.equal(lesson.tool,null)
  assert.equal(lesson.ack,true)
})

test('Dealer button follow-up changes action order for a two-player home game',async()=>{
  const ask=thread(view(trainingDeal(),0))
  assert.match((await ask('What is the dealer button?')).text,/after the flop.*last/i)
  const headsUp=await ask("If it's just the two of us who goes first?")
  assert.match(headsUp.text,/small blind.*first before the flop.*other player.*later/i)
})

// Fault injection at the provider boundary, not a test of real inference quality.
test('Rejected and cancelled inference preserves the price while excluding private rivals and old lessons',async t=>{
  const original=globalThis.LanguageModel
  t.after(()=>{
    disableModel()
    if(original===undefined)delete globalThis.LanguageModel
    else globalThis.LanguageModel=original
  })
  const packets=[]
  let notify,finish
  const started=new Promise(resolve=>{notify=resolve})
  const delayed=new Promise(resolve=>{finish=resolve})
  globalThis.LanguageModel={create:async()=>({clone:async()=>({
    prompt:async input=>{
      packets.push(JSON.parse(input))
      if(packets.length===2){notify();return delayed}
      return JSON.stringify({intent:'price',skill:'call',scaffold:'Call 999.',question:'',tool:{type:'bet'}})
    }
  })})}
  assert.ok(await enableModel())
  const g=trainingDeal()
  const before=structuredClone(g)
  const ask=thread(g)
  await ask('Remember this previous lesson marker',{q:exercise('suit',2)})
  const text='Why does it say Call 10 if the pot is 15?'
  const expected=await reply({text,view:view(g,0)})
  const actual=await ask(text,{ai:true})
  assert.equal(packets.length,1)
  const [{dialogue,shown}]=packets
  assert.deepEqual(dialogue,[])
  assert.deepEqual(shown.mine,g.players[0].cards)
  for(const p of shown.players)assert.equal(p.cards,undefined)
  assert.equal(shown.deck,undefined)
  assert.equal(actual.source,'guide')
  for(const key of ['text','tool','price','scope'])assert.deepEqual(actual[key],expected[key])
  const controller=new AbortController()
  const pending=ask('Why is the call 10?',{ai:true,signal:controller.signal})
  await Promise.race([started,pending])
  assert.equal(packets.length,2)
  controller.abort()
  finish(JSON.stringify({intent:'price',skill:'call',scaffold:'Compare the gap and the pot.',question:''}))
  assert.equal(await pending,null)
  assert.deepEqual((await ask('Why?')).price.ledger,expected.price.ledger)
  assert.deepEqual(g,before)
})

test('Requesting a quiz previews a verified question without grading, revealing answers or changing memory',async()=>{
  const m=initMemory(),before=structuredClone(m)
  for(const key of Object.keys(skills)){
    const q=exercise(key,1)
    const line=await reply({text:'Give me a quick question',q,m})
    assert.equal(line.tool.key,key)
    const preview=exercise(key,line.tool.index)
    assert.ok(line.text.startsWith(preview.prompt),key)
    assert.equal(line.visual?.rows.some(r=>Object.hasOwn(r,'light'))||false,false)
    assert.notEqual(line.tool.index,q.index)
  }
  assert.deepEqual(m,before)
})

test('Only an explicit board split can justify a paired-board threat',async()=>{
  const ask=thread(view(trainingDeal(),0))
  await ask('Suppose I hold Ah Kh and the flop is 2h 7h 9s. What am I holding?')
  await ask('What if the turn is the 9h?')
  const risk=await ask('Does that guarantee I win?')
  assert.match(risk.text,/9♠ 9♥.*(?:full house|four of a kind).*possibility/)
  const loose=thread(view(trainingDeal(),0))
  await loose('I have Ah Kh 2h 7h 9s 9h')
  assert.doesNotMatch((await loose('Does that guarantee I win?')).text,/shared cards include/)
})

test('Two named hand types switch to comparison even with an unfamiliar linking word',async()=>{
  const ask=thread(view(trainingDeal(),0))
  const before=await ask('Do three spades and two clubs make a flush?')
  const ranking=await ask('does a strait beet 3 of a kind?')
  assert.match(ranking.text,/straight beats three of a kind/i)
  assert.equal(ranking.visual.rows.length,2)
  assert.deepEqual((await ask('Back to my earlier suit example')).counts,before.counts)
})

test('A flop includes its unspecified card. Chance and timing questions do not add cards',async()=>{
 for(const name of ['spades','clubs','diamonds','hearts']){
  const ask=thread(view(trainingDeal(),0))
  assert.match((await ask('People keep telling me to count my outs. What is an out in normal words?')).text,/unseen card/)
  const start=await ask('I have two '+name+' and there are two more '+name+' on the flop. Can you count them?')
  assert.equal(start.counts.total,5)
  assert.equal(start.counts.unknown,1)
  assert.equal(start.counts.flush,false)
  assert.equal(start.counts.otherThan,name[0])
  const one=await ask('What chance does that give me on just the next card?')
  assert.match(one.text,/9 of 47.*19.1%/)
  const both=await ask('And if I get to see both cards?')
  assert.match(both.text,/378 of 1081.*35%/)
  assert.deepEqual(both.counts,start.counts)
  assert.match((await ask('Is that also my chance to win the hand?')).text,/different.*lose/)
  assert.equal((await ask('Add one '+name.slice(0,-1))).counts.flush,true)
  assert.deepEqual((await ask('Undo that')).counts,start.counts)
 }
})
