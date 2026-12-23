// Trust boundary for an optional local language model. Only teaching language
// and *proposals* cross it. This module has no game, persistence or action API.
const suits=['c','d','h','s']
const names={club:'c',diamond:'d',heart:'h',spade:'s'}
const words=['zero','one','two','three','four','five','six','seven']
const verb={
  replace:/\b(swap|replace|exchange|flip|trade|switch|change|turn|convert|transform|make|becomes?|morph|substitute|into|instead of|in place of)\b/,
  add:/\b(add|plus|pick up|draw|get|include|receive|deal|join|another|extra|arrives?|lands?|comes?|appears?)\b/,
  remove:/\b(remove|lose|drop|discard|take away|take out|minus|without|ditch|gone|vanishes?|disappears?)\b/
}

export function checkedCounts(counts){
  if(!counts||typeof counts!=='object'||!suits.every(s=>Number.isSafeInteger(counts[s])&&counts[s]>=0&&counts[s]<=7))return null
  const {c,d,h,s}=counts,total=c+d+h+s
  return total>0&&total<=7?{c,d,h,s}:null
}

// Model JSON need not be truthful. Require source, direction, quantity and
// boundaries to agree with the message *and* the selected pre-edit branch.
// The caller rechecks in its own scenario before a transition is legal.
export function checkedEdit(edit,counts,raw){
  const before=checkedCounts(counts)
  if(!before||!edit||typeof raw!=='string'||Object.keys(edit).length!==4)return null
  const {type,from,to,count}=edit
  if(typeof type!=='string'||!Object.hasOwn(verb,type)||!Number.isInteger(count)||count<1||count>7)return null
  if(type==='add'?from!=='':!suits.includes(from)||before[from]<count)return null
  if(type==='remove'?to!=='':!suits.includes(to)||from===to)return null
  const total=Object.values(before).reduce((a,b)=>a+b)
  if(type==='add'&&total+count>7||type==='remove'&&total-count<1)return null
  // Ambiguous or negated operations need a human clarification, never a guess.
  const text=raw.slice(0,600).toLowerCase().replace(/['’]/g,'').replace(/[♣♦♥♠]/g,v=>' '+Object.keys(names)['♣♦♥♠'.indexOf(v)]+' ')
  if(!verb[type].test(text)||/\b(no|never|not|neither|cannot|dont|cant|wouldnt|didnt|or|undo|reverse|both|all|every|each|half|some|few|couple|more than|less than|except|eight|nine|ten)\b/.test(text))return null
  const mentions=[...text.matchAll(/\b(club|diamond|heart|spade)s?\b/g)].map(m=>names[m[1]])
  const number=word=>words.includes(word)?words.indexOf(word):Number(word)
  // “one of my two spades” has both a delta and an inventory. Validate the
  // stated inventory against the source before removing it from the evidence.
  const part=/\b(one|two|three|four|five|six|seven|\d+) of (?:(?:my|the|these|those|your) )?(one|two|three|four|five|six|seven|\d+) (club|diamond|heart|spade)s?\b/
  const source=text.match(part)
  if(source&&(from!==names[source[3]]||before[from]!==number(source[2])))return null
  const quantities=text.replace(part,'$1 $3').match(/\b(zero|one|two|three|four|five|six|seven|\d+)\b/g)||[]
  if(quantities.length>1||count!==(quantities.length?number(quantities[0]):1))return null
  if(!quantities.length&&/\b(clubs|spades|hearts|diamonds)\b/.test(text)&&!/\b(another|single)\b/.test(text))return null
  if(type==='replace'){
    if(mentions.length!==2)return null
    if(/\bsubstitute\b/.test(text)&&!/\bfor\b/.test(text))return null
    if(/\b(instead of|in place of|substitute)\b/.test(text))mentions.reverse()
    if(mentions[0]!==from||mentions[1]!==to)return null
  }else if(mentions.length!==1||mentions[0]!==(from||to))return null
  return {type,from,to,count}
}

// A small grammar gives a model room to phrase a teaching cue while excluding
// assertions, requests for private data, betting advice and invented memory.
// There are no slots for numbers, outcomes, player names or specific cards.
const targets={
  suit:'symbols|suits|shapes|suit symbols',rank:'numbers|letters|ranks|rank order',
  cards:'cards|card values',board:'shared cards|board',price:'call price|price|gap|cost',
  pot:'pot|chips|contributions|chip stacks',decision:'decision|options|risk',
  pattern:'pattern|patterns',row:'rows',generic:'example|first step|steps'
}
const subject=Object.values(targets).join('|')
const cue=new RegExp([
  "^(?:let['’]s |try to )?",
  '(?:look at|focus on|start with|notice|trace|follow|compare|watch|check|recheck|count|group|separate)',
  ' the ('+subject+')(?: (?:and|with|from) the ('+subject+'))?',
  '(?: first| again| side by side| separately| together| in order| one at a time)?[.]$'
].join(''),'i')
const reflection=new RegExp([
  '^(?:(?:what|which) (?:do|did|would|can|could) you (?:notice|compare|count|check|look at|focus on|see|try|consider|change|expect|think|want to review)',
  '|how (?:would|could|did|do|can) you (?:explain|compare|count|check|describe|spot|find|group|think about|work out)',
  '|which (?:step|part|detail|difference|pattern|symbol|rank|option) (?:do|did|would|can|could) you (?:notice|see|compare|look at|check|choose|explain|try|review|start with|focus on))',
  '(?: (?:about |in |when you (?:compare|check|look at|count) |between |with |from )?(?:the |these |those )?('+subject+')(?: (?:and|with|to) the ('+subject+'))?)?',
  '(?: here| now| next| first| again| so far| in your own words| one at a time| differently)?[?]$'
].join(''),'i')
function phrase(value,re){
  if(typeof value!=='string'||value.length>112)return ''
  const line=value.trim().replace(/ +/g,' ')
  const match=line.match(re)
  if(!match||match[2]&&match[1].toLowerCase()===match[2].toLowerCase())return ''
  return line[0].toUpperCase()+line.slice(1)
}

export function languageFields({question,scaffold}){
  const prefix=phrase(scaffold,cue)
  return {question:phrase(question,reflection),...(prefix?{scaffold:prefix}:{})}
}

const topics={
  suit:['suit','cards'],rank:['rank','cards'],flush:['suit','cards','pattern'],pair:['cards','rank','pattern'],
  straight:['cards','rank','pattern'],sequence:['rank','pattern'],house:['cards','rank','pattern'],
  five:['rank','cards','pattern'],order:['cards','pattern'],duel:['cards','rank','pattern'],kicker:['cards','rank'],
  call:['pot','price','decision'],pot:['pot'],raise:['pot','price','decision'],odds:['pot','price','decision'],
  danger:['board','cards','pattern'],streets:['board','cards'],outs:['board','cards'],chance:['cards'],
  reads:['decision'],position:['decision'],range:['cards','decision'],start:['cards','decision']
}
function relevant(line,plan){
  const wants=topics[plan.key]||[]
  const text=line.toLowerCase(),visible=plan.text.toLowerCase()
  for(const [kind,list] of Object.entries(targets)){
    if(!new RegExp('\\b(?:'+list+')\\b').test(text))continue
    if(kind==='row'){if(!(plan.visual?.rows?.length>=2))return false}
    else if(kind==='board'){if(!/\b(shared|board|community)\b/.test(visible))return false}
    else if(kind!=='generic'&&!wants.includes(kind))return false
  }
  return !/\bcount the (?:pot|gap|cost|price|pattern|decision|risk|board|first step|example)\b/.test(text)
}

// Always preserve the complete verified text, including any question needed
// to resolve ambiguity. A clarification must be answered on its own.
export function frameLesson(plan,move,ctx){
  if(!plan?.text||!move||!ctx||move.intent==='clarify'||move.operation||
     !['current',plan.key].includes(move.skill)||plan.text.length>400||
     ['practice','recall','hint','again','restore','night','replay','plan','next'].includes(ctx.intent)||
     ctx.f?.rejected||ctx.m?.preferences?.style==='brief'||
     ctx.q&&!ctx.answered&&!['intro','demo'].includes(ctx.phase))return plan
  if(![ctx.intent,'explain','simpler'].includes(move.intent)||/\?\s*$/.test(plan.text))return plan
  const {question,scaffold}=languageFields(move)
  const fresh=line=>line&&relevant(line,plan)&&!plan.text.includes(line)&&!ctx.prev?.text?.includes(line)
  if(fresh(scaffold))return {...plan,text:scaffold+' '+plan.text}
  if(fresh(question)&&!plan.text.includes('?')&&!ctx.f?.simpler&&ctx.m?.preferences?.intensity!=='quiet')return {...plan,text:plan.text+' '+question}
  return plan
}

