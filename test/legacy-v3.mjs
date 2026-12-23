import {glossary} from '../dist/lessons.js'
// Historical QA fixture only. Never imported by the Site.
import {compare,deck,evaluate} from "../dist/cards.js"
const names = ['two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace']
const plural = n => n === 6 ? 'sixes' : names[n - 2] + 's'
const suits = { c:'clubs', d:'diamonds', h:'hearts', s:'spades' }
const pick = (a,i) => a[i % a.length]
const cards = value => value ? value.split(' ') : []
const hands = ['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush','Royal flush']

function random(seed) {
  let x = Math.imul(seed + 1, 0x9e3779b1) >>> 0
  return () => {
    x = (Math.imul(x,1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}
function shuffle(values, rng) {
  const result = values.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i+1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// The first answer is correct in each authored exercise. Mix it with distractors on delivery.
function ask(hero,board,question,options,why) {
  return {hero:cards(hero),board:cards(board),question,options,why}
}

const topics = [
  'Cards & ranks','Best five','Around the table','Your move','Starting hands','Position',
  'Read the board','Draws & outs','Pot odds','Reading players','Possible hands','Poker night'
]

function recognize(i,rng) {
  if (i === 0) return ask('Qh Qs','','What do your two cards make?',['One pair','Two pair','A flush'],'Both are queens. Matching ranks make a pair, even when the suits are different.')
  if (i % 5 === 1) {
    const [a,b] = shuffle(deck(),rng)
    const name = suits[a[1]]
    return ask(a+' '+b,'','Which suit is your first card?',[name,...shuffle(Object.values(suits).filter(s=>s!==name),rng).slice(0,2)],'The suit symbol on the first card is '+({c:'♣',d:'♦',s:'♠',h:'♥'})[a[1]]+'. That means '+name+'. All four suits are equal.')
  }
  if (i % 5 === 4) {
    const high = 1+Math.floor(rng()*8)
    const low = high-1
    const a=hands[high], b=hands[low]
    return ask('As Kd','', 'Which hand ranks higher, '+a.toLowerCase()+' or '+b.toLowerCase()+'?', [a,b,'They tie'], glossary[a.toLowerCase()])
  }
  const bank = [
    ['7h 7d','7s Jc 3c'], ['Ah 9h','2h Qh 8h'], ['Td Jc','7h 8d 9c'], ['2h Ac','Ah 2s 7c'],
    ['Qh Qs','Qc Td Tc'], ['Ad 5s','8d Qc 3s'], ['Kh Ks','Kd Kc 8s'], ['Js Qs','Ks As Ts'],
    ['9d 6d','7d 8d 5d'], ['Jd As','Jh Qs 9c']
  ]
  const [hero,board] = pick(bank,3*Math.floor(i/5)+pick([2,0,0,1,0],i))
  const result = evaluate([...cards(board),...cards(hero)])
  const name = hands[result.rank===8 && result.values[0]===14 ? 9 : result.rank]
  return ask(hero,board,'What is your five-card hand?', [name,...shuffle(hands.filter(h=>h!==name&&h!=='Royal flush'&&h!=='Straight flush'),rng).slice(0,2)], name+'. '+glossary[name.toLowerCase()])
}

const five = [
  ask('As 3c','Qh Qc 8d 8s 2c','Which card goes with the two pairs?',['Ace','Three','Two'],'Keep the queens and eights. One spot remains, and your ace is the highest extra card. This is your kicker.'),
  ask('2s 3d','Th Jh Qh Kh Ah','How many of your private cards count?',['None','One','Both'],'The shared cards already make a royal flush. Everyone left plays the same five and shares the pot.'),
  ask('8s 8h','8c 4d 4s Qh 2s','Which pair goes with your three eights?',['Fours','Queens','Twos'],'Use both private eights, the shared eight and both fours. The single queen and two do not fit your full house.'),
  ask('As 2h','3d 4s 5h Jc 9h','Which card is highest in your straight?',['Five','Ace','Jack'],'The ace acts as a one in A–2–3–4–5. There is no six, so your straight ends at five.'),
  ask('Ac 2h','Qh Qs 9d 5s 3c','You keep both queens. Which three kickers count?',['A, 9, 5','A, 9, 2','9, 5, 3'],'Take the three highest remaining ranks. Only your ace plays. The two cannot replace the five.'),
  ask('2h 2c','Ks Kh Qs Qc 9d','You can see three pairs. Which hand plays?',['Kings, queens, 9','Kings, twos, Q','Queens, twos, K'],'Only five cards count. Keep the two highest pairs and the nine. Both of your twos sit out.'),
  ask('Kh 5c','Ah Qh 9h 7h 4h','Which shared card drops out of your flush?',['Four','Seven','Ace'],'Your king replaces the lowest shared heart. A, K, Q, 9 and 7 make the highest flush available to you.'),
  ask('Qs Jh','8s 9h Td Jd Ah','What is the highest straight you can make?',['8 to Q','9 to K','10 to A'],'Use 8, 9, 10, J and Q. You cannot skip a king to reach the ace. Either jack works.')
]

const rounds = [
  ask('Ad 9h','','You have two private cards. What comes after this betting round if players stay in?',['Flop','Turn','River'],'The flop brings three shared cards at once. Then comes a new round of betting.'),
  ask('4d 3h','9s 4h 7c','Which card comes next if betting ends with players still in?',['Turn','River','Another flop'],'These three cards are the flop. The fourth shared card is called the turn.'),
  ask('9d 9s','Ts 7h 2c 4d','How many more shared cards can come?',['One','Two','Three'],'You can see four shared cards. After this round, the river adds the fifth and last one.'),
  ask('Kd Jc','Qd 9s 3h 8s 3d','Two players remain and both check here. What follows?',['Showdown','Another card','Another bet'],'Five shared cards are out and betting is over. Compare the best five cards each player can make.'),
  ask('Th 9h','','The blinds are 5 and 10. What is in the pot before anyone chooses an action?',['15 chips','10 chips','5 chips'],'The small blind puts in 5 and the big blind puts in 10. Both count toward the pot.'),
  ask('2h Ah','','Everyone else folds before the flop. What must you do to collect the pot?',['Nothing','Show both cards','Deal the flop'],'You are the only player left, so you win immediately. You can keep your cards private.'),
  ask('Kd 7s','','You posted the big blind. Everyone still in just calls. Can you act?',['Check or raise','Must pay again','Must fold'],'Your big blind already matches the price. You may check to see the flop or raise to ask for more chips.')
]

function actions(i) {
  const n=pick([10,20,30,40,50,60], Math.floor(i/6))
  switch (i%6) {
    case 0: return ask('6s 7s','3h 8c Qd','Nobody has bet this round. How can you stay in for free?',['Check','Call','Fold'],'Check passes the choice on without adding chips. You may face a bet later this round.')
    case 1: return ask('Ah Jd','', 'You put in '+n+'. Someone raises to '+(3*n)+'. How much more for a call?', [''+(2*n),''+(3*n),''+n], 'Your '+n+' already counts toward this round. Add '+(2*n)+' to reach '+(3*n)+'.')
    case 2: return ask('Ks 9s','Qh 5c 4c', 'You face a bet of '+n+'. You want to leave this hand without paying more. What do you say?', ['Fold','Check','Call'], 'Fold gives up the pot and keeps the rest of your chips safe. You cannot check when you owe chips.')
    case 3: return ask('As Ad','9d 8d 2s', 'A rival opens for '+n+'. You can cover it. What is the smallest full raise to?', [''+(2*n),''+(n+n/2),''+n], 'The first bet was '+n+', so the smallest full raise adds another '+n+'. Say “Raise to '+(2*n)+'.”')
    case 4: return ask('Kd Kc','','You have '+n+' left and face '+(3*n)+' to call. How much does an all-in call cost?', [''+n,''+(3*n),'Cannot call'],'You can call for your last '+n+'. You can only win the part of the pot your chips cover.')
    default: return ask('Ah Qs','','The big blind is '+n+'. A rival raises to '+(3*n)+'. What is the smallest full raise to now?', [''+(5*n),''+(6*n),''+(4*n)],'The price rose by '+(2*n)+'. Add that same increase to '+(3*n)+' to get '+(5*n)+'.')
  }
}

const starting = [
  ask('Ah As','','Which description fits these cards?',['Top starting hand','A made flush','Guaranteed win'],'Two aces are the strongest starting hand. Shared cards can still give someone else a better five.'),
  ask('7h 2s','','Everyone still has lots of chips. A tight player makes a big raise. What is the simplest low-risk choice?',['Fold','Call','Raise again'],'Your two cards are low, far apart and different suits. They cannot both fit one straight. You can wait for a better spot.'),
  ask('As 4d','','You call a raise with these cards and later pair your ace. What risk remains?',['A better kicker','A stronger suit','None at all'],'A rival with A–K can beat your pair with the king kicker if the shared cards leave room for it.'),
  ask('8d 9d','','Why might these cards work well together?',['Runs and flushes','Already a pair','Two high cards'],'They are neighbours of the same suit. You have several ways to build a straight or flush, though a high price may still be too much.'),
  ask('5c 5s','','Which single rank would give you three of a kind on the next card?',['Five','Ace','King'],'You have two fives, a pocket pair. Either remaining five would make three of a kind.'),
  ask('Kh Qd','','Are these two cards suited?',['No','Yes','Only on the flop'],'Both are red, but hearts and diamonds are different suits. These cards are offsuit.'),
  ask('Ac Kc','','How should you describe this start?',['Strong, unpaired','One pair','Made flush'],'Two high cards of the same suit give you good possibilities. You still need three more clubs to make a flush.')
]

const position = [
  ask('Kc Tc','','Four players start. Who acts first before the flop?',['Left of big blind','Dealer','Small blind'],'Action starts immediately clockwise from the big blind. Players then act in turn around the table.'),
  ask('Ah Th','7s 5c 2h','Four players are still in. You have the dealer button. When do you act on the flop?',['Last','First','Second'],'Play starts with the first active seat left of the button. Acting last lets you see everyone else’s move.'),
  ask('Qs 8d','','Just two players start the hand. You are the dealer. What do you post?',['Small blind','Big blind','Neither'],'With two players, the dealer posts the small blind and acts first before the flop.'),
  ask('Js Jh','As 8s 9c','Only two players started. The dealer is your rival. Who acts first here?',['You','Rival','Whoever won last'],'After the flop the dealer acts last, even with two players. As the big blind, you go first.'),
  ask('5d 6d','4c 7s Qh','You act last. Two players have checked. How can you see the turn for free?',['Check','Call','Bet'],'No one is left to act after you. Your check closes the round without another chip.'),
  ask('Jc Qd','','You are first to act with five players behind. What makes a marginal hand riskier here?',['More raise risk','Smaller deck','Lower card ranks'],'Each remaining player could raise. Acting later gives you more information before you commit chips.')
]

const reading = [
  ask('Kh Qs','Kd 8d 2d','You have top pair. What could a rival with two diamonds already have?',['Flush','Full house','Straight'],'Three diamonds on the table plus two in a rival’s hand make five. Your kings would lose to that flush.'),
  ask('As 8d','7h 8s 9c','You paired your eight. Which rival hand already has a straight?',['10 and J','9 and 9','A and K'],'A ten and a jack complete 7–8–9–10–J. Consecutive shared cards can make one pair vulnerable.'),
  ask('Ac 3s','Qd Qs 7d 4s','What does a rival holding Q♣ 7♣ have?',['Full house','Two pair','Flush'],'Three queens and two sevens fill the five spots. A pair on the board can allow a full house.'),
  ask('2c 3c','As 8d 4h','Can a rival have a flush right now?',['No','Yes','Only the dealer'],'Three different suits are showing. Even two matching private cards give at most three cards of that suit so far.'),
  ask('8h 8c','As Kd Qh Jc Ts','Which hand does everyone have here?',['Ace-high straight','A pair of eights','Royal flush'],'The board runs from ten to ace. The suits are mixed, and nobody has enough cards of one suit to make a flush.'),
  ask('9h Kh','Qs Js 5h 3s 7s','How many spades in a rival’s hand would be enough to make a flush?',['One','Two required','Zero'],'Four spades are already on the board. Any one more gives a rival five. You have no spade.'),
  ask('4d 4h','4s Ts 9s 9h','Which hand have you made now?',['Full house','Three of a kind','Two pair'],'Your three fours and the pair of nines make a full house. Even a flush loses to this hand.')
]

const draws = [
  ask('Ah 6h','Kh 9h 2c','How many unseen hearts could complete your flush next?',['9','4','13'],'Each suit has 13 cards. You see four hearts, leaving nine possible hearts among 47 unseen cards. Hitting one still does not guarantee a win.'),
  ask('8d 7c','6h 9s Kc','Which ranks complete your straight on the turn?',['5 or 10','6 or 9','4 or J'],'A five works below the six, a ten above the nine. Four of each make eight possible cards. This draw is open-ended.'),
  ask('7c 9s','6d Th 2h As','How many cards can complete your straight on the river?',['4','8','9'],'Only an eight fills the gap from 6 to 10. Four eights among 46 unseen cards give about an 8.7% chance of completing the straight.'),
  ask('Ad 8d','Qd 2d 3h Tc','About how often will the last card be a diamond?',['20%','35%','50%'],'Six cards are visible. Nine of the remaining 46 are diamonds. That is about 19.6% to make a flush, not your chance of winning.'),
  ask('As 9s','Ks 8s 2d','About how often will you see at least one more spade by the river?',['35%','19%','55%'],'You get two chances. Missing both is 38/47 × 37/46, about 65%. The remaining 35% gives you a flush, which can still lose.'),
  ask('Jc Jd','As Kh 9c','How many cards are unseen from your perspective?',['47','45','49'],'You know your two cards and the three shared cards. That leaves 52 − 5 = 47 unknown cards, including any held by rivals.'),
  ask('6s 7s','5s 8s Kh','How many distinct next cards make a straight, a flush or both?',['15','17','9'],'Nine spades plus eight fours or nines would give 17, but 4♠ and 9♠ do both jobs. Count each card once.'),
  ask('2c 4c','Ac Kc 8s 8d','Do all nine remaining clubs guarantee you the pot?',['No','Yes','Only high clubs'],'A rival with an ace and an eight already has a full house. Even making an ordinary flush cannot beat it. Improving and winning are different questions.')
]

function price(index) {
  // Alternate pure arithmetic with actual risk decisions. Explicit assumptions
  // separate probability of completing a draw from the probability of winning.
  const cycle=Math.floor(index/6)
  if (index%6===5) {
    if (cycle%3===2) return ask('Ad 8d','7h 6d 2d 3s Ks','Three players each put in 30. You are all-in. The others add 20 each. How much can you win, including your own chips?',['90','130','40'],'Your main pot is 3 × 30 = 90. Only the two other players can win the extra 40 in the side pot.')
    const call=pick([10,20,25,30,40],Math.floor(cycle/3))
    const cheap=cycle%3===1
    const pot=call*(cheap?5:3)
    const threshold=cheap?'16.7%':'25%'
    return ask('Ad 8d','Qd 2d 3h Tc','Only a diamond wins. No ties or later bets. Call '+call+' with '+pot+' already in the pot or fold?', [cheap?'Call':'Fold',cheap?'Fold':'Call','Break even'],'Nine diamonds among 46 unseen cards give 19.6% here. You need '+call+' ÷ '+(pot+call)+', about '+threshold+'. The chance to win is '+(cheap?'above':'below')+' that price.')
  }
  const i=cycle*5+index%6
  const size=pick([10,20,30,50,100,15,25],Math.floor(i/5))
  const mult=pick([3,4,2,1.5,5],i)
  const pot=Math.round(size*mult)
  const pct=amount=> +(amount*100).toFixed(1)+'%'
  const need=pct(size/(pot+size))
  const [hero,board]=pick([['Qs Jc','Jh 4d Qc 9s Kh'],['Ah Th','Ks 8h 7d 4s As'],['5c 6c','7h 9s 5d 9c 6s']],i)
  return ask(hero,board, 'The pot is '+pot+' including the last bet. It costs '+size+' to call. What share of the final pot do you need to break even?', [need,pct(size/pot),pct(size/(pot+2*size))], 'A call makes the final pot '+(pot+size)+'. Divide the price by that total. '+size+' ÷ '+(pot+size)+' ≈ '+need+'. This is the share needed, not an estimate of whether you will win.')
}

const tendencies = [
  ask('8d 7h','As Kc 6s 4h 2c','A rival often calls even with weak pairs. What does that mean for a bluff here?',['Less appealing','More appealing','Sure to work'],'A bluff needs a better hand to fold. Someone who dislikes folding is a poor target, even on a scary board.'),
  ask('8d 7d','6h 9d 3s','You bet hoping for a fold, but can still make a straight if called. What is this called?',['Semi-bluff','Check','Value bet'],'You have two ways to win. Your rival may fold now, or you could draw a five or ten to complete your straight.'),
  ask('Ah Ad','Ac Kc 3d 3s 6s','A rival likes to call with one pair. Why might you bet this full house?',['For value','As a bluff','To see a card'],'You want a weaker hand to call and pay you more. That is a value bet. All five shared cards are already out.'),
  ask('Js 8h','Kd 7s 4d 2c 3c','A very quiet rival suddenly raises big. What can you conclude?',['Strength is likelier','Certainly bluffing','Definitely aces'],'A rare big raise is evidence worth weighing. It does not reveal the exact two cards.'),
  ask('7d 2s','Kh Qd 9c 3s 4s','You bluff 20 into 40 and always lose if called. How often must everyone fold to break even?',['One third','One half','Two thirds'],'One successful bluff wins 40. Two failures cost 20 each. One fold in three exactly offsets those losses.'),
  ask('7d 9s','Kh 6h 2d 4s Js','Why is bluffing three rivals usually harder than bluffing one?',['All must fold','Fewer outs','Bets cost triple'],'A pure bluff needs everyone remaining to fold. More players means more chances someone will have a reason to call.')
]

const possible = [
  ask('Ah 9c','Kh 8h 2h','Can a rival already have an ace-high heart flush?',['No','Yes','Only with a pair'],'You hold the ace of hearts. A rival could hold two other hearts, but nobody else can have that particular ace.'),
  ask('Ad Qc','Ac 9c 3h','Which rival hand currently beats your pair of aces?',['A and K','A and J','K and K'],'With A–K, a rival also has two aces and the king beats your queen as a kicker. The other two hands are weaker.'),
  ask('8d 8h','8c Kc 2s','How many eights could one rival still hold?',['At most one','Both cards','None'],'Two eights are in your hand and another is shared. Only the eight of spades remains unseen.'),
  ask('Th 9h','8c 7d 6s','Which rival ranks can tie your straight right now?',['10 and 9','9 and 5','A and A'],'You have 6 through 10. Another ten and nine match that straight. Nine and five make a lower straight.'),
  ask('Kd Kc','As 7d 3c','A rival bets. Which is a reasonable way to think about their cards?',['Several hands fit','Always an ace','Never an ace'],'A bet can come from an ace, another pair or a bluff. Keep multiple possible hands in mind and narrow that range as play continues.'),
  ask('Js Td','Qh 9c 4s 2h Kd','Which higher straight could a rival already have?',['None','10 through A','J through 2'],'You have 9 through K. A higher straight needs A, K, Q, J and 10. Only K and Q are shared, so a rival would need three private cards.'),
  ask('Ac As','Kd 7c 4s','How many different two-card combinations of aces remain for a rival?',['One','Two','Six'],'Only the ace of hearts and the ace of diamonds are unseen. They form just one possible pair.')
]

const night = [
  ask('Ks Kc','','The player on your right is still deciding. What should you do?',['Wait your turn','Announce a raise','Show your cards'],'Wait for the action to reach you. Acting early can influence other players and may bind you to a choice.'),
  ask('Ah Qh','','You want to raise to 40. What should you say before moving chips?',['Raise to 40','Call, then raise','Maybe 40'],'State the action and total in one clear sentence. Saying “call” first can commit you to just calling.'),
  ask('9h 2s','Kh As 8s','You fold and play continues. A friend asks what you had. What is fair?',['Wait until it ends','Name one card','Show your friend'],'Keep your cards private. Even one revealed card changes what other players know about the remaining deck.'),
  ask('5c 8d','','How should you fold at a live table?',['Slide face down','Toss face up','Keep both cards'],'Slide your cards face down toward the dealer when it is your turn. Keep them separate from cards still in play.'),
  ask('Th Jh','7d Qh 8s','You missed the size of the bet. What should you do before acting?',['Ask the dealer','Guess and pay','Say “call” first'],'Ask “How much to call?” before speaking your action. A verbal call can be binding.'),
  ask('Ah Ad','As Kc 7h 4h 8s','At showdown you want to claim the pot. What is the clearest way?',['Show both cards','Show one ace','Just say “trips”'],'Turn both cards face up so everyone can verify your hand. Leave the chips for the dealer to award.'),
  ask('Qc Qh','','Facing a bet of 10, you want to raise with one 50 chip. What is safest?',['Say “Raise to 50”','Toss it silently','Say “Call 50”'],'At many tables a single oversized chip placed silently counts as a call. Announce the full raise first and check the house rules.'),
  ask('As Ks','7s Ts Jc','How should you put a bet into the middle?',['Neatly in front','Scatter into pot','Pass to a rival'],'Keep your bet in a visible pile in front of you. Everyone can verify the amount before it joins the pot.')
]

const lessons=[recognize,five,rounds,actions,starting,position,reading,draws,price,tendencies,possible,night]
export function practice(id,index=0) {
  if (!Number.isInteger(id) || id<0 || id>=lessons.length) throw new RangeError('Unknown practice topic')
  const rng=random(index*lessons.length+id)
  const source=lessons[id]
  const item=typeof source==='function' ? source(index,rng) : pick(source,index)
  const options=shuffle(item.options,rng)
  return {...item,id,title:topics[id],hero:item.hero.slice(),board:item.board.slice(),options,correct:options.indexOf(item.options[0])}
}

