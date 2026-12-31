import {invoke,nested} from '../calls.js';
import {source,create,sense} from './runtime.js';
import {apply,reset as place,friction,Judge} from './physics.js';
import {explain} from './guide.js';
import {spec} from './model.js';

const meanAbs=a=>Math.max(...a.map(Math.abs)).toFixed(3)+' rad';
const mm=v=>v.toFixed(3)+' mm';
const modes={SETTLE:['Settle','稳定'],ORBIT:['Turn','盘动'],CORRECT:['Correct','纠偏'],
  PROTECT:['Protect','护球'],HOLD:['Hold','保持']};

export async function load({mj,signal,zh=false,options={}}){
  const published=options.plan==='published',t=(en,cn)=>zh?cn:en;
  const bundle=await create(mj,signal,published?'published':'wasm');
  const {m:model,d:data,api,total,poses,preflight}=bundle;
  const label=k=>t(...modes[k]);
  const loop=options.loop!==false&&preflight.success;
  const {lines,idx,guide}=explain(t,loop,poses.length,published,preflight.success);
  let judge,i,mode,risk,brake,missed,late,offset,corrections,obs,targets,nominal,result;
  const paused=(key,value)=>({line:idx[key],value});
  function reset(arg){
    const settings=typeof arg==='object'&&arg?arg:options;
    i=0;risk=brake=missed=obs=targets=nominal=result=null;
    mode='SETTLE';judge=new Judge();corrections=0;
    late=Number(settings.late??-1);offset=Number(settings.offset??0);
    if(![-1,2,4,6,8,8.7,9.3].includes(late)||![0,-.5,-.1,.1,.5].includes(offset)||offset&&late>=0)
      throw Error('Unexpected perturbation');
    place(mj,model,data,offset);
    const n=api.begin(loop);
    if(loop&&n!==total)throw Error('Incomplete feedback history');
  }
  function* decide(sample){
    let input=JSON.stringify(sample);
    for(;;){
      const [tag,a]=JSON.parse(api.advance(input));
      input='';
      switch(tag){
        case 'plan':
          nominal=a[1];mode=a[0];
          yield paused(tag,label(mode)+' · max |u| '+meanAbs(nominal));break;
        case 'compare':yield paused(tag,'t = '+a[0]+' · '+(1000*a[1]).toFixed(2)+' mm/s');break;
        case 'risk':risk=a;yield paused(tag,mm(risk));break;
        case 'intercept':yield paused(tag,String(a));break;
        case 'brake':brake=a;yield paused(tag,a.toFixed(3)+' s');break;
        case 'hold':yield paused(tag,a+' '+t('joints','个关节'));break;
        case 'error':case 'motion':case 'touch':yield paused(tag,mm(a));break;
        case 'keep':yield paused(tag,t('Unchanged','保持指令'));break;
        case 'project':yield paused(tag,a[0]+t(' contacts · ',' 个接触点 · ')+a[1]+t(' joints',' 个关节'));break;
        case 'correct':yield paused(tag,a[0]+t(' joints · ',' 个关节 · ')+a[1].toFixed(5)+' rad');break;
        case 'targets':
          [mode,targets,corrections,brake]=a;
          yield paused(tag,label(mode)+' · q[0] '+targets[0].toFixed(3)+' rad');
          return targets;
        default:throw Error('Unknown policy operation '+tag);
      }
    }
  }
  function stepAndCheck(){
    for(let sub=0;sub<10;sub++){
      invoke('StribeckFriction.step_update',()=>friction(model,data));
      invoke('mj_step',()=>mj.mj_step(model,data));
      invoke('observe_substep',()=>judge.update(model,data));
    }
  }
  function* tick(){
    obs=invoke('palm_frame',()=>sense(model,data,judge));
    const [x,y,,u,v]=obs.centers;
    yield paused('read','A ('+(x*1000).toFixed(1)+', '+(y*1000).toFixed(1)+') · B ('+(u*1000).toFixed(1)+', '+(v*1000).toFixed(1)+') mm');
    const q=yield* nested('Python',decide(obs));
    missed=i===Math.round(late*50);
    if(!missed)invoke('apply_targets',()=>apply(model,data,q));
    yield paused('apply',missed?t('Missed · previous targets','漏收 · 沿用上一拍'):'ctrl[0] = '+data.ctrl[0].toFixed(4)+' rad');
    invoke('step_and_check',stepAndCheck);
    i++;
    yield paused('step',data.time.toFixed(3)+' s · '+judge.degrees.toFixed(1)+'°');
    if(judge.drop||i===total){
      result=invoke('valid_orbit',()=>judge.summary());
      yield paused('score',result.success?t('Two turns','转满两圈'):result.drop?t('Dropped','掉球'):t('Held · incomplete','握住 · 未通过'));
      return true;
    }
    return false;
  }
  function detail(){
    return {language:'Python',baoding:{published,loop,late,offset,preflight,mode,risk,brake,missed,corrections,result,
      centers:obs?.centers,contacts:obs?.regions,tick:i,total,requested:targets,plan:nominal,applied:spec.names.map((name,j)=>{
        const a=model.actuator_trnid;
        for(let k=0;k<22;k++)if(a[2*k]===j)return data.ctrl[k];
      })}};
  }
  function readout(){
    const status=result?(result.success?t('Pass','通过'):result.drop?t('Dropped','掉球'):t('Held','握住')):label(mode);
    return [[t('Turns','圈数'),(judge.degrees/(360)).toFixed(2)],[t('Grip','抓握'),status],
      loop?[t('Corrections','修正'),corrections]:[t('Control','控制'),t('Clock','定时')]];
  }
  const camera={up:[0,1,0],target:[.001,.068,.169],eye:[.148,-.111,.453],fit:1.18,fov:35};
  reset();
  return {model,data,lines,guide,raw:bundle.raw,source:source+'src/baoding_policy.py#L491',
    camera,tick,reset,detail,readout,dt:.02,dispose:bundle.dispose};
}
