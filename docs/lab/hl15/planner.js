// Port of Di Zhang's calibrated planning additions. The inputs are measured
// RGB features, commanded waypoints, and the same public mount dimensions.
import {invoke,nested} from '../calls.js';
import {plus,rotate} from '../myjepa/vision.js';

const {abs,asin,atan2,ceil,hypot,PI}=Math;
const limit=.002;
const tool=pair=>[[pair[0]*1000,pair[1]*1000],pair[3]];
const side=i=>i?'R':'L';
const names=map=>map.map(side).join(' ');
const angle=x=>Number.isFinite(x)?x.toFixed(5):String(x);
const compare=([s,a,b],[t,c,d])=>s-t||a-c||b-d;

export function wrist6(i,x,y,t){
  x-=(2*i-1)*114;
  y+=337;
  const d=hypot(x,y);
  return d<=1.4165?Infinity:atan2(y,x)-asin(1.4165/d)-PI/2-t;
}

export function margin(i,from,steps){
  let [[x,y],a]=from,min=3.14;
  for(const [[u,v],b] of steps){
    for(let k=0;k<=32;k++){
      const f=k/32;
      const q=invoke('wrist6',()=>wrist6(i,x+(u-x)*f,y+(v-y)*f,a+(b-a)*f));
      min=Math.min(min,3.14-abs(q));
    }
    x=u;y=v;a=b;
  }
  return min;
}

function candidates(i,p,q,r,t){
  const az=([x,y])=>atan2((2*i-1)*114-x,y+337);
  const ap=az(p),aq=az(q),list=[];
  for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
    if((u-v)%2)continue;
    const a=r+u*PI,b=t+v*PI;
    list.push([Math.max(abs(ap-a),abs(aq-b))+.02*abs(b-a),a,b]);
  }
  return list.sort(compare);
}

export function planner(state,report){
  function* select(i,start,home,p,q,r,t,mark){
    const list=invoke('candidates',()=>candidates(i,p,q,r,t));
    const test=([,a,b])=>invoke('feasible',()=>invoke('margin',()=>margin(i,start,[[p,a],[q,b],home])));
    const first=list[0],original=test(first);
    let pick=first,safe=original,checked=1;
    state.arm=side(i);state.before=state.margin=original;
    yield mark('margin',side(i)+' · 3 × 33 · '+angle(original)+' rad');
    if(!(original>limit)){
      const good=[];
      for(const option of list){
        const m=test(option);checked++;
        if(m>limit)good.push([option,m]);
      }
      if(good.length)[pick,safe]=good[0];
      else{
        const ranked=list.map(option=>[test(option),option[1],option[2]]).sort(compare);
        checked+=list.length;
        pick=ranked.at(-1);safe=pick[0];
      }
      state.margin=safe;
      yield mark('alternate',good.length+'/'+list.length+' · '+angle(original)+' → '+angle(safe)+' rad');
    }
    const choice=pick.slice(1);
    report?.('choose_yaws',choice,{original,safe,checked});
    return choice;
  }

  function* assign(task,items,goal,homes,order,mark){
    const row=task==='jepa';
    const map=items.map((_,j)=>row?Number(order.indexOf(j)>=2):j);
    const first=names(map);
    if(row){
      items.forEach(({p:[x]},j)=>{
        if(x>114)map[j]=1;
        else if(x< -114)map[j]=0;
      });
      if(new Set(map).size===1){
        let closest=0;
        for(let j=1;j<items.length;j++)
          if(abs(items[j].p[0])<abs(items[closest].p[0]))closest=j;
        map[closest]=1-map[closest];
      }
      state.assignment=names(map);
      yield mark('divide',first+' → '+state.assignment);
    }else if(task==='buds'){
      function* score(swap){
        let min=Infinity;
        for(let j=0;j<items.length;j++){
          const {p,angle:r}=items[j],i=j^swap,home=homes[i];
          const q=plus(goal.p,rotate([(j-.5)*32,0],goal.angle));
          const [a,b]=yield* nested('choose_yaws',select(i,home,home,p,q,r,goal.angle,mark));
          min=Math.min(min,invoke('margin',()=>margin(i,home,[[p,a],[q,b],home])));
        }
        report?.('assignment_margin',min);
        yield mark('pair',names([+swap,+!swap])+' · '+angle(min)+' rad');
        return min;
      }
      const base=yield* nested('assignment_margin',score(false));
      if(base<limit&&(yield* nested('assignment_margin',score(true)))>limit)map.reverse();
      state.assignment=names(map);
      yield mark('swap',first+' → '+state.assignment);
    }
    return map;
  }

  function* lid(pair,home,p,q,t,mark){
    const start=tool(pair);
    const test=v=>invoke('margin',()=>margin(1,start,[[p,v],[q,v],home]));
    const original=test(t);
    let pick=t;
    if(!(original>limit)){
      const options=[-2,-1,0,1,2].map(k=>t+k*PI);
      const good=options.filter(v=>test(v)>limit);
      if(good.length)pick=good.sort((a,b)=>abs(a-t)-abs(b-t))[0];
      else pick=options.map(v=>[v,test(v)]).sort((a,b)=>b[1]-a[1])[0][0];
    }
    report?.('choose_lid',pick);
    state.lid=pick;
    yield mark('lid_yaw',angle(original)+' rad · '+angle(t)+' → '+angle(pick)+' rad');
    return pick;
  }

  function* timing(task,n,retries,mark){
    const speed=task==='jepa'&&retries?1.18:1;
    const count=Math.max(8,ceil(n/speed));
    state.speed=speed;
    if(speed>1)yield mark('speed',n+' / 1.18 → '+count+' + 4');
    return count;
  }
  return {assign,lid,timing,yaws:(i,pair,...args)=>select(i,tool(pair),...args)};
}
