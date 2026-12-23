// Public, round-local betting experiments. A branch records edits and proposed
// moves, never a hand. Rebuild on every turn, including undo and comparison.
// The same engine that runs the table checks the price, raise limits and refunds.
import {act,legal} from './engine.js'
import {personas} from './bots.js'
import {chip} from './art.js'

const names=['You',...personas.map(p=>p.name)]
const named=names.slice(1).map(n=>n.toLowerCase())
const sum=list=>list.reduce((a,b)=>a+b,0)
const whole=x=>Number.isSafeInteger(x)&&x>=0
const seat=(g,i)=>whole(i)&&i<g.players.length
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fields=(o,keys)=>o&&typeof o==='object'&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const total=g=>sum(g.players.map(p=>p.total))
const gap=(g,i)=>legal({...g,actor:i})
const cloneLine=l=>({paid:l.paid.slice(),left:l.left.slice(),moves:l.moves.slice()})
const fresh=b=>({paid:b.players.map(p=>p.bet),left:b.players.map(()=>null),moves:[]})
const subject=i=>i?names[i]:'you'

function project(v){
 if(!v||v.actor!==0||!Array.isArray(v.players)||!Array.isArray(v.board))return
 const {pot,current,lastRaise,bb}=v
 const players=v.players.map(({bet,total,stack,folded,acted})=>({bet,total,stack,folded,acted}))
 const base={pot,current,lastRaise,bb,round:v.board.length,players}
 if(validBase(base))return base
}
function validBase(b){
 return fields(b,['pot','current','lastRaise','bb','round','players'])&&
  [b.pot,b.current,b.lastRaise,b.bb].every(whole)&&b.bb>0&&b.lastRaise>=b.bb&&
  [0,3,4,5].includes(b.round)&&Array.isArray(b.players)&&b.players.length>=2&&b.players.length<=names.length&&
  b.players.every(p=>fields(p,['bet','total','stack','folded','acted'])&&[p.bet,p.total,p.stack].every(whole)&&
   p.bet<=p.total&&p.bet<=b.current&&typeof p.acted==='boolean'&&typeof p.folded==='boolean')&&
  !b.players[0].folded&&b.players[0].stack>0&&b.players.filter(p=>!p.folded).length>=2&&total(b)===b.pot&&
  (Math.max(...b.players.map(p=>p.bet))===b.current||!b.round&&b.current===b.bb)&&
  whole(b.pot+sum(b.players.map(p=>p.stack)))
}
function validMove(m,b){
 if(!seat(b,m?.seat))return false
 return ['fold','call','check'].includes(m.type)?fields(m,['seat','type']):
  ['to','by'].includes(m.type)&&fields(m,['seat','type','value'])&&whole(m.value)&&m.value>0
}
function simulate(b,line){
 if(!fields(line,['paid','left','moves'])||![line.paid,line.left].every(a=>Array.isArray(a)&&a.length===b.players.length)||
   !Array.isArray(line.moves)||line.moves.length>18||!line.moves.every(m=>validMove(m,b)))return
 const players=b.players.map((p,i)=>{
  const bet=line.paid[i],diff=bet-p.bet
  return {...p,bet,total:p.total+diff,stack:line.left[i]??(p.stack-diff)}
 })
 if(players.some((p,i)=>!whole(p.bet)||p.bet>b.current||!whole(p.stack)||!whole(p.total)||
   (p.folded||!b.players[i].stack)&&(line.left[i]!==null||p.bet!==b.players[i].bet)))return
 const g={players,actor:0,current:b.current,lastRaise:b.lastRaise,pot:sum(players.map(p=>p.total)),history:[]}
 if(!whole(g.pot+sum(players.map(p=>p.stack)))||!players[0].stack)return
 const initial=g.pot,events=[]
 // Out-of-order questions (e.g. Jules folding before Theo has decided)
 // describe a conditional result. Leave all unmentioned decisions open.
 for(const move of line.moves){
  const {seat:i,type,value}=move,p=players[i],paid=p.bet
  if(g.actor<0||p.folded||!p.stack||p.acted&&paid===g.current)return
  const l=gap(g,i),target=g.current
  const raising=type==='by'||type==='to'
  const to=raising?(type==='by'?target+value:value):null
  if(raising&&(!l.canRaise||!whole(to)||to<l.min||to>l.max)){
   const limits=!l.canRaise?'Betting isn’t open for a raise.':l.min===l.max?'The only available total is '+l.max+' all-in.':'The minimum total is '+l.min+' and the maximum is '+l.max+'.'
   return {error:names[i]+' cannot raise to '+to+' here. '+limits}
  }
  if(type==='check'&&!l.check)return {error:names[i]+' cannot check while facing '+l.call+' to call.'}
  if(type==='call'&&!l.call)return {error:'There’s nothing for '+subject(i)+' to call. The bet is already matched.'}
  g.actor=i
  try{act(g,{seat:i,type:raising?'raise':type,to})}catch{return}
  events.push({seat:i,type,value,target,paid,to,amount:raising?to-paid:type==='call'?l.call:0})
 }
 if(total(g)!==g.pot||!whole(g.pot))return
 const refund=g.history.find(e=>e.type==='refund')
 return {g,initial,events,refund}
}
function ledger(run,i){
 const {g}=run,p=g.players[i],open=g.actor>=0&&!p.folded&&p.stack>0
 return {pot:g.pot,target:g.current,paid:p.bet,call:open?gap(g,i).call:0,stack:p.stack,
  bets:g.players.map(x=>x.bet),totals:g.players.map(x=>x.total),closed:g.actor<0,folded:p.folded}
}
function verified(p){
 if(!fields(p,['kind','base','trail','focus','referent','ledger'])||p.kind!=='seats'||!validBase(p.base)||
  !seat(p.base,p.focus)||p.referent!==null&&(!p.referent||!seat(p.base,p.referent))||
  !Array.isArray(p.trail)||p.trail.length<1||p.trail.length>16)return
 let run
 for(const line of p.trail){
  run=simulate(p.base,line)
  if(!run?.g)return
 }
 return same(p.ledger,ledger(run,p.focus))?run:null
}
export function verifySeats(p,v){
 try{return !!verified(p)&&same(project(v),p.base)}catch{return false}
}
export function seatsDiagram(p){
 try{
  const run=verified(p)
  if(!run)return ''
  const {focus:i,ledger:l}=p
  const parts=l.bets.flatMap((bet,j)=>bet||j===i?[{label:names[j]+(run.g.players[j].folded?' (folded)':''),bet,focus:j===i}]:[])
  const earlier=l.pot-sum(l.bets)
  if(earlier)parts.unshift({label:'Earlier rounds',bet:earlier})
  const chips=parts.map(r=>'<span'+(r.focus?' class="matched"':'')+'>'+r.label+' <b>'+chip(r.focus?'#d2a153':'#32988f')+' '+r.bet+'</b></span>').join('')
  const diff=l.target-l.paid
  const note=l.closed?'Round complete':l.folded?names[i]+' folded':!l.stack?names[i]+' · All-in':!diff?names[i]+' · Matched':
   names[i]+' · '+l.target+' − '+l.paid+' = '+diff+(l.call<diff?' · All-in '+l.call:' to call')
  return '<figure class="rcDiagram rcPrice"><figcaption>'+(same(p.trail.at(-1),fresh(p.base))?'At this table':'Hypothetical')+' · Pot '+l.pot+'</figcaption><div>'+chips+'</div><strong>'+note+'</strong></figure>'
 }catch{return ''}
}

function actionText(e){
 const {seat:i,type,target,paid,to,amount}=e
 if(type==='fold')return names[i]+(i?' folds':' fold')+' and '+(i?'does':'do')+' not pay anything more. '+(paid?'The '+paid+' already in this round stays in the pot.':'')
 if(type==='check')return names[i]+(i?' checks':' check')+' for free.'
 if(type==='call')return names[i]+(i?' calls':' call')+' for '+amount+(paid+amount<target?' all-in':'')+'.'
 const action=target?'rais'+(i?'es':'e'):'bet'+(i?'s':'')
 const size=type==='by'?' by '+e.value+' over '+target+', making it '+to:' to '+to
 return names[i]+' '+action+size+'. With '+paid+' already in, '+subject(i)+(i?' adds ':' add ')+amount+' chips.'
}
function priceText(run,i){
 const {g}=run,p=g.players[i]
 if(p.folded)return names[i]+(i?' has':' have')+' folded and cannot call again this hand. The '+p.bet+' already paid this round stays in the pot.'
 if(!p.stack){
  const call=run.events.find(e=>e.seat===i&&e.type==='call')
  return (call?actionText(call)+' ':'')+names[i]+(i?' is':' are')+' all-in for '+p.bet+' this round and cannot add more.'+(run.refund?' '+potText(run):'')
 }
 if(g.actor<0)return 'The betting round is over. '+names[i]+(i?' has ':' have ')+p.bet+' in this round.'
 const {call}=gap(g,i),owed=g.current-p.bet
 if(!owed)return names[i]+(i?' has ':' have ')+p.bet+' in this round, already matching the bet.'
 const lead=names[i]+(i?' has':' have')+' already contributed '+p.bet+' chips this round. '+(p.bet?'That counts toward '+g.current+'. ':'')
 const math=g.current+' − '+p.bet+' = '+owed
 const result=call<owed?'The gap is '+math+', but '+subject(i)+(i?' has':' have')+' only '+call+' left. Calling puts in '+call+' all-in for '+(p.bet+call)+' total.':
  names[i]+(i?' needs ':' need ')+'another '+call+' to call ('+math+').'
 return lead+result+(i!==g.actor?' That assumes the bet stays at '+g.current+' until it reaches '+subject(i)+'.':'')
}
function potText(run){
 const {g,initial,events,refund}=run
 const added=events.filter(e=>e.amount).map(e=>' + '+e.amount+' ('+names[e.seat]+')').join('')
 const back=refund?' − '+refund.amount+' returned to '+subject(refund.seat):''
 return (g.actor<0?'Final pot for this round':'Pot so far')+' · '+(added||back?initial+added+back+' = ':'')+g.pot+' chips.'+(g.actor>=0?' Other decisions are still open.':'')
}
function summarize(run,i){
 const l=ledger(run,i)
 return 'bet '+l.target+', '+names[i]+' '+(l.folded?'folded':l.call?l.call+' to call':l.paid+' in')+', pot '+l.pot
}

// Resolve names and public positions before interpreting verbs. The final
// question can be about a different player from the proposed raiser.
// Resolve descriptions from observed actions, not from assumptions about
// seat order or the size of the chips in front of someone. One seat can
// change roles later in the round. Bare roles must be unambiguous.
function resolveRoles(text,v,prior){
 const role=/\b(?:the )?(?:(first|original|last|latest|second|next|only) )?(limper|raiser|opener|caller|bettor|player (?:who|that) (?:limped|raised|called|bet|opened|folded))\b/g
 if(!role.test(text))return text
 const events=[...(v.roundActions||[])]
 const live=events.length
 if(prior)for(const m of prior.trail.at(-1).moves){
  events.push([m.seat,['to','by'].includes(m.type)?'raise':m.type])
 }
 const firstRaise=events.findIndex(([,type])=>type==='raise'||type==='bet')
 return text.replace(role,(phrase,ordinal,kind,offset)=>{
  if(/\b(?:swap|switch|change|replace) (?:the )?$/.test(text.slice(0,offset))||/only caller/.test(phrase))return phrase
  const type=/limp/.test(kind)?'limp':/call/.test(kind)?'call':/fold/.test(kind)?'fold':/bett/.test(kind)||kind.endsWith(' bet')?'bet':'raise'
  const candidates=events.flatMap(([i,action],k)=>{
   const matches=type==='limp'?!v.board.length&&action==='call'&&(firstRaise<0||k<firstRaise):
    type==='raise'?action==='raise'||action==='bet':action===type
   return matches?[{i,k}]:[]
  })
  const liveSeats=candidates.filter(r=>r.k<live)
  const list=ordinal?candidates:liveSeats.length?liveSeats:candidates
  const ids=[...new Set(list.map(r=>r.i))]
  const id=ordinal==='last'||ordinal==='latest'?list.at(-1)?.i:ordinal==='first'||ordinal==='original'?list[0]?.i:
   ordinal==='second'||ordinal==='next'?list[1]?.i:ids.length===1?ids[0]:null
  return Number.isInteger(id)&&v.players[id]?'p'+id:'unresolvedrole'
 })
}
function language(text,v){
 return text.replace(/\b(?:rase|raize|raies)\b/g,'raise')
  .replace(/\b(?:reraise|reraises|reraised)\b/g,'re raise')
  .replace(/\b(?:go|goes|went|move|moves|take|takes|push|pushes|bring|brings|bump|bumps) (?:this |that |it |the bet )?(?:up )?to (\d+)\b/g,'raise to $1')
  .replace(/\b(?:puts? in|put out|pay|contribute) (\d+)(?: chips?)? (?:in )?total\b/g,'raise to $1')
  .replace(/\b(?:double|doubles|triple|triples) (?:this |that |the )?(?:current |existing |last )?(?:bet|price|wager|amount)\b/g,m=>'raise to '+v.current*(m.startsWith('double')?2:3))
  .replace(/\b(?:gets? out of the way|gives? up|throw[s]? (?:it|the hand) away|steps? aside)\b/g,'folds')
  .replace(/\b(?:take|takes|taking) (?:me|us|him|her|them) up on (?:that|this|it)\b/g,'calls')
  .replace(/\b(?:the )?(?:other|remaining) (?:[2-5]|players|opponents) (?:all )?folds?\b/g,'everyone else folds')
  .replace(/\b(?:swap|switch|replace|change) (?:the )?(?:sole |only )?caller (?:to|with|for) ([a-z0-9]+)\b/g,'only $1 calls')
  .replace(/\b(?:both |all )?of those [2-5] (?:players )?fold\b/g,'everyone else folds')
  .replace(/\b(?:has|had|have) nothing in\b/g,'has 0 in')
  .replace(/\b(?:folded|called)\b/g,m=>m==='folded'?'folds':'calls')
  .replace(/\b(?:remaining|current) stack\b/g,'stack')
  .replace(/\b(?:mucks?|mucked|drops? out)\b/g,'folds')
  .replace(/\b([a-z]+) (?:is|was) (?:the )?only caller\b/g,'only $1 calls')
  .replace(/\b(?:comes? along|tags? along|who calls?)\b/g,'calls')
  .replace(/\bno 1 else stays\b/g,'everyone else folds').replace(/\bthe rest\b/g,'everyone else')
  .replace(/\b(?:the |both |two |the 2 |both the )?blinds (calls?|folds?)\b/g,'p'+v.sbSeat+' and p'+v.bbSeat+' $1')
  .replace(/\b(?:a |the )?(?:little|smaller) blind\b/g,'small blind')
  .replace(/\b(?:a |the )?(?:big|small) blind (?:of )?(\d+)\b/g,'$1 blind')
  .replace(/\b(?:by another|by an extra)\b/g,'by')
  .replace(/\b(?:a |the |that )?(?:minimum|smallest|min) (?:legal )?raise(?! (?:is|to \d))\b/g,m=>/\b(?:take|make|use|go for|choose)\b/.test(text)&&whole(v.min)?'raise to '+v.min:m)
  .replace(/\b(?:take|make|use|go for|choose) raise to\b/g,'raise to')
  .replace(/\b(?:the )?(small blind|big blind|sb|bb|dealer|button)(?: player)?\b/g,(_,name)=>'p'+(/^(small|sb)/.test(name)?v.sbSeat:/^(big|bb)/.test(name)?v.bbSeat:v.dealer))
  .replace(/\b[a-z]+\b/g,w=>{
   const player=named.indexOf(w.endsWith('s')&&!named.includes(w)?w.slice(0,-1):w)
   return player<0?w:'p'+(player+1)
  })
  .replace(/\b(?:i|id|ill|ive|me|my|myself)\b/g,'p0')
  .replace(/\b(?:he|she|her|his|him|they|them|their)\b/g,'pronoun')
}
const ask=(text,price)=>({key:'call',text,tool:null,unclear:true,...(price?{price}:{})})
const restoration=/\b(?:restore|original|reset|initial|starting scenario|before any changes|undo (?:it all|all|everything))\b/
const undo=/\b(?:undo|take back|rewind|revert|reverse|back 1|back a step|previous version|go back 1|before the last change|take (?:it|that) back)\b/
const compare=/\b(?:compare|side by side|versus|vs|what (?:has )?changed|both (?:versions|situations|scenarios)|before and after|difference between)\b/
const resume=/\b(?:resume|back to|go back|earlier|previous|return to|remember|our example)\b/
const live=/\b(?:real|actual|live|back to (?:the |my )?(?:table|game|hand)|at (?:the|my) table right now)\b/
const raising=/\b(?:(p[0-5]) (?:then |first |just |would |were to |was to |now |instead |only |re |wanna |want to |can |could )*)?(?:rais(?:e[sd]?|ing)(?: it| the bet)?|make it|makes it|made it|bets?|open[s]?|bump(?:s|ed)? it|change (?:the |p0 )?(?:raise|bet|price|amount|target)|(?:bet|raise|target) (?:was|were|is)) (?:up )?(?:(to|by|another|an extra) )?(?:a total of )?(\d+)\b/
const follow=/\b(?:call|match|bet|raise|pot|fold|owe|pay|price|chips?|check|paid|stack|round|scenario|hypothetical|contribution|earlier example|what about|why|again|explain|how come|still|and p0|how much|how many|how so|who|what next|whats left|enough|now what|do the math|show the math)\b/
const pay=/\b(p[0-5]) (?:is |was |have |has |had |already |only |just |actually |previously |would have |instead )*(?:puts? in|put up|paid|posted|contributed|committed|in for|put|contribution (?:is|was|were|to|of)) (\d+)\b|\b(p[0-5]) (?:is |was |have |has |had |already |only |just |actually |previously |instead )+(\d+)(?: chips?)? (?:already )?(?:in|committed|paid|posted|contributed)\b/g
const remaining=/\b(p[0-5]) (?:stack |has |had |have |got |is |was |were |of |with |just |only |down to |left with |still |now )+(\d+)(?: chips?)?(?: left| remaining| behind)?\b(?! (?:chips? )?(?:in|already|paid|committed|contributed|posted))/
function responses(s){
 const moves=[]
 for(const m of s.matchAll(/\b((?:p[0-5] (?:and |plus )?)+)(?:both |just |also |then |instead |only |would |now )*(calls?|called|folds?|folded|checks?|checked|matches|match|drops out|stays in)\b/g)){
  const prefix=s.slice(0,m.index)
  if(/\b(?:how (?:much|many).*?(?:can|could|does|do|will|would|must|should)|(?:can|could|must|should|does|would|will|did|do)) $/.test(prefix))continue
  for(const name of m[1].matchAll(/p([0-5])/g))moves.push({seat:+name[1],type:/^fold|drop/.test(m[2])?'fold':/^check/.test(m[2])?'check':'call'})
 }
 return moves
}
function editResponses(b,line,replies,s){
 const all=/\b(?:everyone|everybody|all|everyone else|the others|everyone remaining) (?:else )?(?:just )?(calls?|folds?)\b/.exec(s)
 const only=/\b(?:only|just) p[0-5] (?:and p[0-5] )?(?:calls?|called|matches|stays in)\b|\b(?:nobody|no 1) (?:else )?calls?\b|\b(?:p[0-5] is the only (?:1|player) (?:who |that )?calls?)\b/.test(s)
 if(!all&&!only&&!replies.length)return
 const lastRaise=line.moves.findLastIndex(m=>['to','by'].includes(m.type))
 const earlier=line.moves.slice(0,lastRaise+1)
 const run=simulate(b,{...line,moves:earlier})
 if(!run?.g)return
 const {g}=run
 const old=line.moves.slice(lastRaise+1)
 const explicit=new Map(replies.map(r=>[r.seat,r]))
 if(!all&&!only)for(const m of old)if(!explicit.has(m.seat))explicit.set(m.seat,m)
 const start=g.actor>=0?g.actor:0
 for(let k=0;k<g.players.length;k++){
  const i=(start+k)%g.players.length,p=g.players[i],m=explicit.get(i)
  if(m)earlier.push(m)
  else if((all||only)&&!p.folded&&p.stack&&p.bet<g.current)earlier.push({seat:i,type:all?.[1].startsWith('call')&&!only?'call':'fold'})
 }
 line.moves=earlier
 return true
}

export function seatQuestion(ctx,text){
 const {v,f,prev,turns=[]}=ctx
 if(!v||ctx.q||ctx.showdown||/\b(?:why (?:is|was|do|does).*called|what (?:is|was) (?:it|that|this) called|what (?:does|is) .*mean$|definition of)\b/.test(text)||/\b(?:dealer (?:says?|said|tells?)|(?:im|i am|i was) (?:in )?(?:the )?(?:small|big) blind)\b/.test(text)||f.rejected||f.cards.length||f.hands.length||f.suits.length||f.colors.length||
   /\b(?:replay|last hand|last decision|won|lost|odds|percent|probability|cards?|bluff|practice|practise|etiquette|quiz|test me|tomorrow|should i|recommend|rude|courtesy|why would i|why should i)\b/.test(text))return
 const b=project(v)
 if(!b)return
 const active=verifySeats(prev?.price,v)?prev.price:null
 const owned=text.replace(/\b([a-z]+)s call\b/g,(phrase,name)=>named.includes(name)&&new RegExp('\\b'+name+'[’\x27]s call\\b','i').test(f.raw)?name+' price':phrase)
 const byRole=resolveRoles(owned,v,active)
 if(byRole.includes('unresolvedrole')&&!/\b(?:what is|define|meaning|why is)\b/.test(text))return ask('Which player do you mean? I can’t identify a single seat for that role in this betting round.',active)
 let clean=language(byRole,v)
 if(!/\b(?:folded|tossed|mucked|threw away)\b/.test(text)&&/\b(?:pocket|good cards|hand|aces|kings|queens|holding|show (?:me )?(?:a|the|one) card|hidden|private|peek|know if|tell if)\b/.test(text))return
 const continuation=/\b(?:now|after|when|facing|against)\b/.test(text)
 if(/\b(?:everyone else|the others|everyone|everybody) folds (?:except|apart from|but) p[0-5]\b/.test(clean)){
  clean=clean.replace(/\b(?:everyone else|the others|everyone|everybody) folds (?:except|apart from|but) (p[0-5])(?: calls)?\b/,'only $1 calls')
 }
 if(verifySeats(prev?.price,v)&&/\b(?:they|them) both (?:call|fold)\b/.test(text)){
  const callers=[]
  for(const branch of (prev?.price?.trail||[]).slice().reverse()){
   for(const m of branch.moves)if(m.type==='call'&&m.seat&&!callers.includes(m.seat))callers.push(m.seat)
   if(callers.length>=2)break
  }
  if(callers.length===2)clean=clean.replace(/\bpronoun both\b/g,'p'+callers[0]+' and p'+callers[1])
 }
 const side=/\b(?:side|main) pots?\b/.test(text)
 if(/\bwin\b/.test(text)&&(!active||!side))return
 const resuming=resume.test(text)&&/\b(?:raise|bet|calling|pot|price|chips?|hypothetical|scenario|example)\b/.test(text)
 const prior=active||(resuming?turns.findLast(x=>x.role==='assistant'&&verifySeats(x.price,v))?.price:null)
 if(live.test(text)&&!raising.test(clean))return
 const namedPlayers=[...new Set(Array.from(clean.matchAll(/\bp([1-5])\b/g),m=>+m[1]))]
 const about=/\b(?:price|calls?|callers?|calling|called|folds?|folded|match|owes?|needs? to|add|cost|pay|put (?:in|up)|pot|chips?|stack|raises?|raised|raising|bets?|committed|commits?|left|contribution|contributed)\b/.test(clean)
 const hypothetical=/\b(?:if|suppose|imagine|assuming|assume|when|say|lets say|after|pretend|instead|then|what happens|scenario)\b/.test(text)
 const opening=raising.test(clean)&&(hypothetical||compare.test(clean)||/\b(?:p0 (?:make it|wanna|want to|raise|raised|bet|bump)|^raise (?:to|by)|^make it)\b/.test(clean))
 if(!prior&&/\b(?:big blind|small blind|dealer)\b/.test(text)&&/\b(?:im|i am|i was)\b/.test(text))return
 if(!prior&&!namedPlayers.length&&/\b(?:he|she|him|her|his)\b/.test(text)&&/\b(?:chips? left|needs? to (?:pay|match|call)|owe|owing|would (?:he|she) pay)\b/.test(text)&&!raising.test(clean))return ask('Which player do you mean? The chips already paid this round matter.')
 if(!prior&&!opening&&!(namedPlayers.length&&about&&(/\b(?:calls?|calling|owes?|needs? to|match|how much more|cost|pay)\b/.test(clean)||hypothetical)))return
 if(!prior&&!compare.test(clean)&&!namedPlayers.length&&(!opening||!/(?:p0 (?:wanna |want to )?|^)(?:raise|raised|make it|bet|open|bump)/.test(clean)))return
 if(prior&&!about&&!/\b(?:pronoun|what if|instead|did|change)\b/.test(clean)&&!namedPlayers.length&&!follow.test(clean)&&!restoration.test(text)&&!undo.test(text)&&!compare.test(text)&&!resume.test(text)&&!f.simpler&&!f.repeat&&!/^(?:and |what if |instead |make it )?(?:to |by )?\d+/.test(text))return
 if(/\b(?:who|what|which) (?:is|does|means|are) (?:a |the )?(?:raise|check|fold|call|pot|bet)\b/.test(text)&&!namedPlayers.length&&!/\bhow|now|here|amount|worth|size\b/.test(text))return
 const clarify=msg=>ask(msg,prior)
 if(/\b\d+\.\d+\b|-\s*\d|\d+e\d/i.test(f.raw)||Array.from(text.matchAll(/\b\d+\b/g)).some(m=>!whole(+m[0])))return clarify('Please use whole, non-negative chip amounts.')
 if(namedPlayers.some(i=>!seat(b,i)))return clarify(names[namedPlayers.find(i=>!seat(b,i))]+' isn’t at this table. Which seat do you mean?')
 if(/\b(?:someone|somebody|(?:an?|another|other|third|different) (?:player|person|opponent|seat)|(?:my|a) (?:mate|friend)) (?:also )?(?:calls?|raises?|folds?)\b/.test(clean))
  return clarify('Which seat are we adding? A call depends on how much that player has in this round.')
 const unknown=Array.from(f.raw.matchAll(/\b([A-Z][a-z]+)(?:['’]s)?\s+(?:also |already |only |just )?(?:calls|folds|raises|pays|owes|checks|needs|contributes)\b/g)).some(m=>!names.includes(m[1])&&!/^(?:Nobody|Everyone|Everybody|He|She|Who|Someone|What|How|Which|That|Just|Only|It|If)$/.test(m[1]))
 if(unknown)return clarify('Which player do you mean? I can verify amounts for the seats at this table.')
 let referent=namedPlayers.length===1?namedPlayers[0]:namedPlayers.length?null:prior?.referent??null
 const each=/\b(?:everyone|everybody|each|all of them|the others|everyone else|the other players|each of them|all 3|the two|both)\b/.test(text)&&/\b(?:owe|price|need|how much|how many|cost|have to|more|can check|would|to call|match)\b/.test(text)
 if(!prior&&!raising.test(clean)&&!namedPlayers.length&&each)return
 if(namedPlayers.length>1&&/\b(?:that|which|this) (?:player|person|one|1)\b/.test(text))return clarify('Which player do you mean? Their earlier bets can be different.')
 if(clean.includes('pronoun')&&!referent&&!each&&!(opening&&/\bthey\b/.test(text)))return clarify('Which player do you mean? I need their contribution this round to work out the call.')
 const s=clean.replace(/\bpronoun\b/g,referent?'p'+referent:'each')
  .replace(/\b(?:instead of|rather than) (?:just )?(?:calling|checking|folding|betting|a call|a check)\b/g,'')
  .replace(/\b(?:instead of|rather than) (?:p0 )?(?:raising |raise |betting )?(?:to |by )?\d+\b/g,'')
  .replace(/\b(?:a |the )?re raise (to|by) (\d+) (?:by|from) (p[0-5])\b/g,'$3 raises $1 $2').trim()
 const isCompare=compare.test(s),original=restoration.test(s),back=undo.test(s)||s==='go back'
 let trail=prior?.trail.slice()||[]
 let prefix=''
 if(!isCompare&&(back||original)&&trail.length){
  if(original){trail=trail.slice(0,1);prefix='Original example. '}
  else if(trail.length>1){trail.pop();prefix='Undone. '}
  else if(!same(trail[0],fresh(b))){trail=[];prefix='Undone. '}
  else prefix='We’re already at the table amounts. '
 }else if(!active&&prior)prefix='Back to the betting example. '
 const line=trail.length?cloneLine(trail.at(-1)):fresh(b)
 let raised=s.match(raising)||prior&&s.match(/^(?:and |what if |instead |make it )?(?:(p0) )?(to|by) (\d+)\b/)
 if(raised&&continuation&&raised[1]&&+raised[1][1]&&b.players[+raised[1][1]].bet===+raised[3]&&b.current===+raised[3]&&!/\b(?:suppose|what if|instead)\b/.test(text)){
  // A description of a public action already on the ledger is evidence,
  // not a second payment by that player.
  raised=null
 }
 const first=raised?+(raised[1]?.[1]||0):null
 const queried=Array.from(s.matchAll(/\b(?:does|do|would|for|cost|about|from|must|can|could|will|should|perspective of) (p[0-5])\b(?! (?:raise|bet|make it))/g)).at(-1)?.[1]
 const lastSeat=Array.from(s.matchAll(/\bp([1-5])\b/g)).at(-1)?.[1]
 let focus=queried?+queried[1]:lastSeat?+lastSeat:/\bp0 (?:owe|need|have to|pay|match|call|to call|put in|perspective)\b/.test(s)?0:prior?.focus??0
 if(namedPlayers.length>1&&queried&&focus)referent=focus
 const edits=[...s.matchAll(pay)]
 if(!/\b(?:last|previous|earlier|prior) (?:street|round)\b/.test(s)){
  for(const match of edits){
   const i=+(match[1]||match[3])[1],n=+(match[2]||match[4])
   if(n>b.current)return clarify(names[i]+' can’t already have '+n+' in against a bet of '+b.current+'. Is that a new raise or an earlier round?')
   if(b.players[i].bet!==n&&!hypothetical&&!prior&&!/\b(?:change|set|actually)\b/.test(s))return clarify('At this table '+names[i]+' already '+(i?'has':'have')+' '+b.players[i].bet+' in this round. Should we try '+n+' instead?')
   line.paid[i]=n
  }
 }
 const stack=s.match(remaining)
 if(stack){
  const i=+stack[1][1]
  if(!+stack[2])return clarify('A player with no chips left is already all-in. What total did they put in before running out?')
  line.left[i]=+stack[2]
  if(!queried)focus=i
 }
 if(/\b(?:full stack|original stack|regular stack|deep stack)\b/.test(s)&&focus)line.left[focus]=null
 const sizes=Array.from(s.matchAll(new RegExp(raising.source,'g')))
 let comparison
 if(isCompare&&sizes.length===2){
  if(sizes.some(m=>m[1]&&m[1]!=='p0'||!['to','by'].includes(m[2])))return clarify('Which two raise totals should we compare from your seat?')
  const options=sizes.map(m=>({...line,moves:[{seat:0,type:m[2],value:+m[3]}]}))
  const runs=options.map(l=>simulate(b,l))
  if(runs.some(r=>!r?.g))return clarify(runs.find(r=>r?.error)?.error||'Which two valid raises should we try?')
  comparison=runs.map((r,j)=>'Raise '+sizes[j][2]+' '+sizes[j][3]+' · '+summarize(r,focus)+'.').join(' ')
  if(!same(options[0],trail.at(-1)))trail.push(options[0])
  line.moves=options[1].moves
 }
 if(raised&&!isCompare){
  const by=['by','another','an extra'].includes(raised[2])||/^\s*(?:more|on top)\b/.test(s.slice(raised.index+raised[0].length))
  if(!raised[2]&&!by&&/\brais(?:e[sd]?|ing) \d+\b/.test(raised[0])&&!/\btotal\b/.test(s))return clarify('Do you mean raise to '+raised[3]+' in total, or raise by '+raised[3]+' on top of the current bet?')
  if(!first){
   if(!/\b(?:re raise|reraise|raise again)\b/.test(s)||!line.moves.some(m=>m.seat!==0&&(m.type==='by'||m.type==='to')))line.moves=[]
  }
  else{
   const existing=line.moves.findIndex(m=>m.seat===first)
   if(existing>=0)line.moves=line.moves.slice(0,existing)
   if(!line.moves.length&&focus===0&&b.current>line.paid[0]){
    line.moves.push({type:'call',seat:0})
    prefix+='Assuming you first call and nobody else raises. '
   }
  }
  line.moves.push({seat:first,type:by?'by':'to',value:+raised[3]})
  for(const later of sizes.slice(1)){
   if(!later[1]||!['to','by'].includes(later[2])||/\b(?:or|versus|vs)\b/.test(s))return clarify('Is that a second raise by another seat, or a change to the original amount?')
   if(responses(s.slice(0,later.index)).length)return clarify('Let’s take these in order. Who called or folded before the next raise?')
   line.moves.push({seat:+later[1][1],type:later[2],value:+later[3]})
  }
 }
 const replies=responses(s)
 if(/\b(?:can|would|could|does|do|must|might|will|should|how (?:many|much))\b.*\b(?:p[0-5])(?: and p[0-5])? (?:both |each )?(?:call|match|check)\b/.test(s)&&!hypothetical&&each)replies.length=0
 const answered=editResponses(b,line,replies,s)
 if(replies.length&&!queried)focus=replies.at(-1).seat
 if(!seat(b,focus))return clarify('Which player should we look at?')
 if(!raised&&!edits.length&&!stack&&!answered&&!isCompare&&/\b(?:change|instead|make it|what about|what if|set)\b.*\b\d+\b/.test(s))return clarify('Which number should change — the bet to match, chips already paid, or chips left?')
 const run=simulate(b,line)
 if(run?.error)return clarify(run.error)
 if(!run?.g)return clarify('That sequence doesn’t fit this round. Who acts first, and how much has that player already put in?')
 if(!same(line,trail.at(-1)))trail.push(line)
 if(trail.length>16)trail=[trail[0],...trail.slice(-15)]
 const price={kind:'seats',base:b,trail,focus,referent,ledger:ledger(run,focus)}
 const hypotheticalLine=!same(line,fresh(b))
 const parts=[]
 if(comparison)parts.push(comparison)
 else if(isCompare){
  const before=simulate(b,original?trail[0]:trail.at(-2)||fresh(b))
  parts.push('Before · '+summarize(before,focus)+'. Now · '+summarize(run,focus)+'.')
 }else{
  const lead=run.events.findLast(e=>e.type==='to'||e.type==='by')
  if(side){
   const t=price.ledger.paid+price.ledger.call
   const capped=price.ledger.stack===price.ledger.call&&t<price.ledger.target
   parts.push((capped?'No. If '+subject(focus)+' calls all-in for a total of '+t+' this round, ':'For a short all-in, ')+'only matched amounts up to that total go into the main pot. Only players who cover the extra chips can win a side pot between them.')
  }else if(/\b(?:minimum|min|smallest|least)\b/.test(s)&&/\b(?:raise|reraise)\b/.test(s)&&lead){
   const {g}=run
   const min=g.current+g.lastRaise
   parts.push(actionText(lead)+' The last full increase was '+g.lastRaise+'. The smallest full re-raise is to '+g.current+' + '+g.lastRaise+' = '+min+', provided someone can cover it and betting is open.')
  }else if(/\b(?:stack|left behind|chips? left|keep|remaining|remain|behind|left over)\b/.test(s)&&!stack&&lead&&lead.seat===focus){
   parts.push(actionText(lead)+' '+names[focus]+(focus?' has ':' have ')+price.ledger.stack+' chips left.')
  }else{
  if(lead&&sizes.length>1)for(const e of run.events)if(e!==lead&&e.to)parts.push(actionText(e))
  if(lead&&(raised||prefix||f.simpler||lead.seat===focus&&/\b(?:add|already|pay|put|about|contribution|cost|more)\b/.test(s)||/\b(?:why|explain|what changed)\b/.test(s)))parts.push(actionText(lead))
  if(answered){
   for(const e of run.events)if(replies.some(r=>r.seat===e.seat&&r.type===e.type))parts.push(actionText(e))
   if(/\b(?:only|everyone|nobody|everybody|no 1)\b/.test(s)){
    const folded=run.events.filter(e=>e.type==='fold'&&!replies.some(r=>r.seat===e.seat&&r.type==='fold')).map(e=>names[e.seat])
    if(folded.length)parts.push((folded.length>1?folded.slice(0,-1).join(', ')+' and ':'')+folded.at(-1)+(folded.length===1?' folds.':' fold.'))
   }
  }
  const pot=/\b(?:pot|middle|in there)\b/.test(s)
  const paidAlready=lead?.seat===focus&&parts.includes(actionText(lead))&&run.g.current===run.g.players[focus].bet
  if(!answered&&(each||namedPlayers.length>1&&!queried&&/\b(?:compare|how much|how many|owe|need to|to call|match)\b/.test(s))){
   const seats=namedPlayers.length>1?namedPlayers:b.players.map((_,i)=>i).filter(i=>i!==lead?.seat&&!run.g.players[i].folded)
   const prices=seats.map(i=>{
    const l=ledger(run,i)
    return names[i]+(l.folded?' folded':l.closed?' done':!l.stack?' all-in':!l.call?' matched':' '+l.call+' more'+(l.stack===l.call?' all-in':'')+' ('+l.paid+' in)')
   })
   parts.push('If the bet stays at '+run.g.current+', the amounts to call are '+prices.join(', ')+'.')
  }else if(!answered&&/\b(?:who|can|could|would)\b.*\bcheck\b/.test(s)){
   const l=price.ledger
   parts.push(l.closed?'The round is over.':l.folded||!l.stack?names[focus]+' cannot act again.':l.call?names[focus]+' cannot check while facing '+l.call+' to call.':names[focus]+' already matched the bet. Checking costs nothing if the action returns at this price.')
  }else if(!paidAlready&&(!pot&&!answered&&(!raised||first!==focus)||queried||stack||/\b(?:owe|price|need to|to call|match|more does|more would)\b/.test(s))&&!parts.some(x=>x.startsWith(names[focus]+' folds')))parts.push(priceText(run,focus))
  if(pot||answered||raised&&first===focus||!parts.length)parts.push(potText(run))
  if(/\b(?:leave p0|p0 have left|p0 have remaining|p0 stack after)\b/.test(s))parts.push('You would have '+run.g.players[0].stack+' chips left.')
  }
 }
 return {key:'call',tool:null,price,text:prefix+(hypotheticalLine?'Hypothetical · ':'')+parts.join(' ')}
}
