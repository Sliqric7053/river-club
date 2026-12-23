// Concrete card scenarios. A card list is the source of truth. A diagram is
// used to resolve an explicit edit only when no learner scenario is active.
// Keep partial descriptions (e.g. "three clubs") out of this representation.
import { compare, deck, evaluate, improvements } from './cards.js'
import { cardName, shorthand, suits, symbol } from './art.js'
import { atRank, handOf } from './semantics.js'
import { visibleRows } from './course.js'
import { drawQuestion } from './dialogue.js'
import { privatePairRequest, pairProblem } from './showdown.js'

const pack = new Set(deck())
const faces = '23456789TJQKA'
const words = 'zero one two three four five six seven eight nine ten jack queen king ace'.split(' ')
const ordinals = 'first second third fourth fifth sixth seventh'.split(' ')
const valid = cards => Array.isArray(cards) && cards.length > 0 && cards.length <= 7 &&
  new Set(cards).size === cards.length && cards.every(c => pack.has(c))
const indices = cards => cards.map((_,i) => i)
const list = cards => cards.map(shorthand).join(' ')
const clarify = (text,visual=null) => ({plan:{text,key:'five',visual}})
const idea = (text,key,visual) => ({text,key,visual,tool:{type:'practice',key}})
const target = f => f.hands.find(h => handOf(h))
const topic = rank => ['five','pair','order','order','straight','flush','house','order','order'][rank]
const count = (n,s) => words[n]+' '+(n===1?suits[s].slice(0,-1):suits[s])
function suitGroups(cards) {
  return Object.keys(suits).map(s=>({s,n:cards.filter(c=>c[1]===s).length})).sort((a,b)=>b.n-a.n)
}
function run(cards) {
  for(let i=9;i>=0;i--){
    const ranks='A23456789TJQKA'.slice(i,i+5)
    if([...ranks].every(r=>cards.some(c=>c[0]===r)))return ranks
  }
}

// A more valuable hand may contain the pattern being asked for. A straight
// and a flush, for example, can both exist without making a straight flush.
function assessment(cards,ask) {
  if(cards.length===1)return {detail:cardName(cards[0]),name:'One card',best:cards}
  const hand=evaluate(cards)
  const {rank,best}=hand
  const [{s,n}]=suitGroups(cards)
  const pattern=handOf(ask)
  const ranks=[...new Set(cards.map(c=>c[0]))]
  const groups=ranks.map(r=>cards.filter(c=>c[0]===r).length)
  const pairs=groups.filter(x=>x>=2).length
  const seq=run(cards)
  const has={
    'one pair':pairs>0, pair:pairs>0, 'two pair':pairs>=2,
    'three of a kind':groups.some(x=>x>=3), 'four of a kind':rank===7,
    straight:!!seq, flush:n>=5, 'straight flush':rank===8,
    'royal flush':hand.name==='Royal flush', 'full house':rank===6||rank===7&&pairs>=2,
    'high card':rank===0
  }
  const inferred = pattern ? ask : hand.name.toLowerCase()
  const exact=pattern&&Math.min(8,pattern.strength-1)===rank
  const complete=cards.length>=5||ask==='pair'||ask==='one pair'
  const positive=exact||ask==='straight'||ask==='flush'?'Yes. ':'That pattern is present, but a stronger one plays. '
  const lead=pattern&&complete?(has[ask]?positive:'No. '):''
  let reason
  if(inferred==='flush'){
    reason=(n>=5?'There are ':'Only ')+count(n,s)+'. A flush needs five cards of one suit.'
    if(rank===8)reason+=' The ranks also run in order.'
  }else if(inferred==='straight'){
    reason=seq?'Count the consecutive ranks '+[...seq].map(r=>r==='T'?'10':r).join('–')+'.'+(seq[0]==='A'?' Here the ace is low.':''):
      'A straight needs five ranks in a row, with no gaps. An ace can start or end the run.'
  }else if(inferred==='straight flush'||inferred==='royal flush'){
    reason='A straight flush needs five consecutive ranks in one suit.'+(inferred==='royal flush'?' A royal flush runs from ten to ace.':'')
  }else if(inferred==='pair'||inferred==='one pair'){
    const matches=cards.filter(c=>cards.some(d=>d!==c&&d[0]===c[0]))
    reason=matches.length?'Look at the matching ranks on '+list(matches)+'.':'No two ranks match.'
  }else if(pattern&&!has[ask]){
    // Reference descriptions name cards in their own illustration. They
    // must not be used as evidence about a learner-provided card list.
    reason=({
      'two pair':'Two pair needs two distinct ranks with at least two cards each.',
      'three of a kind':'Three of a kind needs three cards with the same rank.',
      'four of a kind':'Four of a kind uses the same rank in all four suits.',
      'full house':'A full house needs three cards of one rank and a pair of another.',
      'high card':'High card applies only if no pair or stronger combination plays.'
    })[ask]||'Look at the highlighted ranks.'
  }else if(rank===6)reason='Three matching ranks on '+list(best.slice(0,3))+' join the pair '+list(best.slice(3))+'.'
  else if(rank===2)reason='The pairs are '+list(best.slice(0,2))+' and '+list(best.slice(2,4))+'.'
  else if(rank===3||rank===7)reason='The same rank appears on '+list(best.slice(0,rank===3?3:4))+'.'
  else reason='No pair, five-rank run or five matching suit symbols here.'
  const partial=cards.length<5?' You need five cards for a complete hand.':''
  const detail=[2,3,6,7].includes(rank)?hand.name+' · '+hand.detail:hand.detail
  const bestLine=cards.length>5?' Best five · '+list(best)+'.':''
  return {...hand,key:topic(pattern?Math.min(pattern.strength-1,8):rank),
    answer:lead+detail+'. '+reason+partial+bestLine,reason}
}

function row(cards,hand,label,highlight) {
  const best=indices(cards).filter(i=>hand.best.includes(cards[i]))
  const lit=highlight??best
  return {cards:[...cards],label:label||hand.name,highlight:lit,
    dim:indices(cards).filter(i=>!best.includes(i)&&!lit.includes(i))}
}
function compareReason(a,b) {
  if(a.best.length<5||b.best.length<5)return 'A full comparison needs five cards on each side.'
  const gap=compare(a,b)
  if(!gap)return 'The best five tie. Suits cannot break that tie.'
  const [winner,other,label]=gap>0?[a,b,'first']:[b,a,'second']
  const lead='The '+label+' hand wins. '
  if(winner.rank!==other.rank)return lead+winner.name+' beats '+other.name.toLowerCase()+'.'
  if(winner.rank===4||winner.rank===8)return lead+winner.detail+' beats '+other.detail.toLowerCase()+'.'
  const i=winner.values.findIndex((v,j)=>v!==other.values[j])
  const kicker=i>=({1:1,2:2,3:1,7:1})[winner.rank]
  return lead+(kicker?'The deciding extra card is called a kicker. ':'Compare the first rank that differs. ')+
    'The '+words[winner.values[i]]+' beats the '+words[other.values[i]]+'.'
}
function comparison(a,b){
  const first=assessment(a), second=assessment(b)
  return idea(compareReason(first,second)+' First · '+first.detail+'. Second · '+second.detail+'.','duel',
    {title:'Compare two examples',rows:[row(a,first),row(b,second)]})
}

function inspectHolding(ctx,state,hand) {
  const {t,f}=ctx,{cards}=state
  if(/\b(?:highest|lowest|strongest|weakest|biggest)\b/.test(t)&&!f.hands.length&&!/\bhand\b/.test(t)){
    const high=!/\b(?:lowest|weakest)\b/.test(t)
    const values=cards.map(c=>faces.indexOf(c[0]))
    const best=high?Math.max(...values):Math.min(...values)
    const at=indices(cards).filter(i=>values[i]===best)
    const ace=cards[at[0]][0]==='A'
    const note=ace&&[4,8].includes(hand.rank)&&hand.values[0]===5?' The ace plays low in this straight.':''
    return idea('The '+(high?'highest':'lowest')+' printed rank here is '+words[best+2]+' on '+list(at.map(i=>cards[i]))+'.'+note,
      'rank',{title:'Compare the ranks',rows:[row(cards,hand,'Rank',at)]})
  }
  if(/\b(?:suit|rank|colou?r|symbol|which|read|what|tell|identify)\b/.test(t)&&!f.hands.length){
    const ref=fields(annotate(f))
    const slot=ref.pos===-1?cards.length-1:ref.pos
    if(slot!=null){
      if(!cards[slot])return clarify('There are only '+cards.length+' cards here. Which one do you mean?').plan
      const c=cards[slot]
      return idea(shorthand(c)+' is the '+cardName(c)+'. The rank is '+words[faces.indexOf(c[0])+2]+', the suit is '+suits[c[1]]+' '+symbol[c[1]]+' and the colour is '+('dh'.includes(c[1])?'red':'black')+'.',
        'suit',{title:'Read that card',rows:[row(cards,hand,'Card '+(slot+1),[slot])]})
    }
  }
  if(/\b(?:which|what) (?:of |are |is |my |the |these |those |best |actual )*(?:5|five|cards?)\b|\b(?:best (?:5|five)|cards? (?:actually |would |really |will |do )*(?:matter|play|count|use|qualify))\b/.test(t)&&
    !/\b(?:outs?|chance|improve|change|higher|more|next|draw|help|kicker|rank|suit|replaced|changed|different|odds|beat)\b/.test(t)){
    const line=cards.length<5?'You have '+cards.length+' cards. A complete hand uses five.':
      'Your best five are '+list(hand.best)+'. '+hand.detail+'. '+(cards.length>5?'The dimmed cards sit out.':'All five count.')
    return idea(line,'five',{title:'The cards that count',rows:[row(cards,hand)]})
  }
  if(/\b(?:which suit|what suits? (?:is|are)|same suit|suited|matching suits?|same symbol|cards (?:are|the) (?:all )?same|all (?:red|black))\b/.test(t)&&!f.hands.length){
    const groups=suitGroups(cards).filter(g=>g.n)
    const same=groups.length===1
    const colors=new Set(cards.map(c=>'dh'.includes(c[1])?'red':'black'))
    const text=groups.map(g=>count(g.n,g.s)).join(' and ')+'. '+(same?'All the suit symbols match.':colors.size===1?'The colour matches, but the suit symbols differ.':'The suit symbols differ.')
    return idea(text[0].toUpperCase()+text.slice(1)+' '+hand.detail+'.','suit',{title:'Compare symbols',rows:[row(cards,hand,'Suits',indices(cards))]})
  }
  const named=handOf(target(f))
  if(named&&cards.length>=5&&(/\b(?:beat|beats|outrank|outranks|better than|stronger than|higher than|weaker than)\b/.test(t)||ctx.prev?.categoryComparison&&/^(?:and |but )?(?:what about|how about|would|could)\b/.test(t))){
    const theirRank=Math.min(named.strength-1,8)
    const yours=hand.name,other=named.name
    const strength=hand.name==='Royal flush'?9:hand.rank
    const category=named.name==='Royal flush'?9:theirRank
    const answer=category===strength?'Those categories match. Compare the ranks next.':
      category>strength?other+' beats '+yours.toLowerCase()+'.':yours+' beats '+other.toLowerCase()+'.'
    const rows=[row(cards,hand,'Here'),row(named.cards,evaluate(named.cards),'Separate example')]
    return {...idea('Your hand is '+hand.detail.toLowerCase()+'. '+answer,'order',{title:'Compare the categories',rows}),categoryComparison:true}
  }
}

export function explainCards(ctx,state,previous=null) {
  if(!valid(state?.cards))return clarify('Which cards should we check together?').plan
  const {cards,asked,index}=state
  const old=valid(previous?.cards)?previous.cards:null
  const {f,t}=ctx
  const ask=target(f)||asked
  const hand=assessment(cards,ask)
  const plain=cards.length===1
  const key=plain?'suit':hand.key
  const title=old?'Hypothetical change':state.origin==='learner'?'Your example':'Hypothetical cards'
  const visual={title,rows:[row(cards,hand)]}
  if(!old&&!plain&&!/\b(?:undo|restore|revert|go back|roll back)\b/.test(t)){
    const info=inspectHolding(ctx,state,hand)
    if(info)return info
  }
  let text=plain?shorthand(cards[0])+' is the '+cardName(cards[0])+'. The number or letter tells its rank. The symbol '+symbol[cards[0][1]]+' gives the suit, '+suits[cards[0][1]]+'.':hand.answer
  if(old){
    const removed=old.filter(c=>!cards.includes(c))
    const added=cards.filter(c=>!old.includes(c))
    const before=assessment(old,asked)
    const describe=removed.length===2&&added.length===2?list(removed)+' become '+list(added)+'. ':
      removed.length===1&&added.length===1?shorthand(removed[0])+' becomes '+shorthand(added[0])+'. ':
      !removed.length&&added.length?'Add '+list(added)+'. ':!added.length&&removed.length?'Remove '+list(removed)+'. ':''
    const compareNow=/\b(compare|wins?|beats?|stronger|better|weaker|higher|lower|worse|both versions|both hands)\b/.test(t)
    text=compareNow?describe+compareReason(before,hand)+' Before · '+before.detail+'. After · '+hand.detail+'.':describe+text
    visual.rows=[row(old,before,'Before',removed.map(c=>old.indexOf(c))),row(cards,hand,'After',added.map(c=>cards.indexOf(c)))]
    visual.note=before.detail+' → '+hand.detail
  }else if(!plain&&/\b(?:kicker|kickers|extra cards?)\b/.test(t)){
    const start=({1:2,2:4,3:3,7:4})[hand.rank]
    const extra=start?hand.best.slice(start):[]
    text=hand.detail+'. '+(extra.length?'The extra cards, called kickers, are '+list(extra)+' in order. Compare them only if the matching ranks tie.':
      'There’s no separate kicker here.')+(cards.length<5?' More cards can still change this.':'')
    if(extra.length)visual.rows=[row(cards,hand,null,extra.map(c=>cards.indexOf(c)))]
  }else if(!plain&&(/\bhow many\b/.test(t)||/\b(count|number of)\b/.test(t)&&f.suits.length)){
    const groups=suitGroups(cards).filter(x=>x.n||f.suits.includes(x.s))
    text='There are '+cards.length+' cards, '+groups.map(x=>count(x.n,x.s)).join(', ')+'. '+hand.detail+'.'
    if(f.suits.length===1)visual.rows=[row(cards,hand,null,indices(cards).filter(i=>cards[i][1]===f.suits[0]))]
  }else if(!plain&&/\bwrap/.test(t)){
    text='A straight cannot wrap around. An ace can count low in A–2–3–4–5 or high in 10–J–Q–K–A. Here you have '+hand.detail.toLowerCase()+'.'
  }else if(!plain&&/\b(win|winning|winner|ahead|won|lost|lose|beat)\b/.test(t)){
    const asksCertainty=/\b(?:guarantee\w*|sure|definitely|certain\w*|always|unbeatable|locked)\b/.test(t)
    const danger=hand.rank===5&&pairedBoardThreat(state)
    text=danger?hand.detail+'. I can’t guarantee a win. '+danger:hand.name==='Royal flush'?'Nothing beats a royal flush. If those five cards are shared, another player can tie.':
      hand.detail+'. '+(asksCertainty?'I can’t guarantee a win from that alone. ':'')+
      (hand.rank===5?'A full house or a straight flush ranks higher. ':'')+
      'To decide who wins, I need the other hand too. Which cards are we comparing?'
  }else if(!plain&&(f.simpler||/^(?:why|how so|are you sure|recount|check again|how come)\b/.test(t))){
    const focus=ask==='flush'?suitGroups(cards)[0].s:null
    const lit=indices(cards).filter(i=>focus?cards[i][1]===focus:hand.best.includes(cards[i]))
    visual.rows=[row(cards,hand,null,lit)]
    text=(focus?'Count only the '+symbol[focus]+' symbols. ':'Start with the highlighted cards. ')+hand.reason+' The result is '+hand.detail.toLowerCase()+'.'
  }else if(Number.isInteger(index)&&cards[index]&&/\b(?:which|what) card changed\b/.test(t)){
    text='The card in position '+(index+1)+' is now '+shorthand(cards[index])+'. '+text
    visual.rows=[row(cards,hand,null,[index])]
  }
  if(!old&&Number.isInteger(index)&&cards[index]&&/\b(?:undo|revert|rewind|take back|go back one|back one)\b/.test(t)){
    const label=state.privateFirst&&index>=5?index===6?'The river':'The turn':'Card '+(index+1)
    text=label+' is back to '+shorthand(cards[index])+'. '+text
  }
  return idea(text,key,visual)
}

// Retain word order when a learner mixes “seven of diamonds” and “7♥”.
// Tag exact cards first so a card's rank cannot be read as a quantity.
const exact = /\b(?:(10|[2-9TJQKA])([cdhs]\b|\s*[♣♦♥♠])|(10|[2-9TJQKA]|two|three|four|five|six|seven|eight|nine|ten|jack|queen|king|ace)\s+of\s+(club|diamond|heart|spade)s?\b)/gi
const tagged = /@[2-9TJQKA][cdhs]/g
const codes = s => (s.match(tagged)||[]).map(c=>c.slice(1))
function annotate(f) {
  const raw=f.raw.normalize('NFKC').replace(/\b(?:(?:10|[2-9TJQKA])[hdcs]){2,7}\b/gi,
    token=>token.match(/(?:10|[2-9TJQKA])[hdcs]/gi).join(' '))
  const compact=f.raw!==raw&&/\b(?:as(?:10|[2-9TJQKA])[hdcs]|(?:10|[2-9TJQKA])[hdcs]as)/i.test(f.raw)
  return raw.replace(exact,(match,short,mark,rank,suit,offset)=>{
    if(/^as$/i.test(match)&&!compact&&(!f.cards.includes('As')||
      /\b(?:counts?|counted|serves?|same|known|qualif(?:y|ies)|used|well)\s+$/i.test(raw.slice(0,offset))))return match
    if(/^[2-9]s$/.test(match)&&/\bpairs? of\s+$/i.test(raw.slice(0,offset)))return match
    const s=mark?.trim().toLowerCase()
    const suitCode=suit?.[0].toLowerCase()||Object.keys(symbol).find(k=>symbol[k]===s)||s
    return ' @'+atRank((rank||short).toLowerCase())+suitCode+' '
  }).split(/(@[2-9TJQKA][cdhs])/g).map((part,i)=>i%2?part:part.toLowerCase()
    .replace(/[’']/g,'').replace(/[♥♦♠♣]/g,s=>' '+suits[Object.keys(symbol).find(k=>symbol[k]===s)]+' ')
    .replace(/[^a-z0-9]+/g,' ')).join('').replace(/\s+/g,' ').trim()
}

const addition=/\b(?:add(?:ed|ing)?|include|append|draw(?:ing)?|drew|plus|next card (?:is|was|were|comes|would be)|(?:turn|river) (?:comes|brings|gives)|another|one more|deal(?:t)?(?: me)?)\b/
const removal=/\b(?:remove[d]?|drop(?:ped)?|subtract|take (?:away|out)|lose the|delete|leave out|discard|without the)\b/
const replace=/\b(?:chang(?:e[ds]?|ing)|replac(?:e[ds]?|ing)|replce|sw[ao]p(?:ped|ping)?|exchang(?:e[ds]?|ing)|trad(?:e[ds]?|ing)|switch(?:ed)?|substitut(?:e[ds]?|ing)|convert|turn(?:ed)?|transform|make|made|edit|alter)\b/
const split=/\b(?:for|with|to|into|by|becomes?|(?:was|were|is|would be|became|as|be))\b/
const implicit=/\b(?:instead of|rather than|in place of)\b/
function fields(text) {
  const card=codes(text)[0]
  if(card)return {card,rank:card[0],suit:card[1]}
  const words=text.trim().replace(/\b(?:one|1) of (?:the |those |my )?(?:two|three|four|five|six|seven|[2-7])\b/g,'one of')
    .replace(/\b(?:first|second|last|top|bottom|upper|lower) (?:hand|row)\b/g,'').trim().split(' ')
  const order=words.find(w=>ordinals.includes(w)||/^[1-7](?:st|nd|rd|th)$/.test(w))
  const pos=order?ordinals.includes(order)?ordinals.indexOf(order):+order[0]-1:words.includes('last')?-1:undefined
  const suit=words.find(w=>/^(hearts?|spades?|diamonds?|clubs?)$/.test(w))?.[0]
  const rank=words.filter(w=>w!=='a'||words.length===1).map(atRank).filter(Boolean).at(-1)
  return {rank,suit,pos}
}
const specific = ref => !!(ref.rank||ref.suit||ref.pos!=null)
function editRequest(s,active) {
  const add=addition.exec(s), remove=removal.exec(s)
  const change=replace.exec(s)
  const at=change&&change.index
  const suffix=(change?s.slice(at+change[0].length).trim():s)
    .split(/ (?:would|will|could|does|do|is it|how|should|can|what|did|am i|have i|now do)\b/)[0]
  const parts=suffix.split(split)
  const twoPart=change&&parts.length>1&&specific(fields(parts.at(-1)))
  if(!twoPart&&(add||remove)){
    const match=add||remove
    const value=s.slice(match.index+match[0].length).trim()
    const details=fields(value)
    if(!specific(details)&&!/\b(?:it|that|one|another|card|this)\b/.test(value))return
    return {action:add?'add':'remove',source:details,at:match.index,value,compound:!!(add&&remove)}
  }
  const swap=s.split(implicit)
  if(swap.length===2&&specific(fields(swap[0]))&&specific(fields(swap[1]))){
    return {action:'replace',source:fields(swap[1]),dest:fields(swap[0]),at:0}
  }
  const refs=codes(suffix)
  if(/^(?:instead of|rather than|in place of)\b/.test(s)&&refs.length===2){
    return {action:'replace',source:fields('@'+refs[0]),dest:fields('@'+refs[1]),at:0}
  }
  if(!twoPart&&!(active||change||/\b(?:instead|became|becomes?|what if|how about|if it)\b/.test(s)))return
  // Without a change verb, "is this a flush?" is a question, not an edit.
  if(!change&&!/\b(?:instead|became|becomes?|was|were|if|sub(?:stitute)?|now)\b/.test(s))return
  let source,dest
  if(parts.length>1){
    const from=parts.slice(0,-1).join(' ')
    source=fields(from);dest=fields(parts.at(-1))
    if(/substitut(?:e[ds]?|ing)\b.*\bfor\b/.test(s))[source,dest]=[dest,source]
  }else if(change&&refs.length===2){
    source=fields('@'+refs[0]);dest=fields('@'+refs[1])
  }else if(change&&suffix.includes(' a ')){
    const parts=suffix.split(/ an? /)
    source=fields(parts[0]);dest=fields(parts.at(-1))
  }else if(active&&refs.length===1&&/\binstead\b/.test(s)){
    source={};dest=fields(suffix)
  }else return
  if(change&&!specific(source)&&/^(?:turned|changed|switched|converted|replaced)$/.test(change[0])){
    source=fields(s.slice(0,at))
  }
  if(!specific(dest)||dest.pos!=null||((!change||/^(?:make|made)$/.test(change[0]))&&refs.length>2))return
  if(!change&&!specific(source)&&!/\b(?:it|this|that|one|instead|same|mine|the other)\b/.test(s))return
  const compound=refs.length>2||/\b(?:both|all|every)\b/.test(suffix)||/\b(?:and|then) (?:change|replace|swap|remove|add|turn)\b/.test(s)
  return {action:'replace',source,dest,at:at??0,compound}
}

function resolveBase(ctx,active,op,sourceText) {
  if(active){
    const point=ctx.inspected
    const seen=ctx.prev?.visual?.rows?.[point?.row]?.cards
    const same=seen?.length===active.cards.length&&seen.every((c,i)=>c===active.cards[i])
    const selected=same&&pack.has(point?.card)&&active.cards[point?.index]===point.card
    return [{state:active,index:selected?point.index:point?undefined:active.index}]
  }
  const {q,prev,v,inspected:point}=ctx
  const useTable=/\b(?:actual|real|live|on the table|my private|my hole)\b/.test(sourceText)
  const rows=!useTable&&prev?.visual?.rows?.some(r=>valid(r?.cards))?prev.visual.rows:null
  const lesson=!rows&&q?visibleRows(q,ctx):null
  const items=rows||lesson
  if(!items){
    if(!v)return []
    const cards=[...v.mine,...v.board]
    if(!valid(cards))return []
    const index=/\briver\b/.test(sourceText)&&v.board.length===5?6:/\bturn card\b/.test(sourceText)&&v.board.length>=4?5:undefined
    return [{state:{kind:'cards',cards,origin:'table'},index}]
  }
  const explicit=/\b(?:top|upper|first) (?:row|hand)\b/.test(sourceText)?0:
    /\b(?:bottom|lower|second) (?:row|hand)\b/.test(sourceText)?1:null
  const selected=point&&Number.isInteger(point.row)&&Number.isInteger(point.index)&&
    rows?.[point.row]?.cards?.[point.index]===point.card&&pack.has(point.card)
  const choice=explicit??(selected&&!specific(op.source)?point.row:null)
  return items.flatMap((r,i)=>{
    if(choice!=null&&i!==choice||!valid(r?.cards))return []
    const highlight=r.highlight||r.focus
    const index=selected&&i===point.row?point.index:highlight?.length===1?highlight[0]:undefined
    return [{state:{kind:'cards',cards:[...r.cards],origin:lesson?'lesson':'example',
      asked:prev?.topic?.asked||(['flush','straight','pair'].includes(prev?.key)?prev.key:undefined)},index}]
  })
}
function matches(cards,ref,index) {
  if(!specific(ref))return cards.length===1?[0]:Number.isInteger(index)&&cards[index]?[index]:[]
  return indices(cards).filter(i=>(ref.pos==null||i===(ref.pos===-1?cards.length-1:ref.pos))&&
    (!ref.rank||ref.rank===cards[i][0])&&(!ref.suit||ref.suit===cards[i][1]))
}
// A rank-only or suit-only draw has multiple physical completions. Count
// them all and leave the branch unchanged until a specific card is chosen.
function possibleDraw(state,ref) {
  const {cards}=state
  if(!ref.rank&&!ref.suit)return clarify('What rank and suit should the extra card have?')
  const candidates=[...pack].filter(c=>!cards.includes(c)&&(!ref.rank||c[0]===ref.rank)&&(!ref.suit||c[1]===ref.suit))
  if(!candidates.length)return clarify('All those cards are already here. Which different card should we try?')
  const byCategory=new Map()
  for(const c of candidates){
    const hand=evaluate([...cards,c])
    byCategory.set(hand.name,1+(byCategory.get(hand.name)||0))
  }
  const options=[...byCategory].map(([name,n])=>name+' ('+n+')').join(', ')
  const subject=ref.suit?suits[ref.suit]:words[faces.indexOf(ref.rank)+2]+(ref.rank==='6'?'es':'s')
  const result='I checked '+candidates.length+' possible '+subject+'. '+(byCategory.size===1?
    'Each would give you the same category, '+[...byCategory.keys()][0].toLowerCase()+'.':options+'.')
  const lead=ref.suit&&cards.filter(c=>c[1]===ref.suit).length===4?'A fifth '+suits[ref.suit].slice(0,-1)+' would complete the flush. ':''
  const question=ref.suit?'Which rank should we add to try it?':'Which suit should we add to try it?'
  const plan=idea(lead+result+' '+question,'outs',{title:'Before the draw',rows:[row(cards,assessment(cards))]})
  return {plan:{...plan,pendingCard:{rank:ref.rank,suit:ref.suit}}}
}

function modify(ctx,active,op,s) {
  const {action,source,dest}=op
  const help=text=>clarify(text,active?explainCards(ctx,active).visual:ctx.prev?.visual)
  if(op.compound)return help('Let’s make one change at a time. Which card should we start with?')
  const rows=resolveBase(ctx,active,op,s)
  if(!rows.length)return help('Which hand should I change? Please give the cards with their suits.')
  let chosen,after,focus
  if(action==='add'){
    if(rows.length!==1)return help('Which row should get the extra card?')
    chosen=rows[0].state
    if(chosen.cards.length===7)return help('You have seven cards already, the most you can use in Hold’em. Which card would you like to replace?')
    if(!source.card)return possibleDraw(chosen,source)
    if(codes(op.value).length>1)return help('Let’s add one card at a time. Which one comes first?')
    after=[...chosen.cards,source.card]
    focus=after.length-1
  }else{
    const options=rows.flatMap(({state,index})=>matches(state.cards,source,index).map(slot=>({state,slot})))
    if(!options.length&&specific(source))return help('I can’t find '+(source.card?shorthand(source.card):'that card')+' in this example. Which card did you mean?')
    if(options.length!==1)return help('Which card should change? Please name its rank and suit'+(rows.length>1?' and the row':'')+'.')
    const {state,slot}=options[0]
    chosen=state
    const before=state.cards[slot]
    after=[...state.cards]
    if(action==='remove'){
      if(after.length===1)return help('That is the only card in this example. What should replace it?')
      after.splice(slot,1)
    }else{
      const to=(dest.rank||before[0])+(dest.suit||before[1])
      if(before===to)return help(shorthand(before)+' already has that rank and suit. What should change?')
      after[slot]=to
      focus=slot
    }
  }
  if(!valid(after)){
    const rejected=help('That would create a duplicate card. Each exact card appears only once. Which other card should we use?')
    // Keep only the intended location of the rejected operation. A learner
    // can name a different card without repeating the source or altering undo.
    if(active)rejected.plan.pendingEdit={action,slot:focus,holding:chosen.cards.join('')}
    return rejected
  }
  const state={kind:'cards',origin:chosen.origin,privateFirst:chosen.privateFirst&&(action==='replace'||action==='add'),cards:after,asked:target(ctx.f)||chosen.asked,index:focus}
  const plan=explainCards(ctx,state,chosen)
  const detail=drawDetails(ctx,state)
  if(detail){
    plan.text=plan.text.split('. ')[0]+'. '+detail.text
    plan.key=detail.key
    plan.tool=detail.tool
    plan.visual.rows.push(...detail.visual.rows.slice(1))
  }
  // After tapping a comparison card focus the changed row. The original
  // remains in the immutable trail for an explicit comparison or undo.
  if(ctx.inspected&&chosen.origin==='example'&&ctx.prev?.visual?.rows?.length>=2){
    plan.visual.rows=plan.visual.rows.slice(-1)
  }
  return {base:chosen,state,plan}
}

// Identify physical completion cards before talking about their ranks.
// This is the chance of hitting the requested pattern, never a win rate.
function drawDetails(ctx,state){
  const {t,f}=ctx, {cards}=state
  if(![5,6].includes(cards.length)||/\b(?:won|winning|win|beat|ahead|pot odds)\b/.test(t))return
  const goal=target(f)||state.asked
  if(!['straight','straight flush','flush'].includes(goal))return
  if(!/\b(?:which|what|name|list|tell|show|give)\b/.test(t)||!/\b(?:ranks?|values?|numbers?|cards?|outs?)\b/.test(t)||
     !/\b(?:help\w*|hit|finish|make|complete|outs?|need|looking|waiting|missing|give)\b/.test(t))return
  const filled=cs=>goal==='straight'?!!run(cs):goal==='flush'?suitGroups(cs)[0].n>=5:evaluate(cs).rank===8
  if(filled(cards))return
  const outs=[...pack].filter(c=>!cards.includes(c)&&filled([...cards,c]))
  const ranks=[...new Set(outs.map(c=>c[0]))].map(r=>words[faces.indexOf(r)+2])
  const article=w=>(/^[aeiou]/.test(w)?'an ':'a ')+w
  const what=ranks.length===1?'Only the '+ranks[0]+' works':ranks.length===2?'Either '+article(ranks[0])+' or '+article(ranks[1])+' works':
    ranks.length?'Look for '+ranks.join(', '):'No single card works'
  const text=what+' on the next card. '+outs.length+' of '+(52-cards.length)+' unseen cards would complete the '+goal+'.'+
    (goal!=='straight'&&outs.length?' They need to be '+suits[outs[0][1]]+'.':'')
  const visual={title:'One card away?',rows:[{label:'Seen',cards:[...cards]}]}
  for(let i=0;i<outs.length;i+=6)visual.rows.push({label:i?'Also':'Would help',cards:outs.slice(i,i+6)})
  return idea(text,'outs',visual)
}

function inspectDraw(ctx,state) {
  const {t,f}=ctx
  const named=drawDetails(ctx,state)
  if(named)return named
  if(/\b(?:how many|number of)\b.*\b(?:cards?|streets?)\b.*\b(?:after|following)\b.*\b(?:flop|turn|river)\b/.test(t)&&!/\b(?:help|make|complete|need|improve|outs?)\b/.test(t)){
    const stage=t.match(/\b(?:after|following)\b.*\b(flop|turn|river)\b/)[1]
    return idea(({flop:'Two more shared cards can appear after the flop. The turn is fourth, then the river is fifth.',turn:'After the turn only one shared card remains, the river.',river:'After the river no more shared cards will appear.'})[stage],
      'streets',explainCards({...ctx,t:'your cards'},state).visual)
  }
  if(!/\b(?:outs?|odds|chance\w*|probability|likely|likelihood|how often|how many|possibility|improv\w*)\b/.test(t)||/\bpot odds\b/.test(t))return
  const asked=target(f)||state.asked
  const {cards}=state
  if(/\b(?:win|winning|beat|ahead)\b/.test(t))return idea('I can work out the chance of improving these cards. Winning also depends on the other hands. Which pattern are you hoping to make?','chance',explainCards(ctx,state).visual)
  if(/\bhow many\b/.test(t)&&!/\b(?:outs?|unseen|left|help|remain|improve|need|finish|complet|mak|hit|give|draw)\w*\b/.test(t))return
  if(['flush','straight','straight flush'].includes(asked)){
    const plan=drawQuestion({f:{...f,cards,hands:[asked]},t})
    if(plan&&asked==='flush'&&[5,6].includes(cards.length)&&/\bhow many\b/.test(t)){
      const named=!f.cards.length&&f.suits.length===1?f.suits[0]:null
      const groups=suitGroups(cards)
      const group=named?groups.find(g=>g.s===named):groups[0]
      if(named&&group.n<4){
        return idea('There '+(group.n===1?'is ':'are ')+count(group.n,named)+' here. One more cannot complete a flush in '+suits[named]+'.',
          'outs',{title:'Count the matching symbols',rows:[{label:'Seen',cards:[...cards],highlight:indices(cards).filter(i=>cards[i][1]===named)}]})
      }
      if(group.n===4)plan.text='You need one more '+suits[group.s].slice(0,-1)+'. '+plan.text
    }
    if(plan)return plan
  }
  if(!/\b(?:improv\w*|outs?)\b/.test(t))return
  if(cards.length===7)return idea('There’s no next card after seven cards. Which earlier spot should we try?','chance',explainCards(ctx,state).visual)
  if(cards.length!==5&&cards.length!==6)return clarify('Which two private cards and three or four shared cards should I use to count improvements?').plan
  if(asked&&target(f))return clarify('Should we count every higher hand category, or are you looking for a specific pattern?').plan
  const result=improvements(cards)
  const pct=n=>Number((100*n).toFixed(1))+'%'
  const timing=cards.length===5?' By the river the chance is '+pct(result.byRiver)+'.':''
  return idea(result.outs.length+' of '+(52-cards.length)+' unseen cards improve the hand category on the next card ('+
    pct(result.next)+').'+timing+' That measures improvement, not winning.','chance',explainCards(ctx,state).visual)
}

// Never infer the board from a bare card list. Only an explicit split
// between private and shared cards licenses a paired-board warning.
function privateFirst(ctx,cards){
  const parts=annotate(ctx.f).split(/\b(?:flop|board|shared cards|community cards)\b/)
  return cards.length>=5&&parts.length===2&&/\b(?:i (?:hold|have|got)|my (?:two |hole |private )?cards)\b/.test(parts[0])&&
    codes(parts[0]).length===2&&codes(parts[1]).length===cards.length-2
}
function pairedBoardThreat(state){
  if(!state.privateFirst)return ''
  const board=state.cards.slice(2)
  const pair=board.find(c=>board.filter(other=>other[0]===c[0]).length===2)
  if(!pair)return ''
  const unseen=[...pack].filter(c=>!state.cards.includes(c))
  for(const card of board){
    const pocket=unseen.filter(x=>x[0]===card[0]).slice(0,2)
    if(pocket.length!==2)continue
    const rival=evaluate([...board,...pocket])
    if(rival.rank!==6&&rival.rank!==7)continue
    return 'The shared cards include '+list(board.filter(c=>c[0]===pair[0]))+'. Someone holding '+list(pocket)+' would already have '+(rival.rank===6?'a full house':'four of a kind')+'. That’s one possibility, not a read on their cards.'
  }
  return ''
}

function supplied(ctx,cards) {
  if(!valid(cards)){
    if(cards.length>7)return clarify('Hold’em allows at most seven cards. Which cards belong to this hand?')
    return clarify('The same card cannot appear twice. Which duplicate did you mean to replace?')
  }
  const state={kind:'cards',cards:[...cards],origin:'learner',privateFirst:privateFirst(ctx,cards),asked:target(ctx.f)}
  return {state,newRoot:true,plan:inspectDraw(ctx,state)||explainCards(ctx,state)}
}
function pairedLists(s) {
  const halves=s.split(/\b(?:vs|versus|against|compared (?:to|with)|beat[s]?|or|and)\b/)
  if(halves.length!==2)return
  const [a,b]=halves.map(codes)
  if(a.length>=5&&b.length>=5&&valid(a)&&valid(b))return {plan:comparison(a,b)}
}

// Unknown cards remain a *set of possibilities*. A card may already be
// face down somewhere else. Counting it as unseen does not assert that it
// will arrive, or even that it is still in the dealer's stack.
function unseenSuit(ctx,active,cards,s) {
  const {t,v,q,showdown}=ctx
  if(q||showdown||!/\b(?:unseen|still available|remain\w*|left|in the deck|still out|still possible|not seen|not showing)\b/.test(t)||
    !/\b(?:how many|count|number of|which|what)\b/.test(t))return
  const prompt=s.replace(tagged,'')
  const named=[...new Set((prompt.match(/\b(?:spades?|hearts?|diamonds?|clubs?)\b/g)||[]).map(w=>w[0]))]
  if(!named.length&&!/\b(?:my|this|our|same|that|each|every|per) suits?\b/.test(t))return
  const table=!cards.length&&!active&&v
  const seen=cards.length?cards:active?.cards||table&&[...v.mine,...v.board]
  if(!valid(seen))return
  const groups=suitGroups(seen)
  const each=/\b(?:each|every|per) suit\b/.test(t)
  const samePrivate=table&&v.mine[0][1]===v.mine[1][1]
  const target=named.length?named:each?groups.map(g=>g.s):samePrivate?[v.mine[0][1]]:
    !table&&groups[0].n>groups[1].n&&groups[0].n>=4?[groups[0].s]:[]
  if(!target.length)return clarify('Which suit do you want to count? The visible cards have different symbols.')
  const unseen=[...pack].filter(c=>!seen.includes(c))
  const lines=target.map(suit=>{
    const n=unseen.filter(c=>c[1]===suit).length
    return n+' '+(n===1?suits[suit].slice(0,-1):suits[suit])+' unseen (13 − '+(13-n)+')'
  })
  const total=target.length===1?unseen.filter(c=>target.includes(c[1])).length:null
  const four=target.length===1&&seen.filter(c=>c[1]===target[0]).length===4&&seen.length>=5&&seen.length<7
  const draw=four?' Each would complete the flush. The chance on the next card is '+total+' of '+unseen.length+' ('+Number((100*total/unseen.length).toFixed(1))+'%).':''
  const note=seen.length===7?' All seven cards are already out.':' Other players may hold some of them.'
  const highlight=indices(seen).filter(i=>target.includes(seen[i][1]))
  const visual={title:'Count the visible symbols',rows:[{label:'Seen',cards:[...seen],highlight}]}
  const detail=total&&/\b(?:which|what cards)\b/.test(t)?' '+list(unseen.filter(c=>target.includes(c[1])))+'.':''
  const plan=idea(lines.join(', ')+'.'+detail+draw+note,'outs',visual)
  if(cards.length)return {state:{kind:'cards',origin:'learner',cards:seen,asked:target.length===1?'flush':undefined},newRoot:true,plan}
  return {plan}
}

function unspecified(ctx,active,s) {
  const {f,t,v}=ctx
  if(active||ctx.q||ctx.showdown||ctx.inspected||f.cards.length||f.suits.length||f.colors.length||f.hands.length)return
  const given=s.match(/\b(?:i have|ive got|i got|holding|given|with|suppose|there are) (?:just |exactly |only )?(one|two|three|four|five|six|seven|eight|nine|ten|\d+) (?:playing )?cards?\b/)
  if(!given||!/\b(?:my hand|what hand|which hand|tell|identify|evaluate|work out|know|how strong|how good|what (?:do i|would i|have i)|what am i holding)\b/.test(t))return
  const n=Number(given[1])||words.indexOf(given[1])
  if(n>7)return clarify('In Hold’em you can use at most seven cards. Which cards should I check?')
  if(v&&n===v.mine.length+v.board.length&&/\b(?:here|table|actual|real|this deal|right now)\b/.test(t))return
  return clarify('The number of cards alone doesn’t identify a hand. Which ranks and suits do you have?')
}

// Two private cards and the flop make five cards visible. A turn is
// the sixth and a river the seventh. Never infer the skipped street or
// silently substitute an earlier hypothetical draw pictured by the guide.
function streetChange(ctx,active,s) {
  // The target may be a street ("the last board card"), or a trailing
  // location in a correction ("I meant 5♠ on the turn"). Resolve an
  // explicit return reference against the active hand before changing it.
  s=s.replace(/\b(?:last|final|fifth|5th) (?:board|community|shared) card\b/g,'river')
     .replace(/\b(?:fourth|4th) (?:board|community|shared) card\b/g,'turn')
  if(active&&/\b(?:return|back|resume|earlier|that example|our example)\b/.test(s)){
    const cut=s.search(/\b(?:change|swap|switch|replace|make) (?:my |the |our )?(?:river|turn)\b/)
    if(cut>0){
      const reference=codes(s.slice(0,cut))
      if(reference.length&&(!active.privateFirst||reference.length!==2||!reference.every(c=>active.cards.slice(0,2).includes(c))))
        return clarify('I can’t match those private cards to the earlier example. Which board should I use?')
      s=s.slice(cut)
    }
  }
  s=s.replace(/\b(?:meant|mean|try|use|make it|actually|instead) (?:the )?(@[2-9TJQKA][cdhs]) (?:on|for|as) (?:the )?(river|turn)\b/,'$2 is $1')
     .replace(/\b(?:make|made|try|use) (?:the )?(river|turn) (?:the )?(@[2-9TJQKA][cdhs])\b/,'$1 is $2')
  const match=s.match(/\b(turn|river|next (?:shared |community )?card)(?: card)? (?:is|was|were|becomes?|comes?(?: up)?|brings?|would be|had been|to|with|for)\b/)
  if(!match||/\b(?:not|dont|never|why did|did you)\b/.test(s))return
  const value=s.slice(match.index+match[0].length).trim()
  const ref=fields(value)
  if(!ref.rank&&!ref.suit)return
  if(codes(value).length>1)return clarify('Let’s deal one card at a time. Which card comes first?')
  const before=codes(s.slice(0,match.index))
  const inline=before.length>=5
  if(before.length&&!inline)return
  const table=!active&&!inline&&ctx.v&&!ctx.q&&!ctx.showdown&&ref.card
  if(!active&&!inline&&!table)return
  if(inline&&!valid(before))return supplied(ctx,before)
  const base=inline?{kind:'cards',origin:'learner',cards:before,privateFirst:privateFirst(ctx,before),asked:target(ctx.f)}:
    active||{kind:'cards',origin:'table',privateFirst:true,cards:[...ctx.v.mine,...ctx.v.board]}
  const n=base.cards.length
  const slot=match[1]==='turn'?5:match[1]==='river'?6:n
  if(n<5)return clarify('The flop brings three cards together. Which two private cards and three flop cards should we use?')
  if(slot>n)return clarify('The turn comes before the river. Which card came on the turn?')
  if(slot>=7)return clarify('All seven cards are visible. Which card should we replace?')
  if(slot<n&&!ref.card&&!/\b(?:rank|suit)\b/.test(s))return clarify('Which exact card should replace '+shorthand(base.cards[slot])+'? Please include its rank and suit.')
  const op=slot===n?{action:'add',source:ref,value}:{action:'replace',source:{pos:slot},dest:ref}
  const result=modify(ctx,base,op,s)
  if(result.state){
    if(base.privateFirst||table||inline&&privateFirst(ctx,before))result.state.privateFirst=true
    const street=slot===5?'turn':'river'
    result.plan.visual.title='Hypothetical '+street
    if(slot===n)result.plan.text=result.plan.text.replace(/^Add /,'On the '+street+', add ')
  }
  if(inline||table)return {...result,state:result.state||base,newRoot:true}
  return result
}

function repairEdit(ctx,active,s,cards){
  const pending=ctx.prev?.pendingEdit
  if(!active||!pending||pending.holding!==active.cards.join('')||cards.length!==1)return
  if(!/^(?:(?:sorry|sorry i|no|oops|wait|actually|i meant|meant|i mean|make it|try|use|the|maybe) )*@[2-9TJQKA][cdhs](?: instead| please| then)?$/.test(s))return
  const {action,slot}=pending
  if(action==='add'&&slot===active.cards.length)return modify(ctx,active,{action,source:fields(s),value:s},s)
  if(action==='replace'&&Number.isInteger(slot)&&active.cards[slot]){
    return modify(ctx,active,{action,source:{pos:slot},dest:fields(s)},s)
  }
}

// Either the public projection or a labelled example supplies the board.
// Never attach the live board to an unrelated, unlabelled learner holding.
function replacePrivate(ctx,active){
  if(ctx.q||ctx.f.rejected||ctx.showdown&&!active)return
  const request=privatePairRequest(ctx.f.raw)
  if(!request||request.owner==='them')return
  const table=ctx.v&&{kind:'cards',origin:'table',privateFirst:true,cards:[...ctx.v.mine,...ctx.v.board]}
  const base=active||table
  if(!base)return request.error?clarify(request.error):undefined
  if(!valid(base.cards)||base.cards.length!==2&&!base.privateFirst&&base.origin!=='table')
    return clarify('Which two cards in that example are private, and which are shared?')
  const issue=pairProblem(request,base.cards.slice(0,2))
  if(issue)return clarify(issue)
  const cards=[...request.cards,...base.cards.slice(2)]
  if(!valid(cards))return clarify('A private card is already on the board. Which other card should we try?')
  const state={kind:'cards',origin:base.origin,privateFirst:true,cards,asked:target(ctx.f)||base.asked}
  const plan=explainCards(ctx,state,base)
  plan.text='Hypothetical only. '+plan.text
  plan.visual.note='Your private cards change. '+(cards.length>2?'The same shared cards stay on the table.':'The flop has not been dealt yet.')
  return {state,base,plan}
}

export function fullCards(ctx,active) {
  const {f,t,showdown}=ctx
  if(active&&(active.kind!=='cards'||!valid(active.cards)))return
  const s=annotate(f).replace(/\b(?:scratch|remove|drop|take out|replace) (?:the )?(@[2-9TJQKA][cdhs]) (?:and |then )?(?:make it|use|put|add|give me|try) (?:the )?(@[2-9TJQKA][cdhs])/,'replace $1 with $2')
  const cards=codes(s)
  if(showdown&&!active&&privatePairRequest(f.raw))return
  if(cards.length>=10){
    const comparison=pairedLists(s)
    if(comparison)return comparison
  }
  const missing=unspecified(ctx,active,s)
  if(missing)return missing
  const explicit=repairEdit(ctx,active,s,cards)||streetChange(ctx,active,s)||replacePrivate(ctx,active)
  if(explicit)return explicit
  const pending=ctx.prev?.pendingCard
  if(active&&pending&&s.split(' ').length<=4&&!/\b(?:remove|swap|change|replace|drop|ignore|dont|undo|add|not|instead)\b/.test(s)){
    const value=fields(s)
    const rank=value.rank||pending.rank, suit=value.suit||pending.suit
    if(rank&&suit&&pack.has(rank+suit)&&(!pending.rank||pending.rank===rank)&&(!pending.suit||pending.suit===suit)){
      const result=modify(ctx,active,{action:'add',source:{card:rank+suit},value:s},s)
      if(!result.state)result.plan.pendingCard={rank:pending.rank,suit:pending.suit}
      return result
    }
  }
  const op=editRequest(s,active)
  if(op&&/\b(?:do not|dont|never|not asking|without|didnt|did not|did you|why did|why would|you said)\b/.test(s)){
    if(active)return {plan:explainCards(ctx,active)}
    return
  }
  const before=op?codes(s.slice(0,op.at)):[]
  const inline=before.length>=2
  if(!active&&!inline&&op?.action==='add'&&!op.source.card)return
  // The result handler owns public showdown substitutions, including
  // changing a river across both hands. Never infer a rival’s hidden cards.
  if(!active&&!inline&&(showdown&&cards.length<=2||/\b(?:opponent|rival|their|his|her|he|she|maya|jules|theo)\b/.test(t)&&cards.length<=2))return
  const ungrounded=op&&!active&&!ctx.q&&!ctx.showdown&&!ctx.prev?.visual&&!ctx.inspected&&!cards.length
  if(ungrounded&&/\b(?:chang(?:e[ds]?|ing)|replac(?:e[ds]?|ing)|sw[ao]p|remove|subtract|take out|drop|trade|exchange)\b/.test(s)&&
    !/\b(?:raise|bet|chips?|pot|price|stack|guidance|voice|coaching|settings|mode|practice)\b/.test(s)&&!specific(op.source)){
    return clarify('Which card should '+(op.action==='remove'?'I remove':'change')+'? Please name its rank and suit.')
  }
  if(op&&(active||cards.length||inline||ctx.inspected||op.source.rank||op.source.pos!=null)){
    if(op.action==='add'&&before.length===0&&cards.length>=3&&!active)return supplied(ctx,cards)
    if(inline&&!valid(before))return supplied(ctx,before)
    const source=inline?{kind:'cards',cards:before,origin:'learner',asked:target(f)}:active
    const result=modify(ctx,source,op,s)
    if(inline)return {...result,state:result.state||source,newRoot:true}
    return result
  }
  if(active&&!op&&/\b(?:replace|replaced|swap|swapped|change|remove|switch|trade|flip|exchange)\b/.test(s)&&
    !/\b(?:what changed|did|why|changed|show|undo|back)\b/.test(s)){
    return clarify('Which card should change, and what should take its place?',explainCards(ctx,active).visual)
  }
  const unseen=unseenSuit(ctx,active,cards,s)
  if(unseen)return unseen
  if(cards.length>=2)return supplied(ctx,cards)
  if(!active){
    if(cards.length===1&&/\b(?:rank|suit|symbol|shape|color|meaning|mean|read|card|stands? for)\b/.test(t))return supplied(ctx,cards)
    return
  }
  if(f.actions.some(a=>a!=='check')||f.actions.includes('check')&&!/check (?:that|again|your)/.test(t)||/\b(?:real|actual|live|practice|practise|test me|quiz|my progress|new example|another example|poker night|new deal|earlier hand|start over|pot|blind|betting)\b/.test(t))return
  if(/\b(?:what is (?:a|an)|define|tell me about|explain (?:a|an))\b/.test(t)&&!/\b(these|those|here|this|my)\b/.test(t))return
  const asked=target(f)||active.asked
  const state={...active,asked}
  const draw=inspectDraw(ctx,state)
  if(draw)return {state,plan:draw}
  if(f.hands.length>1)return
  if(cards.length===1&&active.cards.includes(cards[0])&&/\b(?:where|which|read|rank|suit|symbol|mean|what is)\b/.test(t)){
    const i=active.cards.indexOf(cards[0])
    const plan=explainCards(ctx,{kind:'cards',cards,origin:'learner'})
    plan.visual={title:'Your example',rows:[row(active.cards,assessment(active.cards),null,[i])]}
    return {state:{...state,index:i},plan}
  }
  if(f.repeat&&ctx.prev?.visual&&!f.simpler&&!cards.length&&!f.hands.length&&!f.actions.length&&
    /^(?:(?:please|can you|could you) )?(?:show|repeat|say|do|again)/.test(t)){
    const {text,key,visual,tool}=ctx.prev
    return {state,plan:{text,key,visual,tool}}
  }
  if(/\b(?:help|improve|make|give)\b/.test(t)&&f.suits.length===1&&active.cards.length<7&&/\b(?:would|could|will|can)\b/.test(t)&&!f.hands.length){
    return possibleDraw(active,{suit:f.suits[0]})
  }
  if(f.simpler||target(f)||/\b(?:what hand|which|highest|lowest|what suit|what rank|same|symbol|suited|read|wrap|how about|how much|why|how so|check again|sure|recount|right|what about|would i|what (?:do i|is|did|have)|how many|same suit|kickers?|best (?:5|five)|cards? count|cards? (?:matter|play)|win|winning|winner|ahead|beat|improve|now|changed|show me)\b/.test(t)){
    return {state,plan:explainCards(ctx,state)}
  }
}
