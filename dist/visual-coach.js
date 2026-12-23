// Explanations for highlighting the actual cards. Only the player's two cards,
// public board and public betting amounts are inputs, even during a replay.
import { evaluate, compare, deck } from './cards.js'
import { shorthand } from './art.js'

const rank = card => '23456789TJQKA'.indexOf(card[0]) + 2
const show = cards => cards.map(shorthand).join(' ')
const names = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'jack', 'queen', 'king', 'ace']
const plural = n => names[n] + (n === 6 ? 'es' : 's')
const article = name => (/^[aeiou]/.test(name) ? 'an ' : 'a ') + name

// A one-board cache keeps redraws cheap. Enumerate *possible* holdings instead
// of inferring anyone's actual cards from the shuffle or a saved hand.
let last
function comparisons(hole, board, hand) {
  const key = [...hole, ...board].join('')
  if (last?.key === key) return last
  const rest = deck().filter(c => !hole.includes(c) && !board.includes(c))
    .sort((a,b) => rank(b) - rank(a))
  const ahead = new Map()
  let behind, tie, draw, flush
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (board.length < 5 && !flush) {
      const improved = evaluate([...hole, ...board, a])
      const shared = board.length === 4 && !compare(improved, evaluate([...board, a]))
      if (!shared && improved.rank > hand.rank && [4,5,8].includes(improved.rank)) {
        const card = shorthand(a) + ' would give you ' + article(improved.detail.toLowerCase()) + '.'
        if (improved.rank === 4) draw ||= card
        else flush = card
      }
    }
    for (let j = i + 1; j < rest.length; j++) {
      const b = rest[j], other = evaluate([...board, a, b])
      const cmp = compare(other, hand)
      const candidate = { cards: [a,b], other }
      if (cmp > 0) {
        if (!ahead.has(other.rank)) ahead.set(other.rank, candidate)
      } else if (cmp === 0) tie = candidate
      else if (!behind || compare(other, behind.other) > 0) behind = candidate
    }
  }
  const better = [...ahead.values()].sort((a,b) => a.other.rank - b.other.rank)
  last = {key, better, behind, tie, draw: flush || draw}
  return last
}

function starting(hole) {
  const [hi,lo] = hole.map(rank).sort((a,b) => b-a)
  const pair = hi === lo, suited = hole[0][1] === hole[1][1]
  const title = pair ? 'Pocket ' + plural(hi) : suited ? 'Same suit' : 'Two different ranks'
  const body = pair ? 'Both private cards are ' + plural(hi) + '. You already have a pair before the flop.'
    : suited ? 'Your suits match. Three more of that suit among the shared cards make a flush.'
    : 'A shared ' + names[hi] + ' or ' + names[lo] + ' would pair one of your private cards.'
  const threats = pair ? hi === 14 ? 'Aces are the highest starting pair. The shared cards can still change who wins.'
    : 'Pocket ' + plural(hi + 1) + (hi < 13 ? ' or pocket aces' : '') + ' would start ahead of your pair.'
    : 'A pair outranks high card. The flop can give either player a stronger hand.'
  const example = pair ? 'Two ' + plural(hi) + ' are unseen. One on the flop would give you at least three of a kind.'
    : hi - lo <= 4 || hi === 14 && lo <= 5
      ? 'These ranks can both fit in a straight. Look for five ranks in a row.'
      : 'Your ranks are too far apart to use both in a straight. You can still use just one.'
  return {title,body,threats,example,focus:[...hole],board:[]}
}

function description(hole, board, hand) {
  const high = board.reduce((a,b) => rank(a) >= rank(b) ? a : b)
  const [main] = hand.values
  const isPocket = rank(hole[0]) === rank(hole[1])
  const highText = shorthand(high)
  const pair = plural(main)
  if (hand.best.every(c => board.includes(c)))
    return ['Playing the board', 'The five shared cards make your best hand. Neither private card improves it.', board]
  if (hand.rank === 1) {
    if (isPocket && main > rank(high))
      return ['Overpair', 'Your ' + pair + ' outrank ' + highText + ', the highest card on the ' + (board.length === 3 ? 'flop' : 'board') + '. That’s an overpair.', [...hole, high]]
    if (isPocket)
      return [hand.detail, highText + ' is higher than your ' + pair + '. Someone holding another ' + names[rank(high)] + ' would be ahead.', [...hole, high]]
    if (hole.every(c => rank(c) !== main))
      return ['Shared pair', 'Everyone can use the ' + pair + '. Your three highest other cards break ties.', hand.best]
    if (main === rank(high))
      return ['Top pair', 'You matched ' + highText + ', the highest shared card. Compare the other cards if someone ties your pair.', hand.best.slice(0,2)]
    return [hand.detail, 'One private card matches the board. A pair of ' + plural(rank(high)) + ' would beat your pair.', [...hand.best.slice(0,2), high]]
  }
  if (hand.rank === 3 && isPocket && rank(hole[0]) === main)
    return ['A set', 'Your pocket ' + pair + ' match one shared card. That makes three of a kind.', hand.best.slice(0,3)]
  if (hand.rank === 0 && board.length < 5) {
    for (const suit of 'shdc') {
      const suited = [...hole,...board].filter(c => c[1] === suit)
      if (suited.length === 4) {
        const name = {s:'spades',h:'hearts',d:'diamonds',c:'clubs'}[suit]
        return ['Flush draw', 'You have four ' + name + '. One more makes a flush. Nine ' + name + ' are unseen.', suited]
      }
    }
  }
  const why = [
    'Compare the highest card first. If you tie, compare the next card in order.',
    '',
    'Compare the higher pair first, then the lower pair. The fifth card breaks a tie.',
    'These three share a rank. The other two cards break ties with the same three.',
    main === 5 ? 'The ace counts as one here. Ace, two, three, four, five form a straight.'
      : 'Your five ranks run in order. The highest card decides which straight wins.',
    'All five cards share one suit. Compare the highest cards first to break a tie.',
    'Three of one rank and two of another. Compare the three first, then the pair.',
    'Four cards share a rank. If everyone has those four, the fifth card breaks the tie.',
    'Five ranks in order, all in the same suit. This beats four of a kind.'
  ]
  return [hand.rank === 2 ? 'Two pair' : hand.rank === 7 ? 'Four of a kind' : hand.detail, why[hand.rank], hand.best]
}

function illustrate(candidate) {
  const {cards,other} = candidate
  const name = other.rank === 2 ? 'two pair' : other.detail.toLowerCase()
  return show(cards) + ' would make ' + ([1,4,5,8].includes(other.rank) ? article(name) : name)
}

// If the hand categories match, explain the first rank that breaks the tie.
function contrast(hand, candidate) {
  const {cards,other} = candidate
  if (hand.rank !== other.rank) return illustrate(candidate) + '. You’d be ahead.'
  const i = hand.values.findIndex((v,j) => v !== other.values[j])
  const kicker = i >= ({1:1,2:2,3:1,7:1})[hand.rank]
  const lead = 'Against ' + show(cards) + ', your '
  if (!kicker && [1,2,3,6,7].includes(hand.rank))
    return lead + plural(hand.values[i]) + ' beat their ' + plural(other.values[i]) + '.'
  return lead + names[hand.values[i]] + ' beats their ' + names[other.values[i]] + (kicker ? ' as a kicker.' : '.')
}

export function lesson(s) {
  const {board, players} = s.g
  const hole = players[0].cards
  if (!board.length) {
    const pre = starting(hole)
    if (s.g.result) pre.example = 'The hand ended before the flop. Judge your decision by the price you faced.'
    return pre
  }
  // Prefer a shared card when two equal ranks could fill the same slot.
  const hand = evaluate([...board,...hole])
  const [title, body, selected] = description(hole, board, hand)
  const {better, behind, tie, draw} = comparisons(hole, board, hand)
  let threats
  if (!better.length) threats = !behind ? 'Every remaining player shares the same best five.'
    : tie ? 'No hand can beat yours right now. ' + show(tie.cards) + ' would tie.'
    : 'No other hand can tie or beat your five on this board.'
  else if (better.length === 1) threats = illustrate(better[0]) + ' and beat you.'
  else threats = 'Hands ahead could include ' + show(better[0].cards) + ' (' + better[0].other.name.toLowerCase() +
    ') or ' + show(better.at(-1).cards) + ' (' + better.at(-1).other.name.toLowerCase() + ').'
  const example = s.g.result ? 'Judge your choice using the cards and price you knew when you acted.'
    : draw || (behind ? contrast(hand, behind)
    : !better.length ? 'Even ' + show(tie.cards) + ' gets to play all five shared cards. A sixth card never counts.'
    : tie ? show(tie.cards) + ' would tie with you. Another player could still be ahead.'
    : 'Compare your best five with each possible hand.')
  return {title,body,threats,example,focus:hole.filter(c => selected.includes(c)),board:board.filter(c => selected.includes(c))}
}

// A raise target includes earlier chips on this street. Fractions apply to
// the pot *after* matching the price and only to the extra raise above it.
export function sizingLesson(g, to) {
  const paid = g.players[0].bet
  const call = g.current - paid, cost = to - paid
  const pot = g.pot + call, extra = to - g.current
  const portion = extra / pot
  const half = extra * 2 === pot, whole = extra === pot
  const kind = g.current ? 'raise' : 'bet'
  const percent = +(100 * portion).toFixed(1) + '%'
  const title = (half ? 'Half-pot' : whole ? 'Pot-sized' : percent + ' pot') + ' ' + kind
  const comparison = extra + ' is ' + (half ? 'half of ' : whole ? 'the full pot of ' : percent + ' of ') + pot + '.'
  const body = call ? 'Call ' + call + ' to make the pot ' + pot + '. The extra ' + comparison
    : comparison + ' Your ' + kind + ' makes the pot ' + (g.pot + cost) + '.'
  return {title,body,portion,cost}
}
