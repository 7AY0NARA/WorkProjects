export const rules=['EMA 8/21','EMA 20/50','RSI 30/55','RSI 40/65','Breakout 20','Breakout 55','Momentum 12','Momentum 30','Bollinger','Trend dip']
export function start(){
 return {time:0,log:[],bots:rules.map(name=>({name,cash:10000,value:10000,peak:10000,dd:0,wins:0,count:0,series:[],pos:null}))}
}
export function signals(a){
 const c=a.map(x=>x[4]),p=c.at(-1),ema=n=>c.reduce((x,y)=>x+(y-x)*2/(n+1)),avg=c.slice(-20).reduce((x,y)=>x+y)/20
 const sd=Math.sqrt(c.slice(-20).reduce((x,y)=>x+(y-avg)**2,0)/20)
 let u=0,d=0
 for(let j=c.length-14;j<c.length;j++){let v=c[j]-c[j-1];u+=Math.max(v,0);d+=Math.max(-v,0)}
 const r=u+d?100*u/(u+d):50
 const trend=(x,y)=>[x>y,x<=y],br=n=>[p>Math.max(...a.slice(-n-1,-1).map(x=>x[2])),p<Math.min(...a.slice(-11,-1).map(x=>x[1]))]
 const mom=n=>[p>c.at(-1-n)*1.003,p<c.at(-1-n)]
 return [trend(ema(8),ema(21)),trend(ema(20),ema(50)),[r<30,r>55],[r<40,r>65],br(20),br(55),mom(12),mom(30),[p<avg-2*sd,p>=avg],[ema(20)>ema(50)&&r<45,r>65||ema(20)<ema(50)]]
}
// Coinbase rows are [unix seconds, low, high, open, close, volume].
export function advance(s,rows){
 if(rows.length<81||rows.some(([t,l,h,o,c],i)=>![t,l,h,o,c].every(Number.isFinite)||l<=0||h<Math.max(o,c)||l>Math.min(o,c)||t%60||(i&&t!==rows[i-1][0]+60)))throw Error('invalid candles')
 let j=s.time?rows.findIndex(x=>x[0]>s.time):rows.length-1
 if(j<0)return s
 if(j<80||s.time&&rows[j][0]!==s.time+60)throw Error('gap')
 for(;j<rows.length;j++){
 const [t,l,h,o,c]=rows[j],sig=signals(rows.slice(j-80,j))
 if(!s.time){s.begin=t;s.base=o}
 s.price=c;s.time=t;s.hold=10000*c/s.base*.9985/1.0015
 s.bots.forEach((b,i)=>{
 let [enter,exit]=sig[i]
 if(!b.pos&&enter&&b.dd<.15){
 const cost=b.cash*.25
 b.cash-=cost;b.pos={cost,qty:cost/(o*1.0015),entry:o,at:t}
 }
 const p=b.pos
 if(p){
 let action=exit?'Сигнал':o>=p.entry*1.04?'Цель':l<=p.entry*.98?'Стоп':h>=p.entry*1.04?'Цель':''
 if(action){
 const out=action==='Сигнал'?o:action==='Стоп'?Math.min(o,p.entry*.98):p.entry*1.04
 const net=p.qty*out*.9985,pnl=net-p.cost
 b.cash+=net;b.count++;if(pnl>0)b.wins++
 s.log.unshift({name:b.name,t,action,pnl,entry:p.entry,out});s.log.length=Math.min(100,s.log.length);b.pos=null
 }}
 b.value=b.cash+(b.pos?.qty||0)*c*.9985
 b.peak=Math.max(b.peak,b.value);b.dd=Math.max(b.dd,1-b.value/b.peak)
 if(t%900===0||!b.series.length){b.series.push(Math.round(b.value*100)/100);if(b.series.length>192)b.series.shift()}
 })
 }
 return s
}