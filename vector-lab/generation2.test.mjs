import assert from 'node:assert/strict'
import {start,studyTick,archiveKey,account2,run2,advance} from './engine.mjs'
const t=28800000*60
const f={minutes:5,entry:{n:55},exit:{n:55}}
const d={plain:[[false,false]],mirror:[[true,false]],atr:.005,entry:.39,exit:.47,volume:2,rumors:0,tone:0}
function play(b,row,signal=d){
 const log=[]
 run2(b,0,true,f,row,signal,log)
 return log
}
const flat=[t,100,100,100,100,1]
for(const bad of [{volume:.99},{entry:.55},{tone:1},{rumors:1},{atr:.001}]){
 const b=account2()
 assert.equal(play(b,flat,{...d,...bad}).length,0)
}
let b=account2()
play(b,flat)
assert.equal(b.p.side,-1)
let exit=play(b,[t+60,95,104,100,101,1],null)[0]
assert.equal(exit.why,'Стоп')
assert.ok(exit.pnl<0&&exit.fees>0)
b=account2()
play(b,flat)
exit=play(b,[t+60,95,100,100,98,1],null)[0]
assert.ok(exit.pnl>0&&exit.why==='Цель')
assert.ok(Math.abs(exit.pnl-2500/100.15*(100-exit.out-.0015*(100+exit.out)))<1e-8)
b=account2()
play(b,flat)
exit=play(b,[t+60,102,105,104,103,1],null)[0]
assert.equal(exit.out,104)
b=account2()
play(b,flat)
exit=play(b,[t+600,100,100,100,100,1],{...d,exit:.65})[0]
assert.equal(exit.why,'Модель выхода')
assert.ok(exit.pnl<0)
const long={...d,plain:d.mirror,mirror:d.plain,entry:.55}
b=account2()
play(b,flat,long)
assert.equal(b.p.side,1)
play(b,[t+60,100,101,100,101,1],null)
exit=play(b,[t+300,100,101,101,100,1],long)[0]
assert.ok(exit.why==='Трейлинг'&&exit.out>100)
b=account2();play(b,flat,long)
assert.equal(play(b,[t+300*b.p.life,100,100,100,100,1],long)[0].why,'Лимит времени')
const db=new Map(),tx={get:async k=>Array.isArray(k)?new Map(k.filter(x=>db.has(x)).map(x=>[x,db.get(x)])):db.get(k),put:async(k,v)=>db.set(k,v)}
let rows=Array.from({length:5400},(_,i)=>[t+i*60,99,102,101,100+(i%5)*.1,2])
let s=advance(start(),rows.slice(0,81))
for(let j=81;j<5037;j+=100)await studyTick(tx,s,rows.slice(j-80,Math.min(j+100,5037)),'Test')
let study=db.get('study:v1')
delete study.gen2
let ref=structuredClone(s)
for(let j=5037;j<5200;j++){
 const a=rows.slice(j-80,j+1)
 await studyTick(tx,s,a,'Test')
 advance(ref,a)
}
assert.deepEqual(s,ref)
assert.equal(study.gen2.since,rows[5037][0])
for(const frame of study.gen2.frames){
 assert.equal(frame.bars.length,80)
 assert.ok(frame.started>=study.gen2.since)
 for(const [j,bar] of frame.bars.entries()){
 assert.equal(bar[0]%(frame.minutes*60),0)
 assert.equal(bar[5],frame.minutes*2)
 if(j)assert.equal(bar[0]-frame.bars[j-1][0],frame.minutes*60)
 }
}
assert.equal(db.get(archiveKey(rows[5037][0])).gen2.events.length,0)
console.log('PASS execution, costs, exits, guards, legacy parity, warmup',study.gen2.frames.map(f=>[f.minutes,f.entry.n,f.exit.n]))
