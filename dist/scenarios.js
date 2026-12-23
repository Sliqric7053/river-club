// Scope is pinned by converse to a public deal or a validated exercise. Only
// a verified user inventory or an explicit edit can begin a hypothetical
// branch. An unrelated answer suspends the branch without deleting it.
import {sharedExample} from './private-example.js'
import {questionContext} from './context.js'
import {inventory,suitTurn,suitPlan} from './suit-state.js'
import {fullCards,explainCards} from './fullcards.js'
import {priceQuestion,verifyPrice,specificPrice} from './price.js'
import {outcomeReply} from './showdown.js'
import {describeDiagram} from './coach-diagram.js'
import {suits,symbol} from './art.js'
const validCards=cs=>Array.isArray(cs)&&cs.length>0&&cs.length<=7&&new Set(cs).size===cs.length&&cs.every(c=>typeof c==='string'&&/^[2-9TJQKA][chds]$/.test(c))
const fields=['cards','counts']
const stateOf=state=>{
 if(state?.kind==='counts')return inventory(state.slots,state.otherThan)
 if(state?.kind==='cards'&&validCards(state.cards)&&['learner','example','table','lesson','previous'].includes(state.origin)){
  return {kind:'cards',origin:state.origin,...(state.privateFirst===true&&state.cards.length>=5?{privateFirst:true}:{}),cards:state.cards.slice(),asked:typeof state.asked==='string'&&state.asked.length<22?state.asked:undefined,
   index:Number.isInteger(state.index)&&state.cards[state.index]?state.index:undefined}
 }
 return null
}
const same=(a,b)=>a&&b&&a.kind===b.kind&&String(a.cards||a.slots)===String(b.cards||b.slots)
const knownBranch=b=>b?.trail?.length>0&&Array.isArray(b.trail)&&b.trail.length<=24&&b.trail.every(s=>stateOf(s)?.kind===b.trail[0].kind)&&Number.isSafeInteger(b.id)&&b.id>0
const main=b=>b?.trail.at(-1)
const undo=/\b(undo|take back|roll back|walk (?:it|that) back|cancel (?:that|my|the) (?:last )?(?:edit|change|swap)|rewind|take (?:it|that|the last (?:swap|change|move)) back|reverse|revert|put (?:that|it|the card) back|go back (?:one|a) (?:step|change)|back one|previous (?:version|step)|before (?:the |that |my )?last (?:swap|change)|change (?:it|that) back)\b/
const original=/\b(?:original|initial|starting (?:scenario|hand|suits|situation|cards|counts)|what (?:i|we) started with|first (?:one|hand|example|scenario|situation)|how (?:i|we) started|back to (?:the )?start|restore|reset (?:the |my )?(?:cards|hand|example|changes)|undo (?:it all|all|everything)|before (?:any|the) changes)\b/
const compare=/\b(?:compare|side by side|difference|which .* (?:better|wins|stronger)|beat(?:s)? (?:the |my )?(?:first|previous|old|original)|versus|before and after|both (?:versions|situations|hands)|what (?:has )?changed|different from)\b/
const returning=/\b(?:back to (?:our |my |the |those |that )?(?:earlier |previous |old |original |first |last )?(?:example|suit|cards|hand|situation|hypothetical|flush|scenario|club|heart|spade|diamond)|earlier (?:cards|scenario|example|hand|suit|flush)|resume|that (?:earlier |previous )?example|go back|what were my|where were we|remember my|previous scenario)\b/
const explicitTarget=/\b(?:suits?|symbol|red|black|spade|club|diamond|heart|flush|suit counts?)\b/
const switchAway=/\b(?:table|actual|real|live|current deal|real game|lesson|blinds?|bets?|call|price|wager|practice|practise|ask me|test me|tomorrow|poker night|progress|replay|pot|fold|showdown)\b/
const selected=ctx=>ctx.prev?.scenarios?.active
function response(ctx,state,previous,how){
 if(state.kind==='counts')return suitPlan(ctx,state,previous,how)
 const plan=explainCards(how==='compare'?{...ctx,t:'compare '+ctx.t}:ctx,state,previous)
 return {...plan,text:({undo:'Undone. ',restore:'Back to the original. ',resume:'Back to your example. '}[how]||'')+plan.text}
}
const clarification=()=>({text:'I can’t verify that change. Which cards or suits should we start with?',key:'suit',tool:null,unclear:true})
function checked(plan,ctx){
 if(!plan?.text||typeof plan.text!=='string'||/\b(?:undefined|NaN|Infinity)\b/.test(plan.text))return clarification()
 if(plan.visual&&!describeDiagram(plan.visual)||plan.price&&!verifyPrice(plan.price,ctx.v))return clarification()
 if(plan.counts){
  const inv=inventory(plan.counts.slots,plan.counts.otherThan)
  if(!inv||inv.total!==plan.counts.total||inv.flush!==plan.counts.flush||Object.keys(inv.counts).some(s=>inv.counts[s]!==plan.counts.counts[s]))return clarification()
 }
 return plan
}
export function roomFor(ctx){
 const prior=ctx.prev?.scenarios, b=knownBranch(prior?.branch)?prior.branch:null
 const spare=knownBranch(prior?.spare)?prior.spare:null
 const active=selected(ctx)
 const current=main(b)
 const rebuild=(plan,active,branch=b,other=spare)=>{
  const reply=checked(plan,ctx)
  // Live positions, inspected cards, lesson rows and hypothetical edits
  // have separate identities. A visual alone never overwrites a branch.
  const source=active||(reply.outcome?'showdown':reply.price?'price':reply.visual?'illustration':ctx.q?'lesson':reply.tool?.type==='study'?'table':'topic')
  const scenarios={active:source,branch,spare:other,
   id:fields.includes(source)?branch?.id:source==='showdown'?ctx.showdown?.id:source==='lesson'?ctx.q?.key+'-'+ctx.q?.index:source}
  return {...reply,scenarios}
 }
 function commit(transaction){
  if(!transaction)return
  const {plan,state,base,newRoot,operation}=transaction
  if(!state)return rebuild(plan,current?.kind||'topic')
  const next=stateOf(state)
  if(!next)return rebuild(clarification(),'topic')
  const append=!newRoot&&current&&next.kind===current.kind&&(base?same(current,base):same(current,next))
  const id=append?b.id:Math.max(b?.id||0,spare?.id||0)+1
  const old=append?b.trail:stateOf(base)?[stateOf(base)]:[]
  const all=[...old.slice(0,same(old.at(-1),next)?-1:old.length),next]
  const branch={id,trail:all.length>24?[all[0],...all.slice(-23)]:all,operation:operation||(!newRoot&&append?b.operation:null)}
  return rebuild(plan,next.kind,branch,append?spare:b)
 }
 function route(aiOp){
  const {t,f,prev,showdown,v,turns}=ctx
  const isReturn=returning.test(t),isOriginal=original.test(t),isUndo=undo.test(t)
  const isComparison=compare.test(t)&&f.hands.length<2&&!f.actions.length&&f.cards.length<2
  if(aiOp&&current?.kind==='counts')return commit(suitTurn(ctx,current,b.operation,aiOp))
  const shared=sharedExample(ctx)
  if(shared)return rebuild(shared,'shared')
  const priorOutcome=showdown&&(prev?.outcome||/\b(?:showdown|actual hand|previous hand|last hand|original deal)\b/.test(t))&&outcomeReply({text:f.raw,history:turns,showdown,view:v,inspected:ctx.inspected})
  if(priorOutcome)return rebuild(priorOutcome,'showdown')
  const seatPlan=specificPrice(ctx)
  if(seatPlan)return rebuild(seatPlan,'price')
  const contextPlan=questionContext(ctx)
  if(contextPlan)return rebuild(contextPlan,contextPlan.tableSubject?'table':'topic')
  // A named card discussion can be resumed even if the last two turns
  // changed the cost of a call. Keep plain “go back” local to the price.
  const resumeCards=current && !switchAway.test(t) && (isReturn||isOriginal) &&
   (explicitTarget.test(t)||/\b(?:cards?|suits?|hand)\b/.test(t))
  const livePrice=!resumeCards&&!(fields.includes(active)&&/\b(?:odds|chance|improve|outs)\b/.test(t)&&!switchAway.test(t))&&priceQuestion(ctx,true)
  if(livePrice)return rebuild(livePrice,'price')
  if(current&&!switchAway.test(t)&&!f.rejected&&f.cards.length<2){
   if(spare&&(isReturn||isOriginal)&&(/\b(?:first (?:example|scenario)|previous scenario|earlier example)\b/.test(t)||explicitTarget.test(t)&&current.kind!=='counts'&&spare.trail[0].kind==='counts')){
    const prior=main(spare)
    return rebuild(response(ctx,prior,null,'resume'),prior.kind,spare,b)
   }
   if(isComparison&&(isOriginal||/\b(?:compare (?:them|it|both|(?:the |these |our )?(?:alternatives|versions|changes|outcomes|hands|scenarios))|before and after|what (?:has )?changed|previous|last|both (?:versions|hands|alternatives)|side by side)\b/.test(t))){
    const other=isOriginal?b.trail[0]:b.trail.at(-2)||main(spare)
    if(!other||other.kind!==current.kind)return rebuild({text:'Which other situation should I compare this with?',key:prev.key,unclear:true},current.kind)
    return rebuild(response(ctx,current,other,'compare'),current.kind)
   }
   if((isOriginal||isUndo||isReturn)&&(isUndo||!/\b(?:if|replace|swap|add|remove|instead of|take away|change one)\b/.test(t))){
    const how=isOriginal?'restore':isUndo||t==='go back'&&active===current.kind?'undo':'resume'
    const trail=isOriginal?b.trail.slice(0,1):how==='undo'&&b.trail.length>1?b.trail.slice(0,-1):b.trail
    const out=response(ctx,trail.at(-1),null,how)
    if(isUndo&&b.trail.length===1)out.text='We’re already at the start. '+out.text.replace(/^Undone\. /,'')
    return rebuild(out,current.kind,{...b,trail,operation:!isUndo&&!isOriginal?b.operation:null})
   }
  }
  const exact=f.cards.length>=4||f.cards.length>0&&f.cards.some(c=>/[AKQJT]/.test(c[0]))
  const counts=current?.kind==='counts'?current:null
  const partial=!exact&&suitTurn(ctx,counts,b?.operation)
  if(partial)return commit(partial)
  const cards=current?.kind==='cards'&&(active==='cards'||f.cards.length||/\b(?:change|replace|swap|remove|add|my example)\b/.test(t))?current:null
  const known=!(v&&!cards&&!f.cards.length&&!ctx.inspected&&/\b(?:the )?(?:next card|river|turn) (?:comes|is|was|were|will be)\b/.test(t))&&fullCards(ctx,cards)
  if(known)return commit(known)
  if(current&&active===current.kind&&!switchAway.test(t)&&!f.rejected&&!f.hands.length&&/\b(?:swap|substitute|remove|replace|change the suit|switch|take out)\b/.test(t))return rebuild(clarification(),current.kind)
 }
 return {route,rebuild,current,active}
}

// A symbol strip preserves unknown ranks. Dimming marks unchanged cards,
// not an imagined rank or an undisclosed individual card.
export function countDiagram(line){
 const now=inventory(line?.counts?.slots,line?.counts?.otherThan),old=inventory(line?.priorCounts?.slots,line?.priorCounts?.otherThan)
 if(!now)return ''
 const row=(s,label,other)=>'<div class="rcDiagramRow"><strong>'+label+'</strong><div>'+s.slots.map((v,i)=>{
  const changed=other&&other.slots[i]!==v
  const name=v==='?'?'Unspecified suit'+(s.otherThan?', other than '+suits[s.otherThan]:''):suits[v]
  return '<span class="rcSuit'+('hd'.includes(v)?' red':'')+(changed?' changed':'')+'" aria-label="'+name+(changed?', changed':'')+'">'+(symbol[v]||'?')+'</span>'
 }).join('')+'</div></div>'
 const heading=old?'Your hypothetical change':'Your suits · ranks unknown'
 return '<figure class="rcDiagram rcCount"><figcaption>'+heading+'</figcaption>'+(old?row(old,'Before',now):'')+
  row(now,old?'After':'You gave',old)+'<small>'+now.total+' card'+(now.total===1?'':'s')+' · '+(now.flush===null?'Suit missing':now.flush?'Flush':'No flush')+'</small></figure>'
}

