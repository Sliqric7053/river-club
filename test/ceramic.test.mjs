import test from 'node:test'
import assert from 'node:assert/strict'
import {denominations,piles,stackHeights,flyingChips} from '../dist/ceramic.js'
const sum=(values)=>values.reduce((n,v)=>n+v,0)
const amounts=(svg,key)=>Array.from(svg.matchAll(new RegExp(key+'="(\\d+)"','g')),m=>Number(m[1]))

test('Every pot through 36,000 has exact face value and at most three short stacks',()=>{
 for(let value=0;value<=36000;value++){
  const out=denominations(value),heights=stackHeights(value)
  assert.equal(sum(out.map(([d,n])=>d*n)),value)
  assert.equal(sum(out.map(([,n])=>n)),sum(heights))
  assert.ok(heights.length<=3&&heights.every(n=>n>0&&n<=8))
 }
})

test('Individual chips, column ledgers and sound events agree for odd pots and rebuys',()=>{
 for(const value of [1,5,15,30,50,100,110,220,88,198,308,396,286,594,500,1187,6000,24999,36000,100001,Number.MAX_SAFE_INTEGER]){
  const svg=piles(value,0,0,86)
  assert.equal(sum(amounts(svg,'data-value')),value)
  assert.equal(sum(amounts(svg,'data-face')),value)
  assert.deepEqual(amounts(svg,'data-count'),stackHeights(value))
  assert.equal((svg.match(/class="cap"/g)||[]).length,stackHeights(value).length)
  assert.doesNotMatch(svg,/undefined|NaN|Infinity/)
 }
 for(const v of [0,-1,Infinity,NaN,2.4,1e30]){
  assert.equal(piles(v,0,0,70),'')
  assert.deepEqual(denominations(v),[])
 }
})

test('Call, raise and odd-chip previews mark the precise increment and preserve the rest',()=>{
 for(const [total,extra] of [[396,88],[594,198],[594,286],[101,1],[918,305],[11795,7777],[101,101]]){
  const svg=piles(total,0,0,86,'offer',extra)
  assert.equal(sum(amounts(svg,'class="disc sample" data-face')),extra)
  assert.equal(sum(amounts(svg,'class="disc" data-face')),total-extra)
  assert.equal(sum(amounts(svg,'data-value')),total)
 }
})

test('Multiple simultaneous winners have independent paint servers and projected cap, rim and shadow layers',()=>{
 const ids=new Set()
 for(const award of [101,100,100]){
  const svg=flyingChips(award)
  assert.equal(sum(amounts(svg,'data-face')),award)
  for(const [,id] of svg.matchAll(/ id="(\w+)"/g)){
   assert.equal(ids.has(id),false)
   ids.add(id)
  }
  for(const [,id] of svg.matchAll(/(?:url\(#|href="#)(\w+)/g))assert.ok(ids.has(id))
  for(const layer of ['slide','shade','glaze','cap'])assert.match(svg,new RegExp('class="'+layer+'"'))
 }
})
