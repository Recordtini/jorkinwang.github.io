import {initializeRetailRandom} from './retail-random.js';
export function selectScriptedProducts(ex,sequence,name,category,fallback){
  const items=sequence.take(name,category);
  return items.length?items:selectRetailProducts(ex,[...sequence.byId.values()],fallback);
}
// Product pool order and availability belong to the caller. This does not
// manufacture a main prize where its original request has not been recovered.
export function selectRetailProducts(ex,products,{low=0,high=0,kind=-1,game,count}){
  initializeRetailRandom(ex);
  const bytes=new Uint8Array(products.length*16),view=new DataView(bytes.buffer);
  products.forEach((p,i)=>{
    if(!Number.isInteger(p.productType)&&!Number.isInteger(p.z))throw Error(`Missing retail product classification ${p.id}`);
    // Existing JSON kind:8 is the record tag. Classification is the first
    // u16 of its packed big-endian z field, supplied explicitly in fixtures.
    const at=i*16;view.setUint32(at,p.id,true);view.setFloat32(at+4,p.price,true);view.setInt32(at+8,p.productType??(p.z>>>16),true);view.setUint32(at+12,p.image===false?0:1,true);
  });
  const pointer=ex.tp_alloc(bytes.length);
  try{
    new Uint8Array(ex.memory.buffer,pointer,bytes.length).set(bytes);
    const out=ex.tp_product_select(pointer,bytes.length,low,high,kind,game,count);
    if(!out)throw Error('Unsupported retail product filter or insufficient available products');
    const ids=JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer,out,ex.tp_file_len()))),byId=new Map(products.map(p=>[p.id,p]));
    return ids.map(id=>{const product=byId.get(id);if(!product)throw Error(`Unknown selected retail product ${id}`);return product;});
  }finally{ex.tp_free(pointer,bytes.length);}
}

// Native 48ee30 main-prize fallback. Preserve pool order and rejection draws.
export function selectRetailSingle(ex,products,minimum){
 initializeRetailRandom(ex);
 const bytes=new Uint8Array(products.length*16),view=new DataView(bytes.buffer);
 products.forEach((p,i)=>{const at=i*16;view.setUint32(at,p.id,true);view.setFloat32(at+4,p.price,true);view.setInt32(at+8,p.productType??(p.z>>>16),true);view.setUint32(at+12,p.image===false?0:1,true);});
 const ptr=ex.tp_alloc(bytes.length);
 try{new Uint8Array(ex.memory.buffer,ptr,bytes.length).set(bytes);const id=ex.tp_product_single(ptr,bytes.length,minimum),p=products.find(p=>p.id===id);if(!p)throw Error('No eligible retail main prize');return p;}
 finally{ex.tp_free(ptr,bytes.length);}
}
