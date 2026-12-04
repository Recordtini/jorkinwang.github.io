// Range Game: authored screen 052 and native ruler/stop arithmetic.
import {Audio} from './audio.js?v=3';import {Font} from './font.js?v=2';
import {Reg,UI} from './ui.js';import {retail} from './retail.js';
import {selectRetailSingle} from './retail-product-selection.js';
import {initializeRetailRandom} from './retail-random.js';import {cameraPose} from './ui-camera.js';
const ex=(await WebAssembly.instantiateStreaming(fetch('tpir.wasm'),{})).instance.exports,mem=()=>ex.memory.buffer;
const idx=await(await fetch('zip-index.json')).json(),cv=document.getElementById('c'),g=cv.getContext('2d');
const reg=await Reg.load(ex,idx),ui=await new UI(reg,52).preload();
const au=new Audio(ex,idx);await au.addScreens([52,3]);const font=await Font.load(ex,'zip/059/004161_0.GWFont');
initializeRetailRandom(ex);
// 528dfc requests script index 32/category 0: Prize4 (48e140).
// Only an empty tuple takes 528ea0's 48ee30(minimum=3000) fallback.
const sequence=await retail(),tuple=sequence.take('Prize4',0);
const prod=tuple[0]??selectRetailSingle(ex,[...sequence.byId.values()],3000);
ex.tp_rg_with_offset(prod.price,ex.tp_rng_range(100,500));
const ST=()=>{const p=ex.tp_rg_state();return new Float32Array(mem().slice(p,p+44));};
const start=ui.field(0x1810),stop=ui.field(0x1814),zone=ui.field(0x1870),door=ui.field(0x1850),priceImage=ui.field(0x1854),priceLabel=ui.field(0x1828);
const initialDoor={x:door.x,y:door.y,w:door.w,h:door.h};
const productImage=await createImageBitmap(await(await fetch(`products/Product_${String(prod.id).padStart(6,'0')}.jpg`)).blob());
// Merchandise image remains a stand-in for the original 3D prize presenter.
const imageScale=Math.min(initialDoor.w/productImage.width,initialDoor.h/productImage.height);
const prize={...initialDoor,x:initialDoor.x+(initialDoor.w-productImage.width*imageScale)/2,y:initialDoor.y+(initialDoor.h-productImage.height*imageScale)/2,w:productImage.width*imageScale,h:productImage.height*imageScale,inst:'range-prize',class:'image',res:950100,vis:true,children:[],abs:[0,0]};
ui.parentOf(door).children.push(prize);ui.all.set(prize.inst,prize);ui.moveBefore(prize,door);reg.imgs.set(950100,productImage);
let caption='',ptr={x:-1,y:-1},last=performance.now(),previous=-1,doorBegan=0,resultCamera=null,resultBegan=0;
for(const [key,value] of au.text)au.text.set(key,value.replaceAll('{itemPrice}',String(Math.trunc(prod.price))));
au.onCaption=t=>caption=t;au.onIdle=()=>ex.tp_rg_act(2);
for(const ev of ['pointerdown','keydown'])addEventListener(ev,()=>au.unlock());
const point=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};};
cv.onpointermove=e=>ptr=point(e);
cv.onpointerdown=e=>{ptr=point(e);ui.down=ui.hit(ptr.x,ptr.y);};
cv.onpointerup=e=>{ptr=point(e);const b=ui.hit(ptr.x,ptr.y);if(b&&b===ui.down){if(b===start)ex.tp_rg_act(0);if(b===stop)ex.tp_rg_act(1);}ui.down=null;};
function frame(now){
 requestAnimationFrame(frame);const dt=Math.max(0,now-last);last=now;ex.tp_rg_tick(dt);const s=ST(),[phase,pos,zlo,zhi,won,,arrowY,lower,zx,zy,elapsed]=s;
 const p=ex.tp_rg_events();if(p){const m=new Uint8Array(mem());let o=p;for(;;){let e=o;while(m[e])e++;if(e===o)break;au.say(new TextDecoder().decode(m.slice(o,e)));o=e+1;}}
 if(phase!==previous){if(phase===1)doorBegan=now;if(phase===4){resultCamera=ui.camera;resultBegan=now;}previous=phase;}
 let camera=ui.S.views[0];
 if(phase===3){camera=elapsed<1000?cameraPose({start:ui.S.views[0],target:ui.S.views[1],duration:1000,elapsed:Math.trunc(elapsed),mode:1}):elapsed<5000?ui.S.views[1]:cameraPose({start:ui.S.views[1],target:ui.S.views[2],duration:40000,elapsed:Math.trunc(elapsed-5000),mode:0});}
 if(phase>=4)camera=now-resultBegan<2000?resultCamera:cameraPose({start:resultCamera,target:ui.S.views[3],duration:1000,elapsed:Math.trunc(now-resultBegan-2000),mode:1});ui.setView(camera);
 for(const field of [0x1848,0x184c,0x1850,0x1858,0x185c,0x1860,0x1864,0x1868,0x186c,0x1870,0x1874,0x1878])ui.show(ui.field(field).inst);
 ui.vis.set(start.inst,phase===2);ui.vis.set(stop.inst,phase===3&&elapsed>=1000);
 for(let i=0;i<7;i++){const n=ui.field(0x182c+i*4);ui.show(n.inst);ui.setText(n.inst,String(lower+i*100));}
 zone.x=zx;zone.y=zy;priceImage.y=arrowY;priceLabel.y=arrowY;
 ui.vis.set(priceImage.inst,phase>=4);ui.vis.set(priceLabel.inst,phase>=4);ui.setText(priceLabel.inst,String(Math.trunc(prod.price)));
 // 52a8c7..52a917 opens the door by its full height in 1000 ms.
 if(phase>=1)door.y=initialDoor.y+Math.trunc(initialDoor.h*Math.min(1,(now-doorBegan)/1000));
 ui.labelCenter=true;ui.labelColor='#000';g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,ptr.x,ptr.y);if(caption)font.caption(g,caption);
 window.__rg={phase,pos,zlo,zhi,won,price:prod.price,lower,zoneY:zy,arrowY,elapsed,idle:!au.speaking&&!au.speechQ.length&&(phase<4||now-resultBegan>=3000)};
}
window.__disposeSegment=()=>productImage.close();requestAnimationFrame(frame);window.__ready=true;
