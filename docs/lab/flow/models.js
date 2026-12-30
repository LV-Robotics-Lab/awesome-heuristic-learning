// Independent numerical implementations of BEACON at 0a8a2387.
// Keep the source's arithmetic order in the face fluxes and in RK stages.
// No actions or post-reset states are loaded from the reference runs.
const N=200, g=9.81, dx=2.5/N;
const field=()=>new Float64Array(N+2);
export class Tank{
  constructor(initial){
    if(initial.length!==2*N)throw Error('Expected height and discharge at 200 cells');
    this.h=field();this.q=field();
    this.h.set(initial.subarray(0,N),1);this.q.set(initial.subarray(N),1);
    this.flux=field();this.wave=field();
    this.dh=field();this.dq=field();
    this.count=this.u=this.prev=this.score=this.reward=0;
    this.done=this.limit=false;
  }
  // BEACON returns 100 flow rates, sampled at even interior indices.
  observe(){
    return Float64Array.from({length:100},(_,i)=>this.q[2*i+1]);
  }
  command(u){
    if(this.done)throw Error('Tank already stopped');
    this.prev=this.u;this.u=u;
  }
  integrate(k){
    const {h,q,flux,wave,dh,dq}=this;
    const weight=Math.min(1,k/10);
    const forcing=5*((1-weight)*this.prev+weight*this.u);
    h[0]=h[1];h[N+1]=h[N];q[0]=q[N+1]=0;
    for(let j=0;j<=N+1;j++){
      flux[j]=q[j]*q[j]/h[j]+.5*g*(h[j]*h[j]);
      wave[j]=Math.abs(q[j]/h[j])+Math.sqrt(g*h[j]);
    }
    // Two adjacent cells share their Rusanov flux. Compute a face before
    // updating its left cell so none of the new values leak into this step.
    let leftH,leftQ;
    for(let j=0;j<=N;j++){
      const c=Math.max(wave[j],wave[j+1]);
      const rightH=.5*(q[j]+q[j+1])-.5*c*(h[j+1]-h[j]);
      const rightQ=.5*(flux[j]+flux[j+1])-.5*c*(q[j+1]-q[j]);
      if(j){
        const a=(rightH-leftH)/dx, b=(rightQ-leftQ)/dx+forcing;
        h[j]+=.0005*(-3*a+dh[j]);
        q[j]+=.0005*(-3*b+dq[j]);
        dh[j]=a;dq[j]=b;
      }
      leftH=rightH;leftQ=rightQ;
    }
  }
  finish(){
    let s=0;
    for(let j=1;j<=N;j++)s+=(this.h[j]-1)**2;
    this.limit=this.h.some(x=>x < -5||x>2);
    this.done=++this.count>=200||this.limit;
    // The upstream step() overwrites the preliminary blow-up penalty
    // with get_rwd(done). Reproduce the returned value, including on exit.
    this.reward=-Math.sqrt(s)*dx-.0005*Math.abs(5*this.u);
    this.score+=this.reward;
  }
  step(u){
    this.command(u);
    for(let k=0;k<50;k++)this.integrate(k);
    this.finish();
  }
  view(){
    return {h:this.h.slice(1,-1),q:this.q.slice(1,-1),u:this.u,
      count:this.count,total:this.score,limit:this.limit};
  }
}

// Low-storage fourth-order Runge–Kutta, five stages per substep.
const A=[0,-.417890474499852,-1.192151694642677,-1.697784692471528,-1.514183444257156];
const B=[.149659021999229,.379210312999627,.822955029386982,.699450455949122,.153057247968152];
const sigma=1/46.6-1/50,omega=.74,gap=1.1-omega,loss=omega*.023,lift=1/(omega*10);
export class Cylinder{
  constructor(){
    this.x=Float64Array.of(-.00385,-.00378,.00118,-.00131);
    this.rate=new Float64Array(4);
    this.rk=new Float64Array(4);
    this.count=this.t=this.score=this.reward=this.gain=this.angle=0;
    this.y=2*this.x[2];
  }
  command(amp,phase){
    this.gain=.5*(amp+1)*.3;
    this.angle=-Math.PI+.5*(phase+1)*(2*Math.PI);
    this.cos=Math.cos(this.angle);
    this.sin=Math.sin(this.angle);
    this.start=this.y;
  }
  integrate(){
    const {x,rk,rate,gain,cos,sin}=this;
    rk.set(x);
    for(let k=0;k<5;k++){
      const [a,b,c,d]=x;
      const power=a*a+b*b;
      rate[0]=sigma*(9.153*a-3.239*b)-(308.9*a+1025*b)*power+
        (.03492*c-.01472*d)+a*gain*cos-b*gain*sin;
      rate[1]=sigma*(9.153*b+3.239*a)-(308.9*b-1025*a)*power+
        (.03492*d+.01472*c)+a*gain*sin+b*gain*cos;
      rate[2]=-loss*c-gap*d+lift*a;
      rate[3]=-loss*d+gap*c+lift*b;
      for(let i=0;i<4;i++){
        rk[i]=A[k]*rk[i]+.1*rate[i];
        x[i]+=B[k]*rk[i];
      }
    }
    this.t+=.1;
    const ct=Math.cos(omega*this.t),st=Math.sin(omega*this.t);
    this.y=2*(x[2]*ct-x[3]*st);
    this.force=2*gain*cos*(x[0]*ct-x[1]*st)-2*gain*sin*(x[1]*ct+x[0]*st);
  }
  finish(){
    // BEACON divides the inter-action displacement change by dt=0.1.
    // Changing the denominator to 0.5 would change the score.
    this.reward=2*1.1*.023*((this.y-this.start)/.1)**2-50*(.5*this.force**2);
    this.score+=this.reward;
    this.count++;
  }
  step(...action){
    this.command(...action);
    for(let j=0;j<5;j++)this.integrate();
    this.finish();
  }
  view(){
    return {y:this.y,force:this.force??0,gain:this.gain,angle:this.angle,
      count:this.count,total:this.score,time:this.t};
  }
}
