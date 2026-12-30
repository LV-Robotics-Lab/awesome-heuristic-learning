// LSY checks for overlap once per 50 Hz decision. It ends the flight on
// contact. There are no impulses between the airframe, gates and poles.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const difference=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const local=(u,xyz)=>[dot(u[0],xyz),dot(u[1],xyz),dot(u[2],xyz)];
const body=[.07,.07,.02],rim=[.01,.36,.08],side=[.01,.08,.36],stand=[.05,.05,.5];
const solids=[
  [0,0,-.86,stand],[0,0,.28,rim],[0,0,-.28,rim],[0,.28,0,side],[0,-.28,0,side]
];
function axes([x,y,z,w]){
  const a=2/(x*x+y*y+z*z+w*w);
  return [
    [1-a*(y*y+z*z),a*(x*y+w*z),a*(x*z-w*y)],
    [a*(x*y-w*z),1-a*(x*x+z*z),a*(y*z+w*x)],
    [a*(x*z+w*y),a*(y*z-w*x),1-a*(x*x+y*y)]
  ];
}
function extent(axis,frame,size){
  return Math.abs(dot(axis,frame[0]))*size[0]+Math.abs(dot(axis,frame[1]))*size[1]+Math.abs(dot(axis,frame[2]))*size[2];
}
// Separating axes of two oriented cuboids, tested in the gate frame.
function overlaps(p,dirs,center){
  const d=difference(p,center),half=center[3];
  for(let i=0;i<3;i++){
    if(Math.abs(d[i])>=half[i]+Math.abs(dirs[0][i])*.07+Math.abs(dirs[1][i])*.07+Math.abs(dirs[2][i])*.02)return false;
    const u=dirs[i];
    if(Math.abs(dot(u,d))>=body[i]+Math.abs(u[0])*half[0]+Math.abs(u[1])*half[1]+Math.abs(u[2])*half[2])return false;
  }
  for(const u of dirs)for(const v of basis){
    const n=cross(u,v);
    if(dot(n,n)>1e-19&&Math.abs(dot(n,d))>=extent(n,dirs,body)+Math.abs(n[0])*half[0]+Math.abs(n[1])*half[1]+Math.abs(n[2])*half[2])return false;
  }
  return true;
}
const basis=[[1,0,0],[0,1,0],[0,0,1]];
// Minimum squared distance between the obstacle centre line and the body.
// Distance to an axis-aligned box is piecewise quadratic in the segment t.
function touchesPole(offset,dirs){
  const p=local(dirs,offset),v=dirs.map(u=>-u[2]),ends=[0,1.60];
  for(let i=0;i<3;i++)if(v[i])for(const x of [-body[i],body[i]]){
    const t=(x-p[i])/v[i];
    if(t>0&&t<1.60)ends.push(t);
  }
  ends.sort((a,b)=>a-b);
  for(let k=1;k<ends.length;k++){
    const a=ends[k-1],b=ends[k],mid=(a+b)*.5;
    let vv=0,vd=0,dd=0;
    for(let i=0;i<3;i++){
      const r=p[i]+v[i]*mid;
      if(Math.abs(r)<=body[i])continue;
      const d=p[i]-Math.sign(r)*body[i];
      vv+=v[i]*v[i];vd+=v[i]*d;dd+=d*d;
    }
    const t=vv?Math.max(a,Math.min(-vd/vv,b)):a;
    if((vv*t+2*vd)*t+dd<.015*.015)return true;
  }
  return false;
}
export function circuit(start){
  const gates=[],poles=[];
  for(let i=0;i<4;i++){
    gates.push({xyz:start.gates.slice(3*i,3*i+3),frame:axes(start.rotations.slice(4*i,4*i+4))});
    poles.push(start.poles.slice(3*i,3*i+3));
  }
  function contact(pos,q){
    const dirs=axes(q);
    for(let i=0;i<4;i++){
      const delta=difference(poles[i],pos);
      if(delta[0]**2+delta[1]**2<.014&&touchesPole(delta,dirs))return 'pole '+(i+1);
      const {xyz,frame}=gates[i],p=local(frame,difference(pos,xyz));
      if(Math.abs(p[0])>.16||Math.abs(p[1])>.47||p[2]>.47||p[2]<-1.47)continue;
      const orient=dirs.map(u=>local(frame,u));
      for(const box of solids)if(overlaps(p,orient,box))return 'gate '+(i+1);
    }
    return '';
  }
  function crossing(index,prev,pos){
    const {xyz,frame}=gates[index],a=local(frame,difference(prev,xyz)),b=local(frame,difference(pos,xyz));
    if(!(a[0]<0&&b[0]>0))return null;
    const t=-a[0]/(b[0]-a[0]);
    const y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
    return {gate:index,y,z,pass:Math.max(Math.abs(y),Math.abs(z))<.225,
            inner:Math.max(Math.abs(y),Math.abs(z))<=.20};
  }
  return {contact,crossing};
}
