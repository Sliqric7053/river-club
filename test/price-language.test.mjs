import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view} from '../dist/engine.js'
import {reply} from '../dist/converse.js'
import {priceDiagram,verifyPrice} from '../dist/price.js'

function thread(v){
 const history=[]
 return async text=>{
  const line=await reply({view:v,text,history})
  if(line.price){
   assert.ok(verifyPrice(line.price,v),text)
   assert.equal(line.price.kind,'example',text)
   assert.equal(line.price.ledger.pot,null,text)
   assert.doesNotMatch(priceDiagram(line.price),/Theo|Jules|Pot \d+/)
  }
  history.push({role:'user',text},{role:'assistant',...line})
  return line
 }
}

test('Dealer speech, blind credit, closing a round and betting after a check are distinct',async()=>{
 const v=view(create({dealer:1}),0),before=structuredClone(v)
 for(const [blind,target,bet,n] of [[2,6,'five',5],[5,10,'twenty',20],[20,150,'120',120],[7,52,'eight',8]]){
  const ask=thread(v)
  const quote=await ask("I don't understand what it means when the dealer says it's "+target+" to me. Is that what I already put in?")
  assert.deepEqual(quote.price.ledger,{pot:null,target:null,paid:null,stack:null,call:target})
  assert.match(quote.text,/more chips to call.*already paid.*more or.*total/i)
  const gap=await ask("I'm the big blind, I put in "+blind+" and the other person made it "+target+". How many more chips do I need to stay in?")
  assert.equal(gap.price.ledger.call,target-blind)
  const math=target+' − '+blind+' = '+(target-blind)
  assert.ok(gap.text.includes(math)&&priceDiagram(gap.price).includes(math))
  const blocked=await ask('Could I check here and see what comes out first?')
  assert.deepEqual(blocked.price.ledger,gap.price.ledger)
  assert.match(blocked.text,/can’t check/)
  assert.ok(blocked.text.includes(math))
  const flop=await ask('Ok say I pay that. We get the three cards and nobody has bet yet. What are my choices now?')
  assert.match(flop.text,/flop.*check for free.*bet/i)
  assert.deepEqual(flop.price.ledger,{pot:null,paid:0,target:0,stack:null,call:0})
  const again=await ask('What happens if I tap the table and then the next person puts in '+bet+'?')
  assert.equal(again.price.ledger.call,n)
  assert.match(again.text,/check.*call.*raise.*fold/i)
  assert.match((await ask('Can I check?')).text,/can’t check/i)
 }
 assert.deepEqual(v,before)
})

test('A stated short stack caps a call, contradictory amounts and illegal checks prompt clarification',async()=>{
 const ask=thread()
 const short=await ask('I put in 3. The other person raised to 15. I only have 7 chips left. How much to call?')
 assert.equal(short.price.ledger.call,7)
 assert.match(short.text,/all-in/)
 assert.match((await ask('Say I pay that. We see the flop and no one has bet yet.')).text,/last 7 chips.*all-in/i)
 assert.equal((await ask('I put in 14 and they made it 8. What do I owe?')).unclear,true)
 const next=thread()
 await next('I paid 10 and she made it 30. What do I owe?')
 assert.equal((await next('If I check and the next person bets 12?')).unclear,true)
 assert.equal((await next('The dealer says -5 to me')).unclear,true)
})
