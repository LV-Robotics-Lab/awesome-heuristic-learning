// Numeric decisions only. The logged action is deliberately outside the input tuple.
export function observation(tape,i){
  const j=i*7;
  return {x:tape[j],y:tape[j+1],dx:tape[j+2]-128,dy:tape[j+3]-128,py:tape[j+4],vy:tape[j+5]-128};
}
const fmt=x=>+x.toFixed(2);
export function* trace(s,v,out){
  const {x,y,dx,dy,py,vy}=s;
  const send=(line,value)=>({line,value});
  if(x===0){out.action=1;yield send(0,'FIRE');return}
  yield send(0,`x ${x}   y ${y}   dx ${dx}   dy ${dy}`);
  const incoming=dx>0,near=incoming&&x>=196,follow=near&&v>=10;
  let target=v===1||x>(v===2?Infinity:v===3?100:150)?y:118;
  yield send(1,`y₀ = ${target}`);
  if(follow){
    if(v>=17&&v<=52){
      const extra=v>=40&&v<52;
      if(y<64&&(v<30||dy<0))target+=extra&&vy< -8?14:8;
      else if(y>190&&(v<30||dy>0))target-=extra&&vy>8?14:8;
    }
    out.close=true;
    yield send(2,'x ≥ 196   y → '+target);
  }else if(incoming){
    const shift=v<6?0:v===6||dy<=0?-8:0;
    const frames=Math.max(0,(v===1?190:188)-x)/Math.abs(dx);
    target=y+dy*frames+shift;out.projected=target;
    yield send(3,`Δt ${fmt(frames)}   y → ${fmt(target)}`);
    if(v>1){
      let reflections=0;
      while(target<42||target>208){
        target=target<42?84-target:416-target;
        reflections++;
      }
      out.bounces=reflections;
      yield send(4,`×${reflections}   y → ${fmt(target)}`);
    }
  }
  out.target=target;
  const tol=out.tol=v===1?3:v>=78&&incoming&&x>=204?(v>=81?0:1):v>=33&&near?2:4;
  yield send(5,'±'+tol);
  let lead=v<43?0:vy*(v>=45&&Math.abs(vy)>12?.75:.5);
  if(v>=56)lead=Math.max(-14,Math.min(14,lead));
  out.lead=lead;
  yield send(6,`${py} + ${fmt(lead)} → ${fmt(py+lead)}`);
  const d=out.gap=target-(py+lead);
  yield send(7,'Δy = '+fmt(d));
  const brake=out.brake=v>=39&&Math.abs(d)<=10&&((d<0&&vy< -4)||(d>0&&vy>4));
  if(brake){out.action=0;yield send(8,'NOOP');return}
  out.action=d< -tol?2:d>tol?3:0;
  yield send(9,['NOOP','FIRE','UP','DOWN'][out.action]);
}
export function decide(state,v){
  const result={};
  for(const event of trace(state,v,result)){/* collect the terminal action */}
  return result;
}
