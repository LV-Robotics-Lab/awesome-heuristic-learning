// One correction to atan2 for the inverse kinematics. Small angular errors
// can change float32 feedback after hundreds of mallet contacts. Compute the
// residual between the vector and the tentative ray using fixed point.
const one=1n<<144n;
const fixed=x=>BigInt(x*Number(one));
const halfTurn=31415926535897932384626433832795028841971693993751058n;
const quarter=halfTurn*one/(2n*10n**52n);

function ray(angle){
  const sector=Math.round(angle/(Math.PI*.5));
  const r=fixed(angle)-BigInt(sector)*quarter;
  const negSquare=-(r*r/one);
  let y=r,x=one,dy=y,dx=x;
  // Taylor series after reducing the magnitude to at most π/4.
  for(let n=2n;dx||dy;n+=2n){
    dx=dx*negSquare/(one*n*(n-1n));
    dy=dy*negSquare/(one*n*(n+1n));
    x+=dx;y+=dy;
  }
  return [[x,y],[-y,x],[-x,-y],[y,-x]][sector&3];
}

export function atan2(y,x){
  const a=Math.atan2(y,x);
  if(!x||!y)return a;
  const [c,s]=ray(a),u=fixed(x),v=fixed(y);
  const residual=(v*c-u*s)*one/(u*c+v*s);
  return Number(fixed(a)+residual)*2**-144;
}
