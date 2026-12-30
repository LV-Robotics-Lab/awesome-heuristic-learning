// Direct numerical port of the nine world.py decoders by henry123-boy.
// See original/LICENSE. Fields are fetched verbatim, never eval'd. A variant's
// literals define the arithmetic contexts, curve decoder and colour network.
export const revision='634381d0dc3d430b50be6ea196e5d86e6b270e22';
export const upstream='https://github.com/henry123-boy/heuristic-code-field';
export const angleX=.6911112070083618;
export const pose13=[2.775505304336548,2.092459201812744,2.0416135787963867];
export const offset=[.656,1.168,.58],extent=[1.312,2.352,1.62],tinyOffset=[26,47.04,20.11];
const specs=[
  // budget, bytes, rank, foreground dB, latent sizes, coding, NN, smoothing, corrections.
  ['500B',496,19,14.135],
  ['5kB',4959,96,19.033,[40,144,100],[28361,17,85,5,51],[16,8,1301]],
  ['6kB',5988,96,19.449,[40,144,100],[28586,19,92,3,47],[25,71,10493],[-2,-1,-1],[[178,-23,4],[159,-326,1],[292,26,3]]],
  ['7kB',6920,96,20.500,[40,144,100],[28383,21,95,3,50],[14,111,9783],[-1,-2,3]],
  ['8kB',7697,96,20.931,[40,144,100],[28936,21,89,3,44],[39,73,11585],[-1,-2,3]],
  ['9kB',8950,96,21.119,[40,144,100],[28936,19,85,3,44],[39,61,13746],[0,1,4],[[163,-24,2],[159,-302,1],[53,-44,0]]],
  ['10kB',9926,128,22.038,[42,152,106],[40146,21,86,3,44],[33,106,11225],[-3,-4,-1]],
  ['20kB',19952,160,23.906,[64,230,160],[75185,25,87,3,44],[56,110,15532],[-2,-3,1],[[13,0,-14],[13,-1,-8],[14,2,-16]]],
  ['30kB',29879,160,25.268,[80,288,200],[94100,29,92,5,40],[83,81,22837],[-2,0,0],[[22,0,-25],[18,-1,-23],[19,3,-29]]]
];
export const ladder=specs.map(([id,bytes,rank,foreground,dims,coding,net,smoothing,correction])=>{
  const tiny=id==='500B',k=tiny?0:parseInt(id);
  const N=tiny?[52,94,64]:dims.map((n,i)=>n*(i?2:4)-2);
  return {id,bytes,rank,foreground,dims,coding,net,smoothing,correction,tiny,k,N,fp32:[5,6,9].includes(k)};
});
export const level=id=>ladder.find(s=>s.id===id);
export const fmt=x=>x.toLocaleString('en-US');
export function scores(csv){
  const [head,...rows]=csv.trim().split(/\r?\n/).map(l=>l.split(','));
  if(rows.length!==100||rows.some((r,i)=>Number(r[0])!==i||r.length!==10))throw Error('Wrong score matrix');
  return Object.fromEntries(ladder.map(m=>{
    const j=head.indexOf(m.id),views=rows.map(r=>Number(r[j]));
    if(!views.every(Number.isFinite))throw Error('Missing PSNR');
    return [m.id,{views,mean:views.reduce((s,v)=>s+v,0)/views.length}];
  }));
}

function arithmetic(s,m,curveEnd,hEnd,progress){
  let x=0n;
  for(let i=0;i<s.length;i+=7){
    const end=Math.min(i+7,s.length);
    let z=0,scale=1;
    for(let j=i;j<end;j++){z=z*95+s.charCodeAt(j)-32;scale*=95}
    x=x*BigInt(scale)+BigInt(z);
  }
  const [count,alphabet,other,step,zero]=m.coding;
  const b=new Int8Array(count),tables=[];
  let u=0,v=0;
  for(let i=0;i<count;i++){
    const a=i<curveEnd;
    const context=a?Math.abs(u)+(m.k>=20&&v!==u?16:0):
      64+(m.k===5?Math.floor((i%7)/3):m.k===6?0:
        m.k===10||m.k===20?Number(i>=hEnd):i<hEnd?Math.floor((i%7)/3):3);
    const n=a?alphabet:other;
    const table=tables[context]??={freq:new Int32Array(n).fill(1),total:n};
    const total=BigInt(table.total),q=x/total;
    let r=Number(x-q*total),j=0;
    while(r>=table.freq[j])r-=table.freq[j++];
    x=q*BigInt(table.freq[j])+BigInt(r);
    table.freq[j]+=step;
    table.total+=step;
    v=u;
    b[i]=u=a?(j-(alphabet>>1))*(u<0?-1:1):j-zero;
    if((i&4095)===0)progress(i/count);
  }
  return b;
}

// Values are laid out by knot, then by CP term, matching the transposed
// NumPy arrays. Keep the two-pass neighbour update simultaneous.
function curve(m,b,J,axis,start){
  const n=m.dims[axis],R=m.rank,k=m.k;
  let a=new Float64Array(n*R),out=new Float64Array(n*R);
  const scale=k===20?7:k===30?8:6;
  for(let t=0;t<R;t++)for(let i=0;i<n;i++){
    const val=b[start+t*n+i];
    a[i*R+t]=k===5?val*6/5:val/scale;
  }
  if(k!==5){
    const gain=m.smoothing[axis]/64;
    for(let repeat=0;repeat<2;repeat++){
      for(let j=0;j<a.length;j++){
        const p=a[j],l=a[(j-R+a.length)%a.length],r=a[(j+R)%a.length],d=Math.abs(r-l);
        out[j]=p+gain*((.5*(l+r)-p)*(1-Math.tanh(d))+.5*Math.tanh(2*p-l-r)*d);
      }
      [a,out]=[out,a];
    }
    for(let j=0;j<a.length;j++){
      const p=a[j],l=a[(j-R+a.length)%a.length],r=a[(j+R)%a.length];
      let f=p;
      if(k===6||k===9){
        const [o,h,g]=m.correction[axis];
        f+=g/100*Math.cos((o*Math.floor(j/R)+h)/100)*(r-l);
      }else if(k===7){
        const l2=a[(j-2*R+a.length)%a.length],r2=a[(j+2*R)%a.length],q=p/(1+4*p*p);
        let sum=0;
        for(let t=0;t<8;t++){
          const dot=p*J[t]+l*J[8+t]+r*J[16+t]+l2*J[24+t]+r2*J[32+t]+q*J[40+t];
          sum+=Math.tanh(dot/12)*J[48+axis*8+t];
        }
        f+=sum/396;
      }else if(k>=20){
        const [i,c,h]=m.correction[axis],dl=l-p,dr=r-p;
        f+=i/100*(dl/(1+6*dl**2)+dr/(1+6*dr**2));
        f+=c/100*(r-l)/(1+(r-l)**2);
        f+=h/100*p/(1+4*p*p);
      }
      out[j]=6*f;
    }
    a=out;
  }
  const samples=new Float64Array((m.N[axis]+1)*R);
  const round=m.fp32?Math.fround:z=>z;
  const even=R===96?86:R===128?112:136;
  for(let t=0;t<R;t++){
    let prev=0;
    for(let i=0;i<=(m.N[axis]>>1);i++){
      const mirror=!axis&&i<n;
      const q=axis?i:mirror?n-1-i:i-n;
      const value=a[q*R+t]*(mirror&&t>=even?-1:1);
      const at=i*2*R+t;
      samples[at]=round(value);
      if(i)samples[at-R]=round((value+prev)*.5);
      prev=value;
    }
  }
  const grad=new Float64Array(samples.length);
  for(let j=0;j<samples.length;j++){
    const l=j<R?j:j-R,r=j+R>=samples.length?j:j+R;
    grad[j]=round((samples[r]-samples[l])*(l===j||r===j?1:.5));
  }
  return {samples,grad};
}

export function decode(raw,id,progress=()=>{}){
  const m=level(id);
  if(!m||raw.length!==m.bytes)throw Error('Wrong field byte count');
  const delimiter=String.fromCharCode(m.k===20?34:39).repeat(3);
  const s=raw.slice(raw.indexOf(delimiter)+3,raw.lastIndexOf(delimiter));
  if(!s)throw Error('Empty field payload');
  if(m.tiny){
    const b=Int8Array.from(s,c=>c.charCodeAt(0)-32);
    if(b.length!==171)throw Error('Wrong logistic parameters');
    return {...m,b,p:b.subarray(0,57),s:b.subarray(57,114),c:b.subarray(114)};
  }
  const R=m.rank,[x,y,z]=m.dims,curveEnd=(x+y+z)*R,hEnd=curveEnd+R*7;
  const b=arithmetic(s,m,curveEnd,hEnd,progress);
  const H=b.subarray(curveEnd,hEnd);
  const J=b.subarray(hEnd,hEnd+(m.k===7?72:0)),w=b.subarray(hEnd+J.length);
  if(w.length!==25*(m.net[0]+1))throw Error('Wrong weight dimensions');
  const curves=[0,x*R,(x+y)*R].map((start,axis)=>curve(m,b,J,axis,start));
  return {...m,b,H,J,w,curves};
}
