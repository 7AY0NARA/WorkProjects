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
 const g=study.gen2??=generation2(first)
 await warm2(tx,g,study)
 for(const [t,record] of pending)if(t>=first){
 record.gen2=tick2(g,record.row,news,source)
 await tx.put(archiveKey(t),record)
 }
 await tx.put('study:v1',study)
}

// Second generation. Historical data warms up indicators only. No retroactive orders.
const fee2=.0015, periods2=[5,15,30,60]
export function account2(){
 return {balance:10000,value:10000,peak:10000,dd:0,n:0,wins:0,fees:0,shorts:0,p:null,reason:'Прогрев'}
}
function generation2(t){
 return {since:t,time:0,cursor:t,log:[],frames:periods2.map(minutes=>({
 minutes,bars:[],partial:null,entry:model(),exit:model(),pending:[],pairs:rules.map(name=>({name,control:account2(),bot:account2()}))
 }))}
}
function combine2(a,row){
 const [t,l,h,o,c,v]=row
 return a?[a[0],Math.min(a[1],l),Math.max(a[2],h),a[3],c,a[5]+(+v||0)]:[t,l,h,o,c,+v||0]
}
// Read at most one hour of older records per tick and prepend only contiguous bars.
async function warm2(tx,g,study){
 if(g.cursor<=study.since||g.frames.every(f=>f.bars.length>=80))return
 const end=g.cursor,from=Math.max(study.since,Math.floor((end-1)/3600)*3600)
 const keys=[]
 for(let t=from;t<end;t+=60)keys.push(archiveKey(t))
 if(!keys.length)return
 const found=await tx.get(keys),rows=keys.map(k=>found.get(k)?.row)
 const first=rows.findLastIndex((row,i)=>!row||row[0]!==from+i*60)+1
 for(const f of g.frames){
 if(f.bars.length>=80)continue
 const add=[]
 let bar=null
 for(const row of rows.slice(first)){
 if(row[0]%(60*f.minutes)===0)bar=combine2(null,row)
 else if(bar)bar=combine2(bar,row)
 if(bar&&(row[0]+60)%(60*f.minutes)===0){add.push(bar);bar=null}
 }
 f.bars=add.concat(f.bars).slice(-80)
 if(end===g.since&&bar)f.partial=bar
 }
 g.cursor=first?study.since:from
}
function frameDecision2(f,t,news,source){
 const a=f.bars,plain=signals(a),mirror=signals(a.map(([t,l,h,o,c,v])=>[t,1/h,1/l,1/o,1/c,v]))
 const info=factors(a,plain,t,news),price=a.at(-1)[4],atr=info.atr/price
 const x=info.x,queue=[]
 for(const item of f.pending){
 item.left--
 if(item.left>0){queue.push(item);continue}
 if(item.source!==source)continue
 const m=f[item.kind]
 learn(m,item.x,item.p,Number(price>item.price),item.base)
 }
 f.pending=queue
 // Entry learns the three-bar direction, exit independently learns the next bar.
 const estimate=(kind,left)=>{
 const m=f[kind],p=predict(m,x)
 f.pending.push({kind,x,p,base:frequency(m),price,left,source})
 return p
 }
 const entry=estimate('entry',3),exit=estimate('exit',1)
 const info2={time:t,atr,volume:info.volume,tone:info.tone,rumors:info.rumors,news:info.news,entry,exit}
 f.info=info2
 return {plain,mirror,...info2}
}
function profit2(p,out){
 const fees=p.qty*(p.entry+out)*fee2
 return {fees,pnl:p.side*p.qty*(out-p.entry)-fees}
}
export function run2(b,i,adaptive,f,row,d,events){
 const [t,l,h,o,c]=row,unit=60*f.minutes
 let p=b.p,why='',out=o
 if(p){
 const side=p.side,age=(t-p.at)/unit
 const hit=(price,level)=>side*(price-level)
 if(hit(o,p.stop)<=0)why='Стоп'
 else if(hit(o,p.goal)>=0){why='Цель';out=p.goal}
 else if(d){
 const reverse=(side===1?d.plain:d.mirror)[i][1]
 const weak=side*(d.exit-.5)<-.08&&f.exit.n>=50
 if(!adaptive&&reverse)why='Сигнал'
 if(adaptive){
 if(age>=p.life)why='Лимит времени'
 else if(age>=2&&weak)why='Модель выхода'
 else if(age>=2&&reverse&&(profit2(p,o).pnl>0||age>=Math.ceil(p.life/2)))why='Сигнал'
 if(!why){
 const next=side===1?p.high-p.distance:p.low+p.distance
 p.stop=side===1?Math.max(p.stop,next):Math.min(p.stop,next)
 if(hit(o,p.stop)<=0)why='Трейлинг'
 }
 }
 }
 }else if(d&&b.dd<.15){
 const side=Number(d.plain[i][0])-Number(d.mirror[i][0])
 const risk=Math.max(.004,Math.min(.025,1.6*d.atr))
 const potential=2.5*d.atr
 let reason=''
 if(!side)reason='Нет сигнала'
 else if(adaptive){
 if(d.volume<1)reason='Слабый объём'
 else if(d.rumors||d.tone*side<0)reason='Новости'
 else if(potential<2*fee2+.0015)reason='Малый диапазон'
 else if(f.entry.n>=50&&side*(d.entry-.5)<.03)reason='Фильтр модели'
 }
 b.reason=reason
 if(!reason){
 const dist=adaptive?risk:.02
 p=b.p={at:t,side,entry:o,qty:b.balance*.25/(o*(1+fee2)),stop:o*(1-side*dist),goal:o*(1+side*2*dist),
 distance:o*dist,life:adaptive?Math.max(4,Math.min(16,Math.round(.032/Math.max(d.atr,.0001)))):null,high:o,low:o}
 events.push({minutes:f.minutes,i,adaptive,kind:'open',t,side,entry:o,stop:p.stop,goal:p.goal,life:p.life})
 }
 }
 if(p&&!why){
 // Conservative ordering on ambiguous one-minute candles.
 if(p.side===1?l<=p.stop:h>=p.stop){out=p.stop;why=p.side*(p.stop-p.entry)>0?'Трейлинг':'Стоп'}
 else if(p.side===1?h>=p.goal:l<=p.goal){out=p.goal;why='Цель'}
 else{p.high=Math.max(p.high,h);p.low=Math.min(p.low,l)}
 }
 if(p&&why){
 const {fees,pnl}=profit2(p,out)
 b.balance+=pnl;b.n++;b.wins+=Number(pnl>0);b.shorts+=Number(p.side<0);b.fees+=fees
 events.push({minutes:f.minutes,i,adaptive,kind:'close',t,at:p.at,side:p.side,entry:p.entry,out,why,pnl,fees})
 b.p=null;b.reason='Ожидание'
 }
 b.value=b.balance+(b.p?profit2(b.p,c).pnl:0)
 b.peak=Math.max(b.peak,b.value);b.dd=Math.max(b.dd,1-b.value/b.peak)
 if(!b.p&&b.dd>=.15)b.reason='Лимит просадки'
}
function tick2(g,row,news,source){
 const t=row[0],events=[],decisions=[]
 if(g.time&&t!==g.time+60)throw Error('Generation 2 gap')
 if(!g.time)g.base=row[3]
 g.time=t;g.hold=row[4]/g.base*(1-fee2)/(1+fee2)-1
 for(const f of g.frames){
 const unit=f.minutes*60,boundary=t%unit===0
 const d=boundary&&f.bars.length===80?frameDecision2(f,t,news,source):null
 if(d){
 if(!f.started){f.started=t;f.base=row[3]}
 decisions.push({minutes:f.minutes,...d})
 }
 if(f.started){
 f.hold=row[4]/f.base*(1-fee2)/(1+fee2)-1
 f.pairs.forEach(({control,bot},i)=>{
 run2(control,i,false,f,row,d,events)
 run2(bot,i,true,f,row,d,events)
 })
 }
 if(boundary)f.partial=combine2(null,row)
 else if(f.partial)f.partial=combine2(f.partial,row)
 if((t+60)%unit===0&&f.partial){
 f.bars.push(f.partial);if(f.bars.length>80)f.bars.shift()
 f.partial=null
 }
 }
 for(const e of events)if(e.kind==='close')g.log.unshift(e)
 g.log.length=Math.min(80,g.log.length)
 return {events,decisions}
}
