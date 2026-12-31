// Copula Lab's facelets.js reading order. The signs specify which way
// a printed row runs when looking at that face from outside the cube.
export const faces='URFDLB';
export const palette={U:'#f4f6f5',R:'#ea3038',F:'#00af62',D:'#ffda1d',L:'#ff761e',B:'#1864e8'};
export const normals=[[0,0,1],[1,0,0],[0,-1,0],[0,0,-1],[-1,0,0],[0,1,0]];
const across=[[1,0,0],[0,1,0],[1,0,0],[1,0,0],[0,-1,0],[-1,0,0]];
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const stickers=normals.flatMap((normal,f)=>{
  const right=across[f],up=cross(normal,right);
  return Array.from({length:9},(_,k)=>({
    normal,right,up,site:normal.map((a,i)=>a+right[i]*(k%3-1)+up[i]*(1-Math.floor(k/3)))
  }));
});
