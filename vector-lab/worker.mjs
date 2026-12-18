import effects from './vector-fx.txt'
import {auth,host} from './auth.mjs'
import login from './login.html'
import {start,advance} from './engine.mjs'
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
 advance(s,rows)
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
const worker = {
 async scheduled(event,env){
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
 const api=path==='/api/league'
 const html=path==='/'||path==='/arena.html'?arena:path==='/index.html'||path==='/terminal'?home:null
 if(!api&&!html)return new Response(null,{status:404})
 const session=await league(env).fetch('https://internal/auth/session',{headers:{cookie:req.headers.get('Cookie')||''}})
 if(!session.ok)return api?Response.json({error:'unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}}):new Response(login,{headers})
 return api?league(env).fetch('https://internal/read'):new Response(html,{headers})
 }
}
export default worker