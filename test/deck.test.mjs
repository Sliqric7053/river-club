import test from 'node:test'
import assert from 'node:assert/strict'
import {deck} from '../dist/cards.js'
import {face} from '../dist/deck.js'

test('All 52 faces and the back are distinct self-contained vector textures',()=>{
 const images = new Set()
 const ids = new Set()
 for (const code of [...deck(),null]) {
  const svg=face(code)
  assert.match(svg,/^<svg [^>]+width="300" height="432" viewBox="0 0 100 144">/)
  assert.doesNotMatch(svg,/<(?:text|image|script)\b|href="(?!#)|url\((?!#)|undefined|NaN|@/)
  const local=new Set()
  for (const [,id] of svg.matchAll(/\bid="([^"]+)"/g)) {
   assert.equal(ids.has(id),false,'duplicate ID '+id)
   local.add(id)
   ids.add(id)
  }
  for(const [,id] of svg.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) {
   assert.ok(local.has(id),'missing paint or shape '+id)
  }
  const uses=(svg.match(/<use /g)||[]).length
  assert.equal(uses,code && 'KQJ'.includes(code[0])?2:0)
  images.add(svg.replaceAll(/rc(?:back|[A-Z2-9][shdc])-/g,'rc-'))
 }
 assert.equal(images.size,53)
})

test('Card backs can share one document without duplicate paint IDs',()=>{
 const a=face(null, 'seat-1')
 const b=face(null, 'seat-2')
 for(const [,id] of a.matchAll(/\bid="([^"]+)"/g)) assert.ok(!b.includes(id))
 assert.doesNotMatch(face(null,'"><script>'),/<script>/)
 assert.throws(()=>face('Xs'),RangeError)
})
