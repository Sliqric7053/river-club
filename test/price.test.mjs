import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,act,advance,legal} from '../dist/engine.js'
import {priceDiagram,verifyPrice} from '../dist/price.js'
import {reply} from '../dist/converse.js'

const conversation=(v)=>{
 const history=[]
 return async text=>{
  const line=await reply({view:v,text,history})
  history.push({role:'user',text},{role:'assistant',...line})
  if(line.price){
   assert.ok(verifyPrice(line.price,v))
   assert.ok(priceDiagram(line.price).includes('rcPrice'))
  }
  return line
 }
}

test('Price · first deal connects each blind to the shared pot, then teaches the gap',async()=>{
 const v=view(create({dealer:1}),0)
 const ask=conversation(v)
 const initial=await ask('Why does it say Call 10 if there are 15 chips in the pot?')
 assert.equal(initial.price.kind,'table')
 assert.match(initial.text,/Theo.*5.*Jules.*10.*15.*match.*highest.*10.*0.*10/i)
 const html=priceDiagram(initial.price)
 assert.match(html,/Pot 15.*Theo.*matched.*Jules.*10 − 0 = 10/)
 assert.doesNotMatch(html,/Maya/)
 const second=await ask('Why?')
 const third=await ask('I still don’t understand.')
 assert.equal(new Set([initial,second,third].map(l=>l.text)).size,3)
 for(const line of [second,third])assert.deepEqual(line.price.ledger,initial.price.ledger)
 assert.match((await ask('How much did Jules contribute?')).text,/Jules.*10/)
 assert.match((await ask('What about Maya?')).text,/Maya.*0/)
 assert.match((await ask('What would be left if I call?')).text,/990.*25/)
})

test('Price · alternative contributions never mutate the original decision or import unrelated amounts',async()=>{
 const v=view(create({dealer:1}),0),before=structuredClone(v)
 const ask=conversation(v)
 const origin=await ask('How much to call?')
 const alt=await ask('What if I already put in five?')
 assert.deepEqual(alt.price.ledger,{target:10,paid:5,pot:null,stack:null,call:5})
 assert.match(alt.text,/10 − 5 = 5/)
 assert.doesNotMatch(priceDiagram(alt.price),/Theo|Jules|Pot 15/)
 const higher=await ask('What if the highest bet was 35?')
 assert.match(higher.text,/35 − 5 = 30/)
 const capped=await ask('What if my stack was 12?')
 assert.match(capped.text,/12 all-in/)
 assert.deepEqual((await ask('Undo that')).price.ledger,higher.price.ledger)
 assert.deepEqual((await ask('Back to my table')).price.ledger,origin.price.ledger)
 assert.deepEqual(v,before)
})

test('Price · update one number while keeping the rest of the learner’s example',async()=>{
 for(const v of [undefined,view(create({dealer:1}),0)]){
  const ask=conversation(v)
  const first=await ask('The pot is 100 and it costs 20 to call. What are my pot odds?')
  assert.equal(first.price.kind,'example')
  assert.match(first.text,/20 ÷ 120.*16\.7%/)
  const next=await ask('And if the call was 25?')
  assert.match(next.text,/25 ÷ 125.*20%/)
  const later=await ask('What if the pot was 200?')
  assert.match(later.text,/25 ÷ 225.*11\.1%/)
  assert.match((await ask('What about 50?')).text,/\?/)
 }
})

test('Price · call odds use only eligible slices, never the unreachable part of a larger bet',async()=>{
 const g=create({stacks:[8,1000],dealer:0})
 const v=view(g,0),ask=conversation(v)
 const answer=await ask('How much to call?')
 assert.match(answer.text,/10 − 5 = 5.*3 all-in/)
 assert.match(priceDiagram(answer.price),/Gap 5.*All-in 3/)
 const odds=await ask('What are my pot odds here?')
 assert.match(odds.text,/16 of the 18.*3 ÷ 16.*18\.8%/)
 act(g,{type:'call'})
 assert.equal(g.pot,16)
})

test('Price · nominal blind amount survives an all-in below the normal big blind',async()=>{
 const g=create({dealer:1,stacks:[100,100,100,4]})
 const answer=await conversation(view(g,0))('How much do I owe?')
 assert.match(answer.text,/blind.*10.*10 − 0 = 10/i)
 assert.equal(answer.price.ledger.pot,9)
})

test('Price · preserve money from previous rounds, reset only this round’s contributions',async()=>{
 const g=create({dealer:0,stacks:[1000,1000]})
 act(g,{type:'call'})
 act(g,{type:'check'})
 advance(g)
 act(g,{type:'bet',to:30})
 const r=await conversation(view(g,0))('Why is the pot 50 while the call says 30?')
 assert.match(r.text,/Earlier rounds 20.*Maya 30.*50.*30 − 0 = 30/)
 assert.match(priceDiagram(r.price),/Earlier rounds.*20.*Maya.*30/)
})

test('Price · private data, stale evidence, malformed amounts and impossible arithmetic',async()=>{
 const g=create({dealer:1})
 const hidden=()=>{throw Error('No private data in a price question')}
 const v=view(g,0)
 Object.defineProperty(v.players[2],'cards',{get:hidden})
 Object.defineProperty(v,'deck',{get:hidden})
 const line=await conversation(v)('How much do I owe?')
 assert.equal(line.price.ledger.call,10)
 for(const patch of [{pot:0},{call:11},{target:9},{paid:1},{bets:[1]},{totals:['<script>']},{name:'<script>'}]){
  const forged={...line.price,ledger:{...line.price.ledger,...patch}}
  assert.equal(verifyPrice(forged,v),false)
  assert.equal(priceDiagram(forged),'')
 }
 const changed={...v,pot:v.pot+1}
 assert.equal(verifyPrice(line.price,changed),false)
 const err=await conversation(changed)('How much do I owe?')
 assert.equal(err.price,undefined)
 assert.match(err.text,/\?/)
 for(const text of ['Suppose the highest bet is 20 and I put in 25. How much to call?',
  'Imagine the pot is 90 and the call is -5. What are the pot odds?',
  'What are my pot odds if the pot is 40 and the call is 5.2?']){
  const r=await conversation(v)(text)
  assert.equal(r.price,undefined)
  assert.match(r.text,/\?/)
 }
})

test('Price · game-generated decisions agree with the ledger across legal calls, raises and all-ins',async()=>{
 let checked=0
 for(let seats=2;seats<=6;seats++)for(let seed=0;seed<25;seed++){
  const g=create({stacks:Array.from({length:seats},(_,i)=>1+((i*97+seed*79+41)%211)),dealer:seed%seats})
  for(let n=0;n<45&&!g.result;n++){
   if(g.actor<0){advance(g);continue}
   const l=legal(g)
   if(g.actor===0){
    const v=view(g,0),before=structuredClone(v)
    const r=await conversation(v)('How much would it cost to stay in?')
    assert.ok(verifyPrice(r.price,v))
    assert.equal(r.price.ledger.call,l.call)
    assert.equal(r.price.ledger.pot,v.pot)
    assert.equal(r.price.ledger.paid,v.players[0].bet)
    assert.deepEqual(v,before)
    checked++
   }
   const raise=l.canRaise&&(n+seed)%4===1
   act(g,raise?{type:'raise',to:l.min}:{type:l.check?'check':(n+seed)%7===5?'fold':'call'})
  }
 }
 assert.ok(checked>200)
})


test('Price · a new stack is distinct from a previous payment, including across rounds',async()=>{
 const v=view(create({dealer:1}),0)
 const ask=conversation(v)
 const end=await ask('What if I only have 3 chips left?')
 assert.equal(end.price.ledger.paid,0)
 assert.equal(end.price.ledger.call,3)
 assert.match(end.text,/3 all-in/)
 await ask('Back to the actual pot.')
 const old=await ask('Why do I need to pay if I paid five last round?')
 assert.equal(old.price.ledger.paid,0)
 assert.match(old.text,/this round.*10 − 0 = 10/)
 const another=await ask('How much is a call if a player bets 15 and I have already committed 5?')
 assert.match(another.text,/15 − 5 = 10/)
 assert.equal(another.price.ledger.pot,null)
 const odds=await ask('What are my pot odds then?')
 assert.match(odds.text,/\?/)
 const supplied=await ask('60 chips')
 assert.match(supplied.text,/10 ÷ 70.*14\.3%/)
 assert.equal(supplied.price.ledger.paid,5)
 assert.equal(supplied.price.ledger.target,15)
})

test('Price · partial example asks for missing amounts, keeps valid evidence and avoids double-counting',async()=>{
 const ask=conversation()
 const incomplete=await ask('What are the pot odds for a pot of 200?')
 assert.match(incomplete.text,/200.*\?/)
 assert.equal(incomplete.price.ledger.call,null)
 const supplied=await ask('20')
 assert.match(supplied.text,/20 ÷ 220.*9\.1%/)
 const bad=await ask('What if my call was 300?')
 assert.match(bad.text,/\?/)
 assert.deepEqual(bad.price.ledger,supplied.price.ledger)
 const correction=await ask('I meant a call of 50.')
 assert.match(correction.text,/50 ÷ 250.*20%/)
 const included=await ask('If the pot is 125 after my 25 call, what are my pot odds?')
 assert.equal(included.price.ledger.pot,100)
 assert.match(included.text,/25 ÷ 125.*20%/)
 const repeated=await ask('Why?')
 assert.deepEqual(repeated.price.ledger,included.price.ledger)
 assert.notEqual(repeated.text,included.text)
})


test('Price · a live betting decision cannot displace a numbered reference to a card scenario',async()=>{
 const ask=conversation(view(create({dealer:1}),0))
 await ask('Do three clubs and two spades make a flush?')
 const changed=await ask('If I change just one of my two spades to a club, would I have it then?')
 for(const text of ['Why is it only four?','Only 4 match?']){
  const line=await ask(text)
  assert.equal(line.price,undefined)
  assert.deepEqual(line.counts,changed.counts)
 }
 assert.equal((await ask('How much to call?')).price.ledger.call,10)
 assert.deepEqual((await ask('Back to my cards?')).counts,changed.counts)
})

test('Price · percentage requests use the full pot after a call across varied bet sizes and notation',async()=>{
 const v=view(create({dealer:1}),0)
 for(const price of [6,17,28,44,90]){
  const pot=price*3+13
  const expected=Number((100*price/(pot+price)).toFixed(1))+'%'
  for(const text of [
   'A '+price+' call into a pot of '+pot+'. What % covers this?',
   'With '+pot+' already in the middle and '+price+' to call, what equity is required?',
   'Which pct do I need if the pot is '+pot+' and I pay '+price+'?'
  ]){
   const line=await conversation(v)(text)
   assert.equal(line.price.focus,'odds')
   assert.equal(line.price.ledger.pot,pot)
   assert.equal(line.price.ledger.call,price)
   assert.ok(line.text.includes(expected))
   assert.ok(priceDiagram(line.price).includes(expected))
  }
 }
 const ask=conversation(v)
 const initial=await ask('The pot holds 120 and I need to call 30. Is 17.5% enough?')
 assert.match(initial.text,/30 ÷ 150.*20%.*17.5% is below/)
 assert.match((await ask('Would 20% cover my call?')).text,/20% is exactly at/)
 assert.match((await ask('Is 25% enough?')).text,/25% is above/)
})

test('Price · action consequences, returned chips, uncertain results and minimum raises stay separate',async()=>{
 const v=view(create({dealer:1}),0)
 const ask=conversation(v)
 assert.match((await ask('What if I call?')).text,/match.*10.*15.*990.*25/)
 assert.match((await ask('If I fold do my chips come back?')).text,/give.*up.*stay.*keep/i)
 assert.match((await ask('If I call, will I definitely win?')).text,/cannot.*win|hidden/i)
 assert.match((await ask('Does losing prove a call was wrong?')).text,/result.*call.*lose.*win/i)
 assert.match((await ask('Is 18 a valid raise?')).text,/cannot raise to 18.*minimum.*20/i)
 assert.match((await ask('Can I make a legal raise by 12?')).text,/22.*legal/i)
 const short=view(create({dealer:1,stacks:[16,100,100,100]}),0)
 assert.match((await conversation(short)('Is 18 a valid raise?')).text,/cannot raise to 18.*16.*all-in/i)
})

test('Price · explain the denominator, change the call, compare a supplied estimate and review the reasoning',async()=>{
 for(const amount of [5,17,30]){
  const v=view(create({dealer:1}),0)
  const ask=conversation(v),pot=3*amount
  const initial=await ask('It costs '+amount+' to call with '+pot+' in the pot. What percentage do I need?')
  assert.match(initial.text,/25%/)
  const why=await ask('Why include my '+amount+' if I have not paid it yet?')
  assert.match(why.text,new RegExp('still '+pot+'.*only goes in if you call.*'+(pot+amount)+'.*25%'))
  assert.deepEqual(why.price.ledger,initial.price.ledger)
  const again=await ask('I am confused. Explain another way.')
  assert.match(again.text,/4 similar deals.*Winning 1.*25%/)
  const more=await ask('What if it costs '+pot+' to call instead?')
  assert.equal(more.price.ledger.pot,pot)
  assert.equal(more.price.ledger.call,pot)
  assert.match(more.text,/50%/)
  const rate=await ask('Is one in five enough to justify calling?')
  assert.match(rate.text,/20%.*below.*50%.*no ties.*lose/i)
  assert.equal(rate.price.estimate,20)
  const after=await ask('If I call and win does that prove the decision was good?')
  assert.match(after.text,/result.*20%.*below.*50%/i)
  const back=await ask('Back to the actual pot. How much to call?')
  assert.equal(back.price.kind,'table')
  assert.equal(back.price.estimate,undefined)
 }
})

test('Price · opening bets before the flop, then an implicit raise target',async()=>{
 const v=view(create({dealer:1}),0)
 const ask=conversation(v)
 const explanation=await ask('Why pay any chips before I see the flop?')
 assert.match(explanation.text,/before the flop.*blinds.*5.*10.*15.*stay in.*fold/i)
 assert.match((await ask('What if I check?')).text,/cannot check|can’t check|only when/)
 assert.match((await ask('Could I make it 16 then?')).text,/cannot raise to 16.*minimum.*20/i)
})
