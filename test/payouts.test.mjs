import test from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, create, view } from '../dist/engine.js'

const deal = (stacks,order) => create({stacks,dealer:0,order:order.split(' ')})
const move = (g,seat,type,to) => act(g,{seat,type,to})
const sum = list => list.reduce((a,b) => a+b,0)

function finish(g) {
  const snapshot = JSON.parse(JSON.stringify(g))
  for (const game of [g,snapshot]) {
    const total = game.pot + sum(game.players.map(p => p.stack))
    while (!game.result) {
      assert.equal(game.actor,-1)
      assert.equal(sum(game.players.map(p => p.total)),game.pot)
      assert.equal(sum(game.players.map(p => p.stack))+game.pot,total)
      advance(game)
    }
    assert.equal(sum(game.result.payouts),game.pot)
    assert.equal(sum(game.players.map(p => p.stack)),total)
    assert.deepEqual(view(game,0).result.pots,game.result.pots)
    assert.deepEqual(view(game,0).result.payouts,game.result.payouts)
    const settled = structuredClone(game)
    assert.throws(() => advance(game))
    assert.deepEqual(game,settled)
  }
  assert.deepEqual(snapshot,g)
  return g.result
}

test('Two odd chips go left of the button in separate pots after refunding an unmatched raise', () => {
  // Three aces play Broadway. The fourth ace folds with its small blind in the middle.
  const g = deal([29,100,100,100,155],'Ad Ah Ac Kh As 6d 4d 5d Kc 3d 7s Kd Qh Js 8h Tc 9s 2d')
  move(g,3,'raise',100)
  move(g,4,'raise',155)
  move(g,0,'call')
  move(g,1,'fold')
  move(g,2,'call')
  assert.deepEqual(g.players.map(p => p.total),[29,5,100,100,100])
  assert.deepEqual(g.history.filter(h => h.type === 'refund').map(h => [h.seat,h.amount]),[[4,55]])
  const {pots,payouts,evaluations} = finish(g)
  assert.equal(evaluations[1],null)
  assert.deepEqual(pots,[
    {amount:121,eligible:[0,2,3,4],winners:[2,3,0]},
    {amount:213,eligible:[2,3,4],winners:[2,3]}
  ])
  assert.deepEqual(payouts,[40,0,148,146,0])
  assert.deepEqual(g.players.map(p => p.stack),[40,95,148,146,55])
})

test('A folded flop bet stays in the side pot when all live hands play the board', () => {
  const g = deal([70,100,77,13,157],'2c 3c 4c 5c 6c 2s 3s 4s 5s 6s 7d Th Jh Qh 8d Kh 9d Ah')
  move(g,3,'raise',13)
  for (const i of [4,0,1,2]) move(g,i,'call')
  advance(g)
  move(g,1,'bet',24)
  move(g,2,'raise',64)
  move(g,4,'call')
  move(g,0,'call')
  move(g,1,'fold')
  assert.deepEqual(g.players.map(p => p.total),[70,37,77,13,77])
  const {pots,payouts} = finish(g)
  assert.deepEqual(pots,[
    {amount:65,eligible:[0,2,3,4],winners:[2,3,4,0]},
    {amount:195,eligible:[0,2,4],winners:[2,4,0]},
    {amount:14,eligible:[2,4],winners:[2,4]}
  ])
  assert.deepEqual(payouts,[81,0,89,16,88])
  assert.deepEqual(g.players.map(p => p.stack),[81,63,89,16,168])
})
