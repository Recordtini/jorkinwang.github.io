import {kit} from './kit.js?v=3';
import {UI} from './ui.js';
import {retail} from './retail.js';
import {RetailFreezeFrame} from './retail-freeze-frame.js';
const K=await kit(37),{ex,reg,g,cv,au}=K;
// Base constructor 5beaa0 -> 5a9fb0 -> binder 5aa0c0 publishes resource
// 0xe22 at field 0x17a0: the original shared slide sound, from screen 016.
await au.addScreens([16]);
const ui=await new UI(reg,37).preload();ui.setView(ui.S.views[0]);ui.labelCenter=true;ui.labelColor='#000';
const style=reg.style(ui.field(0x17f0).id);await Promise.all(style.map(async s=>{reg.imgs.set(s.img,await reg.img(s.img));reg.fonts.set(s.font,await reg.font(s.font));}));
const [product]=(await retail()).take('Prize4',0);
const controller=new RetailFreezeFrame(ex,ui,{price:product.price,slot:Math.floor(Math.random()*8),draws:Array.from({length:8},()=>Math.floor(Math.random()*100))});
const stop=ui.field(0x17f8);let dead=false,started=false,caption='',last=performance.now();const skip=au.skipButton;
function apply(s){
 for(const e of s.events){
  if(e.kind==='speech'){
   cancelVoice();
   caption=(reg.text(ui.field(e.text).id)||'').replace('{currentPrice}',String(s.selected));K.caption=caption;
   au.introActive=true;if(skip)skip.style.display='block';au.say(ui.field(e.field).name);
  }else if(e.kind==='effect'){
   const id=e.field===0x17a0?0xe22:ui.field(e.field).id;au.sfx(reg.by[id].name);
  }else if(e.kind==='return'){K.caption='';if(skip)skip.style.display='none';}
 }
 window.__fz={done:s.done,won:Number(s.won),cur:s.selected,real:s.real,idle:!au.speaking&&!au.speechQ.length,phase:s.phase,enabled:s.enabled,index:s.wheel.index};
}
function cancelVoice(){au.speechToken++;au.speechQ.length=0;const source=au.activeSpeech;au.activeSpeech=null;au.speaking=false;if(source)try{source.stop();}catch{}}
au.onCaption=t=>{K.caption=t?caption:'';};
au.onIdle=()=>{if(!dead){apply(controller.act(1));if(!au.speaking&&skip)skip.style.display='none';}};
au.skipIntro=()=>{cancelVoice();K.caption='';apply(controller.act(1));if(!au.speaking&&skip)skip.style.display='none';};
if(skip){skip.onclick=()=>au.skipIntro();skip.textContent='Skip voiceover';}
cv.onpointerdown=e=>{
 au.unlock();const r=cv.getBoundingClientRect();K.ptr={x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};
 if(!started){started=true;apply(controller.act(0));return;}
 if(controller.value.enabled&&ui.contains(stop,K.ptr.x,K.ptr.y))apply(controller.act(2));
};
function frame(now){
 if(dead)return;requestAnimationFrame(frame);const dt=Math.max(0,Math.min(100,Math.trunc(now-last)));last=now;
 if(started)apply(controller.act(3,dt));g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,K.ptr.x,K.ptr.y);K.drawCaption();
 cv.style.cursor=!started||(controller.value.enabled&&ui.contains(stop,K.ptr.x,K.ptr.y))?'pointer':'default';
}
window.__fzRuntime={controller,ui,product,audio:au};window.__disposeSegment=()=>{dead=true;cancelVoice();delete window.__fzRuntime;};
apply(controller.value);requestAnimationFrame(frame);window.__ready=true;
if(navigator.userActivation?.hasBeenActive){started=true;apply(controller.act(0));}
