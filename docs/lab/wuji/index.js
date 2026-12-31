// ImDipsy, Heuristic Hands, MIT. Original Python is stored verbatim in model.js.
// JS expands the packed expressions so each yield follows the operation shown.
import {invoke,nested} from '../calls.js';
import {solver,world} from '../vendor/mj315/index.js?v=contacts';
import info from './model.js';
import {scene,draws,release,encoder} from './release.js';
import {contacts,orbit,tumble} from './metrics.js';
import {describe} from './notes.js';

const repo='https://github.com/ImDipsy/heuristic-hands/blob/'+info.commit+'/';
const demoSeed=5927607605915811;

export async function load({zh=false,signal,options={}}={}){
  const t=(en,cn)=>zh?cn:en;
  const name=options.wuji??'pinky';
  if(!Object.hasOwn(info.sources,name))throw Error('Unknown Wuji controller');
  const {raw,path}=info.sources[name];
  const source=repo+path;
  const pinky=name==='pinky',paced=name==='paced',balls=pinky||name==='clock';
  const wide=!balls&&options.wide===true;
  const kind=balls?'balls':'dice',width=balls?4:6,zero=balls?76:58;
  const [packed,schedule]=Array.from(raw.matchAll(/b"([^"]+)"/g),match=>match[1]);
  if(packed.length!==20*width||paced&&schedule?.length!==33)throw Error('Invalid Wuji program');
  const [api,bytes,inputs]=await Promise.all([
    solver(signal,options.accelerate),scene(kind,signal),draws(wide?'stress':kind,signal)
  ]);
  signal?.throwIfAborted();
  api.arm64_dot();
  const mj=world(api,bytes);
  const {model,data}=mj;
  const first=model.ngeom-(balls?2:1);
  try {
    if(model.nu!==20||model.nq!==(balls?34:27)||model.nv!==(balls?32:26)||
       model.opt.timestep!==.002||first!==44||model.geomName(first)!==(balls?'amber':'die_geom')||
       balls&&model.geomName(first+1)!=='azure')throw Error('Unexpected Wuji scene');

    const sub=balls?1:10,total=balls?30000:3000;
    const {lines,guide}=describe(name,t,packed,schedule);
    const common=lines.length-6;
    let tickNo,phase,pose,monitor,sensor,last,early,seed,contact,result,drop;
    function reset(next){
      seed=Number(next??seed??options.seed??(balls?demoSeed:wide?inputs.seeds[0]:0));
      const row=inputs.at(seed);
      release(mj,api,kind,row);
      if(!balls){
        const [x,y,z,c,,,s]=data.qpos.subarray(20);
        drop={wide,mm:[(x+.1)*1000,y*1000,(z-.06)*1000],yaw:Math.atan2(s,c)*360/Math.PI};
      }
      monitor=balls?orbit(data.qpos):tumble(data.qpos);
      sensor=pinky?encoder(row):null;
      sensor?.save(0,data.qpos);
      tickNo=early=0;phase=11;
      last=pose=result=contact=null;
    }

    function get(joint){
      if(last?.tick!==tickNo)last=invoke('sample',()=>sensor.sample(tickNo));
      return joint===16?last.mcp:last.dip;
    }
    function* p(step){
      if(pinky){
        const gate=phase%296===109;
        yield {line:0,value:'i = '+phase+' · '+String(gate)};
        let jump=false;
        if(gate){
          const mcp=invoke('Pinky.__getitem__',()=>get(16));
          const dip=invoke('Pinky.__getitem__',()=>get(19));
          const value=mcp+dip/8;
          jump=value<.211;
          last={...last,value,jump};
          yield {line:1,value:mcp.toFixed(3)+' + ('+dip.toFixed(3)+')/8 = '+value.toFixed(6)+(jump?' < ':' ≥ ')+'.211'};
        }
        phase+=1+39*(phase===108)+33*jump;
        if(jump)early++;
        yield {line:2,value:'i = '+phase+(jump?' · +66 ms':'')};
        pose=Math.floor(phase/74)%4;
        yield {line:3,value:String(pose)};
      }else if(balls){
        phase=step+12+39*(step>96);
        yield {line:0,value:'t = '+step+' · i = '+phase};
        pose=Math.floor(phase/74)%4;
        yield {line:1,value:String(pose)};
      }else if(paced){
        const index=Math.min(step,289)%33;
        yield {line:0,value:'t = '+step+' · k = '+index};
        pose=schedule.charCodeAt(index)%6;
        yield {line:1,value:schedule.charCodeAt(index)+' % 6 = '+pose};
      }else{
        pose=Math.floor(step/5)%6;
        yield {line:0,value:'t = '+step+' · '+t('pose ','手势 ')+pose};
      }
      const bytes=packed;
      yield {line:common,value:bytes.length+' B · 20 × '+width};
      const codes=invoke('slice',()=>Array.from({length:20},(_,j)=>bytes.charCodeAt(width*j+pose)));
      yield {line:common+1,value:codes.join(' ')};
      const targets=invoke('decode',()=>codes.map(b=>(b-zero)*.04));
      yield {line:common+2,value:targets.map(x=>x.toFixed(2)).join(' ')+' rad'};
      return targets;
    }
    function* advance(){
      for(let i=0;i<sub;i++){
        invoke('mj_step',()=>mj.mj_step());
        tickNo++;
        if(pinky)invoke('save',()=>sensor.save(tickNo,data.qpos));
        contact=invoke('contacts',()=>contacts(api,first,balls));
        invoke(balls?'orbit.push':'tumble.push',()=>monitor.push(data.qpos,contact,mj.warning(),data.time));
        yield {line:common+4,value:data.time.toFixed(3)+' s · '+monitor.turns.toFixed(3)+t(' turns',' 圈')};
      }
    }
    function* tick(){
      if(result)return true;
      const targets=yield* nested('p',p(tickNo/sub));
      if(!balls&&targets.some((v,j)=>!Number.isFinite(v)||v<info.ranges[j][0]||v>info.ranges[j][1]))
        throw Error('Invalid absolute joint targets');
      invoke('ctrl.set',()=>data.ctrl.set(targets));
      yield {line:common+3,value:'ctrl[0] = '+data.ctrl[0].toFixed(2)+' rad'};
      yield* nested('advance',advance());
      if(tickNo===total){
        result=invoke(balls?'score':'judge',()=>monitor.score(balls?(last?.reads??0):data.qvel));
        const pass=passed();
        yield {line:common+5,value:pass?t('Pass','通过'):reason()};
      }
      return !!result;
    }
    const passed=()=>balls?result.passed:paced?result.strict:result.success;
    function reason(){
      const tags=balls?result.failed:result.all_failures;
      if(!tags)return !result.route?t('Face order','面序错误'):!result.end_3?t('Final 3','末尾未停在 3'):t('Missing hold','停顿不足');
      const cn={solver:'求解异常',in_hand:'脱手或超出范围',separation:'球间距不足',continuous:'旋转中断',turns:'圈数不足',
        unstable:'求解异常',deep_contact:'穿透过深',escaped:'超出范围',lost_contact:'脱手',short:'圈数不足',
        interrupted:'旋转中断',few_changes:'翻面不足',few_faces:'面数不足'};
      return zh?tags.split('|').map(tag=>cn[tag]??tag).join('、'):tags.replaceAll('_',' ').replaceAll('|',', ');
    }
    function readout(){
      const turns=[t('Turns','圈数'),monitor.turns.toFixed(2)];
      const detail=balls?(pinky?[t('Early / reads','提前 / 读数'),early+' / '+(last?.reads??0)]:
        [t('Max gap','最长脱手'),monitor.gapMS+' ms']):
        (paced?[t('Holds','停顿'),monitor.labels().ordered_holds+' / 9']:[t('Changes','翻面'),String(monitor.changes)]);
      const verdict=x=>x?t('Pass','通过'):t('Fail','失败');
      const status=result?(paced?[t('Roll / strict','连续 / 严格'),verdict(result.success)+' / '+verdict(result.strict)]:
        [t('Result','结果'),verdict(passed())]):balls?[t('Pose','手势'),pose??'—']:[t('Face','顶面'),monitor.top||'—'];
      return [turns,detail,status];
    }
    function detail(){
      return {language:'Python',wuji:name,wujiSeed:seed,drop,pose,reading:last,early,
        faces:balls?null:monitor.faces,holds:balls?null:monitor.labels().holds_ms,
        result};
    }
    const camera={up:[0,1,0],fov:35,fit:1.2,
      target:balls?[-.088,.002,.023]:[-.079,.006,.033],
      eye:balls?[-.085,.028,.334]:[.056,-.091,.307],
      start:{target:[-.090,.013,.022],eye:balls?[-.089,-.026,.389]:[.046,-.09,.354]}};
    reset();
    return {mj,model,data,camera,lines,guide,raw,source,tick,reset,readout,detail,
      dt:sub*.002,seeds:inputs.seeds,lastContact:()=>contact};
  }catch(error){
    model.delete();
    throw error;
  }
}
