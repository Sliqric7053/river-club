// Every comparison starts with the same information as the player. A sample
// hand is one possible holding, never a peek at a seat or the upcoming deal.
import { compare, deck, evaluate } from './cards.js'
import { shorthand, suits } from './art.js'

const rank = c => '23456789TJQKA'.indexOf(c[0]) + 2
const pack = deck().sort((a,b) => rank(b) - rank(a))
const word = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'jack', 'queen', 'king', 'ace']
const plural = n => word[n] + (n === 6 ? 'es' : 's')
const upper = s => s[0].toUpperCase() + s.slice(1)
const size = [1,2,4,3,5,5,5,4,5]
const kind = ['high card','pair','two pair','three of a kind','straight',
  'flush','full house','four of a kind','straight flush']

function label([a,b]) {
  const x = rank(a), y = rank(b)
  if (x === y) return 'Pocket ' + plural(x)
  return upper(word[x]) + '–' + word[y] + (a[1] === b[1] ? ' suited' : '')
}

// Select one example of each useful comparison. Keeping the highest hand in
// each group also makes examples reproducible across redraws and hand reviews.
function examples(hero, board, rest) {
  const wins = [], losses = [], threats = [], alternates = []
  let tie, weak
  for (let i=0; i<rest.length; i++) {
    for (let j=i+1; j<rest.length; j++) {
      const cards = [rest[i],rest[j]]
      const hand = evaluate([...board,...cards])
      const diff = compare(hero,hand)
      const sample = {cards,hand,diff}
      // Include very different starting cards even when every hand ties.
      if (i === 0 && [1,6,rest.length-1].includes(j)) alternates.push(sample)
      if (diff < 0 && hand.rank <= 5 && threats.length < 24) threats.push(sample)
      if (!diff) tie ||= sample
      else {
        const list = diff > 0 ? wins : losses
        if (!list[hand.rank] || compare(hand,list[hand.rank].hand) > 0) list[hand.rank] = sample
        if (!weak || compare(hand,weak.hand) < 0) weak = sample
      }
    }
  }
  const behind = wins.filter(Boolean).reverse(), ahead = losses.filter(Boolean)
  const choices = new Set([behind[0], ahead[0], ahead.at(-1), tie])
  choices.delete(undefined)
  for (const extra of [behind[1], ahead[1], behind.at(-1), weak, ...alternates]) {
    if (choices.size >= 3) break
    if (extra) choices.add(extra)
  }
  return {samples:[...choices],threats}
}

// When categories differ, show how the winning group was built.
function formation(win, lose, board, yours) {
  const [a,b] = win.values
  const p = yours ? 'Your' : 'Their', q = yours ? 'their' : 'your'
  const beat = ' beats ' + q + ' ' + kind[lose.rank] + '.'
  const shared = board.filter(c => rank(c) === a).length
  const suit = suits[win.best[0][1]]
  switch (win.rank) {
    case 1: return shared
      ? p + ' ' + word[a] + ' pairs the shared ' + word[a] + '. A pair' + beat
      : p + ' pocket ' + plural(a) + ' make a pair. A pair' + beat
    case 2: return p + ' pairs of ' + plural(a) + ' and ' + plural(b) + ' beat ' + q + ' ' + kind[lose.rank] + '.'
    case 3: return (shared === 1
      ? p + ' two ' + plural(a) + ' match the shared ' + word[a] + '.'
      : p + ' ' + word[a] + ' joins two shared ' + plural(a) + '.') + ' Three of a kind' + beat
    case 4: return (a === 5 ? 'The ace counts as one in A–2–3–4–5. ' : 'Five ranks in a row. ') +
      p + ' ' + word[a] + '-high straight' + beat
    case 5: return p + ' five ' + suit + ' make a flush. A flush' + beat
    case 6: return p + ' three ' + plural(a) + ' plus two ' + plural(b) + ' make a full house. That' + beat
    case 7: return p + ' four ' + plural(a) + ' beat ' + q + ' ' + kind[lose.rank] + '. All four suits are here.'
    case 8: return 'Five ' + suit + ' in a row. ' + p + ' straight flush' + beat
  }
}

// The same sequence of tie breakers used in compare() determines the lesson
// and which cards to light. A sixth or seventh card never settles a tie.
function explain(hero, {hand,diff}, board) {
  const [win,lose,p,q] = diff > 0 ? [hero,hand,'Your','their'] : [hand,hero,'Their','your']
  const h = hero.best.slice(0,size[hero.rank]), o = hand.best.slice(0,size[hand.rank])
  if (!diff) {
    const shared = hero.best.every(c => board.includes(c)) && hand.best.every(c => board.includes(c))
    return [shared ? 'Playing the board' : 'Equal ranks',
      !board.length ? 'Same two ranks before the flop. The shared cards can change that.' :
      shared ? 'You both play the five shared cards. Against each other, you’d split the pot.' :
      board.length === 5 ? 'Both hands have the same best five ranks. Against each other, you’d split the pot.' :
      'Both best hands have the same five ranks for now. Suits never break a tie.', hero.best, hand.best]
  }
  if (!board.length) {
    const i = win.values[0] === lose.values[0] ? 1 : 0
    const reason = win.rank !== lose.rank ? p + ' pair beats ' + q + ' high card.'
      : win.rank === 1 ? p + ' ' + plural(win.values[0]) + ' beat ' + q + ' ' + plural(lose.values[0]) + '.'
      : p + ' ' + word[win.values[i]] + ' beats ' + q + ' ' + word[lose.values[i]] + (i ? ' as the second card.' : '.')
    return ['Starting ranks',reason + ' That’s the ranking before the flop.',hero.best,hand.best]
  }
  if (win.rank !== lose.rank) return [win.name,formation(win,lose,board,diff>0),h,o]

  const i = win.values.findIndex((v,j) => v !== lose.values[j])
  const a = win.values[i], b = lose.values[i], r = win.rank
  const group = p + ' ' + plural(a) + ' beat ' + q + ' ' + plural(b) + '.'
  const single = p + ' ' + word[a] + ' beats ' + q + ' ' + word[b] + '.'
  if (i >= ({1:1,2:2,3:1,7:1})[r]) {
    const n = win.best.findIndex(c => rank(c) === a) + 1
    return ['Kicker', 'Same ' + kind[r] + '. Compare extra cards (kickers) in order. ' + single,
      hero.best.slice(0,n),hand.best.slice(0,n)]
  }
  if (!r) return ['High card','Compare from the top until a rank differs. ' + single,
    hero.best.slice(0,i+1),hand.best.slice(0,i+1)]
  if (r === 5) return ['Flush ranks','Two flushes. Compare from the top until a rank differs. ' + single,h,o]
  if (r === 4 || r === 8) return ['Higher straight','Compare the tops of the two runs. ' + single,h,o]
  if (r === 6) return ['Full house', (i ? 'The three match, so compare pairs. ' : 'Compare the three before the pair. ') + group,h,o]
  if (r === 2) return ['Two pair',(i ? 'The higher pairs tie. Compare the lower pairs. ' : 'Compare the higher pairs first. ') + group,h,o]
  if (r === 1) return ['Higher pair',group + ' Compare pairs before any extra cards.',h,o]
  return [win.name,group + ' The higher matching group wins.',h,o]
}

// A draw is a possibility. Only illustrate a card after checking both hands
// on that same hypothetical next board, including blockers and shared outs.
function drawExample(hero, hole, board, rest, samples, threats) {
  if (board.length !== 3 && board.length !== 4) return
  const used = new Set(samples.map(s => label(s.cards)))
  function draw(cards, hand, diff, next, made) {
    const yours = diff < 0
    const leading = yours ? hand : hero
    const reason = (yours ? 'Their ' : 'Your ') + kind[leading.rank] + ' leads now. ' +
      shorthand(next) + ' would complete ' + (yours ? 'your ' : 'their ') + kind[made.rank] +
      ' and put ' + (yours ? 'you' : 'them') + ' ahead.'
    const four = made.best.filter(c => c !== next)
    const group = leading.best.slice(0,size[leading.rank])
    return {cards,hand,diff,draw:[upper(kind[made.rank]) + ' draw',reason, yours ? four : group, yours ? group : four]}
  }
  const ends = rest.map(c => ({c,hand:evaluate([...board,c,...hole])}))
  // Try the player's own draw first, looking for a hand it would overtake.
  for (const {c,hand:made} of ends) {
    if (made.rank <= hero.rank || ![4,5,8].includes(made.rank)) continue
    for (const {cards,hand,diff} of threats) {
      if (cards.includes(c) || used.has(label(cards))) continue
      if (compare(made,evaluate([...board,c,...cards])) > 0) return draw(cards,hand,diff,c,made)
    }
  }
  // Opposing draws can be found from the suits and ranks already on the
  // board. Try two cards of one suit or two ranks from the same five-card run.
  const pools = []
  for (const suit of 'shdc') {
    const count = board.filter(c => c[1] === suit).length
    if (count === 2 || count === 3) {
      const pool = rest.filter(c => c[1] === suit).slice(0,4)
      if (count === 3) pool.push(rest.findLast(c => c[1] !== suit))
      pools.push(pool)
    }
  }
  for (let hi=14; hi>=5; hi--) {
    const run = [hi,hi-1,hi-2,hi-3,hi===5 ? 14 : hi-4]
    const gaps = run.filter(n => !board.some(c => rank(c) === n))
    if (gaps.length === 2 || gaps.length === 3) {
      const pool = gaps.map(n => rest.find(c => rank(c) === n)).filter(Boolean)
      if (gaps.length === 2) pool.push(rest.findLast(c => !run.includes(rank(c))))
      pools.push(pool)
    }
  }
  for (const pool of pools) {
    for (let i=0; i<pool.length; i++) {
      for (let j=i+1; j<pool.length; j++) {
        const cards = [pool[i],pool[j]].sort((a,b) => rank(b)-rank(a))
        if (used.has(label(cards))) continue
        const hand = evaluate([...board,...cards]), diff = compare(hero,hand)
        if (diff <= 0 || hand.rank >= 4) continue
        for (const {c,hand:future} of ends) {
          if (cards.includes(c)) continue
          const made = evaluate([...board,c,...cards])
          if ([4,5,8].includes(made.rank) && compare(made,future) > 0) return draw(cards,hand,diff,c,made)
        }
      }
    }
  }
}

function describe(hero, sample, board, hole) {
  const {cards,hand,diff} = sample
  const [concept,reason,h,o] = sample.draw || explain(hero,sample,board)
  const links = []
  function connect(a,b) {
    // Both private cards stay lit when a direct line would cross the board.
    if (board.length && hole.includes(a) && cards.includes(b)) return
    if (a !== b && !links.some(pair => pair.includes(a) && pair.includes(b))) links.push([a,b])
  }
  function linkGroup(group,r,draw) {
    // Connect a set via its shared card, including both members of the pocket pair.
    if (r === 3 && !draw && board.includes(group[0]) && !board.includes(group[1])) {
      connect(group[1],group[0])
      connect(group[2],group[0])
      return
    }
    for (let i=1; i<group.length; i++) {
      if (draw || [4,5,8].includes(r) || rank(group[i-1]) === rank(group[i])) connect(group[i-1],group[i])
    }
  }
  linkGroup(h,hero.rank,sample.draw && diff<0)
  linkGroup(o,hand.rank,sample.draw && diff>0)
  if (concept === 'Kicker' || concept === 'High card') connect(h.at(-1),o.at(-1))
  if (!board.length && hero.rank === 0 && hand.rank === 0 && diff) {
    const i = hero.values[0] === hand.values[0] ? 1 : 0
    connect(h[i],o[i])
  }
  if (!diff && !links.length) h.forEach((card,i) => connect(card,o[i]))
  return {cards,label:label(cards),result:diff>0?'win':diff<0?'lose':'tie',reason,concept,
    heroName:hero.detail,otherName:hand.detail,hero:hole.filter(c => h.includes(c)),other:cards.filter(c => o.includes(c)),
    board:board.filter(c => h.includes(c) || o.includes(c)),links}
}

// Cache only one public position. Copy the very small result so an animation
// changing its list of highlighted cards cannot affect a later explanation.
let last
export function scenarios(v) {
  const hole = v.players[0].cards, board = v.board
  if (hole.length !== 2) return []
  const key = [...hole,...board].join('')
  if (last?.key !== key) {
    const hero = evaluate([...board,...hole])
    const rest = pack.filter(c => !hole.includes(c) && !board.includes(c))
    const {samples,threats} = examples(hero,board,rest)
    const draw = drawExample(hero,hole,board,rest,samples,threats)
    if (draw) samples.push(draw)
    const items = samples.map(s => describe(hero,s,board,hole))
    const names = items.map(s => s.label)
    for (const item of items) {
      if (names.indexOf(item.label) !== names.lastIndexOf(item.label)) item.label = item.cards.map(shorthand).join(' ')
    }
    last = {key,items}
  }
  return last.items.map(s => ({...s,cards:[...s.cards],hero:[...s.hero],other:[...s.other],
    board:[...s.board],links:s.links.map(pair => [...pair])}))
}
