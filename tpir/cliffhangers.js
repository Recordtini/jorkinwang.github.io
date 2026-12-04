// Retail screen/data binding. Native calculations live in engine/src/retail/.
import {kit} from './kit.js?v=3';
import {UI} from './ui.js';
import {Sprite} from './video.js';
import {retail} from './retail.js';
import {selectCashPrize,bindCashPrizeCaption} from './retail-cash-prizes.js';
import {configureCliff,cliffDigitHit,CH_PHOTOS} from './cliffhangers-present.js';
const K=await kit(32),{ex,mem,reg,cv,g,au}=K;
const prize=selectCashPrize(ex,32);bindCashPrizeCaption(au,prize);
const ui=await new UI(reg,32).preload();
// Native selector 0x4ab69b: script index 3, category 1.
const products=(await retail()).take('Cliffhangers',1);
const prices=products.map(p=>ex.tp_ch_native_price(p.price));
await Promise.all(products.map(async(p,i)=>{
  const n=ui.all.get(CH_PHOTOS[i]);n.res=900000+i;reg.imgs.set(n.res,await K.product('products',p));
}));
const digits=await Sprite.load(ex,'zip/032/002571_0.GWVideo');
digits.imgs.forEach((img,i)=>{reg.imgs.set(910000+i,img);reg.meta.set(910000+i,digits.meta[i]);});
const state=()=>K.f32(ex.tp_ch_state,4);
ex.tp_ch_new((Math.random()*2**31)|1,...products.map(p=>p.price),prize);
let bid=0,animation=null,yodel=null,generation=0;
const stopYodel=()=>{generation++;try{yodel?.stop();}catch{}yodel=null;};
au.onIdle=()=>{if(!animation)ex.tp_ch_act(0,0);};
function submit(){
  const s=state();if(s[0]!==1||bid===0)return;
  const old=s[2];ex.tp_ch_act(1,bid);bid=0;
  const next=state(),error=next[3];
  if(error){
    animation={start:performance.now(),from:old,to:next[2],duration:ex.tp_ch_climb_ms(next[2],error)};
    const token=++generation;au.music('Music_Cliffhanger_Yodel.loop').then(src=>{if(token===generation)yodel=src;else try{src?.stop();}catch{}});
  }
}
cv.onpointerdown=e=>{
  const r=cv.getBoundingClientRect();K.ptr={x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};
  if(state()[0]!==1||animation)return;
  const hit=cliffDigitHit(ui,K.ptr.x,K.ptr.y);
  if(hit){const place=hit.column===0?10:1,digit=Math.floor(bid/place)%10;bid+=(((digit+hit.delta+10)%10)-digit)*place;return;}
  ui.down=ui.hit(K.ptr.x,K.ptr.y);
};
cv.onpointerup=()=>{if(ui.down&&ui.hit(K.ptr.x,K.ptr.y)===ui.down)submit();ui.down=null;};
addEventListener('keydown',e=>{
  if(state()[0]!==1||animation)return;
  if(/^\d$/.test(e.key))bid=(bid*10+Number(e.key))%100;
  if(e.key==='Backspace')bid=Math.floor(bid/10);
  if(e.key==='Enter')submit();
});
function frame(now){
  requestAnimationFrame(frame);const s=state();let position=s[2];
  if(animation){
    const fraction=Math.min(1,(now-animation.start)/Math.max(1,animation.duration));
    position=animation.from+(Math.min(25,animation.to)-animation.from)*fraction;
    if(fraction===1){animation=null;stopYodel();}
  }
  if(!animation){K.pump(ex.tp_ch_events);if(K.idle())ex.tp_ch_act(0,0);}
  configureCliff(ui,ex,s,prices,bid,position);
  if(animation)ui.hide('38a82b0a','4e680b69','263a764b');
  g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,K.ptr.x,K.ptr.y);K.drawCaption();
  window.__ch={ph:s[0],item:s[1],pos:s[2],steps:s[3],real:prices,bid,prize,winnings:ex.tp_cash_award(32,prize,s[0]===3,0),animating:!!animation,idle:K.idle()};
}
addEventListener('pagehide',stopYodel);requestAnimationFrame(frame);window.__ready=true;
