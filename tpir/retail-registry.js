// Shared controlled registry/allocator boundary for original generated binders.
// Counts, resource ids, widget lookup and field stores execute as PC code.
const MEM=0x10000000,GAME=MEM+0x8000,HEAP=0x11000000,SCREEN=MEM+0x7000,STUB=0x30000000;
export class RetailRegistry {
  constructor(guest,profile,imports,sharedResources=[]){
    this.g=guest;this.profile=profile;this.cursor=HEAP;this.handles=new Map();this.descriptors=new Map();this.loads=[];
    this.resources=new Map([...sharedResources,...profile.resource_fields].map(r=>[r.id,r]));guest.map(HEAP,0x400000);
    guest.word(0x87cd58,MEM+0x5000);guest.word(MEM+0x5098,MEM+0x6000);guest.word(MEM+0x6000,MEM+0x6100);
    guest.words(MEM+0x6100,[STUB+0x400,STUB+0x410]);guest.word(MEM+0x5128,MEM+0x6200);
    guest.word(0x87e158,MEM+0x6500);guest.word(MEM+0x6500,MEM+0x6600);guest.word(MEM+0x6608,STUB+0x430);guest.word(MEM+0x6700,MEM+0x6500);
    // PE import ordering is part of the pinned native profile.
    const pe=new DataView(guest.read(guest.base,4096).buffer),header=pe.getUint32(0x3c,true),directory=pe.getUint32(header+24+104,true);
    let index=0;
    for(let d=guest.base+directory;guest.word(d+12);d+=20){
      const original=guest.word(d)||guest.word(d+16),iat=guest.word(d+16);
      for(let i=0;guest.word(guest.base+original+i*4);i++)guest.word(guest.base+iat+i*4,STUB+0x1000+16*index++);
    }
    if(index!==Object.keys(imports).length)throw new Error('PE import inventory differs');
    for(const [address,name] of Object.entries(imports))guest.bind(Number(address),()=>this.platform(name));
    guest.bind(STUB+0x400,()=>guest.ret({eax:SCREEN}));
    guest.bind(STUB+0x410,()=>{this.loads.push(this.args(5));guest.ret({pop:20});});
    guest.bind(STUB+0x420,()=>this.increment());guest.bind(STUB+0x430,()=>guest.ret({pop:4,eax:this.alloc(this.arg(1))}));
    guest.bind(0x68da40,()=>guest.ret());guest.bind(0x68d9e0,()=>guest.ret({eax:MEM+0x6700}));guest.bind(0x68dbf0,()=>guest.ret({pop:4}));
    guest.bind(0x70548c,()=>guest.ret({eax:0}));
    guest.bind(0x683970,()=>{
      const id=guest.reg('EDI'),resource=this.resources.get(id);if(!resource)throw new Error('Unresolved original resource id '+id);
      guest.word(MEM+0x6800,this.handle('resource',id,resource));guest.ret({eax:MEM+0x6800});
    });
    const byId=new Map(profile.widget_registry.map(w=>[w.instance,w]));
    const tree=(keys,parent)=>{
      if(!keys.length)return 0;
      const at=keys.length>>1,key=keys[at],node=this.alloc(32),handle=this.handle('widget',key,byId.get(key));
      const left=tree(keys.slice(0,at),node),right=tree(keys.slice(at+1),node);
      guest.words(node,[0,parent,left,right,key,handle]);return node;
    };
    const root=tree([...byId.keys()].sort((a,b)=>a-b),SCREEN+4);guest.words(SCREEN+4,[0,root,root,root]);
  }
  arg(i){return this.g.word(this.g.reg('ESP')+i*4);}
  args(n){return Array.from({length:n},(_,i)=>this.arg(i+1));}
  alloc(size){const p=this.cursor;this.cursor+=(size+15)&~15;if(size<0||this.cursor>HEAP+0x400000)throw new Error('Registry heap bound');return p;}
  handle(kind,key,descriptor){const id=kind+':'+key;if(!this.handles.has(id)){const p=this.alloc(32),control=this.alloc(16),payload=this.alloc(0x300);this.handles.set(id,p);this.descriptors.set(p,{kind,key,...descriptor});this.g.words(p+8,[1,control]);this.g.word(control+4,payload);}return this.handles.get(id);}
  increment(){const p=this.arg(1),value=this.g.word(p)+1;this.g.word(p,value);this.g.ret({pop:4,eax:value});}
  platform(name){
    if(['InterlockedIncrement','InterlockedDecrement','InterlockedExchangeAdd'].includes(name)){
      const p=this.arg(1),old=this.g.word(p),delta=name==='InterlockedExchangeAdd'?this.arg(2):(name==='InterlockedIncrement'?1:-1),value=(old+delta)>>>0;
      this.g.word(p,value);this.g.ret({pop:name==='InterlockedExchangeAdd'?8:4,eax:name==='InterlockedExchangeAdd'?old:value});
    }
    else if(['InitializeCriticalSection','EnterCriticalSection','LeaveCriticalSection','DeleteCriticalSection'].includes(name))this.g.ret({pop:4});
    else if(name==='GetCurrentThreadId')this.g.ret({eax:1});
    else throw new Error('Unresolved registry platform service '+name);
  }
  bind(){
    const g=this.g,p=this.profile;
    for(const name of ['EAX','EBX','ECX','EDX','ESI','EDI','EBP'])g.reg(name,GAME);
    g.reg('ESP',g.frame);g.run(parseInt(p.constructor_slice[0],16),parseInt(p.constructor_slice[1],16),10000);
    const argumentsAtCall={registers:Object.fromEntries(['EAX','EBX','ECX','EDX','ESI','EDI','EBP','ESP'].map(n=>[n,g.reg(n)])),stack:Array.from({length:p.native_arguments.stack.length},(_,i)=>g.word(g.reg('ESP')+i*4))};
    g.run(parseInt(p.constructor_slice[1],16),p.call_end);
    const fields=[...p.resource_fields,...p.widget_fields].map(row=>{
      const pointer=g.word(GAME+row.field),d=this.descriptors.get(pointer);if(!d)throw new Error('Unresolved native field '+row.field.toString(16));return {field:row.field,kind:d.kind,key:d.key};
    });
    return {argumentsAtCall,loads:this.loads,fields};
  }
}
