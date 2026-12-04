// Flip Flop: original screen tree and recovered runtime views.
import {retail} from './retail.js';
import {Audio} from './audio.js?v=3';import {Font} from './font.js?v=2';
import {Sprite} from './video.js';import {Reg,UI} from './ui.js';
import {RetailImageHits} from './retail-image-hit.js';
import {configureFlipFlop,FF_PANELS} from './flipflop-present.js';
const ex=(await WebAssembly.instantiateStreaming(fetch('tpir.wasm'),{})).instance.exports,mem=()=>ex.memory.buffer;
const idx=await(await fetch('zip-index.json')).json(),cv=document.getElementById('c'),g=cv.getContext('2d');
const reg=await Reg.load(ex,idx),ui=await new UI(reg,36).preload();
const numbers=await Sprite.load(ex,'zip/036/002825_0.GWVideo');
for(let i=0;i<numbers.imgs.length;i++){
 reg.imgs.set(950000+i,numbers.imgs[i]);reg.meta.set(950000+i,numbers.meta[i]);
 const c=new OffscreenCanvas(numbers.imgs[i].width,numbers.imgs[i].height),x=c.getContext('2d');x.drawImage(numbers.imgs[i],0,0);x.globalCompositeOperation='source-in';x.fillStyle='#d82824';x.fillRect(0,0,c.width,c.height);
 reg.imgs.set(951000+i,c);reg.meta.set(951000+i,numbers.meta[i]);
}
const hits=new RetailImageHits(ex);for(const key of [0xb0b,0xb0d]){const image=await reg.img(key);reg.imgs.set(key,image);hits.register(key,image,reg.meta.get(key));}
for(const key of [0xb0c,0xb0e])reg.imgs.set(key,await reg.img(key));
const au=new Audio(ex,idx);await au.addScreens([36,3]);const font=await Font.load(ex,'zip/059/004161_0.GWFont');
const [prod]=(await retail()).take('FlipFlop',0);ex.tp_ff_new((Math.random()*2**31)|1,Math.round(prod.price));
const ST=()=>{const p=ex.tp_ff_state();return new Float32Array(mem().slice(p,p+32));};
for(const event of ['pointerdown','keydown'])addEventListener(event,()=>au.unlock());au.onIdle=()=>ex.tp_ff_act(10);
let caption='',ptr={x:-1,y:-1};au.onCaption=t=>caption=t;
const point=e=>{const r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};};
cv.onpointermove=e=>{ptr=point(e);};
cv.onpointerdown=e=>{ptr=point(e);if(ST()[0]!==1)return;const side=FF_PANELS.findIndex(id=>hits.contains(ui,ui.all.get(id),ptr.x,ptr.y));if(side>=0){ex.tp_ff_act(side);return;}ui.down=ui.hit(ptr.x,ptr.y);};
cv.onpointerup=e=>{ptr=point(e);const b=ui.hit(ptr.x,ptr.y);if(b&&b===ui.down&&b.inst==='f846dec9')ex.tp_ff_act(2);ui.down=null;};
function frame(){requestAnimationFrame(frame);const s=ST();
 const p=ex.tp_ff_events();if(p){const m=new Uint8Array(mem());let o=p;for(;;){let e=o;while(m[e])e++;if(e===o)break;au.say(new TextDecoder().decode(m.slice(o,e)));o=e+1;}}
 configureFlipFlop(ui,s,Math.round(prod.price));g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,ptr.x,ptr.y);if(caption)font.caption(g,caption);
 window.__ff={ph:s[0],won:s[1],flips:s[2],digits:Array.from(s.slice(3,7)),real:Math.round(prod.price),idle:!au.speaking&&!au.speechQ.length};
}
window.__disposeSegment=()=>hits.close();requestAnimationFrame(frame);window.__ready=true;
