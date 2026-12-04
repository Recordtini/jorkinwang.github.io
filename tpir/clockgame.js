// Clock Game on the original screen 033 art; logic from tpir::clockgame (Rust/WASM).
import { Audio } from './audio.js?v=3'; import { Font } from './font.js?v=2'; import { retail } from './retail.js'; import { Sprite } from './video.js'; import { Reg, UI } from './ui.js';
import {configureClock,clockDigitHit,CLOCK_DIGITS} from './clock-present.js';
import {cameraPose} from './ui-camera.js';
import { clockMediaGate } from './clock-media.js?v=4';
import { ClockPrizeView } from './clock-prize.js?v=1';
const wasm = await WebAssembly.instantiateStreaming(fetch('tpir.wasm'), {}); const ex = wasm.instance.exports; const mem = () => ex.memory.buffer;
const idx = await (await fetch('zip-index.json')).json(); const cv = document.getElementById('c'), g = cv.getContext('2d');
const reg=await Reg.load(ex,idx),ui=await new UI(reg,33).preload(),digits=await Sprite.load(ex,'zip/033/001865_0.GWVideo');
for(let i=0;i<digits.imgs.length;i++){reg.imgs.set(950000+i,digits.imgs[i]);reg.meta.set(950000+i,digits.meta[i]);}
const actionId='efd3bdf6';let camera=ui.S.views[0],cameraMove=null;
const marker=ui.all.get('1f047f09'),mediaRect={x:marker.x,y:marker.y,w:marker.w,h:marker.h};marker.class='image';marker.res=950100;ui.hide(marker.inst);
const au = new Audio(ex, idx); await au.addScreens([33, 3]); const font = await Font.load(ex, 'zip/059/004161_0.GWFont');
// 0x4ad610 requests category 1 of the Clock Game product script.
const pick = (await retail()).take('ClockGame', 1);
const productSpeech = pick.map(p => au.addProduct(p));
const prizeVideo = document.createElement('video'); prizeVideo.muted = true; prizeVideo.playsInline = true; prizeVideo.preload = 'auto';
const prizeView = new ClockPrizeView();
let caption = '', productCaption = false, captionStart = 0;
const prizeGate = clockMediaGate({
  video: prizeVideo, audio: au, advance: () => ex.tp_ck_act(10, 0),
  onRelease: () => { if (productCaption && !au.speaking) { caption = ''; productCaption = false; } },
});
au.onSpeechStart = name => {
  if(name==='Speech_ClockGame_GameInstruction_A')cameraMove={start:camera,target:ui.S.views[1],duration:800,mode:1,began:performance.now()};
  const i = productSpeech.indexOf(name); if (i < 0) return;
  prizeView.present(i); captionStart = performance.now();
  prizeGate.start(`retail-video/Product_${String(pick[i].id).padStart(6,'0')}.mp4`, pick[i].en.length * 50);
};
au.onSpeechEnd = name => { if (productSpeech.includes(name)) prizeGate.deferNextSpeech(); };
window.__disposeSegment = () => prizeGate.dispose();
const pimg = await Promise.all(pick.map(async (p) => createImageBitmap(await (await fetch(`products/Product_${String(p.id).padStart(6, '0')}.jpg`)).blob())));
ex.tp_ck_new(pick[0].price, pick[1].price);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => au.unlock());
au.onIdle = () => {
  if (statePhase() !== 0 || !prizeGate.wait()) ex.tp_ck_act(10, 0);
};
au.onCaption = (t, timing) => {
  if (!t && productCaption && prizeGate.pending()) return;
  caption = t; productCaption = !!t && productSpeech.includes(timing?.name);
};
au.skipButton?.addEventListener('click', () => { caption='';productCaption=false;cameraMove=null;camera=ui.S.views[1]; });
const ST = () => { const p = ex.tp_ck_state(); return new Float32Array(mem().slice(p, p + 20)); };
const statePhase = () => ST()[0];
let bid=[0,0,0,0], ptr={x:-1,y:-1}, lastItem=0;
const point=e=>{const r=cv.getBoundingClientRect();return {x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*600/r.height};};
cv.onpointermove=e=>{ptr=point(e);};
cv.onpointerdown=e=>{ptr=point(e);ui.down=ui.hit(ptr.x,ptr.y);};
cv.onpointerup=e=>{ptr=point(e); const b=ui.hit(ptr.x,ptr.y), down=ui.down; ui.down=null; const s=ST();
  if(b && b===down && b.inst===actionId) { if(s[0]===1 && (au.speaking || au.speechQ.length || prizeGate.pending())) return; if(s[0]===1) ex.tp_ck_act(0,0); else if(s[0]===2) ex.tp_ck_act(1,Number(bid.join(''))); return; }
  if(s[0]===2){const hit=clockDigitHit(ui,ptr.x,ptr.y);if(hit)bid[hit.column]=(bid[hit.column]+hit.delta+10)%10;}
};
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.max(0, now - last); last = now; ex.tp_ck_tick(dt); const s = ST(); const [ph, item, left, hint, prizes] = s;
  { const p = ex.tp_ck_events(); if (p) { const m = new Uint8Array(mem()); let o = p; for (;;) { let e = o; while (m[e]) e++; if (e === o) break; const name = new TextDecoder().decode(m.slice(o, e)); au.say(name); if (name === 'Speech_ClockGame_Reveal-1_A') au.say(productSpeech[0]); if (name === 'Speech_ClockGame_Reveal-2_A') au.say(productSpeech[1]); o = e + 1; } } }
  prizeView.update(ph, item);
  if(item!==lastItem) { bid=[0,0,0,0]; lastItem=item; }
  if(cameraMove){const elapsed=now-cameraMove.began;camera=cameraPose({...cameraMove,elapsed:Math.trunc(elapsed)});if(elapsed>=cameraMove.duration){camera=cameraMove.target;cameraMove=null;}}
  configureClock(ui,s,bid,camera);
  if(prizeView.visible){
    const image=prizeGate.showingVideo()?prizeVideo:pimg[prizeView.product],w=image.videoWidth||image.width,h=image.videoHeight||image.height,scale=Math.min(mediaRect.w/w,mediaRect.h/h);
    Object.assign(marker,{x:mediaRect.x+(mediaRect.w-w*scale)/2,y:mediaRect.y+(mediaRect.h-h*scale)/2,w:w*scale,h:h*scale});reg.imgs.set(950100,image);ui.show(marker.inst);
  }else ui.hide(marker.inst);
  g.fillStyle='#000';g.fillRect(0,0,800,600);ui.draw(g,ptr.x,ptr.y);
  if (caption) {
    const visible = productCaption ? caption.slice(0, Math.floor((now - captionStart) / 50)) : caption;
    if (visible) font.caption(g, visible);
  }
  window.__ck = { ph, item, left, hint, prizes, real: pick.map((p) => Math.round(p.price)), idle: !au.speaking && !au.speechQ.length && !cameraMove };
}
requestAnimationFrame(frame); window.__ready = true;
