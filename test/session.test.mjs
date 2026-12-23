import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial, begin, deal, play, tick, evidence, rewind, level,
  handInfo, label, outcome, trainingOrder, modes, names
} from '../dist/session.js'
import { act, advance, create, legal, view } from '../dist/engine.js'
import { explain } from '../dist/coach.js'

const restore = data => JSON.parse(JSON.stringify(data))
const chips = g => g.players.reduce((sum,p) => sum + p.stack, 0) + (g.result ? 0 : g.pot)
const advice = g => explain(view(g,0)).suggested
const passive = g => ({type: legal(g).check ? 'check' : 'call'})
function finish(data, s = data.session, choose = advice) {
  const total = chips(s.g)
  let steps = 0
  while (!s.g.result) {
    assert.ok(++steps < 300, 'a completed hand must not loop')
    if (s.g.actor === 0) play(data, s, choose(s.g, s))
    else tick(data, s)
    assert.equal(chips(s.g), total, 'no chips appeared or disappeared during the hand')
  }
  assert.equal(s.g.result.payouts.reduce((sum, n) => sum+n, 0), s.g.pot)
  assert.ok(outcome(s.g).winners.length)
}

test('Each training deal puts the same cards in the correct seats for every dealer and table size', () => {
  const examples = [
    [['Qs','Qh'], ['9d','4c','2h','7s','Kd']],
    [['8s','9s'], ['7s','2d','Ks','6c','Th']],
    [['7c','2h'], ['Jc','8s','5h','9d','Kd']]
  ]
  for (let n=2; n<=6; n++) for (let d=0; d<n; d++) {
    for (const [i, [hole, board]] of examples.entries()) {
      const order = trainingOrder(n,d,i)
      assert.equal(new Set(order).size, order.length)
      const g = create({stacks:Array(n).fill(1000), dealer:d, order})
      assert.deepEqual(g.players[0].cards, hole)
      while (!g.result) g.actor < 0 ? advance(g) : act(g,passive(g))
      assert.deepEqual(g.board,board)
    }
  }
})

test('A beginner following the guidance sees a strong pair, a draw, a straight and a fold before free play', () => {
  const data = initial()
  begin(data)
  const s = data.session
  assert.equal(s.mode,'guided')
  assert.equal(s.g.actor,0)
  assert.equal(level(data,s),1)
  assert.deepEqual(advice(s.g),{type:'raise',to:30})
  assert.equal(label(s.g,{type:'call'}),'Call 10')
  finish(data)
  assert.equal(data.training,1)
  assert.deepEqual(s.decisions.map(d => d.snapshot.street),['preflop','flop','turn','river'])
  assert.match(s.decisions[0].label,/Raise to 30/)
  assert.match(s.decisions[1].label,/Bet /)
  assert.equal(handInfo(s.g).detail,'Pair of queens')
  assert.equal(s.log[0].g.result.showdown,true)
  const first = restore(s.log[0])
  deal(data)
  assert.deepEqual(s.g.players[0].cards,['8s','9s'])
  assert.equal(s.decisions.length,0)
  assert.equal(s.g.dealer,(first.g.dealer+1)%s.n)
  assert.deepEqual(s.log[0],first)
  finish(data)
  const tips = s.decisions.map(move => explain(view(move.snapshot,0)).improve)
  assert.ok(tips.some(text => text.includes('9 of 47')))
  assert.ok(tips.some(text => text.includes('15 of 46')))
  assert.equal(handInfo(s.g).name,'Straight')
  assert.equal(level(data,s),2)
  deal(data)
  finish(data)
  assert.equal(s.decisions[0].action.type,'fold')
  assert.equal(s.decisions[0].good,true)
  assert.ok(!outcome(s.g).winners.includes(0),'the good fold did not win chips')
  assert.equal(data.training,3)
  assert.equal(s.log.length,3)
  deal(data)
  assert.equal(s.training,null)
  assert.equal(s.num,4)
  finish(data,s,passive)
})

test('Restoring an unfinished hand on every turn reproduces the same play, review and progress', () => {
  const uninterrupted = initial()
  begin(uninterrupted)
  uninterrupted.prefs.sound = true
  const reference = restore(uninterrupted)
  finish(reference)
  let data = uninterrupted
  const paused = new Set()
  while (!data.session.g.result) {
    data = restore(data)
    const s = data.session
    paused.add(s.g.actor < 0 ? 'deal' : s.g.actor === 0 ? 'you' : 'opponent')
    if(s.g.actor === 0) play(data,s,advice(s.g))
    else tick(data,s)
  }
  assert.deepEqual(paused,new Set(['deal','you','opponent']))
  assert.deepEqual(data,reference)
})

test('What if can replay every original decision or branch without changing chips, learning or history', () => {
  const data = initial()
  begin(data)
  finish(data)
  const saved = restore(data)
  const hand = data.session.log[0]
  for (const [index, original] of hand.decisions.entries()) {
    const replay = rewind(hand,index)
    assert.equal(replay.sim,true)
    assert.deepEqual(replay.g,original.snapshot)
    assert.notEqual(replay.g,original.snapshot)
    finish(data,replay,(_,s) => hand.decisions[index + s.decisions.length].action)
    assert.deepEqual(replay.g,hand.g)
    assert.deepEqual(data,saved)
  }
  const changed = rewind(hand,0)
  play(data,changed,{type:'fold'})
  finish(data,changed)
  assert.equal(changed.g.players[0].folded,true)
  assert.notDeepEqual(changed.g.result.payouts,hand.g.result.payouts)
  assert.deepEqual(data,saved)
})

test('Only graded, real decisions count. Guided play adapts, practice accepts an override, poker night stays quiet.', () => {
  const data = initial()
  data.prefs.level = 3
  begin(data,'guided',3)
  const s = data.session
  assert.equal(level(data,s),1)
  const before = restore(data.progress)
  const neutral = play(data,s,{type:'call'})
  assert.equal(neutral.good,null)
  assert.deepEqual(data.progress,before)
  assert.equal(s.events.length,0)
  evidence(data,s,7,false)
  assert.equal(data.progress[7].bad,1)
  assert.deepEqual(s.events, [{num:1,id:7,good:false}])
  finish(data)
  const training = data.training
  const progress = restore(data.progress)
  begin(data,'practice',5)
  assert.equal(data.session.training,null)
  assert.equal(level(data,data.session),3)
  assert.deepEqual(data.progress,progress)
  data.prefs.level = 1
  assert.equal(level(data,data.session),1)
  finish(data)
  begin(data,'night',6)
  assert.equal(data.session.training,null)
  assert.equal(level(data,data.session),0)
  finish(data)
  assert.equal(level(data,data.session),0)
  assert.ok(data.session.log[0].decisions.length)
  assert.equal(data.training,training)
  begin(data,'guided',4)
  assert.equal(data.session.training,training)
})

test('A double tap, an illegal raise, and the wrong turn cannot create extra bets, decisions or evidence', () => {
  const data = initial()
  begin(data)
  const s = data.session
  const start = restore(data)
  assert.throws(() => tick(data,s))
  assert.throws(() => play(data,s,{type:'check'}))
  assert.throws(() => play(data,s,{type:'raise',to:11}))
  assert.deepEqual(data,start)
  const action = advice(s.g)
  play(data,s,action)
  const acted = restore(data)
  assert.throws(() => play(data,s,action))
  assert.deepEqual(data,acted)
  finish(data)
  const done = restore(data)
  assert.throws(() => play(data,s,{type:'fold'}))
  assert.throws(() => tick(data,s))
  assert.deepEqual(data,done)
})

test('Hand highlights use the best five and reports distinguish split pots, side pots and unmatched wins', () => {
  const royal = create({stacks:[10,10],order:['2h','3h','4d','5s','6d','Th','Jh','Qh','7s','Kh','8c','Ah']})
  assert.equal(handInfo(royal).best.length,2)
  act(royal,{type:'call'})
  advance(royal)
  assert.equal(handInfo(royal).best.length,5)
  assert.deepEqual(handInfo(royal).unused,[])
  advance(royal)
  assert.equal(handInfo(royal).unused.length,1)
  advance(royal)
  assert.deepEqual(handInfo(royal).unused,royal.players[0].cards)
  assert.match(handInfo(royal).explanation,/shared/i)
  advance(royal)
  assert.match(outcome(royal).title,/split/i)
  assert.equal(outcome(royal).winners.length,2)
  const side = create({stacks:[10,100,100],order:['Qs','Js','As','Qh','Jh','Ah','3h','2c','4d','6s','7h','8h','9d','Tc']})
  act(side,{type:'call'})
  act(side,{type:'raise',to:100})
  act(side,{type:'call'})
  while(!side.result) advance(side)
  assert.deepEqual(outcome(side).winners,[0,1])
  assert.match(outcome(side).info,/Main.*30.*Side 1.*180/)
  const folded = create({stacks:[100,100]})
  act(folded,{type:'fold'})
  advance(folded)
  assert.match(outcome(folded).info,/folded/i)
})

test('A bust gets a fresh practice stack on the next deal, never mid-hand', () => {
  const data=initial()
  begin(data,'practice',2)
  const s=data.session
  s.g=create({stacks:[5,10],dealer:0,order:['As','Js','Ah','Jh','3h','2c','4d','6s','7h','8h','9d','Tc']})
  finish(data,s)
  assert.equal(s.g.players[0].stack,0)
  assert.equal(s.g.players[1].stack,15)
  deal(data)
  assert.deepEqual(s.refills,[names[0]])
  assert.equal(chips(s.g),1015)
})

test('All table modes and sizes run complete sessions, rotate clockwise and preserve the decision archive', () => {
  for (const mode of Object.keys(modes)) for(let n=2;n<=6;n++) {
    const data=initial()
    begin(data,mode,n)
    const s=data.session
    for(let i=0;i<5;i++){
      const d=s.g.dealer
      assert.equal(s.g.players.length,n)
      assert.equal(s.num,i+1)
      if(mode==='night') assert.equal(level(data,s),0)
      finish(data,s,i===0 ? advice : passive)
      assert.deepEqual(s.log.at(-1).g,s.g)
      assert.equal(s.log.length,i+1)
      if(i<4) {
        const expected=chips(s.g)+s.g.players.filter(p=>!p.stack).length*1000
        deal(data)
        assert.equal(chips(s.g),expected)
        assert.equal(s.g.dealer,(d+1)%n)
      }
    }
    assert.equal(data.training,mode==='guided'?5:0)
  }
})
