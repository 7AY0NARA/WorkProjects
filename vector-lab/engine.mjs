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
export function advance(s,rows,observe){
 if(rows.length<81||rows.some(([t,l,h,o,c],i)=>![t,l,h,o,c].every(Number.isFinite)||l<=0||h<Math.max(o,c)||l>Math.min(o,c)||t%60||(i&&t!==rows[i-1][0]+60)))throw Error('invalid candles')
 let j=s.time?rows.findIndex(x=>x[0]>s.time):rows.length-1
 if(j<0)return s
 if(j<80||s.time&&rows[j][0]!==s.time+60)throw Error('gap')
 for(;j<rows.length;j++){
 const [t,l,h,o,c]=rows[j],sig=signals(rows.slice(j-80,j))
 if(!s.time){s.begin=t;s.base=o}
 s.price=c;s.time=t;s.hold=10000*c/s.base*.9985/1.0015
 const events=[]
 function execute(b,i,allow=true,variant='live'){
 let [enter,exit]=sig[i]
 enter=enter&&allow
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
 events.push({i,variant,at:p.at,cost:p.cost,entry:p.entry,out,action,pnl,t})
 if(variant==='live'){s.log.unshift({name:b.name,t,action,pnl,entry:p.entry,out});s.log.length=Math.min(100,s.log.length)}
 b.pos=null
 }}
 b.value=b.cash+(b.pos?.qty||0)*c*.9985
 b.peak=Math.max(b.peak,b.value);b.dd=Math.max(b.dd,1-b.value/b.peak)
 if(variant!=='live')return
 if(t%900===0||!b.series.length){b.series.push(Math.round(b.value*100)/100);if(b.series.length>192)b.series.shift()}
 }
 s.bots.forEach((b,i)=>execute(b,i))
 if(observe)observe({row:rows[j],past:rows.slice(j-80,j),sig,execute,events,bots:s.bots})
 }
 return s
}
// All timestamps are candle opens in UTC seconds. Features use completed bars only.
const horizons=[15,60,240,1440]
const variants=['control','volume','trend','adaptive','news']
export const archiveKey=t=>'research:v1:'+String(t).padStart(12,'0')
const model=()=>({w:[],n:0,correct:0,brier:0,base:0,ups:0})
const predict=(m,x)=>1/(1+Math.exp(-x.reduce((s,v,i)=>s+(m.w[i]||0)*v,0)))
function learn(m,x,p,y,base){
 const history=m.history??=[]
 history.push([(base-y)**2-(p-y)**2,Number((p>=.5)===!!y),y,Number((base>=.5)===!!y),p])
 if(history.length>200)history.shift()
 m.n++;m.ups+=y;m.correct+=Number((p>=.5)===!!y)
 m.brier+=(p-y)**2;m.base+=(base-y)**2
 const rate=.08/Math.sqrt(1+m.n/100)
 m.w=x.map((v,i)=>(m.w[i]||0)*.9998+rate*(y-p)*v)
}
const frequency=m=>(m.ups+1)/(m.n+2)
function initialStudy(s){
 return {version:1,since:0,time:0,minutes:0,closed:0,legacy:s.log.slice(),recent:[],models:horizons.map(model),
 stats:s.bots.map(()=>({n:0,wins:0,gain:0,loss:0,stops:0,goals:0,signals:0,minutes:0,streak:0,worst:0,
 contexts:{},after:horizons.map(()=>({n:0,higher:0,sum:0})),model:model()})),
 trials:Object.fromEntries(variants.map(v=>[v,start().bots])),entries:{},skipped:0}
}
function factors(a,sig,t,news){
 const c=a.map(r=>r[4]),p=c.at(-1),ema=(arr,n)=>arr.reduce((x,y)=>x+(y-x)*2/(n+1))
 const e12=ema(c,12),e26=ema(c,26),gap=e12/e26-1
 let up=0,down=0,atr=0
 for(let j=c.length-14;j<c.length;j++){
 const d=c[j]-c[j-1];up+=Math.max(0,d);down+=Math.max(0,-d)
 atr+=Math.max(a[j][2],c[j-1])-Math.min(a[j][1],c[j-1])
 }
 const rsi=up+down?100*up/(up+down):50
 const v=a.slice(-21,-1).reduce((s,r)=>s+(+r[5]||0),0)/20
 const volume=v?(+a.at(-1)[5]||0)/v:0
 const regime=Math.abs(gap)<.0005?'flat':gap>0?'up':'down'
 const votes=sig.filter(pair=>pair[0]).length
 const angle=t%86400/86400*2*Math.PI
 const valid=news&&news.seen<=t&&t-news.seen<1800&&news.sources.length
 const tone=valid?news.tone:0,rumors=valid?news.rumors:0
 const x=[1,(rsi-50)/50,gap*400,atr/14/p*400,volume-1,(p/c.at(-16)-1)*120,votes/5-1,Math.sin(angle),Math.cos(angle),tone,Number(rumors>0),Number(!!valid)]
 .map(n=>Math.max(-2,Math.min(2,n)))
 return {x,regime,rsi,volume,atr:atr/14,ema12:e12,ema26:e26,macd:e12-e26,votes,news:valid?news.seen:null,tone,rumors}
}
function collect(study,bar,source,news,pending){
 const {row,past,sig,events,execute,bots}=bar,t=row[0]
 if(!study.since)study.since=t
 const f=factors(past,sig,t,news),price=past.at(-1)[4]
 const predictions=[]
 for(const [j,h] of horizons.entries()){
 const m=study.models[j],prior=pending.get(t-h*60)
 // Non-overlapping windows per horizon. Score the frozen prediction before updating.
 if(prior?.predictions[j]&&prior.source===source){
 const [p,base]=prior.predictions[j]
 learn(m,prior.f.x,p,Number(price>prior.price),base)
 }
 if(t%(h*60)===0)predictions[j]=[predict(m,f.x),frequency(m)]
 m.current=predict(m,f.x);if(predictions[j])m.frozen={at:t,p:m.current}
 const exited=prior?.events||[]
 for(const e of exited)if(e.variant==='live'&&prior.source===source){
 const post=study.stats[e.i].after[j],change=row[4]/e.out-1
 post.n++;post.higher+=Number(change>0);post.sum+=change
 const item=study.recent.find(r=>r.t===e.t&&r.i===e.i)
 if(item)item.after[j]=change
 }
 }
 // The controls and all challengers start flat, with identical capital and fills.
 const scores=study.stats.map(b=>predict(b.model,f.x))
 const controls=study.trials.control.map(b=>b.value)
 for(const v of variants)study.trials[v].forEach((b,i)=>{
 const m=study.stats[i].model
 const allow=v==='control'||v==='volume'&&f.volume>=1||v==='trend'&&f.regime!=='down'||
 v==='adaptive'&&(m.n<50||scores[i]>=frequency(m))||v==='news'&&(!f.news||f.tone>=0&&!f.rumors)
 if(v==='adaptive'&&m.n>=50&&!b.assessment){
 b.assessment={at:t,value:b.value,control:controls[i],count:b.count,blocked:0,seen:0,peak:b.value,dd:0}
 }
 if(b.assessment&&!b.pos&&sig[i][0]&&b.dd<.15){
 b.assessment.seen++
 if(!allow)b.assessment.blocked++
 }
 execute(b,i,allow,v)
 if(b.assessment){
 const a=b.assessment
 a.peak=Math.max(a.peak,b.value)
 a.dd=Math.max(a.dd,1-b.value/a.peak)
 }
 })
 const opens=[]
 for(const v of ['live',...variants]){
 const group=v==='live'?bots:study.trials[v]
 group.forEach((b,i)=>{
 if(b.pos?.at===t||events.some(e=>e.i===i&&e.variant===v&&e.at===t)){
 opens.push([v,i])
 if(v==='live')study.entries[i]={at:t,f,source,score:scores[i],base:frequency(study.stats[i].model)}
 }
 })
 }
 for(const e of events)if(e.variant==='live'){
 const b=study.stats[e.i],entry=study.entries[e.i]
 const valid=entry&&entry.at===e.at
 study.closed++;b.n++;b.wins+=Number(e.pnl>0)
 b.gain+=Math.max(0,e.pnl);b.loss+=Math.max(0,-e.pnl)
 b.stops+=Number(e.action==='Стоп');b.goals+=Number(e.action==='Цель');b.signals+=Number(e.action==='Сигнал')
 b.minutes+=(t-e.at)/60;b.streak=e.pnl<0?b.streak+1:0;b.worst=Math.max(b.worst,b.streak)
 if(valid&&entry.source===source){
 learn(b.model,entry.f.x,entry.score,Number(e.pnl>0),entry.base)
 const keys=[entry.f.regime,entry.f.volume>=1?'high':'low',entry.f.rsi<30?'oversold':entry.f.rsi>70?'hot':'middle']
 if(entry.f.news)keys.push(entry.f.rumors?'rumor':entry.f.tone<0?'negative':entry.f.tone>0?'positive':'neutral')
 for(const key of keys){
 const g=b.contexts[key]??={n:0,pnl:0,wins:0}
 g.n++;g.pnl+=e.pnl;g.wins+=Number(e.pnl>0)
 }
 }else study.skipped++
 study.recent.unshift({...e,after:[],entryInfo:valid?entry:null})
 study.recent.length=Math.min(40,study.recent.length)
 delete study.entries[e.i]
 }
 study.minutes++;study.time=t;study.latest=f;study.source=source
 const record={row,source,f,price,opens,events,predictions,scores,signals:sig}
 if(news&&news.seen<=t&&study.press?.seen!==news.seen){record.press=news;study.press=news}
 if(study.minutes===1)record.warmup=past
 pending.set(t,record)
}
export async function studyTick(tx,s,rows,source){
 const fresh=rows.filter(r=>r[0]>s.time).slice(s.time?0:-1)
 if(!fresh.length)return
 const study=await tx.get('study:v1')||initialStudy(s)
 const news=await tx.get('press:v1')
 const pending=new Map(),first=fresh[0][0]
 const needed=[...new Set(fresh.flatMap(r=>horizons.map(h=>r[0]-h*60)).filter(t=>t<first&&t>=study.since))].map(archiveKey)
 for(let i=0;i<needed.length;i+=64){
 const found=await tx.get(needed.slice(i,i+64))
 for(const record of found.values())pending.set(record.row[0],record)
 }
 advance(s,rows,bar=>collect(study,bar,source,news,pending))
 for(const [t,record] of pending)if(t>=first)await tx.put(archiveKey(t),record)
 await tx.put('study:v1',study)
}
