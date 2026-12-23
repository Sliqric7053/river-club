// Device-only notebook. Store observations, never a game snapshot, result,
// projected win rate, opponent cards, bot personality or model-generated diagnosis.
const players=['','Maya','Theo','Jules','Nico','Ivy']
const streets={preflop:'Before the flop',flop:'Flop',turn:'Turn',river:'River'}
const actions={check:'Check',fold:'Fold',call:'Call',raise:'Raise to',bet:'Bet'}
const topics={
 spent:['call','Earlier chips','Were you trying to recover chips you had already put in?','Earlier chips stay in the middle either way. Imagine someone else put them there. Would you still pay the new price?'],
 price:['call','The price to stay','Did you use the whole pot as the amount to call?','The pot contains everyone’s chips. To call, match the highest bet this round, subtracting what you already paid this round. Your remaining chips cap the cost.'],
 last:['streets','The last shared card','Were you counting on seeing one more card after the river?','The fifth shared card is the river. No more cards are coming. Which hands can your best five beat now?'],
 outcome:['reads','Results and decisions','Did the result decide whether you felt the move was good?','Go back to the moment before the result. List two hands a rival could have held. Would you make the same choice against both?'],
 sure:['danger','A strong hand','Did that hand feel impossible to beat?','Try to build a stronger hand from two unseen cards and the shared cards. A possibility alone cannot tell you what anyone holds.'],
 draw:['outs','Cards that help','Were you expecting an improvement to guarantee a win?','A card can help another player too. Think of one card that helps you, then check whether it could give someone a stronger hand.'],
 pair:['danger','A favourite pair','Did you base your decision mainly on your starting pair?','Look at the shared cards again. What could someone make with just one of them? Try to find a stronger hand and a weaker one.'],
 high:['danger','A high shared card','Was one higher card the main reason you folded?','A higher card can help someone, but they still need a matching card or a stronger combination. What other clues were visible?'],
 odds:['odds','The price and the pot','Were you weighing the price against what you might win?','If nobody bets again, compare the cost of a call with the pot after that call. Then ask how often you would need to win to cover the cost.'],
 position:['position','Acting order','Did you decide mainly by who would act next?','A player behind you can change the price. Look for anyone who still has chips and a decision to make.'],
 bluff:['reads','Reading a bluff','Were you relying on someone having a weak hand?','A bet can mean several things. Which strong hand might take the same action? What did you actually observe?'],
 value:['range','Getting paid','Did you have a weaker hand in mind that might pay?','Think of one weaker hand that could call and one stronger hand that could raise. What amount could both afford?'],
 uncertain:['call','Feeling unsure','Was the price to keep playing unclear?','First ask how many more chips would keep you in. If the answer is zero, you can check for free.'],
}
const maxEntries=40, maxHands=48
const count=n=>Number.isSafeInteger(n)&&n>=0
const validKey=r=>count(r?.started)&&count(r?.num)&&r.num>0
const handID=r=>r.started+'/'+r.num
const entryID=r=>handID(r)+'/'+r.index
const str=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n):''
const list=(v,n)=>Array.isArray(v)?v.slice(-n):[]
const confidence=c=>['low','high'].includes(c)?c:null
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const validSeat=i=>Number.isInteger(i)&&i>=1&&i<players.length

// These are topics to ask about. A mention, a low-confidence choice or even
// two repeated phrases are never scored as an error or as proof of mastery.
function topicOf(e){
 const s=e.reason.toLowerCase().replace(/[’']/g,'')
 if(/\b(unsure|no idea|dont know|guessing|idk)\b/.test(s))return 'uncertain'
 if(/\b(ignore|irrelevant|doesnt matter|shouldnt matter|wont chase|cant get|not because|dont count|forget|not|never|dont)\b/.test(s))return ''
 if(/\b(won|lost|winning|losing|i win|i lose)\b/.test(s))return 'outcome'
 if(e.action==='call'&&/\b(already (?:paid|spent|invested|put|committed)|too much in|invested|committed|chips back|money back)\b/.test(s))return 'spent'
 if(e.action==='call'&&/\b(?:match|call|pay) (?:the |this |whole |entire )*pot\b(?! odds)/.test(s))return 'price'
 if(/\b(draw|next card|another card|outs?|hit my|improve)\b/.test(s))return e.street==='river'?'last':'draw'
 if(/\b(guarantee\w*|always wins?|cant lose|must win)\b/.test(s))return 'sure'
 if(e.action==='fold'&&/\b(overcard|high card|higher card|king on|ace on)\b/.test(s))return 'high'
 if(/\b(pair|pocket (?:aces|kings|queens|jacks)|two (?:aces|kings|queens|jacks))\b/.test(s))return 'pair'
 if(/\b(pot odds|price|compared to the pot)\b/.test(s))return 'odds'
 if(/\b(position|last to act|go first)\b/.test(s))return 'position'
 if(/\b(bluff|bluffing)\b/.test(s))return 'bluff'
 if(/\b(get called|weaker|worse)\b/.test(s)&&['bet','raise'].includes(e.action))return 'value'
 return ''
}

function restoreEntry(r){
 if(!validKey(r)||!count(r.index)||!count(r.at)||!count(r.amount)||!Object.hasOwn(streets,r.street)||!Object.hasOwn(actions,r.action))return null
 const reason=str(r.reason,320),sure=confidence(r.confidence)
 if(!reason&&!sure)return null
 return {started:r.started,num:r.num,index:r.index,at:r.at,street:r.street,action:r.action,amount:r.amount,reason,confidence:sure,
  check:['yes','no','done'].includes(r.check)?r.check:null}
}
function restoreHand(h){
 if(!validKey(h)||!Array.isArray(h.stats)||h.stats.length<1||h.stats.length>5||
    !h.stats.every(x=>Array.isArray(x)&&x.length===4&&x.every(n=>count(n)&&n<=10000)))return null
 return {started:h.started,num:h.num,stats:h.stats.map(x=>x.slice())}
}
const unique=(arr,restore,id)=>[...new Map(arr.map(restore).filter(Boolean).map(r=>[id(r),r])).values()]
export function restoreInsight(source){
 return {
  entries:unique(list(source?.entries,maxEntries),restoreEntry,entryID),
  hands:unique(list(source?.hands,maxHands),restoreHand,handID),
  notes:players.map((_,i)=>i&&Array.isArray(source?.notes)?str(source.notes[i],320):'')
 }
}
const read=m=>restoreInsight(m?.insight9)

export function recordInsight(m,s,move,certainty,now=Date.now()){
 if(!m||!validKey(s)||s.sim||!move||!Array.isArray(s.decisions)||!Array.isArray(s.g?.history))return false
 const index=s.decisions.indexOf(move)
 if(index<0)return false
 // Public action order is the replay anchor. Only act() produces this record.
 const a=s.g.history.filter(e=>e?.seat===0&&Object.hasOwn(actions,e.type))[index]
 if(!a||!(a.type===move.action?.type||a.type==='bet'&&move.action?.type==='raise'))return false
 const entry=restoreEntry({started:s.started,num:s.num,index,at:now,action:a.type,street:a.street,
  amount:a.type==='raise'||a.type==='bet'?a.to:a.amount,reason:move.reasonText||move.reason,confidence:certainty})
 if(!entry)return false
 const book=read(m)
 if(book.entries.some(r=>entryID(r)===entryID(entry)))return false
 book.entries=[...book.entries,entry].slice(-maxEntries)
 m.insight9=book
 return true
}

// Count actions on completed deals only. Blind postings, refunds, replay
// branches and cards are irrelevant. Each slot is [press, call, check, fold].
export function observeHand(m,s){
 if(!m||!validKey(s)||s.sim||!s.g?.result||!Array.isArray(s.g.history)||!validSeat(s.n-1))return false
 const book=read(m)
 if(book.hands.some(h=>handID(h)===handID(s)))return false
 const stats=Array.from({length:s.n-1},()=>[0,0,0,0])
 for(const e of s.g.history){
  if(!validSeat(e?.seat)||e.seat>=s.n||!Object.hasOwn(actions,e.type)||!Object.hasOwn(streets,e.street))continue
  const i=e.type==='fold'?3:e.type==='check'?2:e.type==='call'?1:0
  stats[e.seat-1][i]++
 }
 const hand=restoreHand({started:s.started,num:s.num,stats})
 if(!hand)return false
 book.hands=[...book.hands,hand].slice(-maxHands)
 m.insight9=book
 return true
}
function seatStats(book,seat){
 const rows=book.hands.map(h=>h.stats[seat-1]).filter(x=>x?.some(n=>n>0))
 const [press,call,check,fold]=rows.reduce((a,x)=>x.map((n,i)=>n+a[i]),[0,0,0,0])
 return {press,call,check,fold,total:press+call+check+fold,hands:rows.length}
}
export function seatRead(m,seat){
 if(!validSeat(seat))return ''
 const {press,total,hands}=seatStats(read(m),seat)
 if(!hands)return 'No decisions observed in completed hands yet.'
 return players[seat]+' bet or raised on '+press+' of '+total+' decisions across '+hands+(hands===1?' hand.':' hands.')
}

function recurring(book){
 const seen=new Set(),pending=[]
 for(let i=book.entries.length-1;i>=0;i--){
  const latest=book.entries[i],topic=topicOf(latest)
  if(!topic||seen.has(topic))continue
  seen.add(topic)
  const evidence=[],hands=new Set()
  for(let j=i;j>=0;j--){
   const r=book.entries[j]
   if(topicOf(r)!==topic)continue
   if(r.check==='no'||r.check==='done')break
   if(!hands.has(handID(r))){evidence.push(r);hands.add(handID(r))}
  }
  if(evidence.length>=2)pending.push({topic,evidence,confirmed:evidence.some(r=>r.check==='yes')})
 }
 return pending.find(p=>p.confirmed)||pending[0]
}
// Narrow, non-text summary for contextual practice. Keep the notebook local.
export function insightCue(m){
 const p=recurring(read(m))
 if(!p)return null
 return {skill:topics[p.topic][0],topic:p.topic,hands:p.evidence.length,confirmed:p.confirmed}
}
export function insightPrompt(m){
 const p=insightCue(m)
 return p?(p.confirmed?topics[p.topic][3]:topics[p.topic][2]):''
}

const button=(arg,title,cls='secondary full',extra='')=>'<button type="button" class="'+cls+'" data-do="insight9" data-arg="'+arg+'" '+extra+'>'+title+'</button>'
const tab=(arg,title,on)=>button(arg,title,on?'selected':'','aria-pressed="'+on+'"')
function available(e,s){
 if(!s||s.sim||s.started!==e.started)return false
 const hand=s.num===e.num?s:s.log?.find(h=>h.num===e.num)
 return !!hand?.decisions?.[e.index]
}
function entry(e,s){
 const label=actions[e.action]+(e.amount?' '+e.amount:'')
 const day=e.at<8640000000000000?new Date(e.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''
 return '<article class="rcEntry"><small>'+day+' · Hand '+e.num+' · '+streets[e.street]+'</small><div><b>'+label+'</b>'+
  (e.confidence?' · '+(e.confidence==='high'?'Felt sure':'Felt unsure'):'')+'</div>'+
  (e.reason?'<p>“'+escape(e.reason)+'”</p>':'')+
  (available(e,s)?button('replay-'+e.num+'-'+e.index,'Review this decision','textBtn'):'')+'</article>'
}
function journal(book,s){
 const focus=recurring(book),recent=book.entries.slice().reverse()
 if(!recent.length)return '<h3>What went into your decision?</h3><p>When the table asks for a reason, pick one or explain in your own words. After you play, you can revisit that choice here.</p><small>Try asking yourself what you would pay now, even if you had no chips in the pot yet.</small>'
 let html=''
 const shown=focus?focus.evidence.slice(0,2):[]
 if(focus){
  const [,title,question,idea]=topics[focus.topic]
  html+='<div class="note"><strong>'+title+' · '+focus.evidence.length+' hands</strong>'+
    (focus.confirmed?'<p>'+idea+'</p>':'<p>I noticed a link between these reasons. '+question+'</p>')+
    shown.map(e=>entry(e,s)).join('')+
    (focus.confirmed?button('practice','Practise this idea','primary full')+button('done','Set this reminder aside','textBtn full'):
      '<div class="rcPair">'+button('yes','Yes, explore it','preset')+button('no','That’s different','preset')+'</div>')+'</div>'
 }else{
  const prev=recent.find(r=>r.check)
  if(prev)html+='<p role="status">'+(prev.check==='no'?'I’ll leave that interpretation out.':'Reminder set aside. Your decisions stay in the journal.')+'</p>'
  html+='<h3>What did you know then?</h3><p>Revisit the reason before looking at how the hand ended. Would your decision change if the price doubled?</p>'
 }
 const remaining=recent.filter(e=>!shown.includes(e))
 if(remaining.length)html+='<h4>'+(focus?'Other decisions':'Recent decisions')+'</h4>'+remaining.slice(0,4).map(e=>entry(e,s)).join('')
 if(remaining.length>4)html+='<details><summary>Earlier reasons</summary>'+remaining.slice(4).map(e=>entry(e,s)).join('')+'</details>'
 return html+'<small>Up to 40 choices on this device. Only decisions still in the current session’s history can be replayed. Reasons never affect your score.</small>'
}

function opponents(book,m,state,s){
 const seat=validSeat(state.seat)?state.seat:1,who=players[seat]
 const {press,call,check,fold,total,hands}=seatStats(book,seat)
 const tabs=players.slice(1).map((name,i)=>tab('seat-'+(i+1),name,seat===i+1)).join('')
 const question=hands<3?'Watch what '+who+' does when someone else bets. One move tells you very little.':
  press>call?'What could explain those bets besides a strong hand?':'When someone bets, does '+who+' usually match the price or leave the hand? Watch the next few deals.'
 return '<div class="rcOpponents" role="group" aria-label="Select a player">'+tabs+'</div><h3>'+who+(s?.n<=seat?' · Away from table':'')+'</h3>'+
  '<p>'+seatRead(m,seat)+'</p>'+
  (total?'<div class="rcTally">'+[['Bet or raise',press],['Call',call],['Check',check],['Fold',fold]].map(([label,n])=>'<div><b>'+n+'</b>'+label+'</div>').join('')+'</div>':'')+
  '<p>'+question+'</p><label for="note9">My notes on '+who+'</label>'+
  '<textarea id="note9" maxlength="320" rows="3" autocomplete="off" placeholder="What caught your eye?">'+escape(book.notes[seat])+'</textarea>'+
  '<small>Private to this browser. Notes are included in your memory export. The counts use public actions from the last 48 completed hands, excluding forced bets and simulations.</small>'+
  button('save','Save note','primary full')+
  (state.saved?'<div role="status">'+(book.notes[seat]?'Note saved.':'Note cleared.')+'</div>':'')
}
export function insightPanel(m,state={},session){
 const book=read(m),people=validSeat(state.seat)
 return '<section class="rcInsight"><div class="segment">'+tab('journal','My reasoning',!people)+tab('players','Opponents',people)+'</div>'+
  (people?opponents(book,m,state,session):journal(book,session))+'</section>'
}
export function insightAction(m,state,arg,session,value){
 if(typeof arg!=='string')return
 const book=read(m)
 state.saved=false
 if(arg==='journal')state.seat=0
 else if(arg==='players')state.seat=validSeat(state.seat)?state.seat:1
 else if(/^seat-[1-5]$/.test(arg))state.seat=Number(arg.slice(5))
 else if(arg==='save'&&validSeat(state.seat)&&typeof value==='string'){
  book.notes[state.seat]=str(value,320)
  m.insight9=book
  state.saved=true
 }else if(/^replay-\d+-\d+$/.test(arg)){
  const id=arg.slice(7)
  if(book.entries.some(r=>available(r,session)&&r.num+'-'+r.index===id))return {replay:id}
 }else{
  const focus=recurring(book)
  if(!focus)return
  if(arg==='practice'&&focus.confirmed)return {lesson:topics[focus.topic][0]}
  if(focus.confirmed?arg==='done':arg==='yes'||arg==='no'){
   focus.evidence[0].check=arg
   m.insight9=book
  }
 }
}
