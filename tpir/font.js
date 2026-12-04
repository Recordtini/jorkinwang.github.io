// TPIR bitmap text: GWFont atlas (8-bit PNG used as alpha) + glyph metrics parsed by the wasm engine.
import {fetchRetailBytes} from './retail-archive.js';
export class Font {
  static async load(ex, url) {
    const b=await fetchRetailBytes(ex,url),p=ex.tp_alloc(b.length);let data;
    try{
      new Uint8Array(ex.memory.buffer,p,b.length).set(b);
      const jp=ex.tp_font_json(p,b.length);if(!jp)throw new Error('bad font '+url);
      const bytes=new Uint8Array(ex.memory.buffer,jp,ex.tp_file_len());
      data=JSON.parse(new TextDecoder().decode(bytes.subarray(0,bytes.length-1)));
    }finally{ex.tp_free(p,b.length);}
    const f=new Font();Object.assign(f,data);f.ex=ex;
    const img=await createImageBitmap(new Blob([b.subarray(0,f.imageLength)],{type:'image/png'}));
    f.atlas = new OffscreenCanvas(img.width, img.height); const c = f.atlas.getContext('2d'); c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, img.width, img.height); for (let i = 0; i < d.data.length; i += 4) { const v = d.data[i]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = v; } c.putImageData(d, 0, 0);
    img.close();
    const fp=ex.tp_alloc(b.length);
    try{new Uint8Array(ex.memory.buffer,fp,b.length).set(b);f.handle=ex.tp_font_open(fp,b.length);if(!f.handle)throw new Error('Unsupported original font');}
    finally{ex.tp_free(fp,b.length);}
    return f;
  }
  // Plain runs are laid out by the translated Rust font engine.
  layout(s){
    if(!this.handle)throw new Error('Original font is closed');
    this.runs??=new Map();if(this.runs.has(s))return this.runs.get(s);
    const bytes=new Uint8Array(s.length*2),view=new DataView(bytes.buffer);
    for(let i=0;i<s.length;i++)view.setUint16(i*2,s.charCodeAt(i),true);
    const ex=this.ex,p=ex.tp_alloc(bytes.length);let run;
    try{new Uint8Array(ex.memory.buffer,p,bytes.length).set(bytes);const out=ex.tp_font_run(this.handle,p,bytes.length);if(!out)throw new Error('Unsupported original font run');
      run=JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer,out,ex.tp_file_len())));
    }finally{ex.tp_free(p,bytes.length);}
    if(this.runs.size>=1024)this.runs.clear();this.runs.set(s,run);return run;
  }
  width(s){return this.layout(s).width;}
  close(){if(!this.handle)throw new Error('Original font is closed');this.ex.tp_font_close(this.handle);this.handle=0;this.runs?.clear();}
  caption(ctx, text) {
    // Existing panel geometry/wrapping remains provisional. Glyphs and plain
    // spacing now come from the original atlas and translated Rust font engine.
    ctx.save();
    const lines = []; let line = '';
    for (const word of text.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && this.width(candidate) > 760) { lines.push(line); line = word; } else line = candidate;
    }
    if (line) lines.push(line);
    const lineHeight = 24, height = Math.max(52, lines.length * lineHeight + 14);
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(0, 600-height, 800, height);
    const baseline=600-height+height/2-(this.bounds[0][1]+this.bounds[0][3])/(2*this.units);
    lines.forEach((s,i)=>this.draw(ctx,s,400-this.width(s)/2,baseline+(i-(lines.length-1)/2)*lineHeight));
    ctx.restore();
  }
  // Existing two-line panel/reveal approximation. Original VO synchronization,
  // wrapping and alignment transitions are not yet translated.
  retailCaption(ctx, text, progress = 1) {
    ctx.save();
    const full = text.trim(), visible = full.slice(0, Math.ceil(full.length * Math.max(0, Math.min(1, progress))));
    const lines = []; let line = '';
    for (const word of visible.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && this.width(candidate) > 620) { lines.push(line); line = word; } else line = candidate;
    }
    if (line) lines.push(line);
    ctx.fillStyle = 'rgba(17,18,25,.82)'; ctx.strokeStyle = '#aeb4c0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(50, 478, 700, 90, 7); ctx.fill(); ctx.stroke();
    lines.slice(-2).forEach((s,i)=>this.draw(ctx,s,122,486-this.bounds[0][1]/this.units+i*27));
    ctx.restore();
  }
  /** Draw `s` with its baseline at y. colour = CSS colour (atlas alpha is tinted). */
  draw(ctx, s, x, y, colour = '#fff') {
    if (!this.tint || this.tintColour !== colour) { this.tint = new OffscreenCanvas(this.atlas.width, this.atlas.height); const t = this.tint.getContext('2d'); t.drawImage(this.atlas, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = colour; t.fillRect(0, 0, this.atlas.width, this.atlas.height); this.tintColour = colour; }
    const run=this.layout(s);
    for(const [index,offset] of run.placements){
      const [,bounds,,atlas]=this.glyphs[index],[left,top,right,bottom]=bounds,[ax,ay,bx,by]=atlas;
      ctx.drawImage(this.tint,ax,ay,bx-ax,by-ay,x+offset+left/this.units,y+top/this.units,(right-left)/this.units,(bottom-top)/this.units);
    }
    return run.width;
  }
}
