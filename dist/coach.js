// Public-information tutor. A chip result is deliberately never an input to
// progress, assessment or the choice of a lesson.
import { compare, deck, evaluate } from './cards.js'
import { legal } from './engine.js'
import { personas } from './bots.js'

export const concepts = [
  {
    title: 'Cards & hand rankings',
    lesson: 'Hearts, diamonds, clubs and spades are suits. All four are equal. A pair means two cards of one rank, such as two queens. Any pair beats a hand with only high cards.',
    tip: 'Name your two cards aloud. Are they the same rank, the same suit or neither?'
  },
  {
    title: 'Your best five',
    lesson: 'Use any five from your two private cards and the shared cards. You can use both, one or neither of your own. A spare card that breaks a tie is called a kicker.',
    tip: 'Count exactly five. A sixth card never breaks a tie.'
  },
  {
    title: 'Around the table',
    lesson: 'Two automatic bets, the blinds, start the pot. Bet before the shared cards, then after the first three (flop), the fourth (turn) and the fifth (river). The remaining players compare hands at showdown.',
    tip: 'Find the dealer button and the two blinds before looking at your cards.'
  },
  {
    title: 'Your options',
    lesson: 'Check to pass for free. Bet to put chips in first. Facing a bet, fold to leave this hand, call to match it or raise to increase it. All-in means risking your whole stack.',
    tip: 'Check the cost to stay in. If it is zero, you can check instead of folding.'
  },
  {
    title: 'Starting hands',
    lesson: 'Big pairs and high cards that work together are good starts. Matching suits help make a flush. Neighbouring ranks help make a straight. Small, disconnected cards often need a lot of help.',
    tip: 'Before paying, name two different ways your cards could make a strong hand.'
  },
  {
    title: 'Position',
    lesson: 'The dealer button moves clockwise. After the flop, action starts to its left. Acting late lets you see what others do before risking chips. With two players, the dealer posts the small blind and acts first before the flop.',
    tip: 'Look around the table. Who still gets to act after you?'
  },
  {
    title: 'Reading the board',
    lesson: 'Everyone can use the shared cards, also called the board. Three of one suit make a flush possible. A pair on the board can help someone make a full house.',
    tip: 'Imagine the two private cards that would fit this board best.'
  },
  {
    title: 'Draws & outs',
    lesson: 'A draw is an unfinished hand. The unseen cards that complete it are outs. Four hearts among your cards and the flop leave nine hearts out of 47 unseen cards. A better hand can still lose.',
    tip: 'Count a card only once, even if it completes two different draws.'
  },
  {
    title: 'Pot odds',
    lesson: 'If it costs 10 to call with 30 in the pot, the new total is 40. With no more betting, you need an average share of 10 out of 40, or 25%, to break even. Ties count for your share.',
    tip: 'Divide the cost by the pot after calling. Chips you put in earlier are already in the pot.'
  },
  {
    title: 'Bluffs & habits',
    lesson: 'A bluff aims to make a better hand fold. It works less often against players who call frequently. One large bet is only a clue. Watch which hands people show after betting.',
    tip: 'Before bluffing, name a better hand that might actually fold.'
  },
  {
    title: 'Possible hands',
    lesson: 'Think of several hands an opponent could have. This set is their range. Each bet, check and shared card changes which hands seem likely. You rarely know their exact cards.',
    tip: 'Name one hand you beat and one that beats you. Would both take these actions?'
  },
  {
    title: 'Poker night',
    lesson: 'Wait for your turn. Say “call” or “raise to 30” before moving chips. Put the chips in front of you in one motion. Keep folded cards face down and avoid discussing a hand while others are playing.',
    tip: 'Unsure of the price? Ask “How much to call?” before acting. At showdown, put both cards face up so the table can read your hand.'
  }
]

export function initProgress() {
  return concepts.map(() => ({ good: 0, bad: 0, recent: [] }))
}

export function record(progress, id, correct) {
  if (typeof correct !== 'boolean' || !progress[id]) return
  const p = progress[id]
  p[correct ? 'good' : 'bad']++
  p.recent = [...(p.recent || []), correct].slice(-5)
}

const recent = p => p.recent || []
const struggling = p => recent(p).slice(-3).filter(v => !v).length >= 2
const solid = p => recent(p).filter(Boolean).length >= 2 && !struggling(p)

export function focus(progress) {
  const weak = progress.findIndex(struggling)
  if (weak >= 0) return weak
  const next = progress.findIndex(p => !solid(p))
  if (next >= 0) return next
  // Once all lessons are familiar, revisit the least consistent one.
  const confidence = p => (p.good + 1) / (p.good + p.bad + 2)
  return progress.reduce((a, p, i) => confidence(p) < confidence(progress[a]) ? i : a, 11)
}

export function stage(progress) {
  const good = progress.reduce((sum, p) => sum + p.good, 0)
  const answers = progress.flatMap(recent)
  const score = answers.filter(Boolean).length / Math.max(1, answers.length)
  const breadth = progress.filter(solid).length
  const weak = progress.filter(struggling).length
  if (good < 6 || breadth < 2 || score < 0.6 || weak >= 2) return 1
  if (good >= 26 && breadth >= 7 && score >= 0.78 && !weak) return 3
  return 2
}

const value = card => '23456789TJQKA'.indexOf(card[0]) + 2
const words = ['','','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace']
const plural = v => v === 6 ? 'sixes' : words[v] + 's'
const pct = n => +(n * 100).toFixed(1) + '%'
const chip = n => n === 1 ? 'chip' : 'chips'
const lower = str => str.toLowerCase()

// Compare with all other two-card holdings that are possible *right now*.
// This detects a shared best hand and real counterexamples, even on unusual
// boards. No future cards, actual opponents' cards or deck order enter here.
// These combinations are not weighted for betting, so they are not win odds.
let cache
function readBoard(hole, board) {
  const cards = [...hole, ...board]
  const key = cards.join('')
  if (cache?.key === key) return cache
  const mine = evaluate(cards)
  const unseen = deck().filter(card => !cards.includes(card))
  let ahead = 0, tied = 0, threat, draw = 0, flush = 0, straight = 0, stronger = 0
  let weaker, better
  const threats = new Map()
  for (let i = 0; i < unseen.length; i++) {
    const a = unseen[i]
    if (board.length < 5) {
      const next = evaluate([...cards, a])
      if (next.rank > mine.rank) {
        stronger++
        const shared = board.length === 4 && !compare(next, evaluate([...board, a]))
        if (!shared && (next.rank === 4 || next.rank === 5 || next.rank === 8)) {
          draw++
          if (next.rank !== 4) flush++
          if (next.rank !== 5) straight++
        }
      }
    }
    for (let j = i + 1; j < unseen.length; j++) {
      const b = unseen[j]
      const other = evaluate([a, b, ...board])
      const order = compare(other, mine)
      // Keep examples on either side of our hand, without another pass over
      // the deck. A difference of just one kicker can change the winner.
      if (order < 0 && (!weaker || compare(other, weaker.other) > 0)) weaker = {a, b, other}
      if (order === 0) tied++
      if (order > 0) {
        if (!better || compare(other, better.other) < 0) better = {a, b, other}
        ahead++
        const match = threats.get(other.rank) || { n: 0, a, b, other }
        match.n++
        threats.set(other.rank, match)
      }
    }
  }
  for (const candidate of threats.values()) {
    if (!threat || candidate.n > threat.n) threat = candidate
  }
  const total = unseen.length * (unseen.length - 1) / 2
  const onBoard = board.length === 5 && !compare(mine, evaluate(board))
  const drawName = flush && straight ? 'straight or flush' : flush ? 'flush' : 'straight'
  cache = { key, mine, onBoard, threat, weaker, better, stronger, draw, drawName, unseen: unseen.length,
    behind: ahead / total, cannotLose: !ahead, chop: tied === total }
  return cache
}

function positionInfo(g) {
  const n = g.players.length
  const role = g.dealer === 0 ? 'dealer' : g.sbSeat === 0 ? 'small blind' :
    g.bbSeat === 0 ? 'big blind' : null
  const order = []
  for (let i = 1; i <= n; i++) {
    const seat = (g.dealer + i) % n
    const p = g.players[seat]
    if (seat === 0 || (!p.folded && p.stack > 0)) order.push(seat)
  }
  const after = order.length - 1 - order.indexOf(0)
  const last = after === 0
  const intro = role ? 'You’re the ' + role + '. ' : ''
  const position = order.length === 1
    ? 'No one else has chips left to bet. You only need to decide whether to match the price.'
    : intro + (last
      ? 'You have last position after the flop. See how others act before you commit chips.'
      : (after === 1 ? 'One player has' : after + ' players have') +
        ' position on you after the flop. They can see your choice before making theirs.')
  return { position, last }
}

function priceInfo(g, l) {
  const me = g.players[0]
  if (!l.call) return { price: 0, risk: 'You can check for free. Betting puts extra chips at risk and gives an opponent a chance to raise if they have enough left.' }
  const covered = me.total + l.call
  const eligible = g.players.reduce((sum, p) => sum + Math.min(p.total, covered), 0)
  const potAfterCall = eligible + l.call
  const price = l.call / potAfterCall
  const risk = 'Call ' + l.call + ' to play for ' + potAfterCall +
    ' including your call. ' + (eligible < g.pot ? 'This excludes chips you can’t win. ' : '') +
    'If betting stops here, you need an average share of ' + pct(price) + ' to break even.'
  return { price, risk, potAfterCall }
}

// A caller or a fold can follow the wager before the action reaches us.
// For a raise, "to" includes any chips already paid on this street.
function latestWager(g) {
  const i = g.history.findLastIndex(e => e.street === g.street && (e.type === 'bet' || e.type === 'raise'))
  const action = g.history[i]
  if (!action || action.seat === 0) return null
  const name = personas[action.seat - 1].name
  const before = g.history.slice(i).reduce((pot, e) => pot - e.amount, g.pot)
  const text = action.type === 'raise' ? name + ' raised to ' + action.to + '.'
    : name + ' bet ' + action.amount + ' into ' + before + '.'
  return {name, text}
}

function preflop(hole, g, l, last, opponents) {
  const [hi, lo] = hole.map(value).sort((a,b) => b - a)
  const pair = hi === lo, suited = hole[0][1] === hole[1][1]
  const late = last || opponents === 1
  const premium = pair ? hi >= 11 : hi === 14 && (lo === 13 || (lo === 12 && suited))
  const strong = premium || (pair ? hi >= 8 : hi + lo >= 25 || (suited && lo >= 10 && hi >= 12))
  const playable = strong || pair || (hi >= 12 && lo >= 10) ||
    (hi === 14 && (suited || lo >= 9 || late)) || (suited && hi - lo <= 2 && lo >= 4) ||
    (late && ((hi === 13 && suited) || hi - lo === 1 && lo >= 7))
  const label = pair ? 'two ' + plural(hi) : words[hi] + ' and ' + words[lo] + (suited ? ' of one suit' : '')
  const bigRaise = g.current > 4 * g.bb || (l.call > g.bb && l.call >= g.players[0].stack * 0.3)
  const cheap = g.current <= g.bb
  const build = strong && cheap || premium && (hi >= 13 && pair || !bigRaise)
  const stay = premium || strong && !bigRaise || playable && (cheap || g.current <= 3 * g.bb && !bigRaise && (late || pair || suited))
  const reason = !stay && playable
    ? 'These cards have potential at a modest price. A raise makes it expensive to find out whether the flop will help.'
    : pair
    ? (strong ? 'You start with a strong pair. Charging others to see the flop can build a pot while you’re likely ahead.' :
      'A small pair is already a hand, but higher cards often arrive. A low price helps if you’re hoping to make three of a kind.')
    : strong
      ? 'High cards can make a strong pair with a good kicker. That gives you ways to win even without making a straight or flush.'
      : playable
        ? (suited && hi - lo <= 2
          ? 'Matching suits give you a route to a flush. These ranks are close enough for a straight too. Keep the price modest.'
          : 'These cards have potential at a modest price. Be ready to let them go if the price rises or the flop misses you.')
        : 'These cards rarely make a strong pair together. Save chips for cards that work better together unless you can check for free.'
  return { label, build, strong, stay, reason, cheap, premium, bigRaise, playable, pair }
}

function postflop(hole, board, g, l, price, opponents) {
  const info = readBoard(hole, board)
  const { mine, behind, onBoard, draw, unseen, chop, cannotLose } = info
  const [main] = mine.values
  const pair = mine.rank === 1 && hole.some(card => value(card) === main)
  const high = Math.max(...board.map(value))
  const top = pair && main >= high
  const sharedOnly = onBoard || mine.rank === 1 && !pair
  const made = !sharedOnly && (mine.rank >= 2 || top)
  const dangerous = behind > (opponents >= 3 ? 0.14 : 0.25)
  const drawFair = draw > 0 && draw / unseen >= price
  const free = !l.call
  const huge = l.call >= g.players[0].stack * 0.45 || price >= 0.36
  const build = !chop && (cannotLose || made && !dangerous &&
    (free && behind <= 0.12 || mine.rank >= 2 && behind < 0.035 && !huge))
  const stay = cannotLose || made && !dangerous && (!huge || behind < 0.06) ||
    drawFair || (!sharedOnly && (pair || mine.rank >= 2) && price <= 0.18 && behind < 0.42) ||
    (opponents === 1 && !onBoard && behind < 0.32 && price < 0.19) ||
    (onBoard && opponents === 1 && behind < 0.17 && price < 0.1)
  const label = onBoard ? 'the board’s ' + lower(mine.name) : lower(mine.detail)
  let reason
  if (chop) reason = 'The five shared cards give every player the same unbeatable hand. Stay in to collect your share of the pot.'
  else if (cannotLose) reason = 'No other hand can beat yours right now. ' +
    (!l.canRaise ? 'Calling keeps you in the pot.' :
      (free ? 'Betting' : 'Raising') + ' can win extra chips if a weaker hand calls.')
  else if (onBoard) reason = 'Your private cards don’t improve the five shared cards. ' +
    (stay ? 'The price is low enough to consider calling for a split.' : 'Anyone still in has at least your hand, and someone could have better.')
  else if (draw && !made) reason = free
    ? 'You have a draw. Checking keeps your chips safe while you wait for a chance to complete it.'
    : drawFair ? 'The price leaves room to chase your draw. Think about whether completing it would actually give you the best hand.'
    : 'The chance to complete your draw on the next card is below the share this call needs. Another bet could make the wait even more expensive.'
  else if (sharedOnly) reason = 'Everyone can use the same pair. A higher kicker or a second pair could put an opponent in front.'
  else if (top && build) reason = (main > high
    ? 'Your pair is higher than every shared card. ' : 'You paired the highest shared card. ') +
      'A modest bet can earn you chips from lower pairs without scaring them off.'
  else if (made && !dangerous) {
    const strength = top && main > high
      ? 'Your ' + plural(main) + ' beat a pair of ' + plural(high) + '. ' : ''
    reason = free ? 'A bet gives weaker hands a chance to pay you. Which of them might call?'
      : !stay ? 'Calling costs ' + l.call + '. Which weaker hands would risk this much?'
      : build && l.canRaise ? 'Raising lets you earn more if a weaker hand calls.'
      : strength + 'Calling ' + l.call + (l.canRaise
        ? ' keeps weaker hands in play. A raise might chase them away.'
        : ' gives you a chance to beat a weaker hand or catch a bluff.')
  }
  else if (pair || mine.rank >= 2) reason = 'A hand like ' + cardText(info.better.a) + ' ' +
    cardText(info.better.b) + ' beats you. ' + (free ? 'Checking keeps the pot small for now.'
      : 'Before paying ' + l.call + ', think of a weaker hand that might also bet here.')
  else reason = free ? 'You have no pair. You can check without risking more chips.'
    : 'You have no pair. Would someone bet this amount with a hand you can beat?'
  return { ...info, build, stay, made, dangerous, huge, label, reason, pair }
}

export function cardText(card) {
  return (card[0] === 'T' ? '10' : card[0]) + ({ s: '♠', h: '♥', d: '♦', c: '♣' })[card[1]]
}

function threatText(info, aggressive, opponents) {
  if (info.chop) return 'Nobody can beat the board. Every player still in the hand is entitled to a share of the pots they entered.'
  if (info.cannotLose) return 'You have the strongest possible hand on these shared cards. Think about which weaker hands might pay to see it.'
  const clue = aggressive
    ? 'A bet can signal strength or a bluff. '
    : opponents > 1 && info.threat ? 'With several players, someone may have hit these cards. ' : ''
  if (info.threat) {
    const { a, b, other } = info.threat
    return clue + 'For example, ' + cardText(a) + ' and ' + cardText(b) + ' would beat you with ' +
      (other.rank === 1 ? 'a ' : '') + lower(other.detail) + '.'
  }
  if (info.pair && info.premium) return clue + 'A smaller pair might call. Two high cards can also stay in and improve on the flop.'
  return clue + 'Consider a pair or two high cards. Either could be ahead. Watch how the betting changes after the flop.'
}

function improveText(info, board, hole) {
  if (!board.length) {
    if (info.pair) return 'Two more ' + plural(value(hole[0])) + ' are unseen. Just one of them would give you at least three of a kind.'
    return 'A shared ' + words[value(hole[0])] + ' or ' + words[value(hole[1])] +
      ' would pair one of your cards. Everyone else can use that same card too.'
  }
  if (board.length === 5) return 'The river is the final shared card. Compare your best five with the hands an opponent might show.'
  if (!info.stronger) return 'No next card can move you into a higher hand category. Check whether a shared card could still change who is ahead.'
  const n = info.draw || info.stronger
  return n + ' of ' + info.unseen + ' unseen cards (' + pct(n / info.unseen) + ') ' +
    (info.draw ? 'make a ' + info.drawName + ' using your cards' : 'give you a higher hand category') +
    ' on the next card. That’s your chance of improving. An opponent could still win.'
}

function orientation(g) {
  if (g.street === 'preflop') {
    const blinds = g.history.filter(e => e.type === 'sb' || e.type === 'bb')
    const amounts = blinds.map(e => e.amount).join(' and ')
    return 'You get two private cards. The blinds are automatic bets of ' + (amounts || g.sb + ' and ' + g.bb) + ' to start the pot.'
  }
  return {
    flop: 'The flop is the first three shared cards. Combine them with your two to make your first five-card hand.',
    turn: 'The turn is the fourth shared card. You now have six cards to choose from. Only the best five count.',
    river: 'The river is the fifth and last shared card. After this betting round, the remaining players compare their best five.',
    done: 'The hand is over. Judge each choice using only the cards you knew at the time.'
  }[g.street]
}

export function advise(g) {
  const me = g.players[0]
  const hole = me.cards
  const l = legal(g)
  const { price, risk, potAfterCall } = priceInfo(g, l)
  const wager = l.call ? latestWager(g) : null
  const { position, last } = positionInfo(g)
  const opponents = g.players.slice(1).filter(p => !p.folded).length
  const pre = g.street === 'preflop'
  const info = pre ? preflop(hole, g, l, last, opponents)
    : postflop(hole, g.board, g, l, price, opponents)
  const aggressive = g.history.some(e => e.seat !== 0 && e.street === g.street &&
    (e.type === 'bet' || e.type === 'raise'))
  const reason = (wager ? wager.text + ' ' : '') + info.reason
  const threat = threatText(info, aggressive, opponents)
  const improve = improveText(info, g.board, hole)
  const event = orientation(g)
  const allInCall = l.call === me.stack
  const id = info.chop || info.onBoard ? 1 :
    (pre && !info.cheap || !pre && info.huge) ? 8 :
    info.draw && !info.made ? 7 :
    pre && l.check ? 2 :
    pre ? (info.pair ? 0 : last && info.playable && !info.strong ? 5 : 4) :
    aggressive && info.dangerous ? 10 :
    info.made ? 6 : last ? 5 : opponents === 1 && g.street === 'river' ? 9 : 3
  const limpers = g.history.filter(e => e.type === 'call' && e.street === 'preflop').length
  const target = pre ? (g.current > g.bb ? 3 * g.current : g.bb * (3 + limpers))
    : g.current + Math.ceil((g.pot + l.call) / 2)
  const to = Math.max(l.min, Math.min(l.max, target))
  const build = info.build && l.canRaise
  const suggested = build ? {type: 'raise', to} :
    { type: l.check ? 'check' : info.stay ? 'call' : 'fold' }
  const shortName = info.label
  const state = pre ? 'You have ' + shortName + (info.pair && info.strong ? ', a strong pair' : '') + '. ' :
    info.chop ? 'Everyone has the same unbeatable five. ' :
    info.onBoard ? 'Your best five are the shared cards. ' :
    shortName[0].toUpperCase() + shortName.slice(1) + '. '
  const cost = !l.call ? 'You can check for free.' : allInCall
    ? 'Calling risks your last ' + l.call + ' ' + chip(l.call) + '.' : 'It costs ' + l.call + ' to stay in.'
  let instruction, say
  if (build) {
    instruction = to === l.max ? 'Consider going all-in.' :
      g.current ? 'Try raising to ' + to + '.' : 'Try betting ' + to + '.'
    say = to === l.max ? 'All-in' : g.current ? 'Raise to ' + to : 'Bet ' + to
  } else if (l.check) {
    instruction = 'Try checking for free.'
    say = 'Check'
  } else if (info.stay) {
    instruction = 'Consider calling.'
    say = 'Call'
  } else {
    instruction = 'Consider folding.'
    say = 'Fold'
  }
  const drawHint = !pre && info.draw && !info.made ? 'One card could make a ' + info.drawName + '. ' : ''
  const actionText = (build || l.call ? cost + ' ' : '') + instruction
  const short = state + (state.length + drawHint.length + actionText.length <= 130 ? drawHint : '') + actionText
  const prompt = state + (l.call ? 'Would you pay ' + l.call + ' to stay in? Why?' :
    'What would you gain by betting instead of checking?')
  const response = { short, prompt, reason, position, threat, improve, risk, id, suggested, event, say }
  if (g.actor !== 0) {
    response.short = response.prompt = 'Wait for your turn. Watch what each player does.'
    response.say = ''
    response.suggested = null
  }
  return { response, l, info, pre, price, potAfterCall, wager }
}

export function explain(g) { return advise(g).response }

// Evaluate the choice using the exact same public state as the suggestion.
// null is a defensible alternative or an ambiguous trade-off. It adds no
// positive or negative evidence. We don't infer intent from a button press.
export function assess(g, action) {
  const { response, l, info, pre, price } = advise(g)
  const { id, suggested } = response
  const result = (good, feedback, concept = id) => ({ id: concept, good, feedback })
  if (!suggested) return result(null, 'You can act only when the turn comes to you.', 11)
  const river = g.street === 'river'
  const strong = info.premium || info.cannotLose || info.made && !info.dangerous
  if (action.type === 'fold') {
    if (!l.call) return result(false, 'You gave up a free option. Checking costs nothing and keeps your chance to win.', 3)
    if (info.cannotLose) return result(false, 'You folded the strongest possible hand on this board. No one could beat it at that moment.', 1)
    if (pre && info.premium && (!info.bigRaise || info.pair && value(g.players[0].cards[0]) === 14)) {
      return result(false, 'You let a premium starting hand go. At this price, staying in gives that strength a chance to pay off.', 4)
    }
    if (suggested.type === 'fold') {
      if (info.draw) return result(true, 'You saved chips. Completing your draw on the next card alone was unlikely to justify this price.', 7)
      if (info.onBoard) return result(true, 'You recognised the risk. Your cards cannot beat the board, but someone else’s can.', 1)
      return result(true, 'You kept ' + l.call + ' ' + chip(l.call) + ' for a better opportunity. Folding can be a sound decision even if the next card would have helped.')
    }
    if (info.huge || info.bigRaise || !strong) return result(null, 'You limited your risk. Consider the price too. A small call can be worth it when several cards help.')
    return result(false, 'You folded a strong hand for the price. Before letting it go, try naming two worse hands that might bet.')
  }
  if (action.type === 'check') {
    if (suggested.type === 'check') return result(true, river
      ? 'You kept the pot small and gave yourself a chance to win without risking more chips.'
      : info.draw ? 'You chose the free option with a draw. Reassess the cost if anyone bets.'
        : 'You stayed in for free. If others bet, you can weigh the price then.')
    return result(null, 'You kept the pot small. With this much strength, a modest bet might also get paid by weaker hands.')
  }
  if (action.type === 'call') {
    if (info.chop) return result(true, 'You protected your share. Everyone who stays in has the same unbeatable five cards.', 1)
    if (suggested.type === 'raise') return result(null, 'You kept the cost down. Raising could also build a larger pot while you are strong.')
    if (suggested.type === 'call') {
      if (info.onBoard) return result(true, 'You paid a small price for a possible split. Nobody can show a hand weaker than the shared five.', 1)
      if (info.draw && !info.made) return result(true, 'You took a reasonable price for your draw. Completing it is still no guarantee of winning.', 7)
      return result(true, 'You matched the price without increasing it. That keeps weaker hands in while limiting what you risk now.')
    }
    if (info.draw && price > info.draw / info.unseen) return result(false,
      'You paid more than the next-card draw alone supports. You’d need other ways to win or more chips later to justify it.', 8)
    if (pre && info.playable && !info.bigRaise || strong || !pre && info.behind < 0.4) {
      return result(null, 'You chose to see more. Ask which weaker hands would bet this amount before paying the same price again.')
    }
    if (info.onBoard) return result(false, 'You paid for a possible tie at best. Your private cards add nothing to the shared five.', 1)
    return result(false, 'You risked ' + l.call + ' ' + chip(l.call) + ' with a weak hand for this price. Folding keeps those chips for a stronger spot.')
  }
  const large = action.to - g.current > 1.5 * (g.pot + l.call)
  if (info.chop) return result(null, 'You could split the pot by calling. Betting more only gains chips if someone folds.', 1)
  if (suggested.type === 'raise') {
    if (large) return result(null, 'You backed a strong hand. A smaller amount might tempt weaker hands to stay in.')
    if (pre) return result(true, 'You raised with strong starting cards. Others now have to pay more to see the flop.')
    if (g.street === 'flop') return result(true, 'You bet while ahead of many possible hands. You gave weaker hands a price they might still pay.')
    if (g.street === 'turn') return result(true, 'You charged opponents to see the last card. A bad river won’t undo a well-priced bet.')
    return result(true, 'You bet for value. A weaker hand might still pay to see the showdown.')
  }
  if (strong) return result(null, 'You aimed to build the pot. Check which worse hands might call and which stronger ones could raise again.')
  if (info.draw) return result(large ? false : null, 'You can win if they fold or if your draw hits. Weigh both chances before risking a large amount.', 9)
  if (pre && info.playable && !large) return result(null, 'You put pressure on the table. Have a plan for what to do if another player raises again.', 5)
  return result(large ? false : null, large
    ? 'You risked a lot relative to the pot. A bluff this large needs a convincing reason to expect folds.'
    : 'You may get a fold. Before bluffing, ask which better hands would actually give up at this price.', 9)
}

// A student can state an intention before committing. Respond to that reason
// independently of the action score. Inputs have the same limits as assess().
export function intentions(type) {
  return {
    fold:['Save chips','Bad position','I’m unsure'],
    check:['Keep it small','Set a trap','I’m unsure'],
    call:['I may lead','Chase a draw','I’m unsure'],
    raise:['Get called','Make them fold','I’m unsure']
  }[type]
}
export function reflect(g,action,choice) {
  const hint=explain(g)
  const n=g.players.filter(p=>!p.folded).length-1
  if(choice===2)return hint.reason
  if(action.type==='check')return choice?
    'A trap relies on someone betting after you. If everyone checks, you miss a chance to get paid.':
    'Checking costs nothing. Keep a plan for what to do if another player bets.'
  if(action.type==='fold')return choice?
    hint.position+' Position matters, but weigh your cards and the price too.':
    legal(g).check?'You could keep every chip by checking and still be in the hand.':
    'Saving chips can be useful. Remember that money already in the pot belongs to the pot.'
  if(action.type==='raise')return choice?
    n>1?'A bluff needs every better hand to fold. With '+n+' opponents, getting through all of them is harder.':
    'Name a stronger hand that would fold. A player who often calls may be the wrong person to bluff.':
    'Which weaker hands would pay this amount? '+hint.reason
  if(choice===0)return 'Even if you are ahead, ask what hands would bet. '+hint.threat
  if(g.street==='river')return 'There are no more cards coming. A draw cannot improve now, so judge the hand you already have.'
  if(g.street==='preflop')return 'The shared cards are still unknown. '+hint.improve
  return hint.improve+' '+hint.risk
}
