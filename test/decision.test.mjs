import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create, act, advance, legal, view } from '../dist/engine.js'
import { deck } from '../dist/cards.js'
import { explain, assess } from '../dist/coach.js'
import { decisionLesson } from '../dist/decision.js'
import { sizingLesson } from '../dist/visual-coach.js'

// Theo opens, Jules folds, we call from the small blind. Maya raises,
// Theo leaves 40 behind in the pot and we call. We check the flop to Maya.
function queens() {
  const g = create({ dealer:3, stacks:[1000,1000,1000,1000],
    order:['Qs','Ac','Js','Ks','Qh','Jc','Ts','Kh','3s','9d','4c','2h'] })
  act(g,{type:'raise',to:40})
  act(g,{type:'fold'})
  act(g,{type:'call'})
  act(g,{type:'raise',to:90})
  act(g,{type:'fold'})
  act(g,{type:'call'})
  advance(g)
  act(g,{type:'check'})
  act(g,{type:'bet',to:88})
  return g
}

test('Maya’s 88 into 220 explains the call and supports a reversible half-pot comparison', () => {
  const g = queens()
  const v = view(g,0), original = structuredClone(v)
  assert.deepEqual(v.board,['9d','4c','2h'])
  assert.equal(v.players[0].stack,910)
  const advice = explain(v), text = decisionLesson(v)
  assert.deepEqual(advice.suggested,{type:'call'})
  assert.equal(assess(v,advice.suggested).good,true)
  assert.match(advice.reason,/Maya bet 88 into 220.*queens.*nine.*Calling 88/)
  assert.doesNotMatch(advice.reason,/huge|large bet/i)
  assert.match(text.read,/Maya bet 88 into 220.*pair of queens/)
  assert.match(text.position,/small blind.*Maya acts after you on the turn/)
  assert.match(text.ranges,/beat J♠ J♥.*lose to K♠ K♥.*could hold either/)
  assert.match(text.bluff,/Maya.*J♠ J♥.*stronger hand fold/)
  assert.match(text.price,/88.*396.*22\.2%.*covers your call/)

  const call = legal(v).call
  assert.equal(v.pot,308)
  assert.equal(call,88)
  assert.equal(v.pot + call,396)
  const extra = (v.pot + call) / 2, to = v.current + extra
  assert.equal(extra,198)
  assert.equal(to,286)
  const preview = sizingLesson(v,to)
  assert.equal(preview.portion,0.5)
  assert.equal(preview.cost,286)
  assert.equal(v.pot + preview.cost,594)
  assert.equal(v.players[0].stack - preview.cost,624)
  assert.deepEqual(v,original)
  const branch = structuredClone(g)
  act(branch,{type:'raise',to})
  assert.equal(branch.pot,594)
  assert.equal(branch.players[0].stack,624)
  assert.deepEqual(view(g,0),original)
})

test('Coaching never reads opponents, the deck or future results', () => {
  const g = queens(), expected = decisionLesson(view(g,0))
  const trap = {get(){throw Error('private data read')}}
  for (const p of g.players.slice(1)) Object.defineProperty(p,'cards',trap)
  Object.defineProperty(g,'deck',trap)
  Object.defineProperty(g,'result',trap)
  assert.deepEqual(decisionLesson(g),expected)
})

test('A later call grows the pot without changing the amount Maya originally bet into', () => {
  const g = create({stacks:[1000,1000,1000],dealer:0,order:['3h','9s','Qc','2h','6d','Qh']})
  act(g,{type:'call'})
  act(g,{type:'call'})
  act(g,{type:'check'})
  advance(g)
  act(g,{type:'bet',to:20})
  act(g,{type:'call'})
  const text = decisionLesson(view(g,0))
  assert.match(text.read,/Maya bet 20 into 30/)
  assert.match(text.price,/20.*90.*22\.2%/)
  assert.match(text.position,/dealer.*act last/)
})

test('Reraises charge only the unpaid amount and a free check costs zero', () => {
  const g = create({stacks:[1000,1000]})
  act(g,{type:'raise',to:30})
  act(g,{type:'raise',to:60})
  const text = decisionLesson(view(g,0))
  assert.match(text.read,/Maya raised to 60/)
  assert.match(text.price,/30.*120.*25%/)
  act(g,{type:'call'})
  advance(g)
  act(g,{type:'check'})
  const free = decisionLesson(view(g,0))
  assert.match(free.read,/No bet yet on the flop/)
  assert.match(free.price,/Checking is free.*120/)
  assert.doesNotMatch(free.read,/raised to 60/)
})

test('Short stacks can only win what they cover and nobody can bluff an all-in player', () => {
  const g = create({stacks:[60,1000]})
  act(g,{type:'raise',to:30})
  act(g,{type:'raise',to:1000})
  const text = decisionLesson(view(g,0))
  assert.match(text.price,/30.*up to 120.*25%/)
  assert.match(text.bluff,/Maya is all-in and can’t fold/)
  assert.match(text.position,/Calling puts you all-in/)
})

test('A drawing hand can still improve, a river tie gives nobody a better hand to fold', () => {
  const g = create({stacks:[1000,1000],dealer:0,
    order:['4c','2h','6d','3h','9s','Ah','Kh','7c']})
  act(g,{type:'call'})
  act(g,{type:'check'})
  advance(g)
  act(g,{type:'check'})
  const v = view(g,0)
  assert.match(decisionLesson(v).bluff,/Maya folds.*make a flush/)
  v.board = ['Ah','Kh','Qh','Jh','Th']
  v.street = 'river'
  const tie = decisionLesson(v)
  assert.match(tie.ranges,/Everyone.*same five/)
  assert.match(tie.bluff,/guaranteed share/)
  assert.match(tie.position,/Checking ends the betting/)
  assert.equal(explain(v).suggested.type,'check')
})

test('All five lessons stay compact from two to six seats and on every street', () => {
  let seed = 924
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2**32
  const streets = new Set()
  for (let n=2; n<=6; n++) for (let hand=0; hand<8; hand++) {
    const cards = deck()
    for (let i=cards.length - 1; i>0; i--) {
      const j = Math.floor(random()*(i+1))
      ;[cards[i],cards[j]] = [cards[j],cards[i]]
    }
    const g = create({dealer:hand%n,stacks:Array.from({length:n},()=>100+Math.floor(random()*2900)),order:cards})
    while (!g.result) {
      if (g.actor<0) {advance(g); continue}
      const l = legal(g)
      if (g.actor===0) {
        const text = decisionLesson(view(g,0))
        streets.add(g.street)
        assert.deepEqual(Object.keys(text),['read','position','ranges','bluff','price'])
        for (const line of Object.values(text)) {
          assert.ok(line.length && line.length < 110,line)
          assert.doesNotMatch(line,/undefined|NaN|Infinity|huge bet/)
        }
        assert.ok(text.read.length + text.price.length + 1 <= 128,text.read + ' ' + text.price)
      }
      act(g, l.canRaise && random()<0.22
        ? {type:'raise',to:Math.min(l.max,Math.max(l.min,Math.round(g.pot*0.65)))}
        : {type:l.check?'check':'call'})
    }
  }
  assert.equal(streets.size,4)
})

test('Capped calls, checked big blinds and zero improvements stay consistent across rehearsal controls',async()=>{
 const {study,costView,turnPage,studyCopy}=await import('../dist/study.js')
 const {actionDraft}=await import('../dist/ui.js')
 const {create,view,act}=await import('../dist/engine.js')
 const short=create({stacks:[20,100],dealer:1})
 act(short,{type:'raise',to:100})
 const plan=study(view(short,0))
 assert.equal(costView(plan).after,40)
 assert.match(actionDraft(short,'call',null,1),/Eligible 40/)
 const bb=create({stacks:[1000,1000],dealer:1})
 act(bb,{type:'call'})
 const t=study(view(bb,0))
 t.size=1
 assert.equal(studyCopy({teaching:t,page:3})[0],'Raise to 20 · 10 more')
 const royal=view(bb,0)
 royal.players[0].cards=['Jh','Th']
 royal.street='flop'
 royal.board=['Ah','Kh','Qh']
 const ui={teaching:study(royal),page:0}
 assert.equal(ui.teaching.draw,null)
 turnPage(ui,4)
 assert.equal(ui.page,0)
})
