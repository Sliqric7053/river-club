// Tutor for relationships, not term lookups. Each visual is derived from a
// checked example, a set of learner-supplied cards or the public lesson.
import { evaluate, compare, deck } from './cards.js'
import { hierarchy, terms } from './reference.js'
import { contrast } from './showdown.js'
import { handOf, atRank } from './semantics.js'
import { shorthand, cardName, suits, symbol } from './art.js'
import { exercise } from './course.js'

const patterns=['order','pair','order','order','straight','flush','house','order','order','order']
const category=e=>e.name==='Royal flush'?9:e.rank
const keyOf=e=>patterns[category(e)]
const make=(key,text,visual=null,tool=null,topic=null)=>({key,text,visual,tool,topic})
const example=(key,index=0)=>({type:'demo',key,index})
const trial=(key,index)=>({type:'practice',key,...(index==null?{}:{index})})
const row=(label,cards,highlight=[],dim=[])=>({label,cards,highlight,dim})
const view=(title,rows,note)=>({title,rows,note})
const handText=cards=>cards.map(shorthand).join(' ')
const ready=cards=>Array.isArray(cards)&&cards.length>0&&cards.length<=7&&new Set(cards).size===cards.length&&cards.every(c=>deck().includes(c))
const indices=cards=>cards.map((_,i)=>i)
const variants={pair:'pair',straight:'straight',flush:'flush',house:'house',kicker:'kicker','straight flush':'straight-flush','full house':'house','one pair':'pair'}
const color = s => 'hd'.includes(s)?'red':'black'
const countSuits=cards=>Object.keys(suits).map(s=>[s,cards.filter(c=>c[1]===s).length]).sort((a,b)=>b[1]-a[1])
const countWord=n=>['zero','one','two','three','four','five','six','seven'][n]

function conceptFor(e){
  if(e.rank===0)return 'There is no pair, five-rank run or matching group of five symbols.'
  if(e.rank===1)return 'The matching ranks are '+handText(e.best.slice(0,2))+'. Three extra cards can break a tie.'
  if(e.rank===2)return 'The two pairs are '+handText(e.best.slice(0,2))+' and '+handText(e.best.slice(2,4))+'. The extra card is '+shorthand(e.best[4])+'.'
  if(e.rank===3)return 'These three have the same rank, '+handText(e.best.slice(0,3))+'.'
  if(e.rank===5)return 'All five symbols in this example are '+symbol[e.best[0][1]]+'. The numbers can skip.'
  if(e.rank===6)return 'One group of three, '+handText(e.best.slice(0,3))+', goes with a pair, '+handText(e.best.slice(3))+'.'
  if(e.rank===7)return 'The first four cards in the best five all have the same rank.'
  return 'Count up through '+handText([...e.best].reverse())+' without gaps.'+(e.rank===8?' The suits also match.':' The suits may differ.')
}

function readCards(cards,asked,changed){
  if(!ready(cards))return make('rank','Each exact card can appear only once. Which card should replace the duplicate?')
  const e=evaluate(cards)
  const target=handOf(asked)
  const [s,n]=countSuits(cards)[0]
  const hasRun=Array.from({length:10},(_,i)=>'A23456789TJQKA'.slice(i,i+5)).some(run=>[...run].every(r=>cards.some(c=>c[0]===r)))
  const qualifies=asked==='flush'?n>=5:asked==='straight'?hasRun:asked==='straight flush'?e.rank===8:target&&target.strength===category(e)+1
  const why=asked==='flush'&&n<5?'Only '+countWord(n)+' '+suits[s]+' here. A flush needs five of the same suit.':
    asked==='straight'&&!hasRun?'A straight needs five ranks in a row without gaps.':conceptFor(e)
  const normal=asked==='flush'&&e.rank===8
  const prompt=normal?'More than a regular flush. ':target&&cards.length===5||['flush','straight'].includes(asked)?qualifies?'Yes. ':'No. ':''
  const title=changed!=null?'Hypothetical change':'Your example'
  const dim=indices(cards).filter(i=>!e.best.includes(cards[i]))
  const visual=view(title,[row(e.name,cards,changed!=null?[changed]:indices(cards).filter(i=>!dim.includes(i)),dim)],cards.length>5?'Best five · '+handText(e.best):'')
  return make(target?patterns[target.strength-1]:keyOf(e),prompt+e.detail+'. '+why,visual,trial(keyOf(e)),{kind:variants[asked]||variants[keyOf(e)]||'given',asked,variant:'hsdc'.indexOf(s)})
}
function explicitCards(f,prev,picked){
  const cards=f.cards
  if(cards.length&&new Set(cards).size<cards.length)return make('rank','The same card cannot appear twice. Which duplicate did you mean to replace?')
  if(cards.length>7)return make('five','Which five to seven cards should I compare? Send just one holding, with a suit for each card.')
  if(cards.length>=5)return readCards(cards,f.hands[0])
  if(cards.length&&prev?.visual?.rows?.length&&/(?:swap|replace|change|instead|what if|use|try|switch|substitute)/.test(f.t)){
    const rows=prev.visual.rows.filter(r=>ready(r.cards)&&r.cards.length>=5)
    const source=cards.length===2?cards[0]:null
    const to=cards.at(-1)
    const pick=/\b(first|top|upper)\b/.test(f.t)?0:/\b(second|bottom|lower)\b/.test(f.t)?1:null
    const from=rows.filter((r,i)=>(pick==null||i===pick)&&(!source||r.cards.includes(source))&&(source||pick!=null||!picked||r===picked.base))
    if(!from.length&&source)return make(prev.key,'I can’t find '+shorthand(source)+' in this example. Which visible card should change?',prev.visual,null,prev.topic)
    if(from.length!==1)return make(prev.key,'Which row and card should change? Name the current card and the one you want instead.',prev.visual,null,prev.topic)
    const r=from[0],slot=source?r.cards.indexOf(source):picked?.base===r?picked.index:r.highlight?.length===1?r.highlight[0]:null
    if(!Number.isInteger(slot)||slot<0||slot>=r.cards.length)return make(prev.key,'Which card should I replace with '+shorthand(to)+'?',prev.visual)
    return readCards(r.cards.with(slot,to),f.hands[0]||prev.topic?.asked||prev.topic?.kind,slot)
  }
  if(cards.length===1&&/\b(rank|suits?|symbols?|shape|color|what|read|means?)\b/.test(f.t)){
    const c=cards[0]
    return make('suit',shorthand(c)+' is the '+cardName(c)+'. The number or letter tells its rank. The '+symbol[c[1]]+' shape tells its suit. Its colour is '+color(c[1])+'.',view('One card',[row(cardName(c),cards,[0])]),trial('suit'))
  }
  if(cards.length>1&&/\b(pair|suit|suited|same|match|flush|straight)\b/.test(f.t)){
    const e=evaluate(cards)
    const same=countSuits(cards)[0][1]===cards.length
    const answer=['flush','straight'].includes(f.hands[0])?'A '+f.hands[0]+' needs five cards. You have supplied '+cards.length+'.':
      f.hands.includes('pair')?(e.rank?'Yes. You have matching ranks.':'No. A pair needs two matching ranks.'):
      same?'Yes. All the suit symbols match.':'No. The suit symbols differ, even if the colours match.'
    return make(f.hands.includes('pair')?'pair':'suit',answer,view('Your example',[row('Look at the corners',cards,indices(cards))]))
  }
}
function runs(f){
  const {t,sequence}=f
  const low='A–2–3–4–5 is a five-high straight. The ace is low, just below the 2.'
  const high='An ace can end the highest straight, 10–J–Q–K–A.'
  const wrap='A straight cannot wrap around. An ace can start or end the run, never connect a king to a two.'
  const show=()=>contrast('wheel')
  if(/\bace high\b/.test(t)&&!/\b(?:straight|flush|pair|always)\b/.test(t)){
    const h=hierarchy[0]
    return make('order','Ace high means there is no pair or stronger hand. The ace is your highest card. Even a pair of twos beats it.',view('High card',[row('Ace high',h.cards,[0])]),trial('order'))
  }
  if(f.sequences.filter(s=>s.length===5).length===2){
    const rows=f.sequences.filter(s=>s.length===5).map(seq=>{
      const cards=seq.map((r,i)=>r+'shcds'[i])
      if(!ready(cards))return null
      const e=evaluate(cards)
      return row(e.rank===4?e.detail:'Not a straight',cards,indices(cards).filter(i=>cards[i][0]==='A'))
    })
    if(rows.every(Boolean))return make('straight',rows.map((r,i)=>f.sequences[i].join('–')+' is '+r.label.toLowerCase()+'.').join(' ')+(f.sequences.some(s=>s.includes('A'))?' '+wrap:' A straight must have no gaps.'),view('Compare the ranks',rows,'Suits here are illustrative.'),trial('straight'),{kind:'wheel'})
  }
  const cards=sequence.map((r,i)=>r+'shcds'[i])
  if(sequence.length===5&&new Set(sequence).size===5){
    const e=evaluate(cards)
    const qualifies=e.rank===4
    const why=qualifies ? e.values[0]===5?low:e.values[0]===14?high:e.detail+'. Count five ranks in order without skips.':
      sequence.includes('A')?wrap:'A straight needs five consecutive ranks. A gap breaks the run.'
    return make('straight',(qualifies?'Yes. ':'No. ')+why,view('Checking the ranks',[row(qualifies?e.detail:'No straight',cards,indices(cards).filter(i=>cards[i][0]==='A'))],'The suits here are illustrative. Only ranks were specified.'),trial('straight'),{kind:'wheel'})
  }
  if(sequence.length===5)return make('straight','No straight. A repeated rank cannot fill two places in a five-rank run. Count five different ranks with no gap.',contrast('straight'),trial('straight'))
  if(/\bwrap\w*\b/.test(t)||/\b(?:around|middle|connect\w*|bridge\w*)\b/.test(t)&&/\b(straight|ace|king)\b/.test(t)||sequence.join('').includes('KA2'))return make('straight','No. '+wrap+' '+low,show(),trial('straight'),{kind:'wheel'})
  if(/\bwheel\b/.test(t)||(/\bace\b/.test(t)||/\bA\b/.test(f.raw))&&/\b(highest|always|lowest|low|one|straight|start|end|count|high|below|above|before|after|strongest|biggest)\b/.test(t)&&!/\b(pair|lose|lost|win|beat|flush|hand)\b/.test(t)){
    const start=/always|every time/.test(t)?'No. The ace usually ranks highest. ':/low|start|below|before/.test(t)?'Yes. ':''
    return make('straight',start+low+' '+high,show(),trial('straight'),{kind:'wheel'})
  }
}
function comparison(a,b,ctx){
  const first=handOf(a),second=handOf(b)
  if(!first||!second)return null
  const ea=evaluate(first.cards),eb=evaluate(second.cards)
  const stronger=compare(ea,eb)
  if(!stronger)return make('duel','With two hands of the same kind, the ranks settle it. '+first.tie,view(first.name,[row('Example',first.cards)]),trial('duel'))
  const winner=stronger>0?first:second,other=stronger>0?second:first
  const i=winner.strength===9&&other.strength===8?0:winner.strength===6&&other.strength===5?1:null
  const q=i!=null?exercise('order',i):null
  const rows=q?q.rows.map(r=>row(evaluate(r.cards).name,r.cards)):[row(first.name,first.cards),row(second.name,second.cards)]
  const why=i===1?'A flush matches five suit symbols. A straight follows five ranks in a row with no gaps.':i===0?'A straight flush matches all five suits and has five consecutive ranks. Four of a kind matches four ranks.':
    [winner,other].map(h=>terms[h.name.toLowerCase()].split('.')[0]+'.').join(' ')
  // Exact frequencies in a uniform five-card deal, with straight flushes
  // (including the royal flush) excluded from straight and ordinary flush.
  const ways=[1302540,1098240,123552,54912,10200,5108,3744,624,36,4]
  if(/\b(?:why|rarer|rare|harder|how come)\b/.test(ctx.t)){
    const count=h=>ways[h.strength-1].toLocaleString('en-US')
    const rule='Poker ranks these by how rare they are in a five-card deal. There are '+count(winner)+' ways to make the stronger pattern and '+count(other)+' ways to make the other one.'
    return make('order',winner.name+' beats '+other.name.toLowerCase()+'. '+rule,view('Two separate examples',rows),trial('order'),{kind:'compare',a,b})
  }
  const judgement=winner.name+' beats '+other.name.toLowerCase()+'. '
  const same=/\bsame\b/.test(ctx.t)
  const ranking=/\b(?:does|would|can|will|is)\b.*\b(?:beat\w*|above|stronger|higher|better|outrank\w*)\b/.test(ctx.t)
  const answer=same?'No. ':ranking?(stronger>0?'Yes. ':'No. '):''
  const text=ctx.q?.key==='order'&&!ctx.answered&&ctx.phase!=='demo'&&!ranking?why+' Compare the patterns first.':answer+judgement+why
  return make('order',text,view('Two separate examples',rows),i!=null?example('order',i):trial('order'),{kind:'compare',a,b})
}
function flush(f,ctx){
  const {t,colors,suits:seen}=f
  const positive=!/\bnot\b/.test(t)&&/\b(?:five|5|all)\s+(?:of (?:the )?|the )?(?:same suit|matching (?:suit|shape|symbol)s?|heart|spade|club|diamond)\b/.test(t)&&seen.length<=1
  const colorWords=colors.length||/\bcolors?\b/.test(t)
  const current=ctx.prev?.key==='flush'||ctx.q?.key==='flush'
  const called=f.hands.includes('flush')
  const count=/\b(five|5)\b/.test(t)
  const mixed=seen.length>1||/\bnot (?:all|the same)\b/.test(t)||/\b(different|mixed|mix|mixing|separate)\b.*\bsuits?\b/.test(t)
  if(!called&&!current&&!(count&&(colorWords||mixed))&&!(f.colors.length&&/\ball\b/.test(t)))return
  if(/draw|\bouts?\b|chance|odds|probabil|by the river/.test(t))return
  const four=/\b(four|4)\b/.test(t)&&(/\b(suits?|heart|club|spade|diamond)\b/.test(t)||current||called)
  const only=/\b(have to|need|must|only|always)\b/.test(t)&&seen.length===1
  if(!positive&&!mixed&&!colorWords&&!four&&!only)return
  const black=colors.includes('black')||seen.length&&seen.every(s=>'cs'.includes(s))
  const variant=seen.length===1?'hsdc'.indexOf(seen[0]):black?1:0
  const visual=contrast('flush',variant)
  const show=visual.rows[1].cards
  const name=black?'Spades ♠ and clubs ♣':'Hearts ♥ and diamonds ♦'
  const tint=black?'black':'red'
  if(only&&!four&&!mixed)return make('flush','Any one suit works. For a flush in '+suits[seen[0]]+', you need five '+suits[seen[0]]+'. Five matching symbols from any other suit would work too.',visual,trial('flush'),{kind:'flush',variant})
  if(four&&!mixed&&!positive)return make('flush','Four matching symbols aren’t enough for a flush. You need a fifth card of that suit. Until then, it’s only a possibility if more cards are coming.',visual,trial('flush'),{kind:'flush',variant})
  if(positive&&!mixed)return make('flush','Yes. Five cards with the same suit symbol make a flush. If those ranks also run in order, you have an even stronger straight flush.',visual,trial('flush'),{kind:'flush',variant})
  const observing=current&&!f.ask&&!called&&!mixed&&colorWords
  if(observing){
    const sample=ctx.q?.key==='flush'?(ctx.changed&&ctx.q.changed||ctx.q.rows)[0].cards:ctx.prev?.visual?.rows?.at(-1)?.cards
    const actually=sample?.map(c=>color(c[1]))
    if(sample?.length===5&&colors.length&&actually.some(c=>c!==colors[0]))return make('flush','Look again at the actual symbols. '+sample.map(shorthand).join(' ')+' are not all '+colors[0]+'. Which symbol occurs most?',view('Your example',[row('Five cards',sample)]),null,{kind:'flush',variant})
    const swap=visual.rows[0].cards[2]
    return make('flush','The colour matches. In the first row, '+shorthand(show[2])+' becomes '+shorthand(swap)+'. They’re still '+tint+'. Do all five symbols match?',visual,variant===0?{...example('flush'),changed:true}:trial('flush'),{kind:'check-color',variant})
  }
  const exact=seen.length===2?seen.map(s=>suits[s]+' '+symbol[s]).join(' and '):null
  const explanation=exact&&color(seen[0])!==color(seen[1])?'The suits '+exact+' have different symbols.':name+' are both '+tint+' but are different suits.'
  const possible=/\bcan .* (?:be|make|form) a flush\b/.test(t)&&!mixed&&seen.length<2
  const lead=possible?'Yes, if all five suits match. Colour alone is not enough. ':f.denied&&/\b(?:not|never)\s+(?:enough|a flush)\b/.test(t)?'Right, colour alone is not enough. ':mixed?'No. ':'No, colour alone is not enough. '
  return make('flush',lead+'A flush needs five cards of the same suit. '+explanation+' See the one symbol that changed? Want to try one yourself?',visual,trial('flush'),{kind:'flush',variant})
}
function pattern(f,ctx,kind,variant=0){
  const visual=contrast(kind,variant)
  if(!visual)return
  const [a,b]=visual.rows,at=a.highlight[0]
  const key=kind==='straight-flush'?'order':kind==='wheel'?'straight':kind
  const why=kind==='flush'?'A flush needs five matching suit symbols. Colour alone is not enough.':
    kind==='pair'?'Now two cards have the same rank. That’s a pair.':
    kind==='house'?'Now a group of three joins the other pair, making a full house.':
    kind==='straight-flush'?'The ranks still run in order. All five suits now match too, making a straight flush.':
    kind==='kicker'?'The pair still ties. The higher extra card breaks that tie.':
    kind==='wheel'?'Count from the ace up to five. An ace cannot join king to two.':'Now there is a straight, five ranks in a row.'
  return make(key,'In the second row, '+shorthand(a.cards[at])+' becomes '+shorthand(b.cards[at])+'. '+why,visual,trial(key),{kind,variant})
}
function handRules(f,ctx){
  const {t}=f
  if(/\b(third pair|three pairs?|3 pairs?)\b/.test(t)&&!/of a kind/.test(t))return make('five','Three pairs would need six cards. Only five count. With three pairs available and no stronger pattern, use the two highest pairs and your highest remaining card.',null,trial('five'))
  if(/\b(?:both|same|tie|each)\b/.test(t)&&/\bpairs?\b/.test(t)&&!/\b(suit|color|higher than|rank|house|number|flush)\b/.test(t)&&f.hands.length===1)return make('kicker','With the same pair, compare the three extra cards in each best five, highest first. The first different extra card, or kicker, decides. Equal ranks throughout mean a tie.',contrast('kicker'),trial('kicker'),{kind:'kicker'})
  if(/\b(sixth|6th|seventh|7th|extra|another)\b/.test(t)&&/\btie\b|\bsixth\b|\b6th\b/.test(t))return make('five','No. Only the best five cards count. A sixth card never breaks a tie. If those five are equal, the players share the pot they can win.',null,trial('five'))
  if(/\b(same|identical|equal|tied|tie|split|share)\b/.test(t)&&/\b(five|5|hand|board|pot|tie|cards|hands)\b/.test(t)&&!/\bsuits?|color|red|black|pairs?|flush|straight\b/.test(t)){
    const shared=hierarchy[9].cards
    if(evaluate(shared).name!=='Royal flush')return
    return make('duel','When the best five cards are equal, the tied players split the pot they can win. Suits never decide it. Here the shared royal flush is unbeatable, so everyone still playing shares.',view('Playing the board',[row('Shared by everyone',shared)]),trial('duel'),{kind:'tie'})
  }
  if(!/who (?:can|gets)/.test(t)&&/\b(?:use|using|only|play|must|have to|need|both|either|neither|count|ignore|without|zero|just|all five)\b/.test(t)&&/\b(?:private|hole|my (?:two |own |2 )?cards?|my hand|board|shared|community|both of mine|both cards|two cards|cards in my hand)\b/.test(t)&&!/\b(suit|color|show|showing|cost|pair|bet|raise|win|lose|lost|what do i have|kicker)\b/.test(t)){
    const yes=/\b(?:can|could|allowed|may|able)\b/.test(t)&&!/\bmust|need to|have to\b/.test(t)
    return make('five',(yes?'Yes. ':'No requirement to use your own cards. ')+'Choose the best five from seven. You can use both, one or neither of your private cards. If the five shared cards alone are best, you play the board.',view('One possible board',[row('All five shared cards count',hierarchy[9].cards)]),trial('five'),{kind:'five'})
  }
  if(/\b(pair|pairs)\b/.test(t)&&/\b(suit|suits|symbols?|color|red|black|ranks?|numbers?|shapes?)\b/.test(t)&&!/\b(two pair|three|four|house)\b/.test(t)){
    const yes=/\b(?:rank|number)\b/.test(t)&&!/\b(suit|color|shape)\b/.test(t)
    return make('pair',(yes?'Yes. ':'')+'A pair needs two matching ranks, the same number or letter. Suits and colour can differ. The exact same card cannot appear twice.',contrast('pair'),trial('pair'),{kind:'pair'})
  }
  if(/\b(suits?|heart|spade|diamond|club)\b/.test(t)&&/\b(higher|stronger|better|best|ranked|outranks?|win|break|matter|value|beat\w*|wins|highest|strongest|order|tie|strength)\b/.test(t)&&!/\b(flush|straight|pair|cards count|suit and rank)\b/.test(t)){
    return make('suit','No suit is stronger. Hearts, diamonds, clubs and spades have equal value. They can make a flush but never break a tie.',view('Equal ranks',[row('Four suits, same rank',['As','Ah','Ad','Ac'])]),trial('suit'))
  }
  if(f.suits.length>=2&&/\b(same|both|different|equal|one|two|count)\b/.test(t)&&!f.hands.length){
    const c=f.suits.map(s=>'9'+s)
    const labels=f.suits.map(s=>suits[s]+' '+symbol[s]).join(' and ')
    return make('suit',labels[0].toUpperCase()+labels.slice(1)+' are different suits.'+(new Set(f.suits.map(color)).size===1?' They share a colour.':'')+' A suit is the shape on a card.',view('Look at the symbols',[row('Each suit has its own symbol',c)]),trial('suit'))
  }
  if(/\b(rank|ranks|value|number)\b/.test(t)&&/\b(suit|suits|symbol|shape)\b/.test(t)&&!f.hands.length){
    const c=ctx.q?.key==='suit'?(ctx.changed&&ctx.q.changed||ctx.q.rows)[0].cards[0]:ctx.v?.mine[0]||'9h'
    return make('suit','On '+shorthand(c)+', the number or letter is the rank and the '+symbol[c[1]]+' symbol is the suit, '+suits[c[1]]+'. Its colour is '+color(c[1])+'.',view('Read one card',[row('Rank and suit',[c],[0])]),trial('suit'))
  }
}
// Resolve deictic language against the diagram, not a glossary word or the
// unrelated live table. Nothing in this layer writes back to the lesson.
function visualReference(ctx){
  const {prev,t,f}=ctx
  const rows=prev?.visual?.rows?.filter(r=>ready(r.cards))
  if(!rows?.length)return
  const focus=prev.topic
  if(/\b(?:first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|left|last|marked|highlighted|middle) card\b/.test(t)){
    const rowIndex=/\b(?:bottom|second|lower) row\b/.test(t)?1:0
    const base=rows[rowIndex]
    if(!base)return make(prev.key,'There is only one row here. Which card do you mean?',prev.visual,null,focus)
    const index=/second card|2nd/.test(t)?1:/third|3rd|middle/.test(t)?2:/fourth|4th/.test(t)?3:/fifth|5th/.test(t)?4:/last/.test(t)?base.cards.length-1:/marked|highlighted/.test(t)?base.highlight?.[0]??0:0
    const c=base.cards[index]
    if(!c)return make(prev.key,'That position is outside this row. Which of the visible cards do you mean?',prev.visual,null,focus)
    return make(prev.key,shorthand(c)+' is the '+cardName(c)+'. The number or letter tells its rank. The '+symbol[c[1]]+' symbol means '+suits[c[1]]+'.',view('Look at the corner',[row(base.label,base.cards,[index])]),prev.tool,focus)
  }
  if(rows.length===2&&rows[0].cards.length===rows[1].cards.length&&/\b(?:which|what|how)\b.*\b(?:changed|swapped|switched|replaced|different)\b/.test(t)&&!f.hands.length&&!f.suits.length){
    const from=rows[0].cards,to=rows[1].cards
    const slots=indices(from).filter(i=>from[i]!==to[i])
    if(slots.length===1){
      const i=slots[0]
      return make(prev.key,shorthand(from[i])+' became '+shorthand(to[i])+'. '+(from[i][0]===to[i][0]?'Its rank stayed the same, but the suit changed.':'Look at the new rank.')+' '+(prev.visual.note||''),prev.visual,prev.tool,focus)
    }
  }
  if(prev.key==='flush'&&!f.hands.some(h=>h!=='flush')){
    const valid=rows.find(r=>r.cards.length===5&&evaluate(r.cards).rank===5)
    const source=valid||rows.find(r=>r.cards.length===5)
    if(!source)return
    const [main]=countSuits(source.cards)[0]
    const requested=f.suits.at(-1)
    if(requested&&/\b(?:one|one of|single|instead|change|replace|swap|switch|becomes?|turns?|just 1|1 of|different|if it|one was|one is)\b/.test(t)&&!/\b(?:five|5|four|4)\s+(?:heart|club|spade|diamond)\b/.test(t)){
      const from=f.suits.length>1?f.suits[0]:null
      const matching=from?rows.filter(r=>r.cards.length===5&&r.cards.some(c=>c[1]===from)):null
      const base=from?matching[0]:source
      if(!base)return make('flush','Which card should change? I can’t find '+suits[from]+' in this example.',prev.visual,null,focus)
      const i=from?base.cards.findIndex(c=>c[1]===from):base.highlight?.length===1?base.highlight[0]:2
      const before=base.cards[i],after=before[0]+requested
      if(before===after)return make('flush',shorthand(before)+' already has that suit. Do you mean a different symbol?',prev.visual,prev.tool,focus)
      const swapped=base.cards.with(i,after)
      if(!ready(swapped))return make('flush','That card is already in the row. Which other card should we try?',prev.visual,null,focus)
      const old=evaluate(base.cards),now=evaluate(swapped)
      const [s,n]=countSuits(swapped)[0]
      const text=shorthand(before)+' becomes '+shorthand(after)+'. '+(now.rank===5?'Five '+suits[s]+' now match. That makes a flush.':'Only '+countWord(n)+' '+suits[s]+' match. The '+suits[requested].slice(0,-1)+' '+symbol[requested]+' breaks the flush. You need five of the same suit.')
      return make('flush',text,view('One suit changes',[row(old.name,base.cards,[i]),row(now.rank===5?'Flush':'No flush',swapped,[i])]),trial('flush'),{kind:'flush',variant:'hsdc'.indexOf(main)})
    }
    if((f.simpler||/^(why|how so|what do you mean|how come)$/.test(t))&&!focus?.depth&&!ctx.q&&!f.hands.length&&!f.actions.length){
      const contrastive=rows.length===2&&rows.every(r=>r.cards.length===5)&&rows.some(r=>evaluate(r.cards).rank!==5)
      const before=contrastive?rows.find(r=>evaluate(r.cards).rank!==5):null
      const n=before?countSuits(before.cards)[0][1]:countSuits(source.cards)[0][1]
      const lead=before?'In the row with '+countWord(n)+' '+suits[main]+', one symbol is different. ':'Count the '+symbol[main]+' shapes in the row. There are '+countWord(n)+'. '
      return make('flush',lead+'Ignore the numbers for now. A flush takes five of one shape. Which symbol would you look for?',prev.visual,prev.tool,{kind:'flush',variant:'hsdc'.indexOf(main),depth:1})
    }
  }
  if(f.different&&!f.hands.length&&/\b(?:replace|swap|switch|change)\b.+\b(?:to|with|for)\b/.test(t)){
    const pair=t.split(/\b(?:to|with|for)\b/)
    const [from,to]=pair.map(x=>x.trim().split(' ').map(atRank).filter(Boolean).at(-1))
    if(!from||!to)return make(prev.key,'Which card should change, and what should take its place?',prev.visual,null,focus)
    const bases=rows.filter(r=>r.cards.length===5&&r.cards.some(c=>c[0]===from))
    if(bases.length!==1||bases[0].cards.filter(c=>c[0]===from).length!==1)return make(prev.key,'Which card do you mean? Give its suit or row so we can change just that card.',prev.visual,null,focus)
    const base=bases[0],slot=base.cards.findIndex(c=>c[0]===from)
    return readCards(base.cards.with(slot,to+base.cards[slot][1]),focus?.asked||focus?.kind,slot)
  }
}
// A learner who cannot name the problem needs a concrete place to start.
// Stay on the actual deal and change the size of the task on each request.
export function orient(ctx){
  const {f,t,v,q,prev,showdown}=ctx
  if(q||showdown||f.hands.length||f.actions.length||f.suits.length||f.cards.length||ctx.focus)return
  const overwhelmed=/^(?:help |please )?(?:im |i am |i feel |im feeling |i m )?(?:so |totally |completely |really |very |still |a bit )?(?:lost|confused|overwhelmed|clueless|dont get any of this|do not understand any of this|have no idea where to start)(?: here| now| please)?$/.test(t)
  const continuing=prev?.topic?.kind==='orientation'&&(f.simpler||/^(?:why|what next|and then|then what|go on|keep going|next|again)(?: please)?$/.test(t))
  if(!overwhelmed&&!continuing)return
  const depth=continuing?(prev.topic.depth+1)%3:0
  const cards=v?.mine||['9h','9s']
  const [a,b]=cards
  const visual=(label,cs,highlight)=>view(v?'Your cards':'A separate example',[row(label,cs,highlight)])
  const send=(key,text,diagram)=>make(key,text,diagram,trial(key),{kind:'orientation',depth})
  if(depth===0)return send('suit','Start with one card. '+shorthand(a)+' is the '+cardName(a)+'. Its number or letter tells the rank. The '+symbol[a[1]]+' symbol tells the suit, '+suits[a[1]]+'. What shape do you see on the other card?',visual('Look at the first card',cards,[0]))
  if(depth===1){
    const pair=evaluate(cards).rank===1
    const detail=pair?'The two ranks match. That makes a pair.':'The ranks are different, so these two alone are not a pair.'
    return send('pair','Cover the symbols for a moment. Read just the numbers or letters on '+shorthand(a)+' and '+shorthand(b)+'. '+detail,visual('Compare the ranks',cards,[0,1]))
  }
  const all=[...cards,...(v?.board||[])]
  const best=all.length>=5?evaluate(all):null
  const text=best?'Your strongest five visible cards make '+best.detail.toLowerCase()+'. The shared cards in the middle are available to everyone.':'These two cards are private. If play continues, three shared cards will appear together. They’re called the flop. You can use those cards too.'
  const highlight=best?indices(all).filter(i=>best.best.includes(all[i])):[0,1]
  return send('streets',text+' Would you like to try reading one card yourself?',visual(best?'Five that count':'Only you can use these two',all,highlight))
}

function suitAndWinning(ctx){
  const {f,t,prev,v}=ctx
  if(!/\b(?:wins?|winning|won|winner|enough to beat|guarantee\w*|unbeatable)\b/.test(t)||f.hands.length>1)return
  if(f.colors.length||/\bsame colou?r\b/.test(t)){
    const black=f.colors.includes('black')
    const variant=black?1:0
    const statement=black?'Spades ♠ and clubs ♣ can both be black.':'Hearts ♥ and diamonds ♦ can both be red.'
    const actual=!prev&&v&&/\bboth\b/.test(t)&&v.mine.some(c=>color(c[1])!==(black?'black':'red'))?' Your two cards here are '+handText(v.mine)+'.':''
    return make('flush','No. Colour alone never wins a hand. '+statement+' A flush requires five matching suit symbols. Even a flush can lose to a stronger hand.'+actual,contrast('flush',variant),trial('flush'),{kind:'flush',variant})
  }
  if(f.suits.length!==1||!/\b(?:five|5)\b/.test(t)||f.cards.length>1)return
  const s=f.suits[0],variant='hsdc'.indexOf(s),card='5'+s
  const both=/\b(?:five|5) of\b/.test(t)
  const intro=both?'Do you mean the single '+shorthand(card)+' or five '+suits[s]+'? One card alone cannot decide who wins. ':'Five '+suits[s]+' alone don’t guarantee a win. '
  return make('flush',intro+'Five matching suit symbols make a flush. A higher flush or a full house can still beat an ordinary flush.',contrast('flush',variant),trial('flush'),{kind:'flush',variant})
}


export function relations(ctx){
  const {f,prev,q,t}=ctx,topic=prev?.topic
  if(topic?.kind==='compare'&&t==='why')return comparison(topic.a,topic.b,ctx)
  const point=ctx.inspected
  const base=Number.isInteger(point?.row)?prev?.visual?.rows?.[point.row]:null
  const picked=base&&ready(base.cards)&&Number.isInteger(point.index)&&point.index>=0&&point.index<base.cards.length&&base.cards[point.index]===point.card?{base,index:point.index}:null
  if(picked&&!f.cards.length&&/\b(?:that|this|it|selected|marked|tapped|highlighted)\b/.test(t)&&/\b(?:what|mean|suit|rank|which)\b/.test(t)&&!/\b(?:if|change|swap|replace|switch|why)\b/.test(t)){
    const card=base.cards[picked.index]
    return make(prev.key,shorthand(card)+' is the '+cardName(card)+'. Its symbol '+symbol[card[1]]+' means '+suits[card[1]]+'. The number or letter is its rank.',prev.visual,prev.tool,topic)
  }
  const winning=suitAndWinning(ctx)
  if(winning)return winning
  const given=explicitCards(f,prev,picked)
  if(given)return given
  const ref=visualReference(ctx)
  if(ref)return ref
  if(f.different&&(/\b(?:change|swap|switch|replace|alter|turn|transform|make|into|becomes?)\b/.test(t)||f.hands.length<2)){
    const which=variants[f.hands.at(-1)]||topic?.kind||variants[prev?.key]||variants[q?.key]
    if(which&&['flush','straight','straight-flush','wheel','pair','kicker','house'].includes(which)){
      return pattern(f,ctx,which,(topic?.variant??0)+1)
    }
  }
  if(f.hands.length>=2&&/\b(?:third pair|three pairs?|3 pairs?)\b/.test(t))return handRules(f,ctx)
  if(f.hands.length>=2)return comparison(f.hands[0],f.hands[1],ctx)
  if(f.hands.length===1&&f.compare&&topic?.a&&!f.hands.includes(topic.a))return comparison(f.hands[0],topic.a,ctx)
  if(/show .*both|compare (?:them|those)|which (?:one )?(?:wins|is stronger)/.test(t)&&topic?.a)return comparison(topic.a,topic.b,ctx)
  const run=runs(f)
  if(run)return run
  const suit=flush(f,ctx)
  if(suit)return suit
  const rule=handRules(f,ctx)
  if(rule)return rule
  if(!prev?.visual&&t==='show me'&&!q&&!ctx.v)return make('suit','Which pattern or card would you like to see?')
  if(topic?.kind==='check-color'&&/^(no|nope|yes|different|not|they|diamond|one|nah)\b/.test(t)){
    const black=topic.variant%2
    return make('flush',(/^yes/.test(t)?'Compare the marked shapes. ':'Exactly. ')+(black?'Four spades and one club':'Four hearts and one diamond')+' share a colour but have different symbols. A flush needs five matching suits. Try a new example.',contrast('flush',topic.variant),{...trial('flush',1),independent:true},{kind:'flush',variant:topic.variant})
  }
  const named=f.hands[0],which=variants[named]||topic?.kind||variants[prev?.key]
  const clarify=f.simpler||/^(why|how so|what do you mean|how come|what does that mean)\b/.test(t)
  if(prev&&prev.visual&&!named&&f.repeat&&!f.different&&!f.simpler&&(!f.suits.length&&!f.actions.length))return make(prev.key,prev.text,prev.visual,prev.tool,prev.topic)
  if(clarify&&which&&(!q||!ctx.answered)&&!f.actions.length&&!/what am i|supposed|how .*know/.test(t)){
    if(which==='compare'&&topic?.a&&topic?.b){
      const first=handOf(topic.a),second=handOf(topic.b)
      if(first&&second){
        const winner=compare(evaluate(first.cards),evaluate(second.cards))>0?first:second
        return make('order','Cover the other row. '+winner.name+' is the stronger pattern. '+winner.describe,prev.visual,prev.tool,topic)
      }
    }
    const p=pattern(f,ctx,which,(topic?.variant??-1)+1)
    if(p){
      const depth=(topic?.depth??0)+1
      p.topic.depth=depth
      if(which==='flush'&&depth%3===2)p.text='Ignore every number. Count just the '+suits[p.visual.rows[1].cards[0][1]]+'. How many are in each row? A flush takes five of that one suit.'
      if(which==='flush'&&depth%3===0){
        const c=p.visual.rows.map(r=>r.cards[2])
        p.visual=view('Start with two symbols',[row('Same colour, different suits',c,[0,1])])
        p.text='Look at '+symbol[c[0][1]]+' and '+symbol[c[1][1]]+'. They share a colour. Trace their outlines instead. A flush needs five identical outlines.'
      }
      return p
    }
  }
  if(named&&handOf(named)&&!/(?:pocket|top) pair/.test(t)&&!t.includes('draw')&&(f.corrected||/(?:show|explain|example|what (?:is|are|does|makes)|teach|look like|define|demonstrate|meaning|^a )/.test(t))&&!/\b(my|here|these|if|learned|won|lost|instead|what do i)\b/.test(t)){
    const h=handOf(named),e=evaluate(h.cards)
    const k=keyOf(e),i=(h.strength-1)*3+6
    const tool=k==='flush'||k==='straight'||k==='house'?example(k):example('order',i)
    const visual=view(h.name,[row(e.detail,h.cards,indices(h.cards))])
    const text=(k==='flush'?'A flush is five cards of the same suit.':k==='straight'?'A straight has five consecutive ranks, such as 3–4–5–6–7. The suit symbols may differ.':terms[h.name.toLowerCase()])+(k==='flush'?' What do the symbols have in common?':ctx.m.preferences.style==='detail'?' '+h.tie:'')
    return make(k,text,visual,tool,{kind:variants[named]||k,asked:named})
  }
}

