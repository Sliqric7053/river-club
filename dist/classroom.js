import {btn,row,teach} from './ui.js'
import {skills,prerequisite,probe,due,recommend,weakest,summary} from './memory.js'
import {concepts} from './coach.js'
import {face} from './deck.js'
import {rail} from './rail.js'
import {piles} from './ceramic.js'
import {cardName,ranks,symbol,suits,shorthand} from './art.js'
import {keys} from './learning.js'
import {validate,visibleRows} from './course.js'

const main=(action,label)=>btn(action,label,'primary full')
const second=(action,label)=>btn(action,label,'secondary full')
const link=(action,label)=>btn(action,label,'textBtn')
const line=s=>s?'<p>'+teach(s)+'</p>':''
export function catalog(m,topic){
 const item=k=>row('learn:'+k,'',skills[k].title,m.skills[k].introduced?summary(m,k):'See an example and try it')
 const topics=concepts.map((c,i)=>row('drill:'+i,'',c.title)).join('')
 if(topic!=null){
  const list=keys.filter(k=>k!=='duel'&&skills[k].topic===topic)
  return [concepts[topic].title,list.map(item).join('')+(topic===0?row('ranks','Layers','Hand rankings','Explore all ten hands'):'')+row('diagnostic','Target','Try without help')]
 }
 const review=due(m),next=recommend(m)
 return ['Quick Challenges',
  (review.length?row('learn:'+review[0],'History','Ready to recall · '+skills[review[0]].title,review.length+' due for review'):
   !m.events.length?row('learn:suit','GraduationCap','Start from zero','What do the number and symbol mean?'):row('learn:next','Target','Continue · '+skills[next].title,summary(m,next)))+
  row('plan','Target','Five minutes of practice','Mix new examples and skills due for review')+
  row('diagnostic','Spade','I know some poker','Try a skill without a lesson first')+
  (m.events.length?row('learn:weak','History','Work on a weak spot',skills[weakest(m)].title):'')+
  '<h4>Pick a topic</h4>'+row('drill:12','Spade','Who wins?','Compare each player’s best five cards.')+topics]
}
export function diagnostic(){
 return ['Try without help',line('Pick a skill. Show what you know with a fresh example. If the idea is new, you can learn it first or skip it without losing progress.')+keys.map(k=>row('test:'+k,'',skills[k].title)).join('')]
}
let cabinet
function felt(){
 // The same frame and felt as the main table, with separate SVG IDs.
 return cabinet??='<svg class="lessonFelt" aria-hidden="true" viewBox="0 0 390 514" preserveAspectRatio="none">'+rail(390,514,true).replaceAll('id="rc','id="studyrc').replaceAll('#rc','#studyrc')+'</svg>'
}
const watching=l=>l.step==='intro'||l.step==='demo'
const active=l=>!watching(l)&&!l.result
const lit=l=>l.result||l.hint>=3||l.step==='demo'
const completion=q=>['straight','sequence','flush'].includes(q.key)
const heading=text=>'<h3>'+teach(text)+'</h3>'
function deal(l,r,j){
 const {q,selected,result,step}=l
 const work=active(l)
 const sort=q.type==='sort',chosen=sort&&selected.includes(j)
 const prefix=chosen?(selected.indexOf(j)+1)+' · ':''
 const label=prefix+(sort?r.label:teach(r.label))
 const cards=r.cards.map((c,i)=>{
  // The top row after a replacement is a preview, not a second choice.
  const k=q.type==='cards'&&(!completion(q)||j>0)?q.options.indexOf(c):-1
  const on=k!==-1&&selected.includes(k)
  const focus=r.focus?.includes(i)&&!(q.key==='kicker'&&work)
  const solved=result&&k!==-1
  const correct=solved&&(result.correct?on:q.answer.includes(k))
  // Honour equally strong five-card selections even if the evaluator chose
  // a different physical card for one rank. Never light a sixth card.
  const highlight=!solved&&lit(l)&&r.light?.includes(i)
  const cls='lessonCard'+(on?' picked':'')+(focus?' target':'')+(highlight||correct?' shines':'')+(result&&on&&!correct?' missed':'')+(q.key==='house'&&(q.index===0||l.organize)&&i===3&&lit(l)?' spaced':'')
  const id='study'+j+'c'+i
  const markup=face(c,id)
  const style='style="--order:'+i+';--swing:'+(i%2?-1:1)+';--offset:'+([2,-1,2,-2,-1][i]||0)+'"'
  const tag=(solved?(correct?'Correct · ':on?'Your choice · ': ''):focus?'Highlighted · ':'')
  const attr='data-card="'+c+'" aria-label="'+tag+cardName(c)+'" '+style
  if(work&&k!==-1)return btn('mark:'+k,markup,cls,attr+' aria-pressed="'+on+'"')
  // During a one-card demonstration, touching the marked card is also a
  // shortcut for the same reversible change as the visible button.
  if(step==='demo'&&focus&&['suit','rank'].includes(q.key)&&r.cards.length===q.rows[0].cards.length){
   const label=(l.change?'Restore the example':'Change the '+q.key)+' · '+cardName(c)
   return btn('aid:change',markup,cls,'data-card="'+c+'" aria-label="'+label+'" '+style)
  }
  return '<span role="img" class="'+cls+'" '+attr+'>'+markup+'</span>'
 }).join('')
 const body='<span class="lessonLabel">'+label+'</span><span class="lessonCards" style="--n:'+r.cards.length+'">'+cards+'</span>'
 if(work&&sort)return btn('mark:'+j,body,'lessonRow sortable'+(chosen?' chosen':''),'draggable="true" data-sort="'+j+'" aria-pressed="'+chosen+'"')
 return '<div class="lessonRow">'+body+'</div>'
}
function chips(l,pot){
 if(!pot)return ''
 const {q,selected,result}=l
 const work=q.type==='chips'&&active(l)
 const values=pot.amounts
 const html=values.map((n,i)=>{
  const on=q.type==='chips'&&selected.includes(i)
  const paid=q.type==='chips'&&!l.change&&lit(l)&&q.answer.includes(i)
  const cls='lessonPile'+(on?' picked':'')+(paid?' shines':'')
  const body=(result&&paid?'✓ ':result&&on?'× ':'')+pot.labels[i]+'<svg viewBox="-50 -42 100 72" aria-hidden="true">'+(n?piles(n,0,9,74,'lessonStack'+i):'')+'</svg><b>'+n+'</b>'
  return work?btn('mark:'+i,body,cls,'aria-pressed="'+on+'"'):'<span class="'+cls+'">'+body+'</span>'
 }).join('')
 const total=selected.reduce((sum,i)=>sum+values[i],0)
 return '<div class="lessonPiles">'+html+'</div>'+(work?'<div class="lessonSum">Together · '+total+'</div>':'')
}
function anatomy(l,rows){
 if(!['suit','rank'].includes(l.key)||!(lit(l)||l.step==='intro'))return ''
 const r=rows[0]
 if(!r.focus?.length)return ''
 const c=r.cards[r.focus[0]]
 return '<div class="anatomy"><span>Rank <b>'+(ranks[c[0]]||c[0])+'</b></span><span>Suit <b>'+symbol[c[1]]+' '+suits[c[1]]+'</b></span><span>Colour <b>'+('hd'.includes(c[1])?'Red':'Black')+'</b></span></div>'
}
function display(l){
 const {q,change}=l
 const run=completion(q)
 const simple=run&&!change&&(l.step==='intro'||l.step==='demo'&&q.index===0)
 const rows=visibleRows(q,{changed:change,simple,organized:l.organize,answered:!!l.result,selected:l.selected})
 const cardRows=rows.map((r,j)=>deal(l,r,q.type==='sort'&&!change?q.rows.indexOf(r):j)).join('')
 const noDiagram=!rows.length&&!(change&&q.changedPot||q.pot)
 const seats=noDiagram?'<div class="lessonSeats">'+(change&&q.key!=='position'?q.changeWhy:q.context||q.objective).split(' → ').map(t=>'<b>'+teach(t)+'</b>').join('<span>↓</span>')+'</div>':''
 return '<div class="lessonTable'+(rows.length>2?' compactRows':'')+(change?' switched':simple&&l.step==='demo'&&q.key!=='flush'?' orderRun':'')+'">'+felt()+'<div class="feltZone">'+
  seats+chips(l,change&&q.changedPot?q.changedPot:q.pot)+cardRows+anatomy(l,rows)+'</div></div>'
}
function choices(l){
 const {q,result,selected}=l
 if(q.type!=='choice')return ''
 return '<div class="lessonOptions">'+q.options.map((o,i)=>{
  const on=selected.includes(i)
  const correct=result&&q.answer.includes(i)
  const cls='option'+(on?' picked':'')+(correct?' shines':'')
  if(result)return '<span class="'+cls+'">'+(correct?'✓ ':on?'× ':'')+o+'</span>'
  return btn('mark:'+i,o,cls,'aria-pressed="'+on+'"')
 }).join('')+'</div>'
}
function helpMenu(l){
 const links=link('aid:menu',l.help?'Less help':'Help me')+link('talk','Ask coach')+link('aid:another',l.help?'Let me try another one':'Another one')
 if(!l.help)return '<div class="lessonLinks">'+links+'</div>'
 const items=[]
 if(l.step!=='intro')items.push(['aid:teach',l.result?'Review the lesson':'Teach me first'])
 if(active(l)&&l.hint<4)items.push(['aid:hint','Give me a hint'])
 if(l.step!=='demo')items.push(['aid:refresh','Show me an example'])
 items.push(['aid:lost','I don’t understand'],['aid:alt','Explain differently'],['glossary','Poker dictionary'],['ranks','See hand rankings'])
 if(!l.result)items.push(['aid:flag',watching(l)?'Unclear example · exclude':'Unclear question · exclude'])
 return '<div class="lessonLinks">'+links+'</div><div class="lessonHelp">'+items.map(([a,b])=>link(a,b)).join('')+'</div>'
}
const stages={intro:'Learn',demo:'Demonstration',guided:'Guided practice',test:'On your own',transfer:'Try a new situation',recall:'Recall'}
// Refer to the cards in the reviewed question. For a missed completion,
// the first row is the learner’s replacement, not the original sample.
function followUp(l){
 const {key,q}=l
 const row=q.rows[0]
 if(key==='suit'&&q.changed?.[0]&&q.options.length!==3){
  const before=row.cards,after=q.changed[0].cards
  const i=before.findIndex((c,j)=>c!==after[j])
  if(i>=0&&after[i])return 'If '+shorthand(before[i])+' changes to '+shorthand(after[i])+', which stays the same, suit or colour?'
 }
 if(key==='suit'&&q.options.length===3)return 'The ranks match. Can a different suit make one of these cards stronger?'
 if(key==='flush')return 'Four cards show '+symbol[row.cards[0][1]]+'. What shape does the replacement need?'
 if(key==='order'&&q.misconception==='Sequence versus suit')
  return row&&q.rows.length===1?'Do these cards match by symbol or run in rank order?':'Which row has five matching symbols? Which has five ranks in a row?'
 return ''
}

export function classroom(l,m){
 if(!l||!validate(l.q)||l.q.key!==l.key||!Object.hasOwn(stages,l.step)||!Object.hasOwn(skills,l.goal)||l.change&&l.step!=='demo')return ['Example unavailable',line('This example failed a rules check. It won’t affect your progress.')+main('challenges','Pick another example')]
 const {step,q,key,result,hint,alternate,change}=l
 const before=prerequisite(m,key)
 const tour=watching(l)
 const training=step==='guided'
 const mode=result?'Answer review':l.diagnostic?'Skill check':stages[step]
 const label=(l.excluded?'<p role="status">Excluded the unclear question. It won’t count against you.</p>':l.flagMessage?'<p role="status">'+l.flagMessage+'</p>':'')+'<div class="lessonTop">'+mode+(l.plan?' · '+Math.max(0,Math.ceil((l.plan-Date.now())/60000))+' min left':'')+(key!==l.goal?' · Before '+skills[l.goal].title:'')+'</div>'
 const content=display(l)
 const skill=skills[key]
 const follow=l.plan&&Date.now()>=l.plan?'Review practice':!result?.correct?'Walk me through it':l.assistance?'Try on my own':step!=='transfer'&&step!=='recall'&&!l.diagnostic?'Try a new situation':'Continue learning'
 const style=m.preferences.style
 const baseline=style==='detail'?q.intro+' '+q.alternate:style==='brief'&&key!=='suit'?q.intro.split(/(?<=\.) /).slice(0,2).join(' '):q.intro
 const lead=alternate===1?q.alternate:alternate===2?(change?q.intro:q.hints[hint===2?2:1]):alternate>=3?q.intro:baseline
 const alt=alternate?'<div class="lessonHint">'+line(lead)+(alternate>=2?link('aid:easier',before?'Start with '+skills[before].title:'Back to basics'):'')+'</div>':''
 const context=q.context&&(!change&&(q.pot||q.rows.length)||change&&key==='position'&&q.changed?.length)?'<div class="lessonState">'+teach(q.context)+'</div>':''
 let html=''
 if(tour){
  const first=step==='intro',switchable=q.changed||q.changedPot
  const whole=completion(q)&&q.index===0
  const note=whole?key==='flush'?'All five symbols are hearts. The gaps between ranks don’t matter.':'The numbers 3, 4, 5, 6, 7 follow one another with no gap. The suits can differ.':q.why
  const changedNote=(q.changed??q.rows).length||q.changedPot||q.pot||key==='position'
  html=(first||alternate?line(lead):!change?heading(q.observe):'')+context+content+
   (first?
    (before?line('It helps to know '+skills[before].title.toLowerCase()+' first.')+main('aid:easier','Learn '+skills[before].title.toLowerCase()+' first')+second('aid:show','Show this example'):main('aid:show','Show me how'))+
    link('aid:skip','I know this · Test me'):
    (change&&!changedNote?'':'<div class="lessonHint" role="status">'+line(change?q.changeWhy:note)+'</div>')+
    (q.key==='house'&&!change&&q.index>0?second('aid:organize',l.organize?'Restore the order':'Group equal ranks'):'')+
    (switchable?second('aid:change',change?'Restore the example':q.demo):second('aid:refresh','Show a different example'))+
    main('aid:guided','Practise with guidance')+link('aid:test','Try without hints'))
 }else if(result){
  const diagnostic=result.eligible&&!result.correct?probe(m,key,followUp(l)):''
  const answer=q.type==='sort'?'<p>'+q.answer.map(i=>q.options[i]).join(' → ')+'</p>':''
  const calibrate=l.confidence==='low'&&result.correct?'Try saying the rule in your own words before the next example.':l.confidence==='high'&&!result.correct?'Which clue made you feel sure? Compare it with the explanation above.':''
  html=heading(q.prompt)+context+content+choices(l)+'<div class="lessonHint" role="status"><b>'+(result.correct?'That fits':'Look again')+'</b>'+answer+line(result.why)+line(calibrate)+(diagnostic?line(diagnostic)+link('aid:refresh','Explore this distinction'):'')+'</div>'+alt+
   main('aid:next',follow)+(result.correct?'':link('aid:test','Try another without help'))+
   link('aid:flag','Exclude unclear question')
 }else{
  const guide=hint?q.hints[hint-1]:training?q.hints[0]:''
  const confident=(m.skills[key].attempts%4===2||step==='recall')&&!l.assistance
  html=heading(q.prompt)+context+(key==='order'?'<div class="chartLink">'+link('ranks','See hand rankings')+'</div>':'')+
   (q.type==='choice'?'':'<small>'+q.instruction+'</small>')+content+
   (guide?'<div class="lessonHint" role="status">'+line(guide)+(hint<4?link('aid:hint','Another hint'):'')+'</div>':'')+alt+
   (q.type==='choice'?'<small class="answerCue">'+q.instruction+'</small>':'')+choices(l)+
   (confident?'<div class="lessonLinks"><small>How sure?</small>'+['low','high'].map((k,i)=>btn('certainty:'+k,['Guessing','Sure'][i],'textBtn','aria-pressed="'+(l.confidence===k)+'"')).join('')+'</div>':'')+
   btn('aid:check',q.type==='choice'?'Check answer':'Check · '+l.selected.length+' / '+q.count,'primary full',l.selected.length===q.count?'':'disabled')
 }
 return [skill.title,'<section class="lesson">'+label+html+helpMenu(l)+'</section>']
}
