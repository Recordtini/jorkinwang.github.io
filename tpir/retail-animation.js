// Browser binding for the translated PC services. The original game controller
// must supply scheduling/callback selection; this module invents no timelines.
const operations={start:0,stop:1,frame:2,finish:3};
function integer(value){
  if(!Number.isInteger(value)||value< -2147483648||value>2147483647)throw new RangeError('Expected native i32');
  return value;
}
export class RetailAnimationService {
  constructor(ex,{eventSources=null}={}){if(eventSources&&eventSources.ex!==ex)throw new Error('Animation/event engine differs');this.ex=ex;this.eventSources=eventSources;this.bindings=new Map();}
  position(widget,{speed=1,onComplete=null}={}){return this.create(0,widget,speed,onComplete);}
  timer({speed=1,onComplete=null}={}){return this.create(1,null,speed,onComplete);}
  create(kind,widget,speed,onComplete){
    const bounds=widget?[widget.x,widget.y,widget.w,widget.h]:[0,0,0,0];bounds.forEach(integer);
    const id=this.ex.tp_ui_anim_new(kind,...bounds,speed);if(!id)throw new Error('Native animation creation failed');
    const source=this.eventSources?.create();this.bindings.set(id,{kind,widget,onComplete,source});return id;
  }
  source(id){const {source}=this.binding(id);if(!source)throw new Error('Original animation event source is not wired');return source;}
  setCallback(id,callback){this.eventSources.replace(this.source(id),callback);}
  controllerTimerBinding(id){
    if(this.binding(id).kind!==1)throw new Error('Original controller field is not a timer');this.source(id);
    return {fields:new Map(),listen:callback=>this.setCallback(id,callback),timer:duration=>this.configure(id,{duration,start:true})};
  }
  binding(id){const b=this.bindings.get(id);if(!b)throw new Error(`Unknown animation ${id}`);return b;}
  sync(id){const {widget:n}=this.binding(id);if(n){const r=[n.x,n.y,n.w,n.h];r.forEach(integer);this.ex.tp_ui_anim_rect(id,...r);}}
  configure(id,{target=[0,0],duration,mode=0,start=true}){
    this.sync(id);target.forEach(integer);integer(duration);integer(mode);
    if(!this.ex.tp_ui_anim_configure(id,...target,duration,mode,start?1:0))throw new Error('Native animation configuration failed');
    return this.read(id);
  }
  act(id,operation,dt=0){
    if(!Object.hasOwn(operations,operation))throw new Error(`Unknown animation operation ${operation}`);
    this.sync(id);integer(dt);
    if(!this.ex.tp_ui_anim_act(id,operations[operation],dt))throw new Error('Native animation operation failed');
    const result=this.read(id),binding=this.binding(id);
    for(const command of result.commands){
      if(command.kind==='bounds'&&binding.widget){
        const [x,y,right,bottom]=command.rect;Object.assign(binding.widget,{x,y,w:right-x,h:bottom-y});
      }
      if(command.kind==='complete'){
        if(binding.source)this.eventSources.notify(binding.source);
        binding.onComplete?.(id,result);
      }
    }
    return result;
  }
  read(id){
    this.binding(id);const e=this.ex,p=e.tp_ui_anim_state(id);if(!p)throw new Error('Native animation state missing');
    // Copy before another export replaces the WASM scratch buffer.
    const s=Array.from(new Int32Array(e.memory.buffer,p,7));
    const values=s[6]?Array.from(new Int32Array(e.memory.buffer,e.tp_ui_anim_commands(id),s[6]*6)):[];
    const commands=[];
    for(let i=0;i<values.length;i+=6)commands.push({kind:values[i]===1?'bounds':'complete',rect:values.slice(i+1,i+5),active:!!values[i+5]});
    return {active:!!s[0],counter:s[1],rect:s.slice(2,6),commands};
  }
  release(id){const {source}=this.binding(id);if(source)this.eventSources.release(source);this.ex.tp_ui_anim_drop(id);this.bindings.delete(id);}
}
