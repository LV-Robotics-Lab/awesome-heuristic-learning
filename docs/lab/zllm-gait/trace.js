// Each C record gives a parent node, a static entry ID and a count. Cache
// source locations only. Never use a task/phase label to invent a call.
import {pin} from './pin.js';
import {sourceURL} from './assets.js';
import {fmt} from './labels.js';

const root='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/zllm-gait/';
export function fileURL(name,line=0){
  const ref=line?'#L'+line:'';
  if(name==='host/world.c'||name==='host/fused.c')return root.replace('/zllm-gait/','/mj315/')+name.slice(5)+ref;
  if(name==='host/trig.c')return root.replace('/zllm-gait/','/mj36/')+'trig.c'+ref;
  if(name.startsWith('browser/'))return root.replace('/tools/','/docs/lab/')+name.slice(8)+ref;
  if(name.startsWith('host/'))return root+name.slice(5)+ref;
  if(name==='inertia.h')return sourceURL.replace('/tree/','/blob/')+'/design/inertia.py';
  if(name==='ax650x_gateway.h')return sourceURL.replace('/tree/','/blob/').replace('/demos/gait','')+'/src/drivers/ax650x/'+name+ref;
  if(name.startsWith('vqf.'))return 'https://github.com/dlaidig/vqf/blob/'+pin.pins.vqf+'/vqf/cpp/'+name+ref;
  return sourceURL.replace('/tree/','/blob/')+'/'+name+ref;
}

function bind(lines){
  const at=new Map();
  return (id,parent)=>{
    const key=id+'-'+(parent?.id??0);
    if(at.has(key))return at.get(key);
    const [file,name,line]=pin.functions[id-1];
    // Locate the source expression in a visited parent only if unique.
    // Otherwise show the instrumented function entry instead of guessing
    // which loop iteration / conditional site was used.
    const dst={name,id,file,line};
    if(parent){
      const [source,,start]=pin.functions[parent.id-1],code=lines[source];
      const choices=[];
      const pattern=new RegExp('\\b'+name+'\\s*\\(');
      for(let j=start;j<code.length;j++){
        if(code[j].startsWith('}'))break;
        if(pattern.test(code[j]))choices.push(j+1);
      }
      if(choices.length===1)Object.assign(dst,{file:source,line:choices[0]});
    }
    at.set(key,dst);return dst;
  };
}

function hint(f,cfg,labels,t,name,idx){
  const z=f.status,cam=f.camera,r=f.nav,p=f.power;
  const angle=v=>fmt(v,3)+' rad';
  switch(name){
    case 'controller_init':case 'hw_initial':case 'hw_set_mode':
      return cfg.mode+' · '+cfg.frames+' × 4 ms';
    case 'hw_use_compass':return f.compass?'9D · VQF':'6D · VQF';
    case 'settings':return f.goal.length+t(' coefficients',' 个系数');
    case 'hw_drive_init':case 'start':return cfg.plant+' · '+fmt(cfg.params.voltage,3)+' V';
    case 'hw_network_init':case 'hw_drive_home':return '22 × '+t('home','初始姿态');
    case 'eye_render':case 'expose':return '160 × 120 · #'+cam.count+' @ '+cam.shot*4+' ms';
    case 'hw_network_measure':case 'measure':return '4 CAN · RX 640 B · '+(f.stamp.measure*4)+' ms';
    case 'hw_sensors':case 'decode':case 'hw_decode_report':
      return labels.joint(idx)+' '+angle(f.obs[idx])+' · '+fmt(f.obs[76])+' V';
    case 'hw_set_view':return 'RGB '+cam.held[0]+t(' · Range ',' · 距离 ')+cam.held[7]+' mm';
    case 'hw_set_corridor':{
      // Arrival can overwrite the latest width after encode. The transmitted
      // report then holds the width and bearing used by this cycle's control.
      const sent=f.stamp.control===f.stamp.encode;
      return 'RGB '+cam.held[0]+' · '+(sent?r[0]:z[27])+' mm · '+(sent?r[9]:z[28])+' mrad';
    }
    case 'mission':return labels.action(f).join(' · ')+(cfg.index===8?' · '+t('quiet ','稳定 ')+z[46]:'');
    case 'hw_boot':case 'engine_restart':case 'engine_start':return 't₀ '+(z[31]*4)+' ms';
    case 'control':case 'hw_control':case 'hw_servo':return labels.joint(idx)+' → '+angle(f.request[idx]);
    case 'engine_target':return 'q['+idx+'] '+angle(f.ref[idx]);
    case 'sample_stride':case 'engine_plan':case 'engine_advance':case 'predict':case 'append':
      return t('Step ','落脚 ')+z[15]+' · '+fmt(z[16],3)+' m';
    case 'sense':case 'feedback':case 'hw_look':return t('Steer ','转向 ')+fmt(z[7]*1000,1)+' mrad · Δh '+fmt(z[8]*1000,1)+' mm';
    case 'hw_select_speed':
      return (f.stamp.encode===f.stamp.control?t('Request ','请求 ')+r[4]+' → ':'')+
        t('Run flag ','跑步标志 ')+z[4]+' · '+t('Filtered width ','滤波宽度 ')+(r[1]||'–')+' mm';
    case 'hw_proprioception':return 'x̂ '+fmt(z[12],3)+' m · '+fmt(z[13],3)+' m/s';
    case 'observe_bar':case 'hw_probe':
      return t('Scan ','扫描 ')+angle(z[25])+' · '+(z[26]>0?t('Accepted','放行'):z[26]<0?t('Held','保持'):t('Sampling','采样'));
    case 'hw_act':case 'tumble':case 'jump':case 'ready':case 'set_target':
      return labels.action(f).join(' · ')+' · φ '+z[5];
    case 'sense_load':return t('Hands ','手部 ')+fmt(z[37],1)+' N · '+t('foot peak ','足部峰值 ')+fmt(z[38],1)+' N';
    case 'hw_motion_report':return '#'+r[8]+' · '+(labels.why[r[6]]??r[6])+' · '+r[10]+' mm';
    case 'encode':case 'hw_commands':return 'TX 48 × 12 B · '+labels.joint(idx)+' '+angle(f.request[idx]);
    case 'see':case 'hw_see':return 'RGB '+cam.view[0]+' · '+cam.view[4]+t(' pairs',' 对边缘');
    case 'hw_corridor':return t('Width ','通道宽度 ')+z[27]+' mm · '+z[28]+' mrad';
    case 'dispatch':case 'hw_network_dispatch':case 'hw_unpack_commands':
      return labels.joint(idx)+' → '+fmt(f.due[2*idx]/1e6,3)+' ms';
    case 'motor':case 'hw_network_step':case 'hw_drive_step':case 'hw_apply_gearbox_and_loss':
      return labels.joint(idx)+' · '+fmt(p[22+idx],3)+' N·m';
    case 'hw_foc_update':case 'hw_pwm_cycle':return labels.joint(idx)+' · '+fmt(p[44+idx],3)+' A';
    case 'integrate':case 'sample_contacts':return 't '+fmt(f.now,4)+' s · '+f.contacts+t(' contacts',' 接触点');
    case 'ranger':return f.range.map(v=>v||'–').join(' ')+' mm';
    case 'imu':return 'VQF · '+z[30]+' µs';
    case 'pressure':case 'hw_pressure_sample':return 'ADC '+f.adc.join(' ');
    case 'sample':case 'measure_contacts':return 'x '+fmt(f.q[0],3)+' m · z '+fmt(f.q[2],3)+' m';
    case 'evaluate':case 'evaluate_circuit':return f.result?.metrics.success?t('Pass','通过'):t('Fail','失败');
    case 'finish':return '2 kHz → 250 Hz';
    case 'walking_metrics':return (f.result?.rhythm?.cycles??0)+t(' cycles',' 个周期');
    case '_summary':return t('Roll range ','侧摆范围 ')+fmt(f.result?.rhythm?.median?.roll_range_deg,3)+'°';
    case 'evaluate_gait':return fmt(f.result?.metrics.gait_score)+' / 100';
    default:return '';
  }
}
const main=new Set([
  'hw_set_mode','settings','hw_drive_init','hw_network_init','eye_render','hw_network_measure',
  'hw_sensors','expose','hw_control','hw_see','hw_corridor','hw_commands','hw_network_dispatch',
  'hw_network_step','integrate','measure_contacts','evaluate','evaluate_circuit','evaluate_gait'
]);

function focusList(f,visited,single){
  const priority={
    start:['hw_set_mode'],measure:['hw_network_measure'],decode:['hw_sensors'],expose:['expose'],
    eye_render:['eye_render'],encode:['hw_commands'],see:['hw_see'],dispatch:['hw_network_dispatch'],
    motor:['hw_network_step'],integrate:['integrate'],score:['evaluate'],rhythm:['walking_metrics'],
    ...(single?{sample:['measure_contacts']}:{})
  };
  const cycle=['tumble','jump','observe_bar','hw_probe','hw_select_speed','hw_look','hw_servo',
               'feedback','hw_control'];
  const pick=order=>order.map(key=>visited.findIndex(p=>p.name===key)).find(i=>i>=0);
  const branch=pick(cycle);
  const active=pick(priority[f.last]||cycle)??visited.length-1;
  return {branch,active};
}

export function callRecords(files,t,labels){
  const location=bind(files);
  return (f,cfg,idx,single)=>{
    const visits=[];
    for(const [parent,id,n] of f.paths){
      const caller=visits[parent-1];
      const entry=location(id,caller);
      visits.push({...entry,n,path:(caller?caller.path+' › ':'')+entry.name});
    }
    for(const [path,file,line,n] of f.result?.calls||[]){
      visits.push({path,file,line,n,name:path.split(' › ').at(-1)});
    }
    const {branch,active}=focusList(f,visits,single);
    return {
      active,visits:visits.map((v,i)=>{
        const value=hint(f,cfg,labels,t,v.name,idx);
        const label=v.path+(v.n>1?' ×'+v.n:'');
        return {
          ...v,sourceLine:v.line,line:i,owner:v.path,calls:[{path:v.path,n:v.n}],
          value:value||v.n+t(' calls',' 次调用'),label,code:files[v.file][v.line-1].trim(),
          major:main.has(v.name)||i===branch||i===active,
        };
      })
    };
  };
}
