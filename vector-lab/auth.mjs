import {generateAuthenticationOptions,generateRegistrationOptions,verifyRegistrationResponse,verifyAuthenticationResponse} from '@simplewebauthn/server'
export const host='vector-lab.dealer-evaluation-edge.workers.dev'
const origin='https://'+host
const ownerHash='f43016a156adfc5db588a2c1d17762062b49f3891b7711bb0afb1af6ee21cb97'
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')
function reply(body,status=200,cookie){
 const headers={'Cache-Control':'no-store'}
 if(cookie!==undefined)headers['Set-Cookie']='__Host-vector='+cookie+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(cookie?43200:0)
 return Response.json(body,{status,headers})
}
export async function auth(req,db){
 const path=new URL(req.url).pathname
 const token=req.headers.get('Cookie')?.match(/(?:^|; *)__Host-vector=([a-f0-9-]{36})(?:;|$)/)?.[1]
 const sid=token?await sha(token):''
 const sessions=await db.get('phone-v2:sessions')||[]
 const active=sessions.some(s=>s.id===sid&&s.until>Date.now())
 if(req.method==='GET')return reply({active},active?200:401)
 if(req.method!=='POST'||req.headers.get('Origin')!==origin||req.headers.get('Content-Type')!=='application/json')return reply({},403)
 if(path==='/auth/logout'){
 await db.transaction(async tx=>tx.put('phone-v2:sessions',(await tx.get('phone-v2:sessions')||[]).filter(s=>s.id!==sid)))
 return reply({},200,'')
 }
 try{
 const input=await req.json()
 const key=await db.get('phone-v2:credential')
 if(path==='/auth/options'){
 const setup=!key
 if(setup&&await sha(String(input.code||'').replace(/[\s-]/g,'').toLowerCase())!==ownerHash)return reply({setup:true},403)
 const options=setup?await generateRegistrationOptions({rpName:'Vector Lab',rpID:host,userName:'Vector Owner',attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required',authenticatorAttachment:'platform'}}):await generateAuthenticationOptions({rpID:host,userVerification:'required',allowCredentials:[{id:key.id}]})
 const id=crypto.randomUUID()
 await db.transaction(async tx=>{
 const q=(await tx.get('phone-v2:pending')||[]).filter(x=>x.until>Date.now()).slice(-31)
 q.push({id,setup,challenge:options.challenge,until:Date.now()+180000})
 await tx.put('phone-v2:pending',q)
 })
 return reply({setup,options,id})
 }
 if(path!=='/auth/verify')return reply({},404)
 const job=await db.transaction(async tx=>{
 const q=await tx.get('phone-v2:pending')||[]
 const j=q.find(x=>x.id===input.id)
 if(j)await tx.put('phone-v2:pending',q.filter(x=>x.id!==input.id))
 return j
 })
 if(!job||job.setup!==!key||job.until<=Date.now())return reply({},403)
 const opts={response:input.response,expectedChallenge:job.challenge,expectedOrigin:origin,expectedRPID:host,requireUserVerification:true}
 const v=job.setup?await verifyRegistrationResponse(opts):await verifyAuthenticationResponse({...opts,credential:key})
 if(!v.verified)return reply({},403)
 const token=crypto.randomUUID(),id=await sha(token)
 await db.transaction(async tx=>{
 const current=await tx.get('phone-v2:credential')
 if(job.setup){
 if(current)throw Error()
 await tx.put('phone-v2:credential',v.registrationInfo.credential)
 await tx.delete('phone-v2:pending')
 }else{
 if(!current||current.counter!==key.counter)throw Error()
 await tx.put('phone-v2:credential',{...current,counter:v.authenticationInfo.newCounter})
 }
 const list=(await tx.get('phone-v2:sessions')||[]).filter(s=>s.until>Date.now()).slice(-7)
 await tx.put('phone-v2:sessions',[...list,{id,until:Date.now()+43200000}])
 })
 return reply({ok:true},200,token)
 }catch{return reply({},403)}
}