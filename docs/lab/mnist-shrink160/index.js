import {view,tag} from '../program-view/view.js';
import {program,value,weights} from './guide.js';
import {tree} from './source.js';
import {unpack} from './engine.js';
import {display,bitmap} from './display.js';
import {ink} from './ink.js';

const id='mnist-shrink160',url=name=>new URL(name,import.meta.url);
export function mount(c){
  const {tr:t}=c;
  const top='<label class="sk-index">#<input type="number" min="0" max="9999" disabled aria-label="'+t('Test index','测试图编号')+'"></label>'+
    '<button class="sk-error" disabled>'+t('Next miss','错例')+'</button><button class="sk-draw" disabled>'+t('Draw','手写')+'</button>';
  const html='<div class="sk-body"><div class="sk-panels">'+
    '<div class="sk-input"><span></span><div><canvas class="sk-x" width="560" height="560"></canvas>'+
    '<canvas class="sk-pad" width="560" height="560" hidden aria-label="'+t('Write a digit','手写一个数字')+'"></canvas>'+
    '<small hidden>'+t('Draw here','在此手写')+'</small></div></div>'+
    '<div class="sk-features"><span class="sk-legend"></span><canvas class="sk-grid" width="320" height="420"></canvas></div>'+
    '<div class="sk-logits"><span class="sk-result"></span><div class="sk-scores"></div></div></div>'+
    '<div class="sk-meta"><output class="sk-equation"></output><button class="sk-weights">'+t('Weights','参数')+'</button></div>'+
    '<canvas class="sk-products" width="640" height="100" aria-label="'+t('Pair products. Use arrow keys to inspect.','特征乘积，可用方向键选择。')+'"></canvas>'+
    '<div class="sk-examples"><div></div><output></output></div></div>'+
    '<dialog class="sk-data"><div>shrink_160_int.dat · 5,576 B<button>'+t('Close','关闭')+'</button></div><pre></pre></dialog>';
  view(c,{id,top,html,worker:url('worker.js'),style:url('style.css'),link:tree,cycles:true,
    showInitial:true,followFiles:true,chunk:128,
    loading:t('Checking the original program and 10,000 MNIST test images…','正在核验原程序和 10,000 张 MNIST 测试图…'),
    traceNote:t('The original Wasm runs once per input. Replay follows captured arrays mapped to the C++ source. Calls show the source hierarchy, including functions inlined by the compiler. A second instance snapshots two temporary arrays before reuse.',
      '原版 Wasm 对每份输入运行一次。按 C++ 源码回看实测数组，调用关系包含被编译器内联的函数。第二个实例在内存重用前保存两组临时数组。'),
    note:t('Sai Kham Hein · Enter a test index from 0 to 9,999, inspect an error or draw your own digit. Select a product to highlight both contributing regions. The accuracy covers the test set only.',
      'Sai Kham Hein · 输入 0 至 9,999 的测试编号、查看错例或手写数字。点选下方乘积格，在图中查看它使用的两个区域。准确率只统计原测试集。'),
    bind(a){
      const {$}=a,sketch=$('.sk-draw'),number=$('.sk-index input'),mistake=$('.sk-error');
      const x=$('.sk-x'),pad=$('.sk-pad'),tip=$('.sk-input small'),title=$('.sk-input span');
      const data=$('.sk-data'),scene=display(a),strip=$('.sk-examples div');
      const requested=Number(new URL(location.href).searchParams.get('shrinkIndex'));
      let i=Number.isInteger(requested)&&requested>=0&&requested<10000?requested:0;
      let info,params,drawing=false;
      const menu=c.digitPicker(id);
      menu.selectedOptions[0].textContent='Shrink 160';
      $('.sk-index').before(menu);
      $('.sk-weights').onclick=()=>{a.pause();weights(data,t,params)};
      data.querySelector('button').onclick=()=>data.close();
      const image=k=>info.images.slice(k*784,k*784+784);
      function point(k){
        const u=new URL(location.href);
        if(k>0)u.searchParams.set('shrinkIndex',k);else u.searchParams.delete('shrinkIndex');
        history.replaceState(null,'',u);
      }
      function writing(clear=false){
        a.edit();
        drawing=true;number.value='';title.textContent=t('Handwritten','手写');
        sketch.textContent=t('Clear','清空');
        pad.hidden=false;x.hidden=true;tip.hidden=!clear;
        if(clear)erase();
        for(const b of strip.children)b.ariaPressed='false';
        point(0);
      }
      const erase=ink(pad,()=>writing(),image=>{a.start({image,index:null})});
      sketch.onclick=()=>writing(true);
      const sample=k=>{
        i=k;number.value=i;drawing=false;
        pad.hidden=true;x.hidden=false;tip.hidden=true;sketch.textContent=t('Draw','手写');
        title.textContent=t('Label ','标签 ')+info.labels[k];
        for(const b of strip.children)b.setAttribute('aria-pressed',String(+b.value===k));
        return {index:k,image:image(k)};
      };
      function go(k){a.start(sample(k));point(k)}
      number.onchange=()=>{if(number.value!==''&&number.validity.valid)go(+number.value);else number.value=drawing?'':i};
      number.onkeydown=e=>{if(e.key==='Enter')number.blur()};
      mistake.onclick=()=>go(info.errors.find(k=>k>i)??info.errors[0]);
      return {
        files:meta=>meta.files,
        ready(meta){
          info=meta;params=unpack(meta.packed);
          number.disabled=sketch.disabled=false;mistake.disabled=!meta.errors.length;
          const seen=new Set();
          for(let k=0;seen.size<10;k++){
            if(seen.has(meta.labels[k]))continue;
            seen.add(meta.labels[k]);
            const b=tag(strip,'button');b.value=k;
            b.title='#'+k+' · '+meta.labels[k];b.setAttribute('aria-label',b.title);
            b.append(bitmap(image(k)));b.onclick=()=>go(k);
          }
          $('.sk-examples output').textContent=t('Test ','测试 ')+((10000-info.errors.length)/100).toFixed(2)+'%';
          return sample(i);
        },
        program(config){scene.reset(config.image,params);return program(t)},
        value:e=>value(t,e),byLine:()=>true,
        received:scene.receive,
        paint(e,config){
          if(config?.index===null){
            pad.hidden=false;x.hidden=false;tip.hidden=true;
          }
          scene.paint(e);
        }
      };
    }
  });
}
