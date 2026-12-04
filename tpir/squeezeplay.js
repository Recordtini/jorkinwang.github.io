import {kit} from './kit.js?v=3';
import {UI} from './ui.js';
import {retail} from './retail.js';
import {RetailSqueezePlay} from './retail-squeeze-play.js';
import {RetailImageHits} from './retail-image-hit.js';
const K=await kit(57),{ex,reg,g,cv,au}=K;
const ui=await new UI(reg,57).preload();ui.setView(ui.S.views[0]);ui.labelCenter=true;ui.labelColor='#fff';
const [product]=(await retail()).take('Prize4',0),price=Math.round(product.price);
const digits=String(price),draws=[...(digits[1]===digits[2]?[]:[1+Math.floor(Math.random()*3)]),...Array.from({length:128},()=>Math.floor(Math.random()*10))];
const controller=new RetailSqueezePlay(ex,ui,{price,draws});
const hits=new RetailImageHits(ex),choices=[1,2,3].map(i=>ui.field(0x186c+i*4));
for(const n of choices)if(!hits.frames.has(n.res))hits.register(n.res,reg.imgs.get(n.res),reg.meta.get(n.res));
let dead=false,started=false,caption='',last=performance.now();const skip=au.skipButton;
function cancelVoice(){au.speechToken++;au.speechQ.length=0;const source=au.activeSpeech;au.activeSpeech=null;au.speaking=false;if(source)try{source.stop();}catch{}}
function apply(s){
 for(const e of s.events)if(e.kind==='speech'){
  cancelVoice();caption=(reg.text(ui.field(e.text).id)||'').replace('{currentPrice}',String(s.real));K.caption=caption;
  au.introActive=true;if(skip)skip.style.display='block';au.say(ui.field(e.field).name);
 }else if(e.kind==='return'){K.caption='';if(skip)skip.style.display='none';}
 window.__sq={ph:s.phase,phase:s.phase,selected:s.selected,won:Number(s.won),real:s.real,shown:s.shown,done:s.done,enabled:s.enabled,idle:!au.speaking&&!au.speechQ.length};
}
au.onCaption=t=>{K.caption=t?caption:'';};
au.onIdle=()=>{if(!dead){apply(controller.act(1));if(!au.speaking&&skip)skip.style.display='none';}};
au.skipIntro=()=>{cancelVoice();K.caption='';apply(controller.act(1));if(!au.speaking&&skip)skip.style.display='none';};
if(skip){skip.onclick=()=>au.skipIntro();skip.textContent='Skip voiceover';}
cv.onpointerdown=e=>{
 au.unlock();const r=cv.getBoundingClientRect();K.ptr={x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};
 if(!started){started=true;apply(controller.act(0));return;}
 if(controller.value.enabled){const i=choices.findIndex(n=>hits.contains(ui,n,K.ptr.x,K.ptr.y));if(i>=0)apply(controller.act(2,i+1));}
};
function frame(now){
 if(dead)return;requestAnimationFrame(frame);const dt=Math.max(0,Math.min(100,Math.trunc(now-last)));last=now;
 if(started)apply(controller.act(3,dt));g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,K.ptr.x,K.ptr.y);K.drawCaption();
 cv.style.cursor=!started||(controller.value.enabled&&choices.some(n=>hits.contains(ui,n,K.ptr.x,K.ptr.y)))?'pointer':'default';
}
window.__sqRuntime={controller,ui,product,audio:au,hits,choices};window.__disposeSegment=()=>{dead=true;cancelVoice();hits.close();delete window.__sqRuntime;};
apply(controller.value);requestAnimationFrame(frame);window.__ready=true;
if(navigator.userActivation?.hasBeenActive){started=true;apply(controller.act(0));}
