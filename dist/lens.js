// A detached thought experiment. Only read an engine view from the learner's
// seat. No opponent cards, order of play to come, random seed or actual result.
import {deck,evaluate,compare,improvements} from './cards.js'
import {legal,act} from './engine.js'
import {face} from './deck.js'
import {chip,cardName,shorthand,symbol,suits} from './art.js'
import {personas} from './bots.js'

const all=deck(), ranks='23456789TJQKA', number=c=>ranks.indexOf(c[0])+2
const rankName=n=>['','','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace'][n]
const valid=cards=>cards.every(c=>all.includes(c))&&new Set(cards).size===cards.length
const cleanBoard=(hole,b)=>Array.isArray(b)&&[0,3,4,5].includes(b.length)&&valid([...hole,...b])
const rest=cards=>all.filter(c=>!cards.includes(c))
const show=cards=>cards.map(shorthand).join(' ')
const percent=f=>+(100*f).toFixed(1)+'%'
const pairOf=(cards,hole,b)=>Array.isArray(cards)&&cards.length===2&&valid([...cards,...hole,...b])

// Save examples for a single visible board. Prefer an overcard paired by a
// rival to an arbitrary monster hand. Include close losses, wins and splits.
let exampleCache
function examples(hole,b){
 const key=hole.concat(b).join('')
 if(exampleCache?.key===key)return exampleCache.rows
 const mine=evaluate([...b,...hole]),pool=rest([...b,...hole])
 const groups=new Map()
 for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
  const cards=[pool[i],pool[j]],r=evaluate([...b,...cards])
  const outcome=Math.sign(compare(mine,r))
  const id=outcome+':'+r.rank
  const prior=groups.get(id)
  const sharedPair=b.some(c=>number(c)===r.values[0])
  const teachesPair=r.rank===1&&sharedPair
  const score=teachesPair?Math.abs(r.values[1]-mine.values[1]||0)+Math.abs(Math.min(...cards.map(number))-8):0
  if(!prior||teachesPair&&score<prior.score||!teachesPair&&compare(r,prior.r)*outcome>0)
   groups.set(id,{cards,r,outcome,score})
 }
 const rows=[...groups.values()].sort((a,c)=>Math.abs(a.r.rank-mine.rank)-Math.abs(c.r.rank-mine.rank))
 const ordered=[]
 for(const result of [-1,1,0]){
  const item=rows.find(x=>x.outcome===result)
  if(item)ordered.push(item)
 }
 const output=[...ordered,...rows.filter(x=>!ordered.includes(x))].map(x=>x.cards)
 if(output.length===1)output.push(pool.filter(c=>!output[0].includes(c)).slice(0,2))
 exampleCache={key,rows:output}
 return output
}

function reason(a,b){
 const diff=compare(a,b)
 if(!diff)return 'Both sides have the same ranks in the same combination. Suits never break a tie.'
 const high=diff>0?a:b,low=diff>0?b:a
 if(high.rank!==low.rank)return high.name+' outranks '+low.name.toLowerCase()+'.'
 const i=high.values.findIndex((v,j)=>v!==low.values[j])
 const kicker=i>=({1:1,2:2,3:1,7:1})[high.rank]
 const which=kicker?'The matching cards tie. Compare the remaining cards from highest down. ':
  high.rank===2?(i?'The higher pairs tie. Compare the lower pair. ':'Compare the higher pair first. '):
  high.rank===6?(i?'The three matching cards tie. Compare the pair. ':'Compare the three matching cards first. '):
  i?'The higher ranks tie. ':''
 return which+'The '+rankName(high.values[i])+' beats the '+rankName(low.values[i])+(kicker?' as the deciding card, called a kicker.':'.')
}
export function lensScene(v,s={}){
 const hole=v?.players?.[0]?.cards
 if(!Array.isArray(hole)||hole.length!==2||!cleanBoard(hole,v.board))return null
 const original=v.board
 const b=cleanBoard(hole,s.board)?s.board.slice():original.slice()
 if(all.includes(s.card)&&!b.includes(s.card)&&!hole.includes(s.card)){
  const i=s.index??(b.length===5?4:b.length)
  if(Number.isInteger(i)&&i>=0&&i<5&&(i<b.length||i===b.length&&i>=3))b[i]=s.card
 }
 const list=examples(hole,b)
 const first=s.rival||(s.card&&examples(hole,original)[0])
 const rival=pairOf(first,hole,b)?first:list[0]
 const you=evaluate([...b,...hole]),them=evaluate([...b,...rival])
 const result=Math.sign(compare(you,them))
 return {hole:[...hole],board:b,rival:[...rival],you,them,result,
  edited:b.join()!==original.join(),why:reason(you,them)}
}

// Distribution under an explicit, neutral model. A fixed example on flop
// or turn admits exact enumeration. Random opponents are sampled without
// replacement within each deal. Reproducible at a given visible situation.
export function lensDistribution(hole,b,opponents=1,fixed=null){
 if(!Array.isArray(hole)||hole.length!==2||!cleanBoard(hole,b)||
   !Number.isInteger(opponents)||opponents<1||opponents>5||
   fixed&&(!pairOf(fixed,hole,b)||opponents!==1))throw RangeError('Invalid visible cards or opponents')
 const pool=rest([...hole,...b,...(fixed||[])])
 let wins=0,ties=0,losses=0
 const score=(board,others)=>{
  const hand=evaluate([...hole,...board])
  let result=1
  for(const other of others){
   result=Math.min(result,compare(hand,evaluate([...other,...board])))
   if(result<0)break
  }
  if(result>0)wins++
  else if(result<0)losses++
  else ties++
 }
 const exact=!!fixed&&b.length>=3||!fixed&&b.length===5&&opponents===1
 if(exact){
  if(!fixed||b.length===3){
   for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
    const pair=[pool[i],pool[j]]
    if(fixed)score([...b,...pair],[fixed])
    else score(b,[pair])
   }
  }else if(b.length===4)for(const card of pool)score([...b,card],[fixed])
  else score(b,[fixed])
 }else{
  let seed=0x9e3779b9
  const rand=()=>{
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
   return (seed>>>0)/4294967296
  }
  const n=5-b.length
  for(let trial=0;trial<2400;trial++){
   for(let i=0;i<n+(fixed?0:opponents*2);i++){
    const j=i+Math.floor(rand()*(pool.length-i))
    const temp=pool[i];pool[i]=pool[j];pool[j]=temp
   }
   const others=fixed?[fixed]:Array.from({length:opponents},(_,j)=>pool.slice(n+j*2,n+j*2+2))
   score([...b,...pool.slice(0,n)],others)
  }
 }
 return {wins,ties,losses,total:wins+ties+losses,exact}
}

// Run the real action reducer on a fresh public reconstruction. Even the
// reducer's action history is ephemeral. Never deep-copy an entire hand.
export function lensBranches(v){
 if(v?.actor!==0||v.players[0].folded||!v.players[0].stack)return []
 const source={actor:0,street:v.street,current:v.current,lastRaise:v.lastRaise,pot:v.pot,
  players:v.players.map(({stack,bet,total,acted,folded})=>({stack,bet,total,acted,folded}))}
 const l=legal(source),me=source.players[0]
 const moves=[{type:l.check?'check':'call',label:l.check?'Check':'Call '+l.call},{type:'fold',label:'Fold'}]
 if(l.canRaise){
  const half=Math.max(l.min,Math.min(l.max,source.current+Math.round((source.pot+l.call)/2)))
  for(const to of new Set([l.min,half])){
   moves.push({type:source.current?'raise':'bet',to,label:(source.current?'Raise to ':'Bet ')+to})
  }
 }
 return moves.map(move=>{
  const g={...source,history:[],players:source.players.map(p=>({...p}))}
  act(g,move)
  const cost=g.history[0].amount,remaining=g.players[0].stack
  const eligible=g.players.reduce((sum,p)=>sum+Math.min(p.total,g.players[0].total),0)
  const next=g.actor>0?{name:personas[g.actor-1].name,call:legal(g).call}:null
  return {...move,cost,remaining,pot:g.pot,eligible,next}
 })
}
const button=(arg,label,on,attrs='')=>'<button type="button" data-do="lens9" data-arg="'+arg+'" '+
 (on==null?'':'aria-pressed="'+on+'" ')+attrs+'>'+label+'</button>'
const label=(t,r='')=>'<div class="lnLabel"><strong>'+t+'</strong><span>'+r+'</span></div>'
const cardsRow=(hole,board,hand,id,hidden=false)=>'<div class="lnCards">'+[...hole,...board].map((c,i)=>{
 const lit=hand.best.includes(c)&&board.length&&!hidden
 const text=(lit?'Best five · ':'')+(i<2?'Private':'Shared')+' · '+cardName(c)
 const svg=face(c,'lens'+id+i)
 return i<2?'<span class="lnFace'+(lit?' lnGlow':'')+'" role="img" aria-label="'+text+'">'+svg+'</span>':
  button('edit'+(i-2),svg,null,'class="lnFace'+(lit?' lnGlow':'')+'" aria-label="Change '+text+'"')
}).join('')+'</div>'
function changeNote(scene,original){
 const {hole,board,rival}=scene
 if(!scene.edited)return ''
 const changes=board.flatMap((card,i)=>card===original[i]?[]:[original[i]?
   shorthand(original[i])+' replaced by '+shorthand(card):shorthand(card)+' added'])
 const before=pairOf(rival,hole,original)?
  Math.sign(compare(evaluate([...hole,...original]),evaluate([...rival,...original]))):null
 const then=before===null?'A different rival example is needed for the original cards.':
  !original.length?'The flop adds three shared cards.':before<0?'This rival was ahead before the edit.':
  before>0?'You were ahead before the edit.':'The original hands tied.'
 return '<small>'+changes.join(' · ')+'. '+then+'</small>'
}
function comparison(scene,s,original){
 const {hole,board:b,rival:r,you,them,result,why}=scene
 const quiz=s.predict&&b.length>0,answered=['win','loss','tie'].includes(s.guess),hide=quiz&&!answered
 const outcome=result>0?'win':result<0?'loss':'tie'
 const verdict=result>0?'You’re ahead':result<0?'Rival ahead':'Tied'
 const prompt=quiz&&!answered?'<p>Who has the better five cards right now?</p><div class="lnButtons">'+
  button('win','You')+button('loss','Rival')+button('tie','Tie')+'</div>':''
 const title=b.length===0?'Starting cards':verdict+(b.length<5?' for now':'')
 const detail=b.length?why+(b.length<5?' More cards can still change this.':''):'Compare starting ranks only. The first three shared cards, called the flop, let you build a five-card hand.'
 return '<div class="lnFelt">'+label('You',hide?'':you.detail)+cardsRow(hole,b,you,'you',hide)+
 label('Example rival',hide?'':them.detail)+cardsRow(r,b,them,'rival',hide)+
 '<small>'+(b.length?'First two are private. The rest are shared.'+(hide?'':' Gold marks each best five.'):'These rival cards are invented for practice.')+'</small></div>'+
 (hide?prompt:'<div role="status">'+label((quiz&&answered?(s.guess===outcome?'Correct. ':'Compare the gold cards. '):'')+title)+
 '<p>'+detail+'</p>'+changeNote(scene,original)+'</div>')+
 '<div class="lnButtons">'+button('rival','Another rival')+
 (!b.length?button('flop','Try a flop'):b.length<5?button('more','Add next card'):button('edit4','Change river'))+
 (b.length&&!hide?button('predict','Test me'):'')+'</div>'+
 (b.length?'<small>Tap any shared card to replace it for both players.</small>':'')
}
function picker(scene,s){
 const {hole,board:b,rival:r}=scene
 if(!b.length)return comparison(scene,s,[])
 const i=editIndex(b,s),suit=['s','h','d','c'].includes(s.suit)?s.suit:(b[i]?.[1]||'s')
 const unavailable=[...hole,...b,...r]
 return '<div class="lnFelt">'+label('You',show(hole))+label('Example rival',show(r))+
  '<div class="lnCards lnBoard">'+b.map((c,j)=>button('edit'+j,face(c,'lenspick'+j),j===i,'class="lnFace" aria-label="Change '+cardName(c)+'"')).join('')+'</div>'+
  label(i===b.length?'Choose a possible next card':'Replace '+shorthand(b[i]))+
  '<small>Choose a symbol, then a rank. Cards already in use are unavailable.</small></div>'+
  '<div class="lnButtons lnSuits">'+[...'shdc'].map(c=>button('suit'+c,symbol[c],suit===c,'aria-label="'+suits[c]+'"')).join('')+'</div>'+
  '<div class="lnRanks">'+[...ranks].map(v=>button('pick'+v+suit,shorthand(v+suit),null,(unavailable.includes(v+suit)?'disabled ':'')+'aria-label="'+cardName(v+suit)+'"')).join('')+'</div>'+
  '<div class="lnButtons">'+button('compare','Cancel')+'</div>'
}
function branches(v,s){
 const items=lensBranches(v),choice=items[s.line]||items[0]
 if(!choice)return '<p>Rewind to a decision where it was your turn to compare legal moves.</p>'
 const {cost,remaining,pot,eligible,type,next}=choice
 const detail=type==='fold'?'You keep your remaining chips and give up any chance at the pot. Earlier chips stay in play.':
  type==='check'?'You stay in without adding chips.':
  type==='call'?'If nobody adds more, an average share of '+percent(cost/eligible)+' of '+eligible+' chips covers your call.'+(eligible<pot?' This excludes chips above your contribution limit.':''):
  'You add '+cost+' now. If nobody matches the full amount, unmatched chips come back.'
 return label('At the original decision','Pot '+v.pot)+'<p>'+show(v.players[0].cards)+' · '+(v.board.length?show(v.board):'No shared cards')+'</p>'+
 '<div class="lnButtons">'+items.map((m,i)=>button('line'+i,m.label,m===choice)).join('')+'</div>'+
 '<div class="lnFelt" role="status">'+label(choice.label)+
 '<div class="lnStacks">'+[['Add',cost],['Pot',pot],['Left',remaining]].map(([k,n])=>'<span>'+k+'<strong>'+chip()+n+'</strong></span>').join('')+'</div>'+
 '<p>'+detail+'</p>'+(next?'<small>'+next.name+' acts next. '+(next.call?'Calling costs '+next.call+'.':'Checking is free.')+'</small>':'<small>This ends the betting round.</small>')+'</div>'+
 '<p>What could someone call with? A bigger pot does not guarantee a better decision.</p>'
}
function odds(v,scene,s){
 const {hole,board:b,rival:r}=scene
 const n=Math.max(1,v.players.slice(1).filter(p=>!p.folded).length)
 const fixed=!!s.fixed
 const {total,wins,ties,losses,exact}=lensDistribution(hole,b,fixed?1:n,fixed?r:null)
 const outcomes=[['Win',wins],['Tie',ties],['Lose',losses]]
 const mode=exact?total===1?'One complete example':total+' possible deals':total+' simulated deals'
 let outs=''
 if(b.length===3||b.length===4){
  const {outs:draws,next,groups}=improvements([...hole,...b])
  outs='<details><summary>Better combination on the next card</summary><p>From your seat, '+draws.length+' of '+(50-b.length)+' unseen cards improve your hand category ('+percent(next)+'). These include cards that help everyone.</p>'+
    groups.map(g=>label(g.name,show(g.cards))).join('')+
    '<small>This counts all unseen cards, without assuming any rival cards. It measures improvement, not winning.</small></details>'
 }
 return label('You',show(hole))+(b.length?label('Shared',show(b)):'')+
 '<div class="lnButtons">'+button('random','Random rivals',!fixed)+button('fixed','Example rival',fixed)+'</div>'+
 '<div class="lnFelt" role="status">'+label(mode)+
 '<div class="lnTrack" aria-hidden="true">'+outcomes.map(([,n])=>'<span style="flex:'+n+'"></span>').join('')+'</div>'+
 '<div class="lnStacks">'+outcomes.map(([k,a])=>'<span>'+k+'<strong>'+percent(a/total)+'</strong>'+a+'</span>').join('')+'</div></div>'+
 '<p>'+(fixed?'Only one rival, holding '+show(r)+'.':n===1?'One rival with random cards.':n+' rivals with random cards.')+
 ' Everyone stays until the end. We compare final hands and ignore betting, side pots and playing styles.</p>'+
 '<small>'+(exact?'All possibilities under those assumptions.':'Estimates can vary with a different sample.')+' This cannot tell you what anyone actually holds.</small>'+outs
}
const editIndex=(b,s)=>Number.isInteger(s.edit)&&s.edit>=0&&s.edit<=Math.min(4,b.length)?s.edit:b.length-1
export function lensPanel(v,s={}){
 const scene=lensScene(v,s)
 if(!scene)return '<p>Start a hand to compare your cards.</p>'
 const panes=[['compare','Compare'],['odds','Outcomes']]
 if(v.actor===0&&!v.players[0].folded&&v.players[0].stack)panes.push(['lines','Try a move'])
 const pane=panes.some(([p])=>p===s.pane)||s.pane==='edit'?s.pane:'compare'
 return '<section class="ln9">'+
 '<small>Hypothetical · '+(scene.edited&&pane!=='lines'?'Edited cards':'Your game stays unchanged')+'</small>'+
 '<div class="lnButtons lnTabs">'+panes.map(([p,t])=>button(p,t,pane===p||p==='compare'&&pane==='edit')).join('')+'</div>'+
 (pane==='lines'?branches(v,s):pane==='odds'?odds(v,scene,s):pane==='edit'?picker(scene,s):comparison(scene,s,v.board))+
 (scene.edited||s.rival||s.line!=null?'<div class="lnButtons lnReset">'+button('reset','Restore original view')+'</div>':'')+'</section>'
}
export function lensAction(v,s,arg){
 const scene=lensScene(v,s)
 if(!scene||typeof arg!=='string')return false
 const {hole,board:b,rival:r}=scene
 const setBoard=board=>{
  if(!cleanBoard(hole,board)||!pairOf(r,hole,board))return false
  Object.assign(s,{board,rival:r,pane:'compare',predict:false,guess:null})
  delete s.card;delete s.index
  return true
 }
 if(arg==='reset'){
  for(const key of ['board','rival','pane','line','predict','guess','edit','suit','fixed','card','index'])delete s[key]
 }else if(['compare','odds','lines'].includes(arg)){
  if(arg==='lines'&&!lensBranches(v).length)return false
  s.pane=arg
 }else if(arg==='rival'||arg==='predict'){
  const choices=examples(hole,b)
  const i=choices.findIndex(cs=>cs.join()===r.join())
  s.rival=choices[(i+1)%choices.length].slice()
  s.predict=arg==='predict'&&b.length>0
  s.guess=null
 }else if(['win','tie','loss'].includes(arg)&&s.predict&&!s.guess){
  s.guess=arg
 }else if(arg==='flop'&&!b.length){
  // Construct an example with three different ranks, independent of the deal.
  const pool=rest([...hole,...r])
  const flop=[]
  for(const suit of 'hsc'){
   const poolBySuit=pool.filter(c=>c[1]===suit&&!flop.some(f=>f[0]===c[0]))
   flop.push(poolBySuit[[2,6,9][flop.length]%poolBySuit.length])
  }
  return setBoard(flop)
 }else if((/^edit[0-4]$/.test(arg)||arg==='more')&&b.length){
  const i=arg==='more'?b.length:Number(arg.slice(-1))
  if(i>=5||i>b.length)return false
  s.edit=i;s.pane='edit';s.suit=b[i]?.[1]||'s'
 }else if(/^suit[shdc]$/.test(arg)&&s.pane==='edit'){
  s.suit=arg.at(-1)
 }else if(/^pick[2-9TJQKA][shdc]$/.test(arg)&&s.pane==='edit'&&b.length){
  const c=arg.slice(4)
  if([...hole,...b,...r].includes(c))return false
  b[editIndex(b,s)]=c
  return setBoard(b)
 }else if(arg==='fixed'||arg==='random'){
  s.fixed=arg==='fixed'
 }else if(/^line[0-3]$/.test(arg)&&lensBranches(v)[Number(arg.at(-1))]){
  s.line=Number(arg.at(-1));s.pane='lines'
 }else return false
 return true
}
