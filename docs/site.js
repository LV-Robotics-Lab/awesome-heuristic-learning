'use strict'
const {entries,media,samples,scopes,related}=window.catalog;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
let zh = params.get('lang')==='zh';
const localMedia = location.protocol==='file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let category='all';
let evidence=Object.hasOwn(scopes,params.get('scope'))?params.get('scope'):'all';
const meanings={
  all:['What changed after a trial? Open an entry to see the evidence.','一次实验后，什么发生了变化？打开条目可查看依据。'],
  named:['The authors use the term for this project or experiment.','作者在实验或项目中使用了 Heuristic Learning 一词。'],
  loop:['A coding agent tests a decision rule, revises it using task feedback and runs it again.','编程智能体根据任务反馈修改决策程序，再次执行验证。这里按过程归类。'],
  imitation:['Demonstrations supply targets or statistics for fitting the program.','程序利用示范中的动作目标或统计量拟合参数。'],
  search:['An optimizer tests and replaces parts of a rule using a training score.','优化器按训练得分比较、替换规则中的片段。'],
  wsp:['The model tests weight edits and uses the results to revise a neural network.','模型测试权重改动的效果，再根据结果修改神经网络。'],
  model:['The input is a known pump command. The model predicts the sensor reading.','输入已知的水泵指令，模型预测传感器读数。'],
  benchmark:['A test for controllers. Each submission has its own development history.','基准评测控制器。各项提交的开发过程需要分别核实。'],
  unknown:['Public descriptions or code give limited evidence of how feedback changed the program.','可查到方法说明或最终程序，反馈如何改变程序的证据有限。']
};
function changeScope(value){
  evidence=value;
  const url=new URL(location.href);
  if(value==='all')url.searchParams.delete('scope');
  else url.searchParams.set('scope',value);
  try{history.replaceState(null,'',url)}catch(_){}
  filters();renderList();
}
$('#scope').onchange=ev=>changeScope(ev.target.value);

const tr=(en,cn)=>zh?cn:en, pick=a=>a[+zh];
const groups={all:['All','全部'],control:['Robotics','机器人'],jepa:['Solved JEPA & related','Solved JEPA 专题'],recognition:['Recognition','识别'],generation:['Generation','生成'],dynamics:['Dynamics','动力学'],games:['Games','游戏'],weights:['Weight space','权重空间'],algorithms:['Learning algorithms','学习算法'],discovery:['Benchmarks','策略评测'],essays:['Essays','文章'],live:['Runnable','可运行'],video:['With video','有视频']};
const labels=window.catalog.labels;
const paths={play:'M6 4 20 12 6 20Z',plus:'M4 12h16M12 4v16',expand:'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',arrow:'M4 12h16m-7-7 7 7-7 7',code:'m8 6-6 6 6 6m8-12 6 6-6 6',book:'M12 6C9 4 5 4 2 4v15q6-1 10 1 4-2 10-1V4c-3 0-7 0-10 2v14',chart:'M3 20h18M5 16l5-8 4 6 6-11'};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" class="ico '+k+'"><path d="'+paths[k]+'"/></svg>';
function localizedLink(url,label){
  if(zh&&url==='https://trinkle23897.github.io/beating-neural-nets/#en-llms')return url.replace('#en-','#zh-');
  if(zh&&url.startsWith('https://xuyangzz.github.io/'))return url.replace('so101-sim-to-real.html','so101-sim-to-real.zh.html').replace('.en.html','.html');
  if(zh||label==='中文'||!url.startsWith('https://trinkle23897.github.io/beating-neural-nets/'))return url;
  return url.replace('#zh','#en');
}
const external=(link,name)=>'<a target="_blank" rel="noopener noreferrer" href="'+localizedLink(link,name)+'">'+name+'</a>';
const heading=e=>e.name[+zh];
const sourceLabel=l=>zh?(labels[l]||l):l;
const format=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const pastNames=new Map([['pong100','pong'],['pong-pixels','pong'],['cruzr-pin','cruzr-assembly']]);
const item=id=>entries.find(e=>e.id===(pastNames.get(id)??id))||related.find(e=>e.id===id);
const hasFilm=e=>e.id==='pixel'||e.media?.some(k=>media[k].kind==='video')||e.films?.some(v=>['x','video','gif','webp'].includes(v.kind));
const variant=id=>Object.hasOwn(window.catalog.variants,id)?window.catalog.variants[id]:null;
const live=id=>location.protocol!=='file:'&&Object.hasOwn(window.labCases,(id==='go'||id==='go-check')?'go63':id==='ant'?'envpool':variant(id)?.demo||id);
// A preset can also be the default for a standalone module.
const liveFragment=id=>live(id)&&(!variant(id)||variant(id).demo===id);
function runLink(id){
  const v=variant(id);
  return v?tr('?','?lang=zh&')+v.query+'#'+v.demo:'#'+(id==='go'?'go63':id);
}
const dlg=$('dialog');
function drawWave(){
  const o=$('#wave');
  // Each cross-section follows the same periodic path with a small phase offset.
  let p='';
  for(let i=0;i<70;i++){
    const t=i/69, a=t*Math.PI*2, x=54+394*t, y=113+27*Math.cos(a-.41)-5*Math.sin(2*a),
      rx=31+14*Math.sin(1.65*a+.4),ry=63+14*Math.cos(a+1.1)+11*Math.sin(2*a+.5),
      rotate=42*Math.sin(a+.32)-15;
    p+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" transform="rotate('+rotate+' '+x+' '+y+')"/>';
  }
  o.innerHTML='<g stroke="#fc5120" stroke-width="1.36" fill="none">'+p+'</g>';
}
function drawDigit(canvas,sample,orange=false){
  canvas.width=28;canvas.height=28;
  const ctx=canvas.getContext('2d'), data=ctx.createImageData(28,28);
  sample.pixels.forEach((value,i)=>data.data.set(orange?[250,79,25,value]:[25,25,24,value],4*i));
  ctx.putImageData(data,0,0);
}
function gallery(){
  $('.gallery').innerHTML=entries.filter(e=>e.cover).map((e,i)=>{
    const isPlot=e.id==='tanks';
    const picture=e.id==='mnist'?'<div class="digit-grid">'+[7,2,1,0,4,9,5,8,6,3,11,12].map(x=>'<canvas data-digit="'+x+'"></canvas>').join('')+'</div>':
      '<img class="picture" src="'+(isPlot||!localMedia?'assets/'+e.cover+'.svg':'media/preview/'+e.cover+'.jpg')+'" alt="">';
    const caption=[tr('Unitree Dex5-S','Unitree Dex5-S'),tr('BrainCo Revo3','BrainCo Revo3'),tr('Three classifiers','三个识别程序'),tr('State prediction','状态预测')][i];
    const metric=isPlot?tr('80 B weights','80 B 参数'):e.size;
    return '<button data-open="'+e.id+'" class="card" aria-label="'+tr('Open ','查看')+heading(e)+'">'+
    '<span class="image '+e.cover+'">'+picture+'<span class="round">'+icon(isPlot?'expand':'play')+'</span></span>'+
    '<span class="card-info"><strong>'+heading(e)+'</strong><span>'+caption+'<i></i><code>'+metric+'</code></span></span></button>'
  }).join('');
  $$('.digit-grid canvas').forEach(c=>drawDigit(c,samples[+c.dataset.digit],[2,5,6].includes(+c.dataset.digit)));
  for(const cover of ['pen','ball']){
    const el=$('.'+cover+' .picture');
    if(!el)continue;
    const loadPoster=()=>{
      const frame=document.createElement('span'), img=new Image();
      frame.className='picture poster';
      img.alt='';
      img.onload=()=>{frame.append(img);el.replaceWith(frame)};
      img.src=media[cover==='pen'?'unitree':'revo3'].poster;
    };
    if(localMedia){
      el.onerror=()=>{el.onerror=null;el.src='assets/'+cover+'.svg';loadPoster()};
    }else loadPoster();
  }
}
function filters(){
  $('#scope').replaceChildren(...Object.entries({all:['All methods','全部方法'],...scopes}).map(([k,v])=>new Option(pick(v),k,false,k===evidence)));
  $('#scope-detail').textContent=pick(meanings[evidence]);
  $('#filters').innerHTML=Object.entries(groups).map(([k,a])=>'<button data-filter="'+k+'" aria-pressed="'+(k===category)+'">'+pick(a)+'</button>').join('');
}
function renderList(){
  const terms=$('#search').value.trim().toLowerCase().split(/\s+/);
  const visible=entries.filter(e=>{
    if(evidence!=='all'&&e.scope.kind!==evidence)return false;
    const line=[e.name,e.scope.why,scopes[e.scope.kind],e.category,groups[e.category],e.author,e.summary,e.year,e.size,e.label,e.detail,e.note,Object.keys(e.links)].flat().join(' ').toLowerCase();
    return (category==='all'||e.category===category||(category==='jepa'&&e.topic==='solved-jepa')||(category==='live'&&live(e.id))||(category==='video'&&hasFilm(e)))&&terms.every(q=>line.includes(q));
  });
  const more=related.filter(e=>evidence==='all'&&
    (category==='all'||category===e.category||category==='live'&&live(e.id)||category==='video'&&hasFilm(e))&&
    terms.every(q=>[e.name,e.author,e.summary,e.detail,e.category,groups[e.category]].flat().join(' ').toLowerCase().includes(q)));
  $('#related').hidden=!more.length;
  $('.related-count').textContent=more.length;
  if(terms.some(Boolean)||category==='live')$('#related').open=more.length>0;
  $('.related-items').innerHTML=more.map(e=>'<button data-open="'+e.id+'"><b>'+heading(e)+'</b><span>'+e.author+(live(e.id)?' · '+tr('Runnable','可运行'):'')+(hasFilm(e)?' · '+tr('Video','原视频'):'')+'</span><span>'+pick(e.summary)+'</span></button>').join('');
  $('#total').textContent=visible.length;
  $('#results').textContent=visible.length+tr(' entries',' 条结果');
  $('#list').innerHTML=visible.map(e=>{
    const k=e.id==='tanks'?'chart':e.media||e.films||e.id==='pixel'?'play':e.category==='essays'?'book':'code';
    const [link,url]=Object.entries(e.links)[0];
    return '<article><button class="entry" data-open="'+e.id+'"><span class="row-icon">'+icon(k)+'</span>'+
      '<span class="title"><b>'+heading(e)+'</b><small>'+e.author+'</small></span>'+
      '<span class="tag">'+pick(groups[e.category])+'</span><span class="summary">'+pick(e.summary)+'</span><time>'+e.year+'</time></button>'+
      '<div class="go">'+(live(e.id)?'<a class="run-link" href="'+runLink(e.id)+'">'+icon('play')+(e.id==='lambda-star'?tr('Check','核对'):e.id==='go'?tr('Play','对弈'):tr('Run','运行'))+'</a>':external(url,sourceLabel(link)))+'</div></article>'
  }).join('')||'<div class="empty">'+tr('No entries match these filters.','未找到匹配的条目。')+' <button id="reset">'+tr('Clear filters','清除筛选')+'</button></div>';
}
function indexHref(anchor=''){
  return (location.protocol==='file:'?'jiayi/index.html':'./jiayi/')+tr('','?lang=zh')+(anchor?'#'+anchor:'');
}
function guideHref(dir){
  return './'+dir+'/'+(location.protocol==='file:'?'index.html':'')+tr('','?lang=zh');
}
function flightTable(edits,video){
  const columns=tr(['Video','Policy edit','Lines','Finish rate','Lap'],['时间','策略修改','行数','完赛率','单圈']);
  const rows=edits.map(({at,edit,lines,finish,lap,change})=>
    '<tr><td>'+external(video+'?t='+at,format(at)+(Number.isInteger(at)?'':String(at%1).slice(1))+' ↗')+'</td><th scope="row"><b>'+(edit??tr('Final','终版'))+'</b> '+pick(change)+'</th>'+
    '<td>'+lines+'</td><td>'+finish+'%</td><td>'+(lap==null?'—':lap+' s')+'</td></tr>').join('');
  return '<table class="flight-edits"><caption>'+tr('Watch each version on Bilibili','点击时间在 B 站查看对应版本')+'</caption>'+
    '<thead><tr>'+columns.map(c=>'<th scope="col">'+c+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>';
}
function flightExperiments(){
  const link=(query,name)=>'<a href="?'+tr('','lang=zh&amp;')+query+'#flight-lab">'+name+' ↗</a>';
  const columns='&amp;airSeed=40&amp;navMap=open&amp;navCount=24&amp;navSpeed=6&amp;navPatrol=4';
  return '<section class="flight-compare"><h3>'+tr('Try a decision in each task','查看每类任务中的一次决策')+'</h3>'+
    '<p>'+link('airSeed=43010&amp;flyAt=84&amp;flyOp=15',tr('Race','竞速'))+' '+
    tr('Step through a forecast. Only the simulated copy moves until the pilot commits to a route.',
      '单步查看预飞。选定路线之前，只有用于试算的飞行器副本在动。')+'</p>'+
    '<p>'+link('airSeed=43010&amp;airGust=5&amp;flyAt=162',tr('Wind test','侧风实验'))+' '+
    tr('At 1.62 s the two aircraft are 24 cm apart. Advance 50 ms to see the fixed commands miss gate 2.',
      '1.62 秒时两架飞机已经相距 24 厘米。再走 50 毫秒，看看固定油门的一架怎样撞到第二道门。')+'</p>'+
    '<p>'+link('airTask=dynamic_depth'+columns+'&amp;navAt=379',tr('Avoid','避障'))+' '+
    tr('At 7.570 s the depth pilot hits a moving column. Run ','深度版在 7.570 秒撞上移动柱。切换到')+
    link('airTask=dynamic_lidar'+columns+'&amp;navAt=379',tr('LiDAR','激光雷达'))+
    tr(' with the same 24 columns, or choose Compare to try all four programs.','查看同一刻的飞行位置，或点击“对比”运行全部四套程序。')+'</p>'+
    '<p>'+link('airTask=tracking&amp;navCue=missing',tr('Pursue','追踪'))+' '+
    tr('The target is in view, but the latest update is missing. Check the age of the last measurement.',
       '目标还在视野里，这一拍却没收到更新。看看上一次测量距今多久。')+'</p>'+
    '<p>'+link('airTask=depth&amp;navMap=rooms&amp;navAt=120',tr('Explore','探索'))+' '+
    tr('Compare the two depth programs in Rooms. Only one maps 95% of the reachable space before time runs out.',
      '用深度相机探索房间。两套程序中，只有一套在限时内覆盖了 95% 的可达空间。')+'</p></section>';
}
function flightComparisons(){
  const link=(query,name)=>'<a href="?'+tr('','lang=zh&amp;')+query+'">'+name+' ↗</a>';
  return '<section class="flight-compare"><h3>'+tr('Try other open-source flight controllers','运行其他开源飞控')+'</h3>'+
    '<p>'+link('flight=perf&amp;course=official&amp;airSeed=43010&amp;airGust=5&amp;flyAt=162#flight-lab',tr('QuadRace · Wind test','QuadRace · 侧风实验'))+' '+
    tr('Xijie Huang’s controller reads two gates at 100 Hz. Under the same gust one aircraft corrects its four throttles while the other repeats its original commands.',
      'Xijie Huang 的飞控每秒读取 100 次状态和两道门的信息。遇到同一阵风，一架飞机重算四路油门，另一架按原样放指令。')+'</p>'+
    '<p>'+link('control=drone&amp;policy=live&amp;seed=250000#kori-locomotion','LSY Drone Racing')+' '+
    tr('Watch the pilot correct its route when a gate moves.','看第二扇门偏离地图后，飞控怎样修正航线。')+'</p>'+
    '<p>'+link('q4Mode=slit&amp;q4At=2193&amp;q4Cam=slot#q4flight',tr('Q4 · 94 mm slit','Q4 · 94 毫米横缝'))+' · '+
    link('q4Mode=slit-tight&amp;q4At=5313&amp;q4Cam=slot#q4flight',tr('93 mm slit','93 毫米横缝'))+' '+
    tr('The same controller clears the first gap by 0.401 mm and clips the second frame.','同一飞控在第一种开口里只剩 0.401 毫米净空，第二种就会擦到门框。')+'</p></section>';
}
function studyLink(e){
  if(e.id==='kori')return '<a class="notes-run" href="'+guideHref('experiments')+'">'+tr('Browse 39 tasks ↗','浏览 39 项任务 ↗')+'</a>';
  if(e.topic==='solved-jepa')return '<a class="notes-run" href="'+guideHref('jepa')+'#'+e.id+'">'+tr('Compare JEPA policies ↗','JEPA 策略对比 ↗')+'</a>';
  const section={bnn:'studies',lbg:'studies',ant:'controls',envpool:'controls',cifar100:'vision',imagenet:'studies',pong:'atari',breakout:'atari',doom:'studies',montezuma:'studies',classic:'studies',pen:'grips',go:'studies'}[e.id];
  if(e.id==='pong')return '';
  if(e.id==='breakout')return '<a class="notes-run" href="'+indexHref()+tr('?','&amp;')+'game=Breakout#atari">'+
    tr('Compare all 62 vision scores ↗','核对两版视觉策略的 62 局得分 ↗')+'</a>';
  return section?'<a class="notes-run" href="'+indexHref(section)+'">'+tr('Explore Jiayi Weng’s experiments ↗','查阅 Jiayi Weng 的实验索引 ↗')+'</a>':'';
}
// A downloaded list doesn't have the repository's assets or sibling files.
function portableReadme(markdown){
  const repo=$('header .repo').href;
  const raw=repo.replace('https://github.com/','https://raw.githubusercontent.com/')+'/main/';
  return markdown.replace('src="docs/assets/mark.svg"','src="'+raw+'docs/assets/mark.svg"')
    .replace(/\]\((?!https:\/\/|#)([^)\s]+)\)/g,(_,file)=>
      ']('+(file.endsWith('.md')?repo+'/blob/main/':raw)+file+')');
}
function render(){
  $('#source-index').href=indexHref();
  for(const a of $$('[data-guide]'))a.href=guideHref(a.dataset.guide);
  document.documentElement.lang=tr('en','zh-CN');
  $$('[data-en]').forEach(el=>el.textContent=tr(el.dataset.en,el.dataset.zh));
  $('#lang span').textContent=tr('中文','EN');
  $('#essay').href=location.protocol==='file:'?'essay/index.html':'./essay/';
  $('#close').ariaLabel=tr('Close','关闭');
  $('#search').placeholder=tr('Search collection','搜索项目、作者或任务');
  $('#search').ariaLabel=$('#search').placeholder;
  const md=$('#markdown');
  if(md.href.startsWith('blob:')) URL.revokeObjectURL(md.href);
  md.download=tr('README.md','README.zh-CN.md');
  md.href=URL.createObjectURL(new Blob([portableReadme(pick(window.catalog.markdown))],{type:'text/markdown;charset=utf-8'}));
  if(location.protocol==='file:'){
    $('.gallery').hidden=false;
    $('#lab').textContent=tr('Offline media · Start the preview server for live execution.','离线媒体 · 启动本地预览服务器即可运行程序。');
    gallery();
  }
  filters(); renderList();
}
function mediaLabel(k){
  const names={breakout:tr('Essay clip','文章片段'),'pen-spin':tr('Blog','作者博客'),unitree:tr('X post','X 原帖'),revo3:tr('X post','X 原帖'),'revo-gif':tr('Repository GIF','仓库 GIF'),cranmer154:'154 B · NumPy',solstice147:'147 B · NumPy',solstice130:'130 B · Jelly'};
  if(names[k])return names[k];
  if(k.includes('score'))return k.match(/score(\d+)/)[1]+tr(' points',' 分');
  if(k.startsWith('d1_'))return 'D1 · Basic';
  if(k.startsWith('d3_'))return 'D3 · Battle';
  return tr('Replay','回放');
}
// Read just the saved PNG in the pinned notebook. No notebook code runs in the page.
async function notebookPlot(source){
  const raw=source.replace('https://github.com/','https://raw.githubusercontent.com/').replace('/blob/','/');
  const response=await fetch(raw,{credentials:'omit'});
  if(!response.ok)throw new Error('Notebook unavailable');
  const notebook=await response.json();
  const png=notebook.cells[2].outputs[0].data['image/png'];
  return new Blob([Uint8Array.from(atob(png),s=>s.charCodeAt(0))],{type:'image/png'});
}
function clearPlayer(){
  const video=$('#player video,#player audio'), plot=$('#player .plot-view');
  if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
  if(plot?.href.startsWith('blob:'))URL.revokeObjectURL(plot.href);
}
function setPlayer(e,k,autoplay=true){
  clearPlayer();
  if(k.startsWith('film-')){
    const f=e.films[Number(k.slice(5))],stage=$('#player');
    $$('.choices button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.media===k));
    stage.replaceChildren();
    const isX=f.kind==='x',url=zh&&f.zhUrl?f.zhUrl:f.url;
    const el=document.createElement(isX?'iframe':['gif','webp'].includes(f.kind)?'img':f.kind);
    if(isX){
      el.title=heading(e)+' · '+pick(f.label);
      el.referrerPolicy='no-referrer';
      el.allowFullscreen=true;
      el.src='https://platform.twitter.com/embed/Tweet.html?dnt=true&lang='+tr('en','zh-cn')+'&id='+f.source.split('/').pop();
    }else{
      if(f.kind==='audio'){el.controls=true;el.preload='metadata';el.setAttribute('aria-label',pick(f.label))}
      else if(f.kind==='video'){el.controls=true;el.playsInline=true;el.preload='metadata';el.muted=true}
      else el.alt=heading(e)+' · '+pick(f.label);
      el.onerror=()=>{
        if(!el.isConnected)return;
        el.remove();
        const note=document.createElement('p');note.className='note';
        note.textContent=tr('The embedded file did not load. Open the author’s source below.','嵌入文件加载失败，请从下方进入作者原始页面。');stage.prepend(note);
      };
      el.src=url;
    }
    stage.append(el);
    const note=document.createElement('div');note.className='caption';
    note.innerHTML='<span>'+(isX?tr('If X is blocked, open the original post.','若 X 嵌入受限，请打开原帖。'):pick(f.label))+'</span>'+
      external(f.source,isX?tr('View on X ↗','原帖 ↗'):tr('Source ↗','出处 ↗'))+
      (f.policy?external(f.policy,tr('Policy ↗','策略 ↗')):'')+
      (isX?'':external(url,tr('Original ↗','原文件 ↗')));
    stage.append(note);
    if(f.note){const detail=document.createElement('p');detail.className='note';detail.textContent=f.note;stage.append(detail)}
    if(autoplay&&f.kind==='video')el.play().catch(()=>{});
    return;
  }
  const m=media[k], isClip=m.kind==='video', isPlot=m.kind==='plot', url=localMedia?'media/'+m.file:m.url;
  $$('.choices button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.media===k));
  const stage=$('#player');
  const original=localMedia?'<a class="save" href="'+url+'" download>'+tr('Original','原文件')+'</a>':
    isPlot?'':external(url,tr('Original','原文件'));
  stage.innerHTML=(isClip?'<video playsinline controls preload="none" muted></video>':'<img alt="'+(isPlot?tr('Measured and predicted tank output voltage','水箱输出电压实测值与预测值'):heading(e))+'">')+
    '<div class="caption"><span>'+(isPlot?tr('Notebook output · PNG','笔记本输出 · PNG'):m.width+' × '+m.height+' &nbsp; '+format(m.seconds))+'</span>'+
    external(m.source,isPlot?tr('Notebook','笔记本'):tr('Source','来源'))+original+'</div>';
  const el=stage.firstChild;
  const failed=()=>{
    if(!el.isConnected)return;
    if(localMedia&&!isPlot&&!el.dataset.retried){
      el.dataset.retried='1';
      stage.querySelector('.save').outerHTML=external(m.url,tr('Original','原文件'));
      el.src=m.url;
      if(isClip&&autoplay)el.play().catch(()=>{});
      return;
    }
    clearPlayer();
    stage.querySelector('.chapters')?.remove();
    stage.querySelector('.caption')?.remove();
    (isPlot?el.parentElement:el).outerHTML='<div class="empty">'+external(m.source,tr('View the original on the author’s page','前往作者页面查看原件'))+'</div>';
  };
  el.onerror=failed;
  if(isPlot){
    const zoom = document.createElement('a');
    zoom.className='plot-view';
    zoom.href=url; zoom.target='_blank'; zoom.rel='noopener';
    zoom.title=tr('Open full-size plot','查看原图');
    el.replaceWith(zoom);zoom.appendChild(el);
    if(localMedia)el.src=url;
    else notebookPlot(m.source).then(blob=>{
      if(el.isConnected)el.src=zoom.href=URL.createObjectURL(blob);
    }).catch(failed);
  }else{
    if(isClip){
      el.style.aspectRatio=m.width+'/'+m.height;
      const poster=k==='pen-spin'?media.unitree.poster:m.poster;
      if(poster&&!localMedia)el.poster=poster;
      if(!autoplay&&!el.poster)el.preload='metadata';
    }
    el.src=url;
    if(isClip&&autoplay)el.play().catch(()=>{});
  }
  if(e.id==='breakout'){
    const changes=[
     tr('The controller keeps the ball alive but falls into a loop.','能持续接球，却陷入没有新得分的循环。'),
     tr('An offset after a long dry spell changes the bounce.','长时间没有得分时，稍微偏移接球位置，改变反弹方向。'),
     tr('A shorter lead helps the paddle intercept fast, low balls.','对低位快球减少提前量，避免挡板移动过头。'),
     tr('Correcting late paddle drift clears the last bricks.','修正后期挡板漂移，清除最后几块砖。')];
    const msg=document.createElement('p');msg.className='note';msg.textContent=k==='breakout'?tr('This short clip accompanies the essay. The four full runs come from Learning Beyond Gradients.','这是文章配套的短片。另四段完整录像来自 Learning Beyond Gradients。'):changes[e.media.indexOf(k)];stage.append(msg);
  }
  const chapters={
    pen:[[0,'Catch','接笔'],[21,'Code','代码'],[41,'Eight poses','八个手势'],[48,'Thicker pen','粗笔测试']],
    cranmer154:[[0,'Predictions','识别'],[12,'Program','程序'],[23,'Weights','权重']],
    solstice147:[[0,'Compression','压缩'],[7,'Test digits','测试样本'],[11,'Errors','误判']],
    solstice130:[[0,'Jelly','Jelly'],[6,'Disagreements','分歧'],[12,'Errors','误判']]
  }[e.id==='pen'?'pen':k];
  if(chapters){
    const jumps=document.createElement('div');jumps.className='chapters';
    jumps.innerHTML=chapters.map(([sec,en,cn])=>'<button data-time="'+sec+'"><code>'+format(sec)+'</code> '+tr(en,cn)+'</button>').join('');
    jumps.onclick=ev=>{const b=ev.target.closest('button');if(b){el.currentTime=+b.dataset.time;el.play().catch(()=>{})}};
    stage.append(jumps);
  }
}
function sampleGrid(){
  $('#examples').innerHTML='<h3>'+tr('Compare two decisions','对照两个程序的判断')+'</h3><div id="sample-row"></div><div id="digits">'+samples.map((s,i)=>'<button data-index="'+i+'" aria-label="'+tr('Test image ','测试图片 ')+s.index+'"><canvas></canvas></button>').join('')+'</div>'+
    '<small>'+tr('Ten agreements and five disagreements. Indices start at zero.','前十张都答对，后五张有分歧。样本索引从 0 开始。')+'</small>';
  $$('#digits canvas').forEach((c,i)=>drawDigit(c,samples[i]));
  const choose=i=>{
    const s=samples[i];
    $('#sample-row').innerHTML='<div><canvas></canvas><small>#'+s.index+'</small></div>'+
      [[tr('Label','真值'),s.label],['154 B',s.p154],['147 B',s.p147]].map(([label,value])=>'<div><small>'+label+'</small><b class="'+(value===s.label?'right':'wrong')+'">'+value+'</b></div>').join('');
    drawDigit($('#sample-row canvas'),s);
    $$('#digits button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  };
  $('#digits').onclick=ev=>{const b=ev.target.closest('button');if(b)choose(+b.dataset.index)};
  choose(12);
}
function why(e){
  if(e.scope.kind==='reference')return '<div class="evidence"><h3>'+tr('Related source','相关资料')+'</h3><p>'+pick(e.scope.why)+'</p></div>';
  const evidence=e.scope;
  return '<div class="evidence"><h3>'+tr('How it works','方法与依据')+'</h3>'+
    '<p>'+pick(evidence.why)+' '+external(evidence.source,tr('Evidence ↗','依据 ↗'))+'</p></div>';
}
function armRecordings(entry,initial,autoplay){
  const stage=$('.clip-selectors'),group=document.createElement('select'),clip=document.createElement('select');
  const tasks={
    overview:tr('Overview','总览'),
    slots:tr('Bar transfer','双槽移杆'),
    rings:tr('Ring stacking','双环套杆'),
    cube:tr('Cube to plate','方块入盘')
  };
  const recording=entry.films.find(f=>f.clip===initial)||entry.films[0];
  group.setAttribute('aria-label',tr('SO-101 task','SO-101 任务'));
  clip.setAttribute('aria-label',tr('Original recording','原始录像'));
  for(const [value,name] of Object.entries(tasks))group.add(new Option(name,value));
  group.value=recording.clip.split('/')[0];
  function fill(){
    clip.replaceChildren();
    entry.films.forEach((f,i)=>{
      if(f.clip.split('/')[0]===group.value)clip.add(new Option(pick(f.label),String(i)));
    });
  }
  fill();
  clip.value=String(entry.films.indexOf(recording));
  function change(){
    const key=entry.films[+clip.value].clip;
    hashTo('notes-so101'+(key==='overview'?'':'/'+key));
    setPlayer(entry,'film-'+clip.value,true);
  }
  group.onchange=()=>{fill();change()};
  clip.onchange=change;
  stage.append(group,clip);
  setPlayer(entry,'film-'+clip.value,autoplay);
}
function citation(body){
  body.innerHTML=`<h2 id="dialog-title">${tr('Cite this collection','引用本合集')}</h2>
    <p>${tr('Use this citation for the collection or our browser implementations. Please also cite the original authors of any method, dataset or result you use.','使用本合集或网页复现时可引用下列条目。涉及具体方法、数据集或实验结果时，请同时引用原作者的工作。')}</p>
    <pre class="bibtex" tabindex="0" aria-label="BibTeX"></pre>
    <div class="links cite-links"><button type="button" data-copy>${tr('Copy BibTeX','复制 BibTeX')}</button>
    <a href="awesome-heuristic-learning.bib" download>${tr('Download .bib','下载 .bib')}</a>
    <span role="status"></span></div>`;
  const block=body.querySelector('.bibtex'),status=body.querySelector('[role=status]');
  block.textContent=window.catalog.bibtex;
  body.querySelector('[data-copy]').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(block.textContent);
      status.textContent=tr('Copied','已复制');
    }catch{
      const range=document.createRange();
      range.selectNodeContents(block);
      const selection=getSelection();
      selection.removeAllRanges();selection.addRange(range);
      status.textContent=tr('Text selected. Use ⌘C or Ctrl+C.','文字已选中，可按 ⌘C 或 Ctrl+C 复制。');
    }
  };
}
function openItem(key,autoplay=true,recording=''){
  const e=item(key);
  const body=$('#content');
  if(!e&&key!=='about'&&key!=='citation')return;
  if(key==='citation')citation(body);
  else if(key==='about'){
    body.innerHTML='<h2 id="dialog-title">'+tr('About Heuristic Learning','关于 Heuristic Learning')+'</h2>'+
    '<p>'+tr('Explore how code can replace neural networks. A program can encode a decision as a formula, a search procedure or a sequence of rules. A neural network may still help write the program. Once written, the program can run on its own.','探索如何用代码替代神经网络。公式、搜索过程或一组规则都可以表示决策。神经网络可以参与编写程序，写好的程序可以独立运行。')+'</p>'+
    '<p>'+tr('Jiayi Weng calls the process of improving a program through feedback Heuristic Learning. A policy is the rule the program uses to choose an action. For example, a paddle can aim for the point where a ball will land. A missed catch can reveal a bounce the rule overlooks.','Jiayi Weng 将根据反馈改进程序的过程称为 Heuristic Learning（启发式学习）。Policy（策略）指程序选择动作的规则。比如，球拍可以向球的预计落点移动。一次漏接可能暴露出规则漏算了一次反弹。')+'</p>'+
    '<p>'+tr('A controller makes a sequence of decisions. A classifier can make just one. Give it an image, let it choose a digit and award one point for a correct answer. Average reward then equals accuracy.','控制器连续做决策，分类器也可以看作只做一次决策。输入图像，选择数字，答对得 1 分，答错得 0 分，平均回报就等于准确率。')+'</p>'+
    '<p>'+tr('A dynamics model answers a different question. Given an input, how will the system change? The tank model predicts a sensor reading given the pump command. The experiment supplies the command.','动力学模型回答另一个问题。给定输入，系统怎样变化？水箱实验预先给出水泵指令，模型只预测水位传感器的读数。')+'</p>'+
    '<p>'+tr('Entries link to an executable method, source material or a documented experiment. Byte counts describe different things across tasks. Results are from the linked authors or benchmarks unless a separate calculation is identified.','本页收录可追溯到具体程序、原文或实验的工作。不同任务的字节统计范围有所区别。除标明独立复算的项目外，结果来自作者或所链接的测评。')+'</p>'+
    '<p>'+tr('Open Calls in Live trace to see which steps ran and which functions they called. Repeated visits keep their own values. Some programs run as expanded JavaScript. Python demos such as Fetch and Adroit show visits to the original source. In Go matches, Engine calls shows how the browser invokes the compiled player.','在「逐行执行」里打开「调用」，可按顺序查看执行过的步骤、调用的函数和每次访问的值。部分程序在浏览器中运行展开的 JavaScript。Fetch、Adroit 等 Python 演示会标出执行过的原始代码。围棋对弈中的「引擎调用」展示浏览器实际调用编译版棋手的过程。')+'</p>'+
    '<div class="links">'+external('https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/REPRODUCTIONS.md',tr('Reproduction notes','复现说明'))+external(item('bnn').links[tr('Essay','中文')],'Beating Neural Nets with Code')+external(item('lbg').links.Essay,'Learning Beyond Gradients')+'</div>';
  } else {
    const groupsOfClips=e.id==='pixel'?pixelArchive(e,window.catalog.pixel,tr):null;
    const attached=[...(e.media||[]),...(e.films||[]).map((_,i)=>'film-'+i)];
    const filmLabel=k=>k.startsWith('film-')?pick(e.films[Number(k.slice(5))].label):mediaLabel(k);
    body.innerHTML='<div class="kicker">'+pick(groups[e.category])+' &nbsp; / &nbsp; '+e.year+'</div><h2 id="dialog-title">'+heading(e)+'</h2><div class="byline">'+e.author+(e.size&&e.id!=='mnist'?' &nbsp; · &nbsp; '+e.size:'')+'</div>'+
      (e.id==='go'&&live('go63')?'<button class="notes-run" data-run="go63">'+icon('play')+tr('Choose an opponent','选择对手')+'</button>':'')+
      (live(e.id)?'<button class="notes-run" data-run="'+e.id+'">'+icon('play')+(e.id==='four-cv'?'Fashion-MNIST':e.id==='lambda-star'?tr('Check commands','核对指令'):e.id==='go'?tr('Watch self-play','观看自弈'):tr('Run in browser','浏览器运行'))+'</button>':'')+
      (e.id==='four-cv'&&live('omni')?'<button class="notes-run" data-run="omni">'+icon('play')+'Omniglot</button>':'')+
      (e.id==='go'&&live('go63')?'<a class="notes-run" href="'+tr('?','?lang=zh&amp;')+'goRound=9&amp;goCompare=8&amp;goPly=8#go63">'+tr('Compare rounds','迭代对照')+'</a>':'')+
      (e.id==='go'&&live('go-check')?'<button class="notes-run" data-run="go-check">'+icon('play')+tr('Verify a game','核对原局')+'</button>':'')+
      studyLink(e)+(e.id==='pong'?'<section class="pong-studies"></section>':'')+why(e)+
      (attached.length?'<h3>'+tr('Original media','作者原始演示')+'</h3>':'')+
      (groupsOfClips||e.id==='so101'?'<div class="clip-selectors"></div>':attached.length>1?'<div class="choices">'+attached.map(k=>'<button data-media="'+k+'">'+filmLabel(k)+'</button>').join('')+'</div>':'')+
      (attached.length?'<div id="player"></div>':'')+
      (e.metric?'<h3>'+pick(e.metric)+'</h3>':'')+(e.id==='pong'?'':'<p>'+pick(e.summary)+'</p>')+
      (e.detail?'<p>'+pick(e.detail)+'</p>':'')+(e.id==='mnist'?'<div id="examples"></div>':'')+
      (e.flightEdits?flightTable(e.flightEdits,e.links.Bilibili):'')+
      (e.note?'<p class="note">'+pick(e.note)+'</p>':'')+
      (e.flightEdits?flightComparisons():e.id==='flight-lab'?flightExperiments():'')+'<div class="links">'+Object.entries(e.id==='pong'?{Report:e.links.Report,History:e.links.History}:e.links).map(([l,u])=>external(u,sourceLabel(l))).join('')+'</div>';
    if(attached.length&&e.id!=='so101')setPlayer(e,attached[0],autoplay);
    if(e.id==='so101')armRecordings(e,recording,autoplay);
    else if(groupsOfClips)pixelSelector($('.clip-selectors'),groupsOfClips,k=>setPlayer(e,k),tr);
    else if(attached.length>1)$('.choices').onclick=ev=>{const b=ev.target.closest('button');if(b)setPlayer(e,b.dataset.media)};
    if(e.id==='mnist')sampleGrid();
    if(e.id==='pong')pongStudies(e,key);
  }
  dlg.showModal();dlg.scrollTop=0;
  document.body.classList.add('locked');
}
function hashTo(id){
  const url=new URL(location.href);url.hash=id;
  try{history.replaceState(null,'',url)}catch(_){}
}
let previous='';
function openByClick(id){
  previous=location.hash;
  hashTo(live(id)?'notes-'+id:id);
  openItem(id)
}
window.addEventListener('notes',e=>openByClick(e.detail));
document.addEventListener('click',ev=>{
  const run=ev.target.closest('[data-run]');
  if(run&&variant(run.dataset.run)){
    const target=new URL(runLink(run.dataset.run),location.href);
    if(target.search!==location.search){location.assign(target);return}
    previous=target.hash;
    dlg.close();
    window.dispatchEvent(new CustomEvent('selectdemo',{detail:previous.slice(1)}));
    return;
  }
  if(run){previous='#'+run.dataset.run;dlg.close();window.dispatchEvent(new CustomEvent('selectdemo',{detail:run.dataset.run}));return}
  const b=ev.target.closest('[data-open],[data-filter],#reset');
  if(!b)return;
  if(b.dataset.open)openByClick(b.dataset.open);
  else{category=b.dataset.filter||'all';if(b.id==='reset'){$('#search').value='';changeScope('all')}else{filters();renderList()}}
});
$('#close').onclick=()=>dlg.close();
dlg.onclick=ev=>{if(ev.target===dlg)dlg.close()};
dlg.onclose=()=>{clearPlayer();$('#content').replaceChildren();document.body.classList.remove('locked');hashTo(previous)};
$('#about').onclick=()=>openByClick('about');
for(const button of $$('[data-cite]'))button.onclick=()=>openByClick('citation');
$('#search').oninput=renderList;
document.addEventListener('keydown',ev=>{
  if(ev.key==='/'&&!dlg.open&&!ev.target.closest('textarea,input,select,[contenteditable]')&&!ev.metaKey&&!ev.ctrlKey){
    ev.preventDefault();$('#search').focus()
  }
});
$('#lang').onclick=()=>{
  zh=!zh;const url=new URL(location.href);url.searchParams.set('lang',tr('en','zh'));
  try{history.replaceState(null,'',url)}catch(_){}
  render();window.dispatchEvent(new CustomEvent('language'));
};
drawWave();render();
function followFragment(){
  const id=location.hash.slice(1);
  if(liveFragment(id))return;
  if(id==='related')$('#related').open=true;
  if(id.startsWith('notes-so101/')){
    previous='';
    if(dlg.open)clearPlayer();
    openItem('so101',false,id.slice('notes-so101/'.length));
  }else if(id.startsWith('notes-')&&item(id.slice(6))){
    previous=liveFragment(id.slice(6))?'#'+id.slice(6):'';
    openItem(id.slice(6),false);
  }else if(item(id)||id==='about'||id==='citation'){
    previous='';
    if(dlg.open)clearPlayer();
    openItem(id,false);
  }else if(dlg.open){
    previous=location.hash;
    dlg.close();
  }
}
window.addEventListener('hashchange',followFragment);
followFragment();

// One task, three protocols. Only measured scores appear in this reference.
function pongStudies(entry,key){
  const box=$('.pong-studies'),{scores,versions,commit}=window.catalog.pong;
  const t=tr;
  const modes=[t('Game memory','读取内存'),t('Pixels','读取画面'),t('100 rounds','百轮实验')];
  const author='https://github.com/zpjbtdjm/pong-heuristic-learning/blob/'+commit+'/';
  box.innerHTML='<p>'+pick(entry.summary)+'</p><div role="group" aria-label="'+t('Experiment','实验')+'" class="choices">'+
    modes.map(name=>'<button type="button">'+name+'</button>').join('')+'</div><div class="protocol"></div>';
  const content=box.querySelector('.protocol');
  const buttons=[...box.querySelectorAll('.choices button')];
  const version=label=>String(label).padStart(3,'0');
  function draw(mode){
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===mode)));
    if(mode===0){
      content.innerHTML='<h3>Jiayi Weng · Learning Beyond Gradients</h3><p>'+
        t('The controller reads ball and paddle positions from game memory, predicts the intercept and chooses the next move. Running the original evaluator with seed 0 returned +21 on one game.',
          '程序从游戏内存读取球和球拍的位置，预测交点，再决定往哪个方向移动。原评估程序在种子 0 上跑一局，复测得到 +21。')+'</p>'+
        '<div class="links">'+external(entry.links.Code,t('RAM policy','内存策略'))+
        external('https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/lbg/README.md#learning-beyond-gradients',t('Reproduction','复现方法'))+'</div>';
    }else if(mode===1){
      const href=indexHref().split('#')[0]+t('?','&')+'game=Pong#atari';
      content.innerHTML='<h3>EnvPool · 1.4.0</h3><p>'+
        t('This policy locates the ball in a stack of processed frames or a raw RGB image. It estimates velocity across frames and accounts for wall bounces. The published test scored +21 on all 31 starts for each input format.',
          '程序从预处理后的多帧画面或原始 RGB 图像找球。连续帧给出球速，预测中会考虑墙面反弹。作者分别用两种输入测试，每种 31 个起点，均得 +21。')+'</p>'+
        '<div class="links">'+external(entry.links.Control,t('Vision policy','视觉策略'))+
        '<a href="'+href+'">'+t('Compare both inputs','对比两种输入')+' ↗</a></div>';
    }else{
      const unique=Object.keys(scores).map(Number).sort((a,b)=>a-b);
      content.innerHTML='<h3>zpjbtdjm · '+t('First to 11','先得 11 分获胜')+'</h3><p>'+
        t('The program gets coordinates and their changes. The 100 snapshots contain 19 distinct rules. Each ran on the same 30 seeds with the original evaluator. Select a round and a seed to inspect its score.',
          '程序读取坐标和坐标的变化量。100 轮存档里有 19 份不同的策略，均用原评测器跑了同一组 30 个种子。选择轮次和种子查看比分。')+'</p>'+
        '<div class="pong-picks"><label>'+t('Round','轮次')+'<select class="pong-round">'+unique.map(i=>{
          const end=versions.lastIndexOf(i)+1;
          return '<option value="'+i+'">'+version(i)+(end===i?'':'–'+version(end))+'</option>';
        }).join('')+'</select></label><label>'+t('Seed','种子')+'<select class="match-seed">'+
        scores[1].map((_,i)=>'<option>'+i+'</option>').join('')+'</select></label></div>'+
        '<div class="match-results" role="status"></div><div class="links"></div>';
      const round=content.querySelector('.pong-round'),seed=content.querySelector('.match-seed');
      const read=()=>{
        const n=Number(round.value),games=scores[n],i=Number(seed.value);
        const wins=games.filter(([p,q])=>p>q).length,mean=games.reduce((s,[p,q])=>s+p-q,0)/games.length;
        content.querySelector('.match-results').innerHTML=[
          [t('Score','本局比分'),games[i].join('–')],
          [t('Wins','获胜局数'),wins+' / 30'],
          [t('Mean margin','场均净胜分'),(mean>0?'+':'')+mean.toFixed(2)]
        ].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
        content.querySelector('.links').innerHTML=external(author+'policy_archive/'+version(n)+'/pong_policy.py',t('Rule','规则')+' '+version(n))+
          (n===versions[99]?external(author+'eval_traces/pong_policy_trace_'+String(i+1).padStart(2,'0')+'.md',t('Original game log','原始对局记录')):'')+
          external(entry.links.Tests+'/scores.csv',t('All 570 runs','全部 570 局'));
      };
      round.value=String(versions[99]);round.onchange=seed.onchange=read;read();
    }
  }
  buttons.forEach((button,i)=>button.onclick=()=>{draw(i);hashTo(i===2?'notes-pong100':i===1?'notes-pong-pixels':'notes-pong')});
  draw(key==='pong100'?2:key==='pong-pixels'?1:0);
}
