import test from 'node:test'
import assert from 'node:assert/strict'
import { parseQuestion } from '../dist/semantics.js'
import { reply, checkedTool } from '../dist/converse.js'
import { initMemory } from '../dist/memory.js'
import { create, act, view } from '../dist/engine.js'
import { evaluate } from '../dist/cards.js'
import { exercise, visibleRows } from '../dist/course.js'

function thread(ctx={}){
  const history=[]
  return async(text,changes={})=>{
    const r=await reply({...ctx,...changes,text,history})
    history.push({role:'user',text},{role:'assistant',...r})
    return r
  }
}

test('English prepositions and card notation stay distinct even in the same question',async()=>{
  for(const s of ['As well as any card','Is that the same as a flush?', 'What counts as a straight?', 'What is a D next to my name?', 'A pair of 7s'])assert.deepEqual(parseQuestion(s).cards,[])
  const r=await reply({text:'Do 2h 5h 7d Jh Kh count as a flush?'})
  assert.deepEqual(r.visual.rows[0].cards,['2h','5h','7d','Jh','Kh'])
  assert.match(r.text,/king high/i)
  assert.deepEqual(parseQuestion('as ks qs js ts count as a royal flush?').cards,['As','Ks','Qs','Js','Ts'])
  assert.deepEqual(parseQuestion('Please replace the seven of diamonds with the seven of hearts').cards,['7d','7h'])
})

test('Remain with the same visual example through a change in colour, a replacement, a repeat and a review',async()=>{
  const learner=initMemory(), before=structuredClone(learner)
  const ask=thread({m:learner,key:'position'})
  await ask('Would five red cards count as a flush if some are hearts and some are diamonds?')
  const black=await ask('And if they were black?')
  const sub=await ask('But what if one of them is a club?')
  assert.deepEqual(sub.visual.rows[0].cards,black.visual.rows[1].cards)
  assert.deepEqual(sub.visual.rows[1].cards,['2s','5s','7c','Js','Ks'])
  assert.equal(evaluate(sub.visual.rows[1].cards).rank,0)
  assert.match(sub.text,/four spades/i)
  assert.deepEqual((await ask('Show me that again.')).visual,sub.visual)
  assert.deepEqual((await ask('Test me on this later.')).tool,{type:'later',key:'flush'})
  assert.deepEqual(learner,before)
  assert.equal((await reply({text:'Test me on that later',key:'position'})).tool,null)
  for(const t of [{type:'guidance',value:'bet'},{type:'later',key:'constructor'}])assert.equal(checkedTool(t),null)
})

test('Rejected substitutions stay local and a stale selection cannot change a different diagram',async()=>{
  const ask=thread()
  await ask('Are black cards enough for a flush?')
  const absent=await ask('Can we replace 7♦ with 7♥?')
  assert.match(absent.text,/can’t find/)
  const duplicate=await ask('Can we replace 7♣ with 5♠?')
  assert.match(duplicate.text,/duplicate/)
  const again=thread()
  await again('Are all red cards a flush?')
  const stale=await again('What if I replaced it with 7♥?',{inspected:{row:0,index:2,card:'7s'}})
  assert.match(stale.text,/\?/)
  assert.equal(stale.visual.rows.length,2)
})

test('Count real draws and separate single card, by-river and win probabilities',async()=>{
  const absent=await reply({text:'What are the odds of getting a flush?'})
  assert.match(absent.text,/need.*private/)
  const draw=await reply({text:'What are the odds of a flush with Ah 6h Kh 9h 2c?'})
  assert.match(draw.text,/9 of 47 \(19.1%\)/)
  assert.match(draw.text,/378 of 1081/)
  assert.match(draw.text,/winning/)
  assert.equal(evaluate(draw.visual.rows[0].cards).rank,5)
  const blocked=await reply({text:'My cards are Ah 6h Kh 9h 2c 4d. What are the odds of making a flush?'})
  assert.match(blocked.text,/9 of 46/)
  assert.doesNotMatch(blocked.text,/1081/)
})

test('Use only the earlier decision snapshot to discuss a later result',async()=>{
  const g=create({stacks:[600,600],dealer:1,order:['Ah','8c','Qc','9s']})
  act(g,{type:'raise',to:35})
  const snap=view(g,0)
  const ctx={decision:{view:snap,action:{type:'fold'}}}
  const a=await reply({...ctx,text:'I won so I played it right?'})
  const b=await reply({...ctx,text:'Does losing the hand mean my decision was wrong?'})
  assert.equal(a.text,b.text)
  assert.match(a.text,/25 more/)
  assert.match(a.text,/A♥ Q♣/)
  assert.doesNotMatch(a.text,/8♣|9♠/)
  const call=await reply({text:'If I call, how much is left?',view:snap})
  assert.match(call.text,/565 chips/)
  assert.match(call.text,/70/)
})

test('An explanation uses the active card, including a right-hand lesson target and a changed board',async()=>{
  const candidates=Array.from({length:50},(_,i)=>exercise('suit',i))
  const q=candidates.find(item=>item.rows[0].focus[0]===1)
  assert.ok(q)
  for(const changed of [true,false]){
    const first=visibleRows(q,{changed})[0]
    const c=first.cards[first.focus[0]??0]
    const r=await reply({q,changed,phase:'demo',text:'What is the highlighted card?'})
    assert.equal(r.visual.rows[0].cards[r.visual.rows[0].highlight[0]],c)
  }
})

test('Repeated confusion switches explanatory approaches without requiring an answer on a demonstration',async()=>{
  for(const key of Object.keys(initMemory().skills)){
    const ask=thread({q:exercise(key),phase:'demo'})
    const turns=[]
    for(const text of ['I still don’t understand', 'Could you explain that differently?', 'That still makes no sense']){
      const r=await ask(text)
      assert.doesNotMatch(r.text,/\b(?:tap|click|choose|drag|answer below)\b/i,key)
      turns.push(r.text)
    }
    assert.equal(new Set(turns).size,3,key)
  }
  const ask=thread({q:exercise('suit'),phase:'guided'})
  const hints=[await ask('Hint'),await ask('Another hint'),await ask('Give me a clue')]
  assert.equal(new Set(hints.map(h=>h.text)).size,3)
})
