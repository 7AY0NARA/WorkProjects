import {start,advance} from './engine.mjs'
import home from './index.html'
import arena from './arena.html'
export class League{
 constructor(ctx){this.db=ctx.storage}
 async fetch(req){
 if(req.method==='POST'){
 const rows=await req.json()
 if(!Array.isArray(rows)){
 await this.db.put('health',rows)
 return new Response('ok')
 }
 await this.db.transaction(async tx=>{
 let s=await tx.get('state')||start()
 advance(s,rows)
 await tx.put('state',s)
 await tx.put('health',{checked:Date.now(),status:'ok'})
 })
 return new Response('ok')
 }
 return Response.json({health:await this.db.get('health')||null,...(await this.db.get('state')||start())},{headers:{'Cache-Control':'no-store'}})
 }
}
function league(env){return env.LEAGUE.get(env.LEAGUE.idFromName('btc-v1'))}
export default {
 async scheduled(event,env){
 let status='network'
 try{
 const minute=Math.floor(Date.now()/60000)*60
 const r=await fetch('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60&start='+new Date((minute-240*60)*1000).toISOString()+'&end='+new Date(minute*1000).toISOString(),{headers:{'User-Agent':'VectorLab/1.0'}})
 status='Coinbase HTTP '+r.status
 if(!r.ok)throw Error('Coinbase '+r.status)
 const now=Math.floor(Date.now()/60000)*60
 const rows=(await r.json()).filter(x=>x[0]<now).sort((a,b)=>a[0]-b[0])
 status='stale '+rows.at(-1)?.[0]
 if(!rows.length||rows.at(-1)[0]<now-120)throw Error('stale feed')
 status='validation or storage'
 const reply=await league(env).fetch('https://internal/tick',{method:'POST',body:JSON.stringify(rows)})
 if(!reply.ok)throw Error('storage')
 }catch(err){await league(env).fetch('https://internal/status',{method:'POST',body:JSON.stringify({checked:Date.now(),status})});throw err}
 },
 async fetch(req,env){
 if(req.method!=='GET')return new Response(null,{status:405})
 const path=new URL(req.url).pathname
 if(path==='/api/league')return league(env).fetch('https://internal/read')
 const html=path==='/'||path==='/arena.html'?arena:path==='/index.html'||path==='/terminal'?home:null
 return html?new Response(html,{headers:{'Content-Type':'text/html;charset=UTF-8','X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404})
 }
}