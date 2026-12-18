import assert from 'node:assert/strict'
import {start,advance,studyTick,archiveKey} from './engine.mjs'
let seed=17
const random=()=>((seed=seed*16807%2147483647)/2147483647)
let p=10000
const rows=Array.from({length:3230},(_,i)=>{
 const o=p;p*=1+(random()-.5)*.009
 return [(28800000+i)*60,Math.min(p,o)*.999,Math.max(p,o)*1.001,o,p,random()*100]
})
const db=new Map(),tx={
 async get(k){if(Array.isArray(k)){assert.ok(k.length<=128);return new Map(k.filter(x=>db.has(x)).map(x=>[x,db.get(x)]))}return db.get(k)},
 async put(k,v){db.set(k,v)}
}
let state=start(),original=start()
const go=async a=>{
 advance(original,a)
 await studyTick(tx,state,a,'Test')
 assert.deepEqual(state,original)
}
await go(rows.slice(0,81))
for(let i=81;i<rows.length;i+=40)await go(rows.slice(i-80,i+40))
const study=db.get('study:v1')
assert.equal(study.minutes,3150)
assert.equal(study.closed,state.bots.reduce((a,b)=>a+b.count,0))
assert.deepEqual(study.trials.control.map(x=>x.value),state.bots.map(x=>x.value))
assert.ok(study.models.every(x=>x.n>0&&x.w.every(Number.isFinite)))
assert.ok(study.stats.some(b=>b.after[3].n>0))
assert.ok(study.stats.some(b=>b.model.n>=50))
const first=db.get(archiveKey(rows[80][0]))
assert.equal(first.warmup.length,80)
const before=JSON.stringify(study)
await go(rows.slice(-90))
assert.equal(before,JSON.stringify(study))
console.log('PASS',study.minutes,study.closed,study.models.map(x=>x.n),before.length)
let live=start();advance(live,rows.slice(0,81))
const legacy=live.log.slice()
db.clear()
await tx.put('press:v1',{seen:rows[82][0],tone:-1,rumors:1,sources:['test']})
await studyTick(tx,live,rows.slice(0,110),'Test')
assert.deepEqual(db.get('study:v1').legacy,legacy)
assert.equal(db.get(archiveKey(rows[81][0])).f.news,null)
assert.equal(db.get(archiveKey(rows[82][0])).f.tone,-1)
console.log('PASS migration, news availability')
