// Browser publishes decoded source alpha. Original crop/scale/flip/threshold
// comparisons execute in Rust; no enlarged rectangles or DOM overlays.
export class RetailImageHits {
  constructor(ex){this.ex=ex;this.frames=new Map();}
  register(key,bitmap,placement=null,{hasAlpha=true}={}){
    if(this.frames.has(key))throw new Error('Original image mask already registered');
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);
    const rgba=g.getImageData(0,0,bitmap.width,bitmap.height).data,alpha=new Uint8Array(bitmap.width*bitmap.height);
    for(let i=0;i<alpha.length;i++)alpha[i]=rgba[i*4+3];
    const meta=placement||{x:0,y:0,w:bitmap.width,h:bitmap.height};const p=this.ex.tp_alloc(alpha.length);
    try{
      new Uint8Array(this.ex.memory.buffer,p,alpha.length).set(alpha);
      const id=this.ex.tp_image_hit_new(bitmap.width,bitmap.height,meta.w,meta.h,meta.x,meta.h-meta.y-bitmap.height,p,alpha.length);
      if(!id)throw new Error('Invalid original published image mask');this.frames.set(key,{id,hasAlpha});
    }finally{this.ex.tp_free(p,alpha.length);}
  }
  contains(ui,node,x,y,{threshold=32,mode=0,ready=true}={}){
    if(node.angle)throw new Error('Rotated original image hit is not wired');
    for(let n=node;n;n=ui.parentOf(n))if(!ui.isVisible(n)||ui.disabled.has(n.inst))return false;
    const frame=this.frames.get(node.res);if(!frame)throw new Error('Original image alpha is not published');
    const point=ui.camera?ui.localPoint(node,x,y).map(Math.trunc):[Math.trunc(x)-node.abs[0]+node.x,Math.trunc(y)-node.abs[1]+node.y];
    const value=this.ex.tp_image_hit(frame.id,node.x,node.y,node.x+node.w,node.y+node.h,...point,threshold,mode,0,Number(ready),Number(frame.hasAlpha));
    if(value<0)throw new Error('Invalid original image hit request');return value===1;
  }
  close(){for(const {id} of this.frames.values())this.ex.tp_image_hit_drop(id);this.frames.clear();}
}
