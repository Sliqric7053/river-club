import {seatRead,insightPrompt} from './insight.js'
import {modes9} from './thinking.js'
import {glossary} from './lessons.js'
import {reference} from './reference.js'
import {reviewMoment,sessionMoment} from './moments.js'
import {journal,recapLearning} from './journal.js'
import {catalog,diagnostic,classroom} from './classroom.js'
import {btn,ib,para,teach,row,mini,fmt} from './ui.js'
import {icon} from './icons.js'
import {view,legal} from './engine.js'
import {evaluate,improvements,compare} from './cards.js'
import {concepts,focus,stage,explain} from './coach.js'
import {modes,names,streets,handInfo,outcome} from './session.js'
import {personas} from './bots.js'
import {shorthand,cardName} from './art.js'

const ask=(name,body)=>'<details><summary>'+name+'</summary>'+para(body)+'</details>'
const head=t=>'<h4>'+t+'</h4>'
const line=(a,b)=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>'
const note=(title,t)=>'<div class="note"><strong>'+title+'</strong>'+teach(t)+'</div>'
const full=(key,text,sub=false)=>btn(key,text,(sub?'secondary':'primary')+' full')
const segment=(key,values,selected,start=0)=>'<div class="segment">'+values.map((v,i)=>btn(key+':'+(i+start),v,selected===i+start?'selected':'','aria-pressed="'+(selected===i+start)+'"')).join('')+'</div>'
const stageNames=['Adaptive','Guided','Think first','On demand']
const examples=['As Ks Qs Js Ts','9d 8d 7d 6d 5d','8h 8s 8c 8d As','Jh Js Jd 2d 2s','Kh Jh 9h 7h 3h','9s 8c 7h 6d 5d','6h 6d 6s Ad 2s','As Ac 7h 7s 9d','Qd Qs Ah 9d 3c','As Kh Tc 5h 3c']
const pct=n=>Number((n*100).toFixed(2))+'%'
const verbs={fold:'folds',call:'calls',raise:'raises to',check:'checks',bet:'bets',sb:'posts small blind',bb:'posts big blind',refund:'gets back'}
function history(g){
 let street='',html=''
 for(const e of g.history){
  if(e.street!==street){
   street=e.street
   html+=head(streets[street])
   if(street!=='preflop')html+=mini(g.board.slice(0,({flop:3,turn:4,river:5})[street]))
  }
  const amount=e.type==='raise'?e.to:e.amount
  const verb=e.seat?verbs[e.type]:verbs[e.type].replace(/^(\w+)s\b/,'$1')
  html+=line(names[e.seat]+' '+verb,(amount?fmt(amount):'')+(e.allIn?' · All-in':''))
 }
 return html
}
function potInfo(g){
 const r=g.result
 if(!r)return head('Chips put in')+g.players.map((p,i)=>line(names[i]+(p.folded?' · folded':''),p.total)).join('')+line('Total',g.pot)
 return r.pots.map((p,i)=>head((i?'Side pot '+i:'Main pot')+' · '+p.amount)+line('Eligible',p.eligible.map(j=>names[j]).join(', '))+line('Won by',p.winners.map(j=>names[j]).join(' & '))).join('')+
 head('Chips returned from pots')+r.payouts.map((v,i)=>v?line(names[i],v):'').join('')+
 (r.pots.some(x=>x.winners.length>1&&x.amount%x.winners.length)?para('Odd chips go clockwise, starting left of the dealer.'):'' )
}
function reasonCard(m){
 const text=m.reasonText?'<p>“'+m.reasonText.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'”</p>':''
 return text+(m.thought?note('Your reason'+(m.reason?' · '+m.reason:''),m.thought):'')
}
function difference(g){
 const r=g.result
 if(!r.showdown)return ''
 const main=r.pots[0],wins=main.winners
 const best=r.evaluations[wins[0]]
 const other=main.eligible.filter(i=>!wins.includes(i)).map(i=>r.evaluations[i]).sort((a,b)=>compare(b,a))[0]
 let why=''
 if(wins.length>1)why='The best five tie in value. Suits and any sixth card cannot break that tie.'
 else if(other&&best.rank!==other.rank)why=best.name+' beats '+other.name.toLowerCase()+'.'
 else if(other){
  const k=best.values.findIndex((v,i)=>v!==other.values[i])
  const kicker=k>0&&[1,3,7].includes(best.rank)||best.rank===2&&k===2
  const rank=v=>({14:'ace',13:'king',12:'queen',11:'jack'})[v]||v
  why='Both hands make '+best.name.toLowerCase()+'. The '+(kicker?'kicker':'first different rank')+' decides it. Compare '+rank(best.values[k])+' with '+rank(other.values[k])+'.'
 }
 return head(r.pots.length>1?'Main pot · winning five':'Winning five')+mini(best.best)+para(why)
}
function review(hand,night=false,m){
 const {g,decisions}=hand,o=outcome(g),net=g.result.payouts[0]-g.players[0].total
 const moment=night||m?.preferences.intensity==='quiet'?null:reviewMoment(hand,m)
 return '<h3>'+o.title+'</h3>'+ (night?'<p>'+o.info+'</p>':para(o.info))+
 (moment&&moment.weight>=0?ask(moment.invite,moment.text):'')+
 (night?'':full('talk','Ask about this hand',true))+line('Your chips in · received',fmt(g.players[0].total)+' · '+fmt(g.result.payouts[0]))+line('Your change', (net>0?'+':'')+fmt(net))+
 (g.board.length?mini(g.board):'')+
 g.players.map((p,i)=>{
 if(i&&(!g.result.showdown||p.folded))return ''
 const score=g.result.evaluations[i]
 return line('<b>'+names[i]+'</b><br><small>'+(p.folded?'Folded':score?.detail||'No showdown')+'</small>',mini(p.cards))
 }).join('')+(night?'':difference(g)+head('Your decisions')+(decisions.length?
 decisions.map((m,i)=>`<div class="note"><strong>${streets[m.snapshot.street]} · ${m.label}</strong>${teach(m.feedback)}${reasonCard(m)}${full('snapshot:'+hand.num+'-'+i,'What did I know?',true)+full('branch:'+hand.num+'-'+i,'What if I played differently?',true)}</div>`).join(''):
 para('The hand ended before you had a choice.'))+
 para('Your decisions are assessed using only what was visible then. One result can be lucky or unlucky.'))+
 '<details><summary>Pot breakdown</summary>'+potInfo(g)+'</details><details><summary>Every action</summary>'+history(g)+'</details>'
}
function gatherDecisions(s){
 const complete=s.log.flatMap(h=>h.decisions)
 return s.g.result?complete:[...complete,...s.decisions]
}
function recap(s,data){
 const n=s.num-(s.g.result?0:1)
 const hits=s.events.filter(e=>e.good),miss=s.events.filter(e=>!e.good)
 const unique=list=>[...new Set(list.map(e=>concepts[e.id].title))].slice(0,3).join(' · ')
 const score=h=>h.decisions.length+h.decisions.filter(m=>m.good===false).length*2+h.g.result.pots.length
 const moment=sessionMoment(s.log,data.mentor)
 const best=s.log.find(h=>h.num===moment?.num)||s.log.find(h=>h.decisions.some(m=>m.good===false))||s.log.slice().sort((a,b)=>score(b)-score(a))[0]
 const recent=gatherDecisions(s)
 const good=recent.find(d=>d.good===true)
 const bad=recent.find(d=>d.good===false)
 return '<div class="band">'+modes[s.mode]+' · '+n+' completed '+(n===1?'hand':'hands')+'</div>'+
 head('What you practised')+para(unique(s.events)||'Following the action and watching the table.')+
 (recent.some(m=>m.reasonText)?head('Your thinking')+para(recent.findLast(m=>m.reasonText).thought||'Your saved reason is available in the hand review.'):'')+
 head('What went well')+para(good?.feedback||(hits.length?unique(hits):'There isn’t enough evidence yet to name a strength.'))+
 head('Worth another look')+para(bad?.feedback||(miss.length?unique(miss):'No clear mistake recorded. Keep testing your decisions over different hands.'))+
 (best?head('One hand to revisit')+(moment?para(moment.text):'')+row('past:'+best.num,'History','Hand '+best.num+' · '+best.g.players[0].cards.map(shorthand).join(' '),outcome(best.g).title):'')+
 (!s.g.result&&s.decisions.length?head('Unfinished hand')+s.decisions.map(m=>note(streets[m.snapshot.street]+' · '+m.label,m.feedback)).join(''):'')+
 (s.log.length?row('history','History','Review all hands'):'')+
 full('modes','Choose a new table')
}
function progress(data){
 const p=data.progress,l=stage(p)
 return '<div class="band">Stage '+l+' of 3 · '+stageNames[l]+'</div>'+para('Two sound decisions or correct answers on a topic build familiarity. Repeated mistakes bring help back. Your chip balance never affects your progress.')+
 concepts.map((c,i)=>{
 const v=p[i],struggle=v.recent.slice(-3).filter(a=>!a).length>=2
 const status=struggle?'Revisit':v.recent.filter(Boolean).length>=2?'Familiar':v.good+v.bad?'Exploring':'Start here'
 return row('topic:'+i,'',i+1+'. '+c.title,status+(v.good+v.bad?' · '+v.good+' sound / '+(v.good+v.bad)+' assessed':''),i===focus(p)?'<small class="gold">Next</small>':'')
 }).join('')
}
function coach(g){
 if(g.actor!==0)return para('Wait until it’s your turn. Watch the actions in order.')+history(g)
 const a=explain(view(g,0))
 return note('What just happened?',a.event)+para(a.short)+para(a.reason)+
 '<div class="band">At the table, say “'+a.say+'”.</div>'+head('Think it through')+
 ask('What do I have?',handInfo(g).detail+'. '+handInfo(g).explanation.replace(/[2-9TJQKA][chds]\b/g,shorthand))+
 ask('What could they have?',a.threat)+ask('Which cards help me?',a.improve)+
 ask('How much am I risking?',a.risk)+ask('Where do I sit?',a.position)+
 full('hand','Show me my hand',true)+full('close','Back to the table')
}
function explore(g){
 const h=handInfo(g),all=[...g.board,...g.players[0].cards]
 const draws=!g.result&&(all.length===5||all.length===6)?improvements(all):null
 return mini(all,h.best)+note(h.detail,h.explanation.replace(/[2-9TJQKA][chds]\b/g,shorthand))+
 (draws?head('Chance of a higher hand category')+line('Next card · '+draws.outs.length+' of '+(52-all.length),pct(draws.next))+
 (all.length===5?line('By the river',pct(draws.byRiver)):'')+
 '<p>These are improvement chances. You could still lose, and a shared card could help everyone. A better kicker alone doesn’t count here.</p>'+
 draws.groups.map(group=>'<p>'+teach(group.name)+'</p><div class="pips">'+group.cards.map(c=>'<span class="tiny '+('hd'.includes(c[1])?'red':'')+'" aria-label="'+cardName(c)+'">'+shorthand(c)+'</span>').join('')+'</div>').join(''):'')+
 row('ranks','Layers','Which hands win?')+full('highlight','Highlight on table')
}
const basics=()=>note('Your goal','Win the pot by making everyone else fold or showing the strongest five cards at the end.')+para('You start with two private cards. The table will reveal up to five shared cards. A hand is one deal. The pot is all the chips everyone has put in.')+concepts.slice(2,4).map(c=>note(c.title,c.lesson)).join('')+
 row('ranks','Layers','See the hands in order')+row('topic:11','Users','Sitting down with friends')+row('glossary','BookOpen','Poker dictionary')
export function panel(key,data,s,ui){
 const [page,x]=key.split(':'),a=Number(x),g=s.g,night=s.mode==='night'&&!s.ended
 const active=s.g.result||s.decisions.length>0||s.log?.length,idx=focus(data.progress)
 const lookup=n=>s.log.find(h=>h.num===n)
 const practiceRow=row('challenges','Target','Quick Challenges','Test a read or a decision. Your table waits.')
 const settings=()=>['sound','voice','haptics','slow','fast'].map((k,i)=>row('pref:'+k,['Volume2','AudioLines','Orbit','Orbit','Gauge'][i],['Sound effects','Spoken coaching','Haptic feedback','Reduce motion','Faster opponents'][i],['','Uses a local English voice, independent of sound effects','On supported devices','',''][i],data.prefs[k]?'<b class="correct">On</b>':'<small>Off</small>')).join('')
 const levelSelector=()=>head('Coaching')+segment('level',stageNames,data.prefs.level)+'<small>Adaptive follows your progress. On demand keeps quiet until you ask.</small>'
 switch(page){
 case 'menu':return ['River Club',s.sim?note('Simulation','The original result and your progress are safe.')+full('return','Return to table')+settings():
 row('modes','Spade','Game modes',modes[s.mode]+' · '+s.n+' players')+
 (night?'':row('talk','AudioLines','Ask the coach','Type or speak a question')+
 row('pace9','Sparkles','Coaching style',modes9[data.mentor.preferences.intensity][0])+
 row('academy9','GraduationCap','Poker night academy','Five minutes · Teach back · Readiness')+
 row('insight9','BookOpen','My notebook','Decisions and opponent notes')+
 row('basics','CircleHelp','How to play')+row('challenges','Target','Quick Challenges')+row('progress','GraduationCap','My learning','12 topics · '+stageNames[stage(data.progress)])+
 row('glossary','BookOpen','Poker dictionary')+row('ranks','Layers','Hand rankings'))+
 row('history','History','Hand history')+row('settings','SlidersHorizontal','Table settings')+
 (s.ended?full('summary','Session review'):full('finish','End session',true))]
 case 'pace9':return ['Coaching style','<p>How should we work through a hand?</p>'+
  Object.entries(modes9).map(([key,[name,hint]])=>row('pace9:'+key,'',name,hint,data.mentor.preferences.intensity===key?'<small class="gold">Selected</small>':'')).join('')+
  '<small>Applies to Guided Play and adaptive practice. Poker Night always stays quiet. Questions are processed on this device.</small>']
 case 'settings':return ['Table settings',settings()+(s.mode==='practice'?levelSelector():'')+
 note('Practice chips only','Blinds are 5 and 10. Empty stacks automatically refill to 1,000 at the next deal.')+
 '<small>Hold your cards to inspect them. With motion enabled, drag gently to tilt. Your progress and table stay on this device. The last 30 completed hands are available in this session.</small>']
 case 'modes':return ['Choose a game',s.sim?full('return','Leave simulation'):
 row('setup:guided','GraduationCap','Guided Play','Learn as you play. Help fades as you improve.')+
 row('setup:practice','Spade','Practice Table','Fresh deals with your choice of coaching.')+
 (night?'':practiceRow)+row('setup:night','Users','Poker Night','Five hands. All coaching stays hidden until the review.')+
 (night?full('finish','End Poker Night',true):'')+(s.ended?'':full('close','Resume '+modes[s.mode],true))]
 case 'setup':return [modes[x],head('Players including you')+segment('count',[2,3,4,5,6],ui.count,2)+
 (x==='practice'?levelSelector():'')+
 para(x==='guided'?'The first three guided deals introduce pairs, draws and folding. Shuffled practice follows.':x==='night'?'Play five shuffled hands. No hints, hand helpers or coaching until you end the session.':'Shuffled cards and unlimited virtual chips. Adjust coaching any time in Table settings.')+
 (active&&!s.ended?'<small>Starting a new table ends the current session. Your learning progress stays saved.</small>':'')+
 full('start:'+x,'Deal me in')]
 case 'history':return ['Hand '+s.num+' · Actions',line('Dealer',names[g.dealer])+line('Pot',fmt(g.pot))+history(g)+(g.result?potInfo(g):'')+
 (!s.sim&&s.log.length?head('Completed hands')+s.log.slice().reverse().map(h=>row('past:'+h.num,'History','Hand '+h.num,outcome(h.g).title)).join(''):'')]
 case 'pot':return ['Pot · '+g.pot,(night?'':para(glossary.pot))+potInfo(g)]
 case 'blinds':return ['Blinds · '+g.sb+' / '+g.bb,line('Dealer',names[g.dealer])+line('Small blind',names[g.sbSeat])+line('Big blind',names[g.bbSeat])+(night?'':para(concepts[2].lesson)+para(concepts[5].lesson))]
 case 'street':return [g.result&&!g.result.showdown?'Hand over':streets[g.street],night||g.result?history(g):para(explain(view(g,0)).event)+para(concepts[2].lesson)]
 case 'seat':{
 const p=personas[a-1],seat=g.players[a]
 return [p.name,line('Chips',fmt(seat.stack))+line('This hand',seat.total)+line('Seat',a===g.dealer?(a===g.sbSeat?'Dealer · Small blind':'Dealer'):a===g.sbSeat?'Small blind':a===g.bbSeat?'Big blind':'Player '+(a+1))+
 (g.result?.evaluations[a]?mini(seat.cards)+line('Best five',g.result.evaluations[a].detail):'')+
 (night?'':(a===g.bbSeat?note('Big blind · BB',glossary['big blind']):a===g.sbSeat?note('Small blind · SB',glossary['small blind']):a===g.dealer?note('Dealer · D',glossary.dealer):'')+para(seatRead(data.mentor,a)||'Watch a few hands before drawing conclusions. Look for how often a player raises or checks.')+(s.sim?'':full('insight9:seat-'+a,'My notes on '+p.name,true)))]
 }
 case 'coach':return ['Your coach',full('talk','Ask the coach')+full('lens9','Compare possible hands',true)+coach(g)]
 case 'moreStudy':return ['Explore this hand',row('coach','Sparkles','Full coach')+row('tutor:2','Spade','Who wins?')+(ui.teaching?.draw?row('tutor:4','Layers','Cards that help'):'')+row('tutor:5','Target','Position and strategy')+row('ranks','Layers','Hand rankings')]
 case 'hand':return ['Your hand',(night?'':full('lens9','Compare possible hands',true))+explore(g)]
 case 'ranks':case 'term':case 'glossary':case 'contrast':return reference(page,x)
 case 'basics':return ['How to play',full('learn:suit','Start from zero')+basics()]
 case 'progress':return ['My learning',journal(data.mentor)+'<details><summary>Original topic progress</summary>'+progress(data)+'</details>']
 case 'clearLearning':return ['Reset learning?',para('Erase the mentor’s learning history and preferences on this device. Your game, including reasons saved with hands, and original topic progress stay intact.')+full('memory:confirm','Reset mentor memory')+full('back','Cancel',true)]
 case 'practiceReview':return ['Practice review',recapLearning(data.mentor,ui.practiceStart)+full('challenges','More practice',true)]
 case 'topic':return [concepts[a].title,para(concepts[a].lesson)+note('At the table',concepts[a].tip)+(a===0?row('ranks','Layers','Hand rankings'):'')+
 (a===11?para('A single oversized chip may count as a call if you say nothing. Announce the full amount first. If you fold, slide both cards face down to the dealer. Never splash chips directly into the pot.'):'')+
 full('drill:'+a,'Practise this topic')]
 case 'challenges':return catalog(data.mentor)
 case 'drill':return catalog(data.mentor,a)
 case 'diagnostic':return diagnostic()
 case 'lesson':return classroom(ui.lesson,data.mentor)
 case 'decision':{const d=s.decisions.at(-1);return [d.label,full('lens9:lines','Explore alternatives',true)+note('Your decision',d.feedback)+reasonCard(d)+full('talk','Ask about this decision',true)+coach(d.snapshot)]}
 case 'past':return ['Hand '+a,review(lookup(a),night,data.mentor)]
 case 'review':return [s.sim?'Simulated outcome':'Hand '+s.num, s.sim?note('Original · '+outcome(s.original.g).title,'This replay uses the same deck. Your real chips and progress are untouched.')+review(s,true)+full('again','Try a different move'):review(s,night,data.mentor)]
 case 'rewind':{
 const hand=s.sim?s.original:s
 return ['What if?',para('Choose a decision to replay on the same deal. Players can react differently. The simulation changes no chips or progress at your real table.')+
 hand.decisions.map((m,j)=>row('branch:'+hand.num+'-'+j,'RotateCcw',streets[m.snapshot.street]+' · '+m.label,'Pot '+m.snapshot.pot+' · '+(m.snapshot.board.map(shorthand).join(' ')||'No shared cards'))+btn('snapshot:'+hand.num+'-'+j,'Compare possible outcomes','textBtn')).join('')]
 }
 case 'finish':return ['End session?',para(g.result?'See what you learned and a hand to replay.':'This ends the current hand early. Your decisions and completed hands will be available for review.')+full('end','End and review')+full('close','Keep playing',true)]
 case 'summary':return ['Session review',
 (s.mode==='night'&&s.num===5&&g.result?row('academy9','Trophy','Poker night readiness','Review a decision from these five hands'):'')+
 (insightPrompt(data.mentor)?note('A question for you',insightPrompt(data.mentor)):'')+
 row('insight9','BookOpen','Review my thinking','Reasons and observations')+recapLearning(data.mentor,s.started)+recap(s,data)]
 default:return ['River Club',full('close','Back to table')]
 }
}
