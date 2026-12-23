// Public chip ledger for the conversation. A call matches a single bet on this
// round. The pot includes every contribution, including dead money. Keep the
// two quantities separate even when a learner happens to quote the same number.
import {legal,potSlices} from './engine.js'
import {seatQuestion,verifySeats,seatsDiagram} from './seats.js'
import {personas} from './bots.js'
import {chip} from './art.js'

const names=['You',...personas.map(p=>p.name)]
const amount=n=>Number.isSafeInteger(n)&&n>=0
const sum=ns=>ns.reduce((a,b)=>a+b,0)
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fields=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const focusNames=['call','pot','odds','check','after','sunk','blind',...names]
const percent=(n,d)=>Number((100*n/d).toFixed(1))+'%'
const potLine=n=>n==null?'':' The pot holds '+n+' chips.'

// Extract only the evidence needed to reproduce the engine's call. A short
// big blind can leave a nominal live target above every visible contribution.
function fromTable(v){
 if(!v||!Array.isArray(v.players)||!v.players[0]||v.players[0].folded||
   (v.actor!==0 && v.call==null)||!Array.isArray(v.board))return
 const {pot,current:target,bb,players}=v
 if(players.length<2||players.length>names.length||players.some(p=>!p))return
 const paid=players[0].bet,stack=players[0].stack
 const bets=players.map(p=>p.bet),totals=players.map(p=>p.total)
 if(![...totals,...bets,target,pot,stack].every(amount))return
 const blind=!v.board.length && target===bb
 const call=v.call??legal(v).call
 const ledger={pot,target,paid,stack,call,bets,totals,blind}
 if(consistent(ledger,'table'))return ledger
}
const baseKeys=['pot','target','paid','stack','call']
function consistent(l,kind){
 const live=kind==='table'
 if(!fields(l,live?[...baseKeys,'bets','totals','blind']:baseKeys))return false
 const {pot,target,paid,stack,call,bets,totals,blind}=l
 if(!baseKeys.every(k=>amount(l[k])||(!live&&l[k]===null)))return false
 if(stack===0)return false
 if(call===null)return !live&&(pot!==null||target!==null||paid!==null)&&(target===null||paid===null)&&(pot===null||pot>=Math.max(target??0,paid??0))
 if(stack!==null&&call>stack||pot!==null&&(!amount(pot+call)||call>pot&&!live))return false
 if(target!==null&&paid!==null){
  if(target<paid||call!==Math.min(target-paid,stack??Infinity))return false
  if(!live&&pot!==null&&target+(target>paid?paid:0)>pot)return false
 }else if(live||target!==null||paid!==null)return false
 if(!live)return true
 return typeof blind==='boolean'&&Array.isArray(bets)&&bets.length>=2&&bets.length<=names.length&&
  Array.isArray(totals)&&totals.length===bets.length&&bets[0]===paid&&
  bets.every((n,i)=>amount(n)&&n<=target&&amount(totals[i])&&n<=totals[i])&&sum(totals)===pot&&
  (Math.max(...bets)===target||blind)&&(!blind||eq(totals,bets))
}

// Re-check before accepting a previous answer as conversational evidence.
// Anonymous examples never inherit a seat name, cards or a stack from play.
function valid(p){
 const estimate=p?.estimate
 const extra=estimate===undefined?[]:['estimate']
 if(estimate!==undefined&&(!Number.isFinite(estimate)||estimate<0||estimate>100||p.focus!=='odds'))return false
 return fields(p,['kind','ledger','focus','depth',...extra])&&['table','example'].includes(p.kind)&&
  focusNames.includes(p.focus)&&[0,1,2].includes(p.depth)&&consistent(p.ledger,p.kind)
}
export function verifyPrice(p,v){
 if(p?.kind==='seats')return verifySeats(p,v)
 try{return !!(valid(p)&&(p.kind==='example'||eq(p.ledger,fromTable(v))))}catch{return false}
}
function rows(l){
 if(!l.bets)return []
 const earlier=l.pot-sum(l.bets)
 const paying=l.bets.flatMap((n,i)=>n?[{label:names[i],n,high:l.target===n}]:[])
 if(earlier)paying.unshift({label:'Earlier rounds',n:earlier})
 return paying
}
const part=r=>'<span'+(r.high?' class="matched"':'')+'>'+r.label+' <b>'+chip(r.high?'#d2a153':'#32988f')+' '+r.n+'</b></span>'
function gapLine({target,paid,call,stack}){
 if(call===null)return target!==null?'Bet '+target:paid!==null?'Paid '+paid+' this round':'Call amount unknown'
 if(!call)return 'Matched · Check for free'
 if(target===null)return 'Call '+call
 if(call<target-paid)return 'Gap '+(target-paid)+' · All-in '+stack
 return target+' − '+paid+' = '+call+' to call'
}
export function priceSpeech(p){
 if(p?.kind!=='table'||!valid(p)||!['call','after'].includes(p.focus))return ''
 const {target,paid,call,stack,pot}=p.ledger
 if(!call)return ''
 const gap=call<target-paid?'Calling would use your last '+stack+' chips.':
  target+' minus '+paid+' leaves '+call+' more to call.'
 return p.focus==='after'?gap+' The pot would go from '+pot+' to '+(pot+call)+'. You would have '+(stack-call)+' left.':gap
}
export function priceDiagram(p){
 if(p?.kind==='seats')return seatsDiagram(p)
 if(!valid(p))return ''
 const {ledger:l,kind}=p,shares=rows(l)
 const head=kind==='table'?'At this table':'Your example'
 const pieces=shares.length?'<div>'+shares.map(part).join('')+'</div>':''
 const title=l.pot===null?head:head+' · Pot '+l.pot
 const note=p.focus==='odds'&&l.call&&l.pot!==null&&covered(l)===l.pot+l.call?
  l.call+' ÷ '+(l.pot+l.call)+' ≈ '+percent(l.call,l.pot+l.call)+' to break even':
  p.focus==='after'&&l.pot!==null&&l.call?(kind==='table'?gapLine(l)+'<br>':'')+'Pot after call · '+(l.pot+l.call)+
    (kind==='table'?' · '+(l.stack-l.call)+' left':''):gapLine(l)
 return '<figure class="rcDiagram rcPrice"><figcaption>'+title+'</figcaption>'+pieces+'<strong>'+note+'</strong></figure>'
}

// Only a player's own eligible slices of each pot can repay the call.
function covered(l){
 if(l.pot===null)return null
 if(!l.totals)return l.pot+l.call
 if(l.paid+l.call>Math.max(...l.bets))return null
 const end=l.totals[0]+l.call
 return end+sum(l.totals.slice(1).map(n=>Math.min(end,n)))
}
function odds(l,depth){
 const {pot,call}=l,total=covered(l)
 if(!call)return 'You can check for free. There’s no call to price.'
 if(total==null&&l.totals)return 'Your call would add '+call+'. Some of your chips could come back unmatched. The final price depends on who else stays in.'
 if(total==null)return 'The call is '+call+'. How many chips are already in the pot before you call?'
 if(depth&&total===pot+call){
  if(depth===1)return 'The pot is still '+pot+'. Your '+call+' only goes in if you call. Then the winner collects '+total+', including your call. To recover the '+call+' on average, divide it by that full '+total+'. That’s '+percent(call,total)+' if betting ends there.'
  // Reduce the break-even fraction to a count of whole wins and calls.
  let a=total,b=call
  while(b){const r=a%b;a=b;b=r}
  const deals=total/a,wins=call/a
  if(deals<=24&&amount(wins*total)&&amount(call*deals))return 'Imagine '+deals+' similar deals with no ties or later bets. Calling '+call+' each time costs '+(call*deals)+' chips. Winning '+wins+' of those pots pays back '+(wins*total)+' chips. That’s break-even at '+percent(call,total)+'.'
  return 'Imagine winning the pot. You get back your '+call+' plus the '+pot+' already there. Losing costs '+call+'. With no ties or later bets, winning '+percent(call,total)+' of the time would roughly cover those losses.'
 }
 const basis=total<pot+call?'Only '+total+' of the '+(pot+call)+' chips are within your reach. Extra chips above your contribution cannot pay you back. ':
   'Add the call of '+call+' to the '+pot+' already in the pot. That makes '+total+'. '
 const step=depth===1?'Imagine getting back exactly the '+call+' you just paid. That covers the call. ':
  depth===2?'The fraction asks how much of the final pot covers this one payment. ':''
 return step+basis+'If betting ends here, you need an average share of '+call+' ÷ '+total+' ≈ '+percent(call,total)+' to break even. Your chance of winning is a separate question.'
}
function match(l){
 const {target,stack,paid,call}=l
 if(target===null)return call?'The stated call costs '+call+' more.':'With nothing to match, you can check for free.'
 if(!call)return target?'You’ve already matched '+target+' this round. You can check for free.':'Nobody has bet this round. You can check for free.'
 const gap=target-paid
 const subject=l.bets&&target>Math.max(...l.bets)?'The full big blind sets the price at '+target+' even though a player posted less.':'A call matches the highest bet this round, '+target+'.'
 return subject+' You have '+paid+' in, so '+target+' − '+paid+' = '+gap+
  (call<gap?'. You only have '+stack+' left, so the call is '+call+' all-in.':' more'+(call===stack?', all-in.':'.'))
}
function split(l){
 const parts=rows(l)
 if(!parts.length)return potLine(l.pot).trim()
 if(parts.length===2&&!parts.some(r=>r.label==='Earlier rounds')){
  const [a,b]=parts.map(r=>r.label+' put in '+r.n)
  return a+' and '+b.replace(/^You /,'you ')+'. Together that makes a pot of '+l.pot+'.'
 }
 const bySeat=parts.map(r=>r.label+' '+r.n).join(', ')
 return 'The pot adds up everyone’s chips ('+bySeat+'), '+l.pot+' in total.'
}
function explain(p){
 const {ledger:l,depth,focus}=p
 const {call,paid,target,pot,stack}=l
 if(call===null){
  if(target!==null)return 'the bet is '+target+'. How much have you already paid this round?'
  if(paid!==null)return 'you put in '+paid+' this round. What is the highest bet to match?'
  return 'the pot holds '+pot+'. That total alone can’t tell you the cost of calling. How much more does it cost to call?'
 }
 if(!depth&&l.bets&&names.includes(focus)){
  const seat=names.indexOf(focus),n=l.bets[seat],earlier=l.totals[seat]-n
  if(!amount(n))return 'Which player at this table did you mean?'
  return focus+' put in '+n+' this round'+(earlier?' and '+earlier+' on earlier rounds':'')+'. '+match(l)
 }
 if(focus==='odds')return odds(l,depth)
 if(focus==='after'&&call){
  if(pot===null)return match(l)+(stack===call?' You’d have 0 left.':'')+' What pot total did you have in mind?'
  const balance=stack==null?'':stack===call?' You’d have 0 left, all-in.':' You’d have '+(stack-call)+' chips left.'
  const capped=target!=null&&call<target-paid
  const purpose=capped?'You can stay in with your last '+call+' chips.':'A call matches the bet to stay in the hand.'
  return purpose+' You add '+call+' to the '+pot+' in the pot.'+balance+' That puts '+(pot+call)+' in the middle before any response or refund.'
 }
 if(!depth&&focus==='sunk')return 'Chips you paid earlier stay in the pot even if you fold. Only what you paid this round counts toward the current bet. '+match(l)
 if(!depth&&focus==='check'&&call)return 'You can check only when there’s nothing to match. '+match(l)
 if(!depth&&focus==='blind'&&l.blind){
  const stay=call<target-paid?'You can stay in by calling all-in for your last '+call+' chips.':'Calling adds '+call+' to match the bet and stay in.'
  return 'Betting starts before the flop, the first three shared cards. Two forced bets called blinds start the pot. '+split(l)+' '+(call?stay+' Folding costs nothing more.':'You can check for free.')
 }
 if(depth&&target===null&&call){
  if(pot==null)return 'you’d need '+call+' more chips. Do you know how many are already in the pot?'
  return depth===1?'the middle holds '+pot+'. Your turn would add '+call+', bringing the pot to '+(pot+call)+'.':
   'the payment is '+call+'. To see how the price was set, what was the bet to match?'
 }
 if(depth===1&&target!==null){
  const gap=target-paid
  return 'Picture two piles side by side. The target is '+target+' chips. Your pile this round is '+paid+'. '+
   (gap>call?'The gap is '+gap+', but your stack limits the call to '+call+'.':call?'Add '+call+' and they’re level.':'They’re level, so you can check for free.')+potLine(pot)
 }
 if(depth===2&&target!==null){
  const short=call<target-paid
  return 'Start with your '+paid+'. '+(call?'Adding '+call+' gives you '+(paid+call)+(short?', all-in below the bet of '+target:' in this round, matching the bet')+'.':'You already match the bet. Checking is free.')+
   ' The pot adds up chips from everyone. A call only fills your own gap.'
 }
 return [split(l),match(l)].filter(Boolean).join(' ')
}

const ask=(text,key='call')=>({key,text,tool:null,unclear:true})
function plan(price,v){
 if(!verifyPrice(price,v))return ask('I can’t reconcile those amounts. What is in the pot, and how much does the call button show?')
 const {kind,focus}=price
 const prefix=kind==='table'?'':'In your example, '
 const body=explain(price)
 const text=prefix?prefix+body[0].toLowerCase()+body.slice(1):body
 return {text,price,key:focus==='odds'?'odds':focus==='pot'?'pot':'call',tool:kind==='table'?{type:'study',page:3}:null,liveTopic:'choice'}
}

// Parse chip amounts from the original question. The shared card parser may
// legitimately split “222” into three ranks, which is incorrect for a wager.
const wordNumbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const tens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90}
const numberText=s=>s.toLowerCase().replace(/[%％]/g,' percent ').replace(/(\d),(?=\d{3}\b)/g,'$1').replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ')
 .replace(/\s+/g,' ').replace(/\b[a-z]+\b/g,w=>wordNumbers.includes(w)?String(wordNumbers.indexOf(w)):w).trim()
 .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: ([1-9])\b)?/g,(_,n,r)=>String(tens[n]+Number(r||0)))
function slots(s){
 const pick=(...patterns)=>{
  for(const re of patterns){
   const m=s.match(re)
   if(m)return Number(m[1])
  }
 }
 return {
  pot:pick(/\bpot (?:is |was |of |has |holds |contains |at |to |were |worth |had |be |size )*(\d+)\b/,
    /\b(\d+)(?: chips?)? (?:already )?in (?:the )?(?:pot|middle|there)\b/,/\b(\d+)(?: chip)? pot\b/),
  call:pick(/\b(?:to call|call|calling|price|costs?) (?:costs? |is |was |of |for |were |to |be |me |only )*(\d+)\b/,
    /\b(\d+)(?: chips?)? (?:more )?(?:to call|call)\b/),
  target:pick(/\b(\d+)(?: chips?)? (?:total )?to match\b/,/\b(?:facing|amount to match|price to match) (?:to |is |was |of )?(\d+)\b/,/\b(?:made it|makes it|raised to|raises to) (?:a total of )?(\d+)\b/,/\b(?:highest bet|biggest bet|current bet|bet to match|price to match|to match|raise[sd]? to|raised it to) (?:was |is |of |to |at |were |be )*(\d+)\b/, /\b(?:he|she|they|opponent|player|rival|villain|maya|theo|jules|nico|ivy) (?:bet|bets|betting) (\d+)\b/, /(?:^|\b(?:a|the|they|if|what|someone) )(?:bet|bets|betting) (?:was |is |of |to |at |were |be )*(\d+)\b/),
  paid:pick(/\b(?:i|id|ive) (?:already |had |have |actually |just )*(?:put|paid|posted|contributed) (?:in )?(\d+)(?: chips?)? (?:in|already|this round|this street)\b/,/\bmy bet (?:was |is |of |were )*(\d+)\b/,/\b(?:i|ive|id|i have|i had) (?:had |already |have |only |just |previously )*(?:put in |put up |paid |posted |contributed |committed |bet |put |added )(\d+)\b/,
    /\b(?:i have|i already have|i had|ive got) (?:already )?(\d+)(?: chips?)? (?:in|on the table)\b/,/\b(?:im|i am|on) (?:the |a )?(\d+) (?:small|big) blind\b/,
    /\b(?:already )?(?:paid|posted|contributed|put in|committed) (\d+)(?: chips?)? (?:already|earlier|myself)\b/),
  stack:pick(/\bi (?:have only|only have|only had|had only) (\d+)\b(?! (?:chips? )?(?:in|already))/,/\b(?:i have|i had|ive got|i only have|i only had) (?:only )?(\d+) chips?\b(?! (?:in|already))/,/\b(?:stack|left with) (?:is |was |were |of |only )*(\d+)\b/,/\b(\d+)(?: chips?)? (?:remaining|left|behind)\b/)
 }
}
function example(parts,base){
 let {pot,target,paid,call,stack}=parts
 if([pot,target,paid,call,stack].every(n=>n==null))return
 const prior=base?.ledger
 const edited=paid!=null||target!=null
 // Changing a contribution may also change the pot. Drop unknown facts
 // instead of pretending all the same chips were already in the middle.
 if(edited){
  if(prior?.call===null)pot??=prior.pot
  target??=prior?.target
  paid??=prior?.paid
  if(target==null||paid==null)return {pot:pot??null,target:target??null,paid:paid??null,stack:stack??null,call:null}
  const gap=target-paid
  if(gap<0)return ask('Your payment exceeds the stated highest bet. Which amount should we match?')
  if(call==null)call=Math.min(gap,stack??Infinity)
 }else{
  pot??=prior?.pot
  call??=prior?.call
  if(call==null)return {pot:pot??null,target:null,paid:null,stack:stack??null,call:null}
  if(parts.pot!=null&&parts.call==null&&prior?.target!=null){
   target=prior.target
   paid=prior.paid
   stack??=base.kind==='example'?prior.stack:null
  }
  if(stack!=null&&prior?.target!=null){
   if(parts.call!=null&&parts.call!==prior.call)return ask('Is that amount the full bet, or your remaining cost to call?')
   target=prior.target
   paid=prior.paid
   call=Math.min(stack,target-paid)
   if(call<target-paid)pot=null
  }else if(stack!=null&&stack<call)return ask('That call is larger than your stack. What is the full bet and how much have you already put in?')
 }
 const ledger={pot:pot??null,target:target??null,paid:paid??null,stack:stack??null,call}
 if(!consistent(ledger,'example'))return ask('Those amounts don’t fit together. Was the stated pot counted before the call, including the bet?')
 return ledger
}
const back=/\b(back to|go back|original|restore|undo|reverse|revert)\b/
const why=/\b(why|where|how|explain|show|gap|difference|price|cost|owe|pay|paying|match|more|total|charged|amount|only|come from|added|adds up|who put|in the middle|button|say|says|stay in)\b/
const chips=/\b(pot|chip[s]?|calls?|calling|pay|paying|paid|owes?|price|cost|worth staying|stay in|highest bet|put in|contribut\w*|posted|blinds?|break even|to match|stack)\b/
const follow=/^(?:and |but |then |so |ok |wait )*(?:why\b|how so|how\b|are you sure|that(?:s| is) wrong|check again|recount|show me(?: again)?|what do you mean|how much|where.*from|what about \d+|what if (?:it|that) (?:was|were) \d+|explain(?: that)?|what about (?:me|mine)|shouldnt it be \d+|isnt it \d+|i thought.*\d+|why not \d+|what about (?:maya|theo|jules|nico|ivy))$/

// Asking about a legal action, a guaranteed result and a break-even share
// are different tasks even when the learner uses the same verb and amount.
function consequence({t,v,priorDeal,prev,f},s){
 if(/\bfold\b/.test(t)&&/\b(?:back|refund\w*|recover\w*|retrieve\w*|return\w*|lose|reclaim\w*|keeps?|happens? to)\b/.test(t)&&
  /\b(?:chips?|paid|bets?|blinds?|pot|money|put in|contribution|payment)\b/.test(t)){
  return {key:'call',text:'Folding gives up your chance at this pot. Chips already committed stay in the middle. You keep '+(v?.players&&prev?.price?.kind!=='example'?v.players[0].stack+' chips':'the chips still in your stack')+' and pay nothing more.'}
 }
 if(/\bcall\b/.test(t)&&/\b(?:win|winning|lose|losing|loss|result|outcome)\b/.test(t)){
  const past=prev?.price
  if(verifyPrice(past,v)&&past.estimate!=null&&past.ledger.call>0&&covered(past.ledger)>0&&/\b(?:mistake|poor|bad|good|wrong|right|decision|correct|prove)\b/.test(t)){
   const l=past.ledger,threshold=100*l.call/covered(l)
   const cmp=Math.abs(past.estimate-threshold)<1e-8?'matched':past.estimate>threshold?'exceeded':'fell below'
   return {key:'odds',price:past,text:'One result doesn’t decide whether the call made sense. Your estimate of '+percent(past.estimate,100)+' '+cmp+' the break-even share of '+percent(l.call,covered(l))+', assuming no ties or further bets. How did you estimate your chance before seeing the outcome?'}
  }
  if(/\b(?:prove|judge|mistake|poor|bad|good|smart|wrong|right|decision|correct|terrible|stupid)\b/.test(t)&&!priorDeal){
   return {key:'odds',text:'A single result can’t tell you if a call was good. A sensible call can lose and a poor one can win. Think back to the price and the hands a rival could have held when you decided.'}
  }
  if(!/\b(?:must win|need to win|break even|often|pot odds|percentage|share|equity|win rate|expected|worth)\b/.test(t)&&!/\b(?:percent|pct)\b/.test(s)&&
    /\b(?:always|guarantee\w*|sure|definitely|certain|will|can i still|chances|likelihood|probability)\b/.test(t)){
   return {key:'chance',text:'Calling keeps you in the hand. It cannot guarantee a win. An opponent’s hidden cards could still beat yours. The price tells you what you risk, while the result depends on the hands and any later decisions.'}
  }
 }
 // The engine projection already applies stack caps and reopening rules.
 // Never infer another player's right to raise from the learner's limits.
 if(!v?.players||v.call==null||prev?.price?.kind==='example'&&!/\b(?:table|actual|here|right now)\b/.test(t))return
 const implicit=(prev?.liveTopic==='choice'||prev?.price?.kind==='table'||prev?.key==='raise')&&s.match(/\b(?:can|could|may|what if) i (?:just )?(?:make it|go to|put in a total of|take it to) (\d+)\b/)
 if(!implicit&&(!/\braise\b/.test(t)||!/\b(?:legal|minimum|min|maximum|max|smallest|biggest|allowed|valid|limit|raise by)\b/.test(t))||
  /\b(?:someone|anyone|another|they|opponent|rival|she|he|maya|theo|jules|nico|ivy|after|if i call|later|first|before|yesterday|last|should|called|had i)\b/.test(t))return
 const {min,max,current,canRaise}=v
 const move=current?'raise':'bet'
 if(!canRaise)return {key:'raise',text:'You cannot '+move+' here. A raise requires chips beyond the call, a rival who can still respond and a turn open to raising.'}
 const named=implicit||s.match(/\braise (?:to |by )?(\d+)\b/)||s.match(/\b(\d+)(?: chips?)? (?:not )?(?:a |an )?(?:legal |valid |allowed )?raise\b/)
 if(/\b\d+\.\d+\b|-\s*\d/.test(f.raw))return ask('Raises use whole chips. What total would you like to check?','raise')
 const by=/\braise by\b/.test(s)
 const target=named?Number(named[1])+(by?current:0):null
 if(named&&!amount(target))return ask('Which total did you want to check?','raise')
 const verdict=target==null?'':target<min||target>max?'You cannot '+move+' to '+target+'. ':'A total of '+target+' is legal here. '
 const rule=min===max?'The only available total is '+min+', all-in.':
  current?'The minimum raise is to '+min+'. Add the last full increase of '+(min-current)+' to the current bet of '+current+'. The maximum is '+max+'.':
  'You can open the betting for '+min+' to '+max+' chips.'
 const validTarget=target!=null&&target>=min&&target<=max?target:min
 return {key:'raise',text:verdict+rule+' To reach '+validTarget+', add '+(validTarget-v.players[0].bet)+' chips.'}
}

// A spoken quote can specify just a call, then a later question can supply
// a total bet and a blind. Neither supplies a pot or a live seat identity.
// Each round has its own contributions, even if the same players continue.
function spokenBet({v,prev,f},s){
 const prior=prev?.price
 const active=prior?.kind==='example'&&verifyPrice(prior,v)?prior.ledger:null
 const quote=s.match(/\b(\d+)(?: chips?)? (?:more )?to (?:me|you)\b/)
 const raised=/\b(?:made it|makes it|raised to|raises to) (?:a total of )?\d+\b/.test(s)
 const open=/\b(?:(?:nobody|no 1|no player) (?:has |had |has yet )?(?:bet|betted|put in|put money in)|no bets?(?: yet)?|hasnt been a bet|checked (?:to|around to) me)\b/.test(s)
 const nextRound=/\b(?:flop|turn card|river|(?:next|new) (?:street|round)|(?:first )?3 (?:shared |community )?cards)\b/.test(s)
 const tap=s.match(/\b(?:tap(?:ped)? (?:on )?(?:the )?table|check(?:ed)?)\b.*?\b(?:then|next|after|later|and|but)\b.*?\b(?:puts? in|bets?|betted|bets? out|opens? (?:for|with)) (\d+)\b/)
 const check=active&&/\b(?:can|could|may|what if|would) i (?:just )?(?:check|tap (?:the )?table)\b/.test(s)&&!/\b(?:live|actual|real|button|check (?:again|that|the result))\b/.test(s)
 const change=active&&/\b(?:sorry|oops|actually|meant|change|update|correct|correction|instead|should have said)\b/.test(s)&&/\b(?:put|match|paid|posted|already)\b/.test(s)
 const separate=/\b(?:another|different|other|separate) (?:game|table|hand|example|scenario|round)\b/.test(s)
 const quoted=!nextRound&&/\b(?:suppose|imagine|pretend|say|facing|another hand|another game|this street|this round)\b/.test(s)&&slots(s).target!=null&&slots(s).paid!=null&&!/\b(?:odds|percent|equity|pot|chance)\b/.test(s)
 if(!quote&&!raised&&!(open&&nextRound)&&!tap&&!check&&!change&&!separate&&!quoted)return
 if(/\b\d+\.\d+\b|-\s*\d/.test(f.raw))return ask('Can we use whole, non-negative chip amounts?')
 const parts=slots(s)
 const make=(values,focus='call')=>{
  const ledger=example(values,change?prior:null)
  if(ledger?.text)return ledger
  return plan({kind:'example',ledger,focus,depth:0},v)
 }
 if((change||quoted||separate)&&!quote&&!raised&&!tap&&!(open&&nextRound)){
  if(parts.paid!=null||parts.target!=null){
   if(parts.paid==null&&!change&&parts.call==null&&separate)return ask('How much did you already put in this round? The call depends on that contribution.')
   return make(parts)
  }
  if(separate&&/\b(?:already|threw in|put in|contribution)\b/.test(s))return ask('What amount have you already paid this round? I need that and the highest bet to find your call.')
 }
 if((tap||open&&nextRound)&&active?.call>0&&active.stack===active.call&&/\b(?:pay|paid|called|call|all in)\b/.test(s))
  return {key:'call',text:'That call uses your last '+active.call+' chips. You’re all-in, so you stay in the hand without making any more betting decisions.'}
 if(tap){
  if(active?.call&&!nextRound&&!open)return {...ask('You still owe '+active.call+' in that round, so you can’t check. Are we starting a new round?'),price:prior}
  const n=Number(tap[1])
  if(!amount(n)||!n)return ask('How many whole chips did the other player bet?')
  const reply=make({target:n,paid:0})
  reply.text='Tapping the table when it’s your turn and you owe nothing means check. If the next player bets '+n+' and nobody raises, you face a new choice when it comes back to you. Call '+n+' to stay (or go all-in for less if short), raise if allowed, or fold. Checking earlier didn’t cover that bet.'
  return reply
 }
 if(open&&nextRound){
  const reply=make({target:0,paid:0},'check')
  const flop=/\b(?:flop|3 (?:shared |community )?cards)\b/.test(s)
  reply.text=(flop?'Those first three shared cards are the flop. ':'')+'A new betting round starts from zero. The earlier chips stay in the pot. If nobody has bet and it’s your turn, you can check for free or open the betting with a bet.'
  return reply
 }
 if(raised&&parts.paid!=null&&parts.target!=null&&!/\b(?:pot odds|break even|percentage|how often)\b/.test(s)){
  const reply=make(parts)
  if(reply.price?.ledger.call&&parts.stack==null)reply.text+=' That assumes you have enough chips left.'
  return reply
 }
 if(quote){
  const n=Number(quote[1])
  if(!amount(n)||!n)return ask('How many chips does the dealer say it costs to call?')
  const reply=make({call:n})
  reply.text='“'+n+' to you” usually means '+n+' more chips to call. It tells you what’s due now. It doesn’t tell you what you already paid. Ask “Is that '+n+' more or '+n+' total?” if you’re unsure.'
  return reply
 }
 if(check&&active.call!=null&&!/\d/.test(s)){
  const reply=plan({focus:'check',depth:0,kind:'example',ledger:active},v)
  if(!reply.price)return
  reply.text=active.call?'You can’t check while you owe chips. '+match(active)+' Call to stay in, fold, or raise if allowed.':'Yes. You have nothing left to match, so checking keeps you in for free. If somebody bets later, you may still face a decision.'
  return reply
 }
}

// A quoted bet is independent of the current table. Keep its posted
// amount and the new target together. Neither implies a pot or a stack.
function quotePrice(s,prev,v,raw){
 const old=prev?.price
 const active=old?.kind==='example'&&verifyPrice(old,v)&&prev.quotedBlind===true
 const quote=s.match(/\b(?:make|made|makes) it (\d+)\b|\brais(?:e[sd]?|ing) (to|by) (\d+)\b/)
 const over=s.match(/\b(?:over|on top of) (?:the |a |an )?(\d+)(?: chips?)?(?: (?:big )?blind)?\b/)
 const blind=/\b(?:big )?blind\b/.test(s)
 if((!active&&(!quote||!over||!blind))||active&&!quote&&!blind&&!/\b(?:caller|how much more|to call|gap|difference)\b/.test(s))return
 if(/\b(?:my table|actual|live|real|maya|theo|jules|nico|ivy|suppose i|if i raise|i raised|i raise)\b/.test(s))return
 if(/\b\d+\.\d+\b|-\s*\d/.test(raw))return ask('How many whole chips is the bet?')
 if(blind&&/\bfold\w*\b/.test(s))return {key:'call',text:'Yes. A posted blind stays in the pot after a fold. It was already committed.'}
 const paid=over?Number(over[1]):old.ledger.paid
 const value=quote?Number(quote[1]||quote[3]):null
 const target=quote?quote[2]==='by'?paid+value:value:old.ledger.target
 if(!amount(paid)||!amount(target)||target<paid)return ask('What is the total bet to match, including the blind?')
 const ledger=example({paid,target})
 if(!ledger||ledger.text)return ledger
 const by=quote?.[2]==='by'
 const message=quote?(by?'Raising by '+value+' adds that much to '+paid+', making the total '+target+'. ':'“Make it '+target+'” means '+target+' in total. '):''
 return {key:'call',quotedBlind:true,price:{kind:'example',ledger,focus:'call',depth:0},text:message+'The blind of '+paid+' already counts. With enough chips left, the big blind would add '+ledger.call+' to call ('+target+' − '+paid+' = '+ledger.call+').'}
}

// Compute pot eligibility with the engine, without dealing or evaluating a
// single card. A unique unmatched top contribution is returned first.
function allInPots(s,prev,raw){
 const amounts=s.match(/\ball in (?:for |with |at |of )?((?:\d+(?: chips?)? (?:and )?){1,5}\d+)\b/)
 const related=/\b(?:side pot|main pot|short(?:er)? stack|only had|all in|eligible|win (?:it )?all)\b/.test(s)
 if(!amounts&&(!related||!Array.isArray(prev?.allInAmounts)))return
 if(/\b(?:real|actual|live|table now)\b/.test(s))return
 if(/\b\d+\.\d+\b|-\s*\d/.test(raw))return ask('Please use positive whole-chip amounts for the all-ins.')
 const totals=amounts?amounts[1].match(/\d+/g).map(Number):prev.allInAmounts.slice()
 const count=amounts&&s.match(/\b(\d+) players?\b/)
 if(totals.length<2||totals.length>6||!totals.every(n=>amount(n)&&n>0)||!amount(sum(totals))||count&&Number(count[1])!==totals.length)
  return ask('How much did each player put in, including any earlier payments?')
 const caps=totals.slice().sort((a,b)=>a-b),largest=caps.at(-1),matched=caps.at(-2)
 const players=totals.map(total=>({total:Math.min(total,matched),folded:false}))
 const pots=potSlices(players)
 const [main,...sides]=pots
 const short=caps[0],all=sum(pots.map(p=>p.amount))
 const title=largest>matched?'The unmatched '+(largest-matched)+' goes back. ':''
 const layers='The main pot is '+main.amount+' ('+totals.length+' × '+short+'). '+(sides.length?sides.map((pot,i)=>
   'Side pot'+(sides.length>1?' '+(i+1):'')+' is '+pot.amount+', contested by the '+pot.eligible.length+' players who covered that level.').join(' '):'There is no side pot.')
 const clarity=sides.length&&/\b(?:can|win all|wins|only had|short stack|eligible)\b/.test(s)?
  (/\b(?:who|which) (?:wins?|takes?|gets?|collects?)\b/.test(s)?'The best eligible hand wins each pot separately. ':'No. ')+'The shortest stack contributed '+short+' and can win only the main pot of '+main.amount+' out of '+all+'. ':''
 return {key:'pot',allInAmounts:totals,text:clarity+'Assuming no other contributions, here’s how the chips split. '+title+layers}
}

// Only a directly identified live amount or named branch outranks a
// vocabulary match. A chip question can mention the visible flop without
// turning those cards into a brand new hand.
export function specificPrice(ctx){
 const {v,f,t,prev}=ctx
 if(ctx.q||ctx.showdown||f.rejected||/\b(?:review|yesterday|last hand|replay|quiz|test me|practice|practise|give me a hand)\b/.test(t))return
 const s=numberText(f.raw)
 const previous=prev?.price
 if(!f.cards.length&&!f.hands.length){
  const outside=/\b(?:another|different|other|separate) (?:hand|game|round|table|example)\b/.test(s)
  if(/\b(?:he|she|him|her|his|their|someone|friend|mate)\b/.test(s)&&/\b(?:called|paid|raised|put in)\b/.test(s)&&
    /\b(?:stack|left behind|chips left|remaining)\b/.test(s)&&!verifySeats(previous,v)&&!/[0-9]/.test(s))
   return ask('How many chips did that player have before the action, and how much did they put in? Their remaining stack is the difference.')
  if(outside&&/\b(?:raised|bets?|raised? to|paid|called|put in)\b/.test(s)&&
    /\b(?:match|pay|owe|call|price|cost|more)\b/.test(s)&&!/[0-9]/.test(s))
   return ask('What was the total bet to match, and how much had the caller already paid this round? Their own contribution reduces the call.')
 }
 const anonymous=previous?.kind==='example'&&verifyPrice(previous,v)
 const branch=verifySeats(previous,v)
 const live=fromTable(v)
 // A completed raise on this street sets the current price. Do not
 // simulate it a second time when the learner asks why the call costs less.
 const raised=s.match(/\b(maya|theo|jules|nico|ivy|she|he|they|someone) (?:just |already |has )*(?:raised(?: to)?|made it|bet) (\d+)\b/)
 if(live&&raised&&Number(raised[2])===live.target&&/\b(?:i (?:have to |need to |only |still )*(?:pay|owe|call|match|put)|my (?:price|call)|why (?:only |just )?\d+|how much (?:more )?(?:to call|do i))\b/.test(s)&&
    !/\b(?:what if|imagine|instead|suppose|example|previous|last hand|would|could)\b/.test(s)){
  const [seat]=v.roundActions?.findLast(([,a])=>a==='raise'||a==='bet')||[]
  const named=names.findIndex(n=>n.toLowerCase()===raised[1])
  if(seat>0&&(named<0||named===seat)&&live.bets[seat]===live.target){
   const answer=plan({kind:'table',ledger:live,focus:'call',depth:0},v)
   if(answer.price)return {...answer,text:names[seat]+' set the total at '+live.target+' this round. '+match(live)}
  }
 }
 const explicit=/\b(?:live|actual|real|for real|back to (?:the |my )?(?:table|game)|at (?:my|this|the) table right now)\b/.test(s)
 const mixed=(f.cards.length||f.hands.length||f.suits.length)&&/\b(?:price (?:of |for )?(?:a |the )?call|how much (?:to call|do i owe|more to call)|put in to match|cost (?:of |to )?(?:a |the )?call)\b/.test(s)
 const endExample=/\b(?:leave|drop|ignore|forget|skip|cancel|discard|exit|stop|dismiss|clear|quit) (?:all |this |that |the |our |my |the pretend |the hypothetical )*(?:example|scenario|assumption|hypothetical|pretend|branch|raise|changes|all that)\b/.test(s)
 const returnLive=(branch||anonymous)&&(endExample||/\b(?:return|go|back|switch|resume|show|restore)\b.*\b(?:live|actual|real|table|game)\b/.test(s))
 if(live&&(mixed||!f.cards.length&&!f.hands.length&&!f.suits.length&&
  (returnLive||explicit&&/\b(?:call|owe|pot|to match)\b/.test(s))&&!/\b(?:odds|raise to|why|betting round|should|advice|advisable)\b/.test(s))){
  const after=/\b(?:call|calling)\b/.test(s)&&/\b(?:would .*left|leave|left|behind|remain|after (?:i|my)|after calling|if i call)\b/.test(s)
  const answer=plan({kind:'table',ledger:live,focus:after?'after':'call',depth:0},v)
  return returnLive?{...answer,text:'Back at the live table. '+answer.text,tool:{type:'restore'}}:answer
 }
 if(f.cards.length||f.hands.length||f.suits.length||f.colors.length)return
 const quote=quotePrice(s,prev,v,f.raw)||allInPots(s,prev,f.raw)
 if(quote)return quote
 if(anonymous&&/\b(?:subtract|take away|minus|why does it count)\b/.test(s)&&previous.ledger.paid!=null&&previous.ledger.call!=null)
  return {key:'call',price:previous,text:'Your earlier chips this round already count. Paying the full bet again would make you pay those chips twice. '+match(previous.ledger)}
 if(anonymous&&previous.focus==='odds'&&/\b(?:guarantee\w*|certain|sure)\b/.test(s)&&/\bwin\b/.test(s))
  return {key:'odds',price:previous,text:'No. Pot odds describe the average share needed to break even, assuming betting ends here. They cannot guarantee a win on this hand.'}
 if(anonymous&&/\b(?:after|including) (?:this|that|my|a|the) call\b/.test(s)&&/\b(?:pot|middle)\b/.test(s)&&!/[0-9]/.test(s))
  return plan({...previous,focus:'after',depth:0},v)
 if(!live)return
 if(!branch&&!anonymous){
  const wasBlind=v.sbSeat===0||v.bbSeat===0
  if(wasBlind&&/\b(?:blind|sb|bb)\b/.test(s)&&/\b(?:cost|owe|price|more)\b/.test(s)&&
    /\b(?:stick around|stay in|continue|see the flop|keep playing|to call)\b/.test(s)&&
    !/\b(?:if|raise|other|he|she|jules|theo|maya|nico|ivy|they)\b/.test(s))
   return plan({kind:'table',ledger:live,focus:'call',depth:0},v)
  if(/\b(?:see the flop|stay in|call)\b/.test(s)&&/\b(?:players|people|others|opponents|bets|calls|piles)\b/.test(s)&&
    /\b(?:or|add up|combine|sum|twice|together)\b/.test(s)&&!v.board.length&&!/\b(?:raise|what if|which|odds|should)\b/.test(s)){
   const answer=plan({kind:'table',ledger:live,focus:'call',depth:0},v)
   return {...answer,text:'You match a single highest bet, even if several players have that much in. '+match(live)+' Someone could still raise before the flop if betting stays open.'}
  }
  if(v.board.length&&/\b(?:preflop|pre flop|before the flop|last street|last round|earlier round)\b/.test(s)&&
     /\b(?:paid|put in|contributed|posted|called|gave|added)\b/.test(s)&&
     /\b(?:call|more|owe|costs?|why|how come|match|subtract|toward)\b/.test(s)&&!/\b(?:my example|different game|another hand)\b/.test(s)){
   const answer=plan({kind:'table',ledger:live,focus:'call',depth:0},v)
   const earlier=live.totals[0]-live.paid
   return {...answer,text:'This is a new betting round. The '+earlier+' you paid on earlier streets stays in the pot and does not reduce this call. '+match(live)}
  }
  const proposed=s.match(/\b(?:take|go|bring|move|increase|push|bump) (?:the bet |this |it |that )?(?:up )?to (\d+)\b/)
  const legalSize=/\b(?:can i|could i|may i|allowed|legal|legally|valid|against the rules)\b/.test(s)
  const floor=/\b(?:lowest|least|smallest|minimum|cheapest)\b/.test(s)&&/\b(?:raise|open the betting)\b/.test(s)
  if((proposed&&legalSize||floor)&&! /\b(?:reraise|re raise|after i|suppose|what if|if i raise|instead|take (?:the |that )?minimum|may i call|another|opponent|maya|theo|jules|nico|ivy|he|she|they)\b/.test(s)){
   const target=proposed?.[1]||s.match(/\braise to (\d+)\b/)?.[1]
   const announced=target?'raise to '+target+' legal':'minimum raise'
   return consequence({...ctx,t:announced},announced)
  }
 }
 const post=/\b(?:who|whose|which player|where|how much|how many|what about|who was)\b/.test(s)&&
  /\b(?:(?:small|little|big) blind|dealer button|button here|dealer here)\b/.test(s)&&
  !/\b(?:call|what if|raise|owes?|need|how much more|folds?|the price|cards?|paid by|already|the post means|means?|exactly|to match)\b/.test(s)
 const slot=post?(/\b(?:small|little) blind\b/.test(s)?'sbSeat':/\bbig blind\b/.test(s)?'bbSeat':'dealer'):
  ['sbSeat','bbSeat','dealer'].includes(prev?.posting)&&/\b(?:how much|how many)\b.*\b(?:post|posted|pay|put)\b/.test(s)?prev.posting:null
 if(slot&&Number.isInteger(v[slot])&&v.players[v[slot]]){
  const i=v[slot],n=names[i]
  if(slot==='dealer')return {key:'position',posting:slot,text:n+(i?' has':' have')+' the dealer button this hand. It marks the dealer’s position and moves clockwise each hand.'}
  const blind=slot==='sbSeat'?'small':'big'
  const nominal=blind==='big'?v.bb:v.sb
  const posted=v.actions?.find(a=>a[0]===i&&a[1]===blind[0]+'b')?.[2]??(!v.board.length&&!v.players[i].acted?v.players[i].bet:null)
  return {key:'call',posting:slot,text:n+(posted!=null?' posted the '+blind+' blind of '+posted+' chips.':(i?' is':' are')+' the '+blind+' blind.'+(nominal?' Its usual size here is '+nominal+'.':''))+' Blinds are forced bets, so they count toward a call before the flop.'}
 }
 if(!anonymous&&!branch&&/\b(?:tap|knock on) (?:the )?table\b/.test(s)&&/\b(?:free|stay|facing|can|allowed)\b/.test(s)&&!/(?:then|after|if|gesture|rude)/.test(s))
  return {key:'call',text:live.call?'No. Tapping the table means check. You still face '+live.call+' to call, so checking isn’t available.':'Yes. Tapping the table means check. You already match the bet, so checking is free.'}
 if(!branch&&!anonymous&&v.board.length&&/\b(?:preflop|pre flop|earlier|last round|previous round|before the flop)\b/.test(s)&&
    /\b(?:count|credit|subtract|toward|deduct)\b/.test(s)&&/\b(?:call|match|bet)\b/.test(s)){
  const answer=plan({kind:'table',ledger:live,focus:'call',depth:0},v)
  return {...answer,text:'No. Earlier chips stay in the pot, but only your payments this round reduce this call. '+match(live)}
 }
 if(!branch&&!anonymous&&/\b(?:raise|bet)\b/.test(s)&&/\b(?:legal|minimum|smallest|valid|min|maximum)\b/.test(s)&&
  !/\b(?:if i (?:raise|take|call)|re raise|reraise|take|instead|after i|opponent|maya|theo|jules|nico|ivy|they|he|she)\b/.test(s)){
  const target=s.match(/\braise (?:to )?(\d+)\b/)
  if(!target||target&&/\b(?:can i|i can|i could|legal|allowed|valid)\b/.test(s)){
   const result=consequence({...ctx,t:t.replace(/\b(?:after|someone)\b/g,'')},s)
   if(result)return result
  }
 }
 const seated=seatQuestion(ctx,s)
 if(seated?.price?.kind==='seats'&&!seated.price.focus&&!branch&&
  seated.price.trail.length===1&&!seated.price.trail[0].moves.length&&
  seated.price.trail[0].left.every(n=>n==null)&&eq(seated.price.trail[0].paid,live.bets)){
  return plan({kind:'table',ledger:live,focus:'call',depth:0},v)
 }
 return seated
}
export function priceQuestion(ctx,checked=false){
 if(!checked){const early=specificPrice(ctx);if(early)return early}
 // A suspended named branch must not become an anonymous cost-of-call
 // example. Its ledger belongs to a particular player and action sequence.
 if(ctx.prev?.price?.kind==='seats'||ctx.turns?.some(x=>x.price?.kind==='seats')){
  const ordinary=x=>x?.price?.kind==='seats'?{...x,price:null}:x
  ctx={...ctx,prev:ordinary(ctx.prev),turns:(ctx.turns||[]).map(ordinary)}
 }
 const {f,t,v,q,showdown,prev,turns=[]}=ctx
 if(q||showdown||f.rejected||f.cards.length||f.hands.length||f.suits.length||f.colors.length)return
 if(/\b(?:rude|polite|etiquette|manners|courtesy|offensive|how to ask|allowed to ask)\b/.test(t))return
 const s=numberText(f.raw)
 const spoken=spokenBet(ctx,s)
 if(spoken)return spoken
 const meaning=consequence(ctx,s)
 if(meaning)return meaning
 if(/\b(?:practice|practise|review tomorrow|quiz|test me|yesterday|last hand|last decision|replay|recommend\w*|strategy|decision|did you tell|i won|i lost|have won|would have won|i called|i folded|i raised|bluff|share the pot|split|rake|side pot|what is a blind|ante|positions?|dealer|etiquette)\b/.test(t))return
 const earlier=prev?.price
 const active=verifyPrice(earlier,v)?earlier:null
 const goBack=back.test(t)&&(active?.kind==='example'||chips.test(t))
 // An isolated number in an existing card discussion belongs to that
 // discussion unless the learner names a monetary subject.
 if(!active&&(prev?.counts||prev?.visual||prev?.outcome||['counts','cards','illustration'].includes(prev?.scenarios?.active))&&
   !/\b(chips?|pot|call|paid|pay|owes?|cost|price|stack|bet|raise|blinds?|break even|committed|contribut\w*)\b/.test(t))return
 const numeric=/\d/.test(s)
 const subject=chips.test(t)||numeric&&/\b(?:where did|say|says|only|how do you get|how did you get|come from|how come|match|why not|what if i had put|in last round|last round|why is it|charge|highest bet|already bet|biggest bet|raise[sd]? to|bets?)\b/.test(s)||/\b(?:highest|biggest) bet\b/.test(s)
 // Separate the learner's estimate from the amount of the wager. A stated
 // probability is an assumption, never a poker-engine prediction.
 const fraction=(subject||active)&&/\b(?:win|winning|chance|odds|probability|worth|enough|rate|equity|likely|justify)\b/.test(s)&&
  (s.match(/\b(\d+) (?:in|out of) (\d+)\b/)||f.raw.match(/\b(\d+)\s*\/\s*(\d+)\b/))
 const oddsFollow=active?.focus==='odds'&&!/\b(?:blind|blinds|check|raise|whos|who|posted|stack|how much (?:to call|does it cost|do i owe|is left)|what if i call|at this table|my actual|real table|reset|restore|back to)\b/.test(t)&&(
  /\b(?:why|explain|including|include|count(?:ing)?|adding|added|divide|dividing|numerator|denominator|payback|recover|what about|total|worth|instead|same pot)\b/.test(t)||f.simpler||f.repeat)
 const needRate=!!fraction||(subject||active)&&/\b(?:percent(?:age)?|pct|equity|win rate|share|fraction)\b/.test(s)&&
  /\b(?:what|which|how|needed?|require\w*|enough|minimum|break even|to call|worth|justify|cover|threshold|should i call)\b/.test(s)&&
  !/\b(?:chance|predict|likelihood|probability)\b/.test(s)
 const odds=needRate||oddsFollow||/\b(?:pot odds|break even|required (?:share|equity)|what (?:share|percentage|percent)|how often (?:would |do |must |should )?i (?:need to |have to )?win)\b/.test(t)||!!active&&/\bwhat (?:are|about) (?:my |the )?odds\b/.test(t)&&!/\b(?:winning|win|lose|losing)\b/.test(t)
 const short=active&&s.match(/^(?:(?:its|just|only|it is|i paid|i think|the bet is|i have|i have paid) )?(\d+)(?: chips?)?$/)
 const missing=active?.kind==='example'&&(active.ledger.call===null||active.focus==='odds'&&active.ledger.pot===null)
 if(!subject&&!goBack&&!odds&&!(short&&missing)&&!(active&&(f.simpler||f.repeat||follow.test(t)||/\b(?:already|what if i had|put|the bet|the highest|the other|those numbers|target|that much|seems wrong|did you get|doesnt add up)\b/.test(t))))return
 if(/\b(?:outs|draw|improv\w*|what are my chances|beat|risk|how can i win|my hand|my cards|why would i|why should i|fold|when .*raise|how much can i raise|can i still raise|can i raise|after .*raise|raise later|call (?:versus|vs|and|or) check|check (?:versus|vs|and|or) call)\b/.test(t))return
 if(!needRate&&/\b(?:what should|should i)\b/.test(t))return
 // A percentage guess is evidence of a reasoning question, never a wager.
 const printedRate=/\b(\d+(?:\.\d+)?)\s*(?:[%％]|percent(?:age)?\b|pct\b)/i
 const quotedRate=f.raw.match(printedRate)
 const amounts=numberText(f.raw.replace(printedRate,' rate ')).replace(/\b\d+ (?:in|out of) \d+\b/g,' probability ')
 const parts=slots(amounts)
 if(odds&&parts.call==null){
  const pay=amounts.match(/\b(?:i (?:need to |must |have to )?pay|costs me|price to stay|to continue for|paying|owe) (\d+)\b/)
  if(pay)parts.call=Number(pay[1])
 }
 const past=/\b(?:earlier|last|previous|prior) (?:round|street)\b/.test(s)
 if(past)parts.paid=undefined
 if(short&&missing){
  const l=active.ledger
  const key=l.call!==null?'pot':l.target!==null?'paid':l.paid!==null?'target':'call'
  parts[key]=Number(short[1])
 }
 const includesCall=/\b(?:including (?:my |the )?(?:\d+ )?call|after (?:my |i |the )?(?:\d+ )?call|once i call|after i called)\b/.test(s)
 if(includesCall&&parts.pot!=null){
  if(parts.call==null)return ask('How many chips of that total are from your call?')
  parts.pot-=parts.call
 }
 if(/\b(?:before (?:the |their |his |her |a |they )?bet|(?:and |then )?(?:they|he|she) bets? \d+ (?:into|on top of))\b/.test(s)&&parts.pot!=null)
  return ask('What does the pot contain after the bet but before your call? Include all chips already in the middle.')
 const modified=/\b(if|instead|suppose|say|assume|imagine|pretend|make it|change|replace|example|scenario|were|what about|how about|i meant)\b/.test(s)
 const explicitTable=/\b(?:on (?:this|the) table|right now|here|button|say|says|screen|showing|display|why does|the game|actual|real)\b/.test(s)
 const prior=active||((goBack||/\b(?:previous|earlier) (?:pot|price|example)\b/.test(t))&&turns.findLast(x=>x.role==='assistant'&&verifyPrice(x.price,v))?.price)
 const depth=active?.depth??0
 const table=fromTable(v)
 let price=table?{kind:'table',ledger:table,focus:'call',depth:0}:null
 if(goBack&&/\bundo|reverse|revert\b/.test(t)){
  const priorTurn=turns.slice(0,-1).findLast(x=>x.role==='assistant'&&verifyPrice(x.price,v)&&!eq(x.price.ledger,active?.ledger))
  if(priorTurn)return plan(priorTurn.price,v)
 }else if(prior&&!explicitTable&&(!goBack||!table))price=prior
 const projected=/\b(?:after (?:i |my |the )?call|if i call|when i call|once i call|would i have left|would be left|what happens if i call|will (?:my |the )?(?:stack|pot) be|how much .*left|how much .*remain|what .*stack .*after)\b/.test(t)
 const namedQuote=parts.pot!=null&&parts.call!=null
 const provided=Object.values(parts).some(amount)
 const matching=price?.kind==='table'&&Object.entries(parts).every(([k,n])=>n==null||price.ledger[k]===n)
 const hypothetical=provided&&!matching&&!goBack&&(!price||!explicitTable&&(modified||price.kind==='example'||namedQuote&&(parts.pot!==table?.pot||parts.call!==table?.call)||
  parts.pot!=null&&table?.pot!==parts.pot&&!/\b(?:why|thought|sure|should|actually|wrong)\b/.test(s)||parts.target!=null&&parts.paid!=null||parts.stack!=null))
 const who=names.find((name,i)=>i&&s.split(' ').includes(name.toLowerCase()))
 const seat=who&&(subject||active)&&!hypothetical&&price?.kind==='table'
 const explained=active&&(f.simpler||follow.test(t)||/\b(?:sure|wrong|check again|recount|still|thought|really|disagree|doubt)\b/.test(t))
 if(!seat&&!hypothetical&&!goBack&&!odds&&!projected&&!explained&&!numeric&&!/\b(?:already|blind.*paid|paid.*blind|also calls?)\b/.test(t)&&(!why.test(t)||/\b(?:what is|what are|what does|what do|define|mean|difference between)\b/.test(t)&&!/\b(?:here|right now|button|this|my|match)\b/.test(t)))return
 if(v?.call!=null&&!table)return ask('I can’t verify this pot against the contributions. Can you check the table amounts?')
 if(!provided&&!price)return
 if(numeric&&/\b\d+\.\d+\b|-\s*\d/.test(f.raw.replace(printedRate,''))&&hypothetical)return ask('Can we use whole, non-negative chip amounts?')
 if(hypothetical){
  const startingPoint=active||modified?price:null
  const ledger=example(parts,startingPoint)
  if(ledger?.text)return active?{...ledger,price:active}:ledger
  price={kind:'example',ledger,focus:'call',depth:0}
 }else if(!price)return
 if(active&&!provided&&/\b(?:change|make it|what about|if (?:it|that) (?:was|were))\b/.test(t)&&numeric&&!goBack)
  return {...ask('Do you mean the pot total, the bet to match or the cost of calling?'),price:active}
 if(active&&/\b(?:other player|someone|another player|opponent|rival|they|he|she)\b.*\b(?:calls?|call too)\b/.test(t)&&!provided&&/\b(?:if|then|also|too)\b/.test(t)){
  return {...ask('A call adds chips to the pot and leaves the target the same. How much has that player already put in this round?'),price:active}
 }
 const checking=/\bcheck\b/.test(t)&&!/\bcheck (?:that|again|your)\b/.test(t)
 const sunk=past||/\b(?:sunk|invest\w*|already paid|committed|already put|past bet|earlier round|last round|previous round|last street)\b/.test(t)
 const sameTopic=active&&(explained||hypothetical&&active.focus==='odds')
 const opening=table?.blind&&price?.kind==='table'&&/\b(?:not even|yet|before|even seen|first cards|start|flop|automatic|forced)\b/.test(t)
 const focus=opening?'blind':seat?who:odds?'odds':projected?'after':sunk&&!hypothetical?'sunk':checking?'check':
  /\bblinds?\b/.test(t)?'blind':sameTopic?active.focus:/\bpot\b/.test(t)&&!/\bcall\b/.test(t)?'pot':'call'
 const rationale=oddsFollow&&!quotedRate&&!fraction&&!provided&&!projected&&!goBack
 const changedMind=rationale||active&&!seat&&!numeric&&(!hypothetical||eq(price.ledger,active.ledger))&&!goBack&&(!f.repeat||f.simpler)&&(explained||f.simpler)
 const reply=plan({...price,focus,depth:changedMind?(depth+1)%3:0},v)
 if((quotedRate||fraction)&&focus==='odds'&&reply.price&&price.ledger.call>0&&covered(price.ledger)>0){
  const rate=fraction?100*Number(fraction[1])/Number(fraction[2]):Number(quotedRate[1])
  if(!Number.isFinite(rate)||rate>100)return ask('A percentage runs from zero to one hundred. What share did you mean?','odds')
  const delta=rate*covered(price.ledger)-100*price.ledger.call
  const side=Math.abs(delta)<1e-8?'exactly at':Math.abs(delta)/covered(price.ledger)<0.05?'very close to':delta<0?'below':'above'
  reply.price.estimate=rate
  if(fraction){
   const l=price.ledger,total=covered(l),net=total*rate/100-l.call
   const average=Math.abs(net)<0.005?'under 0.01':Number(Math.abs(net).toFixed(2))
   const value=Math.abs(net)<1e-8?'break even':(net>0?'gain ':'lose ')+average+(average===1?' chip':' chips')+' on average per call'
   reply.text='Your estimate of '+fraction[1]+' in '+fraction[2]+' is about '+percent(rate,100)+'. That’s '+side+' the '+percent(l.call,total)+' needed to cover '+l.call+' out of '+total+'. If your estimate holds and there are no ties or later bets, you’d '+value+'.'
  }else reply.text+=' An average share of '+rate+'% is '+side+' that threshold.'
 }
 return reply
}
