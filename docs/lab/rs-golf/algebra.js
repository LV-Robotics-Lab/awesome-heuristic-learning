// robosuite 1.5.2 transform_utils.py. Positions and joint states are doubles.
// quat2mat casts its operands to float32 before using the outer product.
const f=Math.fround;
export function rotation([x,y,z,w],single=false){
  x=f(x);y=f(y);z=f(z);w=f(w);
  // Four-element float32 BLAS reduction used by native Numba on this arm64 build.
  const n=f(f(f(w*w)+f(y*y))+f(f(x*x)+f(z*z)));
  if(n<Number.EPSILON)return [1,0,0,0,1,0,0,0,1];
  const k=Math.sqrt(2/n);
  x=f(x*k);y=f(y*k);z=f(z*k);w=f(w*k);
  const a=f(x*x),b=f(y*y),c=f(z*z),d=f(x*y),e=f(x*z),g=f(y*z),
        u=f(w*x),v=f(w*y),s=f(w*z);
  const M=[1-b-c,f(d-s),f(e+v),f(d+s),1-a-c,f(g-u),f(e-v),f(g+u),1-a-b];
  return single?M.map(f):M;
}

export function rotateDelta(delta,R){
  const len=Math.sqrt(delta[0]**2+delta[1]**2+delta[2]**2);
  if(!len)return R.slice();
  const s=Math.sin(len/2),q=delta.map(x=>x/len*s);
  const a=rotation([q[0],q[1],q[2],Math.cos(len/2)]);
  const b=new Float64Array(9);
  for(let i=0;i<9;i+=3)for(let j=0;j<3;j++)
    b[i+j]=a[i]*R[j]+a[i+1]*R[3+j]+a[i+2]*R[6+j];
  return b;
}

// Symmetric eigensolver for the 4x4 pose matrix and near singular OSC
// projections. Store orthonormal vectors by column. No tuned robot thresholds.
export function diagonalize(m,v,n){
  v.fill(0);
  for(let i=0;i<n;i++)v[n*i+i]=1;
  for(let sweep=0;sweep<32;sweep++){
    let rotations=0;
    for(let r=0;r<n-1;r++)for(let c=r+1;c<n;c++){
      const a=m[n*r+r],b=m[n*r+c],d=m[n*c+c];
      if(Math.abs(b)<=Number.EPSILON*Math.max(Math.abs(a),Math.abs(d)))continue;
      const tau=(d-a)/(2*b);
      const t=(tau>=0?1:-1)/(Math.abs(tau)+Math.sqrt(1+tau*tau));
      const cs=1/Math.sqrt(1+t*t),sn=t*cs;
      for(let j=0;j<n;j++){
        if(j!==r&&j!==c){
          const x=m[n*j+r],y=m[n*j+c];
          m[n*j+r]=m[n*r+j]=cs*x-sn*y;
          m[n*j+c]=m[n*c+j]=sn*x+cs*y;
        }
        const x=v[n*j+r],y=v[n*j+c];
        v[n*j+r]=cs*x-sn*y;
        v[n*j+c]=sn*x+cs*y;
      }
      m[n*r+r]=a-t*b;m[n*c+c]=d+t*b;
      m[n*r+c]=m[n*c+r]=0;rotations++;
    }
    if(!rotations)return;
  }
  throw Error('Panda eigensolver did not converge');
}

// The order matters. The relative sensor reads the cached previous object
// pose before the world sensor overwrites it. On reset the cache is empty.
export function relative(hand,last){
  if(!last)return [0,0,0,0,0,0,0];
  const G=rotation(hand.slice(3,7),true),O=rotation(last.slice(3,7),true);
  const p=[],R=[];
  for(let i=0;i<3;i++){
    let a=0,b=0;
    for(let k=0;k<3;k++){
      a+=G[3*k+i]*f(last[k]);
      b+=G[3*k+i]*f(hand[k]);
    }
    p.push(a-b);
    for(let j=0;j<3;j++)
      R.push(f(G[i]*O[j]+G[3+i]*O[3+j]+G[6+i]*O[6+j]));
  }
  const [a,b,c,d,e,g,h,k,l]=R;
  const K=new Float64Array([
    f(a-e)-l,b+d,c+h,k-g,
    b+d,f(e-a)-l,g+k,c-h,
    c+h,g+k,f(l-a)-e,d-b,
    k-g,c-h,d-b,f(a+e)+l
  ]).map(x=>f(f(x)/3));
  const V=new Float64Array(16);
  diagonalize(K,V,4);
  let i=0;
  for(let j=1;j<4;j++)if(K[j*5]>K[i*5])i=j;
  const s=V[12+i]<0?-1:1;
  for(let j=0;j<4;j++)p.push(f(s*V[4*j+i]));
  return p;
}
