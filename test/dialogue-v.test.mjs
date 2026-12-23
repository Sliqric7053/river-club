// Independent conversational acceptance set. Every check exercises the real
// guide. To test a prior checkout, set RC_DIALOGUE_DIST to its absolute dist path.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const root=process.env.RC_DIALOGUE_DIST ? pathToFileURL(process.env.RC_DIALOGUE_DIST+'/') : new URL('../dist/',import.meta.url)
const load=name=>import(new URL(name+'.js',root))
const {reply,checkedTool}=await load('converse')
const {initMemory,note}=await load('memory')
const {exercise}=await load('course')
const {liveSkill}=await load('learning')
const {create,view,act,advance,legal}=await load('engine')
const {evaluate,improvements}=await load('cards')
const {publicShowdown}=await load('showdown').catch(err=>{
  if(process.env.RC_DIALOGUE_DIST && err.code==='ERR_MODULE_NOT_FOUND')return {publicShowdown:()=>null}
  throw err
})
const {diagram}=await load('coach-diagram').catch(err=>{
  if(process.env.RC_DIALOGUE_DIST && err.code==='ERR_MODULE_NOT_FOUND')return {diagram:()=>''}
  throw err
})
const now=new Date(2026,11,14,12).getTime()
const includes=(...patterns)=>({text})=>{for(const r of patterns)assert.match(text,r)}
const tool=(type,props={})=>r=>{
  assert.equal(r.tool?.type,type)
  for(const [k,v] of Object.entries(props))assert.equal(r.tool?.[k],v)
}
const and=(...checks)=>(...args)=>checks.forEach(check=>check(...args))
const expectRows=r=>{
  assert.ok(r.visual?.rows?.length>=2,'Two example rows needed')
  for(const row of r.visual.rows.slice(0,2))assert.equal(row.cards.length,5,'A complete hand is five cards')
}
const sameCards=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort())
const fiveFlush=includes(/flush/i,/suit|symbol|shape/i,/five|5/i)
const negative=/\bno\b|not (?:necessarily|enough|a flush|always|by)|can[’']?t|isn[’']?t|doesn[’']?t|won[’']?t|never|cannot|different suits|don[’']?t|fails?|only four/i
const mixed=and(fiveFlush,includes(negative),r=>{
  expectRows(r)
  const [a,b]=r.visual.rows
  assert.equal(evaluate(a.cards).rank,0)
  assert.equal(evaluate(b.cards).rank,5)
  const diff=a.cards.map((v,i)=>v!==b.cards[i]?i:-1).filter(i=>i>=0)
  assert.equal(diff.length,1)
  assert.equal(a.cards[diff[0]][0], b.cards[diff[0]][0])
  for(const row of [a,b])assert.deepEqual(row.highlight,diff)
})

let sequence=0
// An array of prompts is one independently asserted conversation, with all
// earlier replies coming from this same production code. No transcript fixtures.
function probe(group,questions,verify,context={}){
  const prompts=Array.isArray(questions)?questions:[questions]
  const number=++sequence
  test('V5 '+number+' · '+group+' · '+prompts.join(' → '),async()=>{
    const ctx={m:initMemory(),now,...(typeof context==='function'?context():context)}
    ctx.key=ctx.q?.key||(ctx.view?liveSkill(ctx.view):undefined)
    const history=[],outputs=[]
    const before=JSON.stringify(ctx)
    for(const text of prompts){
      const result=await reply({...ctx,text,history,ai:false})
      assert.equal(result?.source,'guide')
      assert.equal(typeof result.text,'string')
      assert.ok(result.text.length)
      assert.doesNotMatch(result.text,/\b(?:undefined|NaN|Infinity)\b/)
      if(result.tool)assert.deepEqual(result.tool,checkedTool(result.tool))
      if(result.visual){
        const html=diagram(result.visual)
        const buttons=(html.match(/data-do="talk:card/g)||[]).length
        const n=result.visual.rows.reduce((total,row)=>total+row.cards.length,0)
        assert.ok(n>0&&buttons===n,'Every illustrated card must be inspectable')
      }
      outputs.push(result)
      history.push({role:'user',text},{role:'assistant',...result})
    }
    assert.equal(JSON.stringify(ctx),before,'An explanation must not change progress or play')
    try{verify(outputs.at(-1),outputs,ctx)}catch(err){
      throw Error('Case '+number+' | '+outputs.at(-1).text+' | '+JSON.stringify(outputs.at(-1).tool)+' | '+err.message,{cause:err})
    }
  })
}
function batch(group,entries,context={}){
  for(const [text,check,...rest] of entries)probe(group,text,typeof check==='function'?check:includes(check,...rest),context)
}
const red='Would five red cards count as a flush if some are hearts and some are diamonds?'
probe('reported failure',red,and(mixed,includes(/heart|♥/i,/diamond|♦/i),r=>{
  assert.deepEqual(r.visual.rows.slice(0,2).map(row=>row.cards),[
    ['2h','5h','7d','Jh','Kh'],['2h','5h','7h','Jh','Kh']
  ])
}))
for(const prompt of [
  'Are all red cards a flush?',
  'I have 3 hearts and 2 diamonds, is that a flush?',
  'all the same color = flush right?',
  'red means flush, yh?',
  '5 red cards... is it a flsuh?',
  'is a fluhs just five of one colour?',
  'Hearts plus diamonds make a flush, yeah?',
  'A flush is about colour, not suit. Right?'
])probe('colour is insufficient',prompt,mixed)
for(const prompt of [
  'Can clubs and spades count as a flush because both are black?',
  'Does five black cards mean a flush?',
  '4 clubs + 1 spade. flush?'
])probe('black suits',prompt,and(mixed,includes(/clubs?|♣/i,/spades?|♠/i),r=>{
  assert.ok(r.visual.rows.every(row=>row.cards.every(c=>'sc'.includes(c[1]))))
}))
batch('same rank, same suit, different questions',[
  ['Are hearts and diamonds the same suit?',/heart|♥/i,/diamond|♦/i,/different|two (?:different )?suits|separate/i],
  ['Are spades stronger than hearts?',/equal|no suit|none|never|same (?:value|strength)|suits (do not|don.t)|no\b/i,/suit/i],
  ['Does a pair need the same colour?',/rank|number/i,/same|match/i,/suit|colou?r|symbol|shape/i],
  ['What’s a pair?',/rank|number/i,/two|2\b/i],
  ['Is a flush the same as a straight?',/suit|symbol/i,/consecutive|run|order|row|gaps/i],
  ['What is the difference between rank and suit?',/number|letter/i,/shape|symbol/i]
])
const low=/low|as (?:a )?one|below|start|smallest|five.high/i
const wheel=/A.{0,3}2.{0,3}3.{0,3}4.{0,3}5|ace.{0,8}two.*five|five.high|smallest straight/i
const noWrap=includes(negative,/wrap|connect|join|middle|between|bridge|king|K.{0,3}A.{0,3}2/i)
batch('ace boundary',[
  ['Is an ace always the highest card?',low,wheel],
  ['Can I make a straight with an ace, two, three, four and five?',wheel,low,/straight|run/i],
  ['A2345 is that legit?',wheel,low],
  ['does A-2-3-4-5 count?',wheel,low],
  ['What’s a wheel?',wheel,low],
  ['Can a straight wrap around from king to ace to two?',noWrap],
  ['Q K A 2 3 straight?',noWrap],
  ['K-A-2-3-4 counts as a straight, right?',noWrap],
  ['Can the ace sit in the middle of a straight?',noWrap],
  ['ten jack queen king ace, can that be a straight?',/high|top|end|highest/i,/straight|run/i],
  ['What does consecutive mean?',/gap|next|one (step|after)|follow/i,/5|6|7|8|9|10/],
  ['What makes a striaght?',/five|5/i,/consecutive|run|gaps|in a row/i],
  ['wats a flsh?',fiveFlush]
])

const chooseFive=includes(/five|5/i,/neither|none|zero|no private|both.*one|one.*both|0\b|shared cards alone/i)
const split=includes(/split|share|divide/i,/pot|chips/i)
const foldWin=includes(/fold|give up|quit/i,/everyone|other|all|rivals|opponents/i,/win|collect/i)
const callCheck=includes(/check/i,/call/i,/free|nothing|without|zero|no bet|don.t pay/i,/match|pay|price|cost|gap/i)
const uncertainty=includes(/result|outcome|win|won|luck|lose|lost/i,/knew|time|then|known|visible|information|before|couldn.t|didn.t|unknown|evidence|average/i)
batch('rules and misconceptions',[
  ['Do I have to use both of my cards?',chooseFive],
  ['Can I play just the board?',/all five|five shared|shared.{0,8}alone|neither/i,/private|own|hole/i],
  ['Do my hole cards have to count?',chooseFive],
  ['What happens if everyone has the same five cards?',split],
  ['We have identical best five. Who wins?',split],
  ['Can a sixth card break a tie?',/sixth|6th/i,/never|cannot|can.t|no\b|only|doesn.t/i],
  ['Can I win without showing my cards?',foldWin],
  ['What if everyone else folds?',foldWin],
  ['What’s the difference between calling and checking?',callCheck],
  ['check vs call?',callCheck],
  ['Is checking the same thing as calling?',callCheck],
  ['Why did you recommend folding when I would have won?',uncertainty],
  ['I won so I played it right?',uncertainty],
  ['Does losing the hand mean my decision was wrong?',uncertainty],
  ['Does a flush beat a straight?',/flush/i,/straight/i,/beats|higher|above|stronger|wins|out(rank|weigh)/i],
  ['What’s better, four of a kind or a straight flush?',/straight flush/i,/four of a kind|quads/i,/beats|higher|above|stronger|wins|outrank/i],
  ['I’m mixing up straights and flushes',/suit|symbol/i,/consecutive|run|order|row|gaps/i],
  ['What does a full house look like?',/three|3/i,/pair/i]
])

batch('beginner words',[
  ['What’s the letter or number called, the rank?',/number|letter/i,/value|high|order/i],
  ['What does suit mean in poker?',/shape|symbol/i,/hearts?|♥/i,/diamond|♦/i],
  ['I keep hearing pocket pair, what’s that?',/same rank|matching rank/i,/two|both/i],
  ['Who gets to use community cards?',/everyone|anyone|all players/i,/middle|shared|face up/i],
  ['Define preflop',/first|before/i,/private|shared|betting/i],
  ['What is the flop?',/three|3/i,/shared|community/i],
  ['What does the turn mean?',/fourth|4th/i,/shared|community/i],
  ['What’s the river in poker?',/fifth|5th|final/i,/shared|last|cards/i],
  ['What’s a showdown?',/compare/i,/five|5/i],
  ['Explain a kicker',/extra|remaining|other card/i,/tie|match/i],
  ['What’s position?',/act|action|turn/i,/late|after|when/i],
  ['What’s the dealer button for?',/marker|moves|clockwise/i,/who|first|last/i],
  ['Small blind means what?',/smaller/i,/forced|bet/i],
  ['What is the big blind?',/larger|bigger/i,/forced|bet/i],
  ['What’s the pot?',/chips/i,/put in|winner|collect/i],
  ['Define call',/match/i,/difference|price|cost|adding|bet/i],
  ['How does a check work?',/pass|stay|free/i,/no bet|nothing|without|pay/i],
  ['What does fold mean?',/leave|give up|quit/i,/pot|hand/i],
  ['What does it mean to raise?',/increase|bigger|price/i,/match|total/i],
  ['Define all-in',/last|whole|all your|remaining/i,/chips|stack/i],
  ['What are pot odds?',/call|cost/i,/pot|share/i,/25%|break even/i],
  ['What does equity mean?',/share/i,/pot|tie/i],
  ['What’s a dirty out?',/improve/i,/rival|behind|ahead|lose/i],
  ['What’s a bluff?',/bet|raise/i,/fold/i],
  ['What’s the point of a side pot?',/separate|extra/i,/only|others/i],
  ['A royal flush means what?',/10|ten/i,/suit|symbol/i,/highest|strongest/i],
  ['What’s an overpair?',/private|hole/i,/high|above/i],
  ['What does a flush draw mean?',/four|4/i,/nine|9/i,/suit|symbol/i],
  ['What do people mean by sunk cost?',/already|earlier/i,/call|worth|back/i],
  ['Does this table charge a rake?',/fee/i,/no |none|doesn.t/i]
])
const lostOrder='Ah 8c Qc 9s 4s Kd 8h 2s 5h 3d 5d Jc'
const twoPairOrder='Qs 8c Qc 9s 4s Kd 8h 8s 5h 3d 5d Jc'
const splitOrder='Ah 8c Qc 9s 4s Kd Td Jd 5h Qd 5d Ad'
function deal(until='flop',order=lostOrder){
  const g=create({stacks:[600,600],dealer:1,order:order.split(' ')})
  while(g.street!==until){
    if(g.actor>=0)act(g,{type:legal(g).check?'check':'call'})
    else advance(g)
  }
  return g
}
const live=()=>({view:view(deal(),0)})
const owed=()=>{
  const g=deal('preflop')
  act(g,{type:'raise',to:35})
  assert.equal(legal(g).call,25)
  return {view:view(g,0)}
}
const unseen=includes(/hidden|can.t (?:see|know)|unknown|private|don.t know|not (?:shown|visible)/i)
const hand=includes(/ace.high|A.{1,2}high/i,/A♥|ace of hearts/i,/Q♣|queen of clubs/i)
const price=includes(/\b25\b/,/cost|pay|call|match|more|owe/i)
const free=includes(/check/i,/free|nothing|zero|no bet|0\b|without/i)
const clarify=includes(/\?/)
batch('live deal',[
  ['What do I have?',hand],
  ['What am I holding?',hand],
  ['Which cards actually count?',r=>{
    if(r.visual?.rows?.length)sameCards(r.visual.rows[0].cards,'Ah Qc Kd 8h 2s'.split(' '))
    else includes(/ace.high/i,/five|A♥|Q♣/i)(r)
  }],
  ['What could beat me?',unseen],
  ['What about her hand?',unseen],
  ['Do you know their cards?',unseen],
  ['What should I consider?',free],
  ['Can I check here?',free],
  ['How much to stay in?',free],
  ['What are my outs?',(r,_,ctx)=>{
    const seen=[...ctx.view.players[0].cards,...ctx.view.board]
    const {outs,next}=improvements(seen)
    includes(new RegExp(String(outs.length)),/47/,new RegExp((next*100).toFixed(1)+'%'),/win/i)(r)
  }],
  ['What happens if the next card is a king?',and(tool('study',{rank:'K'}),includes(/king|K♠/i,/pair/i),r=>{
    assert.doesNotMatch(r.text,/K♦/)
    for(const card of ['K♠','K♣','K♥'])assert.ok(r.text.includes(card))
  })],
  [['What if the next card is a king?','How about queen?'],and(tool('study',{rank:'Q'}),includes(/pair/i,/queen/i))],
  [['What if the next card is a king?','Restore the table.'],tool('restore')],
  [['What do I have?','What about her hand?','Show me that again.'],and(unseen,tool('study',{page:1}))],
  [['What about his hand?','Now what do I have?'],hand],
  ['What if the next card is different?',clarify]
],live)
batch('live price',[
  ['Why can’t I check?',and(price,includes(/check|match/i))],
  ['Why is checking not allowed here?',price],
  ['How much to call?',and(price,includes(/\b45\b/))],
  ['What are my pot odds here?',and(price,includes(/35\.7%/,/\b70\b/))],
  ['What should I consider?',price],
  ['Should I fold?',and(price,includes(/fold/i))],
  ['Why would I call here?',price],
  ['I called because I already put chips in',/earlier|already|extra|new|cost|price/i,/25|sunk|back/i]
],owed)

const firstCard=includes(/suit|symbol|shape/i,/card|heart|♥|rank/i)
batch('ask for control',[
  ['I don’t understand any of this. Can we start again?',and(firstCard,tool('practice',{key:'suit'}))],
  ['Teach me poker from the beginning.',and(firstCard,tool('practice',{key:'suit'}))],
  ['Can you explain it like I’ve never seen playing cards before?',firstCard],
  ['Give me 5 minutes of practice',tool('plan',{minutes:5})],
  ['I want to play a poker night without help',tool('night')],
  ['Could you give me less guidance?',tool('guidance',{value:'less'})],
  ['More guidance please',tool('guidance',{value:'more'})],
  ['Replay my last decision',tool('replay')],
  ['Test whether I understand pot odds',tool('practice',{key:'odds'})],
  ['Quiz me on pairs',tool('practice',{key:'pair'})],
  ['Recreate my biggest mistake from yesterday.',/no |none|don.t have/i,/record|yesterday|period/i],
  ['Am I improving?',/more|need|enough/i,/attempt|practice|example|evidence/i]
])
batch('ambiguity',[
  ['Is it?',clarify],
  ['What did you mean by that?',clarify],
  ['What about this one then?',clarify],
  ['Which one is better?',clarify],
  ['Who will win exactly?',/\?|can.t|don.t know|can.not|unknown|depends|uncertain|no current|no (?:deal|hand)|missing|need/i],
  ['What’s my opponent hiding?',/\?|can.t|don.t know|can.not|unknown|hidden|no (?:deal|hand)|need/i],
  ['What is a glombat?',clarify]
])
batch('context',[
  [['What is a flush?','Why?'],/suit|shape|symbol|heart/i],
  [['What is a flush?','What did you mean by that?'],/suit|shape|symbol|heart/i],
  [['What is a straight?','Can you explain it like I’ve never seen playing cards before?'],/run|rank|numbers?|order|consecutive|gap/i],
  [['What is a flush?','Show me.'],r=>{
    if(r.visual?.rows?.length)assert.ok(r.visual.rows.some(row=>evaluate(row.cards).rank===5))
    else tool('demo',{key:'flush'})(r)
  }],
  [[red,'Test me on this later.'],tool('later',{key:'flush'})],
  [['What’s a kicker?','Test me on this later'],tool('later',{key:'kicker'})],
  [['What’s a flush?','What’s a straight?','Test me on this later.'],tool('later',{key:'straight'})],
  [['What is a flush?','Let me try without help'],tool('practice',{key:'flush',independent:true})],
  [['What is a flush?','Explain that differently.'],(r,answers)=>{
    assert.notEqual(r.text,answers[0].text)
    includes(/suit|shape|symbol|heart/i)(r)
  }],
  [['What is a straight?','Give me another example.'],(r,answers)=>{
    assert.equal(r.key,'straight')
    assert.ok(r.visual?.rows?.length||r.tool)
    assert.notDeepEqual([r.visual,r.tool],[answers[0].visual,answers[0].tool])
  }],
  [['What is a straight flush?','What is the difference between calling and checking?'],callCheck],
  [['How do I make a flush?','Is an ace always the highest card?'],wheel,low],
  [['What is a straight?','What is a flush?','Are clubs and spades enough for a flush?'],mixed],
  [['What does fold mean?','What does position mean?'],/act|action/i,/after|later|before/i],
  [['What’s a flush?','What’s the difference between a flush and a straight?','Show me both.'],tool('demo',{key:'order',index:1})]
])

const finished=(order=lostOrder)=>()=>{
  const g=deal('done',order)
  return {view:view(g,0),showdown:publicShowdown(g)}
}
const loss='Why did I lose?'
const ace='But I had an ace.'
const replace='What if it was a king instead?'
const matchHands=(order)=>(r)=>{
  expectRows(r)
  const {result}=deal('done',order)
  for(const [i,hand] of result.evaluations.entries())sameCards(r.visual.rows[i].cards,hand.best)
}
const beat=includes(/win|won|beats?|los(?:e|t)|higher|stronger/i,/pair/i)
const swapped=and(matchHands(lostOrder.replace('Ah','Kh')),includes(/win|won|ahead/i,/hypothetical|if |would|instead/i,/king|K♥/i))
batch('public showdown',[
  [loss,and(matchHands(lostOrder),beat)],
  [[loss,ace],and(includes(/ace|A♥/i),beat)],
  [[loss,ace,replace],swapped],
  [[loss,ace,replace,'I still don’t get it.'],(r,answers)=>{
    assert.notEqual(r.text,answers[2].text)
    includes(/lit |pair|king|K♥|eight|higher|card|row|two /i)(r)
    matchHands(lostOrder.replace('Ah','Kh'))(r)
  }],
  [[loss,ace,replace,'Show me that again.'],matchHands(lostOrder.replace('Ah','Kh'))],
  ['Which cards actually count?',matchHands(lostOrder)],
  ['What if the river was different?',and(expectRows,includes(/river/i,/43\b/,/6 wins?/i,/37 (?:loss|lose)/i))],
  ['Could I have won?',and(expectRows,includes(/river|different|if |would/i,/win/i))],
  ['What if the river was the ace of hearts?',and(clarify,includes(/already|same|duplicate|available|seen|showing|use/i))],
  ['How did my hand develop across the betting rounds?',(r)=>{
    includes(/flop/i,/turn/i,/river/i)(r)
    const g=deal('done')
    assert.equal(r.visual.rows.length,3)
    for(const [i,row] of r.visual.rows.entries()){
      sameCards(row.cards,evaluate([...g.players[0].cards,...g.board.slice(0,i+3)]).best)
    }
  }]
],finished())
probe('public showdown','Why did my two pairs lose?',and(matchHands(twoPairOrder),includes(/three|trips/i,/two pair/i)),finished(twoPairOrder))
probe('public showdown','Why did we split the pot?',and(matchHands(splitOrder),split),finished(splitOrder))
probe('missing result',loss,includes(/need|don.t|cannot|can.t|no |missing/i,/hand|cards|showdown/i))
probe('missing result','Why did my two pairs lose?',includes(/need|don.t|cannot|can.t|no |missing/i,/pair|three|cards|showdown/i))
probe('folded player',loss,r=>{
  includes(/fold/i)(r)
  assert.doesNotMatch(JSON.stringify(r),/8♣|9♠|8c|9s|eight of clubs|nine of spades/i)
},()=>{
  const g=deal('flop')
  act(g,{type:'fold'})
  advance(g)
  return {view:view(g,0),showdown:publicShowdown(g)}
})

const lesson=(key,phase='guided',index=0)=>()=>({q:exercise(key,index),phase})
const noTap=r=>{
  assert.doesNotMatch(r.text,/\b(tap|select|click|choose|drag|answer below|pick)\b/i)
  includes(/symbol|shape|suit|heart|♥/i)(r)
}
probe('demo vs exercise','What do I do here?',noTap,lesson('suit','demo'))
probe('demo vs exercise','Why are you showing me these cards?',noTap,lesson('suit','intro'))
probe('demo vs exercise','How do I answer?',includes(/tap|choose|pick|select|match/i,/shape|symbol|suit|card/i,/below|choice|option|answer|button/i),lesson('suit'))
probe('demo vs exercise','What is the first card?',includes(/nine|9/i,/heart|♥/i),lesson('suit','demo'))
probe('demo vs exercise','Give me a hint',tool('hint'),lesson('straight'))
probe('demo vs exercise','Why?',(r,_,ctx)=>{
  assert.ok(r.text.includes(ctx.q.why))
  assert.ok(r.text.includes(ctx.q.wrong[ctx.selected[0]]))
},()=>{
  const q=exercise('order',1)
  return {q,selected:[1-q.answer[0]],answered:true,phase:'feedback'}
})
probe('misconception inside another lesson',red,mixed,lesson('suit'))
probe('history recall','Recreate my biggest mistake from yesterday.',tool('practice',{key:'suit',index:9}),()=>{
  const m=initMemory()
  note(m,'suit',{kind:'intro'},now-2*86400000)
  note(m,'suit',{kind:'attempt',variation:9,correct:false,confidence:'high',misconception:'colour'},now-86400000)
  return {m}
})

// Probes composed independently after defining the first 160 cases. The public
// context intentionally contains a live wager even for unrelated questions.
const teachingFlush=includes(/flush/i,/suit|symbol|shape|heart/i)
const checkForFree=includes(/check|pass for free/i,/cannot|can.t|unavailable|isn.t|not allowed|only when/i,/call|match/i,/difference|gap|price|25|cost|pay/i)
batch('additional cross-topic probes',[
  ['Do they count as a flush if the cards are red but not all hearts?',and(teachingFlush,includes(negative),r=>assert.doesNotMatch(r.text,/^yes\b/i))],
  ['Is 2♥ 5♥ 7♦ J♥ K♥ a flush?',and(teachingFlush,includes(/^no\b/i,/four|4/i))],
  ['I have 5h 6h 7d 8h 9h. Is this a flush?',/^no\b/i,/straight/i,/four|4/i],
  ['Would 10h Jh Qh Kh Ah be a normal flush?',/royal flush/i,/suit|symbol|heart|♥/i],
  ['Does Ah Ah 5c 6h 7d make a pair?',/duplicate|twice|only once|same card/i,/\?/],
  ['What makes A 2 3 4 5 different from J Q K A 2?',wheel,/wrap|cannot|can.t|illegal|not a|invalid|connect|gap|bridge/i],
  ['Can an A connect a king and a 2?',noWrap],
  ['Spades vs clubs. Which wins?',/suit|club|spade/i,/equal|neither|no suit|none|never|same (?:value|strength)|suits (do not|don.t)/i],
  ['Could a one pair beat a full house?',/full house .{0,16}(?:stronger|wins|higher|above|beats|outranks|ahead)/i,/pair/i],
  ['What is the difference between a flush and a straight flush?',r=>{
    includes(/straight flush/i,/suit|symbol/i,/consecutive|run|order|row|gaps/i)(r)
    assert.doesNotMatch(r.text,/quads|four of a kind/i)
  }],
  ['Can I pass for free when someone has bet?',checkForFree],
  ['Can you tell me what ace high means?',/ace|A\b/i,/unpaired|no pair|nothing|highest card|high card|without a pair|no stronger|no better/i],
  [['Tell me what a check is.','And the other one?'],clarify],
  ['Why is there a little D next to her name?',/dealer/i,/marker|button|\bD\b/i],
  ['No don’t quiz me now. What’s a blind?',r=>{
    assert.notEqual(r.tool?.type,'practice')
    includes(/bet|chips/i,/start|forced|must/i)(r)
  }],
  [['What is a flush?','They are all hearts.','Does it matter if one is a diamond?'],and(teachingFlush,includes(/diamond|♦/i,/heart|♥/i,/four|five|4|5/i))],
  ['I lost my train of thought. What’s a blind?',/bet|chips/i,/start|forced|must/i],
  ['Help me decide if it’s worth staying.',price],
  ['Where did 25 come from?',and(price,includes(/10\b|35\b|gap|difference|round|already/i))],
  ['What if the next card is a queen?',/first three|flop/i,/together|order|preflop|three/i]
],owed)

// Generated sweeps are deliberately separate from the natural-language score.
// The same phrasing is used with many inputs to catch rule-boundary errors.
test('Rule boundary · count each named suit before deciding whether five match',async()=>{
  const suits=['hearts','diamonds','spades','clubs']
  const phrase=(n,suit)=>n+' '+(n===1?suit.slice(0,-1):suit)
  let checked=0
  for(let n=5;n<=7;n++)for(const suit of suits)for(const other of suits.filter(x=>x!==suit)){
    for(let i=1;i<n;i++){
      const text='I have '+phrase(i,suit)+' and '+phrase(n-i,other)+'. Is that a flush?'
      const r=await reply({text,ai:false})
      assert.match(r.text,Math.max(i,n-i)>=5?/^yes\b/i:/^no\b/i,text+' → '+r.text)
      checked++
    }
  }
  assert.equal(checked,180)
})
test('Rule boundary · all ordered comparisons between distinct rows of the ranking guide',async()=>{
  const {hierarchy}=await load('reference')
  const {compare}=await load('cards')
  let checked=0
  for(const a of hierarchy)for(const b of hierarchy)if(a!==b){
    const text='Does '+a.name+' beat '+b.name+'?'
    const result=await reply({text,ai:false})
    const [win,lose]=compare(evaluate(a.cards),evaluate(b.cards))>0?[a,b]:[b,a]
    const line=result.text.toLowerCase()
    assert.ok(line.includes(win.name.toLowerCase()+' beats '+lose.name.toLowerCase()),text+' → '+line)
    checked++
  }
  assert.equal(checked,90)
})
test('Rule boundary · every exact hand in both directions and with ten spelled as 10',async()=>{
  const {hierarchy}=await load('reference')
  for(const hand of hierarchy){
    for(const cards of [hand.cards,hand.cards.slice().reverse(),hand.cards.map(c=>c.replace('T','10'))]){
      const text='Is '+cards.join(' ')+' a '+hand.name+'?'
      const result=await reply({text,ai:false})
      assert.match(result.text,/^yes\b/i,text+' → '+result.text)
    }
  }
  const royal=await reply({text:'Ah Kh Qh Jh 10h is this a straight flush?',ai:false})
  assert.match(royal.text,/^yes\b/i)
  assert.match(royal.text,/royal/i)
})
test('Rule boundary · duplicates must be rejected even in partial holdings',async()=>{
  const {deck}=await load('cards')
  const d=deck()
  for(let n=2;n<=7;n++){
    const text=d.slice(0,n-1).concat(d[0]).join(' ')+' pair?'
    const result=await reply({text,ai:false})
    assert.match(result.text,/duplicate|twice|same card|only once/i)
    assert.ok(!result.visual)
  }
})
