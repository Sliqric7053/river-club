import test from 'node:test'
import assert from 'node:assert/strict'
import {create, act, advance, legal, view} from '../dist/engine.js'
import {compare, deck, evaluate} from '../dist/cards.js'
import {publicShowdown, contrast, outcomeReply} from '../dist/showdown.js'

const deal=(cards='Ac Qs 9c Qh Kh Kd Js 7c Ah 5c Tc 2d')=>create({
  dealer:1,stacks:[500,500],order:cards.split(' ')
})
const finish=g=>{
  while(!g.result){
    if(g.actor<0)advance(g)
    else act(g,{type:legal(g).check?'check':'call'})
  }
  return g
}
function session(g){
  const showdown=publicShowdown(g)
  const publicView=view(g,0), history=[]
  return text=>{
    const a=outcomeReply({text,history,view:publicView,showdown})
    if(a)history.push({role:'user',text},{role:'assistant',...a})
    return a
  }
}

test('Minimal contrasts change exactly the marked card and pass the evaluator in 168 variants',()=>{
  const grades={flush:[0,5],straight:[0,4],wheel:[0,4],pair:[0,1],house:[2,6],'straight-flush':[4,8],kicker:[1,1]}
  for(const [concept,[a,b]] of Object.entries(grades)){
    for(let i=0;i<24;i++){
      const {rows:[left,right]}=contrast(concept,i)
      const before=evaluate(left.cards), after=evaluate(right.cards)
      assert.equal(before.rank,a)
      assert.equal(after.rank,b)
      assert.ok(compare(after,before)>0)
      const delta=left.cards.flatMap((c,j)=>right.cards[j]===c?[]:[j])
      assert.equal(delta.length,1)
      assert.deepEqual(left.highlight,delta)
      assert.deepEqual(right.highlight,delta)
      if(concept==='flush'){
        const tone=i%2?'sc':'hd'
        assert.ok([...left.cards,...right.cards].every(c=>tone.includes(c[1])))
      }
    }
  }
  assert.deepEqual(contrast('flush').rows.map(r=>r.cards),[
    ['2h','5h','7d','Jh','Kh'],['2h','5h','7h','Jh','Kh']
  ])
  assert.equal(contrast('royal',-1),null)
  assert.equal(contrast('__proto__'),null)
})

test('A complete conversation follows a card into a fresh hypothetical hand, then returns to the real result',()=>{
  const game=finish(deal())
  const untouched=structuredClone(game)
  const ask=session(game)
  const first=ask('Why did I lose?')
  assert.match(first.text,/pair of queens/)
  assert.match(ask('But I had an ace!').text,/A♣.*can’t beat/)
  const trial=ask('What if it was a king instead?')
  assert.match(trial.text,/A♣ to K♣.*win.*kings beat queens/)
  assert.deepEqual(trial.visual.rows[0].cards,evaluate(['Kc','9c',...game.board]).best)
  assert.deepEqual(trial.visual.rows[1].cards,game.result.evaluations[1].best)
  const simpler=ask('I still don’t get it')
  assert.match(simpler.text,/lit|row/)
  assert.deepEqual(simpler.visual.rows[0].cards,trial.visual.rows[0].cards)
  assert.deepEqual(simpler.visual.rows[0].dim,[2,3,4])
  assert.match(ask('What did you mean by that?').text,/K♣ K♦/)
  assert.deepEqual(ask('Who won and why?').visual,first.visual)
  assert.deepEqual(game,untouched)
})

test('Clarify the subject of pronouns, preserve rank and suit, reject impossible replacements',()=>{
  const game=finish(deal())
  const ask=session(game)
  assert.match(ask('What if it was a king?').text,/Which card/)
  assert.match(ask('my first card').text,/A♣ to K♣/)
  assert.match(ask('What if the river was the king of diamonds?').text,/already/)
  assert.match(ask('Replace the ace of clubs with the three of hearts.').text,/A♣ to 3♥/)
  assert.match(ask('Replace my 9♣ with J♥').text,/9♣ to J♥/)
  assert.match(ask('What if my ace were the queen of hearts?').text,/already/)
  const paired=session(finish(deal('Ac Qs As Qh Kh Kd Js 7c Ah 5c Tc 2d')))
  paired('But I had an ace')
  assert.match(paired('What if it was a king?').text,/Which card.*A♣.*A♠/)
  assert.match(paired('Ace of spades').text,/A♠ to K♠/)
})

test('Do not inspect hidden cards, even in a hand where other players showed at the end',()=>{
  const g=create({dealer:0,stacks:[400,400,400]})
  let accessed=0
  const deny=()=>{accessed++;throw Error('Private')}
  Object.defineProperty(g.players[1],'cards',{get:deny})
  assert.equal(publicShowdown(g),null)
  act(g,{type:'call'})
  act(g,{type:'fold'})
  finish(g)
  Object.defineProperty(g,'deck',{get:deny})
  Object.defineProperty(g.result.evaluations,1,{get:deny})
  const s=publicShowdown(g)
  assert.ok(s.shown)
  assert.deepEqual(s.holes[1],[])
  assert.match(outcomeReply({showdown:s,text:'What if the river was different?'}).text,/43 other/)
  assert.equal(accessed,0)
  assert.equal(s.deck,undefined)
  assert.equal(s.players,undefined)
  assert.equal(s.evaluations,undefined)
  assert.throws(()=>s.holes[0].push('Qc'))
})

test('Uncontested and folded hands do not hallucinate winning fives or alternatives',()=>{
  const g=deal()
  act(g,{type:'raise',to:30})
  act(g,{type:'fold'})
  finish(g)
  Object.defineProperty(g.players[1],'cards',{get(){throw Error('hidden')}})
  const s=publicShowdown(g)
  assert.equal(s.shown,false)
  const won=outcomeReply({showdown:s,text:'Why did I lose?'})
  assert.match(won.text,/You folded/)
  assert.doesNotMatch(JSON.stringify(won),/Qs|Qh|Q♥|Q♠/)
  assert.equal(won.visual,undefined)
  const many=create({stacks:[500,500,500]})
  act(many,{type:'fold'})
  const ask=session(finish(many))
  assert.match(ask('Could I have won?').text,/fold.*can’t reconstruct/)
  assert.ok(ask('Who won?').visual.rows.every(r=>!r.label.includes('You')))
})

test('An earlier decision stays separate from a known outcome and stale history cannot change the comparison',()=>{
  const g=finish(deal()), showdown=publicShowdown(g)
  for(const text of ['I won so I played it right?','Why did you recommend folding when I would have won?',
    'Should I have raised instead?', 'Did I get unlucky?', 'Can I win without showing?',
    'Do I have to use both of my cards?', 'Are all red cards a flush?']){
    assert.equal(outcomeReply({showdown,text}),null,text)
  }
  const earlier=outcomeReply({showdown,text:'but I had an ace'})
  const history=[{role:'assistant',...earlier}]
  const another=finish(deal('Ah Qs 9c Qh Kh Kd Js 7c Ac 5c Tc 2d'))
  const ask=text=>outcomeReply({showdown:publicShowdown(another),history,view:view(another,0),text})
  assert.equal(ask('Show me again'),null)
  assert.match(ask('What if it was a king?').text,/Which card/)
  assert.match(outcomeReply({showdown,view:view(another,0),text:'Why did I lose?'}).text,/don’t have/)
  g.result.pots[0].winners=[0]
  assert.equal(publicShowdown(g),null)
})

test('Three-handed side pot and main pot comparisons use only their own eligible players',()=>{
  // Hero has Q-Q. Maya has A-A with fewer chips. Theo has T-T.
  const g=create({stacks:[120,20,120],dealer:0,order:'Ah Td Qs Ad Ts Qh 8s 2c 4d 7s Kh 9c Ks 3d'.split(' ')})
  act(g,{type:'raise',to:120})
  const ask=session(finish(g))
  assert.deepEqual(g.result.payouts,[200,60,0])
  const main=ask('Who won and why?')
  assert.match(main.text,/Main pot \(60\) went to Maya.*Side pot 1 \(200\) went to You.*\+80 overall/)
  assert.match(main.visual.rows[1].label,/Maya/)
  assert.match(ask('Why did I win the side pot?').text,/queens beat tens/)
  assert.match(ask('Which cards count in side pot 1?').visual.rows[1].label,/Theo/)
  assert.match(ask('Who won side pot 2?').text,/no such side pot/)
  assert.match(session(g)('What about her hand?').text,/Whose cards/)
  assert.match(ask('What did Theo have?').text,/Theo showed/)
})

test('Kickers and tied board hands illuminate the correct cards, street history uses only cards dealt by each street',()=>{
  const g=finish(deal('Ac Qs 9c Td Kh Kd Ks 7c Ah 5c Tc 2d'))
  const ask=session(g)
  const kicker=ask('Which cards actually count?')
  assert.equal(kicker.key,'kicker')
  assert.deepEqual(kicker.visual.rows.map(r=>r.highlight),[[2],[2]])
  const steps=ask('How did my hand develop across the betting rounds?')
  assert.equal(steps.visual.rows.length,3)
  for(const [i,r] of steps.visual.rows.entries()){
    assert.deepEqual(r.cards,evaluate([...g.players[0].cards,...g.board.slice(0,3+i)]).best)
  }
  const split=session(finish(deal('Ac Qs 9c Td Kh 3d 4s 5c Ah 6c Tc 7d')))
  const tie=split('Why did we split?')
  assert.match(tie.text,/five shared cards.*sixth card/)
  assert.deepEqual(tie.visual.rows[0].cards,tie.visual.rows[1].cards)
})

test('River alternatives agree with independent enumeration in a fixed sample of two- to six-player deals',()=>{
  let seed=3814
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let n=2;n<=6;n++){
    for(let sample=0;sample<12;sample++){
      const d=deck()
      for(let j=d.length-1;j>0;j--){
        const k=Math.floor(random()*(j+1))
        ;[d[k],d[j]]=[d[j],d[k]]
      }
      const g=finish(create({stacks:Array(n).fill(200),order:d}))
      const before=JSON.stringify(g)
      const result=session(g)('Could I have won?')
      const visible=new Set([...g.board,...g.players.flatMap(p=>p.cards)])
      const candidates=d.filter(c=>!visible.has(c))
      const whosBest=candidates.map(c=>{
        const scores=g.players.map(p=>evaluate([...p.cards,...g.board.slice(0,4),c]))
        const vs=scores.slice(1).map(opp=>compare(scores[0],opp))
        return vs.some(x=>x<0)?-1:vs.includes(0)?0:1
      })
      const counts=[1,0,-1].map(score=>whosBest.filter(x=>x===score).length)
      assert.deepEqual([...result.text.matchAll(/(\d+) (?:win|tie|loss)/g)].map(m=>Number(m[1])),counts)
      const {from,to}=result.outcome.branch
      assert.equal(from,g.board.at(-1))
      assert.ok(candidates.includes(to))
      assert.equal(JSON.stringify(g),before)
    }
  }
})

test('Suit-only river requests, reversible phrasing and new topic boundaries',()=>{
  const ask=session(finish(deal()))
  assert.match(ask('What if the river was a club?').text,/river.*♣.*other clubs/)
  assert.match(ask('Could my ace be K?').text,/A♣ to K♣/)
  assert.match(ask('What if I had a king instead of my ace?').text,/A♣ to K♣/)
  assert.match(ask('What if her ace had been a king?').text,/Which/)
  for(const text of ['Do five red cards count as a flush?', 'What if the ace is always highest?',
    'How is a straight different from a flush?', 'I lost my train of thought. What’s a blind?', 'What is a kicker?']){
    ask('Who won?')
    assert.equal(ask(text),null,text)
  }
})

test('Possible threats after showdown are distinguished from the revealed winner, including unbeatable boards',()=>{
  const loss=session(finish(deal()))('What could beat me?')
  assert.match(loss.text,/Maya won.*pair/)
  assert.doesNotMatch(loss.text,/hidden/)
  const ask=session(finish(deal('Qs Ac Qh 9c Kh Kd Js 7c Ah 5c Tc 2d')))
  const hypothetical=ask('What could beat me?')
  assert.match(hypothetical.text,/hypothetical/)
  const [ours,theirs]=hypothetical.visual.rows.map(r=>evaluate(r.cards))
  assert.ok(compare(theirs,ours)>0)
  assert.deepEqual(ask('Show me again').visual,hypothetical.visual)
  const nutBoard=session(finish(deal('Qs Ac Qh 9c Kh Kd Jd Td Ah Ad Tc Qd')))
  assert.match(nutBoard('What could beat me?').text,/no replacement.*could match/)
})

test('The actual river, a replacement river and an unattainable named pattern lead to different explanations',()=>{
  const ask=session(finish(deal()))
  const historical=ask('What did the river change?')
  assert.equal(historical.visual.rows.length,3)
  assert.match(historical.text,/river \(2♦\).*equal in strength/)
  assert.match(ask('When did my hand improve?').text,/flop.*turn.*river/)
  assert.match(ask('What if the river changed?').text,/Hypothetical/)
  const straight=session(finish(deal('Ac Qs 9c Qh Kh Kd Js Th Ah 5c Tc 2d')))('What if I had a straight instead?')
  assert.equal(evaluate(straight.visual.rows[0].cards).name,'Straight')
  assert.match(ask('Could I have made a royal flush on the river?').text,/None makes/)
})
