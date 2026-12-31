// This is a display-only classification in the selected strip's coordinates.
// The policy already computed n and r. They can be checked against every dot.
export function project(cloud,offer){
  const {center,ends,axis,offset,height}=offer,[a,b]=axis;
  const xy=new Float64Array(cloud.length/3*2),regions=new Uint8Array(cloud.length/3);
  const support=[0,0],r=ends.map(e=>Math.hypot(e,offset));
  let extent=20;
  for(let i=0,j=0;i<cloud.length;i+=3,j++){
    const x=1000*cloud[i]-center[0],y=1000*cloud[i+1]-center[1];
    const u=a*x+b*y,v=-b*x+a*y;
    xy[2*j]=u;xy[2*j+1]=v;
    extent=Math.max(extent,Math.abs(u),Math.abs(v));
    if(cloud[i+2]<=.68*height||Math.abs(v-offset)>=15)continue;
    regions[j]=1;
    if(Math.abs(v-offset)>=10)continue;
    for(let side=0;side<2;side++)if(Math.abs(u-ends[side])<3){
      support[side]++;regions[j]|=2<<side;
    }
  }
  return {xy,regions,support,r,extent};
}
