import {skills, stateNames, summary, due, recommend, guidance, reviewAt, formatEvidence, interventionEvidence, calibration, teachingStyle} from './memory.js'

const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button = (route,label,css='secondary full')=>'<button type="button" class="'+css+'" data-do="'+route+'">'+esc(label)+'</button>'
const practice = key=>button('learn:'+key,'Practise · '+skills[key].title)
const date = n=>new Date(n).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const stages=['','Show me','Guide me','Test first','Observe','Independent play']
const percent = n=>Math.round(n*100)+'%'
const styleName={visual:'Show me',brief:'Keep it short',detail:'Explain in depth'}
const intensityName={adaptive:'Adaptive',guided:'Guided',quiet:'Watch me',think:'Think with me'}

export function welcome(m,now=Date.now()){
  const recall=due(m,now)[0],next=recommend(m,now)
  const last=m.events.findLast(e=>e.kind!=='reason'&&e.kind!=='schedule')
  const title=k=>skills[k].title.toLowerCase()
  if(recall&&m.skills[recall].scheduled&&m.skills[recall].scheduled<=now){
    return 'You asked to revisit '+title(recall)+'. '+(next!==recall?'Start with '+title(next)+'?':
      m.skills[recall].verified?'Try a fresh example again?':'Want to explore it together?')
  }
  if(!last)return m.events.some(e=>e.kind==='reason')?'You saved a reason for a decision. Find it under Recent learning, or start with a single card.':'New to poker? Start with a single card. You can ask for help at any time.'
  const focus=m.skills[next].misconceptions.find(x=>x.count>1&&!x.resolved&&!x.checks)
  if(focus&&m.preferences.intensity!=='quiet'){
    const count=focus.count===2?'twice':'in '+focus.count+' examples'
    if(focus.name==='Suit versus colour')return 'Colour and suit came up '+count+'. Want to compare the shapes again?'
    if(focus.name==='Sequence versus suit')return 'Straights and flushes came up '+count+'. Want to spot the difference?'
    if(focus.name==='Pot versus call')return 'Want to check how much of a bet you still need to match?'
  }
  const start=last.kind==='attempt'&&last.correct&&!last.assistance&&last.confidence!=='low'&&last.fresh?
    'You answered a question on '+title(last.key)+' alone. ':'Last time we explored '+title(last.key)+'. '
  return start+(recall?'Try '+title(next)+' again before we play?':'Ready for another example?')
}

// These observations are local to a single skill. Each coaching episode
// contributes at most one first result per measure, including misses.
function followUp(m,key,now){
  const n=interventionEvidence(m,key,now)
  if(!n.episodes)return ''
  const rate=(result,label)=>result.checks?'<br>'+label+' · '+result.right+' of '+result.checks:''
  return '<br><br><b>After coaching</b>'+
    rate(n.independent,'First new answer right without help')+
    (n.demonstrated?'<br>Two new answers right in a row · '+n.demonstrated+(n.demonstrated===1?' time':' times'):'')+
    rate(n.lighter,'Right with less help on a similar task')+
    rate(n.correction,'Corrected a missed betting rule')+
    rate(n.recall,'Remembered after a break')+
    rate(n.table,'Right at the table without help')+
    (n.pending?'<br>No fresh answer without help · '+n.pending:'')+
    '<br>Up to 16 rounds of coaching in 90 days. Guesses don’t establish understanding.'
}
function methods(m,key,now){
  const tally=formatEvidence(m,key,now)
  const rows=Object.entries(tally).filter(([,n])=>n.attempts).map(([form,n])=>
    '<br>After '+(form==='visual'?'a visual example':'a verbal explanation')+' · '+n.hits+' of '+n.attempts+' right alone'+(n.guesses?' ('+n.guesses+' marked unsure)':''))
  const pick=teachingStyle(m,key,now)
  const cue=pick?' Next time I’ll offer '+(pick==='visual'?'a visual clue':'a different wording')+' in guided practice when it fits.':''
  const question=calibration(m,key,now)
  return (rows.length?rows.join('')+'<br>Recent new examples only. Other practice could have helped too.'+cue:'')+
    (question?'<br>'+question:'')
}
function details(m,key,now){
  const s=m.skills[key]
  const when=reviewAt(s),solo=s.hints[0],guided=s.attempts-solo
  const issues=s.misconceptions.map(x=>'<p>'+esc(x.name)+' · '+x.count+(x.count===1?' example. ':' different examples. ')+
    (x.resolved?'Recalled again after a break.':x.count>1?'Worth checking.':'One observation so far.')+'</p>').join('')
  return '<details><summary><span>'+skills[key].title+'</span><small>'+stateNames[s.state]+'</small></summary>'+
    (s.introduced?'<p>'+summary(m,key,now)+'</p>':'<p>'+esc(skills[key].intro)+'</p>')+
    (when&&when!==s.scheduled?'<small>Review '+(when<=now?'now':date(when))+'</small>':'')+
    (s.scheduled?'<p><small>Requested review · '+(s.scheduled<=now?'ready':date(s.scheduled))+'</small></p>':'')+
    issues+'<p>Next support · '+stages[guidance(m,key,now)]+'</p>'+practice(key)+
    (s.attempts?'<details><summary>How the coach decided</summary><small>Estimated understanding '+percent(s.mastery)+' · Evidence strength '+percent(s.confidence)+
    (solo?'<br>Alone · '+s.independent+' of '+solo:'')+(guided?'<br>With guidance · '+s.assisted+' of '+guided:'')+
    '<br>Distinct examples in recent independent successes '+s.variations.length+' · New situations '+s.transfer+' of '+s.transferAttempts+
    (s.liveHelped?'<br>At the table with help · '+s.liveAssisted+' of '+s.liveHelped:'')+
    (s.lastConfidence?'<br>Last confidence you shared · '+(s.lastConfidence==='low'?'Guessing or unsure':'Sure'):'')+
    '<br>Help requests '+s.help+' · Attempts at hint levels 1–4 '+s.hints.slice(1).join(' / ')+
    '<br>Guessing or unsure '+s.lowConfidence+' · Misses marked sure '+s.highMisses+
    '<br>Delayed checks '+s.retained+' recalled, '+s.misses+' to review'+
    methods(m,key,now)+followUp(m,key,now)+
    (s.lastSuccess?'<br>Last success '+date(s.lastSuccess):'')+
    (s.lastRecall?'<br>Last delayed recall '+date(s.lastRecall):'')+
    '</small></details>':'')+'</details>'
}
const actions={intro:'Introduction',demo:'Demonstration',help:'Help',reason:'Your reasoning',schedule:'Requested practice'}
function log(e){
  const label=actions[e.kind]||(e.correct?'Correct':'Review')+(e.assistance?' · help '+e.assistance:' · alone')
  return '<p><small>'+date(e.at)+' · '+skills[e.key].title+'</small><br>'+label+
    (e.kind==='attempt'&&e.confidence==='low'?' · marked unsure':'')+
    (e.live?' · at the table':e.kind==='attempt'?' · example '+(e.variation+1):e.kind==='schedule'?' · '+date(e.when):'')+
    (e.reason?'<br>'+esc(e.reason):'')+(e.context?'<br><small>'+esc(e.context)+'</small>':'')+(!e.live&&['demo','attempt'].includes(e.kind)?button('revisit:'+e.key+'-'+e.variation,'Revisit example','textBtn full'):'')+'</p>'
}
export function journal(m,now=Date.now()){
  const pick=recommend(m,now)
  const seen=Object.keys(skills).filter(k=>m.skills[k].introduced)
  const unseen=Object.keys(skills).filter(k=>!m.skills[k].introduced)
  return '<div class="rcJournal"><div class="note">'+esc(welcome(m,now))+practice(pick)+'</div>'+
    (seen.length?'<details><summary>Skills explored <small>'+seen.length+'</small></summary>'+seen.map(k=>details(m,k,now)).join('')+'</details>':'')+
    (unseen.length?'<details><summary>Still to explore <small>'+unseen.length+'</small></summary>'+
      unseen.map(k=>details(m,k,now)).join('')+'</details>':'')+
    (m.events.length?'<details><summary>Recent learning</summary>'+m.events.slice(-20).reverse().map(log).join('')+'</details>':'')+
    '<details><summary>Coaching preferences</summary>'+
    button('memory:style','Explanations · '+styleName[m.preferences.style])+
    button('memory:intensity','Coaching · '+intensityName[m.preferences.intensity])+
    '<p><small>Tap either setting to cycle through the options.</small></p></details>'+
    '<details><summary>About your memory</summary><p>These are rough estimates. A single answer cannot show mastery. Independent answers in varied hands and after a break provide stronger evidence. Table checks count only when you answer a rules question. Your chip balance and reasons never count as right or wrong.</p>'+
    '<p>Your full record stays in this browser. Optional browser-local AI can interpret teaching prompts with a limited context. Your export includes skill totals, preferences, recent exercises, support and follow-up checks, academy results, opponent observations, notes and reasons you saved. River Club does not save your chat.</p>'+
    button('memory:export','Export learning record')+button('memory:reset','Reset learning record','textBtn full')+'</details></div>'
}

// Reasons suggest a question, never a diagnosis or a score. A player can hold
// a different strategy even when both explanations lead to the same action.
function reflectOn(reason){
  if(!reason)return null
  const topics=[
    [/already|committed|invested|put in|spent/i,'odds','Would the price still work if someone else had put in those earlier chips?'],
    [/chase a draw|next card|improv|outs/i,'chance','Could the card you want improve a rival’s hand as well?'],
    [/position|last to act/i,'position','Who could still raise after your turn?'],
    [/price|cost|odds|afford|cheap|expensive/i,'odds','What would the pot hold after you added the price of a call?'],
    [/trap|bluff|get called|make them fold/i,'reads','Which weaker hands would call, and which stronger ones would fold?'],
    [/may lead|strong|ahead/i,'danger','Could another player already hold a stronger five?']
  ]
  const match=topics.find(([test])=>test.test(reason))
  return match?{key:match[1],question:match[2]}:null
}
export function recapLearning(m,since=Date.now()-86_400_000,now=Date.now()){
  const recent=m.events.filter(e=>e.at>=since && e.at<=now)
  const attempts=recent.filter(e=>e.kind==='attempt')
  const solved=e=>e.correct&&e.fresh&&!e.assistance&&e.confidence!=='low'
  const good=attempts.findLast(solved)
  const missed=attempts.findLast(e=>!e.correct&&m.skills[e.key].state==='reinforce')
  const issue=Object.keys(skills).flatMap(k=>m.skills[k].misconceptions
    .filter(x=>!x.resolved&&x.count>=2).map(x=>({...x,key:k}))).sort((a,b)=>b.last-a.last)[0]
  const thought=recent.findLast(e=>e.kind==='reason')
  const reason=reflectOn(thought?.reason)
  const next=due(m,now)[0]||issue?.key||missed?.key||reason?.key||
    (thought?.reflection==='revisit'?thought.key:recommend(m,now))
  const recovered=good&&attempts.some(e=>e.key===good.key && (!e.correct||e.assistance) && e.at<good.at)
  const count=good?attempts.filter(e=>e.key===good.key&&solved(e)).length:0
  const independent=good?.live?'You answered a table question without help.':
    good?.recall?'You remembered this after a break.':
    recovered?'You came back to this and solved an example independently.':
    count>1?'You answered correctly '+count+' times without hints.':'You solved an example independently.'
  const insight=good?skills[good.key].title+' · '+independent:
    attempts.some(e=>e.correct&&!e.assistance&&e.confidence==='low')?'You were right while unsure. Try naming the clue on a fresh example.':
    attempts.some(e=>e.correct&&e.assistance)?'You completed an example with help. Try a new one without hints when you’re ready.':
    attempts.some(e=>e.correct)?'You got a familiar example right. Try a different one next.':
    attempts.length?'Try changing just one card or chip stack and predict what will change.':''
  const reflect=attempts.length?calibration(m,attempts.at(-1).key,now):''
  return '<div class="note"><strong>Next practice</strong>'+
    (insight?'<p>'+insight+'</p>':'')+
    (thought?.reflection==='considered'&&!good?'<p>You explained a decision in your own words. What information could change your mind?</p>':'')+
    (issue?'<p>Worth checking · '+esc(issue.name)+' came up in '+issue.count+' different examples.</p>':'')+
    (reflect&&!issue?'<p>'+esc(skills[attempts.at(-1).key].title)+' · '+reflect+'</p>':'')+
    '<small>'+esc(next===reason?.key?reason.question:skills[next].alternate)+'</small>'+practice(next)+'</div>'
}

