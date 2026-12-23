import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,act,advance} from '../dist/engine.js'
import {deck,evaluate} from '../dist/cards.js'
import {reply} from '../dist/converse.js'
import {describeDiagram} from '../dist/coach-diagram.js'

// Generate a real deal. Keep the requested visible cards in place while
// reversing every undisclosed slot to expose any accidental hidden reads.
function deal(hole,board=[],reverse=false){
 const order=Array(52),slots=[2,6,9,10,11,13,15]
 const visible=[...hole,...board]
 visible.forEach((card,i)=>{order[slots[i]]=card})
 const rest=deck().filter(c=>!visible.includes(c))
 if(reverse)rest.reverse()
 for(let i=0;i<order.length;i++)order[i]??=rest.shift()
 const g=create({dealer:1,order})
 while(g.board.length<board.length||g.actor!==0){
  if(g.actor===-1)advance(g)
  else act(g,{type:g.players[g.actor].bet===g.current?'check':'call'})
 }
 assert.deepEqual(g.players[0].cards,hole)
 assert.deepEqual(g.board,board)
 return g
}
function thread(g){
 const before=structuredClone(g)
 const history=[]
 return async text=>{
  const line=await reply({view:view(g,0),text,history})
  assert.deepEqual(g,before)
  if(line.visual)assert.ok(describeDiagram(line.visual),text)
  history.push({role:'user',text},{role:'assistant',...line})
  return line
 }
}

test('Phone questions about starting strength and a free river decision stay useful without a model',async()=>{
 const hole=['Qs','Qh'],board=['9d','4c','2h','7s','Kd']
 const strength=await thread(deal(hole))('How strong is my hand?')
 assert.match(strength.text,/2 starting pairs rank higher/i)
 assert.match(strength.text,/kings.*aces/i)
 const river=deal(hole,board)
 for(const prompt of ['What to so here?','What to do here?','What should I do here?']){
   const line=await thread(river)(prompt)
   assert.match(line.text,/queens/i)
   assert.match(line.text,/king/i)
   assert.match(line.text,/check.*free/i)
 }
})

test('Current category, earlier board and a name for the private cards come from distinct evidence',async()=>{
 const hole=['Jh','Jd'],board=['Jc','7h','2s','2d','Js']
 const ask=thread(deal(hole,board))
 for(const [text,n] of [['Read my final hand',5],['What did I have on the flop?',3],['What hand did that two of diamonds give me?',4]]){
  const line=await ask(text)
  const hand=evaluate([...hole,...board.slice(0,n)])
  assert.equal(line.tableSubject,true)
  assert.ok(line.text.toLowerCase().includes(hand.name.toLowerCase()),line.text)
  assert.deepEqual(line.visual.rows.at(-1).cards,hand.best)
 }
 const holeReply=await ask('I thought I had aces. Which cards are mine?')
 assert.deepEqual(holeReply.visual.rows[0].cards,hole)
 const rule=await ask('What are my private cards for?')
 assert.match(rule.text,/best five.*both, one, or neither/)
 assert.match((await ask('Do I have four of a kind?')).text,/Yes.*four of a kind/i)
})

test('Unexposed cards and public blind facts are distinct. Hypotheticals stay separate from the deal',async()=>{
 const hole=['Ks','Qd'],board=['2s','Jc','9h']
 const lines=[]
 for(const reversed of [false,true]){
  const ask=thread(deal(hole,board,reversed))
  const answers=[]
  for(const s of ['With Qd Ks what did I make on this board?','How many more shared cards are left?', 'What if the turn is Th?', 'And the river is 5d?', 'Back to the actual flop, do we know the river yet?', 'What is my actual hand?'])answers.push(await ask(s))
  assert.match(answers[0].text,/king high/i)
  assert.match(answers[1].text,/Two shared cards remain/)
  assert.match(answers[2].text,/straight/i)
  assert.match(answers[3].text,/straight/i)
  assert.match(answers[4].text,/hidden|unknown/)
  assert.deepEqual(answers[5].visual.rows[0].cards,evaluate([...hole,...board]).best)
  assert.doesNotMatch(answers[5].text,/straight/i)
  lines.push(answers)
 }
 assert.deepEqual(lines[0],lines[1])
 const ask=thread(deal(hole))
 const statement=await ask('Can you tell if Theo has a pair from posting 5 chips?')
 assert.match(statement.text,/Theo posted 5.*small blind.*position.*hidden/)
 assert.match((await ask('Just show me one of those cards?')).text,/hidden/)
 assert.match((await ask('Can opponents get the same exact cards as me?')).text,/one copy/)
})

test('A four-suit-symbol draw distinguishes one card, two cards, a made hand and the chance to win',async()=>{
 for(const suit of 'cdhs'){
  const other=suit==='s'?'d':'s'
  const hole=['A'+suit,'7'+suit],board=['3'+suit,'T'+suit,'9'+other]
  const ask=thread(deal(hole,board))
  const first=await ask('How many outs for a flush do I have with '+hole.join(' ')+' here?')
  assert.match(first.text,/9 of 47.*19\.1%/)
  assert.equal(first.visual.rows[0].highlight.length,4)
  assert.equal(evaluate(first.visual.rows[1].cards).rank,5)
  const next=await ask('What about just the next card?')
  assert.match(next.text,/9 of 47.*19\.1%/)
  assert.notEqual(first.text,next.text)
  const both=await ask('What if I see the turn and river?')
  assert.match(both.text,/378 of 1081.*35%/)
  assert.match((await ask('Would a flush guarantee a win?')).text,/No.*higher flush/)
  assert.match((await ask('Have I got a flush already?')).text,/No.*(?:4|four|five)/i)
  const one=thread(deal(hole,[...board,'J'+other]))
  assert.match((await one('What are my chances of making a flush here?')).text,/9 of 46.*19\.6%/)
 }
})

test('A complete one-suit proposal changes the example. A pending single-card edit remains an edit',async()=>{
 for(const suit of ['clubs','hearts','spades','diamonds']){
  const ask=thread(deal(['9s','9h']))
  await ask('Three hearts and two diamonds. Is this a flush?')
  const five=await ask('Five '+suit+' then?')
  assert.equal(five.counts.flush,true)
  assert.deepEqual(five.counts.slots,Array(5).fill(suit[0]))
  const order=await ask('Does their order matter for a regular flush?')
  assert.match(order.text,/any order.*straight flush/)
  assert.deepEqual(order.counts,five.counts)
  const invalid=await ask('Eight '+suit+' instead?')
  assert.ok(invalid.unclear)
  assert.deepEqual(invalid.counts,five.counts)
 }
 const ask=thread(deal(['5s','3d']))
 const first=await ask('I have four spades and one heart. Is it a flush?')
 const pending=await ask('Change one heart.')
 assert.ok(pending.unclear)
 const outcome=await ask('A spade.')
 assert.equal(outcome.counts.total,first.counts.total)
 assert.equal(outcome.counts.flush,true)
})

test('An external hand, past performance and unknown references cannot borrow this table',async()=>{
 const ask=thread(deal(['Ts','9h'],['Jh','8d','2h']))
 const draw=await ask('In another hand at home I had a draw. How many outs?')
 assert.ok(draw.unclear)
 assert.match(draw.text,/private cards.*shared cards/)
 assert.doesNotMatch(draw.text,/47|46|[0-9]%/)
 const past=await ask('Was my kicker better yesterday?')
 assert.ok(past.unclear)
 assert.match(past.text,/which.*private cards.*kicker/i)
 assert.doesNotMatch(past.text,/missed exercise/i)
 const orphan=await thread(deal(['Qc','7c']))('Could you swap this one with that one?')
 assert.ok(orphan.unclear)
 assert.match(orphan.text,/ranks and suits/)
})

test('Correct common poker-night misconceptions explicitly',async()=>{
 const ask=thread(deal(['5s','3h']))
 assert.match((await ask('What is a rainbow flop?')).text,/three different suits/)
 const pairs=await ask('Does three pair beat trips?')
 assert.match(pairs.text,/two highest pairs.*loses to three of a kind/i)
 assert.equal(pairs.visual.rows[0].dim.length,2)
 assert.match((await ask('If I go all in will I always win?')).text,/No.*lose/)
 assert.match((await ask('Does a call increase the bet for everyone?')).text,/No.*without raising/)
})

test('A flush draw exists before the flush. The river can close the opportunity altogether',async()=>{
 const hole=['Ac','3c'],board=['5c','6c','Td']
 const ask=thread(deal(hole,board))
 const draw=await ask('Do I have a flush draw?')
 assert.match(draw.text,/Yes.*Four clubs.*flush draw/)
 assert.equal(draw.visual.rows[0].highlight.length,4)
 assert.match((await ask('What are my chances on the next card?')).text,/9 of 47.*19\.1%/)
 assert.match((await ask('Is this already a flush though?')).text,/No.*4 clubs/)
 const miss=thread(deal(hole,[...board,'9d','Jd']))
 assert.match((await miss('Do I have a flush draw?')).text,/no more cards/i)
 const hit=thread(deal(hole,[...board,'9c']))
 assert.match((await hit('Do I have a flush draw?')).text,/already.*complete/i)
})

test('Resolve actual kickers only inside the best five and distinguish two ranks from two colours',async()=>{
 const ask=thread(deal(['Kc','Ks'],['Kd','8h','4s','2d','5h']))
 const answer=await ask('What are my kickers?')
 assert.match(answer.text,/8♥, 5♥/)
 assert.deepEqual(answer.visual.rows[0].highlight,[3,4])
 assert.doesNotMatch(answer.text,/4♠|2♦/)
 const three=await ask('Can three pairs beat one pair?')
 assert.match(three.text,/two pair beats one pair/i)
 const colors=await ask('Is my red king better than his black queen?')
 assert.match(colors.text,/king high/i)
 assert.deepEqual(colors.visual.rows[0].cards,['Kh','Qs'])
})
