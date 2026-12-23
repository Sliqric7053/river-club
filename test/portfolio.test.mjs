import test from 'node:test'
import assert from 'node:assert/strict'
import {create, act, advance, view} from '../dist/engine.js'
import {publicShowdown} from '../dist/showdown.js'
import {reply} from '../dist/converse.js'
import {initMemory} from '../dist/memory.js'
import {readFileSync,readdirSync} from 'node:fs'

test('An uncontested synthetic pot is explained without unseen cards or network calls',async t=>{
  const g=create({dealer:0,stacks:[500,500,500]})
  act(g,{type:'fold'}); act(g,{type:'fold'}); while(!g.result && g.actor<0) advance(g)
  const result=publicShowdown(g)
  assert.ok(result)
  assert.equal(result.shown,false)
  for(const p of g.players.slice(1)) Object.defineProperty(p,'cards',{get(){throw Error('Hidden card access')}})
  t.mock.method(globalThis,'fetch',()=>{throw Error('No network')})
  const ctx={view:view(g,0),showdown:result,thinking:true,key:'call',m:initMemory()}
  const line=await reply({...ctx,text:'Who won and why?'})
  assert.equal(line.source,'guide')
  assert.match(line.text,/folded/i)
  assert.match(line.text,/no showdown|without showing/i)
  assert.ok(!line.visual)
})

test('All shipped client files are local and exclude private service identifiers',()=>{
  const files=readdirSync(new URL('../dist/',import.meta.url))
  for(const f of files){
    const text=readFileSync(new URL('../dist/'+f,import.meta.url),'utf8')
    assert.doesNotMatch(text,/api\/coach|api\.openai\.com|appgprj_|chatgpt\.site|\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}|\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket/)
    assert.doesNotMatch(text,/localStorage\.clear\(/)
  }
  assert.ok(!files.includes('hosted.js'))
  assert.match(readFileSync(new URL('../dist/app.js',import.meta.url),'utf8'),/river\.club\.portfolio\.v1/)
  assert.match(readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),/connect-src 'none'/)
})
