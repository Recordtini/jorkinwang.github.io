// Clock and browser entropy are host inputs; the PC service expands the seed
// and produces every subsequent draw in Rust/WASM.
const initialized=new WeakSet();
export function initializeRetailRandom(ex,tick=Date.now()>>>0){
  if(initialized.has(ex))return;
  ex.tp_rng_tick(tick);
  ex.tp_rng_raw(); // 63fb40 consumes one engine draw to seed the CRT service.
  initialized.add(ex);
}
