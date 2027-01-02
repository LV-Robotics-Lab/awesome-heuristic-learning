import {view} from '../program-view/view.js?v=line2';
import {spec} from './assets.js';
import {guide,readout} from './guide.js';
import {localClip,release} from './clip.js';
import {scene} from './scene.js';
const upstream='https://github.com/Darkness-hy/hl-g1-wbc/';
const terms=upstream+'blob/'+spec.revision+'/THIRD_PARTY_NOTICES.md#2-motion-clip-provenance';
const f=(x,n=3)=>x==null?'—':x.toFixed(n);
const opts=list=>Object.entries(list).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
// Store immutable snapshots only when the represented quantity changes. Seeking to a
// previous call must never pick up a later torque, joint angle, error or command.
function update(s,e){
  const r=e.rawData;
  switch(e.pos){
    case 1:return {plan:e.plan,target:e.target,ref:e.targetJoint,body:e.body,q:e.q,ms:0,frame:0,sum:0};
    case 2:return {...s,sensor:r[3],angle:null,force:null};
    case 3:return {...s,angle:r[1]};
    case 10:return {...s,share:r[0]};
    case 16:return {...s,cmd:r[0],tick:e.cycle};
    case 18:return {...s,force:r.slice(0,2)};
    case 20:return {...s,applied:r[1]};
    case 21:return {...s,body:e.body,q:e.q,ms:r[0],torque:r[2]};
    case 22:return {...s,sensor:r[0]};
    case 23:return {...s,mpjpe:r[2],tilt:r[3]};
    case 24:return {...s,target:e.target,ref:e.targetJoint,ms:Math.round(1000*r[0]),frame:r[1],
      sum:s.sum+r[2],mean:(s.sum+r[2])/e.cycle,fail:r[5]};
    default:return s;
  }
}
export function mount(c){
  const {tr:t}=c,{lines,sourceLine}=guide(t);
  const top='<span class="ding-title">G1 tracking</span><select class="dg-src" disabled aria-label="'+t('Motion','参考动作')+'">'+
    opts({demo:t('Wave · 3 s','挥手 · 3 秒'),c2:t('C2 · local file','C2 · 本地文件')})+
    '</select><select class="dg-trial" disabled aria-label="'+t('Simulation test','仿真条件')+'"></select>';
  const button=(key,label)=>'<button type="button" class="dg-'+key+'">'+label+'</button>';
  const html='<div class="dg-screen"><canvas aria-label="'+t('G1 reference and MuJoCo simulation','G1 参考姿态与 MuJoCo 仿真')+'"></canvas>'+
    '<div class="dg-col dg-ref">'+t('Reference','参考动作')+'<output></output></div>'+
    '<div class="dg-col dg-robot">'+t('Simulation','仿真结果')+'<output></output></div>'+
    '<output class="dg-time"></output><output class="dg-loadsplit"></output><output class="dg-joint"></output><output class="dg-status"></output></div>'+
    '<div class="dg-meter">'+[t('Encoder','编码器'),t('Setpoint','目标角'),t('Motor','力矩'),t('Mean MPJPE','平均 MPJPE')].map((name,i)=>
      '<span><b>'+name+'</b><output>—</output><small>'+['rad','rad','N·m','mm'][i]+'</small></span>').join('')+'</div>'+
    '<div class="dg-tools">'+button('jump','')+button('motors',t('Motors','电机'))+button('home',t('Recenter','居中'))+
      '<label><input type="checkbox" class="dg-slow">'+t('By line','逐条播放')+'</label></div>'+
    '<div class="dg-load" hidden><div class="dg-file"><strong>'+t('C2 · 19.16 s','C2 · 19.16 秒')+'</strong>'+
    '<p>'+t('Two movements, 958 frames. For research and non-commercial reference evaluation only.','两段动作，共 958 帧。仅限研究与非商业参考评测。')+
    ' <a href="'+terms+'" target="_blank" rel="noopener noreferrer">'+t('Terms','使用条款')+' ↗</a></p>'+
    '<p>'+t('Download the original archive, then select it here or drop it on this panel. The file stays in your browser.',
      '下载作者的原始压缩包，在这里选择文件或将其拖入此处。文件仅在浏览器中读取。')+'</p>'+
    '<a href="'+release+'" target="_blank" rel="noopener noreferrer">'+t('Get the archive','下载原始压缩包')+' · 24.8 MB ↗</a>'+
    '<div>'+button('choose',t('Choose archive or NPZ','选择压缩包或 NPZ'))+button('back',t('Back','返回'))+'</div>'+
    '<input type="file" hidden accept=".gz,.tgz,.npz"><output role="status"></output></div></div>'+
    '<div class="dg-inspect" hidden><div class="dg-bar"><strong></strong>'+button('close',t('Close','关闭'))+'</div>'+
    '<div class="dg-table"><table><thead><tr><th>'+t('Joint','关节')+'</th><th>q (rad)</th><th>dq (rad/s)</th><th>Kp</th><th>Kd</th><th>τff (N·m)</th></tr></thead>'+
    '<tbody></tbody></table></div></div>';
  view(c,{id:'ding-g1',top,html,link:upstream+'tree/'+spec.revision+'/'+spec.track,showInitial:true,cycles:true,
    cyclesPerFrame:5,delay:11,chunk:1400,seekChunk:840,followFiles:true,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading MuJoCo and Python for Track C…','正在为 Track C 加载 MuJoCo 和 Python…'),
    note:t('The 586-line controller follows the author’s synthetic wave in MuJoCo. Choose C2 to run the full reference locally. Drag to orbit. Open Motors to see all 29 commands.',
      '586 行控制器在 MuJoCo 中跟踪作者提供的合成挥手动作。选 C2 可在本地运行完整参考动作。拖动旋转视角，点「电机」查看 29 组指令。'),
    traceNote:t('Each control cycle reads sensors, runs PolicyS0.step and takes four 1 ms physics steps. The planner groups its initialization calls by path. By line pauses at each selected statement.',
      '每轮读取传感器，运行 PolicyS0.step，再推进四个 1 毫秒物理步。规划阶段的初始化调用按路径汇总。「逐条播放」会在每个采样语句处停留。'),
    bind(a){
      const {$,all,signal}=a,params=new URLSearchParams(location.search);
      const src=$('.dg-src'),trial=$('.dg-trial'),slow=$('.dg-slow'),screen=$('.dg-screen'),canvas=$('.dg-screen canvas');
      const load=$('.dg-load'),pick=$('.dg-load input'),msg=$('.dg-load output'),inspect=$('.dg-inspect');
      const split=$('.dg-loadsplit'),jump=$('.dg-jump'),home=$('.dg-home'),motors=$('.dg-motors'),status=$('.dg-status'),meter=all('.dg-meter output');
      let files,robot,state,showing,joints,bytes,selected='demo',busy=false,epoch=0;
      const tests=()=>({nominal:t('Nominal','标准'),lat_10ms:t('10 ms delay','延迟 10 ms'),'mu_0.6':t('Friction 0.6','摩擦 0.6'),
        ...(selected==='demo'?{imu_enc_noise:t('Sensor noise','传感器噪声')}:{push_and_noise:t('Push + noise','推力与噪声')})});
      function options(want){
        const choices=tests();
        trial.innerHTML=opts(choices);
        trial.value=Object.hasOwn(choices,want)?want:'nominal';
        src.value=selected;
        jump.textContent=selected==='demo'?t('Mid-wave','挥手中段'):t('Kick','踢腿');
      }
      const config=()=>({clip:selected,caseId:trial.value,bytes:selected==='c2'?bytes:undefined});
      const setUrl=()=>{
        const u=new URL(location.href);
        for(const [k,v] of [['dingClip',selected],['dingCase',trial.value]]){
          if(v==='demo'||v==='nominal')u.searchParams.delete(k);
          else u.searchParams.set(k,v);
        }
        history.replaceState(history.state,'',u);
      };
      function close(){
        ++epoch;busy=false;
        inspect.hidden=load.hidden=true;
        src.disabled=trial.disabled=false;
        src.value=selected;
        msg.textContent='';pick.value='';
      }
      function showFile(){
        a.edit();inspect.hidden=true;load.hidden=false;
        src.disabled=trial.disabled=true;
        $('.dg-choose').focus();
      }
      function change(){
        close();setUrl();a.start(config());
      }
      async function choose(file){
        if(!file||busy)return;
        busy=true;
        const v=++epoch;
        msg.textContent=t('Checking SHA-256…','正在核对 SHA-256…');
        try{
          const data=await localClip(file);
          if(epoch!==v||signal.aborted)return;
          bytes=data;selected='c2';
          src.options[1].textContent=t('C2 · 19.16 s','C2 · 19.16 秒');
          options(params.get('dingClip')==='c2'?params.get('dingCase'):trial.value);change();
        }catch{
          if(epoch!==v||signal.aborted)return;
          pick.value='';busy=false;
          msg.textContent=t('File mismatch. Choose the unmodified v0.1.0 archive or its C2 NPZ.','文件不匹配，请选择未经修改的 v0.1.0 压缩包或其中的 C2 NPZ。');
        }
      }
      src.onchange=()=>{
        if(src.value==='c2'&&!bytes){showFile();return}
        selected=src.value;options(trial.value);change();
      };
      trial.onchange=change;
      $('.dg-back').onclick=()=>{change();src.focus()};
      $('.dg-choose').onclick=()=>pick.click();
      pick.onchange=()=>choose(pick.files[0]);
      load.ondragover=e=>e.preventDefault();
      load.ondrop=e=>{e.preventDefault();choose(e.dataTransfer.files[0])};
      jump.onclick=()=>a.seekTo(e=>e.pos===16&&e.cycle>=(selected==='demo'?375:3445));
      home.onclick=()=>robot?.home();
      motors.onclick=()=>{
        a.pause();inspect.hidden=false;
        $('.dg-close').focus();
      };
      $('.dg-close').onclick=()=>{inspect.hidden=true;motors.focus()};
      a.bench.addEventListener('keydown',e=>{
        if(e.key!=='Escape')return;
        if(!load.hidden){e.preventDefault();$('.dg-back').click()}
        else if(!inspect.hidden){e.preventDefault();$('.dg-close').click()}
      },{signal});
      function table(frame){
        const rows=$('.dg-table tbody');
        $('.dg-bar strong').textContent=t('Command','电机指令')+' #'+frame.tick;
        rows.replaceChildren();
        for(let i=0;i<29;i++){
          const row=rows.insertRow();row.classList.toggle('dg-focus',frame.plan.watch===i);
          row.insertCell().textContent=(i+1)+' '+joints[i].replace(/_joint$/,'');
          for(let k=0;k<5;k++)row.insertCell().textContent=f(frame.cmd[i+29*k],k===2?1:4);
        }
      }
      motors.addEventListener('click',()=>table(showing));
      scene(canvas,signal).then(r=>{
        robot=r;
        if(robot&&showing)robot.show(showing,selected);
      }).catch(e=>{if(!signal.aborted)a.fail(e.message)});
      function paint(e,config){
        motors.disabled=!e?.render?.cmd;jump.disabled=!e;
        if(!e){inspect.hidden=true;screen.classList.add('dg-idle');showing=null;meter.forEach(m=>m.textContent='—');return}
        screen.classList.remove('dg-idle');
        const s=e.render,w=s.plan.watch;
        if(!inspect.hidden&&showing?.cmd!==s.cmd)inspect.hidden=true;
        showing=s;robot?.show(s,config.clip);
        screen.dataset.time=s.ms;
        screen.dataset.cycle=e.cycle;
        screen.dataset.pos=e.pos;
        $('.dg-ref output').textContent=f(s.ref)+' rad';
        $('.dg-robot output').textContent=f(s.q[7+w])+' rad';
        $('.dg-joint').textContent=config.clip==='demo'?t('Right shoulder','右肩'):t('Right knee','右膝');
        $('.dg-time').textContent=f(s.ms/1000)+' s';
        split.hidden=s.share==null;
        if(!split.hidden){
          const left=Math.round(100*s.share);
          split.style.setProperty('--left',left+'%');
          split.classList.toggle('dg-split-hot',e.pos===10);
          split.textContent=t('L ','左 ')+left+'%  '+t('R ','右 ')+(100-left)+'%';
          split.title=t('Target load split, left and right feet','双脚目标竖直负荷分配');
        }
        const info=s.fail?t('Stopped · tilt limit','已停止 · 倾斜超限'):e.last?t('Complete','已完成'):
          s.force?t('Push','推力')+' · '+f(Math.hypot(...s.force),0)+' N':
          e.pos===3?t('Plan ','规划角 ')+f(s.angle)+' rad':
          e.pos===20?t('Demand ','需求 ')+f(s.applied,2)+' N·m':
          e.pos===23?t('Error ','误差 ')+f(s.mpjpe,2)+' mm':
          Math.min(s.frame+1,s.plan.frames)+' / '+s.plan.frames;
        status.textContent=info;status.classList.toggle('dg-fail',!!s.fail);
        const values=[s.sensor,s.cmd?.[w],s.torque,s.mean];
        const hot=({2:0,22:0,16:1,21:2,24:3})[e.pos];
        meter.forEach((m,i)=>{m.textContent=f(values[i],i===2?2:3);m.classList.toggle('dg-hot',i===hot)});
      }
      return {
        files:info=>files=info.files,
        ready(info){
          joints=info.joints;options(params.get('dingCase'));
          src.disabled=trial.disabled=false;
          if(params.get('dingClip')==='c2'){src.value='c2';showFile();return null}
          return config();
        },
        byLine:()=>slow.checked,delay:()=>slow.checked?180:11,
        program(){state=null;return {file:spec.policy,size:'586 SLOC',lines}},
        sourceLine,statement:(pos,path)=>files[path].text.split('\n')[sourceLine(pos)-1].trim(),
        value:(e,config)=>readout(e,config.clip==='demo'?22:9,t),
        received(e){state=update(state,e);e.render=state},paint
      };
    }
  });
}
