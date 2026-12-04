// The browser supplies original archive bytes; Rust owns indexing/decompression.
// One mounted archive belongs to each WASM engine instance.
const mounted=new WeakMap();
function input(ex,bytes,call){
  const p=ex.tp_alloc(bytes.length);
  try{new Uint8Array(ex.memory.buffer,p,bytes.length).set(bytes);return call(p,bytes.length);}
  finally{ex.tp_free(p,bytes.length);}
}
function copied(ex,p){if(!p)throw new Error('Invalid original archive data');return Uint8Array.from(new Uint8Array(ex.memory.buffer,p,ex.tp_file_len()));}
function pathKey(path){
  const name=path.startsWith('zip/')?path.slice(4):path;
  const numeric=/^[0-9]{3}\/([0-9]{6})_([0-9])/.exec(name);
  return numeric?{id:Number(numeric[1]),selection:Number(numeric[2])}:{name};
}
export class RetailArchive {
  constructor(ex,bytes){
    if(mounted.has(ex))throw new Error('An original archive is already mounted');
    this.ex=ex;const p=ex.tp_alloc(bytes.length);
    try{
      new Uint8Array(ex.memory.buffer,p,bytes.length).set(bytes);this.entries=ex.tp_zip_mount(p,bytes.length);
      if(!this.entries)throw new Error('Unsupported or invalid original archive');
    }finally{ex.tp_free(p,bytes.length);}
    mounted.set(ex,this);
  }
  check(){if(mounted.get(this.ex)!==this)throw new Error('Original archive is closed');}
  result(pointer){if(!pointer)throw new Error('Original archive resource is unavailable');return Uint8Array.from(new Uint8Array(this.ex.memory.buffer,pointer,this.ex.tp_file_len()));}
  numeric(id,selection=0){this.check();return this.result(this.ex.tp_zip_numeric(id,selection));}
  named(name){
    this.check();const bytes=new TextEncoder().encode(name),p=this.ex.tp_alloc(bytes.length);
    try{new Uint8Array(this.ex.memory.buffer,p,bytes.length).set(bytes);return this.result(this.ex.tp_zip_named(p,bytes.length));}
    finally{this.ex.tp_free(p,bytes.length);}
  }
  path(path){
    this.check();const name=path.startsWith('zip/')?path.slice(4):path;
    const numeric=/^[0-9]{3}\/([0-9]{6})_([0-9])/.exec(name);
    return numeric?this.numeric(Number(numeric[1]),Number(numeric[2])):this.named(name);
  }
  close(){this.check();this.ex.tp_zip_unmount();mounted.delete(this.ex);}
}
// Source contract: {size, async read(offset,length): Uint8Array}. Blob/File
// sources use slice(); HTTP sources must supply validated exact range reads.
export class RetailRangeArchive {
  static async open(ex,source,{bind=true}={}){
    if(bind&&mounted.has(ex))throw new Error('An original archive is already mounted');
    if(typeof source.slice==='function'&&typeof source.read!=='function'){
      const blob=source;source={size:blob.size,read:async(o,n)=>new Uint8Array(await blob.slice(o,o+n).arrayBuffer())};
    }
    if(!Number.isSafeInteger(source.size)||source.size<22||typeof source.read!=='function')throw new Error('Invalid original archive range source');
    const read=async(o,n)=>{
      if(!Number.isSafeInteger(o)||!Number.isSafeInteger(n)||o<0||n<0||o+n>source.size)throw new Error('Original archive range is outside source');
      const bytes=await source.read(o,n);
      if(!(bytes instanceof Uint8Array)||bytes.length!==n)throw new Error('Truncated original archive range');
      return bytes;
    };
    const tail=await read(Math.max(0,source.size-1042),Math.min(1042,source.size));
    const span=input(ex,tail,(p,n)=>JSON.parse(new TextDecoder().decode(copied(ex,ex.tp_zip_range_span(p,n,BigInt(source.size))))));
    const directory=await read(span.offset,span.length);
    // A second open may have completed while these range reads awaited.
    if(bind&&mounted.has(ex))throw new Error('An original archive is already mounted');
    const handle=input(ex,tail,(tp,tn)=>input(ex,directory,(dp,dn)=>ex.tp_zip_range_mount(tp,tn,BigInt(source.size),dp,dn)));
    if(!handle)throw new Error('Unsupported original archive directory');
    const archive=new RetailRangeArchive();Object.assign(archive,{ex,handle,read,size:source.size});
    if(bind)mounted.set(ex,archive);return archive;
  }
  check(){if(!this.handle)throw new Error('Original archive is closed');}
  numericOffset(id,selection=0){this.check();return this.ex.tp_zip_range_numeric(this.handle,id,selection);}
  namedOffset(name){this.check();return input(this.ex,new TextEncoder().encode(name),(p,n)=>this.ex.tp_zip_range_named(this.handle,p,n));}
  async at(offset){
    this.check();if(offset<0n)throw new Error('Original archive resource is unavailable');
    const header=await this.read(Number(offset),30);this.check();
    const length=input(this.ex,header,(p,n)=>this.ex.tp_zip_range_size(this.handle,offset,p,n));
    if(!length)throw new Error('Invalid original archive local header');
    const bytes=await this.read(Number(offset),length);this.check();
    return input(this.ex,bytes,(p,n)=>copied(this.ex,this.ex.tp_zip_range_decode(this.handle,offset,p,n)));
  }
  async numeric(id,selection=0){return this.at(this.numericOffset(id,selection));}
  async metadataAt(offset){
    this.check();if(offset<0n)throw new Error('Original archive resource is unavailable');
    const header=await this.read(Number(offset),30);this.check();
    // Rust verifies membership and the complete payload span before the name
    // read. This query reads metadata only and never decompresses the payload.
    const length=input(this.ex,header,(p,n)=>this.ex.tp_zip_range_size(this.handle,offset,p,n));
    if(!length)throw new Error('Invalid original archive local header');
    const words=new DataView(header.buffer,header.byteOffset,header.byteLength);
    const bytes=await this.read(Number(offset),30+words.getUint16(26,true)+words.getUint16(28,true));this.check();
    return input(this.ex,bytes,(p,n)=>JSON.parse(new TextDecoder().decode(copied(this.ex,this.ex.tp_zip_range_metadata(this.handle,offset,p,n)))));
  }
  async metadata(id,selection=0){return this.metadataAt(this.numericOffset(id,selection));}
  async named(name){return this.at(this.namedOffset(name));}
  path(path){const key=pathKey(path);return key.name!==undefined?this.named(key.name):this.numeric(key.id,key.selection);}
  close(){this.check();this.ex.tp_zip_range_close(this.handle);this.handle=0;if(mounted.get(this.ex)===this)mounted.delete(this.ex);}
}
// Order is supplied by the recovered engine configuration, never guessed from
// filenames. The first provider containing the key owns that resource.
export class RetailProviders {
  constructor(ex,providers){
    if(mounted.has(ex))throw new Error('An original archive is already mounted');
    if(!providers.length||providers.some(p=>!(p instanceof RetailRangeArchive)||p.ex!==ex))throw new Error('Invalid original archive providers');
    providers.forEach(p=>p.check());this.ex=ex;this.providers=[...providers];mounted.set(ex,this);
  }
  check(){if(mounted.get(this.ex)!==this)throw new Error('Original providers are closed');}
  async path(path){
    this.check();const key=pathKey(path);
    for(const p of this.providers){const offset=key.name!==undefined?p.namedOffset(key.name):p.numericOffset(key.id,key.selection);if(offset>=0n)return p.at(offset);}
    throw new Error('Original archive resource is unavailable');
  }
  async metadata(id,selection=0){
    this.check();
    for(const p of this.providers){const offset=p.numericOffset(id,selection);if(offset>=0n)return p.metadataAt(offset);}
    throw new Error('Original archive metadata is unavailable');
  }
  async imageProvider(id,selection,existing,registry){
    this.check();
    const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
    if(!Number.isInteger(id)||id<0||id>65535||!uint(selection)||!uint(existing)||!Array.isArray(registry)||registry.length!==4||!registry.every(uint))throw new Error('Invalid original image provider request');
    if(id===0||existing!==0)return existing;
    const metadata=await this.metadata((id<<16)>>16,selection);this.check();
    const bytes=new TextEncoder().encode(metadata.extension);
    return input(this.ex,bytes,(p,n)=>this.ex.tp_image_provider_select(id,existing,...registry,p,n))>>>0;
  }
  close(){this.check();mounted.delete(this.ex);}
}
export async function fetchRetailBytes(ex,path){
  const archive=mounted.get(ex);
  if(archive&&typeof path==='string'&&path.startsWith('zip/'))return archive.path(path);
  const response=await fetch(path);if(!response.ok)throw new Error(`Asset fetch failed: ${path}`);
  return new Uint8Array(await response.arrayBuffer());
}
