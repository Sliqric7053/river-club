import {thinkPlan,localDisplay} from './thinking.js'
// Capability boundary for River's conversations. Pure teaching plans only.
// Never pass the game object, score sheet, transcript store or answer key to
// the language model. Even a compromised model only proposes a teaching move.
import { teachingStyle, skills, summary, probe, recommend, initMemory, weakest } from './memory.js'
import { terms as glossary, hierarchy } from './reference.js'
import { exercise, validate, grade, visibleRows } from './course.js'
import { deck, evaluate, improvements } from './cards.js'
import { legal, view as publicSeat } from './engine.js'
import { explain } from './coach.js'
import { shorthand, cardName } from './art.js'
import { lesson } from './visual-coach.js'
import { parseQuestion } from './semantics.js'
import { orient } from './relations.js'
import { guide } from './dialogue.js'
import { roomFor } from './scenarios.js'
import { frameLesson } from './tutor-model.js'
import { infer } from './provider.js'

const keys = Object.keys(skills)
const known = key => keys.includes(key)
const norm = t => String(t || '').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim()
const terms = Object.keys(glossary).sort((a,b)=>b.length-a.length)
const mentions = t => terms.find(k=>(' '+t+' ').includes(' '+norm(k)+' ') || (' '+t+' ').includes(' '+norm(k)+'s '))
const singleHand = term => hierarchy.find(h=>h.name.toLowerCase()===term || term==='quads'&&h.strength===8 || term==='trips'&&h.strength===4)
const patternIndex = hand => 6+3*(hand.strength-1)
const topics = [
  ['duel',/\bshowdown\b/],['kicker',/\btie break|kicker/],['rank',/\b(?:ace|king|queen|jack|deck|face card)\b(?!.*\b(?:flush|straight|pair|bet|raise|fold)\b)/],
  ['suit',/\b(?:heart|diamond|spade|club)\b(?!.*\b(?:flush|straight)\b)/],
  ['odds',/pot odds|break even/],['order',/straight flush|royal flush|hand rank|four of a kind|three of a kind|high card|two pair|quads|trips|rank (the )?hands|hand strength|recogni[sz]e different hands/],
  ['outs',/\bouts?\b|cards? (would |could )?help/],['danger',/read(ing)? (the )?board|\bdanger/],['chance',/improv.*(chance|probabil)|probabil|chance|equity/],
  ['range',/range|possible hands/],['streets',/community|shared|dealer|street|flop|river|showdown|turn card/],
  ['suit',/\bsuits?\b|colou?r|symbol/],['rank',/rank|card value/],['flush',/flush/],['straight',/straight/],
  ['kicker',/kicker|tie break/],['house',/full house/],['sequence',/consecutive|sequence/],['pair',/pair/],
  ['position',/position/],['reads',/read(ing)? (my |a )?(player|rival|opponent)|bluff/],['etiquette',/etiquette/],
  ['raise',/\brais(e|ing)/],['call',/fold|call|check/],['pot',/\bpot\b|chips?|stacks?|blinds?/],['five',/best five/],
  ['start',/starting|hole card/],['duel',/who wins|which hand wins/]
]
const findTopic = t => topics.find(([,re])=>re.test(t))?.[0]
const amount = x=>Number.isSafeInteger(x)&&x>=0
const pct = n=>Number((100*n).toFixed(1))+'%'
const rankNames = ['two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace']
function rankOf(t){
  const words=t.trim().split(' ')
  const named=rankNames.findIndex(r=>words.includes(r))
  if(named>=0)return '23456789TJQKA'[named]
  const short=words.find(w=>/^(10|[2-9jqkt])$/.test(w))
  return short==='10'?'T':short?.toUpperCase() || (words.at(-1)==='a'?'A':undefined)
}

// A second whitelist in addition to the engine's view(). Never inspect seat
// cards except the learner's own. Do not copy opaque fields such as labels,
// notes, result, raw history or names. A hypothetical lesson owns its own view.
function publicView(v) {
  if (!v || !Array.isArray(v.board) || !Array.isArray(v.players) || v.players.length<2 ||
      v.players.length>6 || v.players[0]?.cards?.length!==2 ||
      ![0,3,4,5].includes(v.board.length) || !amount(v.pot)) return null
  const mine = [...v.players[0].cards], board = [...v.board]
  try { evaluate([...mine,...board]) } catch { return null }
  const out = {mine,board,pot:v.pot,...(amount(v.bb)?{bb:v.bb}:{})}
  if (v.actor===0 && amount(v.current) && amount(v.lastRaise) &&
      v.players.every(p=>amount(p.stack)&&amount(p.bet)&&p.bet<=v.current)) {
    const players=v.players.map(p=>({stack:p.stack,bet:p.bet,...(amount(p.total)?{total:p.total}:{}),acted:!!p.acted,folded:!!p.folded}))
    const l=legal({players,actor:0,current:v.current,lastRaise:v.lastRaise})
    Object.assign(out,{players,actor:0,lastRaise:v.lastRaise,call:l.call,free:l.check,canRaise:l.canRaise,current:v.current,min:l.min,max:l.max})
    for(const seat of ['dealer','sbSeat','bbSeat'])if(Number.isInteger(v[seat])&&players[v[seat]])out[seat]=v[seat]
    if (v.players.every(p=>amount(p.total))) out.contested=v.players.every(p=>p.total<=v.players[0].total+l.call)
    if (Array.isArray(v.history)) {
      const recent=v.history.slice(-5).filter(x=>x && Number.isInteger(x.seat) && players[x.seat] && amount(x.amount) &&
        ['sb','bb','check','call','fold','raise','bet','refund'].includes(x.type))
      const event=x=>[x.seat,x.type,x.amount]
      out.actions=recent.map(event)
      // A street boundary clears all bets. Keep blind history locally but
      // never present the last round's checks as current actions to the on-device model.
      const round=({0:'preflop',3:'flop',4:'turn',5:'river'})[board.length]
      Object.defineProperty(out,'roundRecap',{value:recent.filter(x=>x.street===round).map(event)})
    }
    // Resolve local references such as “the first raiser” on this street.
    // The short public action recap can include earlier streets or omit the
    // opening action. Do not copy this index into model data or history.
    if (Array.isArray(v.history) && ['preflop','flop','turn','river'].includes(v.street)) {
      const current=v.history.filter(x=>x?.street===v.street&&Number.isInteger(x.seat)&&players[x.seat]&&
        ['call','raise','bet','check','fold'].includes(x.type)).map(x=>[x.seat,x.type])
      Object.defineProperty(out,'roundActions',{value:current})
    }
  }
  return out
}
function practice(key, extra={}) { return {type:'practice',key,...extra} }
function demo(key,index=0,changed=false) { return {type:'demo',key,index,changed} }
function study(page,rank) { return rank ? {type:'study',page,rank} : {type:'study',page} }

// Only typed, non-mutating educational effects can leave this module. A
// previous tool in saved history is just a suggestion and is checked afresh.
export function checkedTool(tool) {
  if (!tool || typeof tool!=='object') return null
  const {type,key,index,changed,page,rank}=tool
  if (['next','restore','replay','night','hint'].includes(type)) return {type}
  if (type==='study' && [0,1,3,4].includes(page) &&
      (rank===undefined || (page===4 && typeof rank==='string' && /^[2-9TJQKA]$/.test(rank)))) return study(page,rank)
  if(type==='guidance'&&['more','less','off','auto'].includes(tool.value))return {type,value:tool.value}
  if (!known(key)) return null
  if(type==='later')return {type,key}
  if (type==='plan' && tool.minutes===5) return {type,key,minutes:5}
  if (index!==undefined && (!amount(index) || index>1000000)) return null
  if (type==='practice') return practice(key,{...(index===undefined?{}:{index}),
    ...(tool.independent===true?{independent:true}:{}),...(tool.harder===true?{harder:true}:{})})
  if (type==='demo' && amount(index)) {
    try {
      const q=exercise(key,index)
      if (validate(q) && (!changed || q.changed?.length)) return demo(key,index,!!changed)
    } catch {}
  }
  return null
}

const decisionPrompt=/^(?:so )?what (?:to (?:do|so)|(?:do|should|can) i do|do i|now|next)(?: here| now| next| in this hand)?$/
function classify(t,q,prev,key,term) {
  if(!q&&decisionPrompt.test(t))return 'reason'
  if (/\b(restore|back to (my|the|our) (hand|table|game)|resume play|undo (this|that))\b/.test(t)) return 'restore'
  if (/poker night|uninterrupted|play (without|alone)|no coaching/.test(t)) return 'night'
  if (/yesterday|biggest mistake/.test(t)) return 'yesterday'
  if (/weakest|weak spot|struggle most/.test(t)) return 'weak'
  if (/five min|5 min/.test(t)) return 'plan'
  if (/never (played|touched)/.test(t) && /explain|this|that|as if/.test(t)) return 'simpler'
  if (/from (the )?(beginning|start|scratch|zero)|never (played|touched)|absolute beginner/.test(t)) return 'begin'
  if (/replay|last decision|last hand|had (folded|raised|called)|if i (raise|fold|call)/.test(t)&&!/(how much|left|remaining|stack)/.test(t)) return 'replay'
  if (/made .*mistake|done .*before|repeat.*mistake|am i improving|am i getting|progress|how am i|remember me|last time/.test(t)) return 'recall'
  if (/try another|next (question|exercise|challenge)|another one/.test(t)) return 'next'
  if (/test me|test (whether|if)|quiz me|practi[cs]e|without (help|hint)|harder|let me try|independen/.test(t)) return 'practice'
  if (/(show|demonstrate|do|say|see|watch).*(again|more time)|repeat that/.test(t)) return 'again'
  if (/\bhint|give me a clue/.test(t)) return 'hint'
  if (/all red|theyre red|same colou?r|all the same colou?r/.test(t) && key==='flush') return 'colour'
  if (/^(no|nope|different|they(re)? (are )?different|no .*|one is a diamond|diamond|yes)$/.test(t) &&
      prev?.tool?.key==='flush' && prev.tool.changed===true) return 'contrast'
  if (/(straight|flush|quads|four of a kind)/.test(t) &&
      /flush.*straight|straight.*(a |vs |and |or |versus |than )flush|straight flush.*(quads|four of a kind)|(quads|four of a kind).*straight flush/.test(t) ||
      /show .*both|compare (those|them)/.test(t)) return 'compare'
  if (/\b(?:her|his|their|opponents?|rivals?) (?:cards?|hand)|what (?:could|might|does|do) (?:she|he|they) (?:hold|have)|her hand|his hand|their hand|she (has|have)|he (has|have)|what (can|might|could|would) beat|opponent(s)? (cards|hand)|rival(s)? (cards|hand)/.test(t)) return 'rival'
  if (/what (do|could) i have|which hand do i have|what am i holding|my hand|my cards|(?:good|bad|strong|weak|decent|winning) hand|how strong (?:is|am)/.test(t)) return 'hand'
  if (/if .*next|if (a |the )?.*(comes|falls|lands|on the (turn|river))|next card (is|was)|replace .*with|simulate/.test(t) ||
      (prev?.tool?.type==='study' && prev.tool.page===4 && rankOf(t) && /^(a |an |what about |how about |try )?\w+$/.test(t))) return 'whatif'
  if (/help me decide|why.*fold|should i|what should i consider|why.*(call|raise|bet)|would you|i (called|folded|raised)|unlucky|i (won|lost)|my decision/.test(t)) return 'reason'
  if (/how much|price|will it cost|my pot odds|pot odds here/.test(t)) return 'price'
  if (/how many outs|my outs|can i improve|what (would|might|could) help/.test(t)) return 'draw'
  if (/(?:dont|do not) (get|understand|know)|confus|simpl|lost me|differently|how (could|would|can|should) i .*know|like im|from scratch/.test(t)) return 'simpler'
  if (/supposed|what do i do|what are you asking|why .*show|why .*these|whats the (point|question)|what .* mean here|help me|^why\b/.test(t)) return 'explain'
  if (/\bshow\b|example|demonstrate|teach me/.test(t)) return 'demonstrate'
  if (/^(?:what|which|how).*\b(ante|rake)\b/.test(t))return 'tableCharges'
  if (term || findTopic(t)) return 'definition'
  return 'clarify'
}

function lastMistake(m,t,now) {
  const d = new Date(now)
  d.setHours(0,0,0,0)
  const today=d.getTime()
  d.setDate(d.getDate()-1)
  const items = m.events.filter(e=>e.kind==='attempt' && known(e.key) && !e.live && e.correct===false &&
    e.eligible!==false && e.valid!==false && amount(e.variation) &&
    (!t.includes('yesterday') || e.at>=d.getTime() && e.at<today))
  return items.reverse().sort((a,b)=>(b.confidence==='high')-(a.confidence==='high'))[0]
}
function directions(q) {
  if (q.type==='cards') return 'Tap '+(q.count===1?'one card':q.count+' cards')+' in the example.'
  if (q.type==='sort') return 'Order the groups from weakest to strongest.'
  if (q.type==='chips') return 'Use the chip piles to build your answer.'
  return 'Choose the answer that fits the example.'
}
function contextTurns(history,scope) {
  const out=[]
  for (const turn of history.slice(-8)) {
    if (!turn || !['assistant','user'].includes(turn.role) || typeof turn.text!=='string') continue
    if (turn.role==='assistant' && turn.scope && turn.scope!==scope) {
      out.length=0
      if (turn.tool?.type==='demo' && scope==='lesson-'+turn.tool.key+'-'+turn.tool.index) out.push(turn)
      continue
    }
    out.push(turn)
  }
  return out
}
function projection(ctx,turns,text) {
  const {m,key,q,v,answered,changed,feedback} = ctx
  const shown = q ? {
    task:ctx.simple?q.intro:changed?q.changeWhy:['intro','demo'].includes(ctx.phase)?q.observe:q.prompt, context:q.context, interaction:['intro','demo'].includes(ctx.phase)?'Observe':q.instruction||directions(q),
    groups:visibleRows(q,ctx).map(r=>({label:r.label,cards:r.cards.map(shorthand)})),
    chips:changed && q.changedPot || q.pot, ...(answered?{feedback}:{})
  } : v
  return {
    activeSkill:key, teachingFacts:skills[key].intro, shown,
    evidence:summary(m,key,ctx.now), style:m.preferences?.style,
    dialogue:turns.slice(-5).map(x=>[x.role,x.text.slice(0,260)]),
    message:text.slice(0,600)
  }
}

function answer(ctx) {
  const {intent,t,term,key,q,v,m,prev,turns,answered,now,changed,feedback}=ctx
  const send=(text,tool=null,topic=key)=>({text,tool:checkedTool(tool),key:topic})
  const skill=skills[key]
  const pattern=singleHand(term)
  const recognition=key==='order' && pattern && ['definition','demonstrate'].includes(intent)
  const index=recognition?patternIndex(pattern):q?.key===key?q.index:0
  const active=q?.key===key && q?.index===index
  const shown=active?q:exercise(key,index)
  const open=demo(key,index,!!(active && changed && q.changed))
  const example=(open.changed?shown.changed:shown.rows)[0]?.cards?.slice(0,5).map(shorthand).join(' ')
  const same=prev?.key===key
  switch(intent) {
    case 'tableCharges':return send(t.includes('ante')?'An ante is a forced bet posted before the cards are dealt. Here we use two blinds instead.':'Rake is a fee a venue may take from the pot. There’s no fee in this practice game.')
    case 'restore':return send('We can put the example away. The real deal stays exactly as you left it.',{type:'restore'})
    case 'night':return send('Choose Poker Night to play without prompts. Keep one decision in mind to review afterward.',{type:'night'},'etiquette')
    case 'replay':return send('Start with what was visible then. Folding risks no more chips. Raising risks extra chips and a rival could fold, call or raise again if allowed. The actual result cannot tell us which choice was best.',{type:'replay'})
    case 'yesterday':{
      const e=lastMistake(m,t,now)
      if(!e)return send('I have no recorded missed exercise for that period. We can work from your next recommended skill instead.',practice(recommend(m,now)))
      return send('I can recreate a missed '+skills[e.key].title.toLowerCase()+' exercise'+(e.confidence==='high'?' you felt sure about':'')+'. I can’t rank the cost of a mistake from a single result.',practice(e.key,{index:e.variation}),e.key)
    }
    case 'weak':{
      const k=weakest(m,now)
      return send((m.events.some(e=>e.kind==='attempt')?'I’d revisit this step. ':'We need a starting point first. ')+summary(m,k,now),practice(k),k)
    }
    case 'plan':{
      const k=recommend(m,now)
      return send('Five minutes. Start with '+skills[k].title.toLowerCase()+', then try a fresh situation. You can ask for help whenever you need it.',{type:'plan',key:k,minutes:5},k)
    }
    case 'begin':return send('Start with one card. '+skills.suit.intro,practice('suit'),'suit')
    case 'recall':{
      const k=(!q&&!same&&!findTopic(t)?m.events.findLast(e=>e.kind==='attempt')?.key:null)||key
      const events=m.events.filter(e=>e.kind==='attempt' && e.key===k)
      const issue=probe(m,k)
      const misses=events.filter(e=>!e.correct && e.misconception)
      const match=q && misses.filter(e=>e.misconception===q.misconception)
      const prior=match?.filter(e=>e.variation!==q.index).length
      const message=/mistake|done .*before/.test(t)
        ? prior ? 'The same kind of error appears in '+prior+' other recorded '+(prior===1?'attempt.':'attempts.') : 'I can’t confirm the same mistake from another example.'
        : events.length<2 ? 'I need more attempts to judge change.' :
          events.at(-1).correct&&!events.at(-1).assistance&&events.at(-1).confidence!=='low'&&events.at(-1).fresh&&events.slice(0,-1).some(e=>e.assistance||!e.correct)
            ? 'The latest attempt was right without help after an earlier miss or hint. Try it again later to check retention.'
            : 'A fresh example after a break will tell us more.'
      return send([summary(m,k,now),message,issue].filter(Boolean).join(' '),practice(k),k)
    }
    case 'next':return send('Try a different example of '+skill.title.toLowerCase()+'.',q?{type:'next'}:practice(key,{index:(prev?.tool?.index??0)+1}))
    case 'practice':{
      const independent=/without|independen|test |quiz /.test(t), harder=t.includes('harder')
      return send((independent?'Give it a go on your own. Help stays available. ':harder?'Try the pattern in another setting. ':'Let’s practise. ')+skill.title+'.',
        practice(key,{independent,harder,...(active||same?{index:(active?index:(prev?.tool?.index??0))+1}:{})}))
    }
    case 'again':{
      const tool=checkedTool(prev?.tool)
      if(same && tool && ['demo','study'].includes(tool.type)) return send(prev.text,tool)
      return send(skill.intro+' '+(shown.observe||shown.demo),open)
    }
    case 'colour':{
      const a=exercise('flush',0)
      return send('You spotted the colour. Swap one heart for a diamond. '+a.changed[0].cards.map(shorthand).join(' ')+' are still red. Do all five shapes match?',demo('flush',0,true),'flush')
    }
    case 'contrast':return send((t==='yes'?'Compare ♥ with ♦. ':'Exactly. ')+
      'Four hearts and one diamond share a colour, but the symbols differ. For a flush, all five symbols must match. Try a different suit.',practice('flush',{index:1,independent:true}),'flush')
    case 'compare':{
      const quad=/quads|four of a kind|straight flush/.test(t) || (!/straight|flush/.test(t) && (prev?.tool?.key==='order'?prev.tool.index===0:q?.key==='order'&&index===0))
      const i=quad?0:1, sample=exercise('order',i)
      return send((quad?'A straight flush is a run of five in one suit. Four of a kind means four matching ranks.':'A flush matches five symbols. A straight follows five ranks without gaps. A run all in one suit is a straight flush.')+
        (q?.key==='order'&&!answered?' Compare the two patterns first.':' '+sample.why),demo('order',i),'order')
    }
    case 'hint':return send(shown.hints[0],active?{type:'hint'}:open)
    case 'simpler':{
      const repeats=turns.filter(x=>x.key===key && x.role==='assistant').length
      const simpler=skill.requires[0]
      if(repeats>=2 && simpler) return send('Let’s isolate one piece. '+skills[simpler].intro,demo(simpler),simpler)
      if(repeats) return send((example?'Look at '+example+'. ':'')+shown.hints[Math.min(2,repeats-1)],open)
      return send(skill.alternate+' '+(shown.observe||shown.demo),open)
    }
    case 'definition':{
      if(term==='flush' || (!term&&key==='flush')){
        const cards=exercise('flush',0).rows[0].cards.map(shorthand).join(' ')
        return send('Look at '+cards+'. What do the symbols have in common? A flush needs five of the same suit.',demo('flush',0),'flush')
      }
      const specific=term && glossary[term]
      const short=specific||skill.intro
      const extra=m.preferences?.style==='detail'&&short!==skill.alternate?' '+skill.alternate:''
      if(term && ['suit','rank'].includes(term)) {
        const c=exercise(key==='rank'?'rank':'suit',0).rows[0].cards[0]
        return send(short+' '+shorthand(c)+' is the '+cardName(c)+'. The number or letter is its rank. The symbol is its suit.',demo(key==='rank'?'rank':'suit'),key==='rank'?'rank':'suit')
      }
      return send(short+extra,specific&&!findTopic(t)?null:open)
    }
    case 'demonstrate':return send((recognition?glossary[term]:skill.intro)+' '+(shown.observe||shown.demo),open)
    case 'explain':{
      if(q&&ctx.simple&&!answered)return send(q.intro+' '+q.alternate,demo(q.key,q.index))
      if(q) return send(changed && q.changeWhy ? q.changeWhy : answered ? feedback : [directions(q),q.hints[0],q.intro].join(' '),demo(q.key,q.index,!!(changed&&q.changed)),q.key)
      if(prev?.tool?.type==='study' && v) {
        const info=lesson({g:{players:[{cards:v.mine}],board:v.board}})
        if(prev.tool.page===0) return send(info.body+' '+info.example,study(0),v.board.length?'five':'start')
        if(prev.tool.page===1) return send(info.body+' '+info.threats,study(1),'danger')
        if(prev.tool.page===3 && v.call!==undefined) return send((v.free?'You have already matched the required amount.':'The gap to stay in is '+v.call+' more.')+' Earlier chips are already in the pot. Weigh only the new cost against what you might win.',study(3),'call')
        if(prev.tool.page===4) return send('Any card in that example is shared by every player still in. A new pattern for you can make a stronger one for someone else.',study(4,prev.tool.rank),'outs')
      }
      return send(skill.alternate,open)
    }
    case 'hand':case 'rival':case 'price':case 'whatif':case 'draw':case 'reason':{
      if(q){
        if(intent==='rival'&&q.key==='duel'){
          const cards=q.rows[2].cards
          return send('For the example rival, combine '+cards.map(shorthand).join(' ')+' with the same five shared cards. Compare only the best five.'+(answered?' '+q.why:''),demo('duel',q.index),'duel')
        }
        if(intent==='rival' && q.rows.length>=2 && ['order','kicker'].includes(q.key)) return send('Compare the second row with the first. '+q.hints[1],demo(q.key,q.index),q.key)
        if(intent==='whatif') return send(q.changed?.length ? 'One feature changes in this example. '+(q.changeWhy||q.observe) : 'We can try a new deal without altering your table.', q.changed?.length?demo(q.key,q.index,true):{type:'next'},q.key)
        return send((q.context?q.context+' ':'')+(answered?feedback:q.hints[0]),demo(q.key,q.index),q.key)
      }
      if(!v)return send('I don’t have a current deal here. Let’s use a separate example. '+skill.intro,open)
      const info=lesson({g:{players:[{cards:v.mine}],board:v.board}})
      if(intent==='rival') return send('Rivals’ cards are hidden. We can only explore possibilities. '+info.threats,study(1),'danger')
      if(intent==='hand'){
        const all=[...v.mine,...v.board]
        const best=evaluate(all)
        const extra=/good|bad|strong|weak|decent|winning/.test(t)?' '+info.threats:''
        const visual={title:v.board.length?'Your visible cards':'Your starting cards',rows:[{label:v.board.length?best.detail:info.title,cards:all,highlight:all.map((c,i)=>best.best.includes(c)?i:-1).filter(i=>i>=0),dim:all.map((c,i)=>best.best.includes(c)?-1:i).filter(i=>i>=0)}]}
        return {...send(v.mine.map(shorthand).join(' ')+' · '+info.title+'. '+info.body+extra,study(0),v.board.length?'five':'start'),visual}
      }
      if(intent==='price'||intent==='reason') {
        if(v.call===undefined) return send('There’s no live decision for you right now. A replay lets us inspect what you knew at the time.',{type:'replay'})
        const cost='There are '+v.pot+' chips in the pot. '+(v.free?'You can check and stay for free.':
          'Calling costs '+v.call+' more. Folding keeps those chips and gives up the pot.')
        if(intent==='reason'&&decisionPrompt.test(t)){
          const options=v.free?(v.canRaise?' Before betting, ask which weaker hands might call.':''):
            ' Think about which hands could beat yours and whether the price is worth it.'
          return send(info.title+'. '+info.body+' '+cost+options,study(3),'call')
        }
        const paid=v.actions?.some(a=>['raise','bet'].includes(a[1]))
        const next=intent==='price' ? (v.call && v.contested ?
          ' If nobody adds more, a '+pct(v.call/(v.pot+v.call))+' share of the '+(v.pot+v.call)+' chips would cover the call.' :
          v.contested===false?' You can only win the part your chips cover.':' Earlier contributions count toward the amount you matched this round.') :
          v.free?' What would putting in more chips achieve?': (paid?' How often might a weaker hand make this bet?':' Which hands might others continue with?')+' Judge the price using what you knew, even if the outcome surprised you.'
        return send(cost+next,study(3),'call')
      }
      if(![3,4].includes(v.board.length)) return send(v.board.length?'All five shared cards are out. There isn’t another draw.':'The first three shared cards come together. We don’t know their order.',demo('streets'),'streets')
      const all=[...v.mine,...v.board]
      if(intent==='whatif') {
        const rank=rankOf(t)
        if(!rank) return send('Which rank should we try, for example a king? Each suit can have a different effect.')
        const possible=deck().filter(c=>c[0]===rank&&!all.includes(c))
        if(!possible.length) return send('All four cards of that rank are already visible. The same card cannot appear twice.')
        const cases=possible.map(c=>shorthand(c)+' → '+evaluate([...all,c]).detail)
        return send('Hypothetical next cards only. '+cases.join(' · ')+'. A stronger hand can still lose.',study(4,rank),'outs')
      }
      const changes=improvements(all)
      return send(changes.outs.length+' of '+(52-all.length)+' unseen cards move you to a stronger category next ('+pct(changes.next)+'). This excludes better tie breakers and is separate from your chance of winning.',changes.outs.length?study(4):null,'outs')
    }
    default:return send('I’m not sure which part you mean. Would an example or the meaning of a word help?'+(q&&['intro','demo'].includes(ctx.phase)?' '+q.observe:''),null)
  }
}

// The review gets a single decision snapshot, not the terminal position.
// Recreate the same advice a player could have requested before committing.
function rationale(snapshot){
  if(snapshot?.actor!==0||snapshot.result||!publicView(snapshot)?.players)return null
  try{
    const exposed=publicSeat(snapshot,0)
    if(exposed.pot!==exposed.players.reduce((sum,p)=>sum+p.total,0))return null
    const advice=explain(exposed)
    if(!advice.suggested)return null
    return {reason:advice.reason,threat:advice.threat,risk:advice.risk,type:advice.suggested.type}
  }catch{return null}
}

export const reply = async ({thinking=false,simple=false,organized=false,inspected,phase,step,showdown,decision,text='',history=[],view,q,m,key,ai=false,signal,answered=false,changed=false,selected,now=Date.now()})=>{
  if(signal?.aborted)return null
  if(q && !validate(q)) return {text:'This example doesn’t check out. Leave it unscored and try a fresh one.',source:'guide',tool:null,key:'suit'}
  const v=q?null:publicView(view)
  const scope=q?'lesson-'+q.key+'-'+q.index:JSON.stringify(v)+(showdown?.id?'·'+showdown.id:'')
  const turns=contextTurns(history,scope)
  const prev=turns.findLast(x=>x.role==='assistant')
  const f=parseQuestion(text,prev)
  const {t}=f,term=mentions(t),focus=findTopic(t)
  const follow=f.follow||/(^why\b|again|both|that|this|^no\b|^yes\b|still|all red|different|another|without|harder|them|they|earlier|more time)/.test(t)
  key=term==='one pair'&&/show|demonstrate|what is|whats/.test(t)?'order':
    focus||(follow&&known(prev?.key)?prev.key:null)||q?.key||(known(key)?key:null)||(known(prev?.key)?prev.key:'suit')
  m=m||initMemory()
  const result=q && answered && Array.isArray(selected)?grade(q,selected):null
  const feedback=answered && q ? (result && result.valid!==false?result.why:q.why):''
  const ctx={thinking,t,term,key,q,v,m,prev,turns,answered,now,changed,feedback,simple,
    f,focus,organized,inspected,phase:phase||step,showdown:q?null:showdown,selected,
    priorDeal:q?null:publicView(decision?.view),priorAdvice:()=>q?null:rationale(decision?.view)}
  ctx.intent=classify(t,q,prev,key,term)
  if(f.simpler&&['clarify','definition','demonstrate'].includes(ctx.intent))ctx.intent='simpler'
  ctx.style=teachingStyle(m,key,now)
  const room=roomFor(ctx)
  const targeted=room.route()
  const reasoning=thinking?thinkPlan(ctx,text):null
  let grounded=reasoning||targeted||orient(ctx)||guide(ctx)
  const display=thinking&&!q&&v&&!showdown?localDisplay(text):'none'
  const decorate=plan=>display!=='none'&&!plan.display?{...plan,display}:plan
  let source='guide',reason,move
  const pending=room.current?.kind==='counts'&&room.active==='counts'&&!room.current.unknown
  const interpret=pending&&(!targeted||targeted.unclear||targeted.counts&&room.current.slots.join('')===targeted.counts.slots.join('')&&/\b(?:lands?|joins?|comes?|disappears?|vanishes?|added|gone|become|exchange|drop|trade|edit|draw|swap|switch)\b/.test(t))
  const rephrase=grounded&&!grounded.unclear&&(f.simpler||/\b(?:explain|walk me through|why|help me understand)\b/.test(t))
  if(ai&&(!grounded||interpret||rephrase)){
    try{
      const data=projection(ctx,turns,String(text))
      if(interpret)data.counts={...room.current.counts}
      if(grounded)data.verified=grounded.text.slice(0,480)
      move=await infer(data,keys,signal)
      if(signal?.aborted)return null
      const openQuestion=ctx.intent==='clarify'||(ctx.intent==='definition'&&!/\bwhat (is|does|are)|\bwhats\b|\bdefine\b/.test(t))
      if(move.operation&&interpret){
        const proposed=room.route(move.operation)
        if(proposed?.counts&&!proposed.unclear&&proposed.priorCounts){
          grounded=proposed
          source='local'
        }
      }else if(!grounded&&!move.operation&&openQuestion&&move.intent!=='clarify'&&move.intent!=='compare'&&!(['hand','rival','price','draw','reason'].includes(move.intent)&&!v&&!q)){
        ctx.intent=move.intent
        if(known(move.skill))ctx.key=move.skill
        source='local'
      }
    } catch(e) {
      if(signal?.aborted)return null
      reason=e?.message==='timeout'?'Local AI timed out.':'Local AI unavailable or response unverified.'
    }
  }
  if(signal?.aborted)return null
  let plan=decorate(grounded||answer(ctx))
  if(!plan.scenarios)plan=room.rebuild(plan)
  if(move&&!plan.unclear){
    const framed=frameLesson(plan,move,ctx)
    if(framed!==plan){plan=framed;source='local'}
  }
  plan.tool=checkedTool(plan.tool)
  return {...plan,source,scope,...(reason?{reason}:{})}
}
