// Straight-walk portion of experiment01/score.py and revision.py (see LICENSE).
// y is entirely produced by rollout. Do not use the case's archived verdict here.
export function assess(y,task){
  const n=y.length,last=y[n-1],long=task==='long',deg=180/Math.PI;
  const errors=new Set(),hard=new Set();
  const check=(ok,label)=>{if(!ok)errors.add(label)};
  const heading=[],side=[],counts=[],loaded=[0,0],slips=[0,0];
  let slip=0,peak=0,tilt=0;
  for(let i=0;i<n;i++){
    const row=y[i],[,lat,,w,x,r,z,lft,rgt]=row;
    const flags=row[15];
    ['limit','fall','support','solver','invalid'].forEach((k,b)=>{if(flags&(1<<b))hard.add(k)});
    for(let k=0;k<2;k++){
      if(row[7+k]>.2)slips[k]+=row[11+k];else loaded[k]=slips[k];
      slip=Math.max(slip,slips[k]-loaded[k]);
    }
    tilt=Math.max(tilt,Math.acos(Math.max(-1,Math.min(1,1-2*(x*x+r*r))))*deg);
    peak=Math.max(peak,Math.abs(lat));
    let yaw=Math.atan2(2*(w*z+x*r),1-2*(r*r+z*z));
    if(i){
      while(yaw-heading[i-1]>Math.PI)yaw-=2*Math.PI;
      while(yaw-heading[i-1]<-Math.PI)yaw+=2*Math.PI;
    }
    heading.push(yaw);
    const value=lft>1&&rgt<.2?1:rgt>1&&lft<.2?-1:0;
    counts.push(value);
    side.push(value&&counts[i-1]===value&&(!row[value===1?10:9]||!y[i-1][value===1?10:9])?value:0);
  }
  if(slip>.05)hard.add('slide');
  const j=long?last[95]:250;
  const valid=long?j>=0&&j<=6050&&n===j+100:n===350;
  check(valid,long?'distance':'truncated');
  let steps=0,brake=0,yaw95=null;
  if(valid){
    const f=heading[49],dx=k=>y[k][0]-y[49][0],dy=k=>y[k][1]-y[49][1];
    let reach=-1,prev=0,demand=0;
    for(let k=50;k<j;k++){
      if(reach<0&&dx(k)*Math.cos(f)+dy(k)*Math.sin(f)>=.03)reach=k-50;
      if(side[k]){
        if(prev&&side[k]!==prev)steps++;
        prev=side[k];
      }
      demand+=y[k][94];
    }
    check(reach>=0&&reach<75,'start');
    if(reach>=0&&!prev)hard.add('no_lift');
    const drift=(k,b)=>Math.hypot(y[k][0]-y[b][0],y[k][1]-y[b][1]);
    for(let k=j;k<n;k++)brake=Math.max(brake,drift(k,j-1));
    check(brake<=.05,'brake');
    for(let k=n-25;k<n;k++){
      check(y[k][7]>=.2&&y[k][8]>=.2,'both_feet');
      check(drift(k,n-26)<=.01,'settle');
    }
    check(steps>=(long?40:4),'steps');
    if(!long){
      check(dx(249)>=demand*.02*.4,'distance');
      check(Math.abs(dy(249))<=.12,'lateral');
      check(Math.abs((heading[249]-f)*deg)<=20,'heading');
    }
  }
  if(long){
    const a=heading.map(r=>Math.abs(r)*deg).sort((x,y)=>x-y);
    const p=.95*(n-1),i=Math.floor(p);
    yaw95=a[i]+(a[Math.ceil(p)]-a[i])*(p-i);
    check(peak<=.5,'lateral');
    check(yaw95<=10,'heading');
  }
  const success=!errors.size&&!hard.size;
  return {ticks:n,success,hard:[...hard].sort(),errors:[...errors].sort(),slip,peak,tilt,brake,steps,yaw95,
    advanced30:long?success&&peak<=.30:null,final_x:last[0],final_y:last[1]};
}
