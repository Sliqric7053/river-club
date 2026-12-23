import test from 'node:test'
import assert from 'node:assert/strict'
import { situation } from '../dist/situations.js'
import { exercise, grade, validate } from '../dist/course.js'
import { compare, deck, evaluate } from '../dist/cards.js'
import { initMemory } from '../dist/memory.js'
import { prepare, advanceLesson, help, check, toggle } from '../dist/learning.js'
import { classroom } from '../dist/classroom.js'

const keys='streets pot call raise start position danger outs chance odds reads range etiquette'.split(' ')
const answer=q=>q.options[q.answer[0]]
const pct=n=>Number((100*n).toFixed(1))+'%'
const codes=rows=>rows.flatMap(r=>r.cards)
const deckSet=new Set(deck())
test('All 13 table topics survive JSON round-trip, with deterministic teaching and no reused card',()=>{
  for(const key of keys){
    for(let i=0;i<42;i++){
      const q=exercise(key,i), tag=key+' '+i
      assert.equal(validate(JSON.parse(JSON.stringify(q))),true,tag)
      assert.ok(grade(q,[...q.answer].reverse()).correct,tag)
      assert.equal(q.hints.length,4)
      assert.ok(q.changeWhy&&q.demo&&q.intro&&q.alternate,tag)
      const wrong=[q.options.findIndex((_,j)=>!q.answer.includes(j)),...q.answer.slice(1)]
      const failed=grade(q,wrong)
      assert.equal(failed.valid,true,tag)
      assert.equal(failed.correct,false,tag)
      assert.ok(failed.why.includes(q.why),tag)
      for(const rows of [q.rows,q.changed]){
        const cards=codes(rows)
        assert.equal(new Set(cards).size,cards.length,tag)
        assert.ok(cards.every(c=>deckSet.has(c)),tag)
        for(const row of rows)assert.ok([...row.light,...row.focus].every(j=>row.cards[j]),tag)
      }
      assert.doesNotMatch(JSON.stringify(q),/undefined|NaN|Infinity|You starts|You acts/,tag)
    }
  }
  assert.throws(()=>situation('constructor',2))
  assert.throws(()=>situation('odds',-1))
})
test('Betting never leaks extraneous cards, handles chips already paid and caps short calls',()=>{
  for(let n=0;n<6;n++){
    const [regular,check,fold,short,match]=[0,1,2,3,4].map(v=>exercise('call',n*5+v))
    const b=regular.pot.amounts[1]
    assert.equal(+answer(regular),2*b)
    assert.equal(+answer(short),b)
    assert.equal(short.changedPot.amounts[0],4*b)
    assert.deepEqual([check,fold,match].map(answer),['Check','Fold','Call'])
    assert.equal(+answer(exercise('raise',n*2)),2*b)
    assert.equal(+answer(exercise('raise',n*2+1)),5*b)
    for(const q of [regular,check,fold,short,match])assert.deepEqual(q.rows,[])
    for(let j=0;j<3;j++){
      const q=exercise('pot',3*n+j)
      assert.equal(q.answer.reduce((a,k)=>a+q.pot.amounts[k],0),q.changedPot.amounts[0])
      assert.equal(q.changedPot.amounts[0],(j?2.5:1.5)*b)
    }
    const walk=exercise('streets',n*5+4)
    assert.equal(walk.changedPot.amounts[0],1.5*b)
  }
})
test('Opening, flop, two-player dealer and acting last follow the seats shown',()=>{
  for(let i=0;i<45;i++){
    const q=situation('position',i),v=i%5
    const seats=q.context.split(' · ').slice(1).join(' · ').split('.')[0].split(' → ').map(x=>x.split(' ')[0])
    assert.equal(answer(q),seats[[3%seats.length,1,0,1,0][v]])
  }
})
test('Changed board and read demos agree with the evaluator, including shared two pair',()=>{
  for(let c=0;c<4;c++){
    const expected=[5,4,2,4,0,0,5]
    for(let i=0;i<7;i++){
      const q=situation('danger',7*c+i)
      const [you,board,rival]=q.changed.map(r=>r.cards)
      const before=evaluate([...you,...board]),after=evaluate([...rival,...board])
      assert.equal(after.rank,expected[i])
      if(i===3)assert.equal(compare(before,after),0)
      if(i<2)assert.deepEqual(q.answer,board.flatMap((x,j)=>after.best.includes(x)?[j]:[]))
    }
    const [you,board,rival]=situation('reads',6*c+2).changed.map(r=>r.cards)
    assert.equal(evaluate([...you,...board]).rank,6)
    assert.equal(evaluate([...rival,...board]).rank,2)
    assert.ok(compare(evaluate([...codes(situation('range',5*c+1).changed.slice(1))]),evaluate(codes(situation('range',5*c+1).rows)))>0)
  }
})
test('Out candidates are independently classifiable and overlap counts once. One card versus two has the right denominator',()=>{
  for(let i=0;i<48;i++){
    const q=situation('outs',i)
    if(q.type==='cards'){
      const hand=codes(q.rows.slice(0,2))
      const results=q.options.map(c=>evaluate([...hand,c]).rank)
      const goal=q.prompt.includes('flush')?5:4
      assert.deepEqual(q.answer,results.flatMap((x,j)=>[8,goal].includes(x)?[j]:[]))
    }else if(i%6===3)assert.equal(answer(q),'15')
    else assert.equal(answer(q),'No')
    const p=situation('chance',i)
    assert.equal(answer(p),pct([9/47,9/46,8/47,4/46,15/47,1-38*37/(47*46),9/46][i%7]))
  }
})
test('The same chance can justify opposite decisions at different prices. Main pot excludes side pot',()=>{
  for(let n=0;n<6;n++){
    const cases=Array.from({length:5},(_,i)=>exercise('odds',n*5+i))
    assert.deepEqual(cases.slice(0,4).map(answer),['25%','Fold','33.3%','Call'])
    assert.equal(+answer(cases[4]),3*cases[4].pot.amounts[0])
    for(const q of cases){
      const changed=structuredClone(q)
      changed.pot.amounts[0]++
      assert.equal(validate(changed),false)
      assert.equal(grade(changed,changed.answer).valid,false)
    }
  }
})


test('Table lessons teach, demonstrate, change, then offer a fresh assisted and independent example',()=>{
  const text=h=>h.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
  for(const key of keys)for(let index=0;index<8;index++){
    const m=initMemory(),tag=key+' '+index
    const l=prepare(m,key,{index})
    const first=classroom(l,m)[1]
    assert.ok(text(first).includes(l.q.intro),tag)
    assert.doesNotMatch(first,/data-do="aid:check"/,tag)
    const d=advanceLesson(m,l,'show')
    const demo=classroom(d,m)[1]
    assert.ok(text(demo).includes(l.q.why),tag)
    assert.match(demo,/data-do="aid:change"/,tag)
    d.change=true
    const changed=classroom(d,m)[1]
    assert.ok(text(changed).includes(l.q.changeWhy),tag)
    assert.notEqual(d.q.why,d.q.changeWhy,tag)
    assert.equal(new Set(d.q.hints).size,4,tag)
    assert.equal(m.skills[key].attempts,0,tag)
    const g=advanceLesson(m,d,'guided')
    assert.equal(g.q.index,index+1)
    assert.ok(!check(m,g),tag)
    assert.equal(m.skills[key].attempts,0)
    const prompt=classroom(g,m)[1]
    if(g.q.context)assert.ok(text(prompt).replaceAll(' → ','↓').includes(g.q.context.replaceAll(' → ','↓')),tag)
    for(let n=1;n<=4;n++){
      g.hint=n
      help(m,g,n)
      assert.ok(text(classroom(g,m)[1]).includes(g.q.hints[n-1]),tag)
    }
    for(const j of g.q.answer)toggle(g,j)
    assert.equal(check(m,g).assistance,4,tag)
    assert.equal(m.skills[key].independent,0,tag)
    const t=advanceLesson(m,g,'next')
    assert.equal(t.q.index,index+2)
    assert.equal(t.assistance,0)
    assert.equal(t.step,'test')
    assert.ok(!text(classroom(t,m)[1]).includes(t.q.why),tag)
  }
})
test('Rare straight-flush draw and folded bet give specific corrected feedback',()=>{
  const q=situation('outs',117)
  assert.equal(evaluate(codes(q.changed)).rank,8)
  assert.match(q.changeWhy,/nobody can match/)
  const f=situation('call',2)
  assert.match(f.changeWhy,/uncalled 10 back/)
  assert.equal(f.changedPot.amounts[0],20)
})

