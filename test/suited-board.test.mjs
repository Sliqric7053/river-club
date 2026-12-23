import test from 'node:test'
import assert from 'node:assert/strict'
import {reply} from '../dist/converse.js'
import {create,view} from '../dist/engine.js'
import {evaluate} from '../dist/cards.js'

function chat(){
 const position=view(create({dealer:1}),0),safe=structuredClone(position)
 let history=[]
 return async text=>{
   const answer=await reply({view:position,history,text})
   history=[...history,{role:'user',text},{role:'assistant',...answer}].slice(-12)
   assert.deepEqual(position,safe)
   return answer
 }
}

test('Shared royal flushes, private transfer of each rank and reversal across all suits',async()=>{
 const suits=['hearts','clubs','diamonds','spades']
 const ranks=['ace','king','queen','jack','ten']
 for(const [i,suit] of suits.entries())for(const rank of ranks){
   const ask=chat()
   const start=await ask('Say the middle has A K Q J 10 and they’re all '+suit+'. I have two 2s. Is that good or bad for me?')
   assert.match(start.text,/royal flush.*split/i)
   const board=start.visual.rows[0].cards
   assert.ok(board.every(c=>c.endsWith(suit[0])))
   assert.equal(evaluate(board).name,'Royal flush')
   assert.deepEqual(start.sharedExample.trail[0].you,[])
   assert.match((await ask('My friend has two aces though. Do I still get some of the money?')).text,/split/)
   const other=suits[(i+1)%4].slice(0,-1)
   const turn=await ask('What if the '+rank+' is a '+other+' instead and I have the '+rank+' of '+suit+'?')
   assert.match(turn.text,/you win.*royal flush/i)
   const [shared,hero]=turn.visual.rows
   assert.equal(evaluate(shared.cards).rank,4)
   assert.equal(evaluate(hero.cards).name,'Royal flush')
   assert.deepEqual((await ask('Undo')).visual,start.visual)
 }
})

test('A lower shared run cannot establish a tie and a duplicated rank is impossible with one suit',async()=>{
 const ask=chat()
 const lower=await ask('The board is 3 4 5 6 7 all diamonds. Who wins?')
 assert.equal(lower.unclear,true)
 assert.match(lower.text,/straight flush.*private/i)
 assert.deepEqual(lower.visual.rows[0].cards,['3d','4d','5d','6d','7d'])
 assert.match((await ask('The board is 3 4 5 5 7 all diamonds.')).text,/repeat/)
 assert.match((await ask('The board is Ah Kh Qh Jh Th. Who wins?')).text,/split/)
 const ambiguous=await ask('What if the ten is a club instead and I have the queen of hearts?')
 assert.equal(ambiguous.unclear,true)
 assert.deepEqual(ambiguous.sharedExample.trail.at(-1).board,['Ah','Kh','Qh','Jh','Th'])
})
