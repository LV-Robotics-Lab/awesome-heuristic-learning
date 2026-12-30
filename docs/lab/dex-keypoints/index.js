// Real Python generators suspend at selected statements. Render the MuJoCo
// poses and selected sites only after the matching call to mj_forward.
import {entered,invoke} from '../calls.js';
import {prepare,skin} from './runtime.js';
import {normalize,gestures,digits,fingers} from './options.js';
import {describe} from './notes.js';

const tipMean=(a,b)=>{
  let sum=0;
  for(let j=0;j<5;j++){
    const k=12*j+9;
    sum+=Math.hypot(a[k]-b[k+3],a[k+1]-b[k+4],a[k+2]-b[k+5]);
  }
  return sum/5;
};
const vector=(a,n=2)=>a.map(x=>x.toFixed(n)).join(' ');
export async function load({mj,signal,options,zh}){
  const args=normalize(options),t=(a,b)=>zh?b:a;
  const py=await prepare(mj,args,signal);
  const {m,d,raw,lab,source,python,numpy}=py;
  const visual=await skin(mj,m,signal);
  const {lines,guide,index}=describe(raw,args,t);
  const labels=gestures(t),digit=t(digits,fingers);
  const info={lab,filename:args.candidate+'.py',python,numpy,
    joints:Array.from({length:22},(_,j)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT.value,j)),
    limits:m.jnt_range.slice()};
  let active,hand,frame,number,batch,keypoints,sites,predicted,clipped,applied,tip,segment,mean,verdict,hits;
  function reset(){
    mj.mj_resetData(m,d);
    // A neutral display pose before the first input. The evaluator starts
    // a fresh sequence with prev = zeros(22) and assigns every joint.
    mj.mj_forward(m,d);
    py.reset();
    number=frame=batch=0;
    active=hand=keypoints=sites=predicted=clipped=tip=segment=mean=verdict=null;
    applied=d.qpos.slice();
    hits=[];
  }
  function record(key,a){
    switch(key){
      case 'input':{
        [hand,active,frame]=a;
        number++;
        if(!frame)batch++;
        keypoints=Float64Array.from(a[3].flat());
        sites=predicted=clipped=tip=segment=null;
        return labels[active]+' · '+(frame+1)+'/90 · '+t('hand ','手型 ')+(hand+1);
      }
      case 'bones':return 'XYZ '+vector(a)+' mm';
      case 'angles':return vector(a,3)+' rad';
      case 'opposition':return 'c = '+a.toFixed(5);
      case 'square':return 'd = '+a.toFixed(5);
      case 'thumb':return 'q[0…4] '+vector(a,2);
      case 'digit':return 'i = '+a+' · '+digit[a];
      case 'append':return 'q['+(a.length-1)+'] = '+a.at(-1);
      case 'spread':return digit[a[0]]+' · '+a[1].toFixed(4)+' rad';
      case 'extend':return digit[a[0]]+' · '+vector(a[1]);
      case 'return':
        predicted=Float64Array.from(a);
        return a.length+' · q[0] '+a[0].toFixed(4)+' rad';
      case 'clip':
        clipped=Float64Array.from(a);
        return a.filter((x,j)=>x!==predicted[j]).length+t(' clamped',' 个角度限幅');
      case 'forward':
        applied=d.qpos.slice();
        if(!applied.every((x,j)=>x===a[j]))throw Error('Inconsistent joint assignment');
        return 'qpos[0] '+applied[0].toFixed(4)+' rad';
      case 'sites':
        sites=Float64Array.from(a.flat(2));
        tip=invoke('tipMean',()=>tipMean(sites,keypoints));
        return t('Frame tip error ','本帧指尖误差 ')+tip.toFixed(3)+' mm';
      case 'errors':
        segment=a;
        return t('90 frames · ','90 帧 · ')+a[0].toFixed(3)+' mm';
      case 'mean':
        mean=a;return 'T J O M · '+vector(a);
      case 'result':
        verdict=a;
        return (args.full?t('Reward ','得分 '):t('Subset ','子集得分 '))+a.reward.toFixed(4);
      default:throw Error('Unexpected operation '+key);
    }
  }
  function* tick(){
    hits=[];
    for(;;){
      const [row,key,a,paths]=py.resume();
      for(const path of paths)entered(path);
      hits.push(row);
      const value=record(key,a);
      yield {line:index[row],value};
      if(key==='result')return true;
      if((key==='sites'&&frame<89)||(key==='errors'&&number<args.length))return false;
    }
  }
  function readout(){
    const complete=!!verdict;
    const err=complete?verdict.tip_mm:tip;
    return [
      [t('Motion','动作'),active?labels[active]:'—'],
      [complete?t('Mean tip','平均指尖'):t('Tip error','指尖误差'),err==null?'—':err.toFixed(2)+' mm'],
      complete?[args.full?t('Reward','得分'):t('Subset','子集得分'),verdict.reward.toFixed(4)]:
        [t('Frame','帧'),(active?frame+1:0)+'/90']
    ];
  }
  function detail(){
    return {pos:Float32Array.from(d.xpos),rot:Float32Array.from(d.xmat),
      dex:{anchors:Float32Array.from(d.xanchor),hits,hand,frame,number,batch,active,keypoints,sites,predicted,clipped,applied,tip,segment,mean,verdict,
        reference:!number?info:null}};
  }
  reset();
  return {model:m,data:d,visual,observationOnly:true,dt:1/30,
    camera:{target:[.012,.091,.019],eye:[.136,-.019,.376],up:[0,1,0],fit:1.32,scene:'dex-keypoints'},
    language:'Python + NumPy',source,raw,guide,lines,tick,readout,detail,reset,
    time:()=>number+'/'+args.length,destroy:py.destroy};
}
