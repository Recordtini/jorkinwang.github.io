// Original controller execution with explicit presentation/platform adapters.
// No phase-selection switch: input, speech and animation callbacks execute PC
// code to choose the next state. Bootstrap profiles are controlled captures,
// not a substitute for a recovered full original scene loader.
import {RetailGuest} from './retail-guest.js';
const MEM=0x10000000,GAME=MEM+0x8000,HEAP=0x11000000,STUB=0x30000000;
export class RetailGuestController {
  static async create(uc,peBytes,profile,options={}){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',peBytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==profile.exe_sha256)throw new Error('Original PC executable does not match controller profile');
    return new RetailGuestController(new RetailGuest(uc,peBytes),profile,options);
  }
  constructor(guest,profile,{onCommand=null}={}){
    if(profile.version!==1)throw new Error('Unsupported guest profile');
    this.g=guest;this.profile=profile;this.onCommand=onCommand;this.cursor=profile.cursor;
    this.bindings=new Map(Object.entries(profile.bindings).map(([k,v])=>[Number(k),v]));
    this.nodes=new Map(Object.entries(profile.nodes).map(([k,v])=>[Number(k),v]));
    this.workers=[];this.commands=[];this.phases=[];this.pendingVoice=false;this.active=false;this.rng=[];
    guest.map(HEAP,0x1000000);
    for(const [address,hex] of profile.regions)guest.write(address,Uint8Array.from(hex.match(/../g)||[],s=>parseInt(s,16)));
    for(const [reg,value] of Object.entries(profile.registers))guest.reg(reg,value);
    for(const [entry,phase] of Object.entries(profile.phase_entries))guest.bind(Number(entry),()=>this.phases.push(phase));
    for(const [address,name] of Object.entries(profile.imports))guest.bind(Number(address),()=>this.platform(name));
    const service=(address,fn)=>guest.bind(address,()=>fn());
    service(0x68d9e0,()=>guest.ret({eax:MEM+0x6000}));service(0x68dbf0,()=>guest.ret({pop:4}));
    service(STUB+0x400,()=>guest.ret({pop:4,eax:this.alloc(this.arg(1))}));
    service(STUB+0x410,()=>guest.ret({pop:8,eax:this.rng.length?this.rng.shift():this.arg(1)}));
    service(STUB+0x420,()=>{this.emit({kind:'virtual',field:this.nodes.get(guest.reg('ECX'))??null,slot:0x38,arg:this.arg(1)});guest.ret({pop:4});});
    service(STUB+0x430,()=>{
      const node=guest.reg('ECX');this.emit({kind:'bounds',field:this.nodes.get(node)??null,rect:[0,1,2,3].map(i=>guest.word(node+0x3c+4*i)|0)});guest.ret();
    });
    service(STUB+0x440,()=>{this.workers.push(this.arg(1));guest.ret({pop:4});});
    service(0x58d4e0,()=>{
      const vector=guest.reg('ECX'),refs=[];
      for(let p=guest.word(vector);p<guest.word(vector+4);p+=4){if(refs.length>1024)throw new Error('Guest speech vector bound');refs.push(guest.word(p));}
      this.emit({kind:'speech',resources:refs.map(r=>[...this.bindings].find(([,v])=>v[0]===r)?.[0]??null),args:this.args(5)});
      guest.ret({pop:20});this.pendingVoice=true;
    });
    service(0x58e1f0,()=>{this.emit({kind:'caption_visibility',value:this.arg(1)});guest.ret({pop:4});});
    service(0x4ac050,()=>{const args=this.args(6);this.emit({kind:'prize_panel_create',args});guest.ret({pop:24,eax:args[0]});});
    service(0x56b840,()=>{this.emit({kind:'prize_panel_show'});guest.ret({pop:4});});
    service(0x58ec00,()=>{const value=this.arg(1);guest.word(guest.reg('ESI')+0x130,value);this.emit({kind:'avatar_mood',value});guest.ret({pop:4});});
    service(0x58f3e0,()=>{this.emit({kind:'avatar_face',value:guest.reg('EAX')});guest.ret();});
    service(0x41be10,()=>{const node=guest.reg('ESI');this.emit({kind:'button_refresh',field:this.nodes.get(node)??null,armed:guest.read(node+0x13c,1)[0]});guest.ret();});
    service(0x406730,()=>guest.ret({pop:4,eax:this.arg(1)}));service(0x403530,()=>guest.ret({pop:8,eax:this.arg(1)}));
    service(0x407740,()=>guest.ret({eax:this.arg(1)}));service(0x664b30,()=>guest.ret({pop:4}));
    service(0x404b20,()=>{
      const output=this.arg(1),value=this.arg(2),encoded=this.encode(String(value));
      if(encoded.length>30)throw new Error('Controlled inline price string bound');
      guest.write(output,new Uint8Array([...encoded,0,0]));guest.words(output+32,[output+encoded.length,output+32]);
      this.formattedPrice=String(value);this.emit({kind:'format_price',value});guest.ret({eax:output});
    });
    service(0x410b10,()=>{this.emit({kind:'caption_substitute'});guest.ret({pop:8});});
    service(0x58d6d0,()=>{this.emit({kind:'caption',args:this.args(6)});guest.ret({pop:24});this.pendingVoice=true;});
    service(0x410950,()=>{
      const output=this.arg(2),ref=this.arg(3),text=this.textRef(ref).replaceAll('{price}',this.formattedPrice??'{price}'),bytes=this.encode(text),p=this.alloc(bytes.length+2);
      guest.write(p,new Uint8Array([...bytes,0,0]));guest.word(output,p);guest.words(output+32,[p+bytes.length,p+bytes.length+2]);
      this.emit({kind:'caption_template',text});guest.ret({pop:12,eax:output});
    });
    for(const a of [0x56b520,0x56b660,0x440420])service(a,()=>{this.emit({kind:'feedback',service:a.toString(16).padStart(8,'0')});guest.ret();});
    service(0x4147a0,()=>{this.emit({kind:'avatar_win_setup'});guest.ret({pop:4});});
    service(0x48a710,()=>{const args=this.args(12);this.emit({kind:'result_create',args});guest.ret({pop:48,eax:args[0]});});
    service(0x566fd0,()=>{this.emit({kind:'controller_return'});guest.ret();});
    service(0x40dad0,()=>{this.emit({kind:'widget_text',field:this.nodes.get(this.arg(1))??null,text:this.textRef(this.arg(2))});guest.ret({pop:8});});
  }
  arg(index){return this.g.word(this.g.reg('ESP')+4*index);}
  args(count){return Array.from({length:count},(_,i)=>this.arg(i+1));}
  alloc(size){if(!Number.isInteger(size)||size<0||size>0x1000000)throw new Error('Guest allocation bound');const p=this.cursor;this.cursor+=(size+15)&~15;if(this.cursor>HEAP+0x1000000)throw new Error('Guest heap bound');this.g.write(p,new Uint8Array(size));return p;}
  encode(text){const bytes=new Uint8Array(text.length*2),v=new DataView(bytes.buffer);for(let i=0;i<text.length;i++)v.setUint16(i*2,text.charCodeAt(i),true);return bytes;}
  textRef(ref){const g=this.g,node=g.word(g.word(ref+12)+4),begin=g.word(node+36)===node+32?node:g.word(node),end=g.word(node+32);if(end<begin||end-begin>65536)throw new Error('Invalid guest string');return new TextDecoder('utf-16le').decode(g.read(begin,end-begin));}
  platform(name){
    const g=this.g;
    if(['EnterCriticalSection','LeaveCriticalSection','InitializeCriticalSection','DeleteCriticalSection'].includes(name))g.ret({pop:4});
    else if(name==='GetCurrentThreadId')g.ret({eax:1});
    else if(name==='InterlockedExchangeAdd'){const p=this.arg(1),old=g.word(p);g.word(p,old+this.arg(2));g.ret({pop:8,eax:old});}
    else if(name==='InterlockedIncrement'||name==='InterlockedDecrement'){const p=this.arg(1),value=(g.word(p)+(name==='InterlockedIncrement'?1:-1))>>>0;g.word(p,value);g.ret({pop:4,eax:value});}
    else throw new Error('Unbound platform service '+name);
  }
  emit(command){this.commands.push(command);}
  queue(){const g=this.g,f=this.profile.fields.queue,values=[];for(let p=g.word(GAME+f);p<g.word(GAME+f+4);p+=4){if(values.length>1024)throw new Error('Guest state queue bound');values.push(g.word(p));}return values;}
  state(){const g=this.g,f=this.profile.fields;return {queue:this.queue(),phases:[...this.phases],pending_voice:this.pendingVoice,won:g.read(GAME+f.won,1)[0],selected:g.word(GAME+f.selected),choices:f.choices.map(field=>g.word(this.bindings.get(field)[1]+0x68)!==0)};}
  drain(){let count=0;while(this.workers.length){if(++count>64)throw new Error('Native callback queue bound');const worker=this.workers.shift();this.g.call(this.g.word(this.g.word(worker)),{registers:{ECX:worker}});}}
  act(action){
    if(this.active)throw new Error('Cannot reenter guest execution');this.active=true;this.commands=[];
    let ignored=false,selected=false;const g=this.g,f=this.profile.fields;
    try{
      if(action.kind==='begin'){if(![0,1].includes(action.side))throw new Error('Controlled RNG side required');this.rng=[action.side,10,1];g.call(this.profile.entry,{registers:{ECX:GAME}});}
      else if(action.kind==='voice'||action.kind==='skip'){
        if(!this.pendingVoice)ignored=true;
        else{this.pendingVoice=false;const callback=g.word(this.bindings.get(f.voice)[1]+0x188);if(!callback)throw new Error('Missing original speaker continuation');g.call(g.word(g.word(callback)),{registers:{ECX:callback}});this.drain();}
      }else if(action.kind==='choose'){
        if(![0,1].includes(action.index))throw new Error('Choice outside native controls');
        const callback=g.word(this.bindings.get(f.choices[action.index])[1]+0x68);
        if(!callback)ignored=true;
        else{g.word(MEM+0x6800,action.event??6);g.call(g.word(g.word(callback)),{args:[0,0,MEM+0x6800,0],registers:{ECX:callback}});selected=true;}
      }else if(action.kind==='tick'){
        if(!Number.isInteger(action.dt)||action.dt<0||action.dt>0x7fffffff)throw new Error('Invalid native frame delta');
        const ref=g.word(GAME+f.group),group=g.word(g.word(ref+12)+4);g.call(g.word(g.word(group)+0x20),{args:[action.dt],registers:{ECX:group}});this.drain();
      }else throw new Error('Unknown guest action '+action.kind);
      const state=this.state(),result=ignored?{ignored:true}:{queue:state.queue,commands:[...this.commands]};
      if(selected)Object.assign(result,{won:state.won,selected:state.selected});
      return {result,state};
    }finally{this.active=false;for(const command of this.commands)this.onCommand?.(command);}
  }
  close(){this.g.close();}
}
