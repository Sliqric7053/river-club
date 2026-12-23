import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, deck, evaluate } from '../dist/cards.js'
import {practice} from './legacy-v3.mjs'
import { duel, glossary } from '../dist/lessons.js'

const valid=new Set(deck())
function validate(item) {
  const {hero,board,villain=[],question,options,correct,why}=item
  const all=[...hero,...board,...villain]
  assert.equal(new Set(all).size,all.length)
  assert.ok(all.every(c=>valid.has(c)))
  assert.equal(hero.length,2)
  assert.ok([0,3,4,5].includes(board.length))
  assert.equal(options.length,3)
  assert.equal(new Set(options).size,3)
  assert.ok(options.every(v=>typeof v==='string' && v.length>0))
  assert.ok([0,1,2].includes(correct))
  assert.ok(why && question && item.title)
  assert.doesNotMatch(why+question+options.join(' '),/undefined|null|NaN|\[object|Infinity/)
}
test('12 topics use legal cards, valid choices, varied and reproducible prompts',()=>{
  for (let id=0;id<12;id++) {
    const variants=new Set()
    const answers=new Set()
    for (let i=0;i<120;i++) {
      const exercise=practice(id,i)
      validate(exercise)
      variants.add(exercise.question+exercise.hero.join('')+exercise.board.join('')+exercise.options[exercise.correct])
      answers.add(exercise.correct)
      assert.equal(exercise.id,id)
      assert.deepEqual(exercise,practice(id,i))
    }
    assert.ok(variants.size>=6,'Exercise variety for '+id)
    assert.equal(answers.size,3)
  }
})
test('Hand recognition exercises agree with evaluator and suits',()=>{
  for (let i=0;i<120;i++) {
    const {hero,board,options,question,correct}=practice(0,i)
    if (board.length || i===0) assert.equal(options[correct],evaluate([...hero,...board]).name)
    if (question.includes('first card')) assert.equal(options[correct],{c:'clubs',d:'diamonds',s:'spades',h:'hearts'}[hero[0][1]])
  }
})
test('Pot odds use total after calling',()=>{
  for (let i=0;i<42;i++) {
    if (i%6===5) continue
    const {question,options,correct}=practice(8,i)
    const [pot,call]=question.match(/\d+/g).map(Number)
    const price=parseFloat(options[correct])
    assert.ok(Math.abs(price-call*100/(pot+call))<=0.05)
  }
})
test('Draw price decisions compare exact odds with the eligible pot',()=>{
  for (let i=5;i<100;i+=6) {
    const {question,options,correct}=practice(8,i)
    if (question.includes('Three players')) assert.equal(options[correct],'90')
    else {
      const [call,pot]=question.match(/\d+/g).map(Number)
      assert.equal(options[correct],9/46>call/(pot+call)?'Call':'Fold')
    }
  }
})
test('The three opening duels teach a kicker, a better two pair, then a genuine split',()=>{
  assert.deepEqual([0,1,2].map(i=>duel(i).correct),[0,0,2])
  assert.deepEqual([0,1,2].map(i=>duel(i).board[4]),['2c','Ad','Qd'])
  assert.deepEqual([0,1,2].map(i=>evaluate([...duel(i).hero,...duel(i).board]).values),[[12,8,14],[14,12,8],[12,8]])
  assert.match(duel(0).why,/kicker/)
  assert.match(duel(1).why,/aces and queens/)
  assert.match(duel(2).why,/full house/)
})
test('Curated and generated showdowns are consistent, stable and correctly scored',()=>{
  assert.deepEqual(Array.from({length:11},(_,i)=>duel(i).correct),[0,0,2,1,0,1,2,0,0,0,2])
  const counts=[0,0,0]
  for(let i=0;i<2000;i++){
    const d=duel(i)
    validate(d)
    assert.equal(d.villain.length,2)
    assert.equal(d.board.length,5)
    assert.deepEqual(d,duel(i))
    const result=compare(evaluate([...d.hero,...d.board]),evaluate([...d.villain,...d.board]))
    assert.equal(d.correct,result>0 ? 0 : result<0 ? 1 : 2)
    counts[d.correct]++
  }
  assert.ok(counts.every(n=>n>20))
})
test('Later exercises cannot be corrupted by external edits',()=>{
  const example=practice(1,0), copy=practice(1,0)
  copy.board.length=0
  copy.hero.pop()
  copy.options[0]=''
  assert.deepEqual(example,practice(1,0))
})
test('Essential poker vocabulary is defined in plain text',()=>{
  const keys=['check','call','fold','raise','bet','all-in','big blind','small blind','dealer','showdown','pot','split pot','main pot','side pot','flop','turn','river','kicker','out','draw','flush draw','pot odds','etiquette','straight flush','full house','two pair','flush','range']
  for (const key of keys) assert.ok(glossary[key]?.length>20,key)
  for (const definition of Object.values(glossary)) assert.doesNotMatch(definition,/[<>]/)
})
