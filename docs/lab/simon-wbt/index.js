import {view} from '../program-view/view.js?v=line2';
import {assets} from '../boneseed/source.js';
import {stage} from '../boneseed/scene.js';
import {repo,rev} from './core.js';
import {guide,loop} from './guide.js';

const fixed=(v,d=2)=>Number(v).toFixed(d);
export function mount(context){
  const {tr:t}=context;
  const options=(labels)=>Object.entries(labels).map(([k,label])=>'<option value="'+k+'">'+label+'</option>').join('');
  view(context,{id:'simon-wbt',style:new URL('./style.css',import.meta.url),link:repo+'/tree/'+rev,
    top:'<span class="simon-title">SIMON-WBT</span><select class="swbt-test" aria-label="'+t('Experiment','实验条件')+'">'+
      options({0:t('Original · 10 s','原示例 · 10 秒'),80:t('Extra push · +80 N','附加侧推 · +80 N'),'-80':t('Extra push · −80 N','附加侧推 · −80 N')})+'</select>',
    html:'<div class="swbt-view" data-mode="pair"><canvas aria-label="'+t('G1 whole-body tracking','G1 全身跟踪')+'"></canvas>'+
      '<output class="swbt-time"></output><div class="swbt-camera"><select class="swbt-layout" aria-label="'+t('View','视图')+'">'+
      options({pair:t('Side by side','并排'),overlay:t('Overlay','叠加'),only:t('Robot only','仅仿真')})+'</select>'+
      '<button class="swbt-home">'+t('Recenter','居中')+'</button></div>'+
      '<label class="swbt-line"><input type="checkbox">'+t('By line','逐条播放')+'</label>'+
      '<span class="swbt-ref">'+t('Reference','参考动作')+'</span><span class="swbt-sim">'+t('Simulation','仿真结果')+'</span><output class="swbt-force"></output></div>'+
      '<div class="swbt-details"><div class="swbt-angles"><select class="swbt-joint" aria-label="'+t('Joint','关节')+'"></select>'+
      [t('Reference','参考角'),t('Measured','实测角'),t('Target','目标角')].map((x,i)=>'<div>'+x+'<output class="swbt-a'+i+'">—</output></div>').join('')+
      '</div><div class="swbt-errors"><select class="swbt-stat" aria-label="'+t('Errors','误差统计')+'">'+
      options({average:t('Mean error','平均误差'),errors:t('Frame error','本帧误差')})+'</select>'+
      [t('Base XY','骨盆 XY'),t('Height','高度'),t('Palms','双掌')].map((x,i)=>'<div>'+x+'<output class="swbt-e'+i+'">—</output></div>').join('')+
      '</div></div>',
    note:t('SIMON-WBT · The G1 tracks a synthetic motion using the exact pelvis pose and up to one second of preview. Drag to orbit.',
      'SIMON-WBT · G1 使用精确骨盆位姿与最多一秒的动作预览，跟踪公式生成的动作。拖动旋转视角。'),
    loading:t('Loading G1 and the planner…','载入 G1 和规划器…'),cycles:true,showInitial:true,delay:12,chunk:90,seekChunk:90,
    traceNote:t('Each cycle groups four physics steps. Selected Python lines show the original operations adapted in C. Counts come from calls in the running Wasm module.',
      '每轮包含四个物理步。所选 Python 源码行对应移植到 C 的操作，次数来自 Wasm 模块运行时的实际调用。'),
    worker:new URL('./worker.js',import.meta.url),bind});
}

function jointName(id,t){
  const words={left:'左',right:'右',hip:'髋',knee:'膝',ankle:'踝',waist:'腰',shoulder:'肩',elbow:'肘',wrist:'腕',pitch:'俯仰',yaw:'偏航',roll:'侧倾'};
  return t(id[0].toUpperCase()+id.slice(1).replaceAll('_',' '),id.split('_').map(w=>words[w]||w).join(''));
}
function bind({$,t,signal,start,note,fail}){
  const params=new URLSearchParams(location.search),force=$('.swbt-test'),joint=$('.swbt-joint'),stat=$('.swbt-stat');
  const layout=$('.swbt-layout'),vp=$('.swbt-view'),canvas=$('.swbt-view canvas'),order=guide(t);
  const angles=[0,1,2].map(i=>$('.swbt-a'+i)),errs=[0,1,2].map(i=>$('.swbt-e'+i));
  const line=$('.swbt-line input');
  const tick=Number(params.get('simonTick')),jn=Number(params.get('simonJoint')??3);
  let files,latest,renderer;
  function draw(){
    if(!latest)return;
    const {snapshot:s,measure:m,pos}=latest,j=joint.value===''?3:+joint.value;
    if(renderer){
      renderer.update(s,j,true,layout.value);canvas.style.visibility='';
    }
    vp.dataset.mode=layout.value;
    $('.swbt-time').textContent=fixed(s.time)+' s';
    $('.swbt-force').textContent=pos>=7&&m[9]?(m[9]>0?'+':'')+m[9]+' N · Y':'';
    [s.goal[j],s.angles[j],s.ctrl?.[j]].forEach((v,i)=>angles[i].textContent=v==null?'—':fixed(v,3)+' rad');
    errs.forEach((el,i)=>el.textContent=s.time?fixed(s[stat.value][i]*100,3)+' cm':'—');
  }
  $('.swbt-home').onclick=()=>renderer?.home();
  joint.onchange=stat.onchange=layout.onchange=draw;
  force.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.delete('simonTick');history.replaceState(history.state,'',url);
    start({push:+force.value});
  };
  return {
    files(info){
      files=info.files;
      return Object.fromEntries(Object.entries(files).map(([key,text])=>[key,{title:key.split('/').at(-1),text,link:repo+'/blob/'+rev+'/'+key}]));
    },
    program(){return {size:'50 Hz',file:loop,lines:order.map(([key,n,title,desc],i)=>[i+1,title,desc,key])}},
    statement(i,key){
      const n=order[i-1][1]-1;
      const lines=files[key].split('\n');
      return lines.slice(n,n+({2:2,4:2,5:13}[i]||1)).map(x=>x.split('#')[0].trim()).join(' ');
    },
    sourceLine(i){return order[i-1][1]},
    ready(){
      assets(signal).then(info=>{
        if(signal.aborted)return;
        info.scene.joints.forEach((id,i)=>joint.add(new Option(jointName(id,t),i)));
        joint.value=String(Number.isInteger(jn)&&jn>=0&&jn<29?jn:3);
        renderer=stage(canvas,{...info,initial:{ref:[0,0,0]}},signal);draw();
      }).catch(e=>{if(!signal.aborted)fail(e.message)});
      return {push:+force.value};
    },
    byLine(){return line.checked},
    delay(){return line.checked?320:12},
    landmark(){return tick>0?e=>e.cycleEnd&&e.cycle>=tick:null},
    value(e){
      const m=e.measure,s=e.snapshot;
      switch(e.pos){
        case 1:return 'Z '+fixed(m[2],4)+' m';
        case 2:return m[0]+' × 68 · '+fixed(m[1],3)+' rad/s';
        case 3:return m[3]+t(' frames',' 帧');
        case 4:return ((m[4]&15)*5)+' ms · '+fixed(m[5],4)+' m';
        case 5:return 'advance × '+e.advance;
        case 6:return t('L knee ','左膝 ')+fixed(s.ctrl[3],4)+' rad';
        case 7:return '4 × 5 ms · '+fixed(s.time)+' s'+(m[9]?' · '+m[9]+' N':'');
        case 8:return m[11]+t(' contacts',' 个接触点');
        case 9:case 10:return Array.from(e.pos===9?s.errors:s.average,x=>fixed(x*100,3)).join(' / ')+' cm';
      }
    },
    paint(e,c){
      latest=e;
      if(!e){
        canvas.style.visibility='hidden';
        for(const el of [...angles,...errs])el.textContent='—';
        $('.swbt-time').textContent=$('.swbt-force').textContent='';
        note(c.push?t('Extra test · We push the torso along world Y from 3.00 to 3.10 s. The reference and controller stay the same.',
          '附加测试 · 3.00 到 3.10 秒沿世界 Y 轴推动躯干。参考动作和控制器与原示例相同。'):
          t('SIMON-WBT · A formula generates the motion. The tracker reads the exact pelvis pose and up to one second of preview.',
          'SIMON-WBT · 公式生成参考动作。跟踪器读取精确骨盆位姿与最多一秒的动作预览。'));
        return;
      }
      draw();
    }
  };
}
