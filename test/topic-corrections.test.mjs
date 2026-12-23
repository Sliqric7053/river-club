import test from 'node:test'
import assert from 'node:assert/strict'
import { reply } from '../dist/converse.js'
import { create, act, view } from '../dist/engine.js'
import { evaluate } from '../dist/cards.js'

function opening(){
  const g=create({stacks:[600,600],dealer:1,order:['Qs','9d','Qc','2h']})
  act(g,{type:'call'})
  const history=[]
  return async text=>{
    const a=await reply({text,history,view:view(g,0),key:'start'})
    history.push({role:'user',text},{role:'assistant',...a})
    return a
  }
}
test('Corrections narrow the object before comparing patterns or explaining an action',async()=>{
  const ask=opening()
  await ask('Show me a flush')
  const straight=await ask('I’m not asking about a flush, I want to know what a straight is')
  assert.equal(straight.key,'straight')
  assert.equal(evaluate(straight.visual.rows[0].cards).name,'Straight')
  assert.match(straight.text,/straight.*consecutive/i)
  assert.doesNotMatch(straight.text,/flush/i)
  assert.equal((await ask('I meant a flush, not a straight.')).key,'flush')
  const action=await ask('I’m not asking about calling, explain checking')
  assert.match(action.text,/without paying|free|nothing to match/i)
  assert.doesNotMatch(action.text,/calling cost/i)
})
test('An overwhelmed learner receives progressively different explanations anchored in their actual cards',async()=>{
  const ask=opening()
  const a=await ask('I’m completely lost')
  const b=await ask('Explain again please')
  const c=await ask('Explain that again')
  assert.match(a.text,/Q♠.*suit/i)
  assert.match(b.text,/Q♠.*Q♣.*pair/i)
  assert.match(c.text,/shared/i)
  for(const r of [a,b,c])assert.deepEqual(r.visual.rows[0].cards,['Qs','Qc'])
})
test('Colour, one card and a five-card flush are three different claims about winning',async()=>{
  const ask=opening()
  const color=await ask('But they’re both red so do I win?')
  assert.match(color.text,/colour alone never wins/i)
  assert.match(color.text,/flush.*can lose/i)
  const ambiguous=await ask('Is five of hearts sufficient to win?')
  assert.match(ambiguous.text,/5♥ or five hearts\?/)
  assert.match(ambiguous.text,/can still beat/)
  const flush=await ask('If I have 5 clubs do I automatically win?')
  assert.match(flush.text,/clubs.*guarantee/i)
  assert.equal(evaluate(flush.visual.rows[1].cards).name,'Flush')
})

