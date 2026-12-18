import {animate,stagger} from 'motion'
const $=q=>document.querySelector(q), all=q=>Array.from(document.querySelectorAll(q))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const backdrop=document.createElement('canvas')
backdrop.id='rain'
backdrop.setAttribute('aria-hidden','true')
document.body.prepend(backdrop)
const ctx=backdrop.getContext('2d')
const style=document.createElement('style')
style.textContent=`
#rain{position:fixed;inset:0;width:100%;height:100%;margin:0;pointer-events:none;z-index:0;mask-image:linear-gradient(90deg,#000 0%,#000b 25%,#0009 50%,#000b 75%,#000)}
main{position:relative;z-index:1}
body>header{position:sticky;top:0;z-index:10;box-shadow:0 5px 16px #03091055}
html{scroll-padding-top:var(--vector-header,0px)}
@media(max-height:500px) and (max-width:1100px){
 body>header{padding:4px 10px;gap:4px}
 body>header #source{order:0;width:auto;max-width:32%;min-height:34px;padding:4px}
 body>header small.end{font-size:10px}
 @media(max-width:620px){body>header small.end{font-size:0}body>header small.end:after{content:"PAPER";font-size:9px}}
 body>header strong{margin-right:auto}
 body>header nav a{min-height:34px}
 #report #curve{height:clamp(115px,38svh,180px)}
}
body.fx article{background:rgba(14,22,32,.84)}
@media(max-width:820px){
 #rain{mask-image:none;-webkit-mask-image:none}
 body.fx article{background:rgba(12,21,30,.74)}
 body.fx header{background:#0d141d}
 body.fx main:has(#err){background:rgba(14,23,33,.88)}
 body.fx main{ text-shadow:0 1px 3px #070d15 }
}
body.fx main:has(#err){box-shadow:0 12px 72px #0006,0 0 42px #39eaba09;background:rgba(16,24,34,.94)}
body.fx button{transition:background .18s,border-color .18s,box-shadow .18s,scale .16s}
body.fx button:active{scale:.97}
body.fx #rank tr:hover,body.fx .bot:hover{background:#52e4b009}
body.fx #rank tr{transition:background .24s}
body.fx main button:not(:disabled):hover{box-shadow:0 0 20px #52e4b015}
body.fx #cards article,body.fx #metrics article{transition:border-color .25s}
body.fx #cards article:hover,body.fx #metrics article:hover{border-color:#38665a}
#fxToggle{display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 11px;width:auto;min-height:36px;font:600 11px system-ui;letter-spacing:.08em;border:1px solid #334455;background:#101923;color:#95a7bb;border-radius:20px;cursor:pointer}
#fxToggle[aria-pressed=true]{color:#65dfb7;border-color:#285349;background:#102822}
#fxToggle svg{width:16px;height:16px;margin:0;color:inherit}
#fxToggle.login{position:fixed;right:14px;top:max(12px,env(safe-area-inset-top));z-index:2}
@media(max-width:820px){header #fxToggle{padding:7px;min-width:36px}header #fxToggle span{display:none}header strong{letter-spacing:1px}header{gap:6px}}
@media(max-height:610px){#fxToggle.login{position:absolute;top:8px;right:8px;padding:6px}#fxToggle.login span{display:none}}
`
document.head.append(style)
const control=document.createElement('button')
control.id='fxToggle'
control.type='button'
control.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 3v6m0 4v2M8 6v11m5-15v5m0 4v2m4-8v10"/></svg><span>FX</span>'
const topBar=$('header')
if(topBar){
 topBar.append(control)
 const syncHeader=()=>document.documentElement.style.setProperty('--vector-header',(topBar.offsetHeight+8)+'px')
 syncHeader()
 if('ResizeObserver' in window)new ResizeObserver(syncHeader).observe(topBar)
 else window.addEventListener('resize',syncHeader)
}
else{control.className='login';document.body.append(control)}
let pref,enabled=false,frame=0,last=0,drops=[],width,height
try{pref=localStorage.getItem('vector-effects')}catch{}
const glyphs='01ABCDEF789≡+><:/|∆アイウエオカキクケコサシスセソタチツナニヌネノ'
function size(){
 if(!enabled)return
 width=innerWidth;height=innerHeight
 const d=Math.min(1.5,devicePixelRatio||1)
 backdrop.width=width*d;backdrop.height=height*d
 ctx.setTransform(d,0,0,d,0,0)
 const phone=width<=820
 ctx.font=(phone?12:13)+'px ui-monospace,monospace'
 const spacing=phone?18:22
 // One uninterrupted repeating lane per column, with independent spacing and phase.
 drops=Array.from({length:Math.ceil(width/spacing)},(_,i)=>{
 const count=15+Math.floor(Math.random()*11)
 const period=count+5+Math.floor(Math.random()*8)
 return {x:Math.round((i+.5)*spacing)-5,y:Math.random()*period*16,speed:25+Math.random()*39,
 count,period,light:.64+.36*Math.random(),seed:Math.floor(Math.random()*900)}
 })
}
function rain(time){
 if(!enabled||document.hidden)return
 frame=requestAnimationFrame(rain)
 if(time-last<(width<=820?60:48))return
 const elapsed=Math.min(.12,(time-last)/1000);last=time
 ctx.clearRect(0,0,width,height)
 for(const d of drops){
 d.y=(d.y+d.speed*elapsed)%(d.period*16)
 const step=Math.floor(d.y/16)
 for(let row=0;row*16<height+16;row++){
 const j=((step-row)%d.period+d.period)%d.period
 if(j>=d.count)continue
 ctx.globalAlpha=d.light*(j===0 ? .54 : .35*(1-j/d.count)**1.15)
 ctx.fillStyle=j===0?'#99ffdb':'#38dba5'
 const k=d.seed+row*17+Math.floor(row/d.period)*11+(j===0?Math.floor(time/250):0)
 ctx.fillText(glyphs[k%glyphs.length],d.x,row*16+d.y%16)
 }
 }
}
function refresh(){
 cancelAnimationFrame(frame)
 enabled=!!ctx&&(pref==='on'||(!reduced.matches&&pref!=='off'))
 document.body.classList.toggle('fx',enabled)
 backdrop.hidden=!enabled
 control.disabled=false
 control.setAttribute('aria-pressed',String(enabled))
 control.title=enabled?'Отключить анимацию':'Включить анимацию'
 control.setAttribute('aria-label',control.title)
 if(enabled&&!document.hidden){if(width!==innerWidth||height!==innerHeight)size();frame=requestAnimationFrame(rain)}
 if(!enabled){for(const item of running)item.complete();running.clear()}
}
const running=new Set()
function play(...args){
 if(!enabled||document.hidden)return
 const animation=animate(...args)
 running.add(animation)
 animation.then(()=>running.delete(animation))
}
control.onclick=()=>{pref=enabled?'off':'on';try{localStorage.setItem('vector-effects',pref)}catch{}refresh()}
reduced.addEventListener('change',refresh)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('resize',size)
refresh()
const ease=[.22,.78,.26,1]
function enter(nodes){
 const shown=nodes.filter(n=>n.getClientRects().length)
 if(shown.length)play(shown,{opacity:[0,1],transform:['translateY(9px)','translateY(0px)']},{duration:.4,ease,delay:stagger(.038)})
}
function trace(){
 for(const p of all('main polyline,main>svg path')){
 if(!p.getClientRects().length)continue
 const len=p.getTotalLength()
 if(len>0)play(p,{strokeDasharray:[len+' '+len,len+' '+len],strokeDashoffset:[len,0]},{duration:.84,ease})
 }
}
function flash(node,up){
 if(node)play(node,{color:[up?'#52e4b0':'#ff7889',getComputedStyle(node).color]},{duration:1.15})
}
let first=true,oldPrice,lastTab,lastPair
const visibleRows=()=>all('#rank tr[data-name],#bots .bot').filter(x=>x.getClientRects().length)
window.vectorBefore=()=>new Map(visibleRows().map(x=>[x.dataset.name,x.getBoundingClientRect().top]))
window.vectorAfter=(before,names,price)=>{
 all('#rank tr').slice(1).forEach((row,i)=>row.dataset.name=names[i])
 const rows=visibleRows()
 if(first){enter(rows);trace();first=false}
 else for(const row of rows){
 const delta=before?.get(row.dataset.name)-row.getBoundingClientRect().top
 if(delta)play(row,{transform:['translateY('+delta+'px)','translateY(0px)']},{duration:.46,ease})
 }
 if(price&&oldPrice&&oldPrice!==price)flash($('#cards b'),price>oldPrice)
 oldPrice=price
}
window.vectorPage=(tab,pair,price)=>{
 if(tab!==lastTab)enter(all('#terminal>article,#historyPanel,#lab>article,#positions'))
 else if(pair!==lastPair&&tab===0)enter(all('#chart,#signal'))
 else if(pair===lastPair&&oldPrice&&price!==oldPrice)flash($('#price'),price>oldPrice)
 lastTab=tab;lastPair=pair;oldPrice=price
}
document.addEventListener('click',e=>{
 const detail=e.target.closest('.bot summary')
 if(detail)requestAnimationFrame(()=>{if(detail.parentNode?.open)enter([detail.nextElementSibling])})
})
enter(all('main:has(#err),main>section article,main>article'))
if($('#err'))trace()
if($('#terminal')){lastTab=$('#lab').hidden?($('#historyPanel').hidden?0:2):1;enter(all('#terminal>article,#historyPanel,#lab>article,#positions'))}
if($('#bots')?.children.length)window.vectorAfter(null,all('#bots .bot').map(x=>x.dataset.name),Number($('#cards b')?.textContent.slice(1)))
