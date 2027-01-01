import {inset,menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {layouts,paints,revisions,sizes} from './inputs.js';
import {request} from './source.js';
import {inspector} from './inspector.js';
import {comparison} from './comparison.js';

export {settings} from './inputs.js';

export function controls(ctx){
  const {panel,t,options,send,reload}=ctx,{revision,layout,paint}=options;
  const bench=panel.querySelector('.bench');
  bench.classList.add('green-j');
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=new URL('style.css',import.meta.url);panel.append(css);
  function change(key,value,palette=paint){
    const url=new URL(location.href),p=url.searchParams;
    p.set('revision',revision);p.set('layout',layout);p.set('paint',palette);
    p.set(key,value);p.delete('line');p.delete('task');
    history.replaceState(null,'',url);reload();
  }
  const select=menus(ctx,change);
  function type(r){
    if(r==='yq')return t('fixed','固定');
    if(r==='301'||r==='306')return t('shape','形状');
    if(r==='304'||r==='308')return t('wrist','手腕');
    return t('area','面积');
  }
  select('revision',t('Program','程序'),revisions.map(r=>[r,r.toUpperCase()+' · '+type(r)]),revision);
  select('paint',t('Paint on J','J 的颜色'),paints.map((p,i)=>[p,t(['Blue J','Red J','Green J'][i],['蓝 J','红 J','绿 J'][i])]),paint);
  const group=i=>i<6?t('Still','静态'):t('Moves','扰动');
  const start=select('layout',t('YQ start','YQ 开局'),layouts.map((n,i)=>[n,'#'+n+' · '+group(i)]),layout);
  const size=panel.querySelector('.program-size');
  size.textContent=sizes[revisions.indexOf(revision)].toLocaleString('en-US')+' B';
  size.title=t('UTF-8 size of the Python file executed here.','这里执行的 Python 源文件大小，按 UTF-8 字节计。');
  panel.querySelector('.blurb').textContent=t(
    'Switch 301 and 302 on the same green J. Inspect the masks after the first image. These are independent YQ starts. The original study published hashes for different layouts.',
    '在相同的绿 J 场景对比 301 和 302。首帧之后可查看掩码。这里独立使用 YQ 开局，原研究为另一批布局发布了摘要值。');
  const sensor=inset(panel,t),mark=sourceTrace(panel,t,revision==='yq'?'compact.py':revision+'.py');
  const focus=document.createElement('button');
  focus.type='button';focus.className='gj-jump';focus.disabled=true;
  focus.textContent=['304','308'].includes(revision)?t('First wrist','首次腕图判断'):t('First choice','首次判断');
  focus.onclick=()=>send('checkpoint');
  const eye=inspector(panel,t,options,sensor);
  const record=comparison(ctx,type,(id,palette)=>change('revision',id,palette));
  return {
    request(loading,signal){
      signal.addEventListener('abort',()=>globalThis.CSS?.highlights?.delete('gj-source-branch'),{once:true});
      return request(options,loading,t,change,signal);
    },
    liveSource:true,
    mount(){
      sensor.mount();
      eye.mount();panel.querySelector('.viewport').append(focus);
      focus.disabled=false;
    },
    hide:sensor.hide,
    paint(s){
      const p=s.paired;
      mark(p.visits,p.line);
      if(p.seed)start.title='YQ #'+layout+' · '+group(layouts.indexOf(layout))+' · '+t('seed ','种子 ')+p.seed;
      eye.paint(s);
      record(s);
    }
  };
}
