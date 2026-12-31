// The six-face experiment is a separate controller and workcell.
// Nothing in this module fetches a recorded trajectory or a benchmark result.
import {invoke,nested} from '../calls.js';
import {piper,file} from '../copula/starts.js';
import {checked} from './cases.js';
import {seeded} from './original/challenge.js';
import {SolveCell} from './cell.js';
import {mathMode} from './trig.js';
import {explain} from './notes.js';
import manifest from './manifest.js';

export const engineSha='a6036fb18586ae3173f4cb4daf4abc6c6866942c826f5b89bffc0e8f48c0f691';
export async function physics(signal){
  const [{default:init},wasmBinary]=await Promise.all([
    import('./vendor/init.js'),
    file('../solve/vendor/mujoco.bin',engineSha,signal,true)
  ]);
  signal?.throwIfAborted();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='3.3.8')throw Error('Expected the 3.3.8 engine from mujoco-js 0.0.7');
  return mj;
}

const camera={scene:'copula',fov:34,fit:1.32,eye:[.15,-.303,.245],target:[0,0,.066],
  start:{eye:[.24,-1.93,1.04],target:[-.132,0,.175]}};
const base='https://github.com/'+manifest.repo+'/blob/'+manifest.commit+'/experiments/cube/src/';
export async function original(name,signal){
  const digest=manifest.files['experiments/cube/src/'+name];
  if(!digest)throw Error('Unknown six-face source');
  const bytes=await file('../solve/original/'+name,digest,signal);
  return {raw:new TextDecoder().decode(bytes),source:base+name};
}

export async function load({mj,zh=false,signal,options={}}){
  const spec=checked(options);
  const [engine,arms,text]=await Promise.all([
    mj?.mj_versionString?.()==='3.3.8'?mj:physics(signal),piper(signal),original('solve-cell.js',signal)
  ]);
  signal?.throwIfAborted();
  return makeTask(engine,zh,spec,arms,text);
}

export function makeTask(mj,zh,options,arms,text){
  if(mj.mj_versionString()!=='3.3.8')throw Error('Six-face solver requires MuJoCo 3.3.8');
  const spec=checked(options);
  const {seed,depth,layout,fault}=spec;
  const t=(en,cn)=>zh?cn:en;
  const ui=explain(spec,t);
  if(mathMode==='native')ui.guide.summary+=' '+t(
    'This device uses its built-in trigonometric functions. Small numerical differences are possible.',
    '当前设备回退到内置三角函数，数值可能与参考结果略有差异。');
  const split=fault?'control':layout?'development':'custom';
  let sim,score=null;

  function reset(){
    // No live state is edited. Recompile the identical model, then discard the
    // previous world. The gallery worker rebinds the separate render state.
    const next=new SolveCell(mj,'JEPA',seeded(seed),depth,spec,ui);
    const {model}=next;
    if(model.nbody!==26||model.neq!==2||model.opt.timestep!==.002){
      next.dispose();
      throw Error('Wrong six-face model');
    }
    sim?.dispose();
    sim=next;
    score=null;
  }
  reset();

  function* tick(){
    if(score)return true;
    yield* nested('SolveCell.advance',sim.advance(1));
    if(!sim.done)return false;
    score=invoke('score',()=>{
      const passed=sim.success;
      return {passed,reason:passed?'':sim.failed||'Release checks failed',seconds:sim.time,
        faces:sim.uniform,completed:sim.history.length,maxReleaseErrorDeg:sim.maxDrift,settled:sim.rest*.002};
    });
    yield ui.at('verdict',ui.verdict(score));
    return true;
  }
  function detail(){
    const {motion:m,policy,history,targets,scramble,moves,mix}=sim;
    const turn=policy.turn?.index===m.index&&!m.orient?policy.turn:null;
    const angles=Array.from(sim.data.qpos.subarray(23,29));
    return {
      mathMode,phase:sim.phase,phaseName:ui.phase(sim.phase),piperStep:sim.count,seed,layout,depth,fault,score,
      stickers:sim.stickers,angles,targets:targets.slice(),offsets:angles.map((v,i)=>v-targets[i]),
      active:turn?.face??-1,move:m.move,hold:m.hold,tool:m.tool,orient:m.orient||0,
      remaining:m.left,duration:m.duration,progress:history.length,total:moves.length,
      mix,mixed:sim.mixed,searching:sim.pending,scramble:scramble.slice(),moves:moves.slice(),
      uniform:sim.uniform,rest:sim.rest,faceError:sim.faceError,maxDrift:sim.maxDrift,
      held:turn?.held||0,travel:turn?.travel||0,delta:turn?.delta||0,
      hands:sim.hands,status:sim.status.slice(),table:sim.table,contactStep:sim.contactStep,
      lastTurn:history.length?{...history.at(-1)}:null
    };
  }
  function readout(){
    const {phase,motion:m,mix,history,moves}=sim;
    const first=[t('Faces','同色面'),sim.uniform+' / 6'];
    const middle=[mix&&!sim.mixed?t('Mix','打乱'):t('Turns','转面'),history.length+' / '+(moves.length||'—')];
    if(score)return [first,middle,[t('Result','判定'),score.passed?t('Solved','复原'):t('Fail','失败')]];
    const turn=sim.policy.turn;
    if(turn&&turn.index===m.index&&!m.orient&&['turn','check'].includes(phase)){
      const a=sim.data.qpos[23+turn.face]-turn.from;
      return [first,middle,[turn.move,(a*180/Math.PI).toFixed(1)+'°']];
    }
    return [first,middle,[m.move||t('Phase','阶段'),ui.phase(phase)]];
  }
  return {
    mj,get model(){return sim.model},get data(){return sim.data},
    dt:.002,lines:ui.lines,guide:ui.guide,language:'JavaScript',...text,camera,
    visual:{shapes:[],meshes:{},copula:{task:'shuffle',bodies:sim.model.nbody,
      arms,bases:sim.base,goals:sim.goals,shifts:[[0,0]],seed,layout,depth,revision:'solve',split}},
    tick,detail,readout,reset,checkpoint:()=>sim.phase==='turn',
    step(){for(const op of tick()){/* drain one real physical step */}return !!score},
    destroy(){sim?.dispose();sim=null}
  };
}
