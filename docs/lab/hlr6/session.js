import {invoke,nested,entered} from '../calls.js';

const inner=p=>p.replace(/^Policy\.step(?: › )?/,'');
const fmt=x=>typeof x==='number'?(Number.isInteger(x)?x.toString():Number(x.toPrecision(5)).toString()):
  Array.isArray(x)?'['+x.map(fmt).join(', ')+']':String(x);
const out=(a,b)=>[...a,...b].map(fmt).join(' · ');
function* event(row){yield row}

export function agent(engine,scene,m,d,hooks={}){
  const observe=engine.camera.prepare(m);
  const views=engine.views;
  let base=null,current=null;
  const policy={
    i:0,phase:'approach',entry:'Policy.step',steps:0,n:0,
    ctrl:new Float64Array(14),images:[],batches:[],local:0,
    predicted:0,maskIndex:0,estimates:[],corrections:[],replans:[],comparisons:[],
    expose(x,y,z){
      const view=views.findIndex(([a,b,c])=>x===a/1000&&y===b/1000&&z===c/1000);
      if(view<0)throw Error('Unrecognized R6 camera');
      const tick=policy.steps;
      const frame=observe(d,x,y,z);
      base??=frame;
      const previous=policy.look;
      const drop=scene.sight==='skip-'+(policy.images.length+1);
      const frozen=(scene.sight==='stale'||drop)&&tick>0&&view===0;
      const rgb=frozen?(drop?previous.rgb:base):frame;
      policy.images.push({tick,view});
      policy.look={tick,view,frozen,rgb,fresh:frozen?frame:null};
      policy.maskImage=policy.inside=null;
      policy.area=null;
      policy.estimates=[];
      policy.compare=policy.delta=policy.blur=policy.component=policy.pair=null;
      hooks.camera?.(policy.look);
      return rgb;
    },
    synth(rgb){
      policy.local++;
      policy.inside=rgb;
    },
    probe(line,path,[readings,observed,calls]){
      current={line,path,readings,observed,calls};
      hooks.probe?.(line,path,[readings,observed,calls]);
      const [a,b,c,d]=readings;
      policy.sample={line,readings,observed,path};
      switch(line){
        case 48:policy.solution={nfev:a,cost:b,angles:c};break;
        case 54:policy.move={phase:a,arm:b,length:c};break;
        case 87:policy.item=a;break;
        case 93:policy.outside=a;if(a)policy.adjustments=(policy.adjustments||0)+1;break;
        case 111:
          if(d>0&&!policy.regrasp)policy.regrasp={i:policy.item,model:policy.predicted,tick:policy.steps};
          break;
        case 113:
          policy.approach={tick:policy.steps,i:policy.item,error:1000*observed[0],repeat:a};
          if(a)policy.replans.push(policy.approach);
          break;
        case 183:policy.regions=a;break;
        case 188:policy.component=a;policy.area=b;break;
        case 199:policy.pair=[a,b,c];break;
        case 200:policy.estimates[a]=b;break;
        case 216:policy.area=a;break;
        case 224:case 232:case 234:policy.estimates[0]=a;break;
        case 226:policy.blur=b;break;
        case 231:policy.delta=a;break;
        case 238:policy.sceneClass=a;policy.features=observed;break;
        case 259:policy.staged=a;policy.nextPhase=b;policy.nextItem=c;break;
        case 266:
          policy.difference=observed[0];
          policy.compare={correct:a,id:b,observed:c,prior:d,mm:observed[0]};
          if(scene.dev&&observed[0]>3&&observed[0]<=12)
            policy.comparisons.push({id:b,image:policy.images.length,mm:observed[0],correct:a});
          break;
        case 267:
          policy.corrections.push({tick:policy.steps,i:a,mm:policy.difference,pose:b,prior:policy.compare.prior});
          break;
      }
    },
    accept(u,phase,item,index,size){
      policy.ctrl.set(u);
      policy.phase=phase;policy.i=item;
      policy.n=size-index;
      if(index===1){
        policy.batches.push(size);
        policy.staged=0;
      }
      hooks.command?.(u,phase,item);
      policy.steps++;
    },
    *step(){
      for(;;){
        current=null;
        const n=invoke('Python',()=>engine.advance());
        if(n===164){
          yield {line:n-1,value:policy.phase+' · '+(policy.i+1)+' · '+policy.n};
          return policy.ctrl;
        }
        if(!current||n!==current.line)throw Error('R6 probe mismatch');
        const path=inner(current.path);
        for(const [p,count] of current.calls){
          const name=inner(p);
          for(let k=0;k<count;k++)entered(name);
        }
        const value=n===260?`${++policy.predicted} · ${engine.world.active.d.time.toFixed(3)} s`:
          out(current.readings,current.observed);
        const step={line:n-1,value};
        if(path)yield* nested(path,event(step));
        else yield step;
      }
    }
  };
  policy.home=engine.add(policy);
  return policy;
}
