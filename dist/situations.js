// Public, hypothetical exercises. No dependency on a live session, private
// opponent cards, storage, clock or RNG. Each deal and answer order is stable.
import { compare, deck, evaluate } from './cards.js'
import { act, advance, create, legal } from './engine.js'
import { skills } from './memory.js'

const suit = 'hdcs'
const symbols = '♥♦♣♠'
const names = ['hearts','diamonds','clubs','spades']
const pick = (items,i) => items[i % items.length]
const face = c => (c[0]==='T'?'10':c[0])+symbols[suit.indexOf(c[1])]
const pct = n => Number((100*n).toFixed(1))+'%'
const scale = i => pick([10,20,40,30,50,60],i)
const steps = ['Opening bets','Flop','Turn','River','Showdown']
const pairOf = (a,b) => [String(a),b]
const row = (label,cards,light=[],focus=[]) => ({label,cards,light,focus})
const pile = (labels,amounts) => ({labels,amounts})
const indices = (a,p) => a.flatMap((x,j)=>p(x,j)?[j]:[])
function mix(a,i) {
  const values = [...a]
  let seed = Math.imul(i+1, 0x9e3779b1)
  for(let n=values.length;n>1;n--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const j=Math.floor(seed*n/4294967296)
    ;[values[j],values[n-1]]=[values[n-1],values[j]]
  }
  return values
}
function deal(list,i) {
  // Rotate suits globally, preserving all equality and colour relationships.
  const permutations=['hdcs','cshd','dhsc','scdh']
  return list.split(' ').map(c=>c[0]+pick(permutations,i)[suit.indexOf(c[1])])
}
function choose(i,prompt,answer,wrong,why){
  const first=pairOf(answer,why)
  const choices=mix([first,...wrong],i)
  return {type:'choice',prompt,options:choices.map(c=>c[0]),answer:[choices.indexOf(first)],why,wrong:choices.map(c=>c[1])}
}
function select(type,prompt,options,answer,why,miss){
  return {type,prompt,options,answer,why,wrong:options.map((c,j)=>answer.includes(j)?why:miss(c,j))}
}
function shared(i){
  return deal(pick(['3c 5d Jh 9s 2d','8h 4d Ks 3d 7s','Th Qd 2s Qh 8s','9h 7h 6d Ad 5c'],Math.floor(i/4)),i)
}

function streets(i) {
  if(i%5===4){
    const b=scale(Math.floor(i/5))
    const g=game(b,[10*b,10*b,10*b])
    act(g,{type:'fold'})
    act(g,{type:'fold'})
    advance(g)
    const why='With only one player left, the hand ends immediately. No shared cards or showdown are needed. You can keep your private cards hidden.'
    return {rows:[],context:'You posted the big blind. The other two players fold, leaving the hand before any shared cards appear.',
      pot:pile(['Small blind','Big blind'],[g.sb,g.bb]),
      ...choose(i,'What else must you do to collect the pot?','Nothing',[pairOf('Show my cards','The remaining player wins without comparison.'),pairOf('Deal the flop','Nobody remains to play against.')],why),
      changed:[],changedPot:pile(['Back to you'],[g.result.payouts[2]+g.bb-g.sb]),changeWhy:'You get your '+b+' back and win the other '+g.sb+'.',
      observe:'The hand can end before any shared cards appear.',demo:'Collect without showing',hints:['How many players remain?','A showdown compares hands.','There is no second player to compare with.']}
  }
  const step=i%5, n=[0,3,4,5][step], cards=shared(Math.floor(i/5))
  const rows=[row('Shared by everyone',cards.slice(0,n))]
  if(!n) rows.length=0
  const why=[
    'The opening bets end. Three shared cards appear together, called the flop.',
    'Three shared cards are already out. The fourth is the turn.',
    'Four shared cards are out. The fifth and final one is the river.',
    'All five shared cards are out. The remaining players now compare their best five at showdown.'
  ]
  const next=step+1
  const other=[1,2,3,4].filter(x=>x!==next)
  const changeWhy=['The flop is the only stage that brings three cards at once.','One card joined the first three. After this turn, only the river remains.','Count five shared cards. After this river, there is no more dealing.','One step earlier, the fifth card is still to come.'][step]
  const count=step===3?4:[3,4,5][step]
  return {
    ...choose(i,'Two players remain and betting for this round is over. What comes next?',steps[next],
      mix(other,i).slice(0,2).map(x=>pairOf(steps[x],['','The flop is the first three shared cards.','The turn adds a fourth shared card.','The river adds the fifth shared card.','Showdown waits until after the last betting round.'][x])),why[step]),
    rows,context: n?'Count the cards dealt in the middle.':'Each player has two private cards. No shared cards yet.',
    changed:[row('Shared cards',cards.slice(0,count),indices(cards.slice(0,count),(_,j)=>j>=Math.min(n,count-1)))],changeWhy,
    observe:'There are two players left. Betting has finished for this round.',demo:step===3?'Step back one card':'Deal the next round',
    hints:['Count shared cards only.','You get three together, then one, then one.','The order is flop, turn, river, then showdown.']
  }
}

// Deal complete ordered decks so even validation cannot depend on randomness.
function game(bb,stacks,order=[]) {
  return create({sb:bb/2,bb,stacks,order:[...order,...deck().filter(c=>!order.includes(c))]})
}
function pot(i){
  const b=scale(Math.floor(i/3)),variant=i%3
  const g=game(b,[10*b,10*b,10*b])
  if(variant>0)act(g,{type:'call'})
  if(variant===2)act(g,{type:'fold'})
  const total=g.pot, labels=['Small blind','Big blind','Unplayed']
  const amounts=[g.sb,g.bb,2*b], desc=['The smaller forced bet.','The larger forced bet.','These chips have not been put into play.']
  if(variant){
    labels[0]=variant===2?'Folded blind':'Small blind'
    labels.push('Call')
    amounts.push(g.bb)
    desc.push('A call adds chips to match the price.')
  }
  const slots=mix(labels.map((label,j)=>({label,value:amounts[j],desc:desc[j],paid:j!==2})),i)
  const answer=indices(slots,x=>x.paid)
  const why=answer.map(j=>slots[j].value).join(' + ')+' = '+total+'. '+(variant===2?'Folding gives up your claim. Chips already paid stay in the pot.':'All paid chips count. Chips still in a player’s stack stay out.')
  return {
    ...select('chips','Which stacks belong in the pot?',slots.map(x=>x.label+' · '+x.value),answer,why,(_,j)=>slots[j].desc),
    rows:[],pot:pile(slots.map(x=>x.label),slots.map(x=>x.value)),
    context:'Two players post forced bets called blinds.'+(variant?' Another player matches the larger one by calling.':'')+(variant===2?' The smaller blind then folds.':''),
    changed:[],changedPot:pile(['Pot','Unplayed'],[total,2*b]),changeWhy:'Together, '+total+' chips are up for grabs. The other '+2*b+' stay with their owner.',observe:'Watch how paid chips become the pot.',demo:'Combine the bets',
    hints:['Look at the names above the chips.','Include both forced bets, even if a player left the hand.','Leave out the unplayed chips.'],
    misconception:'Counting unplayed chips'
  }
}

function betting(i,raise){
  const variant=i%(raise?2:5), b=scale(Math.floor(i/(raise?2:5)))
  const check=!raise&&variant===1, fold=!raise&&variant===2, short=!raise&&variant===3
  const flop=(raise&&variant===0)||fold
  const g=game(b,[12*b,short?2*b:12*b],shared(i))
  if(check||flop) act(g,{type:'call'})
  if(flop){
    act(g,{type:'check'})
    advance(g)
    act(g,{type:'bet',to:b})
  }else if(!check)act(g,{type:'raise',to:3*b})
  const you=g.players[g.actor],rival=g.players[1-g.actor]
  const {min,call,canRaise}=legal(g), paid=you.bet, price=g.current
  const previous=g.current-g.lastRaise
  const context=(flop?'Flop. You are the dealer. Both matched '+b+' before the flop. Your rival bets '+b+'.':
    'You posted the big blind of '+b+'. The dealer '+(check?'calls to match it.':'raises to '+price+'.'))+
    ' Chips left · you '+you.stack+', rival '+rival.stack+'.'
  const out={
    rows:[],context,pot:pile(['Pot now','Your bet','Rival’s bet'],[g.pot,paid,rival.bet]),
    changed:[],observe:raise?'A raise adds at least the last full increase unless you go all in.':
      fold?'Folding protects your remaining chips.':check?'Matching bets can allow a free check.':
      'Only the gap between the bets is left to pay, up to your stack.',
    demo:raise?'Make the smallest raise':fold?'Leave the hand':check?'Check for free':'Match the bet'
  }
  let q, hints, misconception='Call cost versus total bet'
  if(raise){
    if(!canRaise)throw new Error('Unreachable raise')
    const increase=price-previous
    q=choose(i,'What is the smallest full raise to, in total this round?',min,
      [pairOf(price,'That only matches the bet.'),pairOf(price+increase/2,'That adds only half the last increase.')],
      'The price went from '+previous+' to '+price+', up '+increase+'. The smallest full raise adds '+increase+' again. That makes '+min+' in total, or '+(min-paid)+' more from you.')
    hints=['A raise increases what others must match.','Find the size of the latest increase.','Add '+increase+' to the current price of '+price+'.']
    misconception='Raise total versus increase'
    act(g,{type:'raise',to:min})
  }else if(check||fold||variant===4){
    const target=check?'Check':fold?'Fold':'Call'
    const why=check?'Your big blind already matches the price. Checking keeps you in at no extra cost.':
      fold?'You owe chips to stay. Folding gives up this pot while keeping every chip you have left.':
      'Calling adds only '+call+' to your '+paid+' and matches '+price+'. You keep playing without increasing the price.'
    const others=check?[pairOf('Call','There is no gap to pay.'),pairOf('Raise','A raise costs extra.')]:
      fold?[pairOf('Check','You cannot check when facing a bet.'),pairOf('Call','A call spends more chips to stay.')]:
      [pairOf('Fold','Folding gives up the pot.'),pairOf('Raise','A raise increases the price.')]
    q=choose(i,check?'How do you stay in for free?':fold?'How do you leave this hand without paying more?':'You want to stay in at the current price. What do you do?',target,others,why)
    hints=['Compare this round’s two bets.','A fold leaves the hand. A call matches an unpaid amount.','You can check when the gap is zero. Your gap is '+call+'.']
    misconception='Legal actions when facing a bet'
    act(g,{type:target.toLowerCase()})
  }else{
    q=choose(i,'How many more chips must you add to call?',call,
      [pairOf(price,'That is the rival’s total, including the amount you have already matched.'),
       short?pairOf(price-paid,'That is the gap, but you have fewer chips left.'):pairOf(paid,'That amount is already in the pot.')],
      short?'The gap is '+(price-paid)+' but you have only '+call+'. You can call all-in for that amount. Your rival gets the unmatched chips back.':
      'Your '+paid+' already counts toward '+price+'. A call adds '+price+' − '+paid+' = '+call+'.')
    hints=['Your prior bet this round counts.','Subtract your bet from your rival’s.','The gap is '+price+' − '+paid+'. You can pay at most '+you.stack+'.']
    act(g,{type:'call'})
  }
  const changeWhy=fold?'Your rival gets their uncalled '+b+' back and wins the '+g.pot+' both of you had already paid.':
    check?'Your stack stays at '+you.stack+'. Both players have paid the same amount, so three shared cards come next.':
    raise?'Your total is now '+min+'. The rival needs '+(min-price)+' more to call.':
    short?'Both players now have '+you.total+' in the pot. You stay in with no chips left to bet.':
    'Both players have '+you.total+' in the pot. The betting round is complete.'
  return {...out,...q,hints,misconception,changedPot:pile([fold?'Awarded':'New pot','You have left'],[g.pot,you.stack]),changeWhy}
}


function start(i){
  const cycle=Math.floor(i/5), variant=i%5
  const p=pick(['5','9','3','7'],cycle)
  const cards=deal(pick(['Ah As','Kh Qd',pick(['8h 9h','4d 5d','Js Qs'],cycle),p+'s '+p+'h','7c 2h'],variant),cycle)
  const [a,b]=cards
  const first=a[0]==='T'?'10':a[0], second=b[0]==='T'?'10':b[0]
  const rows=[row('Your private cards',cards,[0,1])]
  const changed=[row('Compare this start',[a,b[0]+(a[0]===b[0]?b[1]:a[1])],[1])]
  const observe=['A strong start can still lose.','Suited means both symbols match.','The ranks can work together as well as the suits.',
    'A matching shared card can improve a pair.','The gap between ranks matters in a run.'][variant]
  const cfg=(q,hints,demo,changeWhy,misconception)=>({rows,changed,...q,hints,observe,demo,changeWhy,misconception})
  if(!variant){
    changed[0].cards[1]='K'+b[1]
    return cfg(choose(i,'What can you say for certain?','A pair of aces',[pairOf('I will win','Five shared cards can change who leads.')],
      'These two aces make the highest starting pair. Someone else can still build a stronger hand.'),
      ['Compare the letters.','Two matching ranks form a pair.','Can you know what five shared cards will come?'],'Replace one ace',
      'A king and an ace are high cards. They no longer match, so the pair is gone.','Strong start versus guaranteed win')
  }
  if(variant===3){
    const third=p+suit.split('').find(s=>s!==a[1]&&s!==b[1])
    changed.splice(0,1,...rows,row('Possible first three shared cards',[third,'2d','Jh'],[0]))
    return cfg(choose(i,'Which shared rank would make three of your current rank?',p,[pairOf('Ace','An ace would add a high card of a different rank.'),pairOf('King','A king does not match your pair.')],
      'You have two cards showing '+p+'. A third '+p+' makes three of a kind. Two of this rank remain unseen.'),
      ['Read both ranks.','Keep the same number.','The new card needs another suit but exactly the same rank.'],'Deal the matching rank',
      face(third)+' adds a third '+p+' to your pair.','High cards versus matching ranks')
  }
  if(variant===2){
    changed[0].cards[1]=b[0]+pick(suit,suit.indexOf(b[1])+1)
    return cfg(choose(i,'How do these two cards fit together?','Neighbours of one suit',
      [pairOf('Same rank','Read the numbers or letters. They differ.'),pairOf('Neighbours of different suits','Both symbols match.')],
      first+' and '+second+' sit side by side in rank and share one suit. You can build a run or collect more of that symbol.'),
      ['Look at both shapes.','Then count the step between ranks.','Each rank immediately follows the other in the list.'],'Swap a suit',
      'Changing just one symbol keeps the ranks next to each other but removes the matching suit.','Suit versus colour')
  }
  if(variant===4){
    changed[0].cards[1]='6'+a[1]
    return cfg(choose(i,'Can both ranks fit in one run of five consecutive cards?','No',[pairOf('Yes','Count both endpoints in the run.')],
      '2, 3, 4, 5, 6, 7 would need six places. The 2 and 7 also have different suits. These cards need separate help.'),
      ['Start at the lower number.','Say five numbers including the first.','2, 3, 4, 5, 6 fills all five spaces.'],'Bring the ranks closer',
      '6 and 7 can work together. They now share a suit too. That improves their possibilities without guaranteeing a win.','Counting a run')
  }
  return cfg(choose(i,'Are these two cards suited, meaning they have exactly the same suit?','No',[pairOf('Yes','Look at the shapes as well as the colour.')],
    face(a)+' and '+face(b)+' share a colour. The shapes differ, so the cards have different suits.'),
    ['Ignore rank.','Compare only the symbols.','Look at the shapes even when both colours match.'],'Match the symbols',
    'Now both symbols are '+symbols[suit.indexOf(a[1])]+'. These cards are suited.','Suit versus colour')
}

function position(i){
  const variant=i%5, n=variant===2||variant===3?2:pick([4,3,5],Math.floor(i/5))
  const seats=mix(['Jo','Lee','Mia','Ray','You'].slice(-n),Math.floor(i/5))
  const b=scale(Math.floor(i/5))
  const g=game(b,Array(n).fill(10*b))
  const opening=g.actor
  while(g.actor>=0)act(g,{type:legal(g).check?'check':'call'})
  advance(g)
  const after=g.actor
  const post=variant===1||variant===3||variant===4
  const blind=variant===2
  const labels=seats.map((s,j)=>s+(j===0?' (dealer)':'')+(!blind?(j===g.sbSeat?' · small blind':j===g.bbSeat?' · big blind':''):''))
  const rows=post?[row('First three shared cards',shared(i).slice(0,3))]:[]
  const last=variant===4
  const ans=seats[blind?g.sbSeat:last?g.dealer:post?after:opening]
  const why=blind?'With two players, the dealer posts the small blind and acts first before shared cards appear.':last?
    'Action starts left of the dealer and goes clockwise. Last to act · '+ans+'. This seat sees every earlier action before deciding.':
    post?'Once shared cards appear, the first active seat clockwise from the dealer starts. That’s '+ans+'.':
    'Opening action starts one seat clockwise from the big blind. That’s '+ans+'.'
  const other=mix(seats.filter(s=>s!==ans),i).slice(0,2).map(s=>pairOf(s,'Seat '+(seats.indexOf(s)+1)+' · '+s+'. '+(blind?'Use the special two-player rule.':last?'Trace the whole circle back to the dealer.':'Move clockwise exactly one step from the marker for this round.')))
  return {
    ...choose(i,blind?'Who posts the smaller forced bet?':last?'Who acts last on the first pass, seeing everyone else act?':post?'Who acts first after these cards appear?':'Who acts first before any shared cards appear?',ans,other,why),
    context:'Clockwise · '+labels.join(' → ')+'. Everyone can act.',rows,
    changed:post?[]:[row('First three shared cards',shared(i).slice(0,3))],
    changeWhy:post?'First to act before the flop · '+seats[opening]+', just after the big blind.':'First to act after the flop · '+seats[after]+'. Last to act · '+seats[0]+', the dealer.',
    observe:blind?'Two players have a special rule for the blinds.':last?'Acting last means seeing every earlier action.':'The first player to act can change after the flop.',
    demo:post?'Go back to opening bets':'Deal three shared cards',
    hints:['Follow the seats from left to right, then back to the first.',blind?'Two players have a special rule.':post?'Start counting from the dealer.':'Find the big blind.',
      blind?'The dealer starts the opening action and posts the smaller blind.':last?'Play goes clockwise back to the dealer.':'Go to the very next seat in the circle.'],
    misconception:'Opening versus later position'
  }
}

function danger(i){
  const variant=i%7, cycle=Math.floor(i/7)
  const [you,board,threat]=[
    ['Qs Qc','2h 5h Jd 9h','Kh 4h'],
    ['Ah 8d','7h 8s 9c 2d','Th Jc'],
    ['Ac 3s','Qd Qs 7d 4s','Qc 7c'],
    ['8h 8c','As Kd Qh Jc Ts','2h 4d'],
    ['9d 9c','Kc 6h 3d','Qd Js'],
    ['2c 3c','As 8d 4h','Ks Js'],
    ['9h Kh','Qs Js 5h 3s 7s','As 4d']
  ][variant].map(cards=>deal(cards,cycle))
  const before=evaluate([...you,...board])
  const after=evaluate([...threat,...board])
  const target=variant===0?'flush':'straight'
  const relevant=indices(board,c=>after.best.includes(c))
  const rows=[row('You · '+before.detail,you),row('Shared cards',board,variant===6?[0,1,3,4]:variant===5?[0,1,2]:relevant)]
  const extra={rows,changed:[...rows,row('One possible rival',threat,[0,1])],demo:'Show one possible rival',
    observe:variant===3?'The shared cards can already be the best five.':variant===4?'A high shared card alone cannot prove who leads.':
      'A rival can add up to two private cards to the shared row.',
    changeWhy:threat.map(face).join(' and ')+' make '+after.detail.toLowerCase()+'. '+(compare(after,before)>0?'That beats your '+before.detail.toLowerCase()+'. We do not know they have it.':compare(after,before)===0?'The best five tie.':'Your pair is ahead of this example.')}
  if(variant===5)return {...extra,
    changeWhy:'Even two private '+names[suit.indexOf(threat[0][1])]+' make just three of this suit. Both hands have ace high here, but the rival’s king breaks the tie.',
    ...choose(i,'Could any rival already have a flush?','No',[pairOf('Yes','Check how many of one symbol the board supplies.')],
      'Each shared card has a different suit. Even two more cards of one suit would make just three. Five are needed.'),
    hints:['Count the most common shared suit.','A rival can add at most two cards.','One plus two makes three.'],
    misconception:'Counting a possible flush'}
  if(variant===6)return {...extra,
    ...choose(i,'How many private cards of the matching suit does a rival need to complete a flush?',1,[pairOf(2,'Two could work, but a rival needs only one.'),pairOf(0,'The shared cards alone do not reach five matching symbols.')],
      'Four shared symbols already match. One more of that suit makes five and beats your high card.'),
    hints:['Look only at symbols on the shared row.','Count how many of the same symbol you can see there.','How far is four from five?'],
    misconception:'Overlooking possible flushes'}
  if(variant<=1){
    const why=variant===0?'Three shared cards have matching symbols. Two more of that suit make five. Even a pair above the board loses to a flush.':
      '7, 8 and 9 combine with 10 and J to make a five-card run. A pair alone cannot beat that straight.'
    return {...extra,...select('cards','Which three shared cards could form a '+target+' with two cards from a rival?',board,relevant,why,
      c=>face(c)+(variant===0?' has a different symbol.':' is too far from the run.')),
      hints:['Look only at the shared row.','Imagine adding two private cards to three shared ones.',variant===0?'Find the three matching symbols.':'Look for three ranks next to each other.'],
      misconception:variant===0?'Overlooking possible flushes':'Overlooking possible straights'}
  }
  if(variant===2){
    rows.push(row('Hypothetical rival',threat))
    const changed=[...board]
    changed[1]='2'+changed[1][1]
    return {...choose(i,'What has this rival made?',after.name,[pairOf('Two pair','Count the queens again, including the private queen.'),pairOf('Three of a kind','There is room for a pair as well.')],
      'The two shared queens and private queen make three. The two sevens fill the last two places. That makes a full house.'),
      rows,changed:[rows[0],row('A 2 instead of a queen',changed,[1]),rows[2]],observe:'One shared card can change a rival’s best five.',demo:'Remove a shared queen',
      changeWhy:'Now the rival has '+evaluate([...changed,...threat]).detail.toLowerCase()+'.',
      hints:['Use the rival’s two cards and the shared cards.','Count queens, then sevens.','Look for a group of three and a group of two.']}
  }
  if(variant===3)return {...extra,...choose(i,'Can a rival improve on the shared straight here?','No',[pairOf('Yes','Check whether any stronger pattern can fit with only two private cards.')],
    '10 through ace is the highest straight. The five shared ranks differ, and even two more cards cannot complete a flush. Everyone left ties.'),
    hints:['Try the five shared cards alone.','Count the highest rank in the run and the most cards in any one suit.','The run ends in ace and no suit occurs three times.'],misconception:'Both private cards required'}
  return {...extra,...choose(i,'Does this shared king alone prove your pair is beaten?','No',[pairOf('Yes','A king on the table is a single card. A rival would need help.')],
    'A rival holding a king would have a higher pair. Other hands miss the king completely. A possibility is different from certainty.'),
    hints:['Imagine a rival with no king.','A king by itself is one card.','Could your rival hold a queen and a jack instead?'],misconception:'High shared card versus proven danger'}
}


// Enumerate physical cards, never ranks alone. A straight flush belongs to
// either target and overlapping draws count each completion just once.
function draw(i,mode){
  const [privateCards,sharedCards,target]=[
    ['Ah 6h','Kh 9h 2c','flush'],
    ['8d 7c','6h 9s Kc','straight'],
    ['7c 9s','6d Th 2h As','straight'],
    ['6s 7s','5s 8s Kh','straight or a flush'],
    ['Ad 8d','Qd 2d 3h Tc','flush'],
    ['2c 4c','Ac Kc 8s 8d','flush']
  ][mode]
  const you=deal(privateCards,i),board=deal(sharedCards,i),cards=[...you,...board]
  const unseen=deck().filter(c=>!cards.includes(c))
  const outs=unseen.filter(c=>{
    const hand=evaluate([...cards,c]).rank
    return hand===8||(hand===4&&target.includes('straight'))||(hand===5&&target.includes('flush'))
  })
  const hit=pick(outs,i)
  const rows=[row('Your private cards',you),row('Shared cards',board)]
  const why=[
    'Four matching symbols leave 13 − 4 = 9 possible cards of that suit.',
    'Either a 5 or a 10 finishes 6 through 9. There are four of each, so eight cards help.',
    'Only an 8 fills the gap from 6 to 10. There are four eights.',
    'Nine cards finish a flush and eight finish a straight. Two do both jobs, so 9 + 8 − 2 = 15 distinct cards work.',
    'Four matching symbols leave nine possible cards of that suit.',
    'An unseen '+symbols[suit.indexOf(you[0][1])]+' makes your flush. A rival holding an ace and an eight could already have a full house.'
  ][mode]
  const changed=[rows[0],row('One possible next card',[...board,hit],[board.length])]
  const result=evaluate([...cards,hit])
  const changeWhy=face(hit)+' makes '+result.detail.toLowerCase()+'. '+(result.rank===8?
    'With both middle cards private, nobody can match or beat this particular straight flush.':
    'That completes your pattern. Compare other hands separately.')
  return {rows,why,outs,unseen,target,hit,extra:{changed,changeWhy,demo:'Deal one helping card',
    observe:mode===5?'Making a flush does not guarantee a win.':mode===3?'Some cards complete two patterns at once.':
      'One card can complete a '+target+'.'}}
}
function outs(i){
  const mode=i%6, {rows,why,outs,unseen,target,hit,extra}=draw(Math.floor(i/6),mode)
  const hints=['Look at your private cards and the shared cards together.',
    mode===5?'Does the board have a pair?':mode===3?'Count each unseen card only once.':'Test each possible next card on its own.',
    mode===5?'Imagine a rival with an ace and an eight.':mode===3?'Check which 4 and 9 finish both patterns.':why]
  if(mode===5)return {rows,...extra,hints,...choose(i,'If the last card gives you a flush, must you win?','No',[pairOf('Yes','The two shared eights allow a stronger hand.')],why),misconception:'Improving versus winning'}
  if(mode===3)return {rows,...extra,hints,...choose(i,'How many different next cards finish a straight or a flush or both?',outs.length,[pairOf(17,'Two cards help twice. Count each just once.'),pairOf(9,'That counts just the flush.')],why)}
  const options=mix([hit,mix(outs.filter(c=>c!==hit),i)[0],...mix(unseen.filter(c=>!outs.includes(c)),i+2).slice(0,2)],i+3)
  const answer=indices(options,c=>outs.includes(c))
  rows.push(row('Possible next cards',options,answer))
  return {rows,...extra,hints,...select('cards','Which two choices each complete a '+target+' on their own?',options,answer,
    answer.map(j=>face(options[j])).join(' and ')+' each work. '+why,c=>face(c)+' leaves the '+target+' unfinished.'),
    misconception:'Counting cards that complete a draw'}
}
function chance(i){
  const mode=pick([0,4,1,2,3,0,5],i)
  const {rows,why,outs,unseen,target,extra}=draw(Math.floor(i/7),mode)
  const hit=outs.length,n=unseen.length
  const twice=i%7===5
  const probability=twice?1-(n-hit)/n*(n-hit-1)/(n-1):hit/n
  const cost=twice?'1 − (38/47 × 37/46) ≈ '+pct(probability)+'.':hit+' ÷ '+n+' ≈ '+pct(probability)+'.'
  const distractors=twice?[pairOf(pct(hit/n),'That counts only the very next card.'),pairOf(pct(2*hit/n),'Doubling counts deals that hit twice more than once.')]:
    [pairOf(pct(hit/52),'Remove cards you already see from the 52.'),pairOf(pct(hit/(n-2)),'A rival’s two cards are still unknown to you.')]
  return {rows,...extra,observe:twice?'Two chances to hit a flush. Only missing twice leaves it unfinished.':'The chance of improving depends on how many unseen cards help.',
    ...choose(i,twice?'What is the chance of at least one more matching suit over the next two cards?':
    'What is your chance of making a '+target+' on the very next card?',pct(probability),distractors,
    why+' '+cost+(mode===5?'':' Winning also depends on rivals.')),
    context:'52 cards, 13 per suit and 4 per rank. Fair shuffle, no other clues. Percentages rounded to one decimal place.',
    hints:['Count the cards you can see.','There are '+n+' unknown cards, including any held by rivals.',twice?'Count the chance of missing twice, then take the rest.':why],
    misconception:'Finding the probability of improving'}
}

function odds(i){
  const b=scale(Math.floor(i/5)),variant=i%5
  if(variant===4){
    const g=game(b,[3*b,5*b,5*b])
    act(g,{type:'raise',to:3*b})
    act(g,{type:'raise',to:5*b})
    act(g,{type:'call'})
    while(!g.result)advance(g)
    const [main,side]=g.result.pots
    const why='Each of you covered '+3*b+'. Your main pot is 3 × '+3*b+' = '+main.amount+'. Only the others can win the extra '+side.amount+' in the side pot.'
    return {rows:[],pot:pile(['You · all in','Small blind total','Big blind total'],[3*b,5*b,5*b]),
      context:'Three players. You put in your whole stack as dealer. The two blinds each put in more. A side pot holds the extra chips only they can win.',
      ...choose(i,'What total could you win including your chips?',main.amount,[pairOf(g.pot,'That includes chips you could not match.'),pairOf(side.amount,'That is the separate side pot.')],why),
      changed:[],changedPot:pile(['Main pot','Side pot'],[main.amount,side.amount]),changeWhy:'The extra '+2*b+' from each rival goes into a separate pot. You can win only the main one.',observe:'Each player can compete for the chips they matched.',demo:'Split the pots',
      hints:['Start with your own contribution.','Count only the part of each stack you matched.','Take '+3*b+' from each of three stacks.']}
  }
  const decision=variant===1||variant===3
  const bet=variant===2?2*b:b, prior=variant===3?4*b:2*b
  const pot=prior+bet, final=pot+bet, need=bet/final
  const share=9/46, enough=share>need
  const context='River. You checked. The dealer bets their last '+bet+', already in the pot. You have '+3*b+'. No ties or fees.'+
    (decision?' Assume a '+pct(share)+' chance to win.':'')
  const why='After calling, '+pot+' + '+bet+' = '+final+'. Break even at '+bet+' ÷ '+final+' ≈ '+pct(need)+'.'+
    (decision?' Your '+pct(share)+' is '+(enough?'above':'below')+' that mark. '+(enough?'Calling earns more':'Folding saves chips')+' on average here.':' This is the price. Your chance of winning is unknown.')
  const q=decision?choose(i,'Which choice earns more chips on average under these assumptions?',enough?'Call':'Fold',
    [pairOf(enough?'Fold':'Call',enough?'Folding gives up a share worth more than this call costs.':'Chips already in the pot do not reduce today’s call price.')],why):
    choose(i,'What share of the final pot covers the call cost, to one decimal place?',pct(need),
      [pairOf(pct(bet/pot),'That leaves your new call out of the total.'),pairOf(pct(bet/(final+bet)),'The rival’s bet is already in the pot.')],why)
  return {rows:[],...q,context,pot:pile(['Pot now','To call'],[pot,bet]),changed:[],changedPot:pile(['Final if called','You keep'],[final,3*b-bet]),
    observe:decision?'A call can pay off over time and still lose today.':'The final pot includes the cost of your call.',demo:'Try a call',changeWhy:'Calling risks '+bet+' to contest '+final+'. Folding instead keeps all '+3*b+' of your remaining chips.',hints:['Start with the amount you would pay now.','Add that to the pot before dividing.','Compare '+bet+' with '+final+' in total.'],
    misconception:decision?'Call cost versus expected return':'Call cost versus final pot'}
}


const makers={streets,pot,call:i=>betting(i,false),raise:i=>betting(i,true),start,position,danger,outs,chance,odds,reads,range,etiquette}
// Complexity follows what the learner must do. A different chip scale,
// shuffled buttons or another pass through a topic do not raise difficulty.
const difficultyByTask={
  streets:[1,1,1,2,2], pot:[1,2,2], call:[2,1,1,3,1], raise:[2,3],
  start:[1,1,2,2,2], position:[2,2,3,3,2], danger:[2,2,3,4,2,2,2],
  outs:[2,2,2,4,2,3], chance:[2,2,2,2,3,4,3], odds:[2,3,2,3,4],
  reads:[2,3,2,2,4,2], range:[2,3,2,4,3], etiquette:[1,2,1,1,1,2,3,1]
}
export function situation(key,index=0) {
  if(!Object.hasOwn(makers,key)||!Number.isSafeInteger(index)||index<0)throw new RangeError('Unknown situation')
  const s=skills[key], q=makers[key](index)
  return {key,index,title:s.title,objective:s.intro,requires:[...s.requires],intro:primer(key,index) || s.intro,alternate:s.alternate,
    eligible:true,difficulty:pick(difficultyByTask[key],index),misconception:null,...q,count:q.answer.length,hints:[...q.hints,q.why]}
}

function reads(i){
  const v=i%6, n=scale(Math.floor(i/6)), pot=pile(['Pot','Your stack','Rival stack'],[4*n,8*n,8*n])
  const context='River. Your rival checked. You act last. '
  if(v===4){
    const why='Risk '+2*n+' to win '+4*n+'. One fold wins enough to cover two failed bets. You need one fold in three.'
    return {rows:[],pot,context:context+'Assume a bet of '+2*n+' loses whenever called.',
      ...choose(i,'How often must your rival fold for this bluff to break even?','One in three',[pairOf('One in two','One win already pays for two losses.'),pairOf('Two in three','You risk only half the pot.')],why),
      changed:[],changedPot:pile(['Win','Loss','Loss'],[4*n,2*n,2*n]),observe:'Breaking even means wins cover losses over time.',demo:'Compare three tries',changeWhy:'One success and two failures give '+4*n+' − '+2*n+' − '+2*n+' = 0 chips overall.',
      hints:['Compare what you risk with what you win.','A fold wins the pot already there.','How many lost bets fit in that pot?']}
  }
  if(v===5){
    const why='A bluff with no chance at showdown needs every rival to fold. One caller is enough to spoil it.'
    return {rows:[],context:'River. Three rivals checked to you on the dealer button. Assume you lose to every one of them if called.',
      pot:pile(['Pot','Each stack'],[4*n,8*n]),
      ...choose(i,'Who has to fold for a bluff to win here?','All three',[pairOf('Only two','One caller takes the pot.'),pairOf('Only one','Two more players can still call.')],why),
      changed:[],changedPot:pile(['Pot if one calls','Your bet'],[8*n,2*n]),observe:'A single caller can spoil a bluff.',demo:'Try one caller',changeWhy:'If you bet '+2*n+' and one rival calls, that rival collects '+8*n+'.',
      hints:['A bet can end the hand without showing cards.','What happens if any player stays?','A call means you must compare hands.']}
  }
  if(v===3){
    const why='One big raise might mean a strong hand or a bluff. Knowing only that raises are rare cannot tell us which.'
    return {rows:[],context:'River. You act first and bet '+n+'. A player who rarely raises now raises to '+3*n+'.',
      pot:pile(['Pot now','Your stack','Rival stack'],[8*n,7*n,5*n]),
      ...choose(i,'What do you know about their cards?','Several hands fit',[pairOf('Definitely aces','Other strong hands can raise too.'),pairOf('Definitely bluffing','A strong hand may want a call.')],why),
      changed:[],changedPot:pile(['Pot after call','Cost to call'],[10*n,2*n]),observe:'The price is known. The reason for the raise is uncertain.',demo:'Check the price',changeWhy:'The call costs '+2*n+'. That is observable. The rival’s exact cards remain uncertain.',
      hints:['Separate what happened from why.','What does the bet alone reveal?','Both a bluff and a strong hand could raise.'],misconception:'Assuming a bet proves a hand'}
  }
  const value=v===2, draw=v===1
  const cards=deal(['8d 7h As Kc 6s 4h 2c','8d 7d 6h 9d 3s','Ah Ad Ac Kc 3d 3s 6s'][v],Math.floor(i/6))
  const rows=[row('You',cards.slice(0,2)),row('Shared cards',cards.slice(2))]
  const why=draw?'A semi-bluff can win by a fold now or improve later. A 5 or 10 would complete your straight.':
    value?'Your full house can earn more when a weaker hand calls. A bet seeking that call is for value.':
    'A bluff needs a better hand to fold. This player often calls, so getting that fold may be harder. You can still be surprised.'
  const q=draw?choose(i,'You bet hoping for a fold, with a possible straight still to come. Which plan is this?','Semi-bluff',[pairOf('Bet for value','Here you want a fold, not a call from a weaker hand.')],why):
    value?choose(i,'You bet hoping for a call from a player with two pair. What is that goal?','Bet for value',[pairOf('Bluff','A bluff aims to make better hands fold.')],why):
      choose(i,'Compared with a rival who folds often, what does this suggest about a bluff?','Less likely to work',[pairOf('More likely to work','Being called on a bluff is usually bad news.'),pairOf('It cannot work','Often is different from always.')],why)
  return {rows,pot,context:draw?'Flop. Your rival checked. You act last.':context+(value?'This rival often calls with two pair.':'This rival often calls with just one pair.'),
    ...q,changed:[...rows,row('Possible rival',deal('Ks Qc',Math.floor(i/6)),[0])],observe:draw?'An unfinished hand can have more than one way to win.':value?'A value bet aims for a weaker hand to call.':'A rival who calls often is harder to bluff.',
    demo:'Show one possible rival',
    changeWhy:draw?'A king and queen are ahead now. You can still improve.':value?'A rival with kings and threes could call and lose to your full house.':'A king pairs the shared king. To beat that pair with a bluff, you need a fold.',
    hints:['Think about what the bet is trying to do.','A bluff tries to win by a fold. A value bet welcomes a weaker call.',draw?'You also have cards that could improve.':value?'A full house beats two pair.':'Does this rival fold often?']}
}

function range(i){
  const v=i%5, cycle=Math.floor(i/5)
  const cards=deal(['Ah 9c Kh 8h 2h','Ad Qc Ac 9c 3h','8d 8h 8c Kc 2s','Js Td Qh 9c 4s 2h Kd','Ac As Kd 7c 4s'][v],cycle)
  const board=cards.slice(2),you=cards.slice(0,2)
  const rows=[row('You',you),row('Shared cards',board)]
  let q, other, hints,changeWhy
  if(v===1){
    const options=mix(['Ah Ks','As Jd','Kh Kd'],i).map(c=>deal(c,cycle))
    const result=options.map(c=>compare(evaluate([...c,...board]),evaluate(cards)))
    const label=a=>a.map(face).join(' ')
    const n=result.findIndex(x=>x>0)
    other=options[n]
    q=choose(i,'Which possible rival hand is ahead of your pair of aces?',label(other),
      options.filter((_,k)=>k!==n).map(a=>pairOf(label(a),a[0][0]==='A'?'Their jack loses to your queen.':'A pair of kings loses to your aces.')),
      'If a rival holds '+label(other)+', the aces tie. Their king beats your queen as the highest extra card, or kicker.')
    hints=['Build each rival hand with the shared cards.','Look at who can match your pair.','Which extra rank beats your queen?']
  }else if(v===3){
    const why='A higher straight needs 10, J, Q, K and A. Only Q and K are shared. A rival would need three private cards.'
    q=choose(i,'Can anyone have a higher straight than your king-high run?','No',[pairOf('Yes','Your jack and ten are private. Other players cannot use them.')],why)
    other=deal('As Jd',cycle)
    changeWhy='Even an ace and jack lack a 10 to complete that run. '+why
    hints=['Try to reach an ace.','Count how many required ranks are shared.','Only two missing ranks can come from private cards.']
  }else if(!v){
    const shape=names[suit.indexOf(you[0][1])]
    q=choose(i,'Could a rival have an ace-high flush in '+shape+' now?','No',[pairOf('Yes','Two cards of that suit are possible, but you have the only ace of it.')],
      'You hold '+face(you[0])+'. Another player could have a lower flush but cannot use your private ace.')
    other=deal('Jh 7h',cycle)
    changeWhy='Here the rival has a king-high flush. The only ace in '+shape+' is in your hand.'
    hints=['Find the highest possible card of the suit.','Each exact card occurs just once.','Who can use your private ace?']
  }else{
    const eight=v===2, group=eight?'8':'A'
    const left=deck().filter(c=>c[0]===group&&!cards.includes(c))
    other=eight?[...left,deal('Js',cycle)[0]]:left
    q=choose(i,eight?'At most how many eights could a rival hold?':'How many different pairs of aces could a rival hold?',1,[pairOf(2,eight?'Three eights are already visible.':'The last two aces make only one pair.'),pairOf(0,'Check all four suits before ruling out a rank.')],
      'There are four of each rank. Only '+left.map(face).join(' and ')+(eight?' remains':' remain')+' unseen.'+(eight?' A rival could hold exactly one eight.':' Together they make the only possible pair.'))
    hints=['Count that rank in your hand first.','Add the matching shared cards.','Subtract that number from four.']
  }
  return {rows,...q,hints,changed:[...rows,row('One possible rival',other,[0,1])],observe:'A possible hand must fit the cards already visible.',demo:'Deal a possible hand',changeWhy:changeWhy||(v===1?'Set the matching aces aside. Compare the next two ranks, king against queen.':'These private cards fit because none duplicates a visible card.'),misconception:v===1?'Comparing kickers':'Ruling out impossible hands'}
}


function etiquette(i){
  const b=scale(Math.floor(i/8))
  const v=i%8
  const [context,prompt,right,wrong,why,tip,example]=[
    ['A player before you is deciding.','When should you announce a raise?','When action reaches me','Right now',
      'Wait until the earlier player finishes. Acting early could influence that decision.','Who is still deciding?','The player calls. Now it is your turn and you may speak.'],
    ['A rival bets '+b+'. You want a total of '+4*b+'.','What is the clearest announcement?','Raise to '+4*b,'Call, then raise',
      'Say raise and the total before touching chips. Saying call first may commit you to matching the bet.','Name the action and final amount together.','After announcing the total, put '+4*b+' chips neatly in front of you.'],
    ['You folded. A friend asks what you held while others are playing.','When is it fair to discuss your cards?','After the hand','As soon as I fold',
      'Your cards still tell others which cards cannot come next. Sharing that information can change a decision.','Who else is still playing?','After the last player folds or the showdown ends, no more bets can be influenced.'],
    ['It is your turn and you want to leave the hand.','How should you return your cards?','Slide face down','Toss face up',
      'Keep the faces hidden and slide both cards toward the dealer, clear of other hands.','Protect the information on both cards.','Say “Fold” and slide both cards together with the backs facing up.'],
    ['You missed how much a rival bet.','What do you say before committing chips?','How much to call?','Call',
      'A question lets the dealer confirm the amount. Saying call may commit you before you know the price.','Find the price before choosing.','The dealer says “'+b+' more.” You can still decide whether to pay.'],
    ['Betting is over. The remaining players compare hands at showdown.','How should you claim the pot with your best five?','Show both cards','Show only the one I used',
      'Turn both private cards face up so everyone can verify your hand. Let the dealer award the pot.','Everyone should be able to check the result.','Even when one private card plays, show both to claim the pot.'],
    ['Facing '+b+', you want to raise using one '+5*b+' chip.','What is safest before you move it?','Say “Raise to '+5*b+'”','Push it silently',
      'Many rooms treat one oversized chip placed silently as a call. Announce the full raise and check local rules.','Could one big chip be a call?','Silence might mean a '+b+' call with '+4*b+' in change.'],
    ['You want to bet '+2*b+' into a pot of '+4*b+'.','Where should the chips go?','Neatly in front of me','Scattered into the pot',
      'Keep the bet separate and visible so everyone can verify it before it joins the pot.','The dealer needs to count your bet.','After checking the amount, the dealer collects your chips.']
  ][v]
  const pot=v===1||v===6?pile(['Rival bet','Your target'],[b,(v===1?4:5)*b]):v===7?pile(['Pot','New bet'],[4*b,2*b]):null
  return {rows:[],...(pot?{pot}:{}),context,...choose(i,prompt,right,[pairOf(wrong,tip)],why),
    hints:['Think about what other players can see and hear.',tip,example],changed:[],observe:['The player before you acts first.','Clear words help the dealer count a raise.','Your folded cards still carry information.',
      'Private cards stay hidden when you fold.','A question can clarify the price before a decision.',
      'Everyone should be able to check the winning hand.','A single chip can mean a call.','Bets stay separate until the dealer collects them.'][v],
    demo:'Show what happens next',changeWhy:example}
}


// Specific steps that extend the basic skill need an explanation before the
// learner can reasonably infer the rule. These appear during teaching, never
// as part of the unassisted question.
function primer(key,i){
  if(key==='streets'&&i%5===3)return 'Once the fifth shared card is dealt, there is one last betting round. At showdown the remaining players compare their best five cards.'
  if(key==='streets'&&i%5===4)return 'To fold means to give up your claim to the chips. When everyone else folds, there is no one left to compare cards with. The last player takes the pot.'
  if(key==='call'&&i%5===3)return 'Calling matches a bet. If your remaining chips cannot cover it, you can still call with all you have. That is an all-in call.'
  if(key==='start'&&i%5===1)return 'Two cards are suited if the symbols match. Colour alone is not enough.'
  if(key==='position'&&i%5===2)return 'At a two-player table the dealer puts in the smaller forced bet. The other player puts in the larger one. After the first three shared cards the dealer acts last.'
  if(key==='outs'&&i%6===5)return 'A card that improves you can leave you behind. On a board with a pair, someone could already have a full house, three of one rank and two of another. It beats a flush.'
  if(key==='chance'&&i%7===5)return 'With two chances, it helps to count the ways to miss both. Multiply the first chance of missing by the next chance after one miss. Take that total away from 100%.'
  if(key==='odds'&&i%5===4)return 'All-in means putting in your entire stack. If rivals keep betting, only they can win the extra chips. This creates a separate side pot.'
  if(key==='odds'&&(i%5===1||i%5===3))return 'Divide the call price by the pot after calling. If your expected share is higher than that fraction, the call earns chips on average, even if it loses this time.'
  if(key==='reads'&&i%6===1)return 'A bluff aims to make a better hand fold. A semi-bluff also gives you a second way to win. A later card could improve your hand if your bet is called.'
  if(key==='reads'&&i%6===4)return 'Breaking even means wins exactly cover losses over time. On a bluff that always loses if called, divide the amount risked by that amount plus the pot.'
  if(key==='etiquette'&&i%8===6)return 'One large chip pushed silently can count as a call even if it is worth far more. State the raise and its total before moving the chip. Check local rules.'
  return ''
}
