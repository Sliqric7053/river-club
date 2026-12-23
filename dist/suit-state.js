// An inventory represents known suits, never card ranks. A '?' means the
// learner specified a total but did not identify that card's suit. Symbols
// retain their positions through substitutions. Identical suits are fungible.
import {suits,symbol} from './art.js'
import {contrast} from './showdown.js'
import {evaluate} from './cards.js'

const ids=['c','d','h','s']
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen'.split(' ')
const number=x=>/^\d+$/.test(x)?+x:x==='a'||x==='an'||x==='another'||x==='single'?1:x==='both'?2:words.indexOf(x)
const quant='(?:'+words.join('|')+'|\\d+|both|another|single|an?)'
const suit='(?:club|diamond|heart|spade)'
const totals=new RegExp('\\b('+quant+') (?:playing |total )?cards?\\b','g')
const suitNames=new RegExp('\\b'+suit+'\\b','g')
const named=new RegExp('\\b('+quant+') (?:more |extra |black |red |matching |other |remaining |cards? (?:of |are |in )?(?:the )?|of (?:them |those |these |which )?(?:are |were |is )?|of the )*('+suit+')\\b','g')
const editWord=/\b(?:changes?|swaps|switches|turns|flips|converts|exchanges|replaces|changing|morphs?|became|turning|transforming|make (?:one|the other|that|them all|it|a single|(?:the |a |my )?(?:club|diamond|heart|spade))|swap|switch|trade|flip|turn|convert|transform|replace|exchange|substitute|move|become|becomes|replace[d]?|swapped|switche?d|changed|turned|changing|replacing|trading|swapping|switching|transformed|turned|convert(?:ed|ing)|put|now a|was a|were a|is now|instead|into)\b/
const addWord=/\b(add|added|adding|draw|drew|drawing|deal|dealt|receive|comes?|get|gets?|gain|lands?|plus|give me|include|put in|pick up|another|one more|join|append|arrives?|bring)\b/
const removeWord=/\b(remove|disappears?|vanishes?|gone|lose|lost|drop|discard|subtract|take|delete|ditch|minus|remove[d]?|removing|dropped|took|get rid of|leave out|throw away|take away|pull out)\b/
const question=/\b(?:flush|suits?|color|symbols?|match|matching|count|total|many|left|short|need|enough|now|then|it|that|them|those|same|why|again|cards|different|equal|sure|recount|right|wrong|correct|there|got|original|actually|hand|show|check again|recheck|miscounted|mixed|calculate|understand|still|again|next|odds|chance|make one|remaining|outs|result|change|difference|explain|before|after|example|earlier|start|which|yes|no|what about|what if|nope|thanks|oops|wait)\b/
const changingSubject=/\b(pot|bet|raise|blind|cost|price|fold|check(?:ing)? (?:for|or|here)|dealer|bluff|wager|call|equity|advice|kicker|rankings?|lesson|test|practice|practise|quiz|remind|train|tomorrow|review|poker night|coaching|board now|real hand|actual hand|actual cards|real cards|at the table|my current hand|back to (?:the )?(?:table|game))\b/
const actionAcks=/^(?:oh |ah |ok |okay |yes |so |right |cool )*(?:got it|i get it(?: now)?|i understand(?: now)?|makes sense|thanks|thank you|right|ok|okay|cool)$/
const challenge=/\b(?:check again|double check|recheck|recount|sure|wrong|incorrect|miscount|miscounted|math|nope|mistake|shouldn?t|actually|thought|only changed|i said|i meant|you said|i told you|try again|doesn t add up|disagree)\b/
const plain=ctx=>ctx.t.replace(/\b(?:i get|ive got|i got|im holding) (?=(?:one|two|three|four|five|six|seven|\d+) (?:club|diamond|heart|spade) (?:and|plus|\d+))/g,'i have ')
  .replace(/\b(?:both|the two|these two|those two) (?:of )?(?:the |my |those )?(?=(?:club|diamond|heart|spade))/g,'two ')
  .replace(/\b(?:clbs?|clups?|cub[s]?|clbus?|cluvs?)\b/g,'club').replace(/\b(?:spdes?|spdaes?|sapdes?)\b/g,'spade')
  .replace(/\b(?:hrt[s]?|harts?|haerts?)\b/g,'heart').replace(/\b(?:diamnds?|dimonds?|diamn?ods?)\b/g,'diamond')
  .replace(/\b(\d+)(clubs?|spades?|diamonds?|hearts?)\b/g,(_,n,s)=>n+' '+s.replace(/s$/,''))
  .replace(/\b(1|one) of (?:my |the |those |these |your |his |her |our |their )?(?:remaining |last |other |two |three |four |five |[2-7] )*(?=heart|club|diamond|spade)/g,'one ')
  .replace(/\b(?:a|the|my) (?:last|remaining|other|single|final|lone) (club|diamond|heart|spade)\b/g,'one $1')
  .replace(/\b(?:clubs|diamonds|spades|hearts)\b/g,x=>x.slice(0,-1))
  .replace(/\b(?:none|no) (club|diamond|heart|spade)\b/g,'zero $1')
  .replace(/\b(?:make|change|switch|turn|convert|swap|replace) (?:it|that) back\b/,'undo')
const count=(slots,s)=>slots.filter(v=>v===s).length
const counts=slots=>Object.fromEntries(ids.map(s=>[s,count(slots,s)]))
const bySize=slots=>ids.filter(s=>slots.includes(s)).sort((a,b)=>count(slots,b)-count(slots,a))
const cardCount=n=>words[n]+' card'+(n===1?'':'s')
const quantity=(n,s)=>words[n]+' '+(s==='?'?'unspecified card'+(n===1?'':'s'):n===1?suits[s].slice(0,-1):suits[s])
const list=slots=>[...new Set(slots)].sort((a,b)=>Number(a==='?')-Number(b==='?')).map(s=>quantity(count(slots,s),s)).join(', ').replace(/, ([^,]+)$/,' and $1')
const cap=s=>s[0].toUpperCase()+s.slice(1)
export function inventory(slots,otherThan){
 if(!Array.isArray(slots)||slots.length<1||slots.length>7||!slots.every(s=>s==='?'||ids.includes(s)))return null
 const groups=bySize(slots),peak=count(slots,groups[0]),unknown=count(slots,'?')
 // “Two more on the flop” can rule out one suit for the unmentioned
 // card without identifying any of its other properties.
 const excluded=unknown&&ids.includes(otherThan)?otherThan:null
 const possible=ids.some(id=>id!==excluded&&count(slots,id)+unknown>=5)
 return {kind:'counts',origin:'learner',...(excluded?{otherThan:excluded}:{}),slots:[...slots],counts:counts(slots),total:slots.length,peak,unknown,
  flush:peak>=5?true:possible?null:false}
}
export function changeSuits(current,op){
 const before=inventory(current?.slots,current?.otherThan)
 if(!before||!op||!Number.isInteger(op.count)||op.count<=0||op.count>7)return {error:'How many cards do you want to change?'}
 const {type,from,to,count:n}=op
 if(!['add','remove','replace'].includes(type))return {error:'Add a card, remove one, or change its suit?'}
 if(type!=='add'&&!ids.includes(from))return {error:'Which suit should I take away?'}
 if(type!=='remove'&&!ids.includes(to))return {error:'Which suit should I put in?'}
 if(type==='replace'&&from===to)return {error:'That keeps the same suit. Which other symbol did you mean?'}
 const slots=before.slots.slice(),indices=[]
 if(type!=='add'&&before.counts[from]<n)return {error:'There '+(before.counts[from]===1?'is ':'are ')+quantity(before.counts[from],from)+' here. Which suit did you mean to take away?'}
 if(type==='add'&&before.total+n>7)return {error:'That would give you '+(before.total+n)+' cards. Hold’em uses at most seven. Which card should we replace instead?'}
 if(type==='remove'&&before.total===n)return {error:'That would leave no cards. Shall we start a new hand?'}
 for(let k=0;k<n;k++){
  const i=type==='add'?slots.length:slots.lastIndexOf(from)
  indices.push(i)
  if(type==='remove')slots.splice(i,1)
  else slots[i]=to
 }
 const next=inventory(slots,before.otherThan)
 const change=type==='add'?n:type==='remove'?-n:0
 if(!next||next.total!==before.total+change||ids.some(s=>next.counts[s]!==before.counts[s]+(s===to&&type!=='remove'?n:0)-(s===from&&type!=='add'?n:0)))return {error:'The totals don’t agree. Can you give me the suits again?'}
 return {state:next,indices}
}
function ops(t,active,pending){
 const groups=bySize(active.slots)
 const refs=[...t.matchAll(suitNames)].map(m=>m[0][0])
 let [from,to]=refs
 const take=removeWord.test(t),give=addWord.test(t)
 const instead=/\b(instead of|in place of|rather than|substitute .* for)\b/.test(t)
 const exchange=editWord.test(t)||take&&give||refs.length>1&&/\b(for|with|to|be|is|was|were|as)\b/.test(t)
 const type=exchange?'replace':take?'remove':give?'add':pending?.type
 if(!type)return null
 if(refs.length>2)return {error:'Which single change should we do first?'}
 if(instead&&refs.length>1)[from,to]=[to,from]
 if(type==='add'){to=from;from=''}
 if(type==='remove')to=''
 if(type==='replace'&&refs.length<2){
  if(pending&&refs.length===1&&!exchange){from=pending.from||refs[0];to=pending.to||refs[0]}
  else if(refs.length===1&&/\b(?:into|to|with|for|as|be|now|was|were|is|becomes?|make|another|more|instead of)\b/.test(t)&&!/\b(?:change|replace|swap|take) (?:the |a |one )?(\w+) (?:to|into|with|for)$/.test(t)){to=from;from=null}
  if(!from&&to){
   const other=groups.filter(s=>s!==to)
   if(other.length===1)from=other[0]
  }
  if(!from&&groups.length===1)from=groups[0]
 }
 if(type==='remove'&&!from&&groups.length===1)from=groups[0]
 const amount=t.match(new RegExp('\\b('+quant+') (?:(?:more|of|other|remaining|extra|cards?|from|to|into|the|my|black|red) )*(?:club|diamond|heart|spade|them|those|cards?|ones?|more)\\b'))?.[1]
 let n=pending&&!exchange&&!take&&!give?pending.count:amount?number(amount):1
 if(/\b(?:one of|only one|just one|one more|a single|one more|once|just 1|1 of)\b/.test(t))n=1
 if(/\b(?:both|the two|these two|those two)\b/.test(t))n=2
 if(from&&/\b(?:all|every|rest|remaining ones)\b/.test(t)&&!/\ball (?:five|seven|the same)\b/.test(t))n=active.counts[from]
 if(!from&&type==='replace'&&!to&&/\b(?:another|one more|same|again|repeat|other one|last one)\b/.test(t)&&pending?.from)return pending
 if(type==='replace'&&(!from||!to)&&pending?.from&&/\b(?:again|same|other one|last one|another one|other too)\b/.test(t))return {...pending,count:1}
 return {type,from:from||'',to:to||'',count:n}
}
function parseCounts(t){
 const hits=[...t.matchAll(named)]
 const declared=[...t.matchAll(totals)].find(m=>!/^ (?:of|are|in) (?:the )?(?:heart|club|spade|diamond)/.test(t.slice(m.index+m[0].length)))
 const total=declared?number(declared[1]):null
 if(!hits.length)return null
 const entries=hits.map(m=>[m[2][0],number(m[1])])
 const n=entries.reduce((k,[,v])=>k+v,0)
 if(n>7||total>7)return {error:'That comes to '+Math.max(n,total||0)+' cards. Hold’em allows at most seven cards, including the shared ones. Which counts should we use?'}
 if(n===0||total!==null&&n>total)return {error:'I count '+n+' from the suits'+(total===null?'':' but you specified '+total+' in total')+'. Which numbers should we use?'}
 const slots=entries.flatMap(([s,v])=>Array(v).fill(s))
 if(total>n)slots.push(...Array(total-n).fill('?'))
 return inventory(slots)
}
const byRiver=/\b(?:by (?:the )?river|both (?:cards|streets|chances)|two (?:more |remaining |next )?(?:cards|chances)|turn and (?:the )?river)\b/
const chanceWords=/\b(?:chances?|odds|probabilit\w*|outs|how likely|how many .*left in (?:the )?deck)\b/
function streetCounts(t){
 const split=t.match(/\b(?:i have|i hold|ive got|my two cards are) (two|2) (club|diamond|spade|heart)\b.*?\b(one|two|three|four|[1-4]) (?:more |other )?(club|diamond|spade|heart) (?:on|in) (?:the )?(flop|turn)\b/)
 if(!split||split[2]!==split[4])return
 const n=number(split[3]),shared=split[5]==='flop'?3:4,id=split[4][0]
 if(n>shared)return {error:'The '+split[5]+' gives you '+shared+' shared cards in total. How many show '+symbol[id]+'?'}
 const slots=[...Array(2+n).fill(id),...Array(shared-n).fill('?')]
 return inventory(slots,id)
}
function drawOdds(state,t,id){
 const {total,unknown,flush,otherThan,counts}=state
 if(flush)return 'The flush is already complete. Winning is a separate question.'
 if(total>=7)return 'All seven cards are out. There’s no next card.'
 if(unknown&&otherThan!==id)return 'Which suits are still missing? I need the full count first.'
 const available=52-total,hits=13-counts[id],needed=5-counts[id]
 const pct=(n,d)=>Number((100*n/d).toFixed(1))+'%'
 const assume=otherThan?'Assuming exactly '+words[counts[id]]+' '+suits[id]+' so far, ':'If these are all the cards you can see, '
 const more=needed===1?'That’s '+pct(hits,available)+' for a flush on the next card.':'One more card cannot complete your flush.'
 let result=assume+hits+' of '+available+' unseen cards are '+suits[id]+'. '+more
 if(byRiver.test(t)){
  if(total===5){
   // All unordered turn/river pairs. A hit on both must count only once.
   const pairs=n=>n*(n-1)/2
   const all=pairs(available),good=needed===1?all-pairs(available-hits):needed===2?pairs(hits):0
   result+=' By the river, '+good+' of '+all+' two-card finishes ('+pct(good,all)+') make a flush in '+suits[id]+'.'
  }else if(total===6)result+=' Only the river is left.'
  else result+=' How many shared cards are already showing?'
 }
 return result+' This measures improvement, not winning.'
}

const rules='A flush needs five cards of the same suit.'
export function suitPlan(ctx,frame,prior,mode='answer'){
 const state=inventory(frame.slots,frame.otherThan)
 const {slots,counts:c,peak,flush,total,unknown}=state
 const t=plain(ctx),groups=bySize(slots),best=groups[0],left=5-peak
 const base=prior&&inventory(prior.slots,prior.otherThan)
 const answer=flush===null?'It depends on the missing suit. ':flush?'Yes. ':'No. '
 const info=list(slots)+'.'
 const countText=cap(info)
 const missing=flush===null?'Which suit '+(unknown===1?'is the other card?':'are the remaining cards?'):
   flush?'Five '+suits[best]+' make a flush. Extra cards can be left out.':
   (groups.length===1&&total<5?'You have '+cardCount(total)+' so far. ':'')+'The most in one suit is '+words[peak]+'. '+rules
 let text=answer+countText+' '+missing
 if(base&&mode==='edit'){
  const gained=ids.find(s=>c[s]>base.counts[s]),lost=ids.find(s=>c[s]<base.counts[s])
  const action=gained&&lost?'Replacing '+quantity(c[gained]-base.counts[gained],lost)+' with '+quantity(c[gained]-base.counts[gained],gained)+' keeps the total at '+words[total]+'.':
   'That leaves '+cardCount(total)+'.'
  text=(flush===false?'No flush. ':flush?'That makes a flush. ':'')+countText+' '+action+(flush?'':' '+(flush===null?missing:left===1?'You still need one more '+suits[best].slice(0,-1)+' for a flush.':rules))
 }else if(mode==='compare'&&base){
  text='Before, '+list(base.slots)+'. Now, '+info+' '+(base.flush===false&&flush===false?'Neither has a flush. ':base.flush===true&&flush===true?'Both contain a flush. I need the ranks to compare their strength. ':base.flush===null||flush===null?'I need the missing suits to finish the comparison. ':flush?'Only the new hand has a flush. ':'Only the earlier hand has a flush. ')+rules
 }else if(mode==='undo'||mode==='restore'||mode==='resume'){
  text=(mode==='undo'?'Undone. ':mode==='restore'?'Back to the original. ':'Back to your example. ')+countText+' '+(flush===null?missing:flush?'That’s a flush.':'No flush. '+rules)
 }else if(mode==='confirm'||challenge.test(t)){
  text='Let’s recount. '+countText+' '+(groups.length>1||unknown?[...new Set(slots)].map(s=>count(slots,s)).join(' + ')+' = '+total+' cards. ':'')+(flush===null?missing:flush?'Five '+suits[best]+' give you a flush.':'No flush. '+rules)
 }else if(mode==='simpler'){
  const depth=1+(ctx.prev?.countDepth??(ctx.style==='words'?1:0))
  text=depth%3===1?'Cover the numbers. Count just the '+symbol[best]+' shapes. There '+(peak===1?'is ':'are ')+words[peak]+'. '+(flush?'That’s enough for a flush.':flush===null?missing:'You need five matching shapes for a flush.'):
   depth%3===2?'Imagine a pile for each symbol. '+countText+' '+(flush?'One pile reaches five, so it’s a flush.':flush===null?missing:'No pile reaches five. No flush.'):
    'Try counting out loud. '+slots.map(s=>s==='?'?'unknown':suits[s].slice(0,-1)).join(', ')+'. '+(flush?'Five match. That’s a flush.':flush===null?missing:'A flush needs five of the same suit.')
 }else if(mode==='question'&&(/\b(?:how many|how much|number|what|count|total|left|show|which|list|got)\b/.test(t)&&!/\b(?:is it|does that|make a|enough|are they)\b/.test(t))){
  const target=ctx.f.suits[0]
  text=target?'You have '+quantity(c[target],target)+' in '+cardCount(total)+'. '+(c[target]!==total?countText:''):'You have '+cardCount(total)+'. '+countText
  if(/\b(?:flush|need|away|short|change|more|missing)\b/.test(t))text+=' '+(unknown?missing:flush?'You already have a flush.':'You need '+quantity(Math.max(0,5-(target?c[target]:peak)),target||best)+' more to make a flush in '+suits[target||best]+'.')
 }
 if(/\b(?:win|winning|won|unbeatable|guarantee|always win|beat)\b/.test(t)&&!/\b(?:straight flush|royal)\b/.test(t))text=countText+' '+(flush?'Five '+suits[best]+' make a flush, but they don’t guarantee a win. A higher flush or full house could beat you.':'Those suits alone cannot tell us who wins. '+missing)+' We need the ranks and the other hand.'
 else if(/\b(?:straight|royal|pair|house|kicker|rank|highest|how high|ranked|strongest|best five|value)\b/.test(t)&&!/\b(?:rankings?|order)\b/.test(t)){
  const impossible=/\b(?:straight flush|royal)\b/.test(t)&&flush===false
  text=countText+' '+(impossible?'No. Even a straight flush needs five matching suits.':'The suits alone don’t tell me the ranks. What numbers or letters are on the cards?')
 }else if((chanceWords.test(t)||mode==='odds')&&mode!=='edit'){
  text=drawOdds(state,t,ctx.f.suits[0]||best)
 }else if(ctx.f.colors.length&&groups.length>=2&&!unknown&&!flush){
  const red=slots.filter(s=>'hd'.includes(s)).length
  const shade=ctx.f.colors[0],n=shade==='red'?red:total-red
  if(n>1)text+=' '+cap(words[n])+' are '+shade+', but colour alone doesn’t make a flush.'
 }
 if(mode==='question'&&/\b(?:what (?:kind of )?hand|what is my hand|what do i have|which (?:five )?cards? (?:count|play|are))\b/.test(t)&&!ctx.f.hands.length)text=countText+' '+(flush?'You have at least a flush. ':flush===false?'No flush. ':'')+'I need the ranks to tell you the exact best hand. What numbers or letters do you see?'
 if(mode==='question'&&/\b(?:order|sequence|consecutive|in a row|in a run)\b/.test(t)&&!/\bstraight\b/.test(t)){
  text='A regular flush needs five cards of one suit in any order. If their ranks also form a run, that makes a stronger hand called a straight flush. '+countText+' '+missing
 }
 const result={key:'flush',text,counts:state,priorCounts:base||null,countDepth:mode==='simpler'?1+(ctx.prev?.countDepth||0):0}
 // A *separate*, optional contrast uses physical cards. Never use these
 // invented example ranks or the completed row to resolve a future edit.
 if(mode==='answer'&&total===5&&!unknown&&groups.length<=2&&groups.every(s=>'hd'.includes(s)==='hd'.includes(best))){
  const example=contrast('flush','hsdc'.indexOf(best))
  if(example&&example.rows.every((r,i)=>evaluate(r.cards).rank===(i?5:0))){
   const rows=example.rows.slice()
   // After the worked example, transfer the rule back to the original
   // distribution. Vary the ranks so the only invariant is the suit count.
   if(!flush){
    const cards=slots.map((s,i)=>'Q36J8'[i]+s)
    const verify=evaluate(cards)
    if(verify.rank!==0||cards.some((card,i)=>card[1]!==slots[i]))return result
    rows.push({label:'Your split',cards,highlight:slots.flatMap((s,i)=>s!==best?[i]:[])})
   }
   result.visual={title:'Practice · example ranks only',rows,note:flush?'Five matching symbols. The ranks can change.':'Now check the last row. How many symbols still need to change?'}
  }
 }
 if(flush!==null&&mode!=='edit'&&mode!=='compare'&&!text.endsWith('?'))result.tool={type:'practice',key:'flush'}
 return result
}
export function suitTurn(ctx,current,lastOp,aiOp){
 const {f,prev}=ctx,t=plain(ctx)
 const active=current&&inventory(current.slots,current.otherThan)
 const edit=editWord.test(t)||active&&/\b(?:from )?(?:a |one |the )?(?:club|heart|spade|diamond) (?:to|into|with|for|becomes|is|was|were) (?:a |one |the )?(?:club|heart|spade|diamond)\b/.test(t),give=addWord.test(t)&&!/\b(?:get it|i still do not get|do not get|did not get|what do i get|what would i get)\b/.test(t),take=removeWord.test(t)&&!/\b(?:lost me|im lost|i am lost|i lost the thread)\b/.test(t)
 const changing=!!(edit||take||give&&!(t.includes(' plus ')&&[...t.split(' plus ')[0].matchAll(named)].length))
 const clarification=prev?.pendingSuit
 const repeat=active&&lastOp&&/\b(?:same (?:change|thing|swap)|do (?:that|it) again|repeat (?:it|the change)|another one|do the same again|other one too|last one too|other .* too|do it once more)\b/.test(t)
 const hits=[...t.matchAll(named)]
 const quantities=hits.filter(m=>!/^an? /.test(m[0]))
 const specify=hits.length>=2&&quantities.length||quantities.length&&/\b(?:i have|ive got|i had|there are|my hand|starting|start with|suppose|what about|got|contains?|holding|imagine|say i|i meant|is that|would|is a|count as|make a|flush|hand is|instead its)\b/.test(t)
 const isRank=/\b(?:two|three|four|five|six|seven|eight|nine|ten|[2-9]) of (?:clubs?|spades?|diamonds?|hearts?)\b/i.test(f.raw)
 const explicitCards=f.cards.length&&!(/\b[2-9]\s*[♣♦♥♠]/.test(f.raw)&&hits.length>=2&&!f.raw.match(/[aAkKqQjJtT]\s*[♣♦♥♠]/))
 if(changingSubject.test(t)||f.rejected||f.hands.length>=2||isRank&&!active||explicitCards&&!active)return
 const follow=active&&(prev?.counts||f.suits.length||/\b(?:my example|my cards|my scenario|suit counts?|earlier|original|my flush|that flush|the flush|those cards|my hypothetical|before that|back to|spades?|hearts?|diamonds?|clubs?)\b/.test(t))
 const error=text=>({plan:{key:'flush',text,...(active?{counts:active}:{}),unclear:true}})
 // Allow a premise followed by a change in the same message. The stated
 // starting hand becomes the branch root and can be restored independently.
 const pivot=t.search(/\b(?:change|swap|turn|replace|add|remove|switch|trade|flip|exchange|drop|draw|convert|take)\b/)
 if(pivot>0&&!explicitCards&&[...t.slice(0,pivot).matchAll(named)].filter(m=>!/^an? /.test(m[0])).length>=2&&!/\b(?:only|just|said|thought|earlier|originally|why|wait|didnt)\b/.test(t.slice(0,pivot))){
   const start=parseCounts(t.slice(0,pivot))
   if(start.error)return error(start.error)
   const op=ops(t.slice(pivot),start)
   const result=changeSuits(start,op)
   if(!result.state)return {state:start,newRoot:true,plan:{key:'flush',counts:start,unclear:true,text:result.error+' We started with '+list(start.slots)+'.'}}
   return {state:result.state,newRoot:true,base:start,operation:op,plan:suitPlan({...ctx,t:t.slice(pivot)},result.state,start,'edit')}
 }
 if(!active&&changing&&!/^(?:i have|i had|start|say|ive got|what if i have|if i have)\b/.test(t))return
 if(active&&/\b(?:do not|dont|never|not|did not|didnt|without) (?:actually )?(?:add|remove|take|draw|give|drop|replace|swap|change|switch)\b/.test(t))return {plan:suitPlan(ctx,active,null,'confirm')}
 // A new complete count (“six spades then?”) starts a separate
 // example. A pending "which suit?" must still consume the answer as an
 // edit, and a partial count must never silently erase the other suits.
 if(active&&!clarification&&!explicitCards&&quantities.length===1&&
    /^(?:(?:and|so|what about|how about|what if|then|or) )?(?:[2-9]|\d{2,}|two|three|four|five|six|seven|eight|nine|ten) (?:spade|club|heart|diamond)(?: then| instead| though)?$/.test(t)&&
    (number(quantities[0][1])>=5||number(quantities[0][1])===active.total)){
   const next=parseCounts(t)
   if(next?.error)return error(next.error)
   if(next)return {state:next,newRoot:true,plan:suitPlan(ctx,next,null)}
 }
 const supplied=specify&&(!changing||/^(?:lets |if |say |suppose )?(?:start|begin|i have|ive got|i meant|i said|actually|i had|i got|holding)\b/.test(t)&&!edit)&&!explicitCards
 if(supplied||!active&&quantities.length&&!changing&&!explicitCards&&/\bflush\b/.test(t)){
  const exactStreet=streetCounts(t)
  const start=exactStreet||parseCounts(t)
  if(!start||start.error)return error(start?.error||'Which suits and how many cards of each?')
  if(exactStreet){
   const id=bySize(start.slots)[0],n=start.counts[id]
   const plan=suitPlan(ctx,start,null)
   if(!chanceWords.test(t))plan.text='Two in your hand plus '+words[n-2]+' on the table make '+quantity(n,id)+' in '+cardCount(start.total)+'. '+
    (start.unknown?'I’m counting exactly '+words[n]+' '+suits[id]+'. The other '+(start.unknown===1?'suit is':'suits are')+' unspecified. ':'')+
    (n>=5?'You have a flush.':n===4?'One more '+suits[id].slice(0,-1)+' makes a flush. '+(13-n)+' '+suits[id]+' remain unseen.':rules)
   return {state:start,newRoot:true,plan}
  }
  const correction=active&&(challenge.test(t)||/\b(?:no|wait|should be|isnt|wouldnt|didnt|did not|meant|said|only|correct|original)\b/.test(t))
  if(correction&&!/i meant|start (?:over|again)|new (?:hand|example|scenario)|use .*instead|lets say/.test(t)){
   if(start.total!==active.total||ids.some(s=>start.counts[s]!==active.counts[s]))return {plan:{...suitPlan(ctx,active,null,'confirm'),text:suitPlan(ctx,active,null,'confirm').text+' Did you mean to start a new example?',unclear:true}}
   return {plan:suitPlan(ctx,active,null,'confirm')}
  }
  return {state:start,plan:suitPlan(ctx,start,null),newRoot:true}
 }
 if(!follow)return
 if(!explicitCards&&!editWord.test(t.replace(/\bturn and (?:the )?river\b/g,''))&&!take&&
    (chanceWords.test(t)||byRiver.test(t)&&!f.suits.length)&&!/\b(?:swap|replace|add|remove)\b/.test(t)){
   const plan=suitPlan(ctx,active,null,'odds')
   if(/\b(?:win|winning|victory)\b/.test(t))plan.text='No. Completing a flush and winning the hand are different. Even a flush can lose. To judge your chances of winning, we need the ranks and some idea of the other hands.'
   return {plan}
 }
 if(explicitCards&&f.cards.length>=2&&!changing)return
 if(/\b(?:what is a |define |meaning|do i have to use|does a .* beat|stronger than|difference between)\b/.test(t)&&!/\b(?:here|these|mine)\b/.test(t))return
 if(actionAcks.test(t))return {plan:{key:'flush',text:'Got it. We can leave that there and play on.',counts:active}}
 if(explicitCards||isRank)return error('I only know the suits in your example. Which ranks go with them, or should we just change a suit?')
 const stated=ctx.t.match(new RegExp('\\b(?:one|1|two|2) of (?:my |those |these |the )?('+quant+') ('+suit+')\\b'))
 if(stated&&number(stated[1])!==active.counts[stated[2][0]])return error('I have '+list(active.slots)+' in this example. Should we correct the starting hand or change one of those cards?')
 if(/\b(?:or|either|maybe)\b/.test(t)&&changing&&f.suits.length>=2)return error('Which one change should I try first?')
 if(repeat||aiOp||clarification&&f.suits.length||changing&&(!/how many|how (?:would|can|could) i|what (?:has )?changed|which .*changed|did .*change|does .*change|i (?:only |just |only just )?(?:changed|swapped|replaced)|you (?:changed|replaced)|why .*change|not (?:change|replace|swap)|dont (?:change|replace|swap)|do not (?:change|replace|swap)|i dont get|didnt get|do not get|i get it|have got/.test(t)||/\b(?:what if|how about|suppose|what happens if|lets say|if i)\b/.test(t)&&!/\b(?:why|how many|did not|didnt|you said)\b/.test(t))){
  let op=aiOp|| (repeat?{...lastOp,count:1}:ops(t,active,clarification))
  if(op?.type==='replace'&&op.from&&!op.to&&lastOp?.type==='replace'&&op.from===lastOp.from&&/\b(?:last|remaining|other|too|also|again)\b/.test(ctx.t))op={...op,to:lastOp.to}
  if(op?.type==='replace'&&!op.from&&!op.to&&lastOp&&/\b(?:other one|last one|same again)\b/.test(t))op={...lastOp,count:1}
  if(op?.type==='replace'&&op.from&&op.to&&/\b(?:instead of|in place of)\b/.test(t)&&!/\b(?:replace|change|swap|switch|become)\b/.test(t)&&active.counts[op.from]===0)return error('Which suit do you want to take out, and which goes in?')
  if(!op)return error('What would you like to change?')
  const result=changeSuits(active,op)
  if(!result.state){
   const failure=error(result.error+' You still have '+list(active.slots)+'.')
   if(!op.from&&op.type!=='add'||!op.to&&op.type!=='remove')failure.plan.pendingSuit=op
   return failure
  }
  return {state:result.state,base:active,operation:op,plan:suitPlan(ctx,result.state,active,'edit')}
 }
 if(challenge.test(t)||/\b(?:should be|that adds|changed|swapped|maths|hold on|only one|said|why did you|made a mistake)\b/.test(t))return {plan:suitPlan(ctx,active,null,'confirm')}
 if(f.simpler)return {plan:suitPlan(ctx,active,null,'simpler')}
 if(f.suits.length||question.test(t)||f.hands.length||f.repeat)return {plan:suitPlan(ctx,active,null,'question')}
 return error('Are we still counting suits, or did you want to ask about something else?')
}

