// Evaluation lives on the viewer side. Neither reference ink nor group
// information is passed to the completion worker.
export const fractions=[25,50,75];
export function prefix(record,cut,task='ink'){
  const [,drawing,stops,bounds]=record;
  if(task==='next')return drawing.slice(0,bounds[cut]);
  const [full,count,...last]=stops[cut],input=drawing.slice(0,full);
  if(count)input.push([...drawing[full].slice(0,count),last]);
  return input;
}
const round=n=>Number(n.toFixed(2))||0;
export const quantize=lines=>lines.map(s=>s.map(([x,y])=>[round(x),round(y)]));
function grid(lines){
  const result=[],weights=[];
  for(const s of lines){
    const d=[0];
    for(let i=1;i<s.length;i++)d.push(d[i-1]+Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]));
    const span=d.at(-1);
    let j=0,length=0;
    for(let i=0;i<24;i++){
      const at=span*i/23;
      while(span&&j+1<s.length&&d[j+1]<=at)j++;
      const [x,y]=s[j],k=s[j+1]&&span?(at-d[j])/(d[j+1]-d[j]):0;
      const a=Math.fround(k?x+k*(s[j+1][0]-x):x),b=Math.fround(k?y+k*(s[j+1][1]-y):y);
      if(i)length+=Math.hypot(a-result.at(-2),b-result.at(-1));
      result.push(a,b);
    }
    weights.push(length+1e-6);
  }
  return {points:result,weights};
}
function width({points}){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=0;i<points.length;i+=2){
    x0=Math.min(x0,points[i]);x1=Math.max(x1,points[i]);
    y0=Math.min(y0,points[i+1]);y1=Math.max(y1,points[i+1]);
  }
  return Math.max(x1-x0,y1-y0);
}
function mean(nearest,weights){
  let sum=0,total=0;
  for(let i=0;i<nearest.length;i++){
    const w=weights[Math.floor(i/24)];
    total+=w;sum+=w*Math.sqrt(nearest[i]);
  }
  return sum/total;
}
// Separately test a low-precision operand path for the large distance
// matrices. This CPU comparison does not identify the author's hardware.
const word=new Float32Array(1),bits=new Uint32Array(word.buffer);
function shorter(x){
  word[0]=x;
  bits[0]=(bits[0]+0x1000)&0xffffe000;
  return word[0];
}
function matrix(points){
  const rows=new Float32Array(points.length*1.5),r=Math.fround;
  for(let i=0,j=0;i<points.length;i+=2,j+=3){
    const x=points[i],y=points[i+1];
    rows[j]=shorter(x);rows[j+1]=shorter(y);
    rows[j+2]=shorter(r(r(x*x)+r(y*y)));
  }
  return rows;
}
function chamfer(a,b,reduced=false){
  const x=a.points,y=b.points;
  const dx=new Float64Array(x.length/2).fill(Infinity);
  const dy=new Float64Array(y.length/2).fill(Infinity);
  const left=reduced?matrix(x):null,right=reduced?matrix(y):null;
  for(let i=0;i<x.length;i+=2){
    for(let j=0;j<y.length;j+=2){
      let s;
      if(reduced){
        const p=1.5*i,q=1.5*j,r=Math.fround;
        const cross=r(-2*left[p]*right[q]-2*left[p+1]*right[q+1]);
        s=Math.max(0,r(r(cross+left[p+2])+right[q+2]));
      }else{
        const u=x[i]-y[j],v=x[i+1]-y[j+1];
        s=u*u+v*v;
      }
      if(s<dx[i/2])dx[i/2]=s;
      if(s<dy[j/2])dy[j/2]=s;
    }
  }
  return (mean(dx,a.weights)+mean(dy,b.weights))/2;
}
export function measure(record,cut,task,output,reduced=false){
  const human=grid(record[1]),size=width(human);
  const input=prefix(record,cut,task);
  const strokes=quantize(output);
  if(task==='ink')return chamfer(grid([...input,...strokes].slice(0,40)),human,reduced)/size;
  if(task==='next'){
    const target=record[1][record[3][cut]],prediction=strokes[0]||[input.at(-1).at(-1)];
    return chamfer(grid([prediction]),grid([target]))/size;
  }
  throw Error('Unknown split');
}
