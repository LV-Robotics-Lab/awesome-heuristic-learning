import {weight,blockDot} from './detector.js';
import {num} from './guide.js';
import {rocPlot} from './plot.js';

function table(target,columns,rows){
  const head=document.createElement('thead'),tr=head.insertRow(),body=document.createElement('tbody');
  for(const h of columns){
    const th=document.createElement('th');th.textContent=h;tr.append(th);
  }
  for(const [row,hot]of rows){
    const r=body.insertRow();if(hot)r.className='wk-point';
    for(const item of row)r.insertCell().textContent=item;
  }
  target.replaceChildren(head,body);
}

export function inspectWeights(api,frame,idx){
  const {$,t}=api;
  const {cn,model,python,vectors,e}=frame;
  const limit=cn?9216:160,pos=Math.min(limit-1,Math.max(idx,0));
  const offset=pos&~7,block=pos>>10,group=pos>>7,nav=$('.wk-index');
  nav.max=limit-1;nav.value=pos;
  $('.wk-prev').disabled=offset===0;$('.wk-next').disabled=offset+8>=limit;
  $('.wk-weight-count').textContent=cn?t('9,216 × int4 · 72 scales','9,216 个 int4 · 72 组缩放'):
    t('20 bytes → 160 signed weights','20 字节 → 160 个有符号权重');
  const summary=$('.wk-encoding'),detail=$('.wk-dot');
  const matrix=$('.wk-params table'),v=vectors[block];
  const rows=[],evaluated=frame.products>block;
  if(cn){
    const half=(pos&1)?t('high','高位'):t('low','低位');
    summary.textContent='B'+block+' · G'+group+' × '+model[4608+group]+' · 0x'+
      model[pos>>1].toString(16).padStart(2,'0')+' · '+half+' − 8';
    for(let i=offset;i<offset+8;i++){
      const w=weight(model,i),x=v?.[i%1024];
      rows.push([[i,'0x'+model[i>>1].toString(16).padStart(2,'0'),w,num(x),num(evaluated?x*w:null)],i===pos]);
    }
    if(evaluated){
      const {groups,sum}=blockDot(model,block,v),g=groups[group%8];
      detail.textContent='G'+group+' = ('+g.dot+' × '+g.scale+') >> 6 = '+g.value+' · B'+block+' = '+sum;
    }else{
      detail.textContent=v?t('Step once for the dot product.','单步运行点积。'):t('This block has no features yet. Step into a score window.','当前评分窗尚未算到此块。请单步运行到窗口评分。');
    }
  }else{
    const k=offset/8,key=python.key?.data[k],hex=python.packed?.hex[k],w=python.weights?.data;
    summary.textContent='key['+k+'] = '+(key!=null?String.fromCharCode(key)+' ('+key+')':'—')+
      ' · '+(hex?'0x'+hex:'(2×k + 9)⁹');
    for(let i=offset;i<offset+8;i++){
      const byte=python.packed?.data[i],x=python.features?.data[i];
      rows.push([[i,byte==null?'—':'0x'+byte.toString(16).padStart(2,'0'),num(w?.[i]),num(x),num(python.score?x*w[i]:null)],i===pos]);
    }
    detail.textContent=w&&!python.score?t('Step once to multiply the terms.','再单步一次计算乘积。'):
      w?t('Read each word from its least significant byte.','从每组整数的最低有效字节起读。')+
      '  f(x) = '+num(python.score?.data[0]):t('Values appear as the program computes them. The weights are ready at L21.',
      '运行到相应步骤才显示数值。第 21 行得到全部权重。');
  }
  table(matrix,['#',t('Byte','字节'),'w','x','x × w'],rows);
  $('.wk-weight-at').textContent=cn?'#'+(frame.scoringFrame||'—')+' · '+(e?.frame||0)*20+' ms':'int64 · LE';
}

export function compare(api,frame,ref,key){
  const {$,t}=api;
  const {cn,unit,e}=frame;
  $('.wk-roc').hidden=cn;$('.wk-smoke').hidden=!cn;
  const title=$('.wk-btitle'),copy=$('.wk-copy'),ex=$('.wk-example');
  if(cn){
    title.textContent=t('C99 · native and browser','C99 · 原生与浏览器');
    table($('.wk-smoke'),[t('Synthesized input','合成输入'),t('Peak sum','最大和'),t('Trigger','触发')],ref.synthetic.map(s=>[
      [(s.key.startsWith('xz')?'你好小智':'你好小明')+' · '+Number(s.key.at(-1)),s.peak,s.hits.length?s.hits[0]+' ms':'—'],s.key===key]));
    copy.textContent=t('Two synthetic voices from the AISHELL-3 model. Each trial starts from reset with 600 ms of silence at both ends. No hardware or human tests. The English C99 model in the Marvin chart is separate.',
      '用 AISHELL-3 模型离线合成两种音色。每条独立重置，首尾各加 600 毫秒静音。未测硬件或真人。原帖 Marvin 图中的英文 C99 模型是另一套程序。');
    const r=ref.synthetic.find(a=>a.key===key)||ref.examples.find(a=>a.key===key);
    ex.textContent=t('Current run · first hit ','本次运行 · 首次触发 ')+(frame.hits.length?frame.hits[0]*20+' ms':'—')+
      (r?t('  /  reference peak ','  /  参考峰值 ')+(r.peak??r.cnPeak):'');
  }else{
    title.textContent=t('Marvin · independent ranking test','Marvin · 独立排序实验');
    const fmt=spec=>(spec.auc*100).toFixed(2)+'%';
    $('.wk-pcm-auc').textContent='PCM16 · '+fmt(ref.roc.pcm);
    $('.wk-unit-auc').textContent='÷ 32768 · '+fmt(ref.roc.unit);
    rocPlot($('.wk-roc canvas'),ref.roc,t);
    copy.textContent=t('AUC over 11 Marvin clips and 4,879 others from the v0.02 test archive. The post reports 94.6% for NumPy. Its split, amplitude convention and operating threshold are unspecified.',
      '在 v0.02 测试包中，将 11 条 Marvin 与 4,879 条其余录音做二元排序。原帖 NumPy 的 AUC 为 94.6%，样本划分、输入幅度与触发阈值未说明。');
    const example=ref.examples.find(a=>a.key===key);
    ex.textContent=t('This run ','本次分数 ')+num(e?.last?e.data[0]:null)+(example?
      t('  /  fixed-input check ','  /  同输入核验 ')+num(example.scores[+unit]):'');
  }
}
