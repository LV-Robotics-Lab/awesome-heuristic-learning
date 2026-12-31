import {tracePanel} from '../trace-panel.js';
import {files} from './pins.js';
import {blob,report,originalSpace,lineList,describe} from './guide.js';
import {snapshot} from './scene.js';

function node(tag,parent,text,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=text;
  if(parent)parent.append(el);
  return el;
}
function link(parent,title,url){
  const el=node('a',parent,title+' ↗');
  el.target='_blank';el.rel='noopener noreferrer';el.href=url;return el;
}
function visibility(scroll,el){
  if(!el||scroll.hidden)return;
  const a=el.getBoundingClientRect(),b=scroll.getBoundingClientRect();
  if(!a.height||!b.height)return;
  if(a.top<b.top+2||a.bottom>b.bottom-3)scroll.scrollTop+=a.top-b.top-scroll.clientHeight*.34;
}
function manual(root,t){
  node('h3',root,t('Which marks belong together?','哪些笔画应该组成一个字？'));
  const p=(en,zh)=>node('p',root,t(en,zh));
  const focus=node('section',root,undefined,'oc-focus');
  const title=node('strong',focus),body=node('p',focus);
  p('The detector proposes rows. Each possible split gives a span with its own descriptor. The short ticks mark stroke pieces. Orange tests a span. Green marks an improved prefix or a boundary on the final path.',
    '程序先定位文字行，再为可能的切分区域计算特征。短刻度表示笔画片段，橙框表示正在试算，绿框表示更新前缀或选定路径。');
  p('Directions shows the strongest of eight gradient responses per cell. Ink shows local density. Brightness follows the largest value in that grid. Candidate bars show four leading scores for the current span. Select a character to inspect the fitted numbers.',
    '方向图显示每格八个梯度方向中的最强响应，密度图显示该处的笔画密度。亮度相对于各图的最大值。条形图列出当前区域分数最高的四个候选，选择字符可查看拟合参数。');
  p('An edge can cover multiple pieces. Starting at zero, the decoder tests prefixes in order. It subtracts a per-character charge of 1.007 for the large index or 0.94 otherwise, plus a penalty for gaps and cuts through strokes.',
    '一条边可以覆盖多个片段。解码从零分开始，逐步尝试延长前缀。大字库每字扣 1.007 分，其余扣 0.94 分，再扣过大间隙或切断笔画的惩罚。');
  node('pre',root,'D[j] = max(D[j], D[i] + score − τ − cost)');
  p('For the mixed sample choose English to see what happens when the index lacks the requested characters. A wrong transcription can still receive a high score. Use Auto to run the script test.',
    '把中英混合示例切到英语，就能看到缺少对应字符的后果。错误读数也可能得到高分。选择自动可观察文字类型判断。');
  p('Live trace pauses after selected Python statements. The grids show the first span of each classifier batch, then the current trial. When the labels are chosen they show the first selected span. Calls groups the functions and OpenCV routines entered between stops. Large inputs retain up to 720 detailed stops plus the actual final output.',
    '逐行执行在选定的 Python 语句算完后暂停。特征网格先显示每批首个区域，再跟随当前切分边。确定类别后显示选中路径的第一个区域。调用视图汇总两次停顿之间实际进入的函数与 OpenCV 运算。大图保留至多 720 个详细停顿和真实最终输出。');
  node('h3',root,t('What the scores measure','分数的含义'));
  p('Ye et al. report 99.11% top-1 for isolated 40 px Noto Sans SC characters with known boundaries. Finding and reading text jointly is harder. Across 9,143 public inputs their score was 20.63, compared with Tesseract’s 23.50. The benchmarks also informed development.',
    'Ye 等报告，已知切分边界时，40 像素 Noto Sans SC 单字分类首选准确率为 99.11%。同时定位和识别难度更高，9,143 个公开输入上的综合分为 20.63，Tesseract 为 23.50。作者开发时也参考了这些基准。');
  p('Six Python files span 797 lines. The trained weights and templates add 57.39 MB. This page runs inference with the released indexes. All source and model bytes are verified before local images can be opened.',
    '六个 Python 文件共 797 行，另有 57.39 MB 训练权重与模板。这里直接使用作者发布的索引推理，程序与模型校验成功后才允许打开本地图片。');
  const resources=node('p',root);
  link(resources,t('Report · Tables 2 & 3','论文表 2 与表 3'),report);
  resources.append('  ·  ');link(resources,t('Authors’ examples','作者示例'),originalSpace);
  const versions=node('p',root,undefined,'oc-spec');
  return {focus(meta){
    title.textContent=meta?.title||t('Live inspection','现场查看');
    body.textContent=meta?.note||t('Start a run or select an executed line.','运行或选择已执行的语句。');
  },loaded(info){
    versions.textContent='Python '+info.python+' · NumPy '+info.numpy+' · OpenCV '+info.opencv+' · Pillow '+info.pillow+' · '+
      (info.mode==='frames'?t('Original Python frames','原版 Python 帧'):t('Coroutine pauses','协程暂停'));
  }};
}

function sources(root,t,pretty,inspect){
  const header=node('div',root,undefined,'oc-source-header');
  const select=node('select',header);select.setAttribute('aria-label',t('Source or weights','源码或权重'));
  const external=link(header,'GitHub',blob);
  const code=node('pre',root,undefined,'oc-source');
  const weights=node('section',root,undefined,'oc-weights');weights.hidden=true;
  const heading=node('h3',weights),stats=node('p',weights);
  const grid=node('div',weights,undefined,'oc-indices');
  const fields=[t('Class','类别'),t('Feature','特征维度'),t('Template','模板')].map((label,i)=>{
    const p=node('label',grid,label);const field=node('input',p);
    field.type='number';field.min=0;field.value=0;field.step=1;field.onchange=load;
    return field;
  });
  const table=node('pre',weights);
  node('p',weights,t('Zero-based indices. Each linear value is the stored float16 weight promoted to float32. The template entry is an unsigned byte before normalization. The kernel value uses the same class as basis and output.',
    '索引从 0 开始。线性权重按原程序由 float16 转成 float32。模板显示归一化前的无符号字节。核矩阵读数选取相同字符作为基与输出类别。'));
  const digest=node('code',weights);
  let info,source,current='',lit;
  function load(){
    const file=select.value;if(!file)return;
    const bank=file.split('.')[0],model=info.models[bank];
    external.href=blob+file;
    weights.hidden=!model;code.hidden=!!model;
    if(model){
      const [n,c,d]=model.shape;
      heading.textContent=file+' · '+(files[file][1]/1e6).toFixed(2)+' MB';
      stats.textContent=t('Templates ','模板 ')+[n,c,d].join(' × ')+' · '+t('Classes ','类别 ')+c;
      digest.textContent='SHA-256 '+files[file][2];
      fields.forEach((input,i)=>{
        const size=[c,d,n][i];input.max=size-1;
        input.value=Math.max(0,Math.min(size-1,Math.floor(Number(input.value)||0)));
      });
      table.textContent='…';
      inspect({bank,i:+fields[0].value,j:+fields[1].value,kind:+fields[2].value});
    }else if(file!==current){
      code.replaceChildren();lit=null;
      source[file].split('\n').forEach((line,i)=>{
        const row=node('span',code);
        node('i',row,String(i+1));row.append(pretty(line||' '));
      });
      code.scrollTop=code.scrollLeft=0;
    }
    current=file;
  }
  select.onchange=load;
  return {init(raw,meta){
    info=meta;source=raw;
    for(const name of [...Object.keys(raw),'han.npz','latin.npz','extra.npz'])select.add(new Option(name,name));
    select.value='ocr.py';load();
  },show(meta){
    if(!info)return;
    if(meta){
      select.value=meta.module+'.py';load();
      lit?.classList.remove('oc-active');
      lit=code.children[meta.number-1];lit?.classList.add('oc-active');
      external.href=blob+select.value+'#L'+meta.number;
      visibility(code,lit);
    }
  },jump(name,idx){
    select.value=name+'.npz';fields[0].value=idx;load();
  },weight(data){
    if(!data||select.value!==data.name+'.npz')return;
    const {i,j,template:k,char,linear,geometry,packed,row,kernel}=data;
    table.textContent='abc['+i+']   '+char+'\nlinear['+j+', '+i+']   '+linear+
      '\nbank['+k+', '+i+', '+j+']   '+packed+
      '\ngeometry['+i+']   '+geometry.map(x=>x.toFixed(5)).join('  ')+
      (kernel===null?'':'\nkernel['+row+', '+i+']   '+kernel);
  }};
}

export function editor(root,t,pretty,signal,pick,inspect){
  const at=s=>root.querySelector(s);
  const scroll=at('.scrollcode'),list=at('.listing'),guide=at('.oc-guide'),source=at('.oc-original');
  const explain=manual(guide,t),raw=sources(source,t,pretty,inspect);
  const meta=lineList(t),find=Object.fromEntries(meta.map(m=>[m.tag,m]));
  const panel=tracePanel(scroll,t,pick,{signal,python:true,activeCall:true,note:t(
    'Stops follow completed statements. Each path is a call chain recorded by Python. Counts group identical paths between stops. Select a visit to inspect its image and values.',
    '每次停顿都发生在语句执行之后。路径由 Python 记录，次数汇总相邻停顿之间的同一路径。选择某次调用可查看当时的图像和数值。')});
  const buttons=Array.from(root.querySelectorAll('[data-version]'));
  let rows=[],sourceText,mode='trace',last,displayed={};
  function code(row,record){
    const line=sourceText[record.module+'.py'].split('\n')[record.number-1].trim();
    row.querySelector('b').textContent=record.number;displayed[record.tag]=record.number;
    row.querySelector('code').replaceChildren(pretty(line));
    row.querySelector('button').title=record.module+'.py L'+record.number+' · '+record.title;
  }
  return {
    raw,buttons,meta,get mode(){return mode},
    loaded(text,info){
      sourceText=text;
      raw.init(text,info);explain.loaded(info);
      list.replaceChildren();
      rows=meta.map(m=>{
        const r=node('div',list),button=node('button',r,undefined,'statement');
        node('b',button);node('code',button);code(r,m);
        const p=node('p',r,m.note);p.hidden=true;
        button.onclick=()=>pick(m.line);
        return r;
      });
    },
    event(e,prior){
      const m=find[e.tag];
      if(!m||m.module!==e.module)throw Error('Unexpected trace');
      e.line=m.line;e.sourceLine=e.number;e.value=describe(e,t);e.title=m.title;e.note=m.note;
      e.calls=e.calls.map(([path,n])=>({path,n}));
      e.snap=snapshot(prior?.snap,e);
      return e;
    },
    switch(next){
      mode=next;last=undefined;panel.close();buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.version===mode));
      list.hidden=mode!=='trace';guide.hidden=mode!=='guide';source.hidden=mode!=='raw';scroll.scrollTop=0;
    },
    draw(log,index,pin,id){
      const active=log[index],line=active?.line??-1,chosen=pin>=0?pin:line;
      const ops=log.slice(0,index+1),visited=[],values=[];
      for(const op of ops){visited[op.line]=id;values[op.line]=op.value}
      if(rows.length)for(const tag of ['done','detected']){
        const ref=find[tag],record=active?.tag===tag?active:ref;
        if(displayed[tag]!==record.number)code(rows[ref.line],record);
      }
      const found=pin>=0?ops.findLast(e=>e.line===pin):active;
      const selected=found?{...meta[chosen],number:found.number}:meta[chosen];
      rows.forEach((r,i)=>{
        r.classList.toggle('on',i===line);r.classList.toggle('oc-pinned',i===pin);
        r.querySelector('p').hidden=pin!==i;
      });
      panel.paint({trace:{seq:ops.length?id:0,label:'#'+(index+1),visited,ops,
        complete:['done','detected'].includes(active?.tag)},line,values},mode==='trace',rows,pin);
      if(mode==='trace')visibility(scroll,rows[chosen]);
      if(mode==='raw'&&last!==selected)raw.show(selected);
      last=selected;explain.focus(selected);
      at('.watch span').textContent=selected?selected.module+'.py L'+selected.number:'Python';
      const value=at('.watch output');
      value.textContent=value.title=found?.value??(pin>=0?t('Not executed yet','此处尚未执行'):'…');
      at('.oc-source-link').textContent=mode==='trace'?t('Source','源码'):t('Trace','执行');
    }
  };
}
