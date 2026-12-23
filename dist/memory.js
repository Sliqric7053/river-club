import {restoreInsight} from './insight.js'
// Public curriculum. A prerequisite names a skill a learner can show, not a screen to visit.
const skill = (title, topic, requires, intro, alternate) => ({title, topic, requires, intro, alternate})
export const skills = {
  suit: skill('Suits', 0, [],
    'Each card has a number or letter and a symbol. The symbol is its suit. ♥ hearts and ♦ diamonds are red. ♠ spades and ♣ clubs are black.',
    'Imagine hiding the number so only the shape is visible. Two red shapes can be different suits. No suit is stronger than another.'),
  rank: skill('Card ranks', 0, [],
    'A card’s number or letter is its rank. From low to high we count 2 through 10, then J (jack), Q (queen), K (king) and A (ace).',
    'Look at the number or letter in the corner. A 9 ranks above an 8 whatever their symbols. Comparing five cards together is a separate step.'),
  pair: skill('Pairs', 0, ['rank'],
    'Two cards with the same number or letter make a pair. Their symbols differ because each card appears just once.',
    'Read the corners aloud, skipping the symbols. If you say the same rank twice, those two cards match.'),
  sequence: skill('Consecutive ranks', 0, ['rank'],
    'Cards are consecutive when each rank comes directly after the previous one. After 10 come jack, queen, king and ace.',
    'Count up one step at a time. If you say a number with no card to point to, the run has a gap. Repeating a number also breaks the run.'),
  straight: skill('Straights', 0, ['sequence'],
    'A hand is the five cards that count together. A straight has five ranks in a row with no gaps or repeats. The suits can differ.',
    'Read the ranks from low to high. An ace can finish 10–J–Q–K–A or start A–2–3–4–5. It cannot join king to two.'),
  flush: skill('Flushes', 0, ['suit'],
    'Five cards of one suit make a flush. The five symbols must match exactly. The numbers and letters can be far apart.',
    'Count hearts, diamonds, clubs and spades separately. Four hearts and a diamond are all red, but there are only four matching symbols.'),
  house: skill('Full houses', 0, ['pair'],
    'Three cards of one rank make three of a kind. With a pair of a different rank, that makes a full house.',
    'Imagine two groups by number or letter. One group must have three cards and the other two. Start by naming the group of three.'),
  order: skill('Hand rankings', 0, ['straight','flush','house'],
    'A hand is a group of five cards. Poker has an agreed order of hands. The stronger pattern wins even when the other hand has bigger numbers.',
    'Start with the pattern. Four equal ranks make four of a kind. A run all in one suit makes a straight flush. The rank chart shows which pattern beats which.'),
  five: skill('Your best five', 1, ['order','streets'],
    'The strongest group of five cards counts. It comes from your two private cards and the shared cards. You can use both, one or neither of your private cards.',
    'Imagine five spaces filled by the shared cards. A private card earns a space if it improves that group. A sixth card never counts.'),
  kicker: skill('Kickers', 1, ['five'],
    'With the same pair on each side, compare the other cards in each best five. The highest unmatched extra card breaks the tie. It is a kicker.',
    'Imagine hiding the matching pair. Compare the three remaining cards from high to low. Stop at the first difference. If all five ranks match, the hands tie.'),
  streets: skill('The deal', 2, [],
    'Everyone gets two private cards. If play continues, three shared cards appear (the flop), then one (the turn), then one more (the river).',
    'Count the cards in the middle. They belong to everyone. There is a round of betting before the flop and after each group of shared cards appears.'),
  pot: skill('The pot', 2, [],
    'Chips are play money. Your stack is what you still have. The pot is what everyone has put in so far. The winner collects it.',
    'Every contribution counts just once. The two forced starting bets, the small blind and big blind, are already in the pot. Unbet chips stay with each player.'),
  call: skill('Check, call or fold', 3, ['pot'],
    'A bet puts chips at stake. Call to match the price, or fold to leave this hand. When there is nothing to pay you can check and stay in for free.',
    'Look at the highest total put in this round. Subtract what you have already put in this round. That gap is the price to call, up to your remaining chips.'),
  raise: skill('Raising', 3, ['call'],
    'A raise increases the price to stay in. Say the total you want to reach this round. A full raise must add at least the last full increase.',
    'If a bet goes from 10 to 30, the increase is 20. A full raise would make it at least 50. You can also commit your whole stack, called going all-in.'),
  start: skill('Starting cards', 4, ['suit','pair','sequence','streets'],
    'Before any shared cards appear, look at your two private cards. Are they a pair, close in rank, high or the same suit? Each offers a different way to improve.',
    'Imagine what shared cards could help both private cards together. Even the strongest starting pair can be beaten by the end.'),
  position: skill('Position', 5, ['streets','call'],
    'Position is when you act. The dealer marker moves clockwise each hand. Before the flop, play starts to the left of the big blind. After it, the dealer acts last if still playing.',
    'Play moves clockwise. With just two players the dealer posts the small blind and acts first before the flop. Acting later gives you more information.'),
  danger: skill('Read the board', 6, ['five'],
    'The board is the set of shared cards. Look for matching suits, connected ranks and pairs. Think about what two private cards could add to those patterns.',
    'Imagine adding two possible rival cards to the shared cards. A possible threat is never proof a rival has it.'),
  outs: skill('Cards that help', 7, ['streets','straight','flush'],
    'An out is an unseen card that could improve your hand enough to win. Name the improvement you’re counting first. Count each card only once, even if it helps in two ways.',
    'A deck has 52 cards, 13 of each suit and four of each rank. Cross out what you can see. Which cards left would finish the pattern? Improving can still leave you behind.'),
  chance: skill('Chance of improving', 7, ['outs'],
    'Probability describes how often something happens over many tries. For the next card, divide the number of cards that help by all the cards you cannot see.',
    'Imagine 100 similar deals. A 20% chance means roughly 20 in 100 over time. Completing your pattern and actually winning can happen at different rates.'),
  odds: skill('Pot odds', 8, ['call','chance'],
    'Pot odds compare the call price with the pot. With no more betting, divide your cost by the pot after your call to find the share you need to break even.',
    'If the pot holds 30 and you add 10, the total is 40. Recovering 10 out of 40 on average covers your cost. That is one quarter, or 25%.'),
  reads: skill('Reading players', 9, ['position','raise','danger','chance'],
    'Watch repeated actions. A bluff tries to make better hands fold. A bet for value aims to get weaker hands to call. Consider how often a rival does each.',
    'Imagine a player who often calls. A bluff needs that player to fold. A strong hand may benefit from a call. One result tells you little about a pattern.'),
  range: skill('Possible hands', 10, ['danger','kicker','position','raise'],
    'A range is a set of hands a rival could hold. Start with the unseen cards and consider which combinations fit the actions you saw.',
    'Each exact card exists once. Remove the cards you can see, then try several possible pairs of private cards. A bet alone cannot reveal two exact cards.'),
  etiquette: skill('Poker night', 11, ['streets','raise','position'],
    'At a real table, wait for your turn and say your action clearly before moving any chips. Keep private cards hidden while the hand is in progress.',
    'Ask the dealer if the price or a house rule is unclear. At showdown, when betting is over and cards are compared, show both private cards to claim the pot.'),
  duel: skill('Who wins?', 12, ['kicker'],
    'Each player has a best five. Patterns decide first, then ranks within that pattern. Two players with equal best hands share the pot.',
    'Use the shared cards for both players. Compare only the five cards that count for each. Suits never break a tie.'),
}


const keys = Object.keys(skills)
const day = 86_400_000
const stages = ['unseen','introduced','demonstrated','assisted','independent','retained','reinforce','checking']
const kinds = ['intro','demo','attempt','reason','help','schedule']
const clean = (s,max=160) => typeof s === 'string' ? s.slice(0,max) : ''
const integer = n => Number.isSafeInteger(n) && n>=0 ? n : 0
const clamp = x => Math.max(0,Math.min(1,Number.isFinite(x)?x:0))
const confidence = value => ['high','low'].includes(value) ? value : null
const choices = (val,list) => list.includes(val)?val:list[0]
const list = a => Array.isArray(a)?a:[]
const mode = x => x==='visual'||x==='words'
const numbers = a => list(a).filter(n=>Number.isSafeInteger(n)&&n>=0).slice(-20)
function eventData(key, e, at){
  const ev = {key,at,kind:e.kind,variation:integer(e.variation),confidence:confidence(e.confidence),
    assistance:Math.min(4,integer(e.assistance)),diagnostic:e.diagnostic===true,transfer:e.transfer===true,
    eligible:e.eligible!==false,context:clean(e.context,100),reason:clean(e.reason,320),
    misconception:clean(e.misconception,100)||null,tested:clean(e.tested,100)||null}
  if(e.kind==='attempt'){
    if(typeof e.correct==='boolean')ev.correct=e.correct
    if(e.live===true)ev.live=true
    if(e.fresh===true)ev.fresh=true
    if(e.item)ev.item=integer(e.item)
    if(e.difficulty)ev.difficulty=Math.min(4,integer(e.difficulty))
    if(e.recall===true)ev.recall=true
  }
  if(e.kind==='reason'&&['considered','revisit','unclear'].includes(e.reflection))ev.reflection=e.reflection
  if(e.kind==='schedule')ev.when=integer(e.when)
  return ev
}
function restoredSkill(item={}){
  const s = {
    state:choices(item.state,stages), introduced:item.introduced===true,
    mastery:clamp(item.mastery), confidence:clamp(item.confidence),
    hints:Array.from({length:5},(_,i)=>integer(item.hints?.[i])),
    variations:numbers(item.variations),
    // Keep distinct tasks separate from their position in the exercise bank.
    seen:list(item.seen).filter(a=>integer(a?.id)&&integer(a?.variation)===a.variation)
      .slice(-48).map(({id,variation})=>({id,variation})),
    lastConfidence:confidence(item.lastConfidence),
    cue:mode(item.cue?.form)?{form:item.cue.form,at:integer(item.cue.at),item:integer(item.cue.item)}:null,
    after:list(item.after).filter(a=>mode(a?.form)&&typeof a.correct==='boolean'&&integer(a.at)===a.at)
      .slice(-16).map(a=>({form:a.form,at:a.at,correct:a.correct,guess:a.guess===true})),
    effects:list(item.effects).slice(-16).map(restoreEffect).filter(Boolean),
    guessedRight:Math.min(integer(item.guessedRight),integer(item.independent)),
    verified:Math.min(integer(item.verified??item.independent),integer(item.independent)),
    liveUnsure:Math.min(integer(item.liveUnsure),integer(item.liveSuccess)),
    recallRun:integer(item.recallRun??item.retained),
    misconceptions:list(item.misconceptions).filter(a=>clean(a?.name)).slice(-10).map(a=>({
      name:clean(a.name,100), count:integer(a.count), last:integer(a.last), confidence:clamp(a.confidence),
      resolved:a.resolved===true, checks:integer(a.checks), variations:numbers(a.variations), verified:numbers(a.verified)
    }))
  }
  for(const field of ['attempts','assisted','independent','incorrect','streak','transfer','transferAttempts',
    'last','lastSuccess','lastIndependent','next','reviews','retained','misses','help','demos','lowConfidence','highMisses',
    'lastRecall','lastCue','lastAttempt','lastMistake','scheduled','liveSuccess','liveAttempts','liveAssisted','liveHelped','challengeDepth']){
    s[field]=integer(item[field])
  }
  return s
}

// Keep the legacy table save and user settings separate from this versioned profile.
export function initMemory(source={}){
  const obj=source && typeof source==='object' && !Array.isArray(source)?source:{}
  const preferences={...obj.preferences,
    style:choices(obj.preferences?.style,['visual','brief','detail']),
    intensity:choices(obj.preferences?.intensity,['adaptive','guided','quiet','think'])}
  const events=list(obj.events).filter(e=>keys.includes(e?.key)&&kinds.includes(e.kind))
    .slice(-240).map(e=>eventData(e.key,e,integer(e.at)))
  const data=Object.fromEntries(keys.map(k=>[k,restoredSkill(obj.skills?.[k]||{})]))
  // Old saves already contain trustworthy answers. Use those when available,
  // leaving unobserved table answers and explicit recall dates unset.
  for(const key of keys){
    const s=data[key]
    if(!s.attempts || obj.skills?.[key]?.lastAttempt!=null)continue
    const recent=events.filter(e=>e.key===key)
    s.lastAttempt=recent.findLast(e=>e.kind==='attempt')?.at??s.lastIndependent
    s.lastMistake=recent.findLast(e=>e.kind==='attempt'&&!e.correct)?.at??0
    s.lastConfidence=recent.findLast(e=>e.kind==='attempt'&&e.confidence)?.confidence??null
    s.lastCue=recent.findLast(e=>e.kind==='help'||e.kind==='demo')?.at??0
  }
  const u=obj.undo
  const undo=keys.includes(u?.key)&&u.before?{key:u.key,at:integer(u.at),variation:integer(u.variation),before:restoredSkill(u.before)}:null
  const indices=Object.fromEntries(keys.filter(k=>Number.isSafeInteger(obj.indices?.[k])&&obj.indices[k]>=0&&obj.indices[k]<1e7).map(k=>[k,obj.indices[k]]))
  const flagged=list(obj.flagged).filter(f=>keys.includes(f?.key)&&integer(f.index)===f.index).slice(-30)
  return {...obj,insight9:restoreInsight(obj.insight9),version:1,skills:data,preferences,events,undo,indices,flagged}
}

// Temporary discussion stays in the conversation. Only the format of a
// teaching cue and its time may follow the learner into a new exercise.
// There is no mastery credit, diagnosis or penalty for asking a question.
export function noteExplanation(m,key,form,now=Date.now(),item=0){
  if(!keys.includes(key)||!mode(form)||!Number.isSafeInteger(now)||now<0)return false
  const s=m?.skills?.[key]
  if(!s||now<s.lastCue||now<s.lastAttempt)return false
  beginEffect(s,form,now,integer(item))
  s.cue={form,at:now,item:integer(item)}
  s.lastCue=now
  return true
}
// Consecutive explanations before a new attempt form one intervention.
// Keep only timestamps, format, a task fingerprint and observed outcomes.
// A missing result means there was no comparable trial. Each outcome is
// recorded once per intervention, including misses, to avoid cherry-picking.
const measures=['assisted','independent','recall','table','lighter','correction']
const studyWindow=2*60*60_000
function restoreEffect(a){
  if(!a||integer(a.at)!==a.at||!(mode(a.form)||a.form==='guided'))return null
  const row={at:a.at,form:a.form,item:integer(a.item)}
  for(const field of [...measures,'guessed','lastRight','demonstrated']){
    if(typeof a[field]==='boolean')row[field]=a[field]
  }
  return row
}
function beginEffect(s,form,at,item=0){
  const last=s.effects.at(-1)
  if(last&&at>=last.at&&at-last.at<=studyWindow&&last.independent==null&&!last.guessed){
    // Several hints on one task should not become several successes.
    last.at=at
    last.form=form
    if(item)last.item=item
    return last
  }
  const row={form,at,item}
  s.effects=[...s.effects,row].slice(-16)
  return row
}
function observeEffect(m,s,e){
  if(e.at<s.lastCue||e.at<s.lastAttempt)return
  let row=s.effects.at(-1)
  if(e.assistance&&(!row||e.at-row.at>studyWindow||row.independent!=null||row.guessed))
    row=beginEffect(s,'guided',e.at)
  if(!row||e.at<row.at||e.at-row.at>90*day)return
  if(e.assistance&&row.assisted==null)row.assisted=e.correct
  if(!e.fresh||row.item&&e.item===row.item)return
  if(e.confidence==='low'){
    row.guessed=true
    row.lastRight=false
    return
  }
  // Match a specific rule at equal or greater measured difficulty.
  // Never score free-text reasoning, strategic decisions or a hand result.
  if(!e.live&&e.tested&&e.difficulty){
    const same=a=>a.key===e.key&&a.kind==='attempt'&&!a.live&&a.fresh&&
      a.at<=e.at&&e.at-a.at<=90*day
    const comparable=a=>a?.tested===e.tested&&a.difficulty&&a.difficulty<=e.difficulty
    const prior=m.events.findLast(same)
    if(row.lighter==null&&prior?.assistance&&prior.at>=row.at&&comparable(prior))
      row.lighter=e.correct&&e.assistance<prior.assistance
    if(!e.assistance&&row.correction==null&&['call','raise','odds','position','pot'].includes(e.key)){
      const before=m.events.findLast(a=>same(a)&&!a.assistance&&a.tested===e.tested)
      if(before&&!before.correct&&before.at<=row.at&&before.confidence!=='low'&&comparable(before))
        row.correction=e.correct
    }
  }
  if(e.assistance)return
  row.independent??=e.correct
  if(e.recall&&row.recall==null)row.recall=e.correct
  if(e.live&&row.table==null)row.table=e.correct
  if(row.lastRight&&e.correct)row.demonstrated=true
  row.lastRight=e.correct
}
export function interventionEvidence(m,key,now=Date.now()){
  const rows=keys.includes(key)?(m?.skills?.[key]?.effects||[]).filter(r=>r.at<=now&&now-r.at<=90*day):[]
  const out={episodes:rows.length,pending:0,guessed:0,demonstrated:0}
  for(const field of measures)out[field]={right:0,checks:0}
  for(const row of rows){
    if(row.independent==null)out.pending++
    if(row.guessed)out.guessed++
    if(row.demonstrated)out.demonstrated++
    for(const field of measures)if(typeof row[field]==='boolean'){
      out[field].checks++
      if(row[field])out[field].right++
    }
  }
  return out
}
function observeFormat(s,e,fresh){
  const cue=s.cue
  if(!cue||e.assistance)return
  s.cue=null
  // Only link one novel, unaided trial in the same study period. Replaying
  // the demonstration itself or redoing an answer supplies no evidence.
  if(!fresh||cue.item&&e.item===cue.item||e.at<cue.at||e.at-cue.at>studyWindow)return
  s.after=[...s.after,{form:cue.form,at:e.at,correct:e.correct,guess:e.confidence==='low'}].slice(-16)
}
export function formatEvidence(m,key,now=Date.now()){
  const by={visual:{attempts:0,hits:0,guesses:0},words:{attempts:0,hits:0,guesses:0}}
  for(const a of m.skills[key].after){
    if(now-a.at>90*day||a.at>now)continue
    const row=by[a.form]
    row.attempts++
    if(a.correct)row.hits++
    if(a.guess&&a.correct)row.guesses++
  }
  return by
}
export function teachingStyle(m,key,now=Date.now()){
  if(!keys.includes(key)||!m?.skills?.[key]?.after)return null
  const scores=formatEvidence(m,key,now)
  const rate=s=>(s.hits-s.guesses+1)/(s.attempts+2)
  const best=rate(scores.visual)>rate(scores.words)?'visual':'words'
  const first=scores[best],second=scores[best==='visual'?'words':'visual']
  // A format can look good immediately yet repeatedly fail to carry over.
  // Stop preferring it after two such misses on separate coaching rounds.
  // The learner's explicit preferences and assessment remain untouched.
  if(first.hits-first.guesses<2||rate(first)-rate(second)<.15)return null
  const recent=list(m.skills[key].effects).filter(row=>row.form===best&&row.at<=now&&now-row.at<=90*day)
  for(const field of ['recall','table']){
    const trials=recent.filter(row=>row[field]!=null).slice(-2)
    if(trials.length===2&&trials.every(row=>!row[field]))return null
  }
  return best
}

// Use explicitly rated, distinct trials. A replay, a slow answer and a
// request for help carry no information about the learner’s confidence.
export function calibration(m,key,now=Date.now()){
  const recent=m.events.filter(e=>e.key===key&&e.kind==='attempt'&&e.fresh&&
    e.confidence&&!e.assistance&&e.at<=now&&now-e.at<=90*day).slice(-6)
  const sure=recent.filter(e=>e.confidence==='high').slice(-3)
  const unsure=recent.filter(e=>e.confidence==='low').slice(-3)
  if(recent.at(-1)?.confidence==='high'&&sure.filter(e=>!e.correct).length>=2&&!sure.at(-1).correct)
    return 'You marked at least two misses as sure. Before committing, what clue could prove your first answer wrong?'
  if(recent.at(-1)?.confidence==='low'&&unsure.filter(e=>e.correct).length>=2&&unsure.at(-1).correct)
    return 'You got at least two examples right while feeling unsure. Which clue did you use both times?'
  return ''
}

function diagnosticEvidence(s,e,independent,variation,spaced){
  // A single miss is a reason to ask. Count only distinct, unaided exercises.
  if(!independent)return
  if(e.correct){
    for(const issue of s.misconceptions){
      const bestFive=e.key==='five' && issue.name==='Both private cards required' && e.tested==='Choosing the strongest five'
      const suits=e.key==='suit' && issue.name==='Suit versus colour' && e.tested==='Suit symbols'
      const symbols=e.key==='flush' && issue.name==='Matching all five suits' && e.tested==='Suit versus colour'
      if((!bestFive&&!suits&&!symbols&&issue.name!==e.tested)||issue.resolved||issue.variations.includes(variation)||issue.verified.includes(variation))continue
      issue.verified=[...issue.verified,variation].slice(-20)
      issue.checks++
      // Include a delayed retrieval, not just immediate imitation.
      if(issue.checks>=2 && spaced && e.at-issue.last>=day){
        issue.resolved=true
        issue.confidence=0
      }
    }
    return
  }
  if(!e.misconception)return
  let issue=s.misconceptions.find(x=>x.name===e.misconception)
  if(!issue){
    issue={name:e.misconception,count:0,variations:[],resolved:false}
    s.misconceptions.push(issue)
    s.misconceptions=s.misconceptions.slice(-10)
  }
  if(issue.resolved){issue.variations=[];issue.count=0}
  if(!issue.variations.includes(variation)){
    issue.variations=[...issue.variations,variation].slice(-20)
    issue.count++
  }
  issue.resolved=false
  issue.last=e.at
  issue.checks=0
  issue.verified=[]
  issue.confidence=Math.min(.92,issue.count===1 ? (e.confidence==='high'?.38:.23):.6+(issue.count-2)*.12)
}

// Lightweight Bayesian update for one latent skill. These are engineering priors,
// not calibrated probabilities. Hints never count as independent retrieval.
function updateEstimate(s,e){
  const prior=s.attempts===1 ? .18 : s.mastery
  const guess=.36, slip=.14
  const likelihood=e.correct ? (1-slip)/guess : slip/(1-guess)
  const posterior=prior*likelihood/(prior*likelihood+1-prior)
  const weight=e.assistance ? .13/(e.assistance+1) : e.confidence==='low'?.68:1
  const estimate=prior+(posterior-prior)*weight
  const learned=estimate+(1-estimate)*(e.assistance?.017:.035)
  const cap=s.verified===0?.34:s.variations.length<2?.6:s.retained<1?.89:.995
  // A missed recall can expose stale confidence even after a long run.
  // Time passing alone never erases a demonstrated skill.
  s.mastery=Math.min(cap,learned,e.recall&&!e.correct?.72:1)
  const evidence=s.variations.length+s.retained*1.6+Math.min(4,s.incorrect)*.5+Math.min(3,s.assisted)*.1
  s.confidence=1-Math.exp(-evidence/5)
}

// Fingerprints distinguish new problems from reshuffled choices. No deal,
// identifier string, hidden card, betting result or player name is stored.
export function taskFingerprint(text){
  let hash=2166136261
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619)
  return 100_000_000+(hash>>>0)
}
// "Right alone" is a raw count. An explicit guess still needs confirmation.
const confirmed=s=>s.verified>0
function recordAttempt(m,s,e,replayed){
  delete e.recall
  const guess=e.confidence==='low'
  const independent=!e.assistance
  const seen=e.item&&s.seen.find(a=>a.id===e.item)
  const variation=seen?seen.variation:e.variation
  const shown=independent&&e.item&&s.cue?.item===e.item
  const fresh=!shown&&!replayed&&!seen&&!s.variations.includes(variation)&&e.at>=s.lastAttempt
  if(fresh)e.fresh=true
  else delete e.fresh
  observeFormat(s,e,!!e.fresh)
  if(e.item&&!seen)s.seen=[...s.seen,{id:e.item,variation}].slice(-48)
  // Reading the solution and retrying it immediately isn't delayed retrieval.
  const spaced=e.at-Math.max(s.lastAttempt,s.lastCue,s.lastIndependent)>=day
  const dueByRequest=!!s.scheduled&&s.scheduled<=e.at
  const delayed=confirmed(s) && spaced && (dueByRequest||s.next<=e.at)
  if(dueByRequest)s.scheduled=0
  s.attempts++
  s.hints[e.assistance]++
  if(e.confidence)s.lastConfidence=e.confidence
  if(e.confidence==='low')s.lowConfidence++
  if(e.transfer && independent && fresh && !guess)s.transferAttempts++
  if(e.live){
    if(independent){
      s.liveAttempts++
      if(e.correct)s.liveSuccess++
      if(e.correct&&guess)s.liveUnsure++
    }else{s.liveHelped++;if(e.correct)s.liveAssisted++}
  }
  if(delayed && independent && !guess && (e.fresh||!e.correct)){
    s.reviews++
    e.recall=true
  }
  observeEffect(m,s,e)
  s.lastAttempt=Math.max(s.lastAttempt,e.at)
  if(e.correct){
    s.lastSuccess=e.at
    if(independent){
      s.independent++
      if(fresh)s.streak++
      if(fresh&&!guess){
        s.verified++
        s.variations=[...s.variations,variation].slice(-20)
        s.challengeDepth=Math.max(s.challengeDepth,e.difficulty||0)
      }
      if(guess||!confirmed(s)){
        if(guess)s.guessedRight++
        if(!confirmed(s))s.state='checking'
        // Offer another check soon, without extending an earlier reminder.
        const retry=e.at+10*60_000
        s.next=s.next>e.at?Math.min(s.next,retry):retry
        return
      }
      if(e.transfer&&fresh)s.transfer++
      if(e.recall){s.retained++;s.recallRun++;s.lastRecall=e.at}
      s.state=(e.recall || s.state==='retained') ? 'retained' : 'independent'
      s.lastIndependent=e.at
      const interval=[1,3,7,15,30,60][Math.min(5,s.recallRun,Math.max(0,s.streak-1))]
      const trouble=s.misses>0 && s.streak<3 || s.misconceptions.some(x=>x.count>1&&!x.resolved)
      const days=Math.max(1,Math.round(interval*(trouble?.5:1)))
      const next=e.at+days*day
      // An immediate repeat cannot push a scheduled check weeks into the future.
      if(fresh)s.next=!s.next||s.next<=e.at||s.next-e.at<=10*60_000?next:Math.min(next,s.next)
      else if(!s.next||s.next<=e.at){
        // A small topic can run out of unseen deals. A familiar example
        // after a break may maintain practice, but grants no new evidence.
        const gap=spaced&&s.variations.length>=3?Math.min(7,days)*day:10*60_000
        s.next=e.at+gap
      }
    }else{
      s.assisted++
      s.state='assisted'
      s.next=e.at+10*60_000
    }
  }else{
    s.incorrect++
    s.lastMistake=e.at
    if(e.confidence==='high')s.highMisses++
    if(independent){
      s.streak=0
      s.recallRun=0
      if(e.recall)s.misses++
    }
    s.state='reinforce'
    s.next=e.at+(e.confidence==='high'?2:5)*60_000
  }
  diagnosticEvidence(s,e,independent&&!guess&&(fresh||!e.correct),variation,spaced)
  if(fresh || !e.correct)updateEstimate(s,e)
}

// A voluntary reminder is independent of performance. An earlier due review
// can still happen today without swallowing tomorrow's requested exercise.
export function scheduleLater(m,key,now=Date.now()){
  if(!keys.includes(key)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-day)return null
  const s=m.skills[key]
  if(s.scheduled>now)return s.scheduled
  const when=now+day
  note(m,key,{kind:'schedule',when},now)
  return when
}

const liveId=(key,id)=>taskFingerprint('live|'+key+'|'+id)
export function seenTransfer(m,key,id){
  return keys.includes(key)&&typeof id==='string'&&m.skills[key].seen.some(a=>a.id===liveId(key,id))
}

// Only the rules-checked live exercise adapter may send objective evidence.
// The decision itself and its outcome never count as a right or wrong answer.
export function recordTransfer(m,key,event,now=Date.now()){
  if(!keys.includes(key)||event?.valid!==true||typeof event.correct!=='boolean'||event.eligible===false||
     !m.skills[key].introduced||typeof event.id!=='string'||!event.id.trim()||event.id.length>1024)return null
  const assistance=event.assistance??0
  if(!Number.isInteger(assistance)||assistance<0||assistance>4)return null
  if(seenTransfer(m,key,event.id))return null
  const variation=liveId(key,event.id)
  const {confidence,context,misconception,tested}=event
  return note(m,key,{kind:'attempt',live:true,transfer:true,valid:true,eligible:true,
    item:variation,variation,correct:event.correct,assistance,confidence,context,misconception,tested},now)
}

// Store only public labels, selection metadata and optional learner reasoning.
// Invalid, unclear and unintroduced questions provide no evidence against the player.
export function note(m,key,event,now=Date.now()){
  if(!keys.includes(key)||!event||!Number.isSafeInteger(now)||now<0)return null
  if(event.kind==='invalid'){
    const u=m.undo
    if(event.retract===true && u && u.key===key && event.variation===u.variation){
      const i=m.events.findLastIndex(e=>e.key===key&&e.at===u.at&&e.kind==='attempt'&&e.variation===u.variation)
      if(i<0)return null
      // A reminder requested after this answer survives its retraction.
      if(m.events.slice(i+1).some(later=>later.kind==='schedule'&&later.key===key))
        u.before.scheduled=m.skills[key].scheduled
      m.skills[key]=u.before
      m.events.splice(i,1)
      m.undo=null
    }
    return null
  }
  if(event.valid===false||!kinds.includes(event.kind))return null
  if(event.live&&event.valid!==true)return null
  const e=eventData(key,event,now),s=m.skills[key]
  if(e.kind==='attempt'){
    if(typeof e.correct!=='boolean'||!e.eligible||!Number.isSafeInteger(event.variation)||event.variation<0)return null
    if(!s.introduced && !(e.diagnostic && e.correct && !e.assistance))return null
    m.undo={key,at:now,variation:e.variation,before:restoredSkill(s)}
    s.introduced=true
    const replayed=!e.item&&m.events.some(a=>a.key===key&&a.kind==='attempt'&&a.variation===e.variation)
    recordAttempt(m,s,e,replayed)
  }else if(e.kind==='schedule'){
    if(e.when<=now)return null
    s.scheduled=e.when
  }else if(e.kind==='intro' || e.kind==='demo'){
    s.lastCue=now
    s.introduced=true
    if(s.state==='unseen')s.state='introduced'
    if(e.kind==='demo'){
      if(s.state==='introduced')s.state='demonstrated'
      s.demos++
    }
  }else if(e.kind==='help'){
    // A table hint or a revealed solution can end an exercise before a
    // graded answer. Opening an ordinary panel alone is not an intervention.
    if(e.assistance>=2&&now>=s.lastCue&&now>=s.lastAttempt)beginEffect(s,'guided',now)
    s.help++
    s.lastCue=now
  }
  if(e.kind!=='reason'&&e.kind!=='schedule')s.last=now
  m.events.push(e)
  if(m.events.length>240)m.events.shift()
  return s
}


export function prerequisite(m,key){
  for(const k of skills[key]?.requires||[]){
    const s=m.skills[k]
    if(!confirmed(s) || s.state==='reinforce')return prerequisite(m,k)||k
  }
  return null
}

export function reviewAt(s){
  if(!s.scheduled)return s.next
  return s.next?Math.min(s.next,s.scheduled):s.scheduled
}
export function guidance(m,key,now=Date.now()){
  const s=m.skills[key]
  if(!s?.introduced || s.state==='introduced')return 1
  if(s.state==='checking')return 3
  if(!confirmed(s) || s.state==='reinforce' || s.state==='assisted')return 2
  const last=m.events.findLast(e=>e.kind==='attempt' && e.key===key)
  if(last?.confidence==='low')return 3
  if(reviewAt(s)<=now || s.streak<3 || s.misconceptions.some(x=>x.count>=2&&!x.resolved&&x.checks<1))return 3
  return s.recallRun && s.transfer && s.streak>=4 && s.verified>=4 ? 5 : 4
}
export function due(m,now=Date.now()){
  const byTime=k=>reviewAt(m.skills[k])
  const requested=k=>Number(!!m.skills[k].scheduled&&m.skills[k].scheduled<=now)
  return keys.filter(k=>byTime(k)>0&&byTime(k)<=now)
    .sort((a,b)=>requested(b)-requested(a)||byTime(a)-byTime(b))
}
export function weakest(m,now=Date.now()){
  const candidates=keys.filter(k=>m.skills[k].introduced)
  const score=k=>{
    const s=m.skills[k]
    const transferGap=s.transferAttempts>0 ? 1-s.transfer/s.transferAttempts : 0
    return s.mastery-.25*Number(s.state==='reinforce')-.17*Number(!!reviewAt(s)&&reviewAt(s)<=now)-.12*transferGap-.1*s.assisted/Math.max(1,s.attempts)
  }
  const pick=candidates.sort((a,b)=>score(a)-score(b))[0]||keys[0]
  return prerequisite(m,pick)||pick
}
export function recommend(m,now=Date.now()){
  const first=due(m,now)[0]
  if(first)return prerequisite(m,first)||first
  const trials=m.events.filter(e=>e.kind==='attempt')
  const last=trials.at(-1)?.key
  const pending=keys.filter(k=>['introduced','demonstrated','assisted','reinforce'].includes(m.skills[k].state))
    .sort((a,b)=>m.skills[b].last-m.skills[a].last)
  const next=pending[0]||keys.find(k=>!confirmed(m.skills[k]))
  // Revisit a previously independent skill on alternating blocks of four exercises.
  const count=keys.reduce((total,k)=>total+m.skills[k].attempts,0)
  if(count && count%4===0){
    const recall=keys.filter(k=>confirmed(m.skills[k]) && k!==last && k!==next && !prerequisite(m,k))
      .sort((a,b)=>m.skills[a].last-m.skills[b].last)[0]
    if(recall)return recall
  }
  return next ? prerequisite(m,next)||next : weakest(m,now)
}

export const stateNames = {unseen:'New',introduced:'Introduced',demonstrated:'Demonstrated',
  checking:'Check once more',assisted:'With help',independent:'Independent',retained:'Recalled later',reinforce:'Worth another look'}
export function summary(m,key,now=Date.now()){
  const s=m.skills[key]
  if(!s)return ''
  let text=skills[key].title+' · '+stateNames[s.state]+'.'
  if(s.attempts)text+=' '+s.independent+' right alone'+(s.guessedRight?' ('+s.guessedRight+' marked unsure)':'')+', '+s.assisted+' with help, '+s.incorrect+' to revisit.'
  if(s.retained)text+=' '+s.retained+' delayed '+(s.retained===1?'recall.':'recalls.')
  if(s.liveAttempts)text+=' At the table, '+s.liveSuccess+' of '+s.liveAttempts+' right alone'+(s.liveUnsure?' ('+s.liveUnsure+' marked unsure)':'')+'.'
  if(reviewAt(s) && reviewAt(s)<=now)text+=' Ready for review.'
  return text
}

const checks={
  suit:'If a heart changes to a diamond, does the suit stay the same because both are red?',
  rank:'If a nine changes from a heart to a club, what happens to its rank?',
  pair:'Which parts must match to make a pair, the symbols or the numbers?',
  sequence:'Is there a step missing between any two cards?',
  straight:'Does a run need five matching symbols or five ranks in a row?',
  flush:'Five hearts with gaps between the numbers. Would that still be a flush?',
  house:'Which three cards share a rank and which two share a different rank?',
  order:'With 2♥ 5♥ 7♥ J♥ K♥, is that a straight or a flush?',
  five:'If the shared cards already make the strongest five, must you use either private card?',
  kicker:'If the pairs match, which extra card would you compare first?',
  streets:'How many cards are shared after the flop, after the turn and after the river?',
  pot:'Which stacks are already in the middle?',
  call:'Which chips already count towards this round’s price?',
  raise:'Was that the total bet or the size of the increase?',
  start:'What could the next cards change about your starting pair?',
  position:'Whose move can you see before you have to act?',
  danger:'Could two unseen cards of one suit give someone a flush?',
  outs:'Have you counted any card that helps in two ways twice?',
  chance:'Could you hit the card you want and still lose?',
  odds:'Does the final pot include the chips you would add now?',
  reads:'Would one lucky result change what you knew when making the decision?',
  range:'Can a rival hold an exact card you can see?',
  etiquette:'What could you ask the dealer before you move any chips?',
  duel:'Which five count on each side? Does a sixth card ever break a tie?'
}
export function probe(m,key,example=''){
  const s=m.skills[key]
  if(!s||s.state!=='reinforce')return ''
  const last=m.events.findLast(e=>e.key===key&&e.kind==='attempt')
  const issue=s.misconceptions.find(x=>!x.resolved && x.confidence>=.38 && !x.checks&&(!last||last.misconception===x.name))
  const prompt=example||checks[key]
  if(!issue && last?.confidence!=='high'&&!s.retained)return ''
  if(!issue&&s.retained)return 'You recalled this before. Let’s check one detail. '+prompt
  if(/suit.*colou?r/i.test(issue?.name)){
    const repeated=issue.count>1?'Colour and suit came up '+(issue.count===2?'twice':'in '+issue.count+' examples')+'. Try naming just the shapes. ':''
    return repeated+(example||checks.suit)
  }
  if(/sequence.*suit|straight.*flush|flush.*straight/i.test(issue?.name))return (issue.count>1?'These patterns came up in '+(issue.count===2?'two':issue.count)+' different examples. Let’s compare them. ':'')+(example||checks.order)
  if(/sunk|committed/i.test(issue?.name))return 'If those earlier chips were already gone, would the next call still make sense?'
  return prompt||''
}


// Target the same distinction using a different deal. Keep the exercise factory
// injectable so the curriculum has no dependency on rendering or game state.
export function nextVariation(m,key,start,exercise,now=Date.now()){
  const s=m.skills[key]
  const issue=s?.misconceptions
    .filter(x=>!x.resolved && x.confidence>=.38 && (!x.checks || x.last+day<=now))
    .sort((a,b)=>b.last-a.last)[0]
  if(!issue)return start
  for(let n=start; n<start+18; n++){
    if(issue.variations.includes(n)||issue.verified.includes(n)||list(m.flagged).some(f=>f?.key===key&&f.index===n))continue
    try{
      const q=exercise(key,n)
      if(!q.eligible || q.key!==key || q.index!==n)continue
      if(key==='call'&&issue.name==='Pot versus call'&&q.misconception==='Call cost versus total bet')return n
      if(q.misconception===issue.name || issue.name==='Both private cards required' && key==='five' &&
        !(q.answer.includes(0)&&q.answer.includes(1)))return n
    }catch{
      // The rendering boundary validates the selected example once more.
    }
  }
  return start
}

