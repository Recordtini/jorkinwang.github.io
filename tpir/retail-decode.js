// Rust selects the original worker and sets module busy. The host supplies an
// explicitly translated synchronous worker; absent codecs remain unsupported.
export class RetailDecodeProviders {
  constructor(ex,{workers}={}){
    if(!(workers instanceof Map)||[...workers.values()].some(fn=>typeof fn!=='function'))throw new Error('Missing original decoder workers');
    this.ex=ex;this.workers=new Map(workers);this.handles=new Set();this.active=new Map();
  }
  check(id){if(!this.handles.has(id))throw new Error('Original decode provider is closed');}
  create(request){
    if(!Number.isInteger(request)||request<0||request>0xffffffff)throw new Error('Invalid original decode request');
    const id=this.ex.tp_decode_provider_new(request);if(!id)throw new Error('Unsupported original decode request');
    const worker=this.ex.tp_decode_provider_worker(id);
    if(!this.workers.has(worker)){this.ex.tp_decode_provider_drop(id);throw new Error(`Unsupported original decoder worker ${worker.toString(16)}`);}
    this.handles.add(id);return id;
  }
  busy(id){this.check(id);return this.ex.tp_decode_provider_busy(id);}
  request(id,asset){
    this.check(id);if(!Number.isInteger(asset)||asset<0||asset>0xffffffff)throw new Error('Invalid original decode asset');
    const worker=this.ex.tp_decode_provider_request(id,asset);
    if(!worker)throw new Error('Unsupported original decode provider');
    this.active.set(id,(this.active.get(id)||0)+1);
    try{
      const result=this.workers.get(worker)({provider:id,asset,worker});
      if(result&&typeof result.then==='function')throw new Error('Original decoder request requires a synchronous worker');
      return result;
    }finally{const count=this.active.get(id)-1;if(count)this.active.set(id,count);else this.active.delete(id);}
  }
  drop(id){this.check(id);if(this.active.has(id))throw new Error('Provider destruction during decode is unsupported');this.ex.tp_decode_provider_drop(id);this.handles.delete(id);}
}
