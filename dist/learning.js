// A lesson works on an isolated example. Only a verified attempt can update knowledge.
import {exercise,grade,validate} from './course.js'
import {skills,prerequisite,note,recommend,weakest,guidance,due,nextVariation,taskFingerprint,noteExplanation,teachingStyle} from './memory.js'

export const keys=Object.keys(skills)
export const inCourse=k=>Object.hasOwn(skills,k)
const indexOf=(m,k)=>m.events.slice().reverse().find(e=>e.key===k&&!e.live&&Number.isInteger(e.variation)&&e.kind==='attempt')?.variation
// The order of answer buttons does not define a new problem. Keep the
// grouping of hands, the target card and the visible betting situation.
function identity(q){
 return taskFingerprint(JSON.stringify([q.key,q.prompt,q.context,q.pot,
  q.rows.map(r=>[r.cards,r.focus]),[...q.options].sort()]))
}
function selectIndex(m,key,start,now){
 const chosen=nextVariation(m,key,start,exercise,now)
 const s=m.skills[key]
 // A targeted misconception check takes priority over difficulty.
 if(chosen!==start||s.misconceptions.some(x=>x.confidence>=.38&&!x.resolved&&(!x.checks||x.last+86400000<=now)))return chosen
 if(!s.attempts)return chosen
 const level=guidance(m,key,now)
 const stretch=level>=4 || level===3&&s.streak>=3&&s.state==='retained'
 const simplify=s.state==='reinforce'
 const goal=simplify?1:stretch?Math.min(4,s.challengeDepth+1):null
 let best,score=Infinity
 for(let i=chosen;i<chosen+8;i++){
  if(m.flagged.some(f=>f.key===key&&f.index===i))continue
  let q
  try{q=exercise(key,i)}catch{continue}
  const known=s.seen.some(a=>a.id===identity(q))
  const cost=(known?10:0)+(goal===null?0:Math.abs(q.difficulty-goal))
  if(cost<score){score=cost;best=i}
  if(!cost)break
 }
 return best??chosen
}

export function prepare(m,key,opts={},now=Date.now()){
 if(!inCourse(key))return null
 const {goal=key,diagnostic=false,plan=0,phase,index}=opts
 const last=indexOf(m,key)??m.indices?.[key]
 let n=index??selectIndex(m,key,last==null?0:last+1,now)
 while(m.flagged?.some?.(f=>f.key===key&&f.index===n))n++
 let q
 try{q=exercise(key,n)}catch{return null}
 if(!validate(q))return null
 const skill=m.skills[key],level=guidance(m,key,now)
 const step=phase||(diagnostic?'test':!skill.introduced||!skill.demos&&!skill.attempts?'intro':level<3?'guided':due(m,now).includes(key)?'recall':'test')
 const lesson={key,goal,plan,q,step,diagnostic,selected:[],hint:0,help:false,change:false,alternate:0,assistance:step==='guided'?1:0,confidence:null}
 if(['intro','demo'].includes(step)){
  if(step==='intro'||!skill.introduced)note(m,key,{kind:'intro',variation:n,context:q.intro},now)
  if(step==='demo'){
   note(m,key,{kind:'demo',variation:n,context:q.observe||q.demo},now)
   noteExplanation(m,key,q.rows.length||q.pot?'visual':'words',now,identity(q))
  }
 }
 // Only strengthen cues inside explicitly guided work. A requested test
 // stays independent even if a particular explanation has helped before.
 if(step==='guided'&&skill.state==='reinforce'&&m.preferences.intensity!=='quiet'){
  const style=teachingStyle(m,key,now)
  if(style==='visual'&&(q.rows.some(r=>r.light?.length)||q.type==='chips')){
   lesson.hint=3
   lesson.assistance=3
   noteExplanation(m,key,style,now,identity(q))
  }else if(style==='words'&&m.preferences.style!=='brief'){
   lesson.alternate=1
   noteExplanation(m,key,style,now,identity(q))
  }
 }
 return lesson
}
export function request(m,key,opts={},now=Date.now()){
 const k=key==='weak'?weakest(m,now):key==='next'?recommend(m,now):key
 if(!inCourse(k))return null
 const before=prerequisite(m,k)
 // Targeted requests can always preview the lesson and take an optional diagnostic.
 if(opts.path&&before&&!opts.diagnostic)return prepare(m,before,{goal:k,plan:opts.plan},now)
 return prepare(m,k,{...opts,phase:before&&!opts.diagnostic&&!opts.phase?'intro':opts.phase},now)
}
export function help(m,l,level,now=Date.now()){
 if(!l||l.result||!validate(l.q))return
 l.assistance=Math.max(l.assistance,level)
 note(m,l.key,{kind:'help',assistance:level,variation:l.q.index},now)
 if(l.alternate||l.hint){
  const visual=!l.alternate&&l.hint>=3&&(l.q.rows.some(r=>r.light?.length)||l.q.type==='chips')
  noteExplanation(m,l.key,visual?'visual':'words',now,identity(l.q))
 }
}
export function toggle(l,i){
 if(!l||l.result||!['guided','test','transfer','recall'].includes(l.step)||!Number.isInteger(i)||i<0||i>=l.q.options.length)return
 const a=l.selected
 if(a.includes(i))a.splice(a.indexOf(i),1)
 else if(l.q.count===1)l.selected=[i]
 else if(a.length<l.q.count)a.push(i)
}
export function check(m,l,now=Date.now()){
 if(!l||l.result||!['guided','test','transfer','recall'].includes(l.step)||!validate(l.q)||l.key!==l.q.key||l.selected.length!==l.q.count)return null
 const q=l.q,r=grade(q,l.selected)
 if(r.valid===false)return null
 const known=m.skills[l.key].introduced
 const eligible=q.eligible&&(known||l.diagnostic&&r.correct&&!l.assistance)
 const evidence={kind:'attempt',valid:true,eligible,correct:r.correct,assistance:l.assistance,
  item:identity(q),difficulty:q.difficulty,confidence:l.confidence,variation:q.index,transfer:l.step==='transfer',diagnostic:l.diagnostic,
  tested:q.misconception,misconception:r.misconception,context:q.prompt.slice(0,120)}
 if(eligible)note(m,l.key,evidence,now)
 if(eligible)m.indices={...m.indices,[l.key]:q.index}
 l.result={...r,eligible}
 l.help=false
 return evidence
}
export function advanceLesson(m,l,what,now=Date.now()){
 const {key,goal,plan,q,step,result}=l
 const index=selectIndex(m,key,q.index+1,now)
 const start=(phase,i=index,diagnostic=false)=>prepare(m,key,{phase,index:i,goal,plan,diagnostic},now)
 switch(what){
 case 'show':return start('demo',q.index)
 case 'another':return start(step==='intro'||step==='demo'?'demo':step,index,l.diagnostic)
 case 'guided':return start('guided')
 case 'test':return start('test',index,!m.skills[key].introduced)
 case 'skip':return start('test',index,true)
 case 'teach':return start('intro',q.index)
 case 'easier':return prepare(m,prerequisite(m,key)||key,{goal,plan,phase:'intro'},now)
 // The walkthrough must explain this exact deal. Only an explicit change
 // of example or the next exercise should switch the underlying situation.
 case 'refresh':return start('demo',step==='demo'?index:q.index)
 case 'next':
  if(!result)return null
  if(!result.correct)return start('demo',q.index)
  if(l.assistance||!result.eligible)return start('test')
  if(step!=='transfer'&&step!=='recall'&&!l.diagnostic)return start('transfer')
  if(goal!==key)return request(m,goal,{path:true,plan},now)
  return request(m,recommend(m,now),{plan,path:true},now)
 }
 return null
}
export function liveSkill(v){
 if(v.street==='preflop')return v.current>v.bb?'position':'start'
 if(v.current>v.players[0].bet)return 'odds'
 const suits=v.board.map(c=>c[1])
 if(suits.some(k=>suits.filter(c=>c===k).length>=3))return 'danger'
 return v.board.length>4?'five':'outs'
}
export function liveLevel(data,s,v,base,now=Date.now()){
 if(!base||s.sim||s.mode==='practice'&&data.prefs.level)return base
 const m=data.mentor,k=liveSkill(v)
 if(m.preferences.intensity==='quiet')return 3
 if(m.preferences.intensity==='think')return 2
 if(m.preferences.intensity==='guided')return 1
 // Restore support for a missed prerequisite only when it matters here.
 // Mastering a single subskill never suppresses unrelated guidance.
 const relevant=[k]
 if(v.actor===0&&v.current>v.players[0].bet)relevant.push('call','pot')
 if(v.board.length>=3)relevant.push('streets','five')
 if(v.board.length>0&&v.board.length<5)relevant.push('outs')
 if(v.street==='preflop')relevant.push('start','position')
 const practiced=relevant.filter(key=>m.skills[key].attempts)
 if(practiced.some(key=>m.skills[key].state==='reinforce'))return 1
 if(!m.skills[k].attempts)return base
 const stage=Math.min(...practiced.map(key=>guidance(m,key,now)))
 return stage<=2?1:stage===3?2:3
}
