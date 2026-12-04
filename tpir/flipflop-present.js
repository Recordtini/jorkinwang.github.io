// Original steady-state view/visibility: 4b951e, 4b9d1f, 4ba27f.
export const FF_PANELS=['340f6a68','b4841d99'];
const TOP=[['c4c992ff','b3cea269','2ac7f3d3','5dc0c345'],['30f8aad7','47ff9a41','def6cbfb','a9f1fb6d']];
const BOTTOM=[['bc99c970','cb9ef9e6','5297a85c','259098ca'],['40bc8357','37bbb3c1','aeb2e27b','d9b5d2ed']];
export function configureFlipFlop(ui,s,price){
 const [phase,,flips]=s,close=phase===1||phase===2,selected=s[7];
 ui.setView(ui.S.views[close?2:0]);
 ui.show('2d469ca8','2483dfb9');ui.vis.set('7a6b2595',!close);ui.vis.set('b78fd088',close);
 for(const [ids,wide] of [[['5edcc847','48efec86'],true],[FF_PANELS,false]])ids.forEach((id,i)=>{
  const n=ui.all.get(id),white=selected&(1<<i);n.res=wide?(white?0xb0e:0xb0c):(white?0xb0d:0xb0b);
 });
 TOP.forEach(ids=>ids.forEach((id,i)=>{const red=selected&(1<<Math.floor(i/2));ui.all.get(id).res=(red?951000:950000)+s[3+i];ui.show(id);}));
 const real=String(price).padStart(4,'0').split('').map(Number);
 BOTTOM.forEach(ids=>ids.forEach((id,i)=>{ui.all.get(id).res=950000+real[i];ui.vis.set(id,phase>=2);}));
 ui.vis.set('922d222b',phase<2);ui.vis.set('3dc3176f',phase<2);
 // Static end states only. Native 250 ms flip/door morphs remain to be wired.
 ui.hide('384d26f0','51154faa','c18ba420');
 ui.vis.set('f846dec9',phase===1);ui.disabled[flips?'delete':'add']('f846dec9');
}
