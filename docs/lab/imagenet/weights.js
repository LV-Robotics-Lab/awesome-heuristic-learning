// Inspect one address in the verified data.pt. No labels or stored output
// rows are sent for inference. This is a read-only request after ranking.
const show=x=>String(Number(x.toPrecision(5)));
export function weights({panel,t,label,request,open}){
  const root=document.createElement('details');
  root.className='im-weights';
  root.hidden=true;
  root.innerHTML=`
    <summary>${t('Inspect the packed weights','查看打包权重')}</summary>
    <div class="im-select">
      <label>${t('Class','类别')}<select></select></label>
      <label>${t('Pattern','模式')}<input type="number" min="0" max="991" value="0"></label>
      <label>${t('Feature','特征')}<input type="number" min="0" max="240" value="0"></label>
    </div>
    <p>${t('Point at a patch to select its strongest pattern, or type a pattern number. These 241 features pool votes across the entire image.',
      '指向图块选择最匹配的模式，或直接输入模式编号。每个模式的 241 项特征汇总了整张图的投票。')}</p>
    <div class="im-byte"></div>
    <pre></pre>
    <p>${t('The highlighted bits select a weight level. The two scale factors and the intermediate rounding use the same half precision as the classifier.',
      '亮色位决定权重档位。两个缩放因子和中间取整与分类器一样，按半精度计算。')}</p>
    <pre></pre>
    <p>${t('Each class combines 992 pattern sums. Multiplying by gain gives the raw score. Divide by the standard deviation, add the correction and subtract the frequency adjustment to obtain the displayed score.',
      '汇总 992 个模式的点积，再乘 gain 得到原始分数。除以标准差后，加上重排修正、减去频率修正，得到左侧显示的最终分数。')}</p>`;
  const guide=panel.querySelector('.im-guide');
  guide.prepend(root);
  const classes=root.querySelector('select');
  const [word,feature]=root.querySelectorAll('input');
  const [entry,result]=root.querySelectorAll('pre');
  const bytes=root.querySelector('.im-byte');
  const link=panel.querySelector('.im-inspect');
  let current,pointed,frame=0;
  function refresh(){
    if(root.hidden||!root.open)return;
    const id=+classes.value,w=+word.value;
    if(!Number.isInteger(w)||w<0||w>991||word.value==='')return;
    if(current?.label===id&&current.word===w){paint();return}
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(!root.hidden&&root.open)request(id,w)});
  }
  function paint(){
    const d=current;
    if(!d)return;
    const v=d.terms.find(a=>a.feature===Number(feature.value));
    if(!v||feature.value==='')return;
    const kind=v.feature===0?t('Count','计数'):v.feature<=120?t('Mean','均值'):t('Variance','方差');
    const binary=v.byte.toString(2).padStart(8,'0');
    const l=8-v.shift-v.bits,r=l+v.bits;
    const mark=document.createElement('mark');
    mark.textContent=binary.slice(l,r);
    bytes.replaceChildren('data.pt['+v.offset+'] = ',binary.slice(0,l),mark,binary.slice(r));
    const levels=v.bits===1?[-.5,.5]:[-1.5,-.5,.5,1.5];
    entry.textContent=[
      kind+'  ·  i = '+(241*d.word+v.feature),
      'code = ('+v.byte+' >> '+v.shift+') & '+(v.bits===1?1:3)+' = '+v.code,
      'level = '+levels[v.code],
      'scale = '+d.scale+' / 80    step = '+v.step+' / 48',
      'weight = '+show(v.weight),
      'x[i] = '+v.x+'    center[i] = '+show(v.center),
      'q[i] = '+show(v.q),
      'q[i] × weight = '+show(v.term)
    ].join('\n');
    result.textContent=[
      'Σ (q × weight) ['+d.word+'] = '+show(d.contribution),
      'gain = '+show(d.gain)+'    raw = '+show(d.raw),
      'score = '+show(d.base)+' + ('+show(d.adjust)+') − ('+show(d.freq)+')',
      '      = '+show(d.score)
    ].join('\n');
  }
  link.onclick=()=>{
    open();
    root.open=true;
    guide.scrollTop=0;
    refresh();
  };
  root.ontoggle=refresh;
  classes.onchange=word.oninput=refresh;
  feature.oninput=paint;
  function clamp(field){
    field.value=String(Math.min(+field.max,Math.max(0,Math.round(+field.value)||0)));
    refresh();
  }
  word.onchange=()=>clamp(word);
  feature.onchange=()=>clamp(feature);
  return {
    select(id){
      if(pointed===id)return;
      pointed=id;
      word.value=id;
      refresh();
    },
    ready(final){
      classes.replaceChildren(...final.map(({id})=>new Option(label(id)+' · #'+id,String(id))));
      root.hidden=link.hidden=false;
    },
    reset(){
      cancelAnimationFrame(frame);
      root.hidden=link.hidden=true;
      root.open=false;
      current=pointed=undefined;
      feature.value=word.value='0';
      entry.textContent=bytes.textContent=result.textContent='';
    },
    update(data){
      if(root.hidden||data.word!==+word.value||data.label!==+classes.value)return;
      current=data;
      paint();
    }
  };
}
