import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,act,advance,legal} from '../dist/engine.js'
import {reply} from '../dist/converse.js'
import {priceDiagram,verifyPrice} from '../dist/price.js'

const table=()=>view(create({dealer:1}),0)
const question='Jules has already put in 10. If I raise to 30 and nobody raises again, how much more does Jules need to call?'
function thread(v=table()){
 const history=[]
 return async text=>{
  const line=await reply({view:v,text,history})
  if(line.price){
   assert.ok(verifyPrice(line.price,v),text+' → '+line.text)
   assert.match(priceDiagram(line.price),/rcPrice/)
  }
  history.push({role:'user',text},{role:'assistant',...line})
  return line
 }
}

test('Named betting · change perspective, fold, switch to sole caller, raise by and cap a later call',async()=>{
 const v=table(),original=structuredClone(v),ask=thread(v)
 const initial=await ask(question)
 assert.match(initial.text,/raise to 30.*add 30.*Jules.*10.*another 20.*30 − 10 = 20/)
 assert.match(priceDiagram(initial.price),/Hypothetical.*Pot 45.*You.*Theo.*Jules.*30 − 10 = 20/)
 assert.equal(initial.price.focus,3)
 assert.equal(initial.price.ledger.call,20)
 assert.equal(initial.tool,null)
 const theo=await ask('What about Theo?')
 assert.match(theo.text,/Theo.*5.*another 25.*30 − 5 = 25/)
 assert.equal(theo.price.focus,2)
 const fold=await ask('What if Jules folds?')
 assert.match(fold.text,/Jules folds.*10.*stays.*45/)
 assert.equal(fold.price.ledger.folded,true)
 assert.equal(fold.price.ledger.closed,false)
 const only=await ask('What if only Jules calls?')
 assert.match(only.text,/Jules calls for 20.*Maya and Theo fold.*65/)
 assert.equal(only.price.ledger.pot,65)
 assert.equal(only.price.ledger.closed,true)
 assert.deepEqual(only.price.ledger.bets,[30,0,5,30])
 assert.match((await ask('How much is in the pot now?')).text,/Final pot.*65/)
 const by=await ask('What if I raised by 30 instead of raising to 30?')
 assert.match(by.text,/by 30 over 10.*40.*Jules.*another 30/)
 const short=await ask('What if he only has 12 chips left?')
 assert.match(short.text,/Jules.*12.*all-in.*22/)
 assert.equal(short.price.ledger.call,12)
 const refund=await ask('What if only he calls?')
 assert.match(refund.text,/12 all-in.*18 returned.*49/)
 assert.equal(refund.price.ledger.pot,49)
 assert.equal(refund.price.ledger.closed,true)
 assert.deepEqual(v,original)
})

test('Named betting · edit one contribution, compare, undo, resume, restore, return to live',async()=>{
 const ask=thread()
 const first=await ask(question)
 const edit=await ask('What if Jules had already paid 6 instead?')
 assert.equal(edit.price.ledger.paid,6)
 assert.equal(edit.price.ledger.call,24)
 assert.equal(edit.price.ledger.pot,41)
 const compare=await ask('Compare those versions')
 assert.match(compare.text,/Jules 20 to call.*45.*Jules 24 to call.*41/)
 assert.deepEqual((await ask('Undo the last change')).price.ledger,first.price.ledger)
 const larger=await ask('What if I made it 55 instead?')
 assert.equal(larger.price.ledger.call,45)
 await ask('What is a flush?')
 const resumed=await ask('Go back to my betting example')
 assert.deepEqual(resumed.price.ledger,larger.price.ledger)
 const restored=await ask('Restore the original scenario')
 assert.deepEqual(restored.price.ledger,first.price.ledger)
 const live=await ask('Return to the live game')
 assert.equal(live.price.kind,'table')
 assert.equal(live.price.ledger.pot,15)
 assert.equal(live.price.ledger.call,10)
 assert.equal(live.tool.type,'restore')
})

test('Named betting · role aliases and natural amount variations use actual positions',async()=>{
 const ask=thread()
 assert.match((await ask('If I raise to thirty five, how much does the small blind need to call?')).text,/Theo.*35 − 5 = 30/)
 assert.match((await ask('And the big blind?')).text,/Jules.*35 − 10 = 25/)
 assert.match((await ask('How much would they each owe?')).text,/Maya 35.*Theo 30.*Jules 25/)
 assert.match((await ask('How much would I add?')).text,/you add 35/)
 const g=create({dealer:0,stacks:[500,500]})
 const headsUp=thread(view(g,0))
 const result=await headsUp('If I raise to 30, what will Maya owe?')
 assert.match(result.text,/With 5 already in.*add 25.*Maya.*another 20/)
 assert.equal(result.price.ledger.pot,40)
 assert.equal((await headsUp('What if only Maya calls?')).price.ledger.pot,60)
})

test('Named betting · simulated calls, folds and uncalled excess equal the actual engine',async()=>{
 for(const size of [20,47,135])for(const callers of [[],[1],[2],[3],[1,2],[2,3],[1,2,3]]){
  const g=create({dealer:1,stacks:[500,500,35,22]}),v=view(g,0),ask=thread(v)
  const first=await ask('If I raise to '+size+', how much can Jules call?')
  act(g,{type:'raise',to:size})
  const names=['You','Maya','Theo','Jules']
  assert.equal(first.price.ledger.call,legal({...g,actor:3}).call)
  const next=await ask(callers.length?'What if only '+callers.map(i=>names[i]).join(' and ')+' call?':'What if everyone folds?')
  while(g.actor>=0)act(g,{type:callers.includes(g.actor)?'call':'fold'})
  assert.equal(next.price.ledger.pot,g.pot,next.text)
  assert.deepEqual(next.price.ledger.bets,g.players.map(p=>p.bet))
 }
})

test('Named betting · earlier streets stay in pot, never reduce the next price',async()=>{
 const g=create({dealer:1})
 for(let i=0;i<3;i++)act(g,{type:'call'})
 act(g,{type:'check'});advance(g)
 act(g,{type:'check'});act(g,{type:'check'})
 const v=view(g,0),ask=thread(v)
 const r=await ask('If I bet 25 on the flop, how much does Theo need to call?')
 assert.equal(r.price.ledger.pot,65)
 assert.equal(r.price.ledger.call,25)
 assert.match(priceDiagram(r.price),/Earlier rounds.*40.*Theo.*25 − 0 = 25/)
 const end=await ask('What if only Theo calls?')
 assert.equal(end.price.ledger.pot,90)
})

test('Named betting · rejects malformed histories, impossible raises and stale seats',async()=>{
 const v=table(),ask=thread(v)
 const hidden=()=>{throw new Error('No cards should be read')}
 Object.defineProperty(v,'deck',{get:hidden})
 Object.defineProperty(v.players[3],'cards',{get:hidden})
 const line=await ask(question)
 assert.equal(line.price.kind,'seats')
 for(const alter of [
  p=>p.ledger.call=30,p=>p.ledger.pot=-10,p=>p.trail[0].moves[0].value=16,p=>p.focus=9,
  p=>p.base.players[2].name='<img>',p=>p.trail[0].paid[1]=-1,p=>p.trail[0].moves[0].seat='3',
  p=>p.trail[0].moves[0].type='deal',p=>p.trail[0].left[0]=Number.MAX_SAFE_INTEGER
 ]){
  const fake=structuredClone(line.price)
  alter(fake)
  assert.equal(verifyPrice(fake,v),false)
  assert.equal(priceDiagram(fake),'')
 }
 assert.equal(verifyPrice(line.price,view(create({dealer:0,stacks:[100,100]}),0)),false)
 assert.equal((await ask('What if I raise to 12?')).unclear,true)
 assert.equal((await ask('What if I raise to -38?')).unclear,true)
 assert.equal((await ask('What if I raise 42?')).unclear,true)
 assert.equal((await ask('What if I raise to 38.5?')).unclear,true)
 assert.equal((await ask('What about Nico?')).unclear,true)
 assert.equal((await ask('What about Jules?')).price.ledger.call,20)
})

test('Named betting · ambiguous player references preserve the last verified branch',async()=>{
 const ask=thread()
 const a=await ask(question)
 const b=await ask('What if Theo and Jules both call?')
 assert.equal(b.price.ledger.pot,90)
 const unclear=await ask('What if he only has 12 chips left?')
 assert.equal(unclear.unclear,true)
 assert.match(unclear.text,/which player/i)
 assert.deepEqual(unclear.price,b.price)
 assert.deepEqual((await ask('Undo that')).price.ledger,a.price.ledger)
 await ask('What is a suit?')
 const back=await ask('Go back to my betting example')
 assert.equal(back.price.ledger.pot,45)
 assert.match((await ask('And Maya?')).text,/Maya.*30/)
})

test('Named betting · an all-in raise below the minimum keeps the true engine threshold',async()=>{
 const g=create({dealer:1,stacks:[16,100,100,100]})
 const ask=thread(view(g,0))
 const result=await ask('If I raise to 16, what would Jules owe?')
 assert.equal(result.price.ledger.call,6)
 assert.equal(result.price.base.lastRaise,10)
 const invalid=await ask('If I raise to 15, what would Jules owe?')
 assert.equal(invalid.unclear,true)
 assert.match(invalid.text,/only available total is 16 all-in/)
})

test('Named betting · successive raises, alternative amounts and intervening legal limits',async()=>{
 const ask=thread()
 const two=await ask('If I raise to 35 then Theo raises to 60, how much would Jules need to call?')
 assert.match(two.text,/Theo raises to 60.*Jules.*50 to call/)
 assert.equal(two.price.ledger.pot,105)
 assert.match((await ask('How much more do I owe?')).text,/another 25/)
 const illegal=await ask('What if Theo raised to 59 instead?')
 assert.equal(illegal.unclear,true)
 assert.match(illegal.text,/minimum total is 60/)
 const comparison=await ask('Compare raise to 40 versus raise by 40 for Jules')
 assert.match(comparison.text,/bet 40.*Jules 30.*bet 50.*Jules 40/)
 assert.equal((await ask('Undo the change')).price.ledger.call,30)
})

test('Named betting · counterfactual and public current street have different sources',async()=>{
 const g=create({dealer:1})
 for(let i=0;i<3;i++)act(g,{type:'call'})
 act(g,{type:'check'});advance(g)
 act(g,{type:'bet',to:45});act(g,{type:'fold'})
 const ask=thread(view(g,0))
 const result=await ask('What do I owe now after Theo bet 45?')
 assert.equal(result.price.ledger.call,45)
 assert.equal(result.price.ledger.pot,85)
 assert.match((await ask('Can I count my preflop chips toward the call?')).text,/No.*45/)
 assert.match((await ask('What is the smallest legal raise after that bet?')).text,/minimum raise is to 90/)
})

test('Named betting · no inference from unidentified players or missing amounts',async()=>{
 const ask=thread()
 assert.equal((await ask('My friend raised at a different table. How much does the caller owe?')).unclear,true)
 assert.equal((await ask('My friend paid. What was her remaining stack?')).unclear,true)
 await ask(question)
 for(const q of ['What if Lin calls?', 'What if a third player calls?', 'What if another player folds?']){
  const r=await ask(q)
  assert.equal(r.unclear,true,q)
  assert.equal(r.price.ledger.pot,45)
 }
})

test('Anonymous all-ins · side pots, split eligibility and unmatched chips use engine totals',async()=>{
 const ask=thread()
 const main=await ask('Imagine four players all in for 12, 35, 44 and 71. How big is the main pot?')
 assert.match(main.text,/27 goes back.*main pot is 48.*Side pot 1 is 69.*Side pot 2 is 18/)
 assert.match((await ask('Can the short stack win all of it?')).text,/No.*only the main pot of 48 out of 135/)
 assert.equal((await ask('Back to the live pot')).price.ledger.pot,15)
 assert.equal((await ask('Three players go all in for 8 and 17. Main pot?')).unclear,true)
})

test('Anonymous call · correct an earlier payment and clarify the gap without importing seats',async()=>{
 const ask=thread()
 const first=await ask('Suppose I put 6 in already, facing 28 total. What does it cost to call?')
 assert.equal(first.price.ledger.call,22)
 assert.equal(first.price.ledger.pot,null)
 const corrected=await ask('Actually I paid 11 this round.')
 assert.equal(corrected.price.ledger.call,17)
 assert.match((await ask('Why subtract my contribution?')).text,/twice.*28 − 11 = 17/)
 assert.equal((await ask('Change the amount to match to 62 now.')).price.ledger.call,51)
})

test('Role references · identify the actual limper despite equal chip amounts; ask when ambiguous',async()=>{
 for(const size of [5,6]){
  const game=create({dealer:0,stacks:Array(size).fill(500),sb:3,bb:6})
  act(game,{type:'call'})
  act(game,{type:size===5?'fold':'call'})
  if(size===6)act(game,{type:'fold'})
  const v=view(game,0),ask=thread(v)
  const opened=await ask('If I go up to 28, how much more will the small blind need to call?')
  assert.match(opened.text,/Maya.*25 to call/)
  assert.doesNotMatch(JSON.stringify(opened),/roundActions/)
  const limper=await ask('And what about the limper?')
  if(size===6){
   assert.equal(limper.unclear,true)
   assert.match(limper.text,/which player/i)
   const first=await ask('I mean the first limper.')
   assert.match(first.text,/Jules.*22 to call/)
  }else{
   assert.match(limper.text,/Jules.*22 to call/)
   const only=await ask('How much in the pot if only the limper calls?')
   assert.equal(only.price.ledger.pot,65)
   assert.equal(only.price.ledger.closed,true)
   const change=await ask('Switch the caller to Maya.')
   assert.equal(change.price.ledger.pot,68)
   assert.equal((await ask('Drop the example. What is out there now?')).price.ledger.pot,15)
  }
 }
})

test('Role references · first and later raises differ, and a folded seat cannot call',async()=>{
 const game=create({dealer:4,stacks:[600,600,600,600,600],sb:7,bb:14})
 act(game,{type:'raise',to:33})
 act(game,{type:'raise',to:57})
 act(game,{type:'fold'})
 const v=view(game,0),ask=thread(v)
 const initial=await ask('What is the lowest I can raise?')
 assert.match(initial.text,/minimum raise is to 81.*24.*57/)
 const raised=await ask('If I take it to 102, what extra does Maya need to match?')
 assert.match(raised.text,/add 95 chips.*Maya.*88 to call/)
 assert.match((await ask('What about the first raiser?')).text,/Theo.*69 to call/)
 assert.match((await ask('And the second raiser?')).text,/Jules.*45 to call/)
 const fold=await ask('Nico tossed his hand. Could he call now?')
 assert.match(fold.text,/Nico has folded and cannot call/)
 const back=await ask('Skip that example. What would a flat call leave behind?')
 assert.match(back.text,/50.*543 chips left/)
})
