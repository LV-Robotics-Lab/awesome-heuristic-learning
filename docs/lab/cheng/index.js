// YQ's 10 mm sensor-only check on the original 999-byte policy.
import {prepareCheng} from '../code2jepa/cheng.js';
import {verified} from '../upstream.js';
import {hashes} from '../gaofive/manifest.js';
import {invoke} from '../calls.js';
const probeHash='f2ac941327d3260c81863c923e0fc57b2d143d2f728da930b6c7bb45ab3745a4';
const xy=p=>p.map(x=>x.toFixed(2)).join(', ');
const plus=([x,y],[u,v])=>[x+u,y+v];
const minus=([x,y],[u,v])=>[x-u,y-v];
const norm=v=>Math.hypot(...v);
async function file(path,digest,signal){
  const res=await fetch(new URL(path,import.meta.url),{signal});
  if(!res.ok)throw Error('Sensor probe asset '+res.status);
  return new TextDecoder('utf-8',{fatal:true}).decode(await verified(await res.arrayBuffer(),digest));
}
export async function prepare(signal=new AbortController().signal){
  const [{py,raw,source},probe,inputs]=await Promise.all([
    prepareCheng(signal),file('./probe.py',probeHash,signal),
    file('../gaofive/pairs.json',hashes.pairs,signal)
  ]);
  py.runPython(probe);
  const start=py.globals.get('begin'),next=py.globals.get('resume'),cloud=py.globals.get('sample_surfaces');
  return {
    raw,source,inputs:JSON.parse(inputs),
    start(task){
      const n=task==='cube'?2:1;
      const p=['push','letters'].includes(task)?-Math.PI/2:task==='cube'?Math.PI/2:0;
      start(JSON.stringify({home:[],n,p}));
    },
    next:()=>JSON.parse(next()),
    cloud:(task,shift)=>JSON.parse(cloud(task,...shift)),
    close(){start.destroy();next.destroy();cloud.destroy();delete globalThis.contact_enter}
  };
}

export function experiment(code,{task,index},zh=false){
  const t=(en,cn)=>zh?cn:en;
  const [seed,origin,delta]=code.inputs[task][index];
  const indexOfMove=task==='push'?1:0;
  const rows=[
    ['for trial in ("A", "B"):',t('Run Cheng’s full Python program twice. A and B start from the same seed. Only B gets a 10 mm change in the input.', '从同一随机种子运行两遍 Cheng 的完整 Python 程序。只有第二次的输入多了 10 毫米的平移。')],
    ['    job = play(C, m, Z, G, A, n, p)',t('Create fresh callback state. The cube uses two grippers. The letter tasks use a negative quarter turn.', '重新初始化回调状态。魔方任务使用两只夹爪，字母任务传入负四分之一圈。')],
    ['    while (request := resume(job)):',t('Resume the original code through the next callback. L is its line number. Each nonempty sensor request asks for a wide scan.', '执行原程序直至下一次调用。L 表示原始行号。带参数的 C 调用请求全局扫描。')],
    ['        if request.name == "C":',t('In the push test only the close scan changes. For the other four tasks the first scan already includes the shift.', '推移测试只改变近处扫描。其余四项从第一帧开始就使用偏移后的坐标。')],
    ['            reply = surfaces(task, offset)',t('YQ samples horizontal plates every millimeter. Only movable objects shift. Heights, colors and fixed surfaces stay the same.', 'YQ 的测试对水平面按 1 毫米间距采样。仅平移可动物体，高度、颜色和固定表面保持不变。')],
    ['        elif request.name == "m":',t('The planar motion request carries a center as one complex number. Other callbacks validate finite arguments without simulating contacts.', '平面移动请求用一个复数传入中心坐标。其他回调检查参数是否有限，不模拟接触。')],
    ['            moves.append(request.xy)',t('The crosshair marks the requested approach. The first two numbers are x and y in millimeters.', '十字线标出程序请求的接近位置。前两项为毫米单位的 x、y。')],
    ['    point[trial] = moves['+indexOfMove+']',indexOfMove?t('For a push, compare the second approach after the hand scans again.', '有推移时，比较夹爪复查后的第二次接近坐标。'):t('Keep the first approach. Complete manipulation is evaluated in the separate contact scene.', '比较首次接近位置。完整操作需要切回接触仿真查看。')],
    ['motion = point["B"] - point["A"]',t('Subtract the two approach coordinates. The arrows show the intended and measured displacement.', '两次接近坐标相减。箭头显示输入位移和实测移动方向。')],
    ['error = norm(motion - delta)',t('A translation-following rule should preserve both the length and direction of the shift.', '跟随平移的策略应同时保留位移的大小和方向。')],
    ['tracked = error <= 2.5',t('This is the 2.5 mm tolerance in the source probe. It measures one targeting decision.', '原测试的误差容限为 2.5 毫米，只评估一次定位决策。')]
  ];
  let v,result;
  function reset(){v={pass:-1,cloud:null,points:[],delta,task,measured:null,seq:0};result=null}
  reset();
  const mark=(line,value,hold=0)=>({line,value,hold});
  return {
    dt:1,visual:{},observationOnly:true,raw:code.raw,source:code.source,language:'Python',
    camera:{scene:'cheng-probe'},lines:rows.map(r=>r[0]),guide:{
      title:t('Does the gripper follow a 10 mm shift?','物体移动 10 毫米后，夹爪会跟上吗？'),
      summary:t('Synthetic surface samples in millimeters. The original Python chooses the coordinates. No contact or grasp score is computed.', '输入为毫米单位的合成点云。原版 Python 计算接近位置，不判定抓取成败。'),
      notes:rows.map(r=>r[1])},
    reset,detail:()=>({probe:v}),time:()=>v.pass<0?'A / B':(v.pass?'B':'A')+' · '+v.seq,
    result:()=>result,
    readout:()=>[[t('Shift','平移'),norm(delta).toFixed(0)+' mm'],
      v.error===undefined?[t('Points','点数'),v.cloud?.count??'–']:[t('Residual','残差'),v.error.toFixed(3)+' mm'],
      result?[t('Follows','跟随'),result.ok?t('Yes','是'):t('No','否')]:[t('Moves','移动'),String(v.n||0)]],
    lineDelay:()=>.022,
    *tick(){
      for(const pass of [0,1]){
        const moves=[],name=pass?'B':'A';v.pass=pass;v.seq=0;v.n=0;v.xy=null;
        v.visits=[];v.line=null;v.shifted=false;
        yield mark(0,name+' · #'+(index+1));
        invoke('begin',()=>code.start(task));
        yield mark(1,task+' · '+name);
        while(true){
          const req=invoke('resume',code.next);
          const done=req.name==='return';
          v.seq++;v.callback=req.name;v.visits=req.lines;v.line=req.line;
          yield mark(2,done?'return':'L'+req.line+' · '+req.name+(req.name==='C'?'('+req.args.join(', ')+')':''));
          if(done)break;
          const scan=req.name==='C';
          const changed=pass&&(task!=='push'||!req.args.length);
          const offset=changed?plus(origin,delta):origin;
          yield mark(3,scan?xy(offset)+' mm':'False');
          if(scan){
            v.cloud=invoke('read surface',()=>code.cloud(task,offset));
            v.shifted=!!changed;
            yield mark(4,v.cloud.count+' · '+xy(offset)+' mm',.28);
            continue;
          }
          if(!req.args.flat().every(Number.isFinite))throw Error('Non-finite argument');
          const move=req.name==='m';
          yield mark(5,String(move));
          if(move){
            v.xy=req.args[0];v.yaw=req.args[2]||0;
            v.n=moves.push(v.xy);
            yield mark(6,xy(v.xy)+' mm',moves.length===indexOfMove+1?.48:0);
          }
        }
        v.xy=moves[indexOfMove];
        v.points.push(v.xy);
        yield mark(7,name+' = '+xy(v.xy)+' mm',.48);
      }
      v.measured=invoke('subtract',()=>minus(v.points[1],v.points[0]));
      yield mark(8,xy(v.measured)+' mm');
      v.error=invoke('norm',()=>norm(minus(v.measured,delta)));
      yield mark(9,v.error.toFixed(6)+' mm');
      result={ok:v.error<=2.5,error:v.error,points:v.points,seed,task};
      yield mark(10,String(result.ok));
      return true;
    },
    dispose:()=>code.close()
  };
}
export async function load({signal,options,zh}){
  return experiment(await prepare(signal),options,zh);
}
