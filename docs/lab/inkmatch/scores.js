const labels=[
  ['Polynomial residual','多项式残差'],['Local warp residual','局部形变残差'],
  ['Scaled length','归一化骨架长度'],['Log aspect','对数宽高比'],['Endpoints','端点'],
  ['Components','连通分量'],['Holes','孔洞'],['Hole area','孔洞面积']
];
export const models=['pocket','full','lite'];
export const names=['Pocket','Full','Lite'];
export const sign=x=>Number(x).toPrecision(6).replace(/(\.\d*?[1-9])0+(?=e|$)|\.0+(?=e|$)/,'$1');
export const hex=a=>a.map(n=>n.toString(16).padStart(2,'0')).join(' ');
export const label=i=>'#'+(i+1);
const part=a=>a.slice(0,3).map(sign).join(', ');
const variant=['','A','B','A','B'];

export function explain(e,t){
  const x=e.number;
  const pass=variant[e.lane]+' · '+e.pass+' · ';
  switch(e.kind){
    case 'pixels':return x+' PNG · 105 × 105';
    case 'skeleton':return x.length+t(' pixels',' 像素');
    case 'scale':return (x[2]?'Arm64':'NumPy')+' · '+x[0].join(' × ')+' → '+x[1].map(n=>n.toFixed(6)).join(' × ');
    case 'normalize':return 'x₁, y₁ = '+part(x[0]);
    case 'samples':return '88 × 2 · '+part(x[0][0]);
    case 'ring':return 'r '+x[0]+' · '+part(x[1])+' …';
    case 'gallery':return '20 × 88 × 78';
    case 'glyph':return t('Scaled length ','归一化骨架长度 ')+sign(x[0])+t(' · holes ',' · 孔洞 ')+x[5];
    case 'invoke':return x[0]+' × '+x[1]+' · '+x[2]+t(' thread',' 线程');
    case 'pairs':return x.join(' × ');
    case 'channels68':case 'pair':return label(e.pair)+' · d₅₆ '+sign(x[56]);
    case 'gaps':case 'channels':return part(x)+' …';
    case 'fixed':return 'z '+e.pass+' · '+part(x);
    case 'fit':return pass+'reg '+sign(x[0]);
    case 'smooth':return pass+'u₁ '+part(Array.from(e.u.slice(0,2)));
    case 'nearest':case 'residual':return pass+part(x);
    case 'warpGeo':case 'warpFlow':case 'alignGeo':case 'alignTan':return part(x)+' …';
    case 'context':case 'features':case 'metric':return x.length+' × '+x[0].length+' · '+part(x[0])+' …';
    case 'nibbles':return hex(x[0]);
    case 'signed':return x.join(' ');
    case 'weights':return '136 × f32 · '+part(x)+' …';
    case 'pocket':case 'dot':case 'full':case 'lite':return part(x)+' …';
    case 'winners':return x.map((n,i)=>names[i]+' '+label(n)).join(' · ');
    case 'gap':return sign(x);
    case 'review':return x?t('Keep · gap ≥ 2','保留 · 分差 ≥ 2'):t('Review · gap < 2','复核 · 分差 < 2');
  }
  throw Error('Unknown operation '+e.kind);
}

function feature(i,model,t){
  const n=model===0?8:68;
  const head=i>=n?t('Context','基线'):t('Pair','配对');
  const j=i%n;
  return head+' · '+(model===0?t(...labels[j]):t('Channel ','通道 ')+((j+10)%68));
}
function cell(parent,name,content){
  const el=document.createElement(name);el.textContent=content;parent.append(el);return el;
}
export function terms(panel,s,model,i,t){
  panel.replaceChildren();
  const costs=s[models[model]],score=costs?.[i];
  const weights=model===0?s.signed:s.weights;
  const features=(model===0?s.metric:s.features)?.[i];
  cell(panel,'h4',names[model]+' · '+label(i)+' · '+(score==null?'—':sign(score)));
  if(model===2){
    cell(panel,'p',t('Lite reads the mean residual in channel 56 directly. No fitted coefficients enter this score.',
      'Lite 直接读取通道 56 的平均残差，无需拟合系数。'));
    const raw=s.pairs?.[i];
    if(raw)cell(panel,'code','raw[56] = '+raw[56]);
    return;
  }
  if(model===0){
    cell(panel,'p',t('8 bytes store 16 fitted coefficients. Code, reference images and the review threshold are separate.',
      '8 字节存储 16 个拟合系数。程序、参考图和复核阈值另计。'));
    if(s.nibbles){
      cell(panel,'code',hex(s.nibbles[0])).dataset.format='hex';
      cell(panel,'code',s.nibbles[1].join(' ')).dataset.format='u4';
      if(s.signed)cell(panel,'code',s.signed.join(' ')).dataset.format='i4';
    }
  }else{
    cell(panel,'p',t('Each of the 68 channels contributes one pair feature and one reference average. Full uses 136 fitted float32 values.',
      '每个通道分别贡献当前配对值和参考图平均值，Full 使用 136 个拟合的 float32 系数。'));
  }
  if(!weights||!features){
    cell(panel,'p',t('Continue to the score calculation to see the measured terms.','继续运行至评分步骤，查看逐项计算。'));
    return;
  }
  const table=cell(panel,'table',''),head=cell(table,'thead',''),row=cell(head,'tr','');
  for(const title of [t('Term','项目'),t('Input','输入'),t('Weight','系数'),t('Product','乘积')])cell(row,'th',title);
  const body=cell(table,'tbody','');
  for(let k=0;k<weights.length;k++){
    const tr=cell(body,'tr','');
    cell(tr,'td',feature(k,model,t));
    for(const v of [features[k],weights[k],features[k]*weights[k]]){
      cell(tr,'td',sign(v)).title=Object.is(v,-0)?'-0':String(v);
    }
  }
  if(costs)cell(panel,'code','Σ = '+score);
}
