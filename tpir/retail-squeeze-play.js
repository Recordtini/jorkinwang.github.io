export class RetailSqueezePlay {
 constructor(ex,ui,{price,draws}){
  this.ex=ex;this.ui=ui;const bytes=new Uint8Array(draws.length*4),v=new DataView(bytes.buffer);draws.forEach((n,i)=>v.setUint32(i*4,n,true));const p=ex.tp_alloc(bytes.length);
  try{new Uint8Array(ex.memory.buffer,p,bytes.length).set(bytes);if(!ex.tp_retail_sq_new(price,p,bytes.length))throw Error('Invalid original Squeeze Play input');}finally{ex.tp_free(p,bytes.length);}
  for(let f=0x1818;f<=0x18a0;f+=4){const n=ui.field(f);ex.tp_retail_sq_bounds(f,n.x,n.y,n.x+n.w,n.y+n.h);}
  this.act(4);this.value.shown.forEach((d,i)=>ui.setText(ui.field(0x183c+i*4).inst,String(d)));
  // Original label records end in ffffff00 above and 00000000 below.
  String(price).split('').forEach((d,i)=>{const n=ui.field(0x1854+i*4);n.labelColor='#000';ui.setText(n.inst,d);});
  for(const f of [0x1850,0x1864])ui.setText(ui.field(f).inst,'');
 }
 act(action,arg=0){
  const p=this.ex.tp_retail_sq_act(action,arg);if(!p)throw Error('Original Squeeze Play action rejected');
  const s=this.value=JSON.parse(new TextDecoder().decode(new Uint8Array(this.ex.memory.buffer,p,this.ex.tp_file_len())));
  for(const e of s.events){if(e.kind==='bounds'){const n=this.ui.field(e.field);[n.x,n.y]=e.rect;n.w=e.rect[2]-n.x;n.h=e.rect[3]-n.y;}else if(e.kind==='alpha')this.ui.field(e.field).opacity=e.value;else if(e.kind==='visible')this.ui.vis.set(this.ui.field(e.field).inst,e.value);}
  return s;
 }
}
