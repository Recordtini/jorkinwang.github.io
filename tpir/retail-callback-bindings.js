// Constructor-derived callback fields. This builds typed references through the
// Rust callback engine; it does not stand in for an entire game constructor.
export class RetailCallbackBindings {
  constructor(service,profile,{receiver}){
    if(!Array.isArray(profile.callbacks)||!Number.isInteger(receiver)||receiver<=0||receiver>0xffffffff)throw new Error('Invalid recovered callback profile/receiver');
    const fields=new Set();
    for(const row of profile.callbacks){
      if(!Number.isInteger(row.field)||row.field<0||row.field%4||fields.has(row.field)||typeof row.queued!=='boolean'||!Number.isInteger(row.method)||row.method<0||row.method>0xffffffff||!Number.isInteger(row.adjustment)||row.adjustment< -2147483648||row.adjustment>2147483647)throw new Error('Unsupported recovered callback field');
      fields.add(row.field);
    }
    Object.assign(this,{service,profile,receiver});this.fields=new Map();this.open=true;
    try{for(const row of profile.callbacks)this.fields.set(row.field,service.create({...row,receiver}));}
    catch(error){for(const id of this.fields.values())service.release(id);this.open=false;throw error;}
  }
  field(offset){
    if(!this.open)throw new Error('Original callback bindings are closed');
    if(!this.fields.has(offset))throw new Error(`Unresolved original callback field ${offset.toString(16)} in screen ${this.profile.screen}`);
    return this.fields.get(offset);
  }
  close(){if(!this.open)throw new Error('Original callback bindings are closed');for(const id of this.fields.values())this.service.release(id);this.fields.clear();this.open=false;}
}
