// PC image draw 0x660cb0 passes the image's +0x34 angle to 0x67ce00.
// That routine negates it before 0x67d920 rotates each corner around the
// destination origin. Preserve the float32 radian and sin/cos stores.
export function imageRotation(angle){
  const radians=Math.fround(-Math.fround(angle)*Math.PI/180);
  const s=Math.fround(Math.sin(radians)),c=Math.fround(Math.cos(radians));
  return [c,s,-s,c,0,0];
}
