import effects from './vector-fx.txt'
import {auth,host} from './auth.mjs'
import login from './login.html'
import {start,studyTick,archiveKey} from './engine.mjs'
import home from './index.html'
import arena from './arena.html'
export class League{
 constructor(ctx){this.db=ctx.storage}
 async alarm(){
 const h=await this.db.get('health')
 if(h&&Date.now()-h.checked<100000&&h.origin==='cron')return
 await this.db.setAlarm(Date.now()+60000)
 try{await worker.scheduled(null,{local:{fetch:(u,o)=>this.fetch(new Request(u,o))}})}catch(e){console.error(String(e))}
 }
 async fetch(req){
 if(new URL(req.url).pathname.startsWith('/auth/'))return auth(req,this.db)
 const url=new URL(req.url)
 if(url.pathname==='/study'){
 const result=await this.db.get('study:v1')
 return Response.json(result||null,{headers:{'Cache-Control':'private, no-store'}})
 }
 if(url.pathname==='/export'){
 const t=Number(url.searchParams.get('after')||0)
 if(!Number.isSafeInteger(t)||t<0)return new Response(null,{status:400})
 const data=await this.db.list({prefix:'research:v1:',startAfter:archiveKey(t),limit:120})
 return Response.json([...data.values()],{headers:{'Cache-Control':'private, no-store'}})
 }
 if(url.pathname==='/press'&&req.method==='POST'){
 await this.db.put('press:v1',await req.json())
 return new Response('ok')
 }
 if(req.method==='POST'){
 const rows=await req.json()
 const source=req.headers.get('x-source')
 const origin=req.headers.get('x-origin')||'cron'
 if(!Array.isArray(rows)){
 await this.db.put('health',{...rows,origin})
 return new Response('ok')
 }
 await this.db.transaction(async tx=>{
 let s=await tx.get('state')||start()
 await studyTick(tx,s,rows,source)
 s.source=source
 await tx.put('state',s)
 await tx.put('health',{checked:Date.now(),origin,status:'ok'})
 })
 return new Response('ok')
 }
 const health=await this.db.get('health')||null
 if((!health||Date.now()-health.checked>125000)&&await this.db.getAlarm()===null)await this.db.setAlarm(Date.now()+1500)
 return Response.json({health,...(await this.db.get('state')||start())},{headers:{'Cache-Control':'no-store'}})
 }
}
function league(env){return env.LEAGUE.get(env.LEAGUE.idFromName('btc-v1'))}
const feeds=[
 ['CoinDesk','https://www.coindesk.com/arc/outboundfeeds/rss/','coindesk.com'],
 ['Cointelegraph','https://cointelegraph.com/rss','cointelegraph.com']
]
function parseFeed(xml,[source,,domain],now){
 const items=[]
 for(const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
 const field=key=>(m[1].match(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+key+'>','i'))?.[1]||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').trim().replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
 const title=field('title').slice(0,260),time=Date.parse(field('pubDate'))
 if(!title||!(time<=now&&now-time<86400000))continue
 try{
 const u=new URL(field('link'))
 if(u.protocol!=='https:'||![domain,'www.'+domain].includes(u.hostname)||u.username||u.password)continue
 items.push({source,title,time,url:u.href})
 }catch{}
 if(items.length>=65)break
 }
 return items
}
async function headlines(req){
 const cache=caches.default,key=new Request(new URL('/api/headlines',req.url))
 const send=data=>Response.json(data,{headers:{'Cache-Control':'private, no-store'}})
 const hit=await cache.match(key)
 if(hit)return send(await hit.json())
 const checked=Date.now(),sources=[]
 const items=(await Promise.all(feeds.map(async feed=>{
 try{
 const res=await fetch(feed[1],{signal:AbortSignal.timeout(6000),headers:{Accept:'application/rss+xml, application/xml, text/xml'}})
 if(!res.ok)return []
 const xml=(await res.text()).slice(0,1500000)
 if(!/<item\b/i.test(xml))return []
 const rows=parseFeed(xml,feed,checked)
 if(rows.length)sources.push(feed[0])
 return rows
 }catch{return []}
 }))).flat().sort((a,b)=>b.time-a.time)
 const data={checked,sources,items}
 await cache.put(key,Response.json(data,{headers:{'Cache-Control':'public, max-age='+(items.length?300:60)}})).catch(()=>{})
 return send(data)
}
async function captureNews(dest){
 const res=await headlines(new Request('https://'+host+'/api/headlines'))
 const {sources,items}=await res.json()
 const btc=items.filter(x=>/\b(btc|bitcoin)\b/i.test(x.title)).slice(0,12)
 let rumors=0,positive=false,negative=false
 for(const {title} of btc){
 if(/\b(rumou?rs?|unconfirmed|allegedly|reportedly|sources?|leaked?|speculation|insiders?|in talks)\b/i.test(title)){rumors++;continue}
 if(/\?|\b(denies|not|no|if|fake|false|may|could|might|would|will|prediction|forecast)\b/i.test(title))continue
 if(/\b(approval|approved|inflows?|surges?|rallies|adoption|gains?)\b/i.test(title))positive=true
 if(/\b(hacked|hack|lawsuit|banned|rejected|outflows?|falls?|plunges?|drops?)\b/i.test(title))negative=true
 }
 await dest.fetch('https://internal/press',{method:'POST',body:JSON.stringify({seen:Math.ceil(Date.now()/1000),sources,items:btc,rumors,tone:Number(positive)-Number(negative)})})
}
const worker = {
 async scheduled(event,env,ctx){
 const dest=env.local||league(env)
 let status='network'
 try{
 const minute=Math.floor(Date.now()/60000)*60
 let rows,source
 for(const name of ['Kraken','Bitstamp']){
 try{
 const kr=name==='Kraken'
 const r=await fetch(kr?'https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=1&since='+(minute-300*60):'https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=60&limit=300&exclude_current_candle=true',{signal:AbortSignal.timeout(8000)})
 status=name+' HTTP '+r.status
 if(!r.ok)continue
 const j=await r.json()
 const raw=kr?j.result.XXBTZUSD.map(x=>[+x[0],+x[3],+x[2],+x[1],+x[4],+x[6]]):j.data.ohlc.map(x=>[+x.timestamp,+x.low,+x.high,+x.open,+x.close,+x.volume])
 let a=raw.filter(x=>x[0]<minute).sort((a,b)=>a[0]-b[0])
 status=name+' stale'
 if(a.length>=81&&a.at(-1)[0]>=minute-120){rows=a;source=name;break}
 }catch{status=name+' feed error'}
 }
 if(!rows)throw Error(status)
 status='validation or storage'
 const reply=await dest.fetch('https://internal/tick',{method:'POST',headers:{'x-source':source,'x-origin':env.local?'alarm':'cron'},body:JSON.stringify(rows)})
 if(!reply.ok)throw Error('storage')
 if(ctx&&minute%900===0)ctx.waitUntil(captureNews(dest).catch(()=>{}))
 }catch(err){await dest.fetch('https://internal/status',{method:'POST',headers:{'x-origin':env.local?'alarm':'cron'},body:JSON.stringify({checked:Date.now(),status})});throw err}
 },
 async fetch(req,env){
 const url=new URL(req.url),path=url.pathname
 if(url.host!==host||url.protocol!=='https:')return new Response(null,{status:404})
 const headers={'Content-Type':'text/html;charset=UTF-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://data-api.binance.vision; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",'Referrer-Policy':'no-referrer'}
 if(path.startsWith('/auth/')){
 if(req.method!=='POST'||!['/auth/options','/auth/verify','/auth/logout'].includes(path))return new Response(null,{status:405})
 return league(env).fetch(req)
 }
 if(req.method!=='GET')return new Response(null,{status:405})
 if(path==='/vector-fx.js')return new Response(effects,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}})
 const news=path==='/api/headlines',study=path==='/api/study'||path==='/api/export',api=news||study||path==='/api/league'
 const html=path==='/'||path==='/arena.html'?arena:path==='/index.html'||path==='/terminal'?home:null
 if(!api&&!html)return new Response(null,{status:404})
 const session=await league(env).fetch('https://internal/auth/session',{headers:{cookie:req.headers.get('Cookie')||''}})
 if(!session.ok)return api?Response.json({error:'unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}}):new Response(login,{headers})
 if(study)return league(env).fetch('https://internal'+path.slice(4)+url.search)
 if(news)return headlines(req)
 return api?league(env).fetch('https://internal/read'):new Response(html,{headers})
 }
}
export default worker