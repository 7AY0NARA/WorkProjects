import assert from 'node:assert/strict'
import {start,advance} from './engine.mjs'
let a=Array.from({length:250},(_,i)=>{let p=100+5*Math.sin(i/9);return [(1000+i)*60,p-1,p+1,p,p,1]})
let s=advance(start(),a.slice(0,81))
advance(s,a)
let copy=JSON.stringify(s)
advance(s,a)
assert.equal(copy,JSON.stringify(s))
assert.equal(s.bots.length,10)
assert.ok(s.bots.every(b=>b.value>0&&Number.isFinite(b.value)))
assert.ok(s.log.length)
assert.throws(()=>advance(s,a.slice(1,90).concat(a.slice(91))))
let t=start()
t.bots[0].pos={qty:1,entry:100,cost:100}
a[80]=[a[80][0],95,105,100,101,1]
advance(t,a.slice(0,81))
assert.equal(t.log.find(x=>x.name==='EMA 8/21').out,98)
console.log('PASS',s.bots.map(b=>b.count))