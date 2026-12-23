import test from 'node:test'
import assert from 'node:assert/strict'
import {create, act, advance, legal,view} from '../dist/engine.js'
import {compare, deck, evaluate} from '../dist/cards.js'
import {publicShowdown} from '../dist/showdown.js'
import {diagram} from '../dist/coach-diagram.js'
import {reply} from '../dist/converse.js'

const split=s=>s.split(' ')
const rows=r=>r.visual.rows.map(v=>v.cards)
const base=split('Qc As 9c Td Kh Kd Ks 7c Ah 5c Tc 2d')
function game(order=base,seats=2,end=true){
  const g=create({dealer:1,stacks:Array(seats).fill(400),order})
  while(end?!g.result:g.board.length<5){
    if(g.actor<0)advance(g)
    else act(g,{type:legal(g).check?'check':'call'})
  }
  return g
}
function session(g=game()){
  const showdown=publicShowdown(g)
  const before=structuredClone(g)
  const history=[]
  const ask=async text=>{
    const v=view(g,0), frozen=structuredClone(v)
    const result=await reply({view:v,text,history,showdown})
    if(result.visual)assert.ok(diagram(result.visual))
    assert.deepEqual(v,frozen)
    assert.deepEqual(g,before)
    assert.doesNotMatch(result.text,/undefined|NaN|Infinity/)
    history.push({role:'user',text},{role:'assistant',...result})
    return result
  }
  return {ask,history}
}
test('An atomic two-card edit, river change and opponent edit replay against the verified deal',async()=>{
  const {ask}=session()
  const real=await ask('Who won?')
  const ours=await ask('Change both of my private cards to the ace of clubs and jack of clubs')
  assert.match(ours.text,/you win.*jack beats ten/i)
  assert.equal(ours.outcome.trail.length,1)
  assert.deepEqual(ours.outcome.branch.to,['Ac','Jc'])
  const river=await ask('Also change the river to 3s')
  assert.equal(river.outcome.trail.length,2)
  const their=await ask('Suppose Maya had Qd Qh instead')
  assert.equal(their.outcome.trail.length,3)
  assert.match(their.text,/you lose.*two pair/i)
  const both=await ask('Compare our alternatives')
  assert.deepEqual(rows(both),[...rows(real),...rows(their)])
  assert.deepEqual(rows(await ask('Undo')),rows(river))
  assert.deepEqual(rows(await ask('Undo')),rows(ours))
  assert.deepEqual(rows(await ask('Undo')),rows(real))
})

test('A duplicated, mismatched, partial or tampered replacement cannot change a shown outcome',async()=>{
  const {ask,history}=session()
  const real=await ask('Explain the result')
  for(const q of ['Change my hole cards to 2d Jc','Replace my two cards with Ac Ac',
    'Change both cards to kings','Replace my 4d 4s with Ac Jc','Give me As 5d instead']){
    const bad=await ask(q)
    assert.match(bad.text,/\?/,q)
    assert.equal(bad.outcome.trail.length,0)
    assert.deepEqual(rows(await ask('Who won?')),rows(real))
  }
  await ask('Replace my Qc 9c with Ac Jc')
  history.at(-1).outcome.trail[0].to=['As','Jc']
  const forged=await ask('Why?')
  assert.match(forged.text,/can’t verify/i)
  assert.equal(forged.visual,undefined)
})

test('An alternate winner exists only if another legal card actually changes the winner',async()=>{
  const {ask}=session()
  const start=await ask('Why did I lose?')
  assert.match(start.text,/kicker/)
  const flip=await ask('Can you show me what would have needed to change?')
  assert.match(flip.text,/hypothetical.*you would win/i)
  assert.ok(compare(...rows(flip).map(evaluate))>0)
  assert.deepEqual(rows(await ask('Undo')),rows(start))
  const other=session(game(split('2c 4d 6h 8s 3d As Ks Qs 9c Js Ac Ts')))
  assert.match((await other.ask('Who won?')).text,/split/)
  const fixed=await other.ask('Show a different winner by changing the river')
  assert.ok(fixed.outcome.branch)
  assert.ok(compare(...rows(fixed).map(evaluate))<0)
  assert.match(fixed.text,/lose/i)
})

test('Multiway pair edits and reversals agree with a separate pass over all eligible hands',async()=>{
  let seed=8147
  for(let seats=2;seats<=6;seats++)for(let n=0;n<10;n++){
    const order=deck()
    for(let i=order.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const j=seed%(i+1)
      ;[order[j],order[i]]=[order[i],order[j]]
    }
    const g=game(order,seats)
    const {ask}=session(g)
    const held=g.players.map(p=>[...p.cards])
    const replacement=order.filter(c=>![...held.flat(),...g.board].includes(c)).slice(0,2)
    const prior=await ask('Who won?')
    const line=await ask('What if I held '+replacement.join(' ')+' instead?')
    held[0]=replacement
    const [mine,...others]=held.map(cards=>evaluate([...cards,...g.board]))
    const other=others.reduce((a,b)=>compare(a,b)>0?a:b)
    const delta=compare(mine,other)
    assert.match(line.text,delta>0?/you win/i:delta<0?/you lose/i:/you split/i)
    assert.equal(compare(evaluate(rows(line)[0]),mine),0)
    assert.equal(compare(evaluate(rows(line)[1]),other),0)
    assert.deepEqual(rows(await ask('Undo')),rows(prior))
  }
})

test('A live-board trial uses only supplied cards and the public board; a correction preserves private cards',async()=>{
  const g=game(base,2,false)
  const {ask}=session(g)
  const sample=await ask('What if I was dealt Jc Jd on this board?')
  assert.deepEqual(rows(sample),[[...g.players[0].cards,...g.board],['Jc','Jd',...g.board]])
  const turn=await ask('Try 4d on the river')
  assert.deepEqual(rows(turn).at(-1),['Jc','Jd',...g.board.slice(0,4),'4d'])
  await ask('No, I meant the six of hearts for the river')
  const back=await ask('Undo that last change')
  assert.match(back.text,/river.*4♦/i)
  assert.deepEqual(rows(back)[0],rows(turn).at(-1))
  assert.deepEqual(rows(await ask('Compare the alternatives')),[rows(sample).at(-1),rows(turn).at(-1)])
  const rival=await ask('If Maya were holding 4c 4h, who would win?')
  assert.match(rival.text,/hypothetical.*Maya wins/i)
  assert.deepEqual(rival.sharedExample.trail.at(-1).you,['Jc','Jd'])
  assert.deepEqual(rival.sharedExample.trail.at(-1).board,rows(turn).at(-1).slice(2))
  assert.doesNotMatch(JSON.stringify(rival.sharedExample),/As|Td/)
})

test('A hypothetical revealed opponent never reads a hidden hand, including a coincidental match',async()=>{
  const g=game(base,2,false),v=view(g,0)
  const text='Imagine Maya showed the ace of spades and ten of diamonds. Who wins?'
  Object.defineProperty(v.players[1],'cards',{get(){throw Error('Hidden cards')}})
  const r=await reply({view:v,text})
  assert.match(r.text,/hypothetical.*Maya wins/i)
  assert.deepEqual(r.sharedExample.trail[0].them,['As','Td'])
  assert.match((await reply({view:v,text:'What if Maya had Qc Ks?'})).text,/already/)
})

test('A supplied two-player comparison survives an alternate winner, named edit, clarification and undo',async()=>{
  const {ask}=session(game(base,2,false))
  const a=await ask('I have 3c 8c, my friend has 4s 9d. Board Qh Qs Js Jd 2c. Who wins?')
  const changed=await ask('Can we flip the winner?')
  assert.match(changed.text,/hypothetical.*you win/i)
  assert.ok(compare(...rows(changed).map(evaluate))>0)
  assert.deepEqual(rows(await ask('Undo')),rows(a))
  const result=await ask('Change both my cards to Kh Kd')
  assert.match(result.text,/you win/i)
  const other=await ask('Give my friend Ac Ah instead')
  assert.match(other.text,/friend wins/i)
  assert.deepEqual(rows(await ask('Compare with the original')),[...rows(a),...rows(other)])
  const bad=await ask('Change my private cards to Qh Qc')
  assert.deepEqual(bad.sharedExample.trail,other.sharedExample.trail)
  assert.deepEqual(rows(await ask('Undo')),rows(result))
  assert.deepEqual(rows(await ask('Restore the original')),rows(a))
})

test('Rank and suit uncertainty is retained until resolved and rank-only updates never insert suits',async()=>{
  const {ask}=session(game(base,2,false))
  const first=await ask('Suppose I hold a queen and a nine. Are those suited?')
  assert.match(first.text,/don’t know/)
  assert.deepEqual(first.rankExample.trail[0],['Q?','9?'])
  const queen=await ask('The queen of clubs. What symbol does the nine have?')
  assert.deepEqual(queen.rankExample.trail.at(-1),['Qc','9?'])
  assert.match((await ask('Make the nine a club')).text,/same suit/)
  assert.deepEqual((await ask('Undo')).rankExample.trail.at(-1),['Qc','9?'])
  const full=await ask('I have jack jack jack two two')
  assert.match(full.text,/full house/i)
  assert.match((await ask('What if the last two were a jack?')).text,/four of a kind/i)
  assert.match((await ask('Which hands could beat four jacks?')).text,/straight flush.*four aces/i)
})

test('A corrected draw explains the actual missing ranks and cards instead of reusing the old outs',async()=>{
  const {ask}=session(game(base,2,false))
  const open=await ask('I hold 6s 7d. Flop 4c 5d Kh. How many outs to get a straight?')
  assert.match(open.text,/8 of 47/)
  const ranks=await ask('Which ranks complete it?')
  assert.match(ranks.text,/three or an eight/)
  const cards=rows(ranks).slice(1).flat()
  assert.equal(cards.length,8)
  for(const c of cards)assert.equal(evaluate([...rows(ranks)[0],c]).rank,4)
  const gap=await ask('Drop 4c and put 3d. Which rank helps now?')
  assert.match(gap.text,/four.*4 of 47/i)
  assert.match((await ask('Eight outs again?')).text,/4 of 47/)
})


test('A two-hand discussion asks for missing ownership instead of choosing a seat implicitly',async()=>{
  const {ask}=session()
  await ask('Why did I lose?')
  const unclear=await ask('Replace the two private cards with Ac Jh')
  assert.match(unclear.text,/whose/i)
  assert.equal(unclear.outcome.trail.length,0)
  const shared=session(game(base,2,false))
  const prior=await shared.ask('I have Qc 9c, Maya has As Td. Board Kd Ks 7c 5c 2d.')
  const missing=await shared.ask('Replace both cards with Ac Jc')
  assert.match(missing.text,/whose/i)
  assert.deepEqual(missing.sharedExample,prior.sharedExample)
})
