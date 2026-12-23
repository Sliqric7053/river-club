import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create, act, advance, view, legal } from '../dist/engine.js'
import { deck } from '../dist/cards.js'
import { concepts, initProgress, record, stage, focus, explain, assess } from '../dist/coach.js'

function deal(hole, board = [], { bet = 0, pot = 40, stack = 1000 } = {}) {
  const g = create({stacks: [1000, 1000], dealer: 0})
  g.players[0].cards = hole
  g.board = board
  g.actor = 0
  g.street = ({3:'flop',4:'turn',5:'river'})[board.length]
  g.current = bet
  g.pot = pot + bet
  g.lastRaise = Math.max(bet, g.bb)
  g.players[0].total = pot / 2
  g.players[0].stack = stack
  g.players[0].bet = 0
  g.players[1].total = pot / 2 + bet
  g.players[1].bet = bet
  g.players[1].stack = 1000 - g.players[1].total
  g.history.push({type: bet ? 'bet' : 'check', seat:1, street:g.street, amount:bet, to:bet})
  return view(g, 0)
}
const queens = () => create({stacks:[1000,1000,1000], order:['5s','Js','Qs','9d','Jc','Qh']})

test('All 12 learning goals have readable tips. Progress is based on evidence, independent of chip balance.', () => {
  const p = initProgress()
  assert.equal(p.length,12)
  assert.equal(concepts.length,12)
  for(const c of concepts) for(const key of ['title','lesson','tip']) assert.ok(c[key])
  assert.equal(stage(p), 1)
  assert.equal(focus(p), 0)
  record(p, 0, null)
  assert.deepEqual(p, initProgress())
  for(let n=0; n<30; n++) record(p, 0, true)
  assert.equal(stage(p),1, 'a repeated single skill does not graduate a learner')
  assert.equal(focus(p),1)
  record(p, 1, true)
  record(p, 1, true)
  assert.equal(stage(p), 2)
  for (let id=2; id<=7; id++) {
    record(p,id,true)
    record(p,id,true)
  }
  assert.equal(stage(p),3)
  record(p, 7, false)
  record(p, 7, false)
  assert.equal(stage(p),2)
  assert.equal(focus(p),7)
  record(p, 7, true)
  record(p, 7, true)
  assert.equal(stage(p),3)
  assert.equal(focus(p),8)
  assert.deepEqual(JSON.parse(JSON.stringify(p)),p)
})

test('First hand names both private cards, the price and the exact raise total', () => {
  const v = view(queens(),0)
  const c = explain(v)
  assert.match(c.short, /two queens/)
  assert.match(c.short, /costs 10/)
  assert.match(c.event, /automatic bets of 5 and 10/)
  assert.match(c.risk, /40%/)
  assert.equal(c.say, 'Raise to 30')
  assert.deepEqual(c.suggested,{type:'raise',to:30})
  assert.doesNotMatch(c.prompt,/Try|Consider/)
  assert.equal(assess(v,{type:'fold'}).good,false)
  assert.equal(assess(v,{type:'call'}).good,null)
  assert.equal(assess(v,c.suggested).good,true)
})

test('The coach never reads the deck or other hands and gives identical feedback before different runouts', () => {
  const g = queens()
  const v = view(g,0)
  const expected = explain(v)
  const feedback = assess(v,{type:'raise',to:30})
  const trap = {get(){throw Error('private data read')}}
  Object.defineProperty(g,'deck',trap)
  for(const p of g.players.slice(1)) Object.defineProperty(p,'cards',trap)
  assert.deepEqual(explain(g),expected)
  assert.deepEqual(assess(g,{type:'raise',to:30}),feedback)
  const board = deal(['Js','Qs'], ['Th','9c','3d'])
  const copy = structuredClone(board)
  Object.defineProperty(board,'deck',trap)
  Object.defineProperty(board.players[1],'cards',trap)
  assert.deepEqual(explain(board),explain(copy))
  assert.deepEqual(assess(board,{type:'check'}),assess(copy,{type:'check'}))
})

test('A check is free, even in the big blind. No fold gets credit if checking was free.', () => {
  const g=create({stacks:[1000,1000], dealer:1, order:['2c','Qs','7d','Qd']})
  act(g, {type:'call'})
  const v = view(g,0)
  assert.equal(explain(v).suggested.type,'check')
  assert.equal(assess(v,{type:'fold'}).good,false)
  assert.equal(assess(v,{type:'check'}).good,true)
})

test('The coach distinguishes being tied, holding the board and holding the nuts', () => {
  const split = deal(['Js','Qs'],['Ah','Kh','Qh','Jh','Th'],{bet:60})
  assert.equal(explain(split).suggested.type,'call')
  assert.match(explain(split).short,/same unbeatable/)
  assert.equal(assess(split,{type:'fold'}).good,false)
  assert.equal(assess(split,{type:'call'}).good,true)
  const board = deal(['2s','3s'], ['Ah','Ad','Qh','Qd','Ks'], {bet:60})
  assert.equal(explain(board).suggested.type,'fold')
  assert.match(explain(board).reason,/private cards/)
  const nuts = deal(['Jh','Th'], ['Ah','Kh','Qh','Qd','Ks'], {bet:60})
  assert.equal(explain(nuts).suggested.type,'raise')
  assert.equal(assess(nuts,{type:'fold'}).good,false)
})

test('Draws count unique public outs. Price changes the advice, not the next card probability.', () => {
  const cheap = deal(['As','2s'],['9s','5s','Jd'], {bet:10})
  const expensive = deal(['As','2s'],['9s','5s','Jd'], {bet:80})
  assert.match(explain(cheap).improve, /9 of 47.*19.1%/)
  assert.equal(explain(cheap).improve,explain(expensive).improve)
  assert.equal(explain(cheap).suggested.type,'call')
  assert.equal(explain(expensive).suggested.type,'fold')
  const combo = deal(['Js','Qs'],['Ts','9s','3d','6h'])
  assert.match(explain(combo).improve,/15 of 46/)
  assert.match(explain(combo).improve,/still win/)
})

test('All-in advice respects the eligible pot and the lack of further betting', () => {
  const v = deal(['Js','Qs'],['Ts','9s','3d','6h'],{bet:200,stack:10})
  const advice=explain(v)
  assert.match(advice.risk,/Call 10 to play for 60.*16.7%/)
  assert.equal(advice.suggested.type,'call')
  assert.match(advice.short,/last 10/)
})

test('The recommendations are legal and brief in seeded games at every table size', () => {
  const cards = deck()
  let seed = 6206
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const streets = new Set()
  for (let n=2; n<=6; n++) for (let round=0; round<20; round++) {
    for(let i=cards.length - 1; i>0; i--) {
      const j = Math.floor(random()*(i+1))
      ;[cards[i],cards[j]] = [cards[j],cards[i]]
    }
    const g=create({dealer:round % n, stacks:Array.from({length:n},()=>1+Math.floor(random()*1000)), order:cards})
    let moves=0
    while(!g.result) {
      assert.ok(++moves < 100)
      if (g.actor<0) advance(g)
      else if (g.actor!==0) {
        const l=legal(g)
        const r=random()
        act(g, l.canRaise && r<0.08 ? {type:'raise',to:l.min} :
          {type: l.check ? 'check' : r<0.28 ? 'fold' : 'call'})
      } else {
        const v=view(g,0)
        const lesson=explain(v)
        const grade=assess(v,lesson.suggested)
        assert.ok(grade.good!==false)
        assert.ok(grade.feedback.length<=145, grade.feedback)
        assert.ok(lesson.short.length<=130,lesson.short)
        for(const [key, val] of Object.entries(lesson)) {
          if (typeof val==='string') assert.doesNotMatch(val,/undefined|NaN|Infinity/,key)
        }
        streets.add(g.street)
        act(g,lesson.suggested)
      }
    }
  }
  assert.equal(streets.size,4)
})
