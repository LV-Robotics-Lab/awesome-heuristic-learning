// Independent implementation of the released driving rule.
// No absolute position, road geometry or measured speed enters the policy.
import {invoke,nested} from '../calls.js';

const {min,max,abs}=Math;
const event=(key,value)=>({key,value});
const turn=(x,deadband)=>Number(x>deadband)-Number(x< -deadband);
const clamp=x=>max(-1,min(1,x));
const asphalt=g=>g>78&&g<138;

function segments(pixels){
  // Each sample represents an even x coordinate of the 96-column image.
  const bands=[];
  for(let i=0;i<48;){
    if(!asphalt(pixels[i])){i++;continue}
    const start=i++;
    while(i<48&&asphalt(pixels[i]))i++;
    if(i-start>=2)bands.push([2*start,2*i-2]);
  }
  return bands;
}
function follows([l,r],prev){
  if(!prev)return true;
  const centered=l-4<=prev.mid&&prev.mid<=r+4;
  const overlaps=l<=prev.right+2&&r>=prev.left-2;
  return centered||overlaps;
}
function prefer(bands,prev){
  const cost=([l,r])=>prev?abs(l+r-2*prev.mid):max(0,l-48,48-r);
  let pick=null,best=Infinity;
  for(const band of bands){
    const distance=cost(band);
    if(distance<best){pick=band;best=distance}
  }
  return pick;
}

function* trace(a){
  let prev=null;
  for(let j=0;j<19;j++){
    const row={y:65-3*j,index:j};
    a.rows.push(row);
    row.pixels=a.pixels.subarray(48*j,48*j+48); yield event('row',[row.y,row.pixels]);
    row.bands=invoke('segments',()=>segments(row.pixels)); yield event('bands',row.bands);
    row.near=row.bands.filter(p=>invoke('follows',()=>follows(p,prev))); yield event('near',row.near);
    row.choice=invoke('prefer',()=>prefer(row.near,prev)); yield event('choice',row.choice);
    if(!row.choice){
      const end=prev!==null; yield event('end',end);
      if(end)break;
      continue;
    }
    const [left,right]=row.choice;
    row.mid=(left+right)/2;a.path.push(row.mid); yield event('center',[row.y,row.mid]);
    prev={left,right,mid:row.mid};
    if(j&&!a.exit){
      a.exit=Number(right>91)-Number(left<3); yield event('edge',a.exit);
    }
  }
}

function* steer(a){
  const path=a.path,n=path.length;
  const [speed,old,heading,dir]=a.memory;
  const near=path[0]; yield event('anchor',near);
  const i=min(5,n-1),j=min(11,n-1); yield event('indices',[i,j]);
  const slope=i?(.55*(path[i]-near)/i+.45*(path[j]-near)/j)/3:0; yield event('slope',slope);
  a.heading=slope;
  const bend=path[n-1]-near; yield event('bend',bend);
  a.dir=a.exit||invoke('turn',()=>turn(bend,6))||invoke('turn',()=>turn(near-48,8))||dir; yield event('direction',a.dir);
  const error=1.2*(near-48)/(21+.28*speed); yield event('offset',error);
  const request=.95*slope+error+slope-heading+a.exit*max(0,14-n)*.045; yield event('turn',request);
  a.steer=invoke('clamp',()=>clamp(.82*request+.18*old)); yield event('steer',a.steer);
  const g=a.pixels[24];
  a.grass=g>150&&g<245; yield event('grass',[g,a.grass]);
  const curve=max(max(...path)-near,near-min(...path)); yield event('curve',curve);
  const plan=68.2-.83*curve-2.48*max(0,18-n)-.65*abs(near-48); yield event('cruise',plan);
  a.target=a.grass?26:max(26.5,plan); yield event('target',a.target);
  const excess=speed-a.target; yield event('excess',excess);
  a.brake=min(.9,.065*excess)*Number(excess>2); yield event('brake',a.brake);
  a.gas=Number(excess<-.5)*min(.88,.14-.065*excess)*max(.25,1-.58*abs(a.steer)); yield event('throttle',a.gas);
  a.decay=.995-.025*Number(a.grass)-.01*abs(a.steer)-.026*a.steer*a.steer; yield event('decay',a.decay);
}

function* recover(a){
  const [speed,,,dir]=a.memory;
  a.steer=.8*dir; yield event('search',a.steer);
  a.brake=speed>20 ? .75 : 0; yield event('caution',a.brake);
  a.gas=speed<17 ? .3 : 0; yield event('crawl',a.gas);
  a.decay=.96; yield event('fade',a.decay);
}

export function* policy(a,observation,t){
  const [speed,,heading,dir]=a.memory; yield event('memory',a.memory);
  a.heading=heading;a.dir=dir;
  const warming=t<32; yield event('warm',warming);
  if(warming){
    a.gas=t>14 ? .7 : 0; yield event('start',a.gas);
    a.steer=0;a.brake=0;a.decay=.995;
    a.heading=0;a.dir=1;
  }else{
    a.pixels=observation.slice(); yield event('read',[19,48]);
    yield* nested('trace',trace(a));
    const connected=a.path.length; yield event('length',connected);
    if(connected)yield* nested('steer',steer(a));
    else yield* nested('recover',recover(a));
  }
  const estimate=max(0,a.decay*speed+1.45*a.gas-4.27*a.brake); yield event('estimate',estimate);
  a.next=[estimate,a.steer,a.heading,a.dir]; yield event('save',a.next);
  a.control=[a.steer,a.gas,a.brake]; yield event('output',a.control);
  return a.control;
}

export function frame(memory,t){
  return {memory,t,rows:[],path:[],exit:0};
}
