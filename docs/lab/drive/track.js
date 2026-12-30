// Gymnasium CarRacing-v3. Procedural centerline and road sensors.
// See NOTICE.md, ../classic/Gymnasium-LICENSE.txt and ../ant/NumPy-LICENSE.txt.
import {pcg} from '../air-hockey/random.js';
const {PI,sin,cos,atan2,abs,min,sign,sqrt}=Math;
const TAU=2*PI, WIDTH=40/6, CURB=8/6, STEP=3.5, TURN=.31;

function circuit(draw){
  // The first and last targets are fixed but still consume both draws.
  const targets=Array.from({length:12},(_,i)=>{
    const da=draw(0,TAU/12),r=draw(50,150);
    const fixed=!i||i===11;
    const theta=TAU*i/12+(fixed?0:da),d=fixed?225:r;
    return [theta,d*cos(theta),d*sin(theta)];
  });
  const path=[];
  let x=225,y=0,beta=0,idx=0,negative=false,laps=0;
  for(let i=0;i<2500;i++){
    let a=atan2(y,x);
    if(negative&&a>0){laps++;negative=false}
    if(a<0){negative=true;a+=TAU}
    while(a>targets[idx][0]){
      idx=(idx+1)%12;
      if(!idx)a-=TAU;
    }
    const [,u,v]=targets[idx],cx=cos(beta),sy=sin(beta);
    const lateral=6*(cx*(u-x)+sy*(v-y));
    while(beta-a>1.5*PI)beta-=TAU;
    while(beta-a< -1.5*PI)beta+=TAU;
    const old=beta;
    if(abs(lateral)>.3)beta-=sign(lateral)*min(TURN,abs(lateral*.001));
    x-=sy*STEP;y+=cx*STEP;
    path.push([a,.5*old+.5*beta,x,y]);
    if(laps>4)break;
  }
  const seam=-TAU/24;
  let top;
  for(let j=path.length-1;j>0;j--){
    if(path[j][0]<=seam||path[j-1][0]>seam)continue;
    if(top===undefined){top=j;continue}
    const track=path.slice(j,top-1);
    const [,b,x0,y0]=track[0],[,,x1,y1]=track.at(-1);
    const joinX=cos(b)*(x0-x1),joinY=sin(b)*(y0-y1);
    return sqrt(joinX*joinX+joinY*joinY)<=STEP?track:null;
  }
  return null;
}

function lateral([,a,x,y],width){
  return [x+width*cos(a),y+width*sin(a)];
}

export function layout(seed){
  const draw=pcg(seed);
  let path,tries=0;
  do{
    if(++tries>64)throw Error('Track generation failed');
    path=circuit(draw);
  }while(!path);
  const n=path.length;
  if(n>600)throw RangeError('Sensor capacity exceeded');
  const turns=path.map(([,b],i)=>b-path.at(i-1)[1]);
  const painted=turns.map((_,i)=>{
    let score=0;
    for(let j=0;j<4;j++){
      const turn=turns.at(i-j);
      if(abs(turn)>TURN*.2)score+=sign(turn);
    }
    return abs(score)===4;
  });
  for(let i=0;i<n;i++)if(painted[i])
    for(let j=1;j<4;j++)painted[(i-j+n)%n]=true;
  const tiles=path.map((a,i)=>{
    const b=path.at(i-1),side=sign(-turns[i]);
    const pavement=[lateral(a,-WIDTH),lateral(a,WIDTH),lateral(b,WIDTH),lateral(b,-WIDTH)];
    const border=painted[i]?[lateral(a,side*WIDTH),lateral(a,side*(WIDTH+CURB)),
      lateral(b,side*(WIDTH+CURB)),lateral(b,side*WIDTH)]:null;
    return {pavement,border};
  });
  const [,yaw,x,y]=path[0];
  return {seed,path,n,tries,x,y,yaw,tiles};
}
