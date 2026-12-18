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
#rain{position:fixed;inset:0;width:100%;height:100%;margin:0;pointer-events:none;z-index:0;mask-image:linear-gradient(90deg,#000,rgba(0,0,0,.68) 18%,rgba(0,0,0,.35) 48%,rgba(0,0,0,.68) 82%,#000)}
main,header{position:relative;z-index:1}
body.fx article{background:rgba(16,24,34,.91)}
body.fx main:has(#err){box-shadow:0 12px 72px #0006,0 0 42px #39eaba09;background:rgba(16,24,34,.97)}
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
if($('header'))$('header').append(control)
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
 ctx.font='12px ui-monospace,monospace'
 const spacing=width<600?24:29
 drops=Array.from({length:Math.ceil(width/spacing)},(_,i)=>({
 x:5+i*spacing,y:Math.random()*(height+360)-160,speed:19+Math.random()*38,
 count:7+Math.floor(Math.random()*14),light:.45+.55*Math.random(),seed:Math.floor(Math.random()*900)
 }))
}
function rain(time){
 if(!enabled||document.hidden)return
 frame=requestAnimationFrame(rain)
 if(time-last<(width<600?65:48))return
 const elapsed=Math.min(.12,(time-last)/1000);last=time
 ctx.clearRect(0,0,width,height)
 for(const d of drops){
 d.y+=d.speed*elapsed
 if(d.y>height+16*d.count){d.y=-Math.random()*220;d.seed+=383}
 const step=Math.floor(d.y/16)
 for(let j=0;j<d.count;j++){
 const y=d.y-j*16
 if(y<0||y>height+16)continue
 ctx.globalAlpha=d.light*(j===0 ? .37:.22*(1-j/d.count)**1.35)
 ctx.fillStyle=j===0?'#99ffdb':'#38dba5'
 const k=Math.abs(d.seed+(step-j)*17+(j===0?Math.floor(time/250):0))
 ctx.fillText(glyphs[k%glyphs.length],d.x,y)
 }
 }
}
function refresh(){
 cancelAnimationFrame(frame)
 enabled=!reduced.matches&&pref!=='off'&&!!ctx
 document.body.classList.toggle('fx',enabled)
 backdrop.hidden=!enabled
 control.disabled=reduced.matches
 control.setAttribute('aria-pressed',String(enabled))
 control.title=reduced.matches?'Анимация отключена в настройках устройства':enabled?'Отключить анимацию':'Включить анимацию'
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
if($('#terminal')){lastTab=0;enter(all('#terminal>article'))}
if($('#bots')?.children.length)window.vectorAfter(null,all('#bots .bot').map(x=>x.dataset.name),Number($('#cards b')?.textContent.slice(1)))
