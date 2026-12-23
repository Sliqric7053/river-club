import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view} from '../dist/engine.js'
import {compare,evaluate,deck} from '../dist/cards.js'
import {diagram} from '../dist/coach-diagram.js'
import {reply} from '../dist/converse.js'

const game=create({dealer:1,stacks:[500,500],order:['Ah','4h','Ad','6s']})
const snapshot=structuredClone(view(game,0))
function conversation(){
  const history=[]
  return async text=>{
    const v=view(game,0)
    const line=await reply({text,view:v,history})
    assert.deepEqual(v,snapshot)
    if(line.visual)assert.ok(diagram(line.visual))
    history.push({role:'user',text},{role:'assistant',...line})
    return line
  }
}
const example='I hold Qc 3c, my friend has Js Td. The board is 8h 8s 8c 7h 7d. Who wins?'
test('A learner-provided board can play for both, then stop playing for both after an edit',async()=>{
  const ask=conversation()
  const real=await ask(example)
  assert.match(real.text,/tie.*full house/i)
  assert.deepEqual(real.visual.rows[0].cards,real.visual.rows[1].cards)
  const why=await ask('Shouldn’t my queen be the kicker?')
  assert.match(why.text,/Q♣.*outside.*sixth/i)
  const changed=await ask('Replace 7d with 2d')
  assert.match(changed.text,/You win.*queen beats jack/i)
  assert.deepEqual(changed.visual.rows.map(r=>r.highlight),[[3],[3]])
  assert.match((await ask('Which five am I using?')).text,/8♥ 8♠ 8♣ Q♣ 7♥/)
  assert.match((await ask('What about my friend?')).text,/8♥ 8♠ 8♣ J♠ 10♦/)
  const back=await ask('Actually the river was 7d')
  assert.deepEqual(back.visual,real.visual)
  assert.deepEqual((await ask('Undo the change')).visual,changed.visual)
  assert.deepEqual((await ask('Restore the original')).visual,real.visual)
})

test('Unrelated speakers, duplicates, partial boards and correction turns are distinct',async()=>{
  const ask=conversation()
  const single=await ask('My mate claims Ac 2d 3h 4c 5s is ace high, what do I have?')
  assert.equal(single.sharedExample,undefined)
  assert.match(single.text,/straight/i)
  const incomplete=await ask('My friend holds Js Td. On the board 8h 8s 8c 7h 7d. Who wins?')
  assert.match(incomplete.text,/your two private cards/)
  assert.equal(incomplete.visual,undefined)
  const filled=await ask('I have Qc 3c')
  assert.match(filled.text,/tie/i)
  const bad=await ask('Swap 8c for Qc.')
  assert.match(bad.text,/already/)
  assert.deepEqual(bad.sharedExample.trail,filled.sharedExample.trail)
  const corrected=await ask('Sorry I meant Qs.')
  assert.equal(corrected.sharedExample.trail.at(-1).board[2],'Qs')
  assert.match(corrected.text,/you win/i)
  const dup=await ask('I have Qc 3c, he has Qc Td, flop is 8h 8s 8c.')
  assert.match(dup.text,/twice/i)
  assert.equal(dup.visual,undefined)
})

test('A partial board has a leader, then new shared cards update both players',async()=>{
  const ask=conversation()
  const start=await ask('As Qs vs Td Th on 4d 4s 5h. Who leads?')
  assert.match(start.text,/friend leads so far/i)
  assert.match((await ask('Turn is Ac')).text,/you lead so far/i)
  const river=await ask('River is Qc')
  assert.match(river.text,/you win/i)
  assert.equal(river.sharedExample.trail.at(-1).board.length,5)
  assert.deepEqual((await ask('Restore the original board')).visual,start.visual)
})

test('Shuffled learner deals and board-first descriptions agree with the engine across 48 examples',async()=>{
  let seed=341
  const uniform=n=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
  for(let i=0;i<48;i++){
    const d=deck()
    const draw=()=>d.splice(uniform(d.length),1)[0]
    const board=Array.from({length:5},draw),a=[draw(),draw()],b=[draw(),draw()]
    const prompt='Board '+board.join(' ')+'. My opponent has '+b.join(' ')+'. I have '+a.join(' ')+'. Who wins?'
    const line=await conversation()(prompt)
    const sides=[a,b].map(cards=>evaluate([...cards,...board]))
    const difference=compare(...sides)
    assert.match(line.text,difference>0?/you win/i:difference<0?/friend wins/i:/split/i,prompt)
    for(const [j,row] of line.visual.rows.entries()){
      assert.equal(compare(evaluate(row.cards),sides[j]),0)
      assert.ok(row.cards.every(c=>board.includes(c)||[a,b][j].includes(c)))
    }
  }
})

