// Production adapter for translated Rust screen loading/binding. No x86 CPU.
export function bindRetailScreen(ex,bytes,program){
  const packet=new Uint8Array(8+program.length*12+bytes.length),v=new DataView(packet.buffer);
  v.setUint32(0,bytes.length,true);v.setUint32(4,program.length,true);
  program.forEach((row,i)=>row.forEach((n,j)=>v.setUint32(8+i*12+j*4,n,true)));
  packet.set(bytes,8+program.length*12);
  const p=ex.tp_alloc(packet.length);
  try{
    new Uint8Array(ex.memory.buffer,p,packet.length).set(packet);
    const output=ex.tp_screen_bind_json(p,packet.length);
    if(!output)throw new Error('Original screen or recovered bindings are unsupported');
    return JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer,output,ex.tp_file_len())));
  }finally{ex.tp_free(p,packet.length);}
}
export class RetailScreenLoader {
  constructor(ex,programs,{fetchBytes=async path=>{const response=await fetch(path);if(!response.ok)throw new Error(`Screen fetch failed: ${path}`);return new Uint8Array(await response.arrayBuffer());}}={}){
    if(programs.version!==1||!Array.isArray(programs.games))throw new Error('Unsupported recovered binding program version');
    this.ex=ex;this.programs=programs;this.fetchBytes=fetchBytes;
  }
  async load(screen){
    const profile=this.programs.games.find(g=>g.screen===screen);
    if(!profile)throw new Error('No recovered binder for screen '+screen);
    const bytes=await this.fetchBytes(`zip/${String(screen).padStart(3,'0')}/GWScreen`);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
    if(hash!==profile.screen_sha256)throw new Error('Screen differs from recovered binder source');
    return bindRetailScreen(this.ex,bytes,profile.fields);
  }
}
