// Screen 032 browser bindings; path calculations execute the PC translation.
export const CH_PHOTOS=['be2e9565','2727c4df','5020f449'];
const LABELS=['5c44d1a2','c54d8018','b24ab08e'];
const REAL=[['4f86c2b6','5c8fd490'],['5d336d58','1b2fae40'],['e58f0a3d','264f87f0']];
export function configureCliff(ui,ex,state,prices,bid,position=state[2]) {
  const [phase,item]=state, pricing=phase===1 || phase===0;
  // 0x4a8ec0 selects views 2,3,4 for the three item close-ups.
  ui.setView(ui.S.views[pricing ? 2+Math.min(item,2) : 0]);
  ui.show('d6c649a3','b7b1cbc1','0a4c7ed9','1d9c14fc');
  ui.hide('6ea578e6'); // Large follow-camera/fall sequence remains unported.
  // Constructor 0x4a6513..0x4a661e: the original runtime sets both
  // ruler angles to 30 and adds the authored marker offsets to their origins.
  for(const [id,marker,x,y] of [['cdbf0a96','b17205e6',114,239],['4700cb01','71bc01ef',301,395]]){
    const n=ui.all.get(id),offset=ui.all.get(marker);n.angle=30;n.x=x+offset.x;n.y=y+offset.y;
  }
  const input=['4e680b69','263a764b'];
  input.forEach((id,i)=>{
    const n=ui.all.get(id);ui.reparent(n,ui.root);n.x=392+47*i;n.y=341;
    n.res=910000+(i?bid%10:Math.floor(bid/10));ui.vis.set(id,phase===1);
  });
  ui.vis.set('38a82b0a',phase===1);ui.setText('38a82b0a','OK');
  ui.disabled[bid===0?'add':'delete']('38a82b0a');
  for(let i=0;i<3;i++){
    ui.show(CH_PHOTOS[i]);ui.vis.set(LABELS[i],i<item || (phase===4 && i===item));
    ui.setText(LABELS[i],`$${prices[i]}`);
    REAL[i].forEach(id=>ui.hide(id));
  }
  const a=ui.all.get('b9c75681'),b=ui.all.get('2c813dcc');
  const p=ex.tp_ch_native_path(Math.min(25,Math.max(0,Math.trunc(position))),a.x,a.y,b.x,b.y);
  const [x,y]=new Int32Array(ex.memory.buffer,p,2),h=ui.all.get('609a21d5');
  h.x=94+x-a.x;h.y=277+y-a.y;ui.show(h.inst);
}
export function cliffDigitHit(ui,x,y){
  const up=ui.all.get('cffbc988'),down=ui.all.get('4ad08296');
  for(const [n,delta] of [[up,1],[down,-1]]){
    const [px,py]=ui.localPoint(n,x,y);
    if(py>=n.y&&py<n.y+n.h&&px>=n.x&&px<n.x+2*n.w)
      return {column:Math.floor((px-n.x)/n.w),delta};
  }
  return null;
}
