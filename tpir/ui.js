// Generic GWScreen UI runtime: draws the game's own screen layouts (widget trees from the GWScreen trailer) on an 800x600 canvas.
// EVIDENCE (docs/FORMATS.md "GWScreen widgets"): containers carry the number of direct child records that follow; Image.res / Button.res are global resource ids
// (Button.res = a Style entry: 4 x 38-byte state records {u16 image, ffffffff, 8 zero, u16 font, rgba} = normal, pressed, over, disabled); ids are file numbers.
import { Font } from './font.js?v=2';
import { decodeJ32 } from './video.js';
import { projectContainer, unprojectContainer, containerMatrix } from './ui-container.js';
import { imageRotation } from './ui-image.js';
import { RetailScreenLoader } from './retail-screen-loader.js';
import { fetchRetailBytes } from './retail-archive.js';
const SCREENS = Array.from({ length: 80 }, (_, i) => i + 1);
// Extracted GW image frames retain their 16-byte big-endian crop rectangle
// after the PNG IEND. x/y locate the trimmed pixels in the original canvas.
export function imagePlacement(bytes) {
  const n=bytes.length; if(n<18) return null;
  const i=n-28;
  const png=i>=0 && bytes[i]===0 && bytes[i+1]===0 && bytes[i+2]===0 && bytes[i+3]===0 &&
     bytes[i+4]===73 && bytes[i+5]===69 && bytes[i+6]===78 && bytes[i+7]===68;
  const jpeg=bytes[n-18]===255 && bytes[n-17]===217;
  if(!png && !jpeg) return null;
  const v=new DataView(bytes.buffer,bytes.byteOffset+n-16,16);
  const x=v.getUint32(0),y=v.getUint32(4),w=v.getUint32(8),h=v.getUint32(12);
  return w>0 && h>0 && x<w && y<h && w<=16384 && h<=16384 ? {x,y,w,h} : null;
}
function drawPlaced(g,b,x,y,w,h,m) {
  if (!m) { g.drawImage(b,x,y,w,h); return; }
  const sx=w/m.w, sy=h/m.h;
  g.drawImage(b,x+m.x*sx,y+m.y*sy,b.width*sx,b.height*sy);
}
function drawImageNode(g,b,x,y,w,h,m,angle){
  if(!angle){drawPlaced(g,b,x,y,w,h,m);return;}
  g.save();g.translate(x,y);g.transform(...imageRotation(angle));
  drawPlaced(g,b,0,0,w,h,m);g.restore();
}
export class Reg {                      // all manifests: resource id -> entry (name, type, text, style body), plus file index
  static async load(ex, idx, {
    fetchBytes=path=>fetchRetailBytes(ex,path),
    fetchPrograms=async()=>{const response=await fetch('retail-binding-programs.json');if(!response.ok)throw new Error('Recovered screen bindings are unavailable');return response.json();},
  }={}) {
    const r = new Reg(); r.ex = ex; r.idx = idx; r.by = {}; r.scr = {}; r.imgs = new Map(); r.fonts = new Map(); r.meta = new Map();
    const raw=new Map();
    const bytes=path=>{if(!raw.has(path))raw.set(path,Promise.resolve().then(()=>fetchBytes(path)));return raw.get(path);};
    await Promise.all(SCREENS.map(async (n) => { try { const jb = await bytes(`zip/${String(n).padStart(3, '0')}/GWScreen`); const S = Reg.parse(ex, jb); r.scr[n] = S; for (const e of S.entries) (r.by[e.id] ||= e).scr ??= n; } catch (e) { /* missing screen */ } }));
    const programs=await fetchPrograms(),loader=new RetailScreenLoader(ex,programs,{fetchBytes:bytes});
    r.bindings=new Map();r.bindingFields=new Map();
    await Promise.all(programs.games.map(async p=>{
      const bound=await loader.load(p.screen);r.bindings.set(p.screen,bound);
      r.bindingFields.set(p.screen,new Map(bound.fields.map(([offset,kind,key])=>[offset,{kind,key}])));
    }));
    return r;
  }
  static parse(ex, jb) {
    const p=ex.tp_alloc(jb.length);
    try {
      new Uint8Array(ex.memory.buffer,p,jb.length).set(jb);
      const jp=ex.tp_screen_json(p,jb.length);
      if(!jp)throw new Error('Unsupported or truncated GWScreen');
      const json=new Uint8Array(ex.memory.buffer,jp,ex.tp_file_len());
      return JSON.parse(new TextDecoder().decode(json.subarray(0,json.length-(json.at(-1)===0?1:0))));
    } finally { ex.tp_free(p,jb.length); }
  }
  async img(id) { if (!id || !this.idx[id]) return null; if (this.imgs.has(id)) return this.imgs.get(id); const f = this.idx[id]; const pr = (async () => { try { const b = await fetchRetailBytes(this.ex,'zip/' + f); const meta=imagePlacement(b); if(meta) this.meta?.set(id,meta); return f.endsWith('.j32') ? await decodeJ32(b) : await createImageBitmap(new Blob([b])); } catch (e) { return null; } })(); this.imgs.set(id, pr); return pr; }
  async font(id) { if (this.fonts.has(id)) return this.fonts.get(id); const f = this.idx[id]; const pr = (async () => { try { return f ? await Font.load(this.ex, 'zip/' + f) : null; } catch (x) { return null; } })(); this.fonts.set(id, pr); return pr; }
  text(id) { const e = this.by[id]; return e && e.text != null ? e.text.replace(/\r?\n/g, ' ') : null; }
  style(id) { const e = this.by[id]; if (!e || e.type !== 6 || !e.body) return null; const b = e.body.match(/../g).map((h) => parseInt(h, 16)); const u16 = (o) => (b[o] << 8) | b[o + 1];
    return [0, 1, 2, 3].map((i) => { const o = 4 + 38 * i; return { img: u16(o), font: u16(o + 14), rgba: b.slice(o + 16, o + 20) }; }); }   // normal, pressed, over, disabled
}
export class UI {
  constructor(reg, scr) { this.reg = reg; this.scr = scr; this.S = reg.scr[scr]; this.vis = new Map(); this.txt = new Map(); this.handlers = new Map(); this.hover = null; this.down = null; this.disabled = new Set(); this.fills = new Map(); this.overlay = null; this.root = this.build(); }
  // Resolve an original controller field through the translated Rust binder.
  field(offset) {
    const binding=this.reg.bindingFields?.get(this.scr)?.get(offset);
    if(!binding)throw new Error(`Unresolved original controller field ${offset.toString(16)} in screen ${this.scr}`);
    const value=binding.kind===1?this.all.get(binding.key.toString(16).padStart(8,'0')):this.S.entries.find(e=>e.id===binding.key);
    if(!value)throw new Error('Original field has no loaded resource/widget');
    return value;
  }
  build() {   // rebuild the tree from the flat pre-order list: a container's `kids` = number of direct children that follow (each with its own subtree)
    const W=this.S.widgets,roots=[];
    if(W.every(w=>Object.hasOwn(w,'parent'))){
      const nodes=W.map(w=>({...w,children:[],abs:[0,0]}));
      nodes.forEach((n,i)=>{const p=W[i].parent;if(p===null)roots.push(n);else{if(!Number.isInteger(p)||p<0||p>=i)throw new Error('Invalid original widget parent');nodes[p].children.push(n);}});
    }else{
      // Programmatic widgets used by legacy screens; original data has Rust links.
      let i=0;const node=()=>{const w=W[i++],n={...w,children:[],abs:[0,0]};if(w.container||w.class==='container')for(let k=0;k<w.kids&&i<W.length;k++)n.children.push(node());return n;};
      while(i<W.length)roots.push(node());
    }
    const root={class:'container',inst:'root',x:0,y:0,w:800,h:600,vis:true,children:roots};this.all=new Map();const walk=n=>{this.all.set(n.inst,n);n.children.forEach(walk);};walk(root);return root;
  }
  addButton(parent, { inst, x, y, w, h, res }) { const n = { class: 'button', inst, x, y, w, h, vis: true, res, text: 0, kids: 0, children: [], abs: [0, 0] }; parent.children.push(n); this.all.set(inst, n); return n; }
  parentOf(node) { for(const parent of this.all.values()) if(parent.children.includes(node)) return parent; return null; }
  reparent(node,parent) {
    const old=this.parentOf(node); if(old===parent)return;
    if(old) old.children.splice(old.children.indexOf(node),1);
    parent.children.push(node);
  }
  moveBefore(node,before) {
    const parent=this.parentOf(node);
    if(!parent || node===before || this.parentOf(before)!==parent)return false;
    parent.children.splice(parent.children.indexOf(node),1);
    parent.children.splice(parent.children.indexOf(before),0,node); return true;
  }
  find(pred) { const out = []; for (const n of this.all.values()) if (pred(n)) out.push(n); return out; }
  buttons(textName) { return this.find((n) => n.class === 'button' && this.reg.by[n.text]?.name === textName); }
  isVisible(n) { return this.vis.has(n.inst) ? this.vis.get(n.inst) : n.vis; }
  show(...insts) { insts.forEach((i) => this.vis.set(i, true)); } hide(...insts) { insts.forEach((i) => this.vis.set(i, false)); }
  setText(inst, s) { this.txt.set(inst, s); }
  // Opt in only after tracing a game's view selection. Other screens keep
  // their existing presentation until their runtime state has been recovered.
  setView(camera = null, viewport = [800, 600]) { this.camera = camera; this.viewport = viewport; }
  localPoint(n, x, y) {
    if (!this.camera) return [x, y];
    let p = [Math.trunc(x), Math.trunc(y)];
    for (const step of n.inputPath || []) {
      if(step.angle)throw new Error('Rotated container input requires its native inverse branch');
      p = unprojectContainer(p, step.projection, step.position,step.pivot);
    }
    return p;
  }
  contains(n, x, y) {
    if(n.passive)return false;
    if (!this.camera) return x >= n.abs[0] && x < n.abs[0] + n.w && y >= n.abs[1] && y < n.abs[1] + n.h;
    const p = this.localPoint(n, x, y);
    return p[0] >= n.x && p[0] < n.x + n.w && p[1] >= n.y && p[1] < n.y + n.h;
  }
  async preload() { const ids = new Set(), fonts = new Set(); for (const n of this.all.values()) { if (n.class === 'image' && n.res) ids.add(n.res); if (n.class === 'button') { const st = this.reg.style(n.res); if (st) st.forEach((s) => { ids.add(s.img); fonts.add(s.font); }); } if (n.class === 'label' && n.res) fonts.add(n.res); }
    await Promise.all([...[...ids].map(async (i) => this.reg.imgs.set(i, await this.reg.img(i))), ...[...fonts].map(async (f) => this.reg.fonts.set(f, await this.reg.font(f)))]); return this; }
  draw(g, mx = -1, my = -1, mode = 'all') {   // mode: 'all' | 'nobtn' (everything but buttons) | 'btn' (only buttons) - lets a game draw its own art between the two
    if (mode !== 'nobtn') this.hover = null; const walk = (n, ox, oy, matrix = [1,0,0,1,0,0], inputPath = []) => { if (!this.isVisible(n) && n !== this.root) return;
      if (this.camera && (n.container || n.class === 'container')) {
        const projection = projectContainer({...(n.transform || {offset:[0,0],depth:0,scale:[1,1]}), camera:this.camera, world_width:this.S.size[0], viewport:this.viewport});
        const local = containerMatrix(projection, [n.x,n.y],n.pivot||[0,0],n.angle||0);
        const [a,b,c,d,e,f] = matrix, [A,B,C,D,E,F] = local;
        n.matrix = [a*A+c*B,b*A+d*B,a*C+c*D,b*C+d*D,a*E+c*F+e,b*E+d*F+f];
        n.abs = n.matrix.slice(4); n.inputPath = [...inputPath,{projection,position:[n.x,n.y],pivot:n.pivot||[0,0],angle:n.angle||0}];
        g.save(); g.transform(...local); n.children.forEach(child=>walk(child,0,0,n.matrix,n.inputPath)); g.restore(); return;
      }
      const x = ox + n.x, y = oy + n.y; n.abs = this.camera ? [matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]] : [x,y]; n.inputPath = inputPath;
      const ownAlpha=n.opacity!==undefined;if(ownAlpha){g.save();g.globalAlpha*=n.opacity/255;}
      if (n.class === 'image' && mode !== 'btn') { const im = this.reg.imgs.get(n.res); const b = im && im.then ? null : im; if (b) { if (n.crop != null) g.drawImage(b, 0, 0, Math.max(1, b.width * n.crop), b.height, x, y, (n.w || b.width) * n.crop, n.h || b.height); else drawImageNode(g,b,x,y,n.w || b.width,n.h || b.height,this.reg.meta?.get(n.res),n.angle); } else if (im && im.then) im.then((v) => this.reg.imgs.set(n.res, v)); }
      else if (n.class === 'button' && mode !== 'nobtn') { const st = this.reg.style(n.res); const inside = this.contains(n,mx,my); const dis = this.disabled.has(n.inst); if (inside && !dis) this.hover = n;
        const si = dis ? 3 : (inside && this.down === n) ? 1 : inside ? 2 : 0; const s = st && st[si]; const b = s && this.reg.imgs.get(s.img); if (b && !b.then) drawPlaced(g,b,x,y,n.w,n.h,this.reg.meta?.get(s.img)); else if (b && b.then) b.then((v) => this.reg.imgs.set(s.img, v));
        const label = this.txt.get(n.inst) ?? this.reg.by[n.text]?.text ?? ''; if (label && s) { const f = this.reg.fonts.get(s.font); if (f && !f.then) { const c = s.rgba; const col = `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`; const lines = label.toUpperCase().split(/\r?\n/).map(t=>t.trim()).filter(Boolean); const lineHeight=f.lineHeight || 20; const widest=Math.max(1,...lines.map(t=>f.width(t))); const scale=Math.min(1,(n.w-16)/widest,(n.h-12)/(lineHeight*lines.length)); g.save(); g.translate(x+n.w/2,y+n.h/2); g.scale(scale,scale); lines.forEach((t,i)=>f.draw(g,t,-f.width(t)/2,(i-(lines.length-1)/2)*lineHeight+7,col)); g.restore(); } } }
      else if (n.class === 'rect' && mode !== 'btn' && this.fills.has(n.inst)) { const f = this.fills.get(n.inst); g.save(); g.fillStyle = f.fill; g.strokeStyle = f.stroke || 'transparent'; g.lineWidth = 3; g.beginPath(); g.roundRect(x, y, n.w, n.h, f.r ?? 18); g.fill(); if (f.stroke) g.stroke(); g.restore(); }
      else if (n.class === 'label' && mode !== 'btn') { const f = this.reg.fonts.get(n.res); const t = this.txt.get(n.inst); if (t && f && !f.then) f.draw(g, t, x + (this.labelCenter ? (n.w - f.width(t)) / 2 : 0), y + n.h / 2 + 10, n.labelColor || this.labelColor || '#fff'); }
      if(ownAlpha)g.restore();n.children.forEach((c) => walk(c, x, y, matrix, inputPath)); }; walk(this.root, 0, 0); if (this.overlay && mode !== 'nobtn') this.overlay(g);
  }
  hit(x, y) { let best = null; const walk = (n) => { if (!this.isVisible(n) && n !== this.root) return; if (n.class === 'button' && !this.disabled.has(n.inst) && this.contains(n,x,y)) best = n; n.children.forEach(walk); }; walk(this.root); return best; }
}
