// Partitionable Threefry2x32, JAX's float32 uniform sampler and normal inverse CDF.
// The simulator supplies only the key remaining AFTER reset. No future samples
// or actions are stored in the site. See NOTICE.md for algorithm references.
const f=Math.fround,rot=[13,15,26,6,17,29,16,24];
function counter(a,b,n,out){
  const k=[a,b,a^b^0x1bd11bda];
  let x=a|0,y=(n+b)|0;
  for(let i=0;i<5;i++){
    for(let j=0;j<4;j++){
      const r=rot[(i%2)*4+j];
      x=(x+y)|0;y=(y<<r|y>>>(32-r))^x;
    }
    x=(x+k[(i+1)%3])|0;y=(y+k[(i+2)%3]+i+1)|0;
  }
  out[0]=x;out[1]=y;
  return ((x^y)>>>9)*2**-23;
}
// Piecewise approximation of erf inverse, following M. Giles (2010).
const near=[2.81022636e-8,3.43273939e-7,-3.5233877e-6,-4.39150654e-6,0.00021858087,
  -0.00125372503,-0.00417768164,0.246640727,1.50140941].map(f);
const far=[-0.000200214257,0.000100950558,0.00134934322,-0.00367342844,0.00573950773,
  -0.0076224613,0.00943887047,1.00167406,2.83297682].map(f);
function normal(v){
  const x=f(v*2+f(-1+2**-24)),u=-f(Math.log1p(-f(x*x)));
  const set=u<5?near:far,w=u<5?f(u-2.5):f(f(Math.sqrt(u))-3);
  let p=set[0];
  for(let i=1;i<9;i++)p=f(p*w+set[i]);
  return f(f(p*x)*f(Math.SQRT2));
}
export function disturbances(key){
  const next=Uint32Array.from(key),sample=new Uint32Array(2),tmp=new Uint32Array(2);
  function split(){
    const a=next[0],b=next[1];
    counter(a,b,0,next);counter(a,b,1,sample);
  }
  const uniform=i=>counter(sample[0],sample[1],i,tmp);
  function action(command,applied){
    split();
    for(let i=0;i<4;i++)applied[i]=command[i]+normal(uniform(i))*f(.001);
  }
  function force(out){
    split();
    for(let i=0;i<3;i++)out[i]=uniform(i)*f(.2)-f(.1);
  }
  return {action,force};
}
