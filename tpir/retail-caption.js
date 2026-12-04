// Shared original caption-only service. Speech-duration selection, normalization
// and scene timer dispatch remain caller boundaries; no invented audio is played.
export class RetailCaption {
 constructor(ex,text,{duration=-1,hold=750,arm=true}={}){
  this.ex=ex;const bytes=new Uint8Array(text.length*2),v=new DataView(bytes.buffer);
  for(let i=0;i<text.length;i++)v.setUint16(i*2,text.charCodeAt(i),true);
  const p=ex.tp_alloc(bytes.length);
  try{new Uint8Array(ex.memory.buffer,p,bytes.length).set(bytes);this.id=ex.tp_caption_new(p,bytes.length,duration,hold,Number(arm));}
  finally{ex.tp_free(p,bytes.length);}
  if(!this.id)throw Error('Original caption initialization failed');this.act(0);
 }
 act(action,dt=0){
  const p=this.ex.tp_caption_act(this.id,action,dt);if(!p)throw Error('Invalid caption handle/action');
  this.value=JSON.parse(new TextDecoder().decode(new Uint8Array(this.ex.memory.buffer,p,this.ex.tp_file_len())));return this.value;
 }
 get text(){return this.value.display.map(v=>String.fromCharCode(v)).join('');}
 tick(dt){return this.act(1,dt);}
 close(){if(this.id){this.ex.tp_caption_drop(this.id);this.id=0;}}
}
