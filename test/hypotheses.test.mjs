import test from 'node:test'
import assert from 'node:assert/strict'
import {deck, evaluate, compare} from '../dist/cards.js'
import {shorthand} from '../dist/art.js'
import {create, view} from '../dist/engine.js'
import {scenarios} from '../dist/hypotheses.js'

function visible(codes) {
  const [a,b,...board] = codes.split(' ')
  return {players:[{cards:[a,b]}],board}
}
const examples = codes => scenarios(visible(codes))
const sign = n => n > 0 ? 'win' : n < 0 ? 'lose' : 'tie'

test('Queens on the guided flop introduce jacks, aces, then a set using the board nine', () => {
  const [jj,aa,set,tie] = examples('Qs Qh 9d 4c 2h')
  assert.deepEqual([jj,aa,set].map(s => s.cards),[['Js','Jh'],['As','Ah'],['9s','9h']])
  assert.deepEqual([jj,aa,set,tie].map(s => s.result),['win','lose','lose','tie'])
  assert.match(jj.reason,/Your queens beat their jacks/)
  assert.match(aa.reason,/Their aces beat your queens/)
  assert.equal(set.label,'Pocket nines')
  assert.equal(set.otherName,'Three nines')
  assert.match(set.reason,/two nines.*shared nine.*Three of a kind/)
  assert.deepEqual(set.hero,['Qs','Qh'])
  assert.deepEqual(set.other,['9s','9h'])
  assert.deepEqual(set.board,['9d'])
  assert.deepEqual(set.links,[['Qs','Qh'],['9s','9d'],['9h','9d']])
})

test('Only public cards are read, and a scene cannot mutate a cached comparison or a game', () => {
  const g = create({stacks:[100,100,100],order:'4d 3h As 6h 5h Qs'.split(' ')})
  g.board = ['Ad','3s','9d']
  const v = view(g,0), saved = structuredClone(v)
  const trap = {get(){throw Error('private data read')}}
  for (const key of ['deck','result','history']) Object.defineProperty(g,key,trap)
  for (const p of g.players.slice(1)) Object.defineProperty(p,'cards',trap)
  const samples = scenarios(g), pristine = structuredClone(samples)
  samples[0].links[0][0] = 'xx'
  for (const key of ['cards','board','hero','other']) samples[0][key].length = 0
  samples.pop()
  assert.deepEqual(scenarios(v),pristine)
  assert.deepEqual(v,saved)
  v.board.push('Qh')
  assert.notDeepEqual(scenarios(v),pristine)
  assert.deepEqual(scenarios(g),pristine)
})

test('Starting cards use present ranks only and explicitly qualify the comparison', () => {
  for (const hand of ['As Ah','2d 3h','9h 8h','Kd Js']) {
    assert.ok(examples(hand).every(s => s.reason.includes('before the flop')))
  }
  assert.ok(examples('As Ah').every(s => s.result !== 'lose'))
  assert.ok(examples('2d 3h').every(s => s.result !== 'win'))
  assert.deepEqual(scenarios({players:[{cards:[]}],board:[]}),[])
})

test('Kickers, the second pair, flush ranks, wheel straights and full houses compare the right cards', () => {
  const kicker = examples('As Kc Ad 3h 9s')[0]
  assert.equal(kicker.concept,'Kicker')
  assert.match(kicker.reason,/king beats their queen/)
  assert.ok(kicker.hero.includes('Kc'))
  assert.ok(kicker.other.some(c => c[0] === 'Q'))
  assert.ok(kicker.links.every(pair => pair.includes('Ad')))
  assert.match(examples('7h 8s 7d 8h Kc 3c 2c')[0].reason,/lower pairs.*sevens beat their threes/)
  assert.match(examples('Ks 8s As Ts 3s 9h 7c')[0].reason,/flushes.*king beats their queen/)
  assert.match(examples('Ah 2s 4c 3d 5h')[0].reason,/ace counts as one/)
  assert.match(examples('9d 9c Ah Ad Ac 7h 7d')[0].reason,/compare pairs.*nines beat their eights/)
  assert.match(examples('2c 3d Ah Ad Ac As 2d')[0].reason,/four of a kind.*kickers.*three beats their two/)
})

test('A royal flush on the board splits in every example. A private royal always wins', () => {
  const shared = examples('Ac 7d Ah Kh Qh Jh Th')
  assert.ok(shared.length >= 3)
  for (const s of shared) {
    assert.equal(s.result,'tie')
    assert.deepEqual(s.board,['Ah','Kh','Qh','Jh','Th'])
    assert.deepEqual(s.hero,[])
    assert.deepEqual(s.other,[])
    assert.match(s.reason,/split the pot/)
  }
  assert.ok(examples('Jh Th Ah Kh Qh Kc Ad').every(s => s.result === 'win'))
})

function verifyDraw(s, board, hole) {
  const next = deck().find(c => s.reason.includes(shorthand(c)))
  assert.ok(next && ![...hole,...board,...s.cards].includes(next))
  const a = evaluate([...board,next,...hole]), b = evaluate([...board,next,...s.cards])
  assert.equal(sign(compare(a,b)),s.result === 'win' ? 'lose' : 'win')
  const upgraded = s.result === 'win' ? b : a
  assert.ok([4,5,8].includes(upgraded.rank))
  for (const card of upgraded.best) {
    assert.ok(card === next || [...s.hero,...s.other,...s.board].includes(card))
  }
}

test('Both sides can have verified draws and no draw is offered on the river', () => {
  for (const [cards,concept,result] of [
    ['Qs Qh 9d 4c 2h','Straight draw','win'],
    ['8s 9s 7s 2d Ks','Flush draw','lose'],
    ['Tc 9h 7d 8h 2c','Straight draw','lose']
  ]) {
    const v = visible(cards), s = scenarios(v).find(s => s.concept === concept)
    assert.equal(s.result,result)
    verifyDraw(s,v.board,v.players[0].cards)
  }
  assert.ok(!examples('8s 9s 7s 2d Ks 3c 4d').some(s => s.concept.endsWith(' draw')))
})

test('Across 128 seeded positions the examples cover every possible outcome with legal, decisive cards', () => {
  const cards = deck()
  let seed = 391
  for (let i=0; i<128; i++) {
    for (let j=cards.length-1; j>0; j--) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      const k = seed % (j+1)
      ;[cards[j],cards[k]] = [cards[k],cards[j]]
    }
    const hole = cards.slice(0,2), board = cards.slice(2,[2,5,6,7][i%4])
    const hero = evaluate([...board,...hole])
    const samples = scenarios({players:[{cards:hole}],board})
    assert.ok(samples.length >= 3 && samples.length <= 5)
    assert.equal(new Set(samples.map(s => s.label)).size,samples.length)
    const possible = new Set()
    for (let a=board.length+2; a<cards.length; a++) for (let b=a+1; b<cards.length; b++) {
      possible.add(sign(compare(hero,evaluate([...board,cards[a],cards[b]]))))
    }
    assert.deepEqual(new Set(samples.map(s => s.result)),possible)
    for (const s of samples) {
      assert.equal(s.cards.length,2)
      assert.equal(new Set([...hole,...board,...s.cards]).size,4+board.length)
      assert.equal(s.result,sign(compare(hero,evaluate([...board,...s.cards]))))
      assert.ok(s.reason.length < 105 && !s.reason.includes('undefined'),s.reason)
      assert.ok(s.hero.every(c => hole.includes(c)))
      assert.ok(s.other.every(c => s.cards.includes(c)))
      assert.ok(s.board.every(c => board.includes(c)))
      const lit = new Set([...s.board,...s.hero,...s.other])
      assert.ok(lit.size)
      for (const [a,b] of s.links) assert.ok(a !== b && lit.has(a) && lit.has(b))
      if (s.concept.endsWith(' draw')) verifyDraw(s,board,hole)
    }
  }
})
