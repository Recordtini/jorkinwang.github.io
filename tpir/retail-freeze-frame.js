// Original wheel arithmetic in Rust, authored markers and constructor geometry.
export class RetailFreezeFrame {
 constructor(ex,ui,{price,slot,draws}){
  this.ex=ex;this.ui=ui;
  const bytes=new Uint8Array(32),v=new DataView(bytes.buffer);draws.forEach((d,i)=>v.setInt32(i*4,d,true));
  const p=ex.tp_alloc(32);new Uint8Array(ex.memory.buffer,p,32).set(bytes);
  try{if(!ex.tp_retail_fz_game_new(price,slot,p,32))throw Error('Invalid retail Freeze Frame product/draws');}finally{ex.tp_free(p,32);}
  const cover=ui.field(0x1834),target=ui.field(0x17fc);
  ex.tp_retail_fz_game_bounds(cover.x,cover.y,cover.x+cover.w,cover.y+cover.h,target.x,target.y);
  this.build();this.act(4);
 }
 json(p){if(!p)throw Error('Original Freeze Frame service rejected request');return JSON.parse(new TextDecoder().decode(new Uint8Array(this.ex.memory.buffer,p,this.ex.tp_file_len())));}
 build(){
  const ui=this.ui,asset=ui.field(0x17b4),meta=ui.reg.meta.get(asset.id),bitmap=ui.reg.imgs.get(asset.id);
  const size=meta?[meta.w,meta.h]:[bitmap.width,bitmap.height],center=ui.field(0x1820);
  const words=[...size,center.x,center.y,...Array.from({length:8},(_,i)=>{const n=ui.field(0x1800+i*4);return [n.x,n.y];}).flat()];
  const bytes=new Uint8Array(80),v=new DataView(bytes.buffer);words.forEach((d,i)=>v.setInt32(i*4,d,true));const p=this.ex.tp_alloc(80);
  new Uint8Array(this.ex.memory.buffer,p,80).set(bytes);
  try{this.layout=this.json(this.ex.tp_retail_fz_layout(p,80));}finally{this.ex.tp_free(p,80);}
  const make=(row,parent)=>{
   const [l,t,r,b]=row.rect,n={class:'container',container:true,inst:'freeze-'+row.field,x:l,y:t,w:r-l,h:b-t,pivot:row.pivot,angle:0,vis:true,children:[],abs:[0,0],transform:{offset:[0,0],depth:0,scale:[1,1]}};
   parent.children.push(n);ui.all.set(n.inst,n);return n;
  };
  this.wheel=make(this.layout[0],ui.field(0x1844));this.panels=[];this.labels=[];
  for(let i=0;i<8;i++){
   const panel=make(this.layout[i+1],this.wheel),[l,t,r,b]=this.layout[i+9].rect;
   const label=ui.addButton(panel,{inst:'freeze-label-'+i,x:l,y:t,w:r-l,h:b-t,res:ui.field(0x17f0).id});label.passive=true;
   this.panels.push(panel);this.labels.push(label);
  }
  const umbrella=ui.field(0x183c);ui.reparent(umbrella,this.wheel);umbrella.x=size[0]-Math.trunc(umbrella.w/2);umbrella.y=size[1]-Math.trunc(umbrella.h/2);
  this.wheel.children.splice(this.wheel.children.indexOf(umbrella),1);this.wheel.children.unshift(umbrella);
  for(const field of [0x1830,0x1838,0x1824,0x1834]){const n=ui.field(field),parent=ui.parentOf(n);parent.children.splice(parent.children.indexOf(n),1);parent.children.push(n);}
 }
 act(action,dt=0,pause=0){
  this.value=this.json(this.ex.tp_retail_fz_game_act(action,dt,pause));const s=this.value;
  this.wheel.angle=s.wheel.angle;this.panels.forEach((n,i)=>{n.angle=s.wheel.counter_angles[i];this.ui.setText(this.labels[i].inst,String(s.ring[i]).padStart(2,'0'));});
  this.ui.setText(this.ui.field(0x1824).inst,String(s.real));
  const stop=this.ui.field(0x17f8);s.enabled?this.ui.disabled.delete(stop.inst):this.ui.disabled.add(stop.inst);
  for(const e of s.events)if(e.kind==='bounds'){const n=this.ui.field(e.field);[n.x,n.y]=e.rect;n.w=e.rect[2]-n.x;n.h=e.rect[3]-n.y;}
  return s;
 }
}
