// Authored screen 033 tree; native 4adada requests view 1 / 800 ms / mode 1.
export const CLOCK_DIGITS=['92bf7d1e','2d114d16','c6d898e0','de0e7e0b'];
export function configureClock(ui,state,bid,camera){
 ui.setView(camera);const phase=state[0];
 for(const id of ['01bddf5f','9b102c6f','e1334b8e','75a03e8c','e53ba598','d44b2ecf','dbc9d226','8f88587b','68c5d847'])ui.show(id);
 ui.vis.set('492255b4',phase===1||phase===2);
 CLOCK_DIGITS.forEach((id,i)=>{ui.all.get(id).res=950000+bid[i];ui.vis.set(id,phase===2);});
 const pointer=ui.all.get('75a03e8c');pointer.pivot=[pointer.w/2,pointer.h/2];pointer.angle=-180*(1-state[2]/45000);
 ui.vis.set('efd3bdf6',phase===1||phase===2);ui.setText('efd3bdf6',phase===1?'START':'BID');
}
export function clockDigitHit(ui,x,y){
 for(let i=0;i<CLOCK_DIGITS.length;i++){
  const n=ui.all.get(CLOCK_DIGITS[i]);if(!ui.contains(n,x,y))continue;
  const [,py]=ui.localPoint(n,x,y);return {column:i,delta:py<n.y+n.h/2?1:-1};
 }
 return null;
}
