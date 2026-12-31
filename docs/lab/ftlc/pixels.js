// Orthogonal rotations of pixel centers. For either supported pivot, the
// author's inverse bilinear sampler maps exactly to integer source locations
// at every requested quarter-turn. Outside pixels contribute zero.
export function rotate(input,degrees,pivot=13.5){
  if(input.length!==784||![0,90,180,270].includes(degrees)||![13.5,14].includes(pivot))throw Error('Quarter-turn input');
  if(!degrees)return {pixels:input,clipped:false};
  const pixels=new Uint8Array(784),twice=2*pivot;
  let clipped=false;
  for(let i=0;i<784;i++){
    const x=i%28,y=i/28|0;
    const u=degrees===90?twice-y:degrees===180?twice-x:y;
    const v=degrees===90?x:degrees===180?twice-y:twice-x;
    if(u>=28||v>=28)clipped||=input[i]!==0;
    else pixels[u+28*v]=input[i];
  }
  return {pixels,clipped};
}
