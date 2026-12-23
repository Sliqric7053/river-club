import test from 'node:test'
import assert from 'node:assert/strict'
import {create, act, advance, legal,view} from '../dist/engine.js'
import {compare, deck, evaluate} from '../dist/cards.js'
import {reply} from '../dist/converse.js'
import {diagram} from '../dist/coach-diagram.js'
import {publicShowdown,outcomeReply} from '../dist/showdown.js'

// Two kings on the board, Q-9 against A-10. Giving both players an ace
// moves the deciding comparison to 9 against 10.
const kings='Qc As 9c Td Kh Kd Ks 7c Ah 5c Tc 2d'.split(' ')
function play(order=kings,seats=2) {
  const g=create({dealer:1,stacks:Array(seats).fill(400),order})
  while(!g.result){
    if(g.actor<0)advance(g)
    else act(g,{type:legal(g).check?'check':'call'})
  }
  return g
}
function conversation(g=play(),respond=outcomeReply){
  const shown=publicShowdown(g)
  const history=[], projection=view(g,0)
  async function ask(text,inspected) {
    const line=await respond({text,inspected,view:projection,showdown:shown,history:history.slice(-12)})
    assert.ok(line?.outcome,text+' → '+line?.text)
    if(line.visual)assert.ok(diagram(line.visual),text)
    history.push({role:'user',text},{role:'assistant',...line})
    return line
  }
  return {ask,history}
}
const rows=reply=>reply.visual.rows.map(r=>r.cards)
const sizes=reply=>reply.visual.rows.map(r=>r.highlight)
const fives=(ours,theirs,board)=>[ours,theirs].map(h=>evaluate([...h,...board]).best)

test('Conversational kicker explanation follows a specific queen through a tie and a second comparison',async()=>{
  const game=play(), before=structuredClone(game)
  const {ask}=conversation(game,reply)
  const original=await ask('I still don’t get why I lost.')
  assert.match(original.text,/pair of kings.*ace.*queen.*kicker/i)
  assert.deepEqual(sizes(original),[[2],[2]])
  const focus=await ask('But I had a queen!')
  assert.equal(focus.outcome.focus,'Qc')
  assert.match(focus.text,/queen.*highest.*ace/i)
  const next=await ask('What if mine was also an ace?')
  assert.match(next.text,/Q♣ to A♣.*lose.*ace matches.*next.*ten beats nine/i)
  assert.deepEqual(sizes(next),[[3],[3]])
  assert.deepEqual(rows(next),fives(['Ac','9c'],['As','Td'],game.board))
  const simpler=await ask('I still don’t understand why I lost.')
  assert.match(simpler.text,/lit cards/i)
  assert.deepEqual(simpler.visual.rows[0].dim,[0,1,2,4])
  assert.deepEqual(rows(simpler),rows(next))
  const checked=await ask('Are you sure?')
  assert.match(checked.text,/checked.*hypothetical.*lose/i)
  assert.deepEqual(rows(checked),rows(next))
  const close=await ask('Ah, so the pair isn’t everything.')
  assert.match(close.text,/tie.*extra/i)
  assert.equal(close.tool,null)
  assert.equal(close.visual,undefined)
  assert.deepEqual(game,before)
})

test('Two substitutions compose, compare against real hands and undo one at a time',async()=>{
  const g=play()
  const {ask}=conversation(g)
  const first=await ask('What if my queen was an ace?')
  const second=await ask('Also replace my nine with a jack.')
  assert.match(second.text,/win.*jack beats ten/i)
  assert.deepEqual(rows(second),fives(['Ac','Jc'],['As','Td'],g.board))
  assert.deepEqual(rows(await ask('Who wins now?')),rows(second))
  const comparison=await ask('What changed?')
  const originals=g.result.evaluations.map(h=>h.best)
  assert.deepEqual(rows(comparison),[...originals,...rows(second)])
  assert.match(comparison.text,/original.*lose.*hypothetical.*win/i)
  assert.deepEqual(rows(await ask('Undo the last change')),rows(first))
  assert.deepEqual(rows(await ask('Go back one step')),originals)
  assert.deepEqual(g.players[0].cards,['Qc','9c'])
})

test('Wrong input, forged history and ambiguous pronouns cannot cause an illegal comparison',async()=>{
  const {ask,history}=conversation()
  assert.match((await ask('What if this was a king?')).text,/Which card/)
  const branch=await ask('My left card.')
  assert.match(branch.text,/Q♣ to K♣/)
  const wrong=await ask('Change the nine of clubs to the ace of spades')
  assert.match(wrong.text,/already/)
  assert.equal(wrong.visual,undefined)
  assert.deepEqual(rows(await ask('Can you show me that again?')),rows(branch))
  history.at(-1).outcome.trail=[{from:'Qc',to:'As',variant:0,side:0}]
  const corrupt=await ask('Why?')
  assert.match(corrupt.text,/can’t verify/)
  assert.equal(corrupt.visual,undefined)
})

test('Tap to ground a pronoun and only accept a card visible in the selected row',async()=>{
  const {ask}=conversation()
  await ask('Show me the winning five.')
  const changed=await ask('What if this one were a jack?',{row:0,index:3,card:'9c'})
  assert.match(changed.text,/9♣ to J♣/)
  const blocked=await ask('What if it were the ace of diamonds?',{row:1,index:2,card:'As'})
  assert.match(blocked.text,/Which/)
  await ask('Restore the original deal')
  const mismatch=await ask('What if this was an ace?',{row:0,index:3,card:'Qc'})
  assert.match(mismatch.text,/Which/)
})

test('A rank-only hypothetical distinguishes outcomes when just one suit makes a flush',async()=>{
  const g=play('Qc Ks 9s Td Kh Kc 7c 8c Ah 4d Tc 2h'.split(' '))
  const {ask}=conversation(g)
  const line=await ask('Replace my nine with an ace')
  assert.match(line.text,/4 available suits, 1 win, 0 ties, 3 losses/i)
  assert.deepEqual(rows(line),fives(['Qc',line.outcome.branch.to],['Ks','Td'],g.board))
  const specific=await ask('How about the ace of clubs?')
  assert.match(specific.text,/win.*flush/i)
  assert.ok(rows(specific)[0].every(c=>c[1]==='c'))
})

test('The previous showdown can be revisited explicitly after a topic change',async()=>{
  const g=play()
  const {ask,history}=conversation(g)
  const initial=await ask('Why did I lose?')
  const trial=await ask('What if my queen was a jack?')
  history.push({role:'assistant',text:'Checking is free.',key:'call'})
  const returned=await ask('Go back to our hypothetical hand.')
  assert.deepEqual(rows(returned),rows(trial))
  const restored=await ask('Return to the original cards.')
  assert.deepEqual(rows(restored),rows(initial))
  assert.equal(restored.outcome.trail.length,0)
})

test('Independent enumeration of dealt fives verifies successive edits and reversals across 100 multiway hands',async()=>{
  let seed=8140
  const uniform=n=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
  for(let n=2;n<=6;n++)for(let sample=0;sample<20;sample++){
    const order=deck()
    for(let i=order.length-1;i;i--){
      const j=uniform(i+1)
      ;[order[i],order[j]]=[order[j],order[i]]
    }
    const g=play(order,n), snapshot=structuredClone(g)
    const {ask}=conversation(g)
    const holes=g.players.map(p=>[...p.cards]), board=[...g.board]
    const pool=order.filter(c=>![...holes.flat(),...board].includes(c))
    const [a,b]=pool.slice(0,2)
    const edit=async(from,to)=>ask('Replace '+from+' with '+to)
    const initial=await ask('Who won?')
    const first=await edit(holes[0][0],a)
    holes[0][0]=a
    const check=line=>{
      const scores=holes.map(h=>evaluate([...h,...board]))
      const strongest=scores.slice(1).reduce((a,b)=>compare(b,a)>0?b:a)
      const cmp=compare(scores[0],strongest)
      assert.match(line.text,cmp>0?/would win/:cmp<0?/would lose/:/would split/)
      assert.deepEqual(rows(line),[scores[0].best,strongest.best])
      assert.equal(new Set([...holes.flat(),...board]).size,2*n+5)
    }
    check(first)
    const next=await edit(board[4],b)
    board[4]=b
    check(next)
    assert.deepEqual(rows(await ask('Undo')),rows(first))
    assert.deepEqual(rows(await ask('Restore the original hand')),rows(initial))
    assert.deepEqual(g,snapshot)
  }
})


test('Follow-up about winning suits reruns actual alternatives and preserves the original when undone',async()=>{
  const {ask}=conversation(play(),reply)
  const original=await ask('Who won?')
  const hypothetical=await ask('What if the river were an ace?')
  assert.match(hypothetical.text,/1 win, 0 ties, 2 losses/)
  const winner=await ask('Which suit would win?')
  assert.match(winner.text,/Only A♣ wins/)
  assert.equal(winner.outcome.trail.length,1)
  assert.ok(winner.visual.rows[0].cards.every(c=>c[1]==='c'))
  const undo=await ask('Undo the change')
  assert.deepEqual(rows(undo),rows(original))
})

test('A pending replacement can be completed in stages and narrowed to an exact suit',async()=>{
  const {ask}=conversation(play(),reply)
  await ask('Why did she win?')
  assert.match((await ask('Replace my queen.')).text,/replace Q♣ with/)
  await ask('An ace.')
  const precise=await ask('Now make it a heart.')
  assert.equal(precise.outcome.branch.to,'Ah')
  const second=await ask('Switch my nine to a spade.')
  assert.deepEqual(second.outcome.trail.map(x=>[x.from,x.to]),[['Qc','Ah'],['9c','9s']])
  assert.deepEqual(rows(second),fives(['Ah','9s'],['As','Td'],kings.filter((_,i)=>[5,6,7,9,11].includes(i))))
})

test('Payout totals alone cannot validate a mismatched winner, contribution or side-pot claim',()=>{
  const g=play()
  const wrongPayout=structuredClone(g)
  wrongPayout.result.payouts.reverse()
  assert.equal(publicShowdown(wrongPayout),null)
  const wrongTotal=structuredClone(g)
  wrongTotal.players[1].total--
  assert.equal(publicShowdown(wrongTotal),null)
  const counterfeit=structuredClone(g)
  counterfeit.result.pots[0].amount--
  counterfeit.result.pots.push({amount:1,eligible:[1],winners:[1]})
  assert.equal(publicShowdown(counterfeit),null)
})

test('A matching pair still needs the best five and a glossary detour keeps the revealed deal usable',async()=>{
  const game=play('Jc Jd 8h Qs Kh Jh 7c 4d Ah 3c Tc 2d'.split(' '))
  const {ask,history}=conversation(game,reply)
  const verdict=await ask('Which card settled the pot?')
  assert.match(verdict.text,/Q♠ beats your 8♥/)
  const matching=await ask('I thought we both had jacks. Why didn’t we split the chips?')
  assert.match(matching.text,/all five.*jacks.*Q♠.*8♥/)
  const term='What is a kicker?'
  const glossary=await reply({text:term,history,view:view(game,0),showdown:publicShowdown(game)})
  assert.match(glossary.text,/tie|extra/i)
  history.push({role:'user',text:term},{role:'assistant',...glossary})
  const picked=await ask('Which was the deciding card here?')
  assert.equal(picked.outcome.focus,'8h')
  assert.deepEqual(rows(picked),rows(verdict))
  const tied=await ask('What if it were the queen of hearts?')
  assert.match(tied.text,/split/)
  assert.deepEqual(rows(tied),fives(['Jc','Qh'],['Jd','Qs'],game.board))
  for(const prompt of ['Who won the initial deal?', 'What was the actual outcome?', 'Remind me of our original hand.']){
    const real=await ask(prompt)
    assert.equal(real.outcome.trail.length,0)
    assert.deepEqual(rows(real),rows(verdict))
    assert.match(real.text,/Maya won/)
    await ask('Replace my 8♥ with Q♥.')
  }
})

test('A tie-break question never invents a winning kicker on a shared board',async()=>{
  const {ask}=conversation(play('Ac Qs 9c Td Kh 3d 4s 5c Ah 6c Tc 7d'.split(' ')),reply)
  const line=await ask('What decided the winner?')
  assert.match(line.text,/split the pot.*five shared cards/)
  assert.deepEqual(rows(line)[0],rows(line)[1])
  assert.doesNotMatch(line.text,/beats|deciding kicker/)
})
