// Persistent typed Rust controller. Original fields resolve through the shared
// recovered binder; JavaScript supplies presentation/input/audio services only.
export class RetailDoublePrices {
  constructor(ex,ui,{price,side,percent,sign}){
    this.ex=ex;this.ui=ui;
    if(!ex.tp_retail_dp_new(price,side,percent,sign))throw new Error('Invalid original Double Prices input');
    [0x1834,0x1838,0x1820,0x1824].forEach((field,i)=>{const n=ui.field(field);if(!ex.tp_retail_dp_bounds(i,n.x,n.y,n.x+n.w,n.y+n.h))throw new Error('Original controller bounds unavailable');});
    this.value=this.act(4);
  }
  act(kind,arg=0,event=6){
    const p=this.ex.tp_retail_dp_act(kind,arg,event);if(!p)throw new Error('Unsupported original Double Prices action');
    this.value=JSON.parse(new TextDecoder().decode(new Uint8Array(this.ex.memory.buffer,p,this.ex.tp_file_len())));
    for(const e of this.value.events)if(e.kind==='bounds'){const n=this.ui.field(e.field);[n.x,n.y]=e.rect;n.w=e.rect[2]-n.x;n.h=e.rect[3]-n.y;}
    return this.value;
  }
}
