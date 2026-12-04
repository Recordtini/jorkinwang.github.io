// Playable translated controller, original screen/binder/bitmap fonts. See
// PC-DOUBLE-PLAYABLE.md for remaining presentation/service boundaries.
import {kit} from './kit.js?v=3';
import {UI} from './ui.js';
import {retail} from './retail.js';
import {RetailDoublePrices} from './retail-double-prices.js';
import {RetailImageHits} from './retail-image-hit.js';
import {RetailCaption} from './retail-caption.js';
const K=await kit(35),{ex,g,cv,reg,au}=K;
const ui=await new UI(reg,35).preload();ui.setView(ui.S.views[0]);ui.labelCenter=true;ui.labelColor='#000';
const [product]=(await retail()).take('Prize4',0),image=await K.product('products',product);
const prizeFrame=await reg.img(0x101d);
const draw=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const controller=new RetailDoublePrices(ex,ui,{price:product.price,side:draw(0,1),percent:draw(10,20),sign:draw(1,2)});
const choice=[ui.field(0x1834),ui.field(0x1838)],labels=[ui.field(0x1820),ui.field(0x1824)],actual=ui.field(0x1828),cover=ui.field(0x1848);
const hits=new RetailImageHits(ex);
for(const node of choice)hits.register(node.res,reg.imgs.get(node.res),reg.meta?.get(node.res));
let started=false,dead=false,prizeVisible=false,activeCaption='',numberTimer=null,numberCaption=null,last=performance.now();
const skip=au.skipButton;
function cancelVoice(){
 clearTimeout(numberTimer);numberTimer=null;numberCaption?.close();numberCaption=null;au.speechToken++;au.speechQ.length=0;
 const source=au.activeSpeech;au.activeSpeech=null;au.speaking=false;if(source){try{source.stop();}catch{}}
}
function apply(result){
 for(const e of result.events){
  if(e.kind==='speech'){
   activeCaption=reg.text(ui.field(e.text).id)||'';K.caption=activeCaption;
   au.introActive=true;if(skip){skip.textContent='Skip voiceover';skip.style.display='block';}
   au.say(ui.field(e.field).name);
  }else if(e.kind==='play'){prizeVisible=true;K.caption='';if(skip)skip.style.display='none';}
  else if(e.kind==='actual_price'){
   ui.hide(cover.inst);activeCaption=String(e.price)+'.';
   numberCaption=new RetailCaption(ex,activeCaption);K.caption=numberCaption.text;
   if(skip)skip.style.display='block';
  }else if(e.kind==='return'){K.caption='';if(skip)skip.style.display='none';}
 }
 const s=result.state;if(started){labels.forEach((n,i)=>ui.setText(n.inst,String(result.shown[i])));ui.setText(actual.inst,String(Math.round(product.price)));}
 window.__dp={done:result.done,won:s.won,realSide:result.real_side,real:Math.round(product.price),idle:!s.pending_voice&&!au.speaking&&!numberCaption,phase:s.phases.at(-1)||0,choices:s.choices};
}
au.onCaption=text=>{K.caption=text?activeCaption:controller.value.state.pending_voice?activeCaption:'';};
au.onIdle=()=>{if(!dead&&controller.value.state.pending_voice&&!numberCaption)apply(controller.act(1));};
au.skipIntro=()=>{if(!controller.value.state.pending_voice)return;cancelVoice();K.caption='';apply(controller.act(1));};
if(skip){skip.onclick=()=>au.skipIntro();skip.textContent='Skip voiceover';}
function begin(){if(started)return;started=true;au.unlock();apply(controller.act(0));}
cv.onpointerdown=e=>{
 au.unlock();const r=cv.getBoundingClientRect(),p={x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};K.ptr=p;
 if(!started){begin();return;}
 if(controller.value.state.choices[0]){const selected=choice.findIndex(n=>hits.contains(ui,n,p.x,p.y));if(selected>=0)apply(controller.act(2,selected,6));}
};
function frame(now){
 if(dead)return;requestAnimationFrame(frame);const dt=Math.max(0,Math.min(100,Math.trunc(now-last)));last=now;
 if(started)apply(controller.act(3,dt));
 if(numberCaption){
  const value=numberCaption.tick(dt);K.caption=numberCaption.text;
  for(const e of value.events)if(e[0]==='hold')numberTimer=setTimeout(()=>{
   numberTimer=null;numberCaption?.close();numberCaption=null;if(!dead)apply(controller.act(1));
  },Math.max(0,e[1]));
 }
 g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,K.ptr.x,K.ptr.y);
 // Prize panel is still a browser presentation service, not a recovered constructor.
 if(prizeVisible){const x=505,y=42,w=275,h=225;if(prizeFrame)g.drawImage(prizeFrame,x,y,w,h);K.contain(image,x+16,y+16,w-32,h-32);}
 K.drawCaption();cv.style.cursor=!started||(controller.value.state.choices[0]&&choice.some(n=>hits.contains(ui,n,K.ptr.x,K.ptr.y)))?'pointer':'default';
}
window.__dpRuntime={controller,ui,product,audio:au,hits,get numericCaption(){return numberCaption?.value;}};
window.__disposeSegment=()=>{dead=true;cancelVoice();hits.close();if(window.__dpRuntime?.controller===controller)delete window.__dpRuntime;};
apply(controller.value);requestAnimationFrame(frame);window.__ready=true;
if(navigator.userActivation?.hasBeenActive)begin();
