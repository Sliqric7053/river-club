// Challenge numbers are stable. Reopening an exercise gives the same deal and answer order.
import { compare, deck, evaluate } from './cards.js'

export const glossary = {
  'texas hold’em': 'Each player gets two private cards. Combine them with up to five shared cards to make the strongest five-card hand.',
  'no-limit': 'You can bet up to all the chips you have on the table. Minimum bet and raise sizes still apply.',
  hand: 'One deal from the first cards to the pot being awarded. It can also mean the five cards that count for you.',
  deck: 'The 52 cards in play. There are four suits with 13 cards each, and no jokers.',
  rank: 'The value printed on a card, from 2 through 10, jack, queen, king and ace. Hand ranks compare combinations such as pairs and straights.',
  suit: 'Hearts ♥, diamonds ♦, clubs ♣ or spades ♠. All four suits have equal value.',
  heart: '♥ is a heart, one of the two red suits.',
  diamond: '♦ is a diamond, one of the two red suits.',
  club: '♣ is a club, one of the two black suits.',
  spade: '♠ is a spade, one of the two black suits.',
  ace: 'A is the highest card. In A–2–3–4–5 it counts as a low card, below the 2.',
  face: 'J, Q and K are face cards. They mean jack, queen and king.',
  jack: 'J ranks just above a 10 and below a queen.',
  queen: 'Q ranks just above a jack and below a king.',
  king: 'K ranks just above a queen and below an ace.',
  'high card': 'If you have no pair or better, compare the highest card, then the next highest, down to the fifth card.',
  pair: 'Two cards of the same rank, such as two queens. A pair beats high card.',
  'two pair': 'Two different pairs and a fifth card. Compare the higher pair, lower pair, then kicker. Beats one pair.',
  'three of a kind': 'Three cards of one rank and two other cards. Beats two pair. Also called trips.',
  straight: 'Five consecutive ranks, such as 5–6–7–8–9. An ace can start or end the run. Beats three of a kind.',
  flush: 'Five cards of one suit. Compare the highest card, then the next, down to the fifth. Beats a straight.',
  'full house': 'Three of a kind plus a pair. Compare the three first, then the pair. Beats a flush.',
  'four of a kind': 'All four cards of one rank. The fifth card breaks a tie. Beats a full house.',
  'straight flush': 'Five consecutive ranks all in one suit. The highest card decides. Beats four of a kind.',
  'royal flush': '10, J, Q, K and A of the same suit. This is the highest possible straight flush.',
  kicker: 'An extra card in your best five that can break a tie. With matching pairs, compare the highest extra card first.',
  'best five': 'Only five cards count. You may play both, one or neither of your private cards. A sixth card never breaks a tie.',
  'starting hand': 'The two cards you alone receive, before any shared cards appear.',
  'hole cards': 'The two cards dealt face down to you. Keep them private while you play.',
  'community cards': 'The cards face up in the middle. Everyone still playing can use them.',
  board: 'All the shared cards face up in the middle of the table.',
  'play the board': 'Use all five shared cards because your private cards cannot improve them. A rival may still have a better hand.',
  'pocket pair': 'Your two private cards have the same rank.',
  'top pair': 'One of your private cards pairs with the highest card on the board.',
  overpair: 'A pair in your private cards that ranks higher than every card on the board.',
  overcard: 'A card higher than the pair or board card you are comparing it with.',
  set: 'Three of a kind made with a pair in your private cards and a matching card on the board.',
  trips: 'Three of a kind. Often means you match a pair on the board with one private card.',
  quads: 'A nickname for four of a kind.',
  suited: 'Your two cards are the same suit. Two red cards can still be different suits.',
  offsuit: 'Your two cards have different suits.',
  connector: 'Two cards next to each other in rank, such as 8 and 9.',
  blind: 'A forced starting bet. The two blinds give everyone something to play for before the first action.',
  'dealer button': 'The D marker. After each hand it moves one seat clockwise to rotate who posts the blinds and who acts last after the flop.',
  'small blind': 'The smaller forced bet. It sits immediately left of the dealer, except with two players when the dealer posts it.',
  'big blind': 'The larger forced bet. It sets the usual minimum first bet and gets a chance to act even if everyone only calls.',
  dealer: 'The seat marked D. It moves clockwise each hand and sets the order of play, even if someone else shuffles and deals.',
  button: 'The dealer marker. Its holder acts last after the flop if still in the hand.',
  'heads-up': 'Just two players. When two start the hand, the dealer posts the small blind and acts first before the flop, last after it.',
  'betting round': 'A chance for players to act in turn. It ends when everyone still able to bet has responded and matched the price, or only one player remains.',
  'last position': 'Acting after everyone else who still has chips on this street.',
  position: 'When you act relative to others. Acting later lets you see what more players do first.',
  'in position': 'You get to act after your rival on the current betting round.',
  'out of position': 'You act first, so you must decide before seeing what your rival does.',
  preflop: 'The first betting round. You have two private cards and no shared cards yet.',
  flop: 'The first three shared cards, turned face up together after the opening bets.',
  turn: 'The fourth shared card and the betting round that follows it. “Your turn” simply means you act now.',
  river: 'The fifth and final shared card. There are no more cards to draw.',
  street: 'One round of betting. The four streets are preflop, flop, turn and river.',
  showdown: 'After betting ends, remaining players compare their best five cards. If everyone else folds, no showdown is needed.',
  pot: 'The chips everyone has put in, including bets from players who folded. The winner collects them.',
  'split pot': 'When the best five-card hands tie, the tied winners share the pot they are eligible for.',
  'side pot': 'A separate pool for bets above a short stack’s all-in. Only players who put chips into that pool and stayed in can win it.',
  'main pot': 'The first pool of chips. Players still in the hand can win it, including someone who went all-in for less.',
  refund: 'Chips nobody matched come back to the bettor. They do not count as winnings.',
  stack: 'The chips you still have in front of you to use for bets.',
  chip: 'One unit of play money. These practice chips have no cash value.',
  fold: 'Leave this hand. You keep your remaining chips and give up any claim to the pot.',
  check: 'Pass the action without paying anything. You can do this only when there is no bet left for you to match.',
  call: 'Match the current bet by adding only the difference. With fewer chips you can call all-in for what you have.',
  bet: 'Put chips into the pot. The first voluntary wager on a new street opens the betting.',
  raise: 'Increase the amount everyone must match. “Raise to 30” means 30 in total for this round, including any chips you already put in.',
  'minimum raise': 'Usually the current bet plus the last full increase. A short all-in can be smaller and may leave previous bettors unable to raise again.',
  'all-in': 'Commit your whole remaining stack. You can still win the chips others matched, but cannot bet again this hand.',
  'raise to': 'State the total you want in front of you this round. If you already bet 10, raising to 30 adds 20.',
  'to call': 'The extra chips you must add now to stay in. Your earlier chips on this street already count.',
  'unseen card': 'Any card whose identity you do not know. It could be in the deck, discarded or held by another player.',
  draw: 'An unfinished hand that certain future cards could complete, such as four cards of a suit hoping for a fifth.',
  out: 'An unseen card that makes the improvement you are counting. Even if you hit it, someone else may still win.',
  'flush draw': 'Four cards of one suit, with at least one shared card left to come. Nine cards of that suit are still unseen.',
  'straight draw': 'You need a card to complete five consecutive ranks. Check which ranks will finish the run.',
  'open-ended': 'A run of four ranks that can be completed from either end. With 5–6–7–8, any 4 or 9 works.',
  gutshot: 'A straight draw missing a rank in the middle, such as 5–6–8–9 needing a 7.',
  equity: 'The share of the pot you would expect to win across possible outcomes, counting your share of ties. It depends on what your rivals hold.',
  'pot odds': 'Compare the price of calling with what you could win. With 30 in the pot and 10 to call, you need a 10 in 40 share, or 25%, if betting ends here.',
  'break even': 'An average gain of zero over many identical decisions. A break-even call wins back its cost on average.',
  bluff: 'Betting or raising to make better hands fold. It can fail if a rival calls.',
  'semi-bluff': 'Betting a draw to win now through folds, with a chance to improve if called.',
  'bet for value': 'Bet because you think a weaker hand might call and add extra chips to the pot.',
  'value bet': 'A bet intended to earn more chips from weaker hands that might call.',
  range: 'The collection of hands a player might hold given what you have seen so far.',
  blocker: 'A card you can see that rules out some rival holdings. If you hold the ace of hearts, no one else can have it.',
  'premium': 'Among the strongest starting hands, for example two aces or two kings. These are strong starts but they can still lose.',
  'short stack': 'A player with relatively few chips left compared with the blinds or other players.',
  tight: 'Someone who chooses relatively few hands to play.',
  loose: 'Someone who plays many starting hands, including weaker ones.',
  aggressive: 'Someone who often bets or raises instead of checking or calling.',
  passive: 'Someone who tends to check or call more often than bet or raise.',
  etiquette: 'Wait for your turn, protect your cards, state your action clearly and avoid discussing a hand while others are still playing.',
  'string bet': 'Pushing chips forward in several trips without first declaring the full amount. Say “Raise to 30” before moving any chips.',
  muck: 'The pile of discarded cards. To fold, slide your cards face down toward the dealer.',
}
glossary['pre-flop'] = glossary.preflop
glossary['private cards'] = glossary['hole cards']
glossary['shared cards'] = glossary['community cards']
glossary['one pair'] = glossary.pair
glossary['all in'] = glossary['all-in']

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

// The first three boards differ by just one river. Evaluate each one rather than
// assuming that a shared ace removes the private ace's advantage.
const duels = [
  ['As 3c','Kh Jd','Qh Qc 8d 8s 2c','Both have queens and eights. One card still counts. Your ace kicker beats the rival’s king.'],
  ['As 3c','Kh Jd','Qh Qc 8d 8s Ad','The river ace pairs your private ace. You have aces and queens with an eight. Your rival has queens and eights with an ace kicker. You still win.'],
  ['As 3c','Kh Jd','Qh Qc 8d 8s Qd','Now the shared cards make a full house, three queens and two eights. Neither hand improves it. There is no sixth card to break the tie.'],
  ['As 3c','Kh Jd','Qh Qc 8d 8s Ks','The king pairs your rival’s private king. Kings and queens beat queens and eights. Compare both pairs before the kicker.'],
  ['Ah 2s','Kh Qh','3h 7h Jh 8h 3s','Both hands are flushes. Your ace is the highest heart. Having two hearts in hand gives your rival no extra credit.'],
  ['As 5d','6h Kc','2d 3c 4s 5h Qs','Your ace makes a five-high straight. Your rival has 2 through 6, one rank higher.'],
  ['Ks 2c','Kh 8d','Kc Qh Qc 3d Ts','Both play kings and queens with a ten. Neither the two nor the eight outranks that shared kicker.'],
  ['Jh Jd','As Ac','Jc 8c 8s 8h Qs','Your jacks full of eights beat eights full of aces. Compare the three matching cards before the pair.'],
  ['As 8c','Kd Kc','9s 9c 9h 9d 2s','Both play four nines. Only one spot remains. Your ace beats a king, and the second king does not fit.'],
  ['Qh Jh','As Ac','Th 9h 8h Ad Ah','Your five hearts run from eight through queen. A straight flush even beats four aces.'],
  ['Qs 5d','Qh 6d','Ac Jh 9h 7d 3c','Both play A, Q, J, 9 and 7. A five or six would be a sixth card, so neither counts.']
]
function contrast(a,b,answer) {
  if (answer===2) return 'Both make the same five ranks. '+a.detail+'. Suits cannot break a tie, and no sixth card counts.'
  const [winner,other]=answer===0 ? [a,b] : [b,a]
  if (winner.rank!==other.rank) return hands[winner.rank]+' beats '+hands[other.rank].toLowerCase()+'. The winning five make '+winner.detail.toLowerCase()+'.'
  const k=winner.values.findIndex((v,i)=>v!==other.values[i])
  const high=winner.values[k], low=other.values[k]
  const label=pick([
    'highest unmatched card',k===0?'pair':'kicker',k===0?'higher pair':k===1?'lower pair':'kicker',k===0?'three of a kind':'kicker',
    'top card','highest unmatched card',k===0?'three of a kind':'pair',k===0?'four of a kind':'kicker','top card'
  ],winner.rank)
  const multiples=label.endsWith('pair')||label==='three of a kind'||label==='four of a kind'
  const rankName=n=>multiples?plural(n):names[n-2]
  const category = ['high card','one pair','two pair','three of a kind','a straight','a flush','a full house','four of a kind','a straight flush'][winner.rank]
  return 'Both have '+category+'. Compare the '+label+'. '+rankName(high).replace(/^./, c=>c.toUpperCase())+(multiples?' beat ':' beats ')+rankName(low)+'.'
}
export function duel(index=0) {
  let hero, villain, board, why
  if (index<duels.length) {
    const [you,rival,shared,note]=duels[index]
    hero=cards(you)
    villain=cards(rival)
    board=cards(shared)
    why=note
  } else {
    const deal=shuffle(deck(),random(index))
    hero=deal.slice(0,2)
    villain=deal.slice(2,4)
    board=deal.slice(4,9)
  }
  const a=evaluate([...board,...hero]), b=evaluate([...board,...villain])
  const diff=compare(a,b)
  const correct=diff>0?0:diff<0?1:2
  const question=index===1?'Only the river changed to A♦. Who wins now?':index===2?'Try the Q♦ on the river. Who wins now?':'Who wins with the best five cards?'
  return {id:1,title:'Who wins?',question,options:['You','Rival','Split pot'],correct,why:why||contrast(a,b,correct),hero,villain,board}
}
