// Five short lessons for a paused decision. The same public view and hand
// analysis drive the coach, the preview and a later replay.
import { advise, cardText } from './coach.js'
import { personas } from './bots.js'

const name = seat => personas[seat - 1].name
const show = hand => cardText(hand.a) + ' ' + cardText(hand.b)

function position(v, l, live) {
  const seat = !v.dealer ? 'You’re the dealer.' : !v.sbSeat ? 'You’re the small blind.'
    : !v.bbSeat ? 'You’re the big blind.' : v.dealer === 1 ? 'You’re one seat before the dealer.'
    : 'You’re ' + v.dealer + ' seats before the dealer.'
  const able = live.filter(i => v.players[i].stack)
  const pending = able.filter(i => !v.players[i].acted || v.players[i].bet < v.current)
  if (l.call === v.players[0].stack)
    return seat + ' Calling puts you all-in. You won’t need to act again this hand.'
  if (pending.length) {
    const who = pending.length === 1 ? name(pending[0]) + ' still has' : pending.length + ' players still have'
    return seat + ' ' + who + ' a turn after you. They get to see your move first.'
  }
  const closes = l.check ? 'Checking' : 'Calling'
  if (!able.length || v.street === 'river')
    return seat + ' ' + closes + ' ends the betting.'
  // On the next street the first active seat left of the button goes first.
  const after = able.filter(i => i <= v.dealer)
  const next = {preflop:'flop', flop:'turn', turn:'river'}[v.street]
  const order = after.length ? name(after[0]) + ' acts after you' : 'You act last'
  return seat + ' ' + closes + ' ends this round. ' + order + ' on the ' + next + '.'
}

function ranges(who, {info, pre, wager}) {
  if (pre) return wager
    ? who + ' might raise with a big pair or ace-king. The same raise can mean different hands.'
    : who + ' could hold a small pair or two high cards. The blinds alone tell you very little.'
  if (info.chop) return 'Everyone can use the same five shared cards. No private cards can improve that hand.'
  const {weaker, better} = info
  if (!better) return 'Nothing beats you now. Even if ' + who + ' held ' + show(weaker) + ', you’d be ahead.'
  if (!weaker) return who + ' could hold ' + show(better) + '. The best you can do on these cards is tie.'
  return 'You beat ' + show(weaker) + ' but lose to ' + show(better) + ' right now. ' + who + ' could hold either.'
}

function bluff(v, live, who, {l, info, pre}) {
  const allIn = live.find(i => !v.players[i].stack)
  if (allIn) return name(allIn) + ' is all-in and can’t fold. You need a winning hand or a tie for that pot.'
  if (!l.canRaise) return 'You can only call or fold. Could ' + who + ' be trying to get you to fold a better hand?'
  if (info.chop) return 'Everyone can play the same five. A bluff needs someone to fold a guaranteed share.'
  if (info.premium || info.weaker && (info.cannotLose || info.made && !info.dangerous))
    return 'You’d like ' + who + ' to call with ' + (pre ? 'a weaker hand' : show(info.weaker)) +
      '. A bluff aims to make a stronger hand fold.'
  if (live.length > 1) return 'You face ' + live.length + ' players. Even if ' + who + ' folds, someone else could call your bluff.'
  if (info.draw) return 'A bluff wins if ' + who + ' folds. If they call, you could still make a ' + info.drawName + '.'
  if (who === 'Theo') return 'Theo often calls. Which better hand could you realistically get him to fold here?'
  if (v.street === 'river') return 'No cards left to come. Would ' + who + ' fold a better hand like ' + show(info.better) + '?'
  return 'Before bluffing, name a better hand ' + who + ' might fold. Does your betting so far suggest strength?'
}

function price(v, {l, price, potAfterCall}) {
  if (!l.call) return 'Checking is free. The pot stays at ' + v.pot + '.'
  const cost = potAfterCall < v.pot + l.call ? 'Call ' + l.call + ' for up to ' : 'Calling ' + l.call + ' makes '
  const percent = +(100 * price).toFixed(1) || +(100 * price).toPrecision(1)
  return cost + potAfterCall + '. If bets stop, ' + percent + '% of it covers your call.'
}

export function decisionLesson(v) {
  if (v.actor !== 0) return {read:'Wait for your turn.', position:'', ranges:'', bluff:'', price:''}
  const choice = advise(v)
  const {wager, info, pre} = choice
  const live = v.players.flatMap((p, i) => i && !p.folded ? [i] : [])
  const who = wager?.name || name(live[0])
  const action = wager ? wager.text : pre ? 'The big blind is ' + v.bb + '.' : 'No bet yet on the ' + v.street + '.'
  const hand = pre ? info.label : info.mine.detail.toLowerCase().split(',')[0]
  const article = !pre && [1,4,5,8].includes(info.mine.rank) ? (/^[aeiou]/.test(hand) ? 'an ' : 'a ') : ''
  const cost = price(v, choice)
  const read = action + ' You have ' + article + hand + '.'
  return {
    read: read.length + cost.length < 128 ? read : action + ' ' + hand[0].toUpperCase() + hand.slice(1) + '.',
    position: position(v, choice.l, live),
    ranges: ranges(who, choice),
    bluff: bluff(v, live, who, choice),
    price: cost
  }
}
