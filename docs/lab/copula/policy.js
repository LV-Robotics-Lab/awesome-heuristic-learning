// Adapted from Copula Lab, experiments/letters/src/policy.js, MIT (LICENSE.txt).
// Restore the three published Python cube branches and Python's modulo, rank
// and retract semantics. A yield always follows the operation it describes.
import {invoke,nested} from '../calls.js';
const {PI,sin,cos,atan2,asin,acos,hypot,min}=Math;
function mod(a,b){const r=a%b;return r<0?r+b:r}
const wrap=x=>mod(x+PI,2*PI)-PI;
export function ik([X,Y,Z,A],x,y,z,yaw=0,h=false,reach=.214){
  x-=X;y-=Y;
  const a=atan2(y,x)-asin(.0014165/hypot(x,y));
  const r=hypot(x,y)*cos(a-atan2(y,x))-reach*h;
  const w=z-Z-.123+reach*(1-h),b=.285031,c=.251714;
  const t=acos(min(1,(r*r+w*w-b*b-c*c)/(2*b*c)));
  const u=PI-.10095-atan2(w,r)-atan2(c*sin(t),b+c*cos(t));
  const v=t-PI+.27567;
  const roll=wrap(a-yaw+(X<0&&A<0?PI:0));
  return [wrap(a-A),u,v,0,PI/2*(1-h)-u-v+.08725,h?yaw:roll];
}
const P=[9,9,9,10,26,26],D=[.22,.28,.16,.03,.10,.045],F=[.0625,.0625,.0625,.125,.15,.15];
export const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const solve=(...args)=>invoke('ik',()=>ik(...args));
const pt=(x,y,z)=>[x,y,z].map(v=>(1000*v).toFixed(2)).join('  ')+' mm';
const command=(phase,n,f)=>phase+' · '+2*n+' ms · '+(f*1000).toFixed(1)+' mm';
const choose=(a,b)=>a.score[0]-b.score[0]||a.score[1]-b.score[1]||a.score[2]-b.score[2];

export class Policy {
  constructor({name,bases,goals,revision},lines){
    this.line=lines;
    this.revision=revision;
    this.task=name[0];
    this.b=bases;this.g=goals;
    this.queue=[];
    this.n=0;this.i=-1;this.phase='ready';
    this.q=bases.map((m,i)=>m[3]<0?ik(m,m[0]+(i?.18:-.18),-.052,.134):
      ik(m,m[0]+.5*(1-2*i),0,.205,0,true,.219));
    if(this.task==='a')this.q=[ik(bases[0],-.15,-.09,.12),ik(bases[1],.18,.225,.12)];
    if(this.task==='m')this.q=Array.from({length:2},()=>ik(bases[0],-.31,0,.12));
    this.home=this.q.map(a=>a.slice());
    this.f=[.035,.035];
  }

  blocked(p,i){
    return p.some((x,k)=>k!==i&&dist(x,this.g[i])<.075);
  }

  *plan(p,M){
    const s=this,L=s.line;
    const go=(phase,n,q,f=.035)=>invoke('go',()=>{
      s.queue.push([phase,n,q,f]);
      return {line:L[phase],value:command(phase,n,f)};
    });
    if(s.task==='r'){
      s.arm=-1;s.i=0;
      const fixed=s.revision==='fixed';
      let [x,y,z]=fixed?[0,0,.17]:p[0];
      yield {line:L.position,value:pt(x,y,z)};
      const pair=(t=0,dx=[-.016,.021])=>invoke('pair',()=>s.b.map((b,i)=>solve(b,x+dx[i],y,z,-t*i,true,.219)));
      if(!fixed)yield go('align',180,pair(0,[-.1,.1]));
      yield go('approach',280,pair());
      yield go('grasp',160,pair(),0);
      if(s.revision==='center'){
        [x,y,z]=Array.from(p[0],(a,i)=>(a+s.g[0][i])/2);
        yield {line:L.midpoint,value:pt(x,y,z)};
        yield go('center',220,pair(),0);
      }
      yield go('turn',fixed?600:680,pair(1.61),0);
      yield go('release',190,pair(1.61));
      if(fixed){
        const q=s.home.map(a=>a.slice());
        const mid=solve(s.b[0],-.1,0,.17,0,true,.219).slice(1,5);
        for(const arm of q)arm.splice(1,4,...mid);
        q[1][5]=-1.61;
        yield {line:L.home,value:q[1].map(v=>v.toFixed(3)).join(' ')+' rad'};
        yield go('retract',240,q);
      }else yield go('retract',240,pair(1.61,[-.1,.1]));
      yield go('return',300,s.home);
      return;
    }

    let i=s.i;
    if(s.task==='j'){
      const todo=s.g.map((_,k)=>k).filter(k=>dist(p[k],s.g[k])>.006||M[k][0]<.998);
      yield {line:L.todo,value:'['+todo.join(', ')+']'};
      const rank=k=>[+invoke('Policy.blocked',()=>s.blocked(p,k)),+(k===s.i&&s.phase!=='recover'),
        p.filter(x=>dist(x,p[k])<.071).length];
      const order=todo.map(k=>({k,score:invoke('rank',()=>rank(k))})).sort(choose);
      i=order[0]?.k??-1;
      yield {line:L.rank,value:i===-1?'−1':i+' · '+order[0].score.join(' ')};
    }else{
      i++;
      yield {line:L.next,value:'i = '+i};
    }
    if(i<0)return;
    s.i=i;s.src=p[i].slice();
    let [x,y,z]=s.src,a=atan2(M[i][3],M[i][0]);
    const j=s.arm=+(x>0),b=s.b[j];
    const pen=s.task==='m',bud=s.task==='a',side=pen||bud;
    let [X,Y,Z]=s.g[i],A=0,width=bud?.0107:.035;
    yield {line:L.pickup,value:(j?'R':'L')+' · '+pt(x,y,z)+' · '+a.toFixed(3)+' rad'};
    if(pen){
      x+=.025*cos(a);y+=.025*sin(a);z+=.005;
      yield {line:L.grip,value:pt(x,y,z)};
    }else if(bud){
      z+=.007;
      yield {line:L.grip,value:pt(x,y,z)};
    }else{
      const [u,v,t]=s.g[i].slice(3);
      x+=u*cos(a)-v*sin(a);y+=u*sin(a)+v*cos(a);
      X+=u;Y+=v;z+=.010;Z+=.010;
      A=mod(t,PI);
      if(j&&A)A-=PI;
      a+=A;width=.011;
      yield {line:L.grip,value:pt(x,y,z)+' · '+a.toFixed(3)+' rad'};
    }
    const pick=dz=>invoke('pick',()=>solve(b,x,y,z+dz,a));
    const drop=dz=>invoke('drop',()=>solve(b,X,Y,Z+dz+.025*pen,A,side,.214+.005*pen+.0077*bud));
    s.above=pick(.084);
    yield go('approach',350,s.above,width);
    yield go('lower',185,pick(0),width);
    yield go('grasp',225,pick(0),0);
    yield go('lift',235,pick(pen?.106:.084),0);
    // This closure runs after the lift and reads positions again at that time.
    s.finish=function*(positions){
      if(s.task==='j'){
        const blocked=invoke('Policy.blocked',()=>s.blocked(positions,i));
        if(blocked)X+=.28*(2*j-1)-s.g[i][0];
        yield {line:L.blocked,value:String(blocked)+' · '+pt(X,Y,Z)};
      }
      yield go('transfer',side?580:370,drop(side?.134:.084),0);
      if(bud)yield go('align',210,drop(.039),0);
      yield go('place',225,drop(.002),0);
      yield go('release',215,drop(.002),width);
      yield go('retract',200,drop(pen?.15:.084),width);
      yield go('return',310,s.home[j]);
    };
  }

  *step(q,v,p,M){
    const s=this,L=s.line;
    if(s.task==='j'&&['approach','lower','grasp'].includes(s.phase)){
      const displacement=dist(p[s.i],s.src);
      yield {line:L.check,value:(displacement*1000).toFixed(2)+' mm'+(displacement>.013?' > ':' ≤ ')+'13 mm'};
      if(displacement>.013){
        s.queue=[['recover',350,s.home[s.arm],.035]];
        if(s.phase!=='approach')s.queue.unshift(['recover',200,s.above,.035]);
        s.n=0;
        yield {line:L.recover,value:s.queue.map(v=>v[1]).join(' + ')};
      }
    }
    if(!s.queue.length&&s.phase==='lift')yield* nested('finish',s.finish(p));
    if(!s.queue.length&&(s.i+1<s.g.length||s.task==='j'))yield* nested('Policy.plan',s.plan(p,M));
    const old=s.q.slice();
    if(s.queue.length){
      const [phase,n,d,f]=s.queue[0];
      if(!s.n){s.start=old;s.n=n}
      s.phase=phase;
      const r=--s.n/n;
      yield {line:L.ratio,value:phase+' · '+s.n+' / '+n};
      for(let j=0;j<2;j++)if(s.arm<0||s.arm===j){
        const target=s.arm<0?d[j]:d;
        s.q[j]=target.map((a,k)=>a+(s.start[j][k]-a)*r*r*(3-2*r));
        s.f[j]=f;
      }
      if(!s.n)s.queue.shift();
      yield {line:L.smooth,value:phase+' · '+(f*1000).toFixed(1)+' mm'};
    }else{
      s.phase='done';
      yield {line:L.done,value:s.phase};
    }
    const u=s.q.map((arm,j)=>arm.map((a,k)=>(a-old[j][k])*500));
    const j=+(s.arm===1);
    yield {line:L.velocity,value:u[j].map(a=>a.toFixed(3)).join(' ')+' rad/s'};
    const ctrl=[];
    for(let j=0;j<2;j++){
      s.q[j].forEach((a,k)=>ctrl.push(a+P[k]*(a-q[8*j+k])+D[k]*(u[j][k]-v[8*j+k])+F[k]*u[j][k]));
      ctrl.push(s.f[j]);
    }
    yield {line:L.command,value:ctrl.map(a=>a.toFixed(4)).join(' ')};
    return ctrl;
  }
}
