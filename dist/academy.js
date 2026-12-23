// Compact local pathways. Practice uses the existing lesson generator and
// evidence rules. Reflection and table rehearsal never grant skill mastery.
import {skills,prerequisite,recommend,due,weakest,summary} from './memory.js'
import {legal,create} from './engine.js'
import {deck} from './cards.js'
import {chip} from './art.js'
import {btn,mini,para} from './ui.js'
import {escapeText} from './coach-diagram.js'

const levels=[
 ['Read a card',['suit','rank']],
 ['Recognise patterns',['pair','sequence','straight','flush','house','order']],
 ['Follow the deal',['streets','pot']],
 ['Choose a legal action',['call','raise','position']],
 ['Read the table',['five','kicker','duel','danger']],
 ['Weigh risk',['outs','chance','odds']],
 ['Read opponents',['reads','range']],
 ['Plan your play',['start','etiquette']],
 ['Play five hands alone',[]],
 ['Explain your reasoning',[]]
]
const keyOk=k=>typeof k==='string'&&Object.hasOwn(skills,k)
const count=n=>Number.isSafeInteger(n)&&n>0?n:0
const bag=m=>m.academy9&&typeof m.academy9==='object'&&!Array.isArray(m.academy9)?m.academy9:{}
const put=(m,change)=>{m.academy9={...bag(m),...change}}
const demonstrated=s=>s.verified>=2&&['independent','retained'].includes(s.state)
const button=(arg,label,cls='secondary full')=>btn('academy9',label,cls,'data-arg="'+arg+'"')
const main=(arg,label)=>button(arg,label,'primary full')
const link=(arg,label,desc)=>button(arg,'<span>'+label+'<small>'+desc+'</small></span>','row')
const home=()=>button('home','Back to academy','textBtn full')
const cap=t=>'<small class="a9cap">'+t+'</small>'
const fade=t=>'<small class="a9hint">'+t+'</small>'
const hero=html=>'<div class="a9hero">'+html+'</div>'
const title=t=>'<h3>'+t+'</h3>'
const rotate=(a,n)=>a.slice(n%a.length).concat(a.slice(0,n%a.length))

export function dailyPlan9(m,now=Date.now()){
 const items=[]
 function add(key,label){
  if(!keyOk(key)||items.length>=4)return
  const k=prerequisite(m,key)||key
  if(!items.some(x=>x.key===k))items.push({key:k,label:k===key?label:'Build the foundation'})
 }
 add(due(m,now)[0],'Recall a previous lesson')
 const miss=m.events.findLast(e=>e.kind==='attempt'&&e.eligible!==false&&e.correct===false&&m.skills[e.key]?.lastIndependent<=e.at)
 if(miss)add(miss.key,'Revisit a tricky spot')
 if(m.skills[weakest(m,now)].introduced)add(weakest(m,now),'Strengthen a skill')
 add(recommend(m,now),'Next in your course')
 const names=Object.keys(skills)
 add(names.find(k=>!m.skills[k].introduced&&!prerequisite(m,k)&&!items.some(i=>i.key===k)),'Explore a new idea')
 if(!m.skills.streets.introduced)add('streets','See a deal')
 add(['start','call','position','danger','odds'].find(k=>m.skills[k].introduced&&!prerequisite(m,k)&&!items.some(i=>i.key===k)),'Apply it to a decision')
 return items
}
export function nextAcademy9(m,end,key,now=Date.now()){
 const p=bag(m).plan
 if(!end||p?.end!==end||end<=now||end>now+300000||!Array.isArray(p.keys)||!p.keys.every(keyOk))return null
 const i=p.keys.indexOf(key)
 if(i<0||i===p.keys.length-1)return null
 const next=p.keys[i+1]
 return prerequisite(m,next)||next
}

// Only the arithmetic visible at a decision is retained, independently of
// the result. Never retain a snapshot, unexposed cards, history or notes.
export function recordNight9(m,s){
 if(!s||s.sim||s.mode!=='night'||!s.g?.result||s.num!==5||!count(s.started)||!Array.isArray(s.log)||s.log.length!==5||
    !s.log.every((h,i)=>h.num===i+1&&h.g?.result&&Array.isArray(h.decisions)))return false
 if(bag(m).night?.started===s.started)return false
 const choices=[]
 for(const h of s.log)for(const [i,d] of h.decisions.entries()){
  const g=d?.snapshot,p=g?.players?.[0]
  if(!p||g.actor!==0||!['call','check','raise','fold'].includes(d.action?.type))continue
  const call=legal(g).call
  if(![p.bet,g.current,p.stack,call].every(n=>Number.isSafeInteger(n)&&n>=0)||g.current<p.bet)continue
  choices.push({hand:h.num,index:i,bet:p.bet,target:g.current,stack:p.stack,call})
 }
 const price=choices.find(x=>x.call&&x.bet)||choices.find(x=>x.call)||choices[0]||null
 put(m,{night:{started:s.started,decisions:choices.length,price,explained:false}})
 return true
}
function validNight(n){
 const p=n?.price
 return count(n?.started)&&count(n.decisions)&&count(p?.hand)&&p.hand<=5&&
  [p.index,p.bet,p.target,p.stack,p.call].every(v=>Number.isSafeInteger(v)&&v>=0&&v<1000000)&&
  p.target>=p.bet&&Math.min(p.target-p.bet,p.stack)===p.call
}

const explanations=[
 {key:'suit',cards:['9h','Ad'],claim:'Both cards are red, so they have the same suit.',
  listen:/\b(suit|symbol|shape|heart|diamond)s?\b/i,focus:'Name both symbols. What does the colour tell you?',
  why:'A heart and a diamond are different symbols. A suit is the symbol on the card. Both of these suits happen to be red.',
  yes:'The shapes differ even though the colours match.',no:'Red is one suit and black is the other.'},
 {key:'rank',cards:['9s','9h'],claim:'The spade has a higher value than the heart.',
  listen:/\b(nine|9|rank|equal|same|tie)s?\b/i,focus:'Which number appears twice?',
  why:'Both numbers are nine. The rank sets the card value, and no suit wins a tie.',
  yes:'Both are nines. The symbol does not break the tie.',no:'Spades outrank hearts.'},
 {key:'pair',cards:['Qh','Qd'],claim:'I need two matching symbols for a pair.',
  listen:/\b(rank|letter|queen|number)s?\b/i,focus:'Which letter do you see twice?',
  why:'Both corners say Q for queen. A pair means matching ranks. The symbols have to differ in one deck.',
  yes:'Two queens form a pair because the ranks match.',no:'The symbols need to match for a pair.'},
 {key:'flush',cards:['2h','5h','7d','Jh','Kh'],claim:'Five red cards make a flush.',
  listen:/\b(suit|heart|diamond|symbol)s?\b/i,focus:'Which symbol breaks the pattern?',
  why:'The seven is a diamond. Replace it with the seven of hearts and all five symbols match. That makes a flush.',
  yes:'Four hearts and one diamond are two suits.',no:'All red is enough.'},
 {key:'straight',cards:['3c','4h','5s','6d','7c'],claim:'Mixed suits rule out a straight.',
  listen:/\b(order|consecutive|run|sequence|gaps?|rank|row|numbers?)\b/i,focus:'Read the numbers in order. Is there a gap?',
  why:'Count from three through seven. Every step is there, so these five cards form a straight even with mixed suits.',
  yes:'They run in order with no gaps. The suits may differ.',no:'A straight needs one suit.'},
 {key:'five',cards:['Ts','Js','Qs','Ks','As'],claim:'These are the shared cards. One of my two private cards must still count.',
  listen:/\b(shared|board|neither|zero|five|5|royal)\b/i,focus:'Can any private card improve this royal flush?',
  why:'10 through ace in one suit is a royal flush. Everyone left plays the five shared cards. No private card can improve them.',
  yes:'Play the shared five. Everyone still in ties.',no:'Add a private card to break the tie.'}
]
function nextExplanation(m,skip){
 const stats=bag(m).spoken
 const choices=explanations.filter(x=>!prerequisite(m,x.key)&&x.key!==skip)
 return choices.sort((a,b)=>count(stats?.[a.key])-count(stats?.[b.key])||
    m.skills[b.key].lastMistake-m.skills[a.key].lastMistake)[0]||explanations[0]
}
function teachPanel(m,state){
 const q=explanations.find(x=>x.key===state.key)
 if(!q)return home()
 const face=hero(cap('Teach the coach · '+skills[q.key].title)+mini(q.cards))
 if(!state.ready)return face+para(skills[q.key].intro)+main('role','Let me explain it')+button('lesson-'+q.key,'Practise with cards')+home()
 const quote=title('“'+q.claim+'”')
 if(state.verdict){
  const correction=q.key==='flush'?mini(q.cards.map(c=>c==='7d'?'7h':c),['7h']):''
  return face+quote+hero(cap(state.verdict==='yes'?'You found the distinction':'Take another look')+para(q.why)+correction)+
   (state.verdict==='yes'?main('again','Teach another idea'):main('lesson-'+q.key,'Practise this idea'))+home()
 }
 const word=state.draft?.match(q.listen)?.[0]
 const writing=state.draft?'<blockquote>'+escapeText(state.draft)+'</blockquote>'+
  fade((word?'You mentioned “'+escapeText(word)+'”. ':'')+q.focus+' Compare the explanations below.'):
  '<label for="teachBack9">How would you correct me?</label><textarea id="teachBack9" maxlength="240" rows="2" placeholder="Type or use keyboard dictation"></textarea>'+
  button('compare','Compare my wording')+fade('Your words stay here. A local keyword check can point to a detail. You choose the explanation.')
 return face+cap('Role play · Find the mistake')+quote+writing+
  '<h4>'+(state.draft?'Which rule would you teach?':'Or pick an explanation')+'</h4>'+
  rotate(['yes','no'],state.turn).map(k=>button('reason-'+k,q[k])).join('')+
  button('guide','Show me how','textBtn full')+home()
}

// A four-seat house game. Use the poker engine's positions, deck and
// blind assignments so the rehearsal always agrees with the table.
const seats=['You','Maya','Theo','Jules']
const rehearsalCount=8
export function rehearsal9(index,turn=0){
 if(!Number.isInteger(index)||index<0||index>=rehearsalCount)return null
 const dealer=(count(turn)+index+1)%4
 const g=create({dealer,order:deck()})
 const first=seats[g.sbSeat],bb=seats[g.bbSeat],actor=seats[g.actor]
 const chips=100+count(turn)%5*20
 const price=30+10*(count(turn)%4)
 const rows=[
  ['Set up the chips','Choose chip values together before you deal. Give each player the same starting value. Keep the larger chips visible.',
   'Each player needs '+chips+' in chips. You gave each of them ten chips worth 5 each. How many chips worth 10 should each get too?',
   [String((chips-50)/10),String(chips/10),String((chips-50)/10+1)],'Ten fives make 50. Add '+(chips-50)/10+' tens to reach '+chips+' per player.'],
  ['Start the pot','The dealer button marks the dealer. Going clockwise, the next player puts in 5 as the small blind and the next puts in 10 as the big blind. These are forced starting bets.',
   'Who puts in the big blind of 10?',[bb,first,seats[dealer]],first+' posts 5. '+bb+' posts 10. The pot starts at 15.'],
  ['Deal face down','Shuffle and offer a cut. Deal one card face down to each player clockwise, starting on the dealer’s left. Go around twice. Keep private cards hidden.',
   'Who gets the first card on each lap?',[first,bb,seats[dealer]],'Start one seat clockwise from the dealer, at '+first+'. Each player gets two cards.'],
  ['Wait your turn','The big blind sits two places clockwise from the dealer here. Before any shared cards appear, the player after the big blind acts first.',
   'Who acts first before the shared cards?',[actor,first,bb],'The big blind is at '+bb+'. The next seat clockwise is '+actor+'.'],
  ['Speak clearly','Wait until it is your turn. If the price is unclear, ask the dealer. State one action and the full total before you push chips forward.',
   'The bet is 10. You want to raise to '+price+' in total. What do you say?',['Raise to '+price+'.','Call… and raise.','Raise by '+price+'.'],'“Raise to '+price+'” is clear. Saying “call” first may commit you to just matching 10.'],
  ['Deal the shared cards','In a standard live deal, set aside the top card face down before each batch. This is called a burn. Deal three face up for the flop, one for the turn and one for the river. Each batch has a round of betting.',
   'Betting on the three shared cards is finished. Everyone is still in. What comes next?',['Burn one, then turn one face up.','Turn two face up.','Deal three more face up.'],'The fourth shared card is called the turn. Start another betting round before the river.'],
  ['After the flop','Once the first three shared cards appear, action starts with the first player still able to act clockwise from the dealer. Skip players who folded or put in their whole stack.',
   'Everyone can still act. Who goes first after the flop?',[first,actor,seats[dealer]],'Start at '+first+', the first active seat after the dealer. The dealer acts last on this first pass.'],
  ['Show and share','At showdown, the final comparison, show both private cards face up to claim a pot. Keep them separate from discarded cards until the dealer finishes. Equal best hands split the pot equally. Agree on any odd-chip rule before play.',
   'Two players tie for a single pot of '+chips+'. How much does each take?',[String(chips/2),String(chips),'The dealer takes it'],'Each player gets '+chips/2+'. Suits and unused cards never break a tie.']
 ]
 const [label,teach,prompt,answers,why]=rows[index]
 return {label,teach,prompt,answers:rotate(answers,(count(turn)+[0,1,1,2,0,2,0,1][index])%3),correct:answers[0],why,dealer}
}
const passed=m=>Array.isArray(bag(m).passed)?[...new Set(bag(m).passed.filter(i=>Number.isInteger(i)&&i>=0&&i<rehearsalCount))]:[]
const missing=m=>Array.from({length:rehearsalCount},(_,i)=>i).find(i=>!passed(m).includes(i))
function rehearsePanel(m,state){
 const q=rehearsal9(state.index,state.turn)
 if(!q)return home()
 const ring=[1,2,3,6].includes(state.index)?'<div class="a9ring">'+seats.map((s,i)=>'<span class="'+(q.dealer===i?'a9dealer':'')+'">'+s+(q.dealer===i?' · D':'')+'</span>').join('')+'</div>'+fade('Clockwise from top to right, bottom and left. D marks the dealer.'):''
 const tabletop=state.index===0?'<div class="a9chips"><span>'+chip('#b32c37')+' 5 each</span><span>'+chip('#194e87')+' 10 each</span></div>':
  state.index===5?mini(['6d','Ts','3c']):''
 const head=cap('Home game · '+(state.index+1)+' of '+rehearsalCount)+title(q.label)+tabletop
 if(!state.ready)return head+ring+para(q.teach)+main('role','Try this at the table')+home()
 const lead=head+ring+para(q.prompt)
 if(state.verdict){
  const done=missing(m)==null
  return lead+hero(cap(state.verdict==='yes'?'That works':'Walk through it')+para(q.why))+
   (state.verdict!=='yes'?main('retry','Try again'):done?main('journey','Review my readiness'):main('rehearse','Next table skill'))+home()
 }
 return lead+q.answers.map((x,i)=>button('seat-'+i,x)).join('')+button('guide','Explain this first','textBtn full')+home()
}
function exam(m,s){
 const n=bag(m).night
 if(!validNight(n))return hero(cap('Graduation table')+title('Five shuffled hands')+para('Play without hints. Afterwards, explain the price at one of your decisions. Your chip balance never affects the assessment.')+main('graduate','Set up Poker Night'))+home()
 const p=n.price
 const review=n.started===s?.started&&s.ended&&s.log?.some(h=>h.num===p.hand&&h.decisions?.[p.index])?btn('snapshot:'+p.hand+'-'+p.index,'Review the original decision','secondary full'):''
 const challenge=cap('Poker Night · Five hands · '+n.decisions+' decisions')+title('Hand '+p.hand+' · What did it cost to stay in?')+
   para('The highest bet this round was '+p.target+'. You had put in '+p.bet+' this round and had '+p.stack+' left.')
 const yes='Match the gap, up to my remaining stack.'
 const choices=rotate([yes,'Pay the whole pot.','Count what I put in on earlier rounds too.'],p.hand%3)
 return challenge+(n.explained?hero(cap('You identified the price')+para(priceWhy(p)))+review+main('journey','See my readiness'):
  para('Which rule tells you the price?')+choices.map((v,i)=>button(v===yes?'price-ok':'price-'+i,v)).join('')+button('price-help','Explain with my numbers','textBtn full'))+
  button('graduate','Set up another Poker Night')+home()
}
const priceWhy=p=>'Subtract '+p.bet+' from '+p.target+'. '+(p.call?'You could match up to '+p.stack+' chips. The cost was '+p.call+'.':'The gap was zero, so you could check for free.')+' Earlier rounds affect the pot, never the gap.'
function ready(m){
 const n=bag(m).night
 const taught=explanations.filter(x=>count(bag(m).spoken?.[x.key])>0).length
 const practised=passed(m).length
 const rows=levels.map(([label,keys],i)=>{
  let seen=keys.filter(k=>demonstrated(m.skills[k])).length,total=keys.length
  if(i===7){total++;seen+=Number(practised===rehearsalCount)}
  if(i===8){total=1;seen=Number(!!validNight(n))}
  if(i===9){total=3;seen=Math.min(2,taught)+Number(!!validNight(n)&&n.explained===true)}
  return {label,keys,seen,total,done:seen===total}
 })
 return {rows,practised,taught,completed:rows.filter(r=>r.done).length}
}
function journey(m){
 const {rows,practised,taught,completed}=ready(m)
 return hero(cap('Readiness · '+completed+' of 10 milestones')+title(completed===10?'Ready to try a friendly game':'Your path to poker night')+
   '<progress value="'+completed+'" max="10" aria-label="Readiness milestones"></progress>'+
   fade('A skill counts after two verified answers on fresh examples and an independent or retained rating. This is a practice guide, not a guarantee.'))+
  rows.map((r,i)=>'<details><summary><span>'+(i+1)+' · '+r.label+'</span><small>'+(r.done?'Done':r.seen+' / '+r.total)+'</small></summary>'+
    r.keys.map(k=>link('lesson-'+k,skills[k].title,escapeText(summary(m,k).split(' · ').slice(1).join(' · ')))).join('')+
    (i===7?link('rehearse','Run a home game',practised+' of '+rehearsalCount+' practical steps'):i===8?link('exam','Poker Night','Play five hands without coaching'):i===9?link('teach','Correct the coach',Math.min(2,taught)+' of 2 different ideas explained')+link('exam','Explain one decision','Work out your cost to stay in'): '')+'</details>').join('')+home()
}
function dashboard(m,s){
 const items=dailyPlan9(m)
 const r=ready(m)
 const completed=validNight(bag(m).night)
 return hero(cap('Five minutes today')+title(items[0].label)+
  '<ol>'+items.map(x=>'<li>'+skills[x.key].title+'</li>').join('')+'</ol>'+
  fade('Go at your own pace. Finish the current example when time is up.')+main('plan','Start five minutes'))+
  (completed&&!bag(m).night.explained?link('exam','Revisit Poker Night','Explain a choice from your last five hands'):'')+
  link('teach','Teach the coach','Find the mistake and explain it in your own words')+
  link('rehearse','Run a home game','Dealing, chips and etiquette · '+r.practised+' of '+rehearsalCount)+
  link('journey','Poker night readiness',r.completed+' of 10 milestones')+
  link('exam','Graduation table',completed?'Review your assessment':'Try five hands without hints')
}
export function academyPanel(m,state={},session){
 let html
 switch(state.page){
 case 'teach':html=teachPanel(m,state);break
 case 'rehearse':html=rehearsePanel(m,state);break
 case 'journey':html=journey(m);break
 case 'exam':html=state.tip&&validNight(bag(m).night)?title('Follow the price')+para(priceWhy(bag(m).night.price))+main('exam','Try explaining it')+home():exam(m,session);break
 default:html=dashboard(m,session)
 }
 return '<section class="academy9">'+html+'</section>'
}
export function academyAction(m,state,arg,session,words='',now=Date.now()){
 if(session?.sim||session?.mode==='night'&&!session?.ended||typeof arg!=='string')return
 const change=next=>{for(const k of Object.keys(state))delete state[k];Object.assign(state,next)}
 if(!arg||arg==='home')return change({})
 if(arg==='plan'){
  const keys=dailyPlan9(m,now).map(x=>x.key),end=now+300000
  put(m,{plan:{end,keys}})
  return {lesson:keys[0],plan:end}
 }
 if(arg.startsWith('lesson-')&&keyOk(arg.slice(7)))return {lesson:arg.slice(7)}
 if(arg==='journey'||arg==='exam')return change({page:arg})
 if(arg==='graduate'&&state.page==='exam')return {graduate:true}
 if(arg==='teach'||arg==='again'){
  const key=nextExplanation(m,arg==='again'?state.key:null).key
  return change({page:'teach',key,turn:(count(bag(m).spoken?.[key])+explanations.findIndex(x=>x.key===key))%2})
 }
 if(arg==='rehearse'||arg==='retry'&&state.page==='rehearse'){
  const turn=(count(bag(m).turn)+1)%120
  put(m,{turn})
  const index=arg==='retry'?state.index:missing(m)??(turn%rehearsalCount)
  return change({page:'rehearse',index,turn})
 }
 if(state.page==='exam'&&validNight(bag(m).night)&&!state.tip){
  const n=bag(m).night
  if(n.explained)return
  if(arg==='price-ok')put(m,{night:{...n,explained:true}})
  else if(['price-help','price-0','price-1','price-2'].includes(arg))state.tip=true
  return
 }
 if(!['teach','rehearse'].includes(state.page)||state.verdict)return
 if(arg==='role'||arg==='guide'){state.ready=arg==='role';return}
 if(!state.ready)return
 if(state.page==='teach'){
  const k=state.key
  if(!explanations.some(q=>q.key===k))return
  if(arg==='compare'){
   state.draft=String(words||'').trim().slice(0,240)
   return
  }
  if(!['reason-yes','reason-no'].includes(arg))return
  state.verdict=arg.slice(7)
  if(state.verdict==='yes'){
   const spoken=Object.fromEntries(explanations.map(q=>[q.key,Math.min(10000,count(bag(m).spoken?.[q.key])+Number(q.key===k))]))
   put(m,{spoken})
  }
 }else if(/^seat-[012]$/.test(arg)){
  const q=rehearsal9(state.index,state.turn)
  if(!q)return
  state.verdict=q.answers[Number(arg.slice(5))]===q.correct?'yes':'no'
  if(state.verdict==='yes'&&!passed(m).includes(state.index))put(m,{passed:[...passed(m),state.index]})
 }
}
