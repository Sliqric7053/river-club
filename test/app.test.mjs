// Exercise the actual app entry point and delegated input handlers in Node.
// This small DOM double only verifies markup, event wiring, timers and storage.
// Layout, focus traversal, sound and animations need a real browser.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {exercise} from '../dist/course.js'

let instance = 0
const originals = Object.getOwnPropertyDescriptors(globalThis)
const plain = html => html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
const markup = {
  '#amount': /(<b id="amount">)(.*?)(<\/b>)/s,
  '.preview': /(<div class="preview">)(.*?)(<\/div>)/s,
  '[data-do="confirm"]': /(<button [^>]*data-do="confirm"[^>]*>)(.*?)(<\/button>)/s
}

function element() {
  const events = {}
  const node = {
    events, innerHTML:'', open:false, scrollTop:0, scrollHeight:0, classList:{toggle(){}},
    addEventListener(type, cb){events[type]=cb},
    showModal(){node.open=true},
    close(){node.open=false},
    querySelector(selector){
      const pattern = markup[selector]
      if (!pattern || !pattern.test(node.innerHTML)) return null
      return {
        get innerHTML(){return node.innerHTML.match(pattern)[2]},
        set innerHTML(content){node.innerHTML=node.innerHTML.replace(pattern, '$1'+content+'$3')}
      }
    },
    querySelectorAll(selector){
      assert.equal(selector,'.grid button')
      node.terms = [...node.innerHTML.matchAll(/data-do="term:[^"]+"[^>]*>([^<]*)<\/button>/g)]
        .map(m => ({textContent:m[1]}))
      return node.terms
    }
  }
  return node
}

async function boot(t, storage = new Map(), unavailable = false,search='') {
  const room = element(), modal = element(), toast = element(), doc = element(), range = {id:'range'}
  const tasks = new Map()
  let serial = 0
  doc.body = element()
  doc.querySelector = s => ({'#room':room,'#modal':modal,'#toast':toast,'#range':range})[s] ?? room.querySelector(s)
  doc.createElement = name => {
    assert.equal(name,'template')
    const template = element()
    template.content = template
    return template
  }
  const environment = {
    document: doc, location:{search},
    localStorage: {
      getItem(key){if(unavailable)throw new Error('Disabled');return storage.get(key) ?? null},
      setItem(key,val){if(unavailable)throw new Error('Disabled');storage.set(key,val)}
    },
    matchMedia: () => ({matches:true}),
    visualViewport: {height:812},
    setTimeout(cb, delay){tasks.set(++serial,{cb,delay}); return serial},
    clearTimeout(id){tasks.delete(id)}
  }
  for(const [key,val] of Object.entries(environment)) {
    Object.defineProperty(globalThis,key,{value:val,configurable:true,writable:true})
  }
  t.after(() => {
    for(const key of Object.keys(environment)) {
      if(originals[key]) Object.defineProperty(globalThis,key,originals[key])
      else delete globalThis[key]
    }
  })
  await import('../dist/app.js?test='+ ++instance)
  const html = () => (modal.open ? modal : room).innerHTML
  const actions = () => [...html().matchAll(/<button\b[^>]*data-do="([^"]*)"[^>]*>/g)]
    .filter(m => !/\sdisabled\b/.test(m[0])).map(m=>m[1])
  const has = path => actions().includes(path)
  function click(...paths) {
    for(const path of paths){
      assert.ok(has(path), 'Expected an enabled '+path+' in '+actions().join(', '))
      const button = {dataset:{do:path},disabled:false}
      doc.events.click({target:{closest(selector){
        assert.equal(selector,'button[data-do]')
        return button
      }}})
      assert.doesNotMatch(html(), /\b(undefined|NaN)\b/)
    }
  }
  function wait() {
    // Drive only scheduled computer turns. A dialog, your turn, or an
    // unanswered feedback prompt should leave no such task pending.
    let turns = 0
    while(tasks.size){
      assert.ok(++turns < 120,'Table did not return control to the player.')
      const [id,task] = [...tasks].sort((a,b)=>a[1].delay-b[1].delay)[0]
      tasks.delete(id)
      task.cb()
    }
  }
  const saved = () => JSON.parse(storage.get('river.club.portfolio.v1'))
  function input(id,value){doc.events.input({target:{id,value}})}
  function escape(){
    if(modal.open) modal.events.cancel({preventDefault(){}})
    else doc.events.keydown({key:'Escape'})
  }
  function choose(action){
    click('pick:'+action)
    if(has('confirm'))click('confirm')
  }
  function finish() {
    for(let i=0;i<80;i++){
      wait()
      if(has('review') || has('next') || has('again') || has('end'))return
      if(has('continue'))click('continue')
      else if(has('predict:no'))click('predict:no')
      else if(has('pick:check'))choose('check')
      else if(has('pick:call'))choose('call')
      else assert.fail('No visible next step: '+actions().join(', '))
    }
    assert.fail('Hand did not end')
  }
  return {doc,room,modal,toast,click,input,escape,choose,finish,actions,has,wait,html,saved,storage,text:()=>plain(html())}
}

test('First hand starts immediately. Learn from cards, opponent seats, blinds, quantities and searchable terms',async t=>{
  const a = await boot(t)
  assert.equal(a.saved().session.g.actor,0)
  assert.match(a.text(), /queens/i)
  assert.ok(a.has('pick:raise'))
  assert.match(a.html(), /data-card="Qs"/)
  assert.match(a.html(), /data-card="Qh"/)
  assert.equal((a.html().match(/data-card=/g)||[]).length,2)
  const before = a.saved()
  for (const [path,pattern] of [['pot', /15/], ['blinds', /Small blind/], ['seat:1', /Maya/],
    ['history', /posts big blind/], ['street', /Pre-flop/], ['talk', /What do I have/]]) {
    a.click(path)
    assert.match(a.text(),pattern)
    a.escape()
    assert.equal(a.modal.open,false)
  }
  a.click('term:pair')
  assert.match(a.text(), /same rank/)
  a.click('close','menu','basics','ranks','term:royal flush')
  assert.match(a.text(), /highest/i)
  a.escape()
  assert.match(a.text(), /Hand rankings/)
  a.click('close','menu','glossary')
  a.input('find','  KICkeR ')
  assert.deepEqual(a.modal.terms.filter(t=>!t.hidden).map(t=>t.textContent),['kicker'])
  a.click('term:kicker','back','back','progress','topic:11')
  assert.match(a.text(), /[Ff]ace down/)
  a.click('close')
  assert.deepEqual(a.saved(),before)
})

test('Preview and cancel actions, adjust the size, pause opponents in a dialog, and restore an unfinished hand',async t=>{
  const a = await boot(t)
  const before=a.saved()
  a.click('pick:fold','cancel','pick:call')
  assert.match(a.text(), /10 now/)
  a.escape()
  assert.ok(a.has('pick:raise'))
  a.click('pick:raise')
  assert.match(a.text(), /Raise to 30/)
  a.click('more')
  assert.match(a.text(), /Raise to 31/)
  a.click('less','size:1000')
  assert.match(a.text(), /All-in/)
  a.input('range','65')
  assert.match(a.text(), /65 now/)
  assert.match(a.text(), /935 left/)
  a.click('cancel')
  assert.deepEqual(a.saved(),before)
  a.click('pick:raise','confirm','menu')
  const paused = a.saved()
  assert.equal(paused.session.g.players[0].stack,970)
  assert.equal(paused.session.decisions.length,1)
  a.wait()
  assert.deepEqual(a.saved(),paused)
  a.click('close')
  const b = await boot(t,a.storage)
  assert.deepEqual(b.saved(),paused)
  b.wait()
  assert.equal(b.saved().session.g.street,'flop')
  b.click('peek','hand')
  assert.match(b.text(), /of 47/)
  assert.match(b.text(), /By the river/)
  b.click('highlight')
  assert.equal((b.html().match(/class="card [^"]*lit/g)||[]).length,5)
  b.click('peek')
  b.finish()
  const done=b.saved()
  assert.equal(done.training,1)
  assert.equal(done.session.log.length,1)
  assert.equal(done.session.g.result.showdown,true)
  b.click('review')
  assert.match(b.text(),/Your decisions/)
  b.click('close','next')
  assert.equal(b.saved().session.num,2)
  assert.equal(b.saved().session.g.dealer,2)
  b.wait()
  b.finish()
  assert.equal(b.saved().session.log.length,2)
})

test('What if? permits history, a changed decision, another branch, and a return with the real hand unmodified',async t=>{
  const a=await boot(t)
  a.choose('raise')
  a.finish()
  const real=a.saved()
  a.click('rewind','branch:1-0')
  assert.match(a.text(), /Simulation/)
  a.click('history','close')
  a.choose('fold')
  a.finish()
  a.click('review')
  assert.match(a.text(), /Original/)
  a.click('close','again','branch:1-1','history','close','return')
  assert.deepEqual(a.saved(),real)
  assert.ok(a.has('next'))
  a.click('menu','finish','end')
  assert.match(a.text(),/Session review/)
  a.click('past:1','branch:1-0','return')
  assert.match(a.text(),/Session review/)
  const b=await boot(t,a.storage)
  assert.equal(b.modal.open,true)
  assert.match(b.text(),/Session review/)
})

test('Who wins? changes only the river. Each exercise records at most one answer and the next exercise survives reload',async t=>{
  const a=await boot(t)
  const table=a.saved().session.g
  a.click('modes','challenges','diagnostic','test:duel')
  assert.match(a.html(), /data-card="2c"/)
  a.click('mark:'+exercise('duel',0).answer[0],'aid:check')
  assert.match(a.text(), /ace kicker/i)
  assert.ok(!a.has('aid:check'))
  a.click('aid:another')
  assert.match(a.html(), /data-card="Ad"/)
  a.click('mark:'+((exercise('duel',1).answer[0]+1)%3),'aid:check')
  assert.match(a.text(), /river ace pairs your private ace/i)
  const b=await boot(t,a.storage)
  b.click('modes','challenges','diagnostic','test:duel')
  assert.match(b.html(), /data-card="Qd"/)
  b.click('mark:'+exercise('duel',2).answer[0],'aid:check')
  assert.match(b.text(), /full house/i)
  assert.deepEqual(b.saved().progress[1].recent,[true,false,true])
  b.click('close')
  for(let i=0;i<12;i++){
    b.click('modes','challenges','drill:'+i)
    assert.ok(b.actions().some(v=>v.startsWith('learn:')))
    b.click('close')
  }
  assert.deepEqual(b.saved().session.g,table)
})

test('Practice settings survive reload and the coach moves between prompted and on-demand play',async t=>{
  const a=await boot(t)
  a.click('modes','setup:practice','count:2','level:2','start:practice')
  assert.equal(a.saved().session.n,2)
  assert.match(a.text(),/Your read/i)
  a.choose('call')
  assert.match(a.text(),/Your decision/i)
  a.click('decision','close','continue','menu','settings','pref:fast','pref:slow','level:3','close')
  a.wait()
  a.finish()
  a.click('next')
  const b=await boot(t,a.storage)
  assert.deepEqual(b.saved().prefs,{sound:false,slow:true,fast:true,level:3})
  b.wait()
  if(b.has('pick:fold')){
    assert.ok(b.has('coach'))
    b.click('coach','close')
  }
  b.finish()
  b.click('menu','finish','end')
  assert.match(b.text(),/2 completed hands/)
})

test('Demonstrated understanding unlocks think-first prompts and a graded prediction without dealing the next card early',async t=>{
  const a=await boot(t)
  for(const id of [0,1]){
    const skill=['rank','five'][id]
    a.click('modes','challenges','diagnostic','test:'+skill)
    for(let i=0;i<3;i++){
     if(i)a.click('aid:another')
     a.click(...exercise(skill,i).answer.map(n=>'mark:'+n),'aid:check')
    }
    a.click('close')
  }
  assert.match(a.text(), /Your read/i)
  a.choose('fold')
  a.finish()
  a.click('next')
  for(let i=0;i<30 && !a.has('predict:yes');i++){
    a.wait()
    if(a.has('continue'))a.click('continue')
    else if(a.has('pick:call'))a.choose('call')
    else if(a.has('pick:check'))a.choose('check')
    else assert.fail('Expected a choice before the turn: '+a.actions().join(', '))
  }
  assert.ok(a.has('predict:yes') && a.has('predict:no'))
  const before = a.saved()
  assert.equal(before.session.g.board.length,3)
  a.click('predict:no')
  a.wait()
  assert.match(a.text(), /of 47/)
  assert.match(a.text(), /separate from winning/i)
  assert.deepEqual(a.saved().session.g,before.session.g)
  assert.equal(a.saved().session.events.length,before.session.events.length,'No scoring a concept the learner has not met')
  a.click('continue')
  a.finish()
  assert.ok(a.saved().session.g.result)
})

test('Poker Night plays through five hands without live help, then unlocks coaching and replay',async t=>{
  const a=await boot(t)
  a.click('modes','setup:night','count:6','start:night')
  assert.equal(a.saved().session.n,6)
  a.click('menu')
  assert.ok(!a.has('progress')&&!a.has('glossary')&&!a.has('basics'))
  a.click('close')
  for(let hand=1;hand<=5;hand++){
    assert.equal(a.saved().session.num,hand)
    for(const hidden of ['peek','coach','rewind','decision']) assert.ok(!a.has(hidden))
    a.finish()
    a.click('review')
    assert.doesNotMatch(a.text(), /Your decisions/)
    assert.ok(!a.actions().some(c=>c.startsWith('branch:')))
    a.click('close')
    if(hand<5)a.click('next')
  }
  assert.ok(!a.has('next'))
  a.click('end')
  assert.match(a.text(), /5 completed hands/)
  assert.match(a.text(), /Next practice/)
  assert.ok(a.saved().session.ended)
  a.click(a.actions().find(c=>c.startsWith('past:')))
  assert.match(a.text(), /Your decisions/)
  assert.ok(a.actions().some(c=>c.startsWith('branch:')))
})

test('Unavailable storage warns once and leaves the table playable',async t=>{
  const a = await boot(t,new Map(),true)
  assert.match(a.toast.textContent, /Storage unavailable/)
  a.choose('raise')
  a.finish()
  assert.ok(a.has('next'))
})

test('Think-first lets the player report intent and reviews that intention after commitment', async t=>{
 const a=await boot(t)
 a.click('modes','setup:practice','count:2','level:2','start:practice')
 a.click('pick:call','reason:1')
 assert.equal(a.saved().session.decisions.length,0)
 a.click('confirm','decision')
 assert.match(a.text(), /Chase a draw/)
 assert.match(a.text(), /shared cards are still unknown/)
 a.click('close','continue')
 a.finish()
 a.click('review')
 assert.match(a.text(), /Chase a draw/)
})

test('On-table coach compares possible hands without changing the saved deal or opening a dialog',async t=>{
 const game=await boot(t)
 game.click('pick:raise','confirm');game.wait()
 const before=game.saved()
 game.click('teach')
 assert.match(game.text(),/overpair/i)
 assert.equal(game.modal.open,false)
 assert.match(game.html(),/data-card="9d" class="card lit"/)
 assert.equal((game.html().match(/class="card lit"/g)||[]).length,3)
 game.click('teach:1')
 assert.match(game.text(),/HYPOTHETICAL.*Pocket aces.*Their aces beat your queens/)
 game.click('case:2')
 assert.match(game.text(),/Three of a kind beats your pair/)
 assert.match(game.html(),/class="thread"/)
 game.click('case:0')
 assert.match(game.text(),/Your queens beat their jacks/)
 game.click('teach:2','teach:off')
 assert.deepEqual(game.saved(),before)
 game.click('pick:raise','size:50')
 assert.match(game.text(),/50 is half of 100/)
 assert.match(game.text(),/Pot 150/)
 game.click('confirm');game.wait()
 game.click('pick:raise','size:125','confirm');game.wait()
 game.click('pick:check','confirm');game.wait()
 assert.deepEqual(game.saved().session.g.result.payouts,[500,0,0,0])
 assert.equal((game.html().match(/class="card lit"/g)||[]).length,5)
})

test('Coaching predictions, draw comparisons and bet rehearsal never change the deal or XP',async t=>{
 const game=await boot(t)
 game.choose('raise');game.wait()
 const baseline=game.saved()
 game.click('teach','moreStudy','tutor:2')
 assert.match(game.text(),/Which hand ranks higher/)
 assert.doesNotMatch(game.html(),/class="thread"|class="card lit"/)
 game.click('guess:lose')
 assert.match(game.text(),/Correct|Look again/)
 game.click('teach:1','case:2','cycle:-1','cycle:1','teach:0','moreStudy','tutor:4')
 assert.match(game.text(),/11 of 47/)
 game.click('out:1','out:-1','teach:3','sample','math:1')
 for(const v of ['308','396','594'])assert.ok(game.html().includes('data-amount="'+v+'"'))
 assert.match(game.text(),/286.*624 left/)
 game.click('math:0','sample','teach:5','topicStudy:1','topicStudy:2','teach:off')
 assert.ok(game.has('pick:raise'))
 assert.deepEqual(game.saved(),baseline)
})
test('Fresh practice bypasses saved progress on both read and write',async t=>{
 const actual=await boot(t)
 actual.choose('raise');actual.wait()
 const before=actual.saved()
 const isolated=await boot(t,actual.storage,false,'?practice=1')
 assert.ok(isolated.has('pick:call'))
 isolated.choose('call');isolated.finish()
 assert.deepEqual(actual.saved(),before)
})
test('A hold captures a pointer, cancellation releases the lift and suppresses the follow-up click',async t=>{
 const game=await boot(t)
 let captured=0
 const classes=new Set()
 const stage={classList:classes,style:{setProperty(){}}}
 classes.remove=classes.delete.bind(classes)
 const target={dataset:{do:'peek'},isConnected:true,closest:q=>q==='.stage'?stage:target,setPointerCapture(id){captured=id}}
 const e={button:0,pointerId:22,target,clientX:128,clientY:351,isPrimary:true}
 const events=game.doc.events
 events.pointerdown(e);game.wait()
 assert.equal(captured,22)
 assert.ok(classes.has('inspecting'))
 events.pointermove({...e,clientX:161})
 events.pointercancel(e)
 assert.ok(!classes.has('inspecting'))
 events.click(e)
 assert.ok(game.has('teach'))
 events.pointerdown(e);events.pointerup(e);events.click(e)
 assert.ok(game.has('hand'))
})

test('Thinking pace saves confidence and intent only on commitment and keeps the notebook accessible',async t=>{
 const a=await boot(t)
 a.click('menu','pace9','pace9:think')
 assert.equal(a.saved().mentor.preferences.intensity,'think')
 a.click('pick:call','reason:1','confidence9:high','cancel')
 assert.equal(a.saved().mentor.insight9.entries.length,0)
 a.click('pick:call','reason:1','confidence9:high','confirm')
 const records=a.saved().mentor.insight9.entries
 assert.equal(records.length,1)
 assert.equal(records[0].confidence,'high')
 assert.equal(records[0].action,'call')
 a.click('menu','insight9')
 assert.match(a.text(),/Chase a draw/)
 a.click('close','menu','pace9','pace9:quiet')
 assert.equal(a.saved().mentor.preferences.intensity,'quiet')
})

test('Hand 5 review keeps the 20-chip Jules result through an informal second question without changing the saved deal',async t=>{
 const {initial,begin,play,tick}=await import('../dist/session.js')
 const {create,act}=await import('../dist/engine.js')
 const data=initial()
 begin(data,'guided',5)
 const s=data.session
 s.num=5
 s.g=create({dealer:1,stacks:[1559,1450,272,807,912]})
 act(s.g,{type:'fold'})
 play(data,s,{type:'fold'})
 for(const type of ['fold','call','raise','fold'])act(s.g,type==='raise'?{type,to:20}:{type})
 tick(data,s)
 const a=await boot(t,new Map([['river.club.portfolio.v1',JSON.stringify(data)]]))
 const old=a.doc.querySelector,field={value:''}
 a.doc.querySelector=k=>k==='#rcAsk'?field:old(k)
 a.click('review','talk')
 assert.match(a.text(),/Hand 5 · Jules won 20 · No showdown/)
 for(const text of ['Why did Jules win?','I dunno look']){
  field.value=text
  a.click('talk:send')
  await new Promise(setImmediate)
  assert.match(a.text(),/Jules .*20/)
  assert.match(a.text(),/fold/i)
  assert.doesNotMatch(a.text(),/Show the example|prior bet|send a screenshot/i)
 }
 assert.deepEqual(a.saved().session.g,s.g)
})
