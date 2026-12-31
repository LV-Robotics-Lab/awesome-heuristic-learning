import {short} from './guide.js';

export function weightsMarkup(t){
  return '<div class="dig-weight-select">'+
    '<select class="dig-name" aria-label="'+t('Parameter array','参数数组')+'"></select>'+
    '<select class="dig-column" aria-label="'+t('Column or word','列或词')+'"></select></div>'+
    '<div class="dig-row">'+
    '<button class="dig-minus" aria-label="'+t('Previous row','上一行')+'">−</button>'+
    '<input class="dig-range" type="range" min="0" value="0" aria-label="'+t('Matrix row','矩阵行')+'">'+
    '<input class="dig-number" type="number" min="0" value="0" aria-label="'+t('Row number','行号')+'">'+
    '<button class="dig-plus" aria-label="'+t('Next row','下一行')+'">+</button></div>'+
    '<div class="dig-term"><output class="dig-scalar"></output><span class="dig-coordinate"></span>'+
    '<output class="dig-product"></output></div>'+
    '<div class="dig-terms"></div><div class="dig-count"></div>';
}
export function inspector(api,words){
  const {$,t}=api;
  const array=$('.dig-name'),column=$('.dig-column'),range=$('.dig-range'),number=$('.dig-number');
  const less=$('.dig-minus'),more=$('.dig-plus'),terms=$('.dig-terms');
  let info,state,idx=0;
  const labels={
    center:t('Training mean','训练均值'),scale:t('Training scale','训练尺度'),
    mix:t('Mixture weights','混合权重'),mu:t('Means','分量均值'),var:t('Variances','分量方差'),
    global_w:t('Whole','整词'),time_w:t('Regional','分段')
  };
  const blocks=[t('Whole','整词'),'1–12','9–20','17–28'];
  const matrix=()=>['global_w','time_w'].includes(array.value);
  function update(newIndex=idx){
    if(!info)return;
    const key=array.value,[rows,cols=1]=info.shapes[key],c=Number(column.value);
    idx=Math.max(0,Math.min(rows-1,Math.trunc(newIndex)||0));
    range.value=number.value=String(idx);
    less.disabled=!idx;more.disabled=idx>=rows-1;
    const w=info.weights[key][idx*cols+c];
    $('.dig-scalar').textContent=key+'['+idx+(cols>1?', '+c:'')+'] = '+String(w);
    const coord=$('.dig-coordinate'),product=$('.dig-product');
    product.textContent='';terms.replaceChildren();
    $('.dig-count').textContent=t('50,224 parameters · float64 · retrained on 2,109 clips','50,224 个双精度参数 · 来自 2,109 条训练录音');
    if(!matrix()){
      coord.textContent=labels[key]+' · '+info.shapes[key].join(' × ')+' · '+t('zero-based indices','下标从 0 开始');
      const hints={
        center:t('Mean of each of 20 training channels.','20 个通道各自在训练集上的均值。'),
        scale:t('One standard deviation per channel plus 0.000001.','每个通道的训练标准差加 0.000001。'),
        mix:t('The 24 component weights sum to one.','24 个高斯分量的权重和为 1。'),
        mu:t('Each row gives one component’s 20 means in standardized coordinates.','每行是一个分量在标准化空间中的 20 项均值。'),
        var:t('One diagonal variance per component and channel.','每个分量、每个通道各有一个对角方差。')
      };
      product.textContent=hints[key];
      return;
    }
    const region=key==='time_w',unit=idx%984,part=Math.floor(idx/984),comp=Math.floor(unit/41);
    const off=unit%41;
    const name=off===0?t('mass','占用'):off<=20?t('deviation ','偏离 ')+(off-1):t('second order ','二阶 ')+(off-21);
    coord.textContent=blocks[part]+' · G'+(comp+1)+' · '+name+' · '+words[c];
    const vec=region?state?.regional?.data:state?.whole?.data;
    if(!vec){
      product.textContent=t('Run through pooling to see this feature and its product.','运行到汇总阶段后，可查看当前特征和乘积。');
      return;
    }
    product.textContent=short(vec[idx])+' × '+short(w)+' = '+short(vec[idx]*w);
    const event=state?.[region?'b':'a'];
    if(!event)return;
    for(let i=0;i<rows/984;i++){
      let s=0;
      for(let j=i*984;j<(i+1)*984;j++)s+=vec[j]*info.weights[key][j*10+c];
      const b=document.createElement('button');
      b.type='button';b.setAttribute('aria-pressed',String(i===part));
      b.innerHTML='<small>'+blocks[i]+'</small><span>'+s.toFixed(4)+'</span>';
      b.dataset.amount=s;
      b.title=t('Inspect this block','查看此区间')+' · '+s;
      b.onclick=()=>update(984*i+unit);
      terms.append(b);
    }
    const sum=document.createElement('div');
    sum.innerHTML='<small>'+t('Score','总分')+'</small>'+event.data[c].toFixed(4);
    sum.title=String(event.data[c]);sum.dataset.total=event.data[c];terms.append(sum);
  }
  function populate(word=0){
    const [rows,cols=1]=info.shapes[array.value];
    column.replaceChildren();column.hidden=cols===1;
    for(let i=0;i<cols;i++)column.add(new Option(matrix()?words[i]:t('Channel ','通道 ')+i,String(i)));
    range.max=number.max=String(rows-1);
    column.value=String(Math.min(word,cols-1));update(0);
  }
  array.onchange=()=>populate(matrix()&&state?.pick?state.pick.data[+(array.value==='time_w')]:0);
  column.onchange=()=>update();
  range.oninput=()=>update(+range.value);
  number.onchange=()=>update(+number.value);
  more.onclick=()=>update(idx+1);
  less.onclick=()=>update(idx-1);
  return {
    prepare(data){
      info=data;
      for(const key of ['time_w','global_w','center','scale','mix','mu','var'])
        array.add(new Option(key+' · '+info.shapes[key].join('×')+' · '+labels[key],key));
      populate();
    },
    paint(frame,kind,word){
      state=frame;
      if(!info)return;
      if(kind){array.value=kind==='a'?'global_w':'time_w';populate(word)}
      else update();
    }
  };
}
