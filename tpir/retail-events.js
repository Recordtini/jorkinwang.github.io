// Original callback mode/adjustment and source membership execute in Rust.
// The host supplies its recovered dispatcher; this module chooses no queue policy.
export class RetailCallbacks {
  constructor(ex,{setBusy,post,call}){
    if([setBusy,post,call].some(f=>typeof f!=='function'))throw new Error('Original callback host is incomplete');
    Object.assign(this,{ex,setBusy,post,call});
  }
  create({queued=false,receiver,method,adjustment=0}){
    if([receiver,method].some(v=>!Number.isInteger(v)||v<0||v>0xffffffff)||!Number.isInteger(adjustment)||adjustment< -2147483648||adjustment>2147483647)throw new Error('Invalid original callback fields');
    const id=this.ex.tp_callback_new(queued?1:0,receiver,method,adjustment);if(!id)throw new Error('Invalid original callback');return id;
  }
  empty(){const id=this.ex.tp_callback_empty();if(!id)throw new Error('Original empty callback creation failed');return id;}
  retain(id){if(!this.ex.tp_callback_retain(id))throw new Error('Original callback is unavailable');}
  release(id){if(!this.ex.tp_callback_release(id))throw new Error('Original callback is unavailable');}
  commands(p){
    if(!p)throw new Error('Original callback or worker is unavailable');
    const ex=this.ex,count=new Uint32Array(ex.memory.buffer,p,1)[0],words=Array.from(new Uint32Array(ex.memory.buffer,p+4,count*3));
    const commands=[];for(let i=0;i<words.length;i+=3)commands.push(words.slice(i,i+3));return commands;
  }
  apply(commands){for(const [kind,a,b] of commands){
    if(kind===1)this.setBusy(a);else if(kind===2)this.post(a);else if(kind===3)this.call(a,b);else throw new Error('Unsupported original callback command');
  }return commands;}
  dispatch(id){return this.apply(this.commands(this.ex.tp_callback_dispatch(id)));}
  worker(id){return this.apply(this.commands(this.ex.tp_callback_worker_run(id)));}
}
export class RetailEventSources {
  constructor(ex,callbacks){if(callbacks.ex!==ex)throw new Error('Callback engine differs');Object.assign(this,{ex,callbacks});this.sources=new Set();this.active=new Map();}
  create(){const id=this.ex.tp_event_source_new();if(!id)throw new Error('Original event source creation failed');this.sources.add(id);return id;}
  check(id){if(!this.sources.has(id))throw new Error('Original event source is unavailable');}
  mutable(id){this.check(id);if(this.active.get(id))throw new Error('Structural listener mutation during native notification is unsupported');}
  replace(id,callback){this.mutable(id);if(!this.ex.tp_event_source_replace(id,callback))throw new Error('Original callback reference is unavailable');}
  snapshot(id){
    this.check(id);const p=this.ex.tp_event_source_snapshot(id);if(!p)throw new Error('Original event source is unavailable');
    const ex=this.ex,n=new Uint32Array(ex.memory.buffer,p,1)[0];return Array.from(new Uint32Array(ex.memory.buffer,p+4,n));
  }
  notify(id){
    const keys=this.snapshot(id);this.active.set(id,(this.active.get(id)||0)+1);
    try{for(const key of keys)this.callbacks.dispatch(key);return keys;}
    finally{this.active.set(id,this.active.get(id)-1);}
  }
  release(id){this.mutable(id);if(!this.ex.tp_event_source_drop(id))throw new Error('Original event source is unavailable');this.sources.delete(id);this.active.delete(id);}
}
