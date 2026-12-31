import {view} from '../program-view/view.js';
import {program} from './guide.js';
import {plot,candidates,closest,dimensions} from './plot.js';
import {source,repo,sha} from './manifest.js';

function samples(t){
  return {
    observations:t('Observatory','观测站'),
    ferry:t('Ferry timetable','轮渡时刻表'),
    'regions-jpeg':t('Regional totals','地区汇总'),
    'scan-15':t('Tilted scan','倾斜扫描件'),
    s440:t('15 merges','15 处合并')+' · 440',
    s686:'6 × 5 · 686',s599:'5 × 3 · 599',
    s464:t('No vertical lines','无竖线')+' · 464',
    s521:t('Five rows','五行')+' · 521',
    s551:t('Twelve merges','12 处合并')+' · 551'
  };
}

function layout(t){
  return {
    id:'table-grid',style:new URL('style.css',import.meta.url),link:source,delay:500,chunk:8,
    loading:t('Checking both predictors and starting NumPy…','正在核对两版程序并启动 NumPy…'),
    note:t('Saidgurbuz · Compare table structures without reading the text. Select a cell to see its size or open your own crop.',
      'Saidgurbuz · 无需读取文字即可比较表格结构。点选格子查看合并范围，也可以打开本地表格截图。'),
    top:'<select class="tg-sample" aria-label="'+t('Cropped table','表格图片')+'"></select>'+
      '<select class="tg-model" aria-label="'+t('Table predictor','表格预测程序')+'">'+
      '<option value="hl16k">15,904 B</option><option value="hl1k">996 B</option></select>'+
      '<button class="tg-upload">'+t('Open image','打开图片')+'</button>'+
      '<input class="tg-file" type="file" accept="image/png,image/jpeg" hidden>',
    html:'<div class="tg-stage"><div class="tg-bar"><b></b>'+
      '<button class="tg-plain" aria-pressed="false">'+t('Input','原图')+'</button>'+
      '<span class="tg-turn"></span></div>'+
      '<div class="tg-figure"><canvas tabindex="0" aria-label="'+t('Table grid. Arrow keys select a cell.','表格结构图。方向键可逐格查看。')+'"></canvas>'+
        '<div class="tg-message" role="status" hidden></div></div>'+
      '<div class="tg-metrics"><div class="tg-topline"><strong class="tg-grid"></strong><span class="tg-merged"></span>'+
        '<span class="tg-route"></span></div>'+
      '<div class="tg-scores"><select aria-label="'+t('Inspect a scored cut in pixels','选择要查看得分的像素切线')+'"></select>'+
        '<div class="tg-score"><small>'+t('Base','初始')+'</small><strong></strong></div>'+
        '<div class="tg-score"><small>'+t('Votes','合票')+'</small><strong></strong></div>'+
        '<div class="tg-score"><small>'+t('Final','复核')+'</small><strong></strong></div></div>'+
      '<div class="tg-caption"></div><div class="tg-credit"></div></div></div>',
    bind
  };
}
const size=(w,h)=>w+' × '+h+' px';
const number=n=>n==null?'—':n.toFixed(2);
function bind(ui){
  const {t,$,all,signal}=ui,sample=$('.tg-sample'),model=$('.tg-model'),upload=$('.tg-upload');
  const select=$('.tg-scores select'),scores=$('.tg-scores'),summary=$('.tg-caption');
  const credit=$('.tg-credit'),merged=$('.tg-merged'),file=$('.tg-file'),plain=$('.tg-plain');
  const message=$('.tg-message'),edge=$('.tg-grid'),title=$('.tg-bar b'),list=samples(t);
  const fields=all('.tg-score strong');
  let images={},frames={},config=null,current=null,labels=new Map(),user=null,candidate='';
  for(const [id,name] of Object.entries(list))sample.add(new Option(name,id));
  const opts=[sample,model,upload,plain];
  for(const el of opts)el.disabled=true;
  const mark=(label)=>{summary.textContent=summary.title=label};
  const draw=plot($('.tg-figure canvas'),signal,m=>{
    ui.pause();select.value='';
    const detail=t('Row ','行 ')+(m.i+1)+t(' · column ',' · 列 ')+(m.j+1);
    mark(detail+'   ·   '+m.rs+' × '+m.cs+'   ·   '+size(m.w,m.h));
  });
  const axis=e=>e.axis?t('Columns','列'):t('Rows','行');
  const value=e=>{
    if(e.last)return dimensions(e)+' · '+e.spans.length+t(' merged',' 处合并');
    switch(e.pos){
      case 4:return 'max = '+e.ink;
      case 6:return 90*e.turn+'°';
      case 7:case 197:return size(e.width,e.height);
      case 8:case 13:return e.ink.toLocaleString()+t(' pixels',' 个像素');
      case 17:return axis(e)+' · '+number(e.spacing)+' px';
      case 18:case 21:case 91:return axis(e)+' · '+e.possible.length+t(' cuts',' 条线');
      case 25:return (e.rows.length-1)+t(' rows',' 行');
      case 26:return (e.cols.length-1)+t(' columns',' 列');
      case 27:return e.nodes+t(' IDs',' 个编号');
      case 35:case 84:return e.spans.length+t(' merged',' 处合并');
      case 96:return axis(e)+' · '+e.joins+t(' gaps',' 个缺口');
      case 199:return e.scale+'× · '+e.ink.toLocaleString()+t(' pixels',' 个像素');
      case 202:return e.route==='ruled'?t('Borders found','采用框线'):t('Try more scales','继续多尺度打分');
      case 205:return e.views+t(' views',' 个尺度')+' · '+e.edgePixels+t(' edges',' 个边缘点');
      case 167:return e.axes.map(a=>a.at.length).join(' + ')+' · '+e.axes[0].features+t(' features',' 维特征');
      case 169:case 173:case 174:{
        const row=e.axes[e.axis],arr=row.final||row.consensus||row.native;
        return axis(e)+' · '+arr.filter(n=>n>0).length+'/'+arr.length+' > 0';
      }
      case 175:return axis(e)+' · '+((e.axis?e.cols:e.rows).length-1);
      case 184:case 188:case 189:return axis(e)+' · '+e.positive+'/'+e.candidates+' ≥ 0';
      case 193:return e.accepted.length+t(' joined',' 个区间')+' · '+number(e.score);
      default:return '—';
    }
  };
  function status(text){message.hidden=!text;message.textContent=text}
  function selectCut(e){
    const all=candidates(e);
    const points=e&&[169,173,174,175].includes(e.pos)?all.filter(p=>p.which===e.axis):all;
    scores.hidden=!points.length;
    if(!points.length)return null;
    const a=candidate&&points.find(p=>p.which+'/'+p.at===candidate)||closest(points);
    select.replaceChildren();
    for(const p of points)select.add(new Option((p.which?'x ':'y ')+p.at+' px',p.which+'/'+p.at));
    select.value=a.which+'/'+a.at;
    [a.native,a.consensus,a.final].forEach((n,i)=>{
      fields[i].textContent=number(n);fields[i].dataset.sign=n==null?'':n>0?'keep':'drop';
    });
    return a;
  }
  function paint(e,c){
    current=e;config=c;
    if(!c)return;
    const initial=images[c.sample],raw=plain.getAttribute('aria-pressed')==='true';
    const layer=raw||!e?initial:e.frame==='source'?initial:frames[e.frame];
    const point=selectCut(e);
    title.textContent=raw?t('Input crop','输入原图'):labels.get(e?.pos)||t('Grayscale input','灰度输入');
    $('.tg-turn').textContent=layer?size(layer.width,layer.height):'';
    edge.textContent=dimensions(e)||e?.value||'—';
    merged.textContent=dimensions(e)?(e.last||e.spans.length?e.spans.length+t(' merged',' 处合并'):
      e.accepted.length?e.accepted.length+t(' intervals',' 个区间'):t('Testing spans','合并检查中')):'';
    $('.tg-route').textContent=e?.route==='ruled'?t('Border path','框线分支'):
      e?.route==='votes'?t('Tree votes','决策树'):
      e?.route==='rules'?t('Ink and gaps','笔画和空隙'):'';
    if(layer)ui.bench.dataset.input=initial.digest;
    if(!layer){
      delete ui.bench.dataset.input;
      draw(null,null,null,false);status(t('Loading table pixels…','正在读取表格像素…'));mark('');return;
    }
    status('');
    const showPoint=!!point&&(!e?.last||!!candidate);
    draw(layer,e,showPoint?point:null,raw);
    if(raw)mark(t('Unprocessed input. Press Input to return.','原始灰度输入。再次点击原图可返回。'));
    else if(e?.last&&!candidate)mark(t('Teal marks a merge. Click a cell to inspect it.','青色底纹标出合并区域。点选格子查看范围。'));
    else if(showPoint)mark(point.final!=null?
      (point.final>0?t('The positive score keeps this cut.','复核后得分大于零，保留切线。'):t('The score removes this cut.','得分未超过零，移除切线。')):
      t('The highlighted split is still under review.','橙色标出的候选边界仍在评估中。'));
    else if(e?.pos===199)mark(t('Blue pixels contribute to the ink mask.','蓝色像素进入笔画掩码。'));
    else if(e?.possible)mark(t('Dashed lines are candidates, before selection.','虚线表示尚未筛选的候选边界。'));
    else if(e?.pos===193||e?.pos===84||e?.pos===35)mark(t('A merged region has been added.','新增一处合并区域。'));
    else mark(e?.value||t('The input is a cropped grayscale table.','输入是一张已裁切的灰度表格。'));
    if(e?.last)ui.bench.dataset.structure=JSON.stringify([e.turn,e.rows,e.cols,e.spans]);
    else delete ui.bench.dataset.structure;
  }
  function context(){
    const id=sample.value;
    if(Object.hasOwn(list,id))return {sample:id,model:model.value};
    return {sample:'upload',model:model.value,blob:user};
  }
  function launch(){
    plain.setAttribute('aria-pressed','false');
    const url=new URL(location.href);
    if(url.hash==='#table-grid'){
      if(sample.value==='observations'||sample.value==='upload')url.searchParams.delete('grid');
      else url.searchParams.set('grid',sample.value);
      if(model.value==='hl16k')url.searchParams.delete('gridModel');
      else url.searchParams.set('gridModel',model.value);
      history.replaceState(null,'',url);
    }
    ui.start(context());
  }
  function configure(c){
    candidate='';frames={};current=null;plain.disabled=false;delete ui.bench.dataset.structure;
    const groups=program(t,c);
    labels=new Map(groups.lines.map(([pos,label])=>[pos,label]));
    const ibm=/^s\d+$/.test(c.sample);
    credit.replaceChildren();
    if(ibm){
      const a=document.createElement('a');a.href='https://github.com/IBM/SynthTabNet';a.rel='noopener noreferrer';a.target='_blank';
      a.textContent=t('Adapted from IBM SynthTabNet via IBM Deep Search','改编自 IBM SynthTabNet，经 IBM Deep Search 转换');
      const licence=document.createElement('a');licence.href='https://cdla.dev/permissive-1-0/';licence.target='_blank';licence.rel='noopener noreferrer';licence.textContent='CDLA-Permissive-1.0';
      credit.append(a,' · ',licence);
    }else if(c.sample==='upload'){
      credit.textContent=t('Local PNG or JPEG · no upload','本机 PNG 或 JPEG · 不上传');
    }else credit.textContent=t('Illustration by Saidgurbuz · outside the benchmark','Saidgurbuz 自绘示例 · 不在评测集内');
    if(c.sample==='upload')delete images.upload;
    return groups;
  }
  select.onchange=()=>{ui.pause();candidate=select.value;paint(current,config)};
  plain.onclick=()=>{
    plain.setAttribute('aria-pressed',String(plain.getAttribute('aria-pressed')!=='true'));
    paint(current,config);
  };
  sample.onchange=launch;model.onchange=launch;
  upload.onclick=()=>{ui.pause();file.click()};
  file.onchange=async()=>{
    const f=file.files?.[0];if(!f)return;
    file.value='';
    if(!['image/png','image/jpeg'].includes(f.type)||f.size>4194304||!f.size){
      mark(t('Choose a PNG or JPEG up to 4 MiB.','请选择不超过 4 MiB 的 PNG 或 JPEG。'));return;
    }
    try{
      const bytes=new Uint8Array(await f.arrayBuffer());
      if(signal.aborted)return;
      user=bytes;
      if(!sample.querySelector('option[value=upload]'))sample.add(new Option(t('My crop','本地图片'),'upload'));
      sample.value='upload';launch();
    }catch(_){mark(t('Could not read that file.','无法读取此文件。'))}
  };
  return {
    files(info){
      return Object.fromEntries(Object.entries(info.programs).map(([key,text])=>[key,{
        title:key+'.py',text,link:'https://github.com/'+repo+'/blob/'+sha+'/table_extract_hl/'+key+'.py'
      }]));
    },
    ready(info){
      images={...info.images};
      ui.bench.dataset.versions=JSON.stringify(info.versions);
      const params=new URLSearchParams(location.search),id=params.get('grid');
      sample.value=Object.hasOwn(list,id)?id:'observations';
      model.value=params.get('gridModel')==='hl1k'?'hl1k':'hl16k';
      for(const el of opts)el.disabled=false;
      return context();
    },
    program:configure,value,paint,
    received(e,c){
      if(e.input)images[c.sample]=e.input;
      if(e.pixels)frames[e.frame]=e;
    },
    reject(why,c){
      if(!c)return false;
      if(c.sample==='upload')status(t('Try another table crop. Use a PNG or JPEG from 64 to 2,048 px per side, at most 1.5 MP and 4 MiB.',
        '请换一张表格截图。使用 PNG 或 JPEG，每边 64 至 2,048 像素，总计不超过 150 万像素、4 MiB。'));
      else status(t('Could not open this example. Try another or reload.','此样例暂时无法打开，请切换图片或刷新。'));
      message.title=String(why);config=null;plain.disabled=true;
      delete ui.bench.dataset.structure;
      return true;
    }
  };
}
export function mount(options){view(options,layout(options.tr))}
