import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, deck, evaluate } from '../dist/cards.js'
import { hierarchy, reference, terms, linkTerms } from '../dist/reference.js'
import { exercise, grade, validate } from '../dist/course.js'
import { skills,initMemory } from '../dist/memory.js'
import { prepare,check,toggle } from '../dist/learning.js'
import { classroom } from '../dist/classroom.js'
import { cardName } from '../dist/art.js'

const text = html => html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
test('All ten reference patterns are valid, ordered by engine strength and have a one-card contrast',()=>{
  const [title,list] = reference('ranks')
  assert.equal(title,'Hand rankings')
  assert.equal(hierarchy.length,10)
  assert.equal((list.match(/class="refRank"/g)||[]).length,10)
  assert.equal((list.match(/data-card=/g)||[]).length,50)
  let previous, index=list.length
  for(const [i,row] of hierarchy.entries()){
    const {name,cards,alternate,strength} = row
    const id=name.toLowerCase(), hand=evaluate(cards)
    assert.equal(strength,i+1)
    assert.ok(previous === undefined || compare(hand,previous)>0)
    previous=hand
    assert.deepEqual(hand.rank,Math.min(8,i))
    assert.equal(hand.rank===8 && hand.values[0]===14,i===9)
    for(const deal of [cards,alternate]){
      assert.equal(new Set(deal).size,5)
      assert.ok(deal.every(c=>deck().includes(c)))
    }
    const change=evaluate(alternate)
    assert.equal(cards.filter((card,j)=>card!==alternate[j]).length,1)
    assert.equal(Math.sign(compare(change,hand)),i===0?1:-1)
    if(i>0&&i!==9)assert.ok(change.rank<hand.rank)
    const at=list.indexOf('data-do="term:'+id+'"')
    assert.ok(at>=0&&at<index,'Order of '+name)
    index=at
    const [label,body]=reference('term',id)
    assert.equal(label,name)
    assert.ok(body.includes('data-do="contrast:'+id+'"'))
    const pattern=Number(body.match(/data-do="pattern:(\d+)"/)?.[1])
    const q=exercise('order',pattern)
    assert.equal(q.options[q.answer[0]],name)
    assert.equal(q.rows.length,1)
    assert.equal(q.rows[0].cards.length,5)
    assert.match(text(body),/What beats it.*Same kind of hand.*split the pot/)
    for(const c of cards)assert.ok(body.includes('aria-label="'+cardName(c)+'"'))
    const [,swap]=reference('contrast',id)
    assert.ok(swap.includes('data-do="back"'))
    assert.ok(text(swap).includes(change.detail))
    for(const c of alternate)assert.ok(swap.includes('aria-label="'+cardName(c)+'"'))
  }
})
test('Reference is navigable from plain-language terms, including plural forms and longest phrases',()=>{
  const copy=linkTerms('The best five include two pairs. Three of a kind beats two pair. Blinds are forced bets. Clubs and spades can make a straight, a flush, or a straight flush.')
  for(const key of ['best five','two pair','three of a kind','blind','bet','club','spade','straight','flush','straight flush'])assert.ok(copy.includes('data-do="term:'+key+'"'),key)
  assert.doesNotMatch(copy,/<button[^>]*>[^<]*<button/)
  assert.equal(linkTerms('called'),'called')
  const [,list]=reference('glossary')
  assert.match(list,/id="find"/)
  for(const key of ['suit','rank','community cards','blind','dealer','flop','turn','river','kicker','pot','check','call','raise','fold','position','showdown','pot odds','probability','expected value','range','outs','sunk cost']) {
    assert.ok(list.includes('data-do="term:'+key+'"'),key)
  }
  for(const key of Object.keys(terms)){
    const [name,body]=reference('term',key)
    assert.notEqual(name,'Poker dictionary')
    assert.doesNotMatch(body,/undefined|NaN|\[object Object\]/)
    for(const [,target] of body.matchAll(/data-do="term:([^"]+)"/g))assert.ok(Object.hasOwn(terms,target),target)
  }
  for(const key of ['__proto__','constructor','<img onerror=alert(1)>']){
    assert.deepEqual(reference('term',key),reference('glossary'))
  }
})
test('A beginner can inspect rank, colour and suit, then contrast a flush and a near miss',()=>{
  const [,suit]=reference('term','suit')
  assert.match(text(suit),/Rank · 9 Suit · Hearts Colour · red/)
  for(const shape of ['♠','♥','♦','♣'])assert.ok(suit.includes(shape))
  assert.match(suit,/learn:suit/)
  assert.match(text(reference('contrast','flush')[1]),/still all red.*diamond.*different suit/)
  assert.match(text(reference('term','royal flush')[1]),/highest possible straight flush/)
  assert.match(text(reference('term','pair')[1]),/same rank/)
})

// Exercise public markup, help and evidence on the same deterministic seed.
// This verifies accessible inputs and copy. Physical layout is a separate check.
test('Every skill renders the exact cards and options, exposes help and explains either response',()=>{
  const plain=html=>html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
  for(const key of Object.keys(skills))for(let index=0;index<42;index++){
    const m=initMemory()
    const l=prepare(m,key,{index,phase:'test',diagnostic:true})
    const q=l.q, id=key+' '+index
    const prompt=classroom(l,m)[1]
    assert.ok(plain(prompt).includes(q.prompt),id)
    assert.ok(prompt.includes('data-do="aid:menu"'),id)
    l.help=true
    const html=classroom(l,m)[1]
    for(const a of ['teach','hint','refresh','lost','alt','another','flag']){
      assert.ok(html.includes('data-do="aid:'+a+'"'),id+' '+a)
    }
    for(const c of q.rows.flatMap(r=>r.cards))assert.ok(html.includes(cardName(c)+'"'),id+' '+c)
    for(let j=0;j<q.options.length;j++)assert.ok(html.includes('data-do="mark:'+j+'"'),id+' '+j)
    const corrupted=structuredClone(l)
    corrupted.q.why+=' mismatch'
    assert.ok(!validate(corrupted.q))
    assert.ok(!classroom(corrupted,m)[1].includes('data-do="aid:check"'))
    const bad=q.answer.slice()
    if(q.type==='sort')bad.reverse()
    else bad[0]=q.options.findIndex((o,j)=>!q.answer.includes(j))
    if(!grade(q,bad).correct){
      const failed=structuredClone(l)
      for(const j of bad)toggle(failed,j)
      const before=JSON.stringify(m)
      check(m,failed)
      assert.ok(JSON.stringify(m)===before,id+' penalised unknown concept')
      assert.ok(plain(classroom(failed,m)[1]).includes(q.why),id+' wrong answer')
    }
    for(const j of q.answer)toggle(l,j)
    assert.ok(check(m,l)?.correct,id)
    assert.ok(plain(classroom(l,m)[1]).includes(q.why),id+' right answer')
  }
})
