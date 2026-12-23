import test from 'node:test'
import assert from 'node:assert/strict'
import {deck,compare,evaluate} from '../dist/cards.js'
import {exercise,validate,grade} from '../dist/course.js'
import {skills} from '../dist/memory.js'

const codes = new Set(deck())
const all = Object.keys(skills)
const text = s=>typeof s==='string' && s.trim()
const correct = q=>q.answer.map(i=>q.options[i])

test('A · exact reported cases show only relevant cards and feedback in either answer order',()=>{
  const examples=[
    [0,'5h 6h 7h 8h 9h','Ks Kh Kd Kc 3h','Straight flush','Four of a kind',7],
    [1,'2h 5h 7h Jh Kh','4s 5h 6d 7c 8h','Flush','Straight',4]
  ]
  for (const [i,a,b,win,lose,reversed] of examples) {
    const q=exercise('order',i)
    assert.deepEqual(q.rows.map(r=>r.cards.join(' ')),[a,b])
    assert.deepEqual(q.options,[win,lose])
    assert.equal(q.rows.every(r=>r.label.includes(evaluate(r.cards).name)),true)
    assert.ok(q.rows.every(r=>r.label.split(' · ')[1].length>=10 && !/win|beat|stronger/i.test(r.label)))
    assert.equal(q.rows.flatMap(r=>r.focus).length,0)
    assert.match(q.why,new RegExp(win+'.+beats '+lose))
    const wrong=grade(q,[1])
    assert.equal(wrong.correct,false)
    assert.ok(wrong.why.length>q.why.length)
    const r=exercise('order',reversed)
    assert.deepEqual(r.options,[lose,win])
    assert.equal(grade(r,[1]).correct,true)
    assert.equal(grade(r,[0]).correct,false)
    assert.equal(q.changed[0].cards[2],'7d')
    assert.ok(compare(evaluate(q.changed[0].cards),evaluate(q.changed[1].cards))<0)
  }
  const s=exercise('suit',0)
  assert.deepEqual(s.rows,[{label:'First card · left',cards:['9h','As'],focus:[0],light:[0]}])
  assert.deepEqual(correct(s),['♥ Hearts'])
  for(const name of ['hearts','spades','clubs','diamonds']) assert.ok(s.intro.toLowerCase().includes(name))
  assert.match(s.why,/9 is the rank/)
  assert.match(s.changeWhy,/9♦/)
  assert.equal(grade(s,[s.options.indexOf('♦ Diamonds')]).misconception,'Suit versus colour')
  assert.equal(grade(s,s.answer).misconception,null)
})

test('All 24 skills · 2,880 complete, reproducible, answerable and serializable challenges',()=>{
  assert.equal(all.length,24)
  for(const key of all) for(let i=0;i<120;i++) {
    const q=exercise(key,i), tag=key+' '+i
    assert.deepEqual(q.requires,skills[key].requires,tag)
    assert.deepEqual(q,exercise(key,i),tag)
    assert.ok(validate(JSON.parse(JSON.stringify(q))),tag)
    assert.equal(q.hints.length,4)
    assert.ok([q.title,q.prompt,q.objective,q.intro,q.alternate,q.demo,q.why,...q.hints,...q.wrong].every(text),tag)
    assert.equal(q.wrong.length,q.options.length,tag)
    assert.doesNotMatch(JSON.stringify(q),/undefined|\[object Object\]|NaN|Infinity/,tag)
    const visible=q.rows.flatMap(r=>r.cards)
    if(key==='order' && i===1) {
      assert.match(q.context,/separate examples/)
      for (const r of q.rows) assert.equal(new Set(r.cards).size,5)
    } else assert.equal(visible.length,new Set(visible).size,tag)
    assert.ok(visible.every(c=>codes.has(c)),tag)
    if(q.type==='cards') assert.ok(q.options.every(c=>visible.includes(c)),tag)
    if(q.type==='chips') assert.equal(q.options.length,q.pot.amounts.length,tag)
    assert.ok(visible.length || q.context || q.pot)
    const first=grade(q,q.answer)
    assert.equal(first.valid,true,tag)
    assert.equal(first.correct,true,tag)
    assert.equal(first.misconception,null,tag)
    assert.equal(grade(q,[...q.answer].reverse()).correct,q.type!=='sort',tag)
  }
})

test('Explore · exact run, flush and full house break on one change, each replacement has exactly one solution',()=>{
  for(const [key,base,alternate] of [
    ['sequence','3c 4h 5s 6d 7c','3c 4h 9s 6d 7c'],
    ['straight','3c 4h 5s 6d 7c','3c 4h 9s 6d 7c'],
    ['flush','2h 5h 7h Jh Kh','2h 5h 7d Jh Kh']
  ]) {
    const first=exercise(key)
    assert.equal(first.rows[0].cards.join(' '),base)
    assert.equal(first.changed[0].cards.join(' '),alternate)
    for(let i=0;i<175;i++) {
      const q=exercise(key,i), row=q.rows[0]
      const candidates=q.options.filter(c=>{
        const cards=[...row.cards]
        cards[row.focus[0]]=c
        return evaluate(cards).name===(key==='flush'?'Flush':'Straight')
      })
      assert.equal(candidates.length,1)
      assert.deepEqual(candidates,correct(q))
    }
  }
  assert.equal(exercise('house').rows[0].cards.join(' '),'8s 8h 8d Kc Kh')
  assert.equal(evaluate(exercise('house').changed.flatMap(r=>r.cards)).name,'Three of a kind')
})

test('Hand comparison, sorting and recognition agree with the evaluator including royal flush',()=>{
  const labels=new Set()
  for(let i=0;i<350;i++) {
    const q=exercise('order',i), hands=q.rows.map(r=>evaluate(r.cards))
    const order=hands.slice().sort(compare).map(e=>e.name)
    if(hands.length===1) {
      labels.add(hands[0].name)
      if(hands[0].name==='Royal flush') assert.ok(!q.options.includes('Straight flush'))
      if(i<=33) assert.equal((i-6)/3,hands[0].name==='Royal flush'?9:hands[0].rank)
      assert.notEqual(evaluate(q.changed[0].cards).name,hands[0].name)
    }
    assert.deepEqual(correct(q),q.type==='sort'?order:order.slice(-1))
  }
  assert.equal(labels.size,10)
})

test('Kickers, ties and showdowns match each actual best five',()=>{
  for(let i=0;i<240;i++) {
    const q=exercise('kicker',i), [a,b]=q.rows.map(r=>evaluate(r.cards))
    assert.equal(a.rank,1)
    assert.equal(b.rank,1)
    assert.equal(a.values[0],b.values[0])
    const decidingRank=a.values.findIndex((v,j)=>v!==b.values[j])
    assert.equal(decidingRank,1+i%3)
    const win=compare(a,b)>0?a:b
    assert.deepEqual(correct(q),[win.best[decidingRank+1]])
    const d=exercise('duel',i)
    const [hero,board,rival]=d.rows.map(r=>r.cards)
    const x=evaluate([...board,...hero]),y=evaluate([...board,...rival])
    assert.deepEqual(d.changed.map(r=>r.cards),[x.best,y.best])
    assert.deepEqual(correct(d),[compare(x,y)>0?'You':compare(x,y)<0?'Rival':'Tie'])
  }
})

test('Every 5-of-7 choice scores by value, including interchangeable jacks and playing the board',()=>{
  for(let i=0;i<45;i++) {
    const q=exercise('five',i), top=evaluate(q.options)
    let accepted=0
    for(let a=0;a<6;a++)for(let b=a+1;b<7;b++) {
      const picks=[0,1,2,3,4,5,6].filter(j=>j!==a && j!==b)
      const equal=compare(evaluate(picks.map(j=>q.options[j])),top)===0
      const r=grade(q,picks)
      assert.equal(r.correct,equal)
      if(equal)accepted++
      else assert.match(r.why,/Your five make/)
    }
    assert.ok(accepted>=1)
    if(i===7)assert.equal(accepted,2)
  }
  assert.equal(grade(exercise('five',1),[2,3,4,5,6]).correct,true)
})

test('K · invalid content and malformed input are rejected without misconception evidence',()=>{
  const bad=[
    ['order',q=>q.rows[0].cards[0]='As'],
    ['order',q=>q.rows[1].cards[1]='Ks'],
    ['order',q=>q.answer=[1]],
    ['order',q=>q.rows.pop()],
    ['order',q=>q.options.reverse()],
    ['order',q=>q.why='The larger pair always wins.'],
    ['order',q=>q.changed[0].cards[1]='??'],
    ['suit',q=>q.rows[0].focus=[1]],
    ['suit',q=>delete q.rows[0].cards[0]],
    ['suit',q=>q.options.push('Pink')],
    ['suit',q=>q.index=-1],
    ['odds',q=>delete q.context],
    ['odds',q=>q.pot.amounts[0]++],
    ['duel',q=>q.rows[2].cards[0]=q.rows[0].cards[1]],
    ['five',q=>q.hints.pop()],
    ['pair',q=>q.answer=[2,2]],
    ['sequence',q=>q.toJSON=()=>exercise('sequence')]
  ]
  for(const [key,change] of bad){
    const q=exercise(key)
    change(q)
    assert.equal(validate(q),false,key)
    const r=grade(q,q.answer)
    assert.equal(r.valid,false)
    assert.equal(r.misconception,null)
  }
  for(const x of [null,undefined,{},[],{key:'__proto__',index:0}])assert.equal(validate(x),false)
  for(const input of [[],[0],[1,1],[2,44],[-1,0],[0,'1'],new Array(2)])assert.equal(grade(exercise('pair'),input).valid,false)
})

test('Rank and suit transfer distinguish equal ranks, matching shapes and matching colours',()=>{
  let ties=0,comparisons=0
  for(let i=0;i<196;i++){
    const q=exercise('suit',i), [a,b]=q.rows[0].cards
    if(q.options.length===3){
      ties++
      assert.equal(a[0],b[0])
      assert.notEqual(a[1],b[1])
      assert.deepEqual(correct(q),['Equal value'])
      assert.equal(grade(q,[q.options.findIndex(x=>x!=='Equal value')]).misconception,'Suits ranked by strength')
    }else if(q.options.length===2){
      assert.deepEqual(correct(q),[a[1]===b[1]?'Same suit':'Different suits'])
      const miss=grade(q,[1-q.answer[0]])
      assert.match(miss.why,a[1]===b[1]?/numbers can differ/:/shape as well as colour/)
    }else{
      const r=q.rows[0]
      const target=r.cards[r.focus[0]]
      assert.deepEqual(correct(q),[{h:'♥ Hearts',d:'♦ Diamonds',s:'♠ Spades',c:'♣ Clubs'}[target[1]]])
    }
    const r=exercise('rank',i)
    if(r.type==='cards'){
      comparisons++
      const best=evaluate(r.rows[0].cards).best[0]
      assert.deepEqual(correct(r),[best])
      assert.equal(evaluate(r.changed[0].cards).best[0][0],best[0])
    }
  }
  assert.ok(ties>10&&comparisons>30)
  assert.equal(validate({...exercise('suit'),key:['suit']}),false)
})
