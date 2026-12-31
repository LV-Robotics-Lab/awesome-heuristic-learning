import {files,read,link} from './source.js';

// A cross-reference into the pinned upstream source. These anchors explain
// the corresponding formula. Only the JavaScript runs in this browser.
const regions={
  pelvis:['sim',37,39],sense:['sim',41,53],attitude:['rules',43,50],safety:['rules',51,61],
  feet:['estimate',25,38],goal:['rules',88,98],balance:['rules',99,123],correct:['rules',124,127],
  smooth:['rules',214,230],queue:['sim',59,59],score:['sim',61,66],apply:['sim',70,78],
  step:['sim',79,79],end:['sim',82,87]
};
const live={
  pelvis:['episode',101,104],sense:['episode',106,108],attitude:['controller',163,167],
  safety:['controller',168,170],feet:['controller',172,174],goal:['controller',175,176],
  balance:['controller',177,179],correct:['controller',180,181],smooth:['controller',182,184],
  queue:['episode',111,112],score:['episode',113,115],apply:['episode',118,119],
  step:['episode',120,122],end:['episode',92,96]
};
const scripts=['episode','controller','motion','conditions','math'];
const local=k=>new URL('./'+k+'.js',import.meta.url).href;
const name=k=>scripts.includes(k)?k+'.js':files[k][0].split('/').at(-1);
async function sourceOf(key,signal){
  if(!scripts.includes(key))return read(key,signal);
  const response=await fetch(local(key),{signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  return response.text();
}

export function bindSource({raw,scroller,task,render,signal},t){
  const bar=document.createElement('div'),select=document.createElement('select');
  const stamp=document.createElement('button');
  bar.className='g1-files ct-files';stamp.className='ct-anchor';
  select.setAttribute('aria-label',t('Published and running files','原始文件与执行文件'));
  const add=(title,entries)=>{
    const group=document.createElement('optgroup');
    group.label=title;
    for(const k of entries)group.append(new Option(name(k),k));
    select.append(group);
  };
  select.append(new Option(t('Follow C++','对应的 C++'),'auto'),new Option(t('Follow JavaScript','执行的 JavaScript'),'live'));
  add(t('CodeTrack originals','CodeTrack 原版'),['rules','estimate','constants','sim','setup','prepare','parameters']);
  add(t('Running here','本站执行文件'),scripts);
  bar.append(select,stamp);raw.before(bar);
  const store=new Map(),loading=new Set(),failed=new Set();
  let showing='',tag='',oldNode=null,prior='',activeKey;
  const clear=()=>globalThis.CSS?.highlights?.delete('ct-line');
  signal?.addEventListener('abort',clear,{once:true});
  function line(anchor,force){
    if(!anchor||anchor[0]!==showing){clear();return}
    const [,first,end]=anchor;
    const node=raw.firstChild;
    if(!force&&oldNode===node&&prior===tag)return;
    oldNode=node;prior=tag;
    const a=node.textContent.split('\n'),before=a.slice(0,first-1).join('\n').length+(first>1?1:0);
    if(end>a.length||node.nodeType!==3)return;
    const range=new Range();
    range.setStart(node,before);range.setEnd(node,a.slice(0,end).join('\n').length);
    if(globalThis.Highlight&&CSS.highlights)CSS.highlights.set('ct-line',new Highlight(range));
    const box=range.getBoundingClientRect(),windowBox=scroller.getBoundingClientRect();
    if(force||box.top<windowBox.top+bar.offsetHeight||box.bottom>windowBox.bottom)
      scroller.scrollTop+=box.top-windowBox.top-bar.offsetHeight-16;
  }
  function update(force=false){
    if(raw.hidden||signal?.aborted){
      clear();oldNode=null;
      if(raw.isConnected&&scripts.includes(showing)){
        raw.closest('.bench').parentElement.querySelector('.original-link').href=link('rules');
      }
      return;
    }
    const mode=select.value,auto=mode==='live'||mode==='auto';
    const here=(mode==='live'||scripts.includes(mode)?live:regions)[tag];
    const key=auto?(here?.[0]||(mode==='live'?'controller':'rules')):mode;
    activeKey=key;
    const related=here&&here[0]===key;
    stamp.hidden=!related;
    if(related){
      stamp.textContent=name(key)+' · L'+here[1]+(here[2]!==here[1]?'–'+here[2]:'');
      stamp.title=t('Scroll to the corresponding calculation','定位到对应计算');
    }
    if(!store.has(key)){
      if(showing!==key||raw.firstChild!==oldNode){
        task.raw='';task.source=scripts.includes(key)?local(key):link(key);
        showing=key;render();clear();oldNode=raw.firstChild;
      }
      if(failed.has(key)){
        raw.firstChild.textContent=t('Unavailable. Use the source link below.','原文加载失败，请打开下方链接。');
        return;
      }
      raw.firstChild.textContent=t('Loading ','正在获取 ')+name(key)+'…';
      if(loading.has(key))return;
      loading.add(key);
      sourceOf(key,signal).then(text=>store.set(key,text),()=>failed.add(key)).finally(()=>{
        loading.delete(key);
        if(activeKey===key&&!signal?.aborted)update(true);
      });
      return;
    }
    if(key!==showing||task.raw!==store.get(key)){
      showing=key;
      task.raw=store.get(key);task.source=scripts.includes(key)?local(key):link(key);
      task.language=scripts.includes(key)?'JavaScript':key==='parameters'?'64 × float64':
        ['prepare','setup'].includes(key)?'Python':'C++';
      render();scroller.scrollTop=0;
      raw.closest('.bench').querySelector('.watch output').textContent=task.language;
    }
    if(scripts.includes(key))raw.querySelector('a').textContent=t('Open running file','打开执行文件');
    line(here,force);
  }
  select.onchange=()=>{failed.clear();update(true)};stamp.onclick=()=>update(true);
  return current=>{tag=current;update()};
}
