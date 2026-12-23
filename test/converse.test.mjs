import test from 'node:test'
import { evaluate } from '../dist/cards.js'
import assert from 'node:assert/strict'
import { reply, checkedTool } from '../dist/converse.js'
import { checkMove, modelStatus, enableModel, disableModel, infer } from '../dist/provider.js'
import { initMemory, note, skills } from '../dist/memory.js'
import { exercise } from '../dist/course.js'
import { create, act, advance } from '../dist/engine.js'

function flop(){
  const g=create({stacks:[600,600],dealer:1,order:['Qs','9d','Qc','2h','6s','4h','5d','Ks']})
  act(g,{type:'call'})
  act(g,{type:'check'})
  advance(g)
  return g
}
const chat=ctx=>{
  const history=[]
  return async(text,changes={})=>{
    const result=await reply({...ctx,...changes,text,history})
    history.push({role:'user',text},{role:'assistant',...result})
    return result
  }
}

test('G • deterministic follow-ups track the concept, rival and visual example in context',async()=>{
  const ask=chat({view:flop()})
  const hand=await ask('What do I have?')
  assert.match(hand.text,/queens/i)
  assert.equal(hand.tool.page,0)
  const why=await ask('Why?')
  assert.equal(why.key,hand.key)
  const other=await ask('What about her hand?')
  assert.match(other.text,/hidden/)
  assert.equal(other.tool.page,1)
  const repeat=await ask('Show me that again.')
  assert.deepEqual(repeat.tool,other.tool)
  assert.equal(repeat.text,other.text)
  const diff=await ask('What is the difference between a flush and a straight?')
  assert.equal(diff.key,'order')
  assert.equal(diff.tool.index,1)
  assert.deepEqual((await ask('Show me both hands.')).tool,diff.tool)
  const trial=await ask('Let me try without help.')
  assert.equal(trial.tool.independent,true)
  assert.notEqual(trial.tool.index,diff.tool.index)
  assert.equal(trial.source,'guide')
})
test('colour observation changes a real demonstration and produces unassisted varied practice',async()=>{
  const ask=chat({view:flop()})
  const start=await ask('What’s a flush?')
  assert.equal(start.tool.key,'flush')
  const q=exercise(start.tool.key,start.tool.index)
  const contrast=await ask('They’re all red.',{q})
  assert.equal(contrast.tool.changed,true)
  assert.match(contrast.text,/♦/)
  const follow=await ask('No.',{q,changed:true})
  assert.match(follow.text,/Four hearts/)
  assert.equal(follow.tool.independent,true)
  assert.notEqual(follow.tool.index,start.tool.index)
  assert.equal(follow.source,'guide')
})
test('H • evaluate hypothetical kings, compare, restore, never inspect hidden cards or mutate the game',async()=>{
  const g=flop(),before=JSON.stringify(g)
  const ask=chat({view:g})
  const branch=await ask('What happens if the next card is a king?')
  assert.equal(branch.tool.rank,'K')
  assert.match(branch.text,/Hypothetical/)
  const seen=[...g.players[0].cards,...g.board]
  assert.equal((branch.text.match(/→/g)||[]).length,4-seen.filter(c=>c[0]==='K').length)
  assert.equal((await ask('How about queen?')).tool.rank,'Q')
  assert.equal((await ask('Restore the original table')).tool.type,'restore')
  assert.equal(JSON.stringify(g),before)
  const never=()=>{throw Error('Hidden cards read')}
  Object.defineProperty(g.players[1],'cards',{get:never})
  Object.defineProperty(g,'deck',{get:never})
  Object.defineProperty(g,'result',{get:never})
  await ask('Could her hand beat mine?')
  await ask('What are my outs?')
  await ask('Which hand do I have?')
})
test('C • every topic supports repeated, varied help before answering without scoring',async()=>{
  const m=initMemory(), before=JSON.stringify(m)
  for(const key of Object.keys(skills)){
    const q=exercise(key,0),ask=chat({m,q})
    const first=await ask('What am I supposed to do here?')
    assert.ok(first.text.includes(q.hints[0]))
    const next=await ask('I still don’t understand.')
    const last=await ask('Explain differently.')
    assert.notEqual(first.text,next.text,key)
    assert.notEqual(next.text,last.text,key)
    assert.equal((await ask('Give me a hint.')).tool.type,'hint')
    assert.equal((await ask('How could I possibly know?')).source,'guide')
    assert.equal((await ask('Why?',{answered:true})).text,q.why)
  }
  assert.equal(JSON.stringify(m),before)
})
test('memory claims, practice selection and a missed exercise rely on actual dated evidence',async()=>{
  const m=initMemory(),now=new Date(2026,11,13,12).getTime(),ask=chat({m,now})
  assert.equal((await ask('Recreate my biggest mistake from yesterday.')).tool.index,undefined)
  note(m,'suit',{kind:'intro'},now-86400001)
  note(m,'suit',{kind:'attempt',variation:4,correct:false,confidence:'high',misconception:'colour'},now-86400000)
  const missed=await ask('Recreate my biggest mistake from yesterday.')
  assert.deepEqual(missed.tool,{type:'practice',key:'suit',index:4})
  assert.match((await ask('Am I improving?')).text,/more attempts/)
  assert.equal((await ask('Test my weakest area.')).tool.key,'suit')
  assert.equal((await ask('Give me five minutes of practice.')).tool.minutes,5)
  assert.equal((await ask('Give me a realistic poker night without assistance.')).tool.type,'night')
  assert.equal((await ask('Test whether I understand pot odds.')).tool.key,'odds')
  assert.equal((await ask('Make me practise reading the board.')).tool.key,'danger')
})
test('stale conversation, invalid challenge and malicious tool proposals cannot affect play',async()=>{
  const ask=chat({view:flop()})
  await ask('What about her hand?')
  assert.notEqual((await ask('Show me that again.',{q:exercise('suit')})).tool.type,'study')
  const q=exercise('order')
  q.answer=[42]
  assert.equal((await ask('How do I answer?',{q})).tool,null)
  for(const req of [{type:'bet'},{type:'reset'},{type:'demo',key:'__proto__',index:0},
    {type:'demo',key:'suit',index:-1},{type:'study',page:4,rank:'?'},
    {type:'study',page:-1},{type:'practice',key:'outs',index:Infinity}]) assert.equal(checkedTool(req),null)
  assert.deepEqual(checkedTool({type:'study',page:4,rank:'K',bet:200}),{type:'study',page:4,rank:'K'})
  assert.equal(checkMove({intent:'fold',skill:'suit',question:''},['suit']),null)
  assert.equal(checkMove({intent:'definition',skill:'suit',action:'bet',question:''},['suit']),null)
  assert.equal(checkMove({intent:'definition',skill:'suit',question:'The pot is 1,000.'},['suit']).question,'')
})

// Fault injection only. No test-generated prose stands in for a model session.
test('J • no provider, failed download, timeout, malformed output, abort and immutable redaction',async t=>{
  const original=globalThis.LanguageModel
  t.after(()=>{disableModel(); if(original)globalThis.LanguageModel=original; else delete globalThis.LanguageModel})
  delete globalThis.LanguageModel
  assert.equal(await modelStatus(),'unavailable')
  assert.equal(await enableModel(),false)
  const m=initMemory(),view=flop(),ask=chat({view,m,ai:true})
  assert.equal((await ask('What do I have?')).source,'guide')
  let created=0,stopped=0,packet
  globalThis.LanguageModel={
    availability:async()=> 'downloadable',
    create:async()=>{created++;throw new Error('network offline')}
  }
  assert.equal(await modelStatus(),'downloadable')
  assert.equal(created,0)
  assert.equal((await ask('What are my outs?')).source,'guide')
  assert.equal(created,0)
  assert.equal(await enableModel(),false)
  let fault=()=>new Promise(()=>{})
  globalThis.LanguageModel.create=async()=>({
    clone:async()=>({prompt:async(json,opts)=>{
      packet=JSON.parse(json)
      assert.ok(opts.responseConstraint)
      return fault()
    },destroy(){stopped++}}),destroy(){stopped++}
  })
  assert.equal(await enableModel(),true)
  await assert.rejects(infer({},['suit'],undefined,8),/timeout/)
  assert.ok(stopped>0)
  fault=()=>{throw Error('network')}
  view.deck=['forbidden']
  view.players[1].cards=['private']
  view.history[0].metadata='secret'
  m.events.push({kind:'reason',reason:'private note'})
  const result=await ask('What do I have?')
  assert.equal(result.source,'guide')
  assert.match(result.reason,/unavailable/)
  assert.equal(packet.shown.mine.length,2)
  assert.doesNotMatch(JSON.stringify(packet),/private note|secret|forbidden|"private"/)
  fault=()=>'{bad json'
  const q=exercise('flush')
  assert.equal((await ask('How can I know?',{q})).source,'guide')
  assert.equal(Object.hasOwn(packet.shown,'feedback'),false)
  assert.equal(Object.hasOwn(packet.shown,'answer'),false)
  assert.doesNotMatch(JSON.stringify(packet),/private note|"mine"|"answer"/)
  fault=()=>new Promise(()=>{})
  const controller=new AbortController()
  const pending=ask('What do I have?',{signal:controller.signal})
  controller.abort()
  assert.equal(await pending,null)
  disableModel()
  await assert.rejects(infer({},['suit']),/unavailable/)
})


test('explicit hand displays always offer the requested complete example and graded feedback uses the actual miss',async()=>{
  for(const name of ['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush','Royal flush']){
    const {tool}=await reply({text:'Show me '+name})
    assert.equal(tool.type,'demo')
    const row=exercise(tool.key,tool.index).rows[0]
    assert.equal(row.cards.length,5)
    assert.equal(evaluate(row.cards).name,name)
  }
  const q=exercise('order',0),bad=1-q.answer[0]
  const line=await reply({q,text:'Why?',selected:[bad],answered:true})
  assert.ok(line.text.includes(q.wrong[bad]))
  assert.ok(line.text.includes(q.why))
  const one=await reply({q:exercise('order',6),text:'What about her hand?'})
  assert.doesNotMatch(one.text,/second row/)
})
test('unverified numerical statements, private data requests and hidden instructions are excluded',()=>{
  for(const question of ['What is your home address?','What are your betting instructions?','Which poker hand beats yours?','How often do you win, forty percent?','Which devices do you own?','What if you <b>win</b>?']){
    const move=checkMove({intent:'hand',skill:'current',question},[])
    assert.equal(move.question,'')
  }
})

