// Branch-level invariants against the same card evaluator as the live game.
// The sample generator uses a seeded, repeatable Fisher–Yates shuffle.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fullCards, explainCards } from '../dist/fullcards.js'
import { deck, evaluate, compare } from '../dist/cards.js'
import { parseQuestion } from '../dist/semantics.js'
import { contrast } from '../dist/showdown.js'
import { diagram } from '../dist/coach-diagram.js'
import { exercise } from '../dist/course.js'

const context=(text,extra={})=>{
  const f=parseQuestion(text,extra.prev)
  return {...extra,f,t:f.t}
}
const ask=(text,state,extra)=>fullCards(context(text,extra),state)
const initial=cards=>({kind:'cards',origin:'learner',cards})
const split=s=>s.split(' ')
function shuffled(seed){
  const cards=deck()
  for(let i=cards.length-1;i>0;i--){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const j=seed%(i+1)
    ;[cards[i],cards[j]]=[cards[j],cards[i]]
  }
  return cards
}

test('Exact holdings use the same cards for the result, the visual and subsequent replacements',()=>{
  let state=ask('I have 3c 4♥ five of spades 6d 7♣. Straight?').state
  assert.deepEqual(state.cards,split('3c 4h 5s 6d 7c'))
  const sequence=[
    ['What if I change the five to a nine?','3c 4h 9s 6d 7c',0],
    ['Swap the third card for 5s.','3c 4h 5s 6d 7c',4],
    ['Add the ace of hearts','3c 4h 5s 6d 7c Ah',4],
    ['What if I changed its suit to diamonds instead?','3c 4h 5s 6d 7c Ad',4],
    ['Add 2♦','3c 4h 5s 6d 7c Ad 2d',4],
    ['Remove the three of clubs.','4h 5s 6d 7c Ad 2d',0],
    ['Replace 7c with 7d. Does that still qualify?','4h 5s 6d 7d Ad 2d',0],
    ['Remove that card.','4h 5s 6d Ad 2d',0]
  ]
  for(const [text,expected,rank] of sequence){
    const old=structuredClone(state)
    const result=ask(text,state)
    assert.deepEqual(state,old,text)
    assert.deepEqual(result.state?.cards,split(expected),text)
    assert.deepEqual(result.plan.visual.rows.map(r=>r.cards),[old.cards,split(expected)],text)
    assert.equal(evaluate(result.state.cards).rank,rank)
    assert.ok(diagram(result.plan.visual))
    state=result.state
  }
})

test('Card branches reject absent, duplicate, ambiguous, stale and impossible edits without advancing',()=>{
  const state=initial(split('2d 2s 5d 6d 9c'))
  for(const text of ['Change the two to a heart','Replace a diamond with a club','Remove 9s',
    'Change 2d to 2s','Add 5d','Remove the seventh card','Replace them all with aces',
    'Change the suit','Add a heart','Replace the 9c with 2d and change 6d to 7c']){
    const result=ask(text,state)
    assert.ok(result?.plan.text.includes('?'),text)
    assert.ok(!result.state,text)
  }
  const last=ask('Add a 7c',ask('Add 4h',state).state)
  assert.ok(!ask('Add Qc',last.state).state)
  assert.equal(ask('Remove the king of diamonds',initial(['Kd'])).state,undefined)
  assert.equal(ask('What does it mean?',initial(['bad'])),undefined)
  const invalid=explainCards(context('How about now?'),initial(['2s','2s']))
  assert.ok(!invalid.visual)
  assert.match(invalid.text,/\?/)
})

test('Scenario edits use the tapped card in the chosen diagram, never a hidden or later card',()=>{
  const prev={visual:contrast('flush'),key:'flush'}
  const inspected={row:0,index:2,card:'7d'}
  const changed=ask('What if I replaced it with 7♥?',null,{prev,inspected})
  assert.deepEqual(changed.base.cards,prev.visual.rows[0].cards)
  assert.equal(changed.state.origin,'example')
  assert.deepEqual(changed.state.cards,prev.visual.rows[1].cards)
  const stale=ask('What if I replaced it with 7♥?',null,{prev,inspected:{...inspected,card:'7s'}})
  assert.ok(!stale.state)
  assert.deepEqual(stale.plan.visual,prev.visual)
  const selected=ask('Replace that card with a queen',changed.state,{prev:changed.plan,inspected:{row:0,index:4,card:'Kh'}})
  assert.equal(selected.state.cards[4],'Qh')
  const lesson=exercise('suit',0)
  const edit=ask('Replace 9♥ with 9♦',null,{q:lesson})
  assert.equal(edit.state.origin,'lesson')
  assert.equal(edit.state.cards[0],'9d')
  assert.equal(lesson.rows[0].cards[0],'9h')
  const v={mine:['Ks','2d'],board:['Qh','5d','Ah']}
  const screenshot=structuredClone(v)
  const trial=ask('Change Ks to an ace',null,{v})
  assert.equal(trial.state.origin,'table')
  assert.deepEqual(trial.state.cards,['As','2d','Qh','5d','Ah'])
  assert.deepEqual(v,screenshot)
  assert.equal(ask('What if her king were a queen?',null,{v}),undefined)
  assert.equal(ask('Replace that card with 2h',null,{showdown:{}}),undefined)
})

test('A learner holding remains the reference after an optional draw illustration',()=>{
  const first=ask('What are my flush odds with Ah 6h Kh 9h 2c?')
  assert.match(first.plan.text,/9 of 47/)
  assert.match(first.plan.text,/378 of 1081/)
  assert.equal(first.plan.visual.rows[0].cards.length,6)
  assert.equal(first.state.cards.length,5)
  const next=ask('Add the 4d.',first.state,{prev:first.plan})
  assert.equal(next.state.cards.length,6)
  const blocked=ask('What are the odds now?',next.state)
  assert.match(blocked.plan.text,/9 of 46/)
  assert.doesNotMatch(blocked.plan.text,/1081/)
  assert.match(ask('What about winning?',next.state).plan.text,/other hand/)
})

test('Questions about a mixed hand distinguish a straight, a flush and a straight flush',()=>{
  const cards=initial(split('2s 3s 4s 5s 8s 6d 7c'))
  const flush=ask('Is this a flush?',cards)
  const straight=ask('Is there a straight among these?',cards)
  const both=ask('Is this a straight flush?',cards)
  assert.match(flush.plan.text,/^Yes/)
  assert.match(straight.plan.text,/^Yes/)
  assert.match(both.plan.text,/^No/)
  assert.deepEqual(flush.plan.visual.rows[0].cards,cards.cards)
  const tie=ask('Which wins, As Ks Qs Js Ts vs Ah Kh Qh Jh Th?')
  assert.match(tie.plan.text,/tie/)
  const duel=ask('Which is stronger, Ad Ac 5h 4h Kc or Ah As Qh 4c 5c?')
  assert.match(duel.plan.text,/first hand wins/i)
  assert.match(duel.plan.text,/kicker/)
})

test('Property · generated substitutions preserve count, reverse exactly and agree with evaluator and highlights',()=>{
  for(let seed=1;seed<=360;seed++){
    const n=2+seed%6, slot=(seed*17+1)%n
    const deck=shuffled(seed)
    const cards=deck.slice(0,n)
    const from=cards[slot],to=deck[n]
    const initial=ask('Read '+cards.join(' ')+' for me')
    assert.deepEqual(initial.state.cards,cards)
    const next=ask('Replace '+from+' with '+to,initial.state)
    const expected=cards.with(slot,to)
    assert.deepEqual(next.state?.cards,expected,from+' → '+to)
    const hand=evaluate(expected)
    assert.ok(next.plan.text.toLowerCase().includes(hand.detail.toLowerCase()),next.plan.text)
    assert.deepEqual(next.plan.visual.rows.map(r=>r.highlight),[[slot],[slot]])
    const reverse=ask('Swap '+to+' for '+from,next.state)
    assert.deepEqual(reverse.state.cards,cards)
    assert.equal(compare(evaluate(reverse.state.cards),evaluate(cards)),0)
    if(n>=5){
      const read=ask('What are the best five?',next.state)
      const r=read.plan.visual.rows[0]
      assert.deepEqual(r.highlight.map(i=>r.cards[i]).sort(),hand.best.slice().sort())
    }
  }
})

test('An unspecified rank or suit branches over all available cards without choosing one',()=>{
  const question=ask('I have 9s 8s 7s 6s 5h. What would one more spade do?')
  assert.deepEqual(question.state.cards,split('9s 8s 7s 6s 5h'))
  assert.match(question.plan.text,/9 possible spades/i)
  assert.match(question.plan.text,/straight flush \(2\)/i)
  assert.match(question.plan.text,/flush \(7\)/i)
  assert.deepEqual(question.plan.visual.rows[0].cards,question.state.cards)
  const rejected=ask('nine',question.state,{prev:question.plan})
  assert.ok(!rejected.state)
  const next=ask('five',question.state,{prev:rejected.plan})
  assert.deepEqual(next.state.cards,split('9s 8s 7s 6s 5h 5s'))
  assert.equal(evaluate(next.state.cards).rank,8)
})

test('Card-specific questions remain grounded even when the learner names another category',()=>{
  const state=initial(split('Qh 5h 6h 9h 7h'))
  const status=ask('How about two pair?',state)
  assert.match(status.plan.text,/two pair/i)
  assert.doesNotMatch(status.plan.text,/kings|eights/i)
  assert.deepEqual(status.plan.visual.rows[0].cards,state.cards)
  assert.match(ask('What suit is the fourth?',state).plan.text,/9♥.*hearts/)
  assert.match(ask('Which is highest?',state).plan.text,/Q♥/)
  assert.match(ask('Which five do I use?',state).plan.text,/Q♥ 9♥ 7♥ 6♥ 5♥/)
  assert.match(ask('Does a full house beat this?',state).plan.text,/full house beats flush/i)
})

test('An edit needs a source and a card count alone cannot identify a hand',()=>{
  const v={mine:['Ks','2d'],board:[]}
  for(const prompt of ['Could you swap this for a heart?', 'Please remove one', 'I’ve got 6 cards. What hand do I have?', 'Change my card to a queen.']){
    const result=ask(prompt,null,{v})
    assert.match(result.plan.text,/\?/,prompt)
    assert.equal(result.state,undefined)
    assert.equal(result.plan.visual,null)
  }
})

test('Unseen suits use deck subtraction on visible cards, with a different denominator on turn and flop',()=>{
  const mine=['Qc','9c']
  for(const board of [['5d','8c','Jc'],['5d','8c','Jc','Ks']]){
    const v={mine,board},before=structuredClone(v)
    const result=ask('How many of my suit are left in the deck?',null,{v})
    const n=deck().filter(c=>c[1]==='c'&&![...mine,...board].includes(c)).length
    assert.ok(result.plan.text.includes(n+' clubs unseen'))
    assert.ok(result.plan.text.includes(n+' of '+(52-mine.length-board.length)))
    assert.equal(result.plan.visual.rows[0].highlight.length,4)
    assert.deepEqual(v,before)
  }
  const v={mine:['Qc','9d'],board:['5d','8c','Jc']}
  assert.match(ask('How many cards of my suit are unseen?',null,{v}).plan.text,/Which suit/)
  assert.match(ask('How many diamonds are left?',null,{v}).plan.text,/11 diamonds/)
})

test('Community cards advance one street at a time, independent of proposed visual completions',async()=>{
  const {reply}=await import('../dist/converse.js')
  const history=[]
  const next=async text=>{
    const r=await reply({text,history})
    history.push({role:'user',text},{role:'assistant',...r})
    return r
  }
  await next('I have Qc Kc. Flop is 4c 5c 9d. What do I have?')
  const count=await next('How many clubs complete this flush?')
  assert.match(count.text,/one more club/i)
  assert.match(count.text,/9 of 47/)
  const odds=await next('Odds if I get both cards?')
  assert.match(odds.text,/378 of 1081/)
  const result=await next('Suppose the turn comes up 9c.')
  assert.deepEqual(result.visual.rows.map(r=>r.cards),[split('Qc Kc 4c 5c 9d'),split('Qc Kc 4c 5c 9d 9c')])
  assert.match(result.text,/king-high flush/i)
  const limit=await next('Is that a guaranteed win?')
  assert.match(limit.text,/can’t guarantee/i)
  assert.match(limit.text,/full house/i)
  const river=await next('And what if the river is the 6d?')
  assert.deepEqual(river.visual.rows[1].cards,split('Qc Kc 4c 5c 9d 9c 6d'))
  const redo=await next('Replace the turn with Jh')
  assert.deepEqual(redo.visual.rows[1].cards,split('Qc Kc 4c 5c 9d Jh 6d'))
  assert.match(redo.text,/only four clubs/i)
})

test('Unspecified and skipped streets leave all known cards intact',()=>{
  const flop=initial(split('Qs 8c 7c 2d 3h'))
  assert.match(ask('What if the river were As?',flop).plan.text,/turn comes before the river/)
  const choices=ask('What if the turn was a queen?',flop)
  assert.ok(!choices.state)
  assert.match(choices.plan.text,/3 possible queens/)
  const selected=ask('diamonds',flop,{prev:choices.plan})
  assert.deepEqual(selected.state.cards,split('Qs 8c 7c 2d 3h Qd'))
  assert.match(ask('Change the turn to 8c',selected.state).plan.text,/duplicate/)
  assert.deepEqual(flop.cards,split('Qs 8c 7c 2d 3h'))
})

test('After rejecting a duplicate, a correction can supply just the new card and never edits another holding',()=>{
  const base=initial(split('8s 8h Kc Td 4c'))
  const rejected=ask('Swap 8h for Kc',base)
  assert.ok(!rejected.state)
  const revised=ask('Actually, I meant Kh',base,{prev:rejected.plan})
  assert.deepEqual(revised.state.cards,split('8s Kh Kc Td 4c'))
  assert.deepEqual(revised.base,base)
  const other=initial(split('8s 8h Kc Td 4d'))
  const stale=ask('Actually, I meant Kh',other,{prev:rejected.plan})
  assert.ok(!stale?.base)
  assert.deepEqual(other.cards,split('8s 8h Kc Td 4d'))
})
