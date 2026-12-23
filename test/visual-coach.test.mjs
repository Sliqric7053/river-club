import test from 'node:test'
import assert from 'node:assert/strict'
import {lesson, sizingLesson} from '../dist/visual-coach.js'
import {initial, begin, play, tick} from '../dist/session.js'
import {create, act, view} from '../dist/engine.js'

const visible = (cards,board) => ({g:{players:[{cards}],board}})

test('Guided queens track the highest shared card, including a new overcard', () => {
  const d = initial()
  begin(d)
  const s = d.session
  assert.equal(lesson(s).title, 'Pocket queens')
  play(d,s,{type:'raise',to:30})
  while(s.g.actor !== 0 && !s.g.result) tick(d,s)
  const info = lesson(s)
  assert.deepEqual(info.focus,['Qs','Qh'])
  assert.deepEqual(info.board,['9d'])
  assert.equal(info.title,'Overpair')
  assert.match(info.body,/9♦.*highest/)
  assert.match(info.threats,/A♠ A♥.*9♠ 9♥/)
  const river = lesson(visible(['Qs','Qh'],['9d','4c','2h','7s','Kd']))
  assert.deepEqual(river.board,['Kd'])
  assert.equal(river.title,'Pair of queens')
  assert.match(river.body,/king would be ahead/)
})

test('Visual explanations use no private, future, or result information', () => {
  const g = create()
  g.players[0].cards = ['As','Kc']
  g.board = ['Ad','3h','9s']
  const v = view(g,0)
  const trap = {get(){throw Error('private data read')}}
  Object.defineProperty(g,'deck',trap)
  for(const p of g.players.slice(1)) Object.defineProperty(p,'cards',trap)
  const actual = lesson({g})
  assert.deepEqual(actual,lesson({g:v}))
  assert.equal(actual.title,'Top pair')
  assert.match(actual.example,/kicker/)
  actual.board.length=0
  assert.deepEqual(lesson({g}).board,['Ad'])
  g.result = {}
  Object.defineProperty(g.result,'payouts',trap)
  Object.defineProperty(g.result,'evaluations',trap)
  assert.match(lesson({g}).example,/when you acted/)
})

test('Highlights sets, suited draws, low straights and shared hands correctly', () => {
  const set = lesson(visible(['6c','6s'],['6h','Qd','8d']))
  assert.equal(set.title,'A set')
  assert.deepEqual(set.board,['6h'])
  const draw = lesson(visible(['8s','9s'],['7s','2d','Ks']))
  assert.equal(draw.title,'Flush draw')
  assert.deepEqual(draw.board,['7s','Ks'])
  assert.match(draw.example,/an ace-high flush/)
  const wheel = lesson(visible(['Ah','2s'],['4c','3d','5h']))
  assert.match(wheel.body,/ace counts as one/)
  const chop = lesson(visible(['Ac','7d'],['Ah','Kh','Qh','Jh','Th']))
  assert.equal(chop.title,'Playing the board')
  assert.deepEqual(chop.focus,[])
  assert.match(chop.threats,/Every remaining player/)
  const nuts = lesson(visible(['Jh','Th'],['Ah','Kh','Qh','Kc','Ad']))
  assert.equal(nuts.title,'Royal flush')
  assert.match(nuts.threats,/No other hand can tie or beat/)
})

test('An opening half-pot bet is measured against the pot before betting', () => {
  const g = {pot:220,current:0,players:[{bet:0}]}
  const half = sizingLesson(g,110)
  assert.deepEqual(half,{title:'Half-pot bet',body:'110 is half of 220. Your bet makes the pot 330.',portion:0.5,cost:110})
  assert.equal(sizingLesson(g,440).portion,2)
  assert.equal(sizingLesson({...g,pot:221},111).title,'50.2% pot bet')
})

test('Raise fractions exclude previously paid chips, then compare against the pot after calling', () => {
  const g = create({stacks:[1000,1000],dealer:0})
  act(g,{type:'raise',to:30})
  act(g,{type:'raise',to:60})
  assert.equal(g.actor,0)
  const actual = sizingLesson(g,120)
  assert.equal(actual.cost,90)
  assert.equal(actual.portion,0.5)
  assert.equal(actual.title,'Half-pot raise')
  assert.match(actual.body,/Call 30.*pot 120.*60 is half of 120/)
})
