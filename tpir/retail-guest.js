// Execute original installed PC code in the browser. No instruction lifting or
// guessed opcode fallback. Game/engine services are explicit address bindings.
export async function loadRetailCpu(url=new URL('./vendor/unicorn/unicorn_x86.js',import.meta.url)){
  if(!globalThis.MUnicorn){
    await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url.href;s.onload=resolve;s.onerror=reject;document.head.append(s);});
  }
  return globalThis.MUnicorn();
}
export class RetailGuest {
  constructor(uc,peBytes){
    this.uc=uc;this.cpu=new uc.Unicorn(uc.ARCH_X86,uc.MODE_32);this.services=new Map();this.failure=null;
    const b=peBytes instanceof Uint8Array?peBytes:new Uint8Array(peBytes),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(v.getUint16(0,true)!==0x5a4d)throw new Error('Expected original PC PE image');
    const pe=v.getUint32(0x3c,true),opt=pe+24;
    if(v.getUint32(pe,true)!==0x4550||v.getUint16(pe+4,true)!==0x14c||v.getUint16(opt,true)!==0x10b)throw new Error('Expected 32-bit x86 PE');
    this.base=v.getUint32(opt+28,true);this.imageSize=v.getUint32(opt+56,true);
    this.map(this.base,(this.imageSize+4095)&~4095);
    this.cpu.mem_write(this.base,b.subarray(0,v.getUint32(opt+60,true)));
    const count=v.getUint16(pe+6,true),sections=opt+v.getUint16(pe+20,true);this.executable=[];
    for(let i=0;i<count;i++){
      const s=sections+40*i,size=v.getUint32(s+16,true),offset=v.getUint32(s+20,true),rva=v.getUint32(s+12,true);
      if(v.getUint32(s+36,true)&0x20000000)this.executable.push([this.base+rva,this.base+rva+Math.max(size,v.getUint32(s+8,true))]);
      if(size)this.cpu.mem_write(this.base+rva,b.subarray(offset,offset+size));
    }
    this.map(0,4096);this.map(0x10000000,0x10000);this.map(0x20000000,0x10000);this.map(0x30000000,0x10000);
    this.frame=0x20008000;this.returnAddress=0x30000100;
    this.reg('FPCW',0x37f);this.reg('MXCSR',0x1f80);
    this.hook=this.cpu.hook_add(uc.HOOK_CODE,(_cpu,address)=>{
      const pc=Number(address),fn=this.services.get(pc);
      try{
        if(!fn&&!this.executable.some(([a,b])=>pc>=a&&pc<b))throw new Error('Unbound guest code target '+pc.toString(16));
        fn?.(this);
      }catch(error){this.failure=error;this.cpu.emu_stop();}
    },null);
    this.nullHook=this.cpu.hook_add(uc.HOOK_MEM_READ|uc.HOOK_MEM_WRITE,(_cpu,_type,address,size)=>{
      const pc=this.reg('EIP');
      // FS:[0] is the real x86 exception-chain slot. Mapping it must not hide
      // missing object pointers in controlled scene/registry graphs.
      if(Number(address)!==0||size!==4||this.read(pc,1)[0]!==0x64){
        this.failure=new Error(`Invalid null object access at ${pc.toString(16)}: ${Number(address).toString(16)}`);
        this.cpu.emu_stop();
      }
    },null,0,4095);
  }
  map(address,size){
    this.cpu.mem_map(address,size,this.uc.PROT_ALL);
    // The WASM allocator does not promise zero-filled guest pages. PE BSS and
    // fresh registry objects require the same initial state as the PC oracle.
    const zero=new Uint8Array(Math.min(size,65536));
    for(let at=0;at<size;at+=zero.length)this.cpu.mem_write(address+at,zero.subarray(0,Math.min(zero.length,size-at)));
  }
  reg(name,value){const id=this.uc['X86_REG_'+name];if(id===undefined)throw new Error('Unknown x86 register '+name);
    if(value!==undefined){this.cpu.reg_write_i32(id,value);return value;}
    return this.cpu.reg_read_i32(id)>>>0;
  }
  read(address,size){return Uint8Array.from(this.cpu.mem_read(address,size));}
  write(address,data){this.cpu.mem_write(address,data);}
  word(address,value){
    if(value===undefined){const b=this.read(address,4);return new DataView(b.buffer).getUint32(0,true);}
    const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,value>>>0,true);this.write(address,b);return value;
  }
  words(address,values){values.forEach((v,i)=>this.word(address+i*4,v));}
  bind(address,fn){if(this.services.has(address))throw new Error('Duplicate guest service '+address.toString(16));
    // Keep synthetic callout pages executable even before the code hook runs.
    // Original PE instructions are never patched by this operation.
    if(address>=0x30000000&&address<0x30010000)this.write(address,[0xc3]);
    this.services.set(address,fn);
  }
  ret({pop=0,eax}={}){const sp=this.reg('ESP'),pc=this.word(sp);if(eax!==undefined)this.reg('EAX',eax);this.reg('ESP',sp+4+pop);this.reg('EIP',pc);}
  call(address,{args=[],registers={},limit=1000000}={}){
    this.failure=null;this.words(this.frame,[this.returnAddress,...args]);this.reg('ESP',this.frame);
    for(const [r,v] of Object.entries(registers))this.reg(r,v);
    try{this.cpu.emu_start(address,this.returnAddress,0,limit);}catch(error){throw new Error(`Original PC execution failed at ${this.reg('EIP').toString(16)}: ${error}`);}
    if(this.failure)throw this.failure;
    if(this.reg('EIP')!==this.returnAddress)throw new Error('Original PC call did not return within instruction bound');
    return this.reg('EAX');
  }
  run(begin,until,limit=200000){
    this.failure=null;
    try{this.cpu.emu_start(begin,until,0,limit);}catch(error){throw new Error(`Original PC execution failed at ${this.reg('EIP').toString(16)}: ${error}`);}
    if(this.failure)throw this.failure;
    if(this.reg('EIP')!==until)throw new Error('Original PC range did not return within instruction bound');
  }
  close(){this.cpu.close();}
}
