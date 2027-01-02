import {view} from '../program-view/view.js';
import {tree} from './source.js';
import {program} from './steps.js';
import {studio} from './scene.js';

export function mount(context){
  let local;
  context.signal.addEventListener('abort',()=>local?.abort(),{once:true});
  function switchTo(sphere){
    const url=new URL(location.href);
    if(sphere)url.searchParams.set('cloth','sphere');else url.searchParams.delete('cloth');
    history.replaceState(null,'',url);
    const full=!!context.panel.querySelector('.bench.expanded');
    local.abort();open(sphere);context.onFrame?.();
    if(full)context.panel.querySelector('.enlarge').click();
    context.panel.querySelector('.hd-picker').focus({preventScroll:true});
  }
  function open(sphere){
    local=new AbortController();
    experiment({...context,signal:local.signal},sphere,switchTo);
  }
  open(new URL(location.href).searchParams.get('cloth')==='sphere');
}

function experiment(c,sphere,switchTo){
  const {tr:t}=c;
  const top='<select class="hd-picker" aria-label="'+t('Cloth experiment','布料实验')+'">'+
    '<option value="hang">'+t('Two pins · 24 × 24','双角悬挂 · 24 × 24')+'</option>'+
    '<option value="sphere">'+t('Sphere · 40 × 40','落布覆球 · 40 × 40')+'</option></select>'+
    (sphere?'<button class="hd-loads" aria-pressed="false">'+t('Contact','接触')+'</button>':'')+
    '<button class="hd-grid" aria-pressed="true">'+t('Mesh','网格')+'</button>'+
    '<button class="hd-pace" aria-pressed="false">'+t('By line','逐行')+'</button>';
  const html='<div class="hd-space"><canvas aria-label="'+t('Rotate the cloth or select a vertex','旋转布料视角或点选顶点')+'"></canvas>'+
    '<div class="hd-time"></div><button class="hd-home" aria-label="'+t('Reset camera','重置视角')+'">⌖</button>'+
    '<div class="hd-patch"></div></div><div class="hd-stats">'+
    [t('Step','时间步'),t('Iteration','迭代'),t('Lowest','最低点'),sphere?t('On ball','球面受力点'):t('Edge change','边长变化')].map(s=>'<div><small>'+s+'</small><output>—</output></div>').join('')+'</div>';
  view(c,{
    id:'hedo',top,html,link:sphere?tree.replace('/tree/','/blob/')+'/index.html':tree,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),boot:{sphere},
    delay:sphere?22:9,cycles:true,showInitial:true,followFiles:true,chunk:128,
    loading:t('Verifying the original cloth solver…','正在校验原版布料求解程序…'),
    note:t('Miaowei Wang · Drag to orbit. Select the cloth to inspect a vertex and its immediate neighbors. ',
      'Miaowei Wang · 拖动旋转视角，点选布料查看顶点及一环邻点。')+
      (sphere?t('Contact reveals the vertices pressing on the sphere.','点击接触，显示球面上的受力点。'):t('Edge change is the largest relative stretch or compression in that patch.','边长变化为该区域内最大的相对伸长或压缩。')),
    traceNote:sphere?t('The original driver runs at a fixed 300 Hz simulation step. Calls show JavaScript entry points and calls into the original WebAssembly kernel. Internal binary instructions are not traced.','原驱动程序的仿真步长固定为 1/300 秒。这里显示 JavaScript 入口和对原始 WebAssembly 内核的调用，不含二进制内部指令。'):
      t('Each cycle is one of ten corrections. The driver wraps example.py so each physical step can pause. Counts include named Python functions in the two original files.','每个周期是十次修正中的一次。驱动器封装 example.py 以便每步暂停。次数统计两份原文件内的具名 Python 函数。'),
    bind(a){
      const {$,all,signal}=a,picker=$('.hd-picker'),grid=$('.hd-grid'),pace=$('.hd-pace');
      picker.value=sphere?'sphere':'hang';picker.onchange=()=>switchTo(picker.value==='sphere');
      let stage,files,xyz,contacts,low,last,lastContacts,byLine=false;
      const loads=$('.hd-loads');
      if(loads)loads.onclick=()=>{
        const on=loads.getAttribute('aria-pressed')!=='true';
        loads.setAttribute('aria-pressed',String(on));stage?.showLoads(on);
      };
      const fields=all('.hd-stats output');
      grid.onclick=()=>{
        const on=grid.getAttribute('aria-pressed')!=='true';
        grid.setAttribute('aria-pressed',String(on));stage?.grid(on);
      };
      pace.onclick=()=>{byLine=!byLine;pace.setAttribute('aria-pressed',String(byLine))};
      $('.hd-home').onclick=()=>stage?.home();
      function inspect(i,n,strain){
        $('.hd-patch').textContent='#'+i+' · '+n+t(' links',' 条边')+(sphere?' · '+(100*strain).toFixed(2)+'%':'');
        if(!sphere)fields[3].textContent=(100*strain).toFixed(2)+'%';
      }
      return {
        files(info){files=info.files;return files},
        ready(info){
          stage=studio($('.hd-space canvas'),info.mesh,signal,inspect);
          stage.grid(grid.getAttribute('aria-pressed')==='true');
          if(loads)stage.showLoads(loads.getAttribute('aria-pressed')==='true');
          return {sphere};
        },
        program(){last=undefined;xyz=null;contacts=null;return program(t,sphere)},
        byLine:()=>byLine,
        delay:()=>byLine?220:0,
        sourceLine:p=>p===251?252:p,
        statement(p,path){
          const n=p===251?252:p;
          const text=files[path].text.split('\n')[n-1].trim();
          if(!sphere)return text.split('#')[0].trim();
          if(p===251)return text.slice(text.indexOf('A.res ='));
          if(p===252)return text.slice(text.indexOf('update();'),text.indexOf('k++;'));
          if(p===216)return text.slice(text.indexOf('const e ='),text.indexOf('return e'));
          if(p===266)return text.slice(0,text.indexOf('const bad'));
          if(p===311)return text.split(';')[0]+';';
          if(p===261)return text.slice(2);
          return text.split('//')[0].trim();
        },
        value:e=>e.value,
        received(e){
          if(e.xyz)xyz=e.xyz;else e.xyz=xyz;
          if(e.contacts!=null)contacts=e.contacts;
          e.contacts=contacts;
        },
        paint(e){
          if(!stage)return;
          if(!e||last!==e.xyz||lastContacts!==e.contacts){last=e?.xyz;lastContacts=e?.contacts;low=stage.paint(last,lastContacts)}
          const complete=e&&(sphere?e.pos===261:e.pos===31||e.pos===32);
          const step=e?.step||0;
          $('.hd-time').textContent=(Math.max(0,step-(complete?0:1))/300).toFixed(4)+' s';
          fields[0].textContent=step+' / 150';
          fields[1].textContent=(e?.it||0)+(sphere?'':' / 10');
          fields[2].textContent=low.toFixed(4)+' m';
          if(sphere)fields[3].textContent=String(e?.contacts?.length||0);
        }
      };
    }
  });
}
