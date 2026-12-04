// Adapter for original instruction-derived handler programs. Concrete widget
// methods/services must be supplied by recovered controller wiring.
export class RetailControllerService {
  constructor(ex,manifest){
    if(manifest.version!==1)throw new Error('Unsupported controller program version');
    this.ex=ex;this.programs=new Map(manifest.programs.map(p=>[p.address,p]));
  }
  evaluate(address,{state,bindings}){
    const program=this.programs.get(address);
    if(!program)throw new Error(`Unsupported original handler ${address}`);
    const allocations=[];const e=this.ex;
    const input=words=>{
      if(words.some(v=>!Number.isInteger(v)||v<0||v>0xffffffff))throw new RangeError('Expected u32 controller data');
      const bytes=new Uint8Array(words.length*4),view=new DataView(bytes.buffer);
      words.forEach((v,i)=>view.setUint32(i*4,v,true));
      const p=e.tp_alloc(bytes.length);allocations.push([p,bytes.length]);new Uint8Array(e.memory.buffer,p,bytes.length).set(bytes);
      return [p,bytes.length];
    };
    try {
      const p=input(program.ops.flat()),s=input([...state].flat()),b=input([...bindings].flatMap(([field,value])=>[field,value===null?0:1]));
      const ptr=e.tp_controller_run(...p,...s,...b);
      const header=Array.from(new Uint32Array(e.memory.buffer,ptr,3));
      if(header[0]!==1)throw new Error(`Unresolved controller state or binding for ${address}`);
      const result=Array.from(new Uint32Array(e.memory.buffer,ptr+12,header[1]*2+header[2]*6));
      const after=new Map();for(let i=0;i<header[1]*2;i+=2)after.set(result[i],result[i+1]);
      const commands=[];for(let i=header[1]*2;i<result.length;i+=6)commands.push(result.slice(i,i+6));
      return {state:after,commands};
    } finally {for(const [p,n] of allocations)e.tp_free(p,n);}
  }
  run(address,context){
    const result=this.evaluate(address,context);
    // Check every host boundary before applying any state writes.
    for(const o of result.commands){
      const binding=context.bindings.get(o[0]===2?o[2]:o[1]);
      if(o[0]===2&&!binding?.fields?.has(o[3]))throw new Error('Unresolved binding field');
      if(o[0]===3&&typeof binding?.virtual!=='function')throw new Error('Unresolved virtual method');
      if(o[0]===4&&typeof binding?.scalar!=='function')throw new Error('Unresolved scalar service');
      if(o[0]===9&&typeof context.methods?.get(o[1])!=='function')throw new Error('Unresolved original controller transition');
      if(o[0]===10&&typeof context.virtuals?.get(o[1])!=='function')throw new Error('Unresolved original controller virtual transition');
      if(o[0]===11&&(typeof binding?.listen!=='function'||!context.callbacks?.has(o[2])))throw new Error('Unresolved original callback source');
      if(o[0]===12&&typeof binding?.timer!=='function')throw new Error('Unresolved original timer service');
    }
    for(const o of result.commands){
      if(o[0]===1){const old=context.state.get(o[2]);context.state.set(o[2],o[1]===1?((old&0xffffff00)|(o[3]&255))>>>0:o[3]);}
      else if(o[0]===2){const fields=context.bindings.get(o[2]).fields,old=fields.get(o[3]);fields.set(o[3],o[1]===1?((old&0xffffff00)|(o[4]&255))>>>0:o[4]);}
      else if(o[0]===3)context.bindings.get(o[1]).virtual(o[2],o[3]);
      else if(o[0]===4)context.bindings.get(o[1]).scalar(o[2],o[3]|0,!!o[4]);
      else if(o[0]===9)context.methods.get(o[1])();
      else if(o[0]===10)context.virtuals.get(o[1])();
      else if(o[0]===11)context.bindings.get(o[1]).listen(context.callbacks.get(o[2]));
      else if(o[0]===12)context.bindings.get(o[1]).timer(o[2]|0);
    }
    return result;
  }
}
