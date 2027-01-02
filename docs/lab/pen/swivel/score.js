// Match the local pair4 comparison in work/hxfull.py. All distances are mm.
const tau=2*Math.PI;
const angle=(x,y)=>Math.atan2(y,x);
function append(a,b,prev){
  let delta=(a-b)/tau;
  if(delta>.5)delta--;
  if(delta<-.5)delta++;
  return prev+delta;
}
function minChange(series,n,sign){
  let min=Infinity;
  for(let i=n;i<series.length;i++)min=Math.min(min,(series[i]-series[i-n])*sign);
  return min;
}
function p95(values){
  values.sort((a,b)=>a-b);
  const j=.95*(values.length-1),k=Math.floor(j);
  return values[k]+(j-k)*(values[Math.ceil(j)]-values[k]);
}

export function track(){
  const shaft=[],ends=[[],[]],tilt=[],drift=[];
  let radius=Infinity,prior,areas=0,net=0,last;
  function sample(q,v,k){
    const [x,y,z]=v,heading=angle(x,y);
    if(prior){
      areas+=prior[0]*y-prior[1]*x;
      net=append(heading,last,net);
    }
    prior=v;last=heading;
    const elevation=Math.asin(Math.min(1,Math.abs(z)))*360/tau;
    if(k>=400){
      // The ends orbit the fixed palm point (-100,-5) after second two.
      const dx=1000*q[22]+100,dy=1000*q[23]+5;
      tilt.push(elevation);
      drift.push(Math.hypot(dx,dy));
      shaft.push(net);
      for(let j=0;j<2;j++){
        const path=ends[j],s=j?115:-115,px=dx+s*x,py=dy+s*y,a=angle(px,py);
        radius=Math.min(radius,Math.hypot(px,py));
        path.push(path.length?append(a,path.angle,path.at(-1)):0);
        path.angle=a;
      }
    }
    return {net,effective:Math.abs(areas/tau),tilt:elevation};
  }
  function finish({touch,floor,warning,step}){
    const effective=Math.abs(areas/tau);
    const passed=!!touch&&!floor&&!warning&&step===12000&&effective>=10;
    const result={passed,horizontal:false,seconds:step*.005,effective,net};
    if(step<12000)return result;
    const sign=Math.sign(net);
    const m={tilt95:p95(tilt),tiltMax:tilt.at(-1),drift95:p95(drift),
      moving5:minChange(shaft,1000,sign),moving2:minChange(shaft,400,sign),
      endTurns:Math.min(...ends.map(p=>p.at(-1)*sign)),end5:Math.min(...ends.map(p=>minChange(p,1000,sign))),radius};
    result.horizontal=passed&&m.tilt95<=25&&m.tiltMax<=40&&m.drift95<=46&&m.moving5>=.55&&
      m.moving2>.04&&m.endTurns>=10&&m.end5>=.45&&m.radius>=45;
    return {...result,...m};
  }
  return {sample,finish};
}
