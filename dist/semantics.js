// English interpretation, independent of the poker state. Extract slots before
// looking anything up. Multi-word patterns own their words ("straight flush"
// is one object), while connective words let us compare two different objects.
import { hierarchy } from './reference.js'

const namedRanks = 'two three four five six seven eight nine ten jack queen king ace'.split(' ')
const faces = '23456789TJQKA'
const suitWords = {h:'heart',d:'diamond',c:'club',s:'spade'}
const symbols = {'♥':'h','♦':'d','♣':'c','♠':'s'}
const aliases = new Map(Object.entries({
  whats:'what is', whatsit:'what is it', whys:'why is', whatsitmean:'what does it mean',
  wut:'what', wat:'what', wats:'what is', y:'why', wdym:'what did you mean', u:'you', ur:'your',
  pls:'please', plz:'please', idk:'i dont know', dunno:'dont know', doesnt:'does not',
  cant:'cannot', bc:'because', cuz:'because', cos:'because', gotta:'have to',
  wanna:'want to', thx:'thanks', diff:'difference', vs:'versus', btw:'between',
  colour:'color', colours:'colors', coloured:'colored', colorway:'color',
  suites:'suits', suite:'suit', straights:'straight', flushes:'flush',
  bluf:'bluff',straits:'straight',flushh:'flush', strait:'straight', str8:'straight', str8flush:'straight flush',
  fullhouse:'full house', boat:'full house', quads:'four of a kind', trips:'three of a kind',
  sf:'straight flush', fh:'full house', bb:'big blind', sb:'small blind', ev:'expected value',
  preflop:'preflop', holdemm:'holdem', fr:'for', kiker:'kicker',
  pairr:'pair', pr:'pair', strght:'straight', strt:'straight', flsh:'flush',
  cal:'call', cls:'clubs', suot:'suit', siut:'suit', sut:'suit', pari:'pair', par:'pair', chek:'check', kckr:'kicker', rase:'raise', aces:'ace', kings:'king', queens:'queen', jacks:'jack',
  clubs:'club', hearts:'heart', diamonds:'diamond', spades:'spade', kicks:'kickers',
  flus:'flush', n:'and', colourblind:'colorblind', whynt:'why not', idgi:'i dont get it'
}))
const vocabulary = ('straight flush diamond heart spade poker club suits suit suited color ace rank ranks pair pairs '+
  'kicker kickers hands cards chips house royal check checking calling raise raising fold folding '+
  'betting position showdown community private dealer blind blinds button flop turn river stack '+
  'odds chance probability outs equity improve stronger higher between always explain different '+
  'difference help learn lesson understand again example compare practice practise remember test').split(' ')
// Common real words near poker terms must not acquire an unintended meaning.
const protectedWords = new Set(('holding holdings getting setting learning paying pay paid money onto put touching felt notice could coming extra passing pass heart beating betting cost charge odds paths reason game thought answered asking value bet helping myself lose keep goal cold gold told hold old enter rank bank hear deal deals sticks after fold folds wins type look under still read mine pick sure luck free level table found reason go format lost here there where what which this about dont thank hands makes have more live less lost best '+
  'starts price could would old even head three four second first hard count that away full card those here '+
  'using hear speak clue know round same never kind again both free whose pick face before yours double change '+
  'pairing match queen many only good want thing hand each ever share show river board black whole right goes '+
  'just start deal played high play raise mine through fine than please your else use rank gave keep left when '+
  'into they seven give wrong won down worth half only turn for taking easy still take highest next another '+
  'make some over last time split equal side them not ready last spot club days come open used seen same four').split(' '))

// Single edit including transposition, bounded vocabulary and input length.
// Ambiguous corrections are left unmodified rather than silently guessing.
function near(x,y){
  let i=0
  while(i<x.length && x[i]===y[i])i++
  if(x.length===y.length)return x.slice(i+1)===y.slice(i+1) ||
    x[i]===y[i+1] && y[i]===x[i+1] && x.slice(i+2)===y.slice(i+2)
  return x.length<y.length ? x.slice(i)===y.slice(i+1) : x.slice(i+1)===y.slice(i)
}
function word(x) {
  if(aliases.has(x))return aliases.get(x)
  if(x.length<5||x.length>13||protectedWords.has(x)||vocabulary.includes(x))return x
  const hits=vocabulary.filter(y=>Math.abs(x.length-y.length)<=1&&near(x,y))
  return hits.length===1 ? aliases.get(hits[0])||hits[0] : x
}
export const atRank = w => faces[namedRanks.indexOf(w)] || (w==='10'?'T':/^[2-9jqkta]$/.test(w)?w.toUpperCase():null)
const suitOf = w => Object.keys(suitWords).find(s=>suitWords[s]===w)
const patternSyntax=/\b(royal flush|straight flush|four of a kind|full house|three of a kind|two pairs?|one pair|high card|straight|flush|pairs?)\b/g
const patterns=new Map(hierarchy.map((h,i)=>[h.name.toLowerCase(),i]))
const namedPattern = k => patterns.get(k==='pair'?'one pair':k)
export const handOf = name=> hierarchy[namedPattern(name)]
const normalize = text => String(text??'').slice(0,600).normalize('NFKC').toLowerCase()
  .replace(/\b(?:[2-9jqkta]|10){3,7}\b/g,v=>v.match(/10|[2-9jqkta]/g).join(' ')).replace(/[’'‘]/g,'').replace(/[♥♦♠♣]/g,s=>' '+suitWords[symbols[s]]+' ')
  .replace(/[^\p{L}\d]+/gu,' ').trim().split(/\s+/).map(word).join(' ')
  .replace(/\b([234]) (pairs?|of a kind)\b/g,(_,n,w)=>namedRanks[Number(n)-2]+' '+w)
  .replace(/\b(?:3|three|4|four) of (?:one|the same) kind\b/g,v=>v.split(' ')[0]+' of a kind')
  .replace(/\b(three|four) (?:ace|king|queen|jack|tens|nines|eights|sevens|sixes|fives|fours|threes|twos)\b(?=.*\b(?:beat|weaker|higher|lower|stronger)\b)|(?<=\bbeat )(three|four) (?:ace|king|queen|jack|tens|nines|eights|sevens|sixes|fives|fours|threes|twos)\b/g,(_,a,b)=>(a||b)+' of a kind')
  .replace(/\b(two pair)s\b/g,'$1').replace(/\bpre flop\b/g,'preflop')
  .replace(/\b(?:checkin|checking)\b/g,'check').replace(/\bcall(?:ing|in)\b/g,'call')
  .replace(/\bfold(?:ing|in)\b/g,'fold').replace(/\brais(?:ing|in)\b/g,'raise')
  .replace(/\b(does|do|is|are|can|did|have|was|were)nt\b/g,'$1 not')
  .replace(/\s+/g,' ').trim()
function runs(tokens) {
  // Extract a list, not quantities like "five cards of the same suit".
  const result=[]
  let run=[]
  for(const w of tokens){
    const rank=atRank(w)
    if(rank)run.push(rank)
    else if(run.length&&w!=='and'&&w!=='then'&&w!=='through'&&w!=='to'){
      if(run.length>=3)result.push(run)
      run=[]
    }
  }
  if(run.length>=3)result.push(run)
  return result.sort((a,b)=>b.length-a.length)
}
// A self-correction revises the object of the question. Keep negation in
// factual questions (“is it not a flush?”), but discard an explicitly
// withdrawn topic before extracting cards, terms or comparison arguments.
function correctedTopic(raw){
  const disavow=/\b(?:not asking|not talking|don['’]?t mean|didn['’]?t mean|do not mean|forget about|never mind|not interested|not about)\b/i
  const redirect=/\b(?:i (?:want to know|mean(?:t)?|was asking|am asking)|i['’]m asking|instead tell me|tell me|actually (?:explain|show|what)|what(?:['’]s| does| is| are)|explain|teach me|show me)\b/i
  const pivot=raw.search(disavow)
  if(pivot>=0){
    const abandoned=raw.slice(pivot).replace(disavow,'')
    const start=abandoned.search(redirect)
    if(start>=0)return abandoned.slice(start)
    const rest=abandoned.split(/[,;.!?—]+|\b(?:but|rather)\b/i).slice(1).join(' ').trim()
    if(rest)return rest
  }
  const short=raw.match(/^(?:no[, ]+)?not (?:a |the )?[^,;.!?—]{1,60}?(?:[,;.!?—]+|\s+but\s+)\s*(.+)$/i)
  if(short&&redirect.test(short[1]))return short[1]
  const replacement=raw.match(/(?:^|(?:[,;.?!—]|\bno)\s*)(?:i (?:actually )?mean(?:t)?|i was asking about|i['’]m asking about|i mean to ask about)\s+(.+?)\s*[,;—]?\s+(?:not|instead of|rather than)\s+.+/i)
  return replacement?replacement[1]:raw
}
export function parseQuestion(text,prev) {
  const input=String(text||'').slice(0,600)
  const raw=correctedTopic(input)
  const clauses=raw.split(/[.?!]+\s+/)
  const last=clauses.at(-1)
  const direct=/^(what(?:[’']?s| is| are| does)|define|tell me what|which)\b/i.test(last)
  const t=normalize(direct&&clauses.length>1&&/\b(?:don[’']?t|stop|no|lost|confused|start)\b/i.test(clauses[0])?last:raw)
  const tokens=t.split(' ')
  const suits = [...new Set(tokens.map(suitOf).filter(Boolean))]
  const hands=[...t.matchAll(patternSyntax)].map(([name])=>name.replace(/pairs$/,'pair'))
  const colors=[...new Set(tokens.filter(w=>['black','red'].includes(w)))]
  const actions=[...new Set(tokens.filter(w=>['check','call','fold','raise','bet'].includes(w)))]
  const sequences=runs(tokens), sequence=sequences[0]||[]
  // Rank notation, then natural language, e.g. "seven of diamonds". Only
  // explicit full cards go into the evaluator. No inferred suits.
  const matches=[...raw.matchAll(/\b(10|[2-9TJQKA])([cdhs]\b|\s*[♣♦♥♠])/gi)]
  const cards=matches.filter(([name],i)=>{
    // The preposition “as” is also a lower-case ace of spades. Require a
    // neighbouring card in a list or an explicit substitution to treat it
    // as notation. Plural rank names like a pair of 7s are not exact cards.
    const start=matches[i].index,stop=start+name.length
    const before=raw.slice(0,start)
    if(/^[2-9]s$/.test(name)&&/\bpairs? of\s+$/i.test(before))return false
    if(!/^as$/i.test(name))return true
    if(/^(?:counts?|counted|serve|serves|same|known|qualify|qualifies|used|well)$/i.test(before.trim().split(/\s+/).at(-1)))return false
    const adjacent=(i>0&&/^[ ,/]*$/.test(raw.slice(matches[i-1].index+matches[i-1][0].length,start)))||
      (i+1<matches.length&&/^[ ,/]*$/.test(raw.slice(stop,matches[i+1].index)))
    if(adjacent)return true
    if(/^\s+(?:a |an |if |well |the |long |many |much |high |low )/i.test(raw.slice(stop)))return false
    return name!=='as'||/\b(?:replace|swap|with|for|card|is|about)\s+$/i.test(before)
  }).map(([,r,s])=>(r==='10'?'T':r.toUpperCase())+(symbols[s.trim()]||s.toLowerCase()))
  if(!cards.length){
    for(let i=0;i<tokens.length-2;i++){
      const rank=atRank(tokens[i]),s=suitOf(tokens[i+2])
      if(rank&&tokens[i+1]==='of'&&s)cards.push(rank+s)
    }
  }
  const ask=/[?？]/.test(raw)||/\b(can|cannot|does|do|why|how|what|is|would|which|could|are|will|should|was|did|right|count|always|means?|enough)\b/.test(t)
  const compare=/\b(versus|beat\w*|win\w*|higher|above|lower|worse|better|strong(?:er|est)?|weaker|outranks?|compare|difference|differentiate|between|contrast|ahead|rather|same (as|thing)|or|against|mix\w*|confus\w*)\b/.test(t)
  const different=/\b(another|different example|change|swap|switch|replace|alter|other example|new example|one more example|turn .* into|becomes?|transform|makes? .* into)\b/.test(t)
  const simpler=/\b(?:explain|walk me through|go over)\b.*\b(?:again|one more time|once more)\b/.test(t)||/\b(simply|simple|simpler|simplify|easier|differently|confus\w*|lost me|im lost|break (?:it|that|this) down|another way|new to|like im|no idea|did you mean|say that|mean by|makes no sense|what does that mean|never (?:seen|used|touched|held|played)|from scratch|eli5)\b/.test(t)||
    /\b(?:do not|dont|still|cannot|didnt|did not|not really|not sure|not following|not getting|does not|not quite|not|doesnt)\b.*\b(?:understand|know|follow|sense|sure|get|click|see|mean|grasp|getting|clear)\b/.test(t)
  const repeat=/\b(?:again|repeat|one more time|once more|show me(?: (?:that|this|both|it|them))?$|see (?:it|that)|show (?:me )?(?:both|that|those|these|this|them|it)\b)/.test(t)
  const follow=!!prev&&(repeat||different||simpler||/\b(that|those|them|their|again|both|this|it|why|so|yes|no|another|then|also|but|instead|by that|one|later|same|about|those|what if|examples?|try|more|less|harder|review|quiz|test|practice|practise|my own)\b/.test(t))
  const denied=/\b(?:dont|do not|not|cannot|never|no|isnt|is not|arent|are not|wouldnt|doesnt|does not|didnt|without)\b/.test(t)
  return {t,raw,tokens,ask,corrected:input!==raw,rejected:/\b(?:do not|dont|never|stop)\s+(?:quiz|test|teach|practice|show|remind|explain)\b/.test(normalize(raw)),hands,cards,suits,colors,sequences,sequence,actions,compare,simpler,repeat,different,follow,denied}
}

