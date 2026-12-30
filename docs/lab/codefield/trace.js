import {nested,invoke} from '../calls.js';
import {workspace,gridCoord,windowAxis,logistic,windowProducts,threshold,windowRGB,
  interpolate,products,contract,normalize,gradient,pos,features,activate,
  coefficients,basis,light} from './field.js';

export const num=n=>Math.abs(n)<.00005&&n!==0?Number(n).toExponential(2):Number(n).toFixed(4);
export const vec=items=>'['+Array.from(items,num).join(', ')+']';
export function effect(a,t){return a.m.tiny?a.q[t]:a.q[t]*a.m.H[7*t]/8208}
function strongest(a){
  let choice=0,max=-1;
  for(let k=0;k<a.m.rank;k++){
    const size=Math.abs(invoke('effect',()=>effect(a,k)));
    if(size>max){max=size;choice=k}
  }
  return choice;
}
export function sampleTask(m,t){
  const common=[
    ['p, d = sample(vertex, camera)',t('Read a surface vertex and the current direction toward the scene.','取网格顶点和当前相机朝向场景的方向。')],
    ['v = grid_coord(p)',t('Map world coordinates to the original grid.','把三维坐标换算为原始网格坐标。')]
  ];
  const points=m.tiny?[
    ['u = window_factors(v)',t('Three logistic factors use the mirrored x coordinate. The model has 19 windows.','沿 x 轴镜像，在三个方向上计算 19 个窗口的逻辑函数分母。')],
    ['w = 1 / (u.x * u.y * u.z)',t('Each window receives a weight from its three factors.','把每个窗口的三个因子相乘并取倒数，得到权重。')],
    ['s = sum(w) - .51',t('Positive means inside the surface. The selected point is on a triangulated approximation.','正值表示内部。选中的点在三角网格上，场值可能略偏离零。')],
    ['rgb = (w / sum(w)) @ c / 94',t('Mix the 19 stored colours with normalized weights. This field ignores the camera angles.','用归一化权重混合 19 组固定颜色。这一档不使用相机角度。')]
  ]:[
    ['u, du = interpolate(v)',t('Interpolate the three sampled curves and their finite differences for each term.','在三条轴曲线上分别插值，同时读取有限差分。')],
    ['q = u.x * u.y * u.z',t('Multiply the three values belonging to each CP term. The highlighted term contributes to geometry and colour.','每个 CP 项把三个轴向数值相乘。高亮项同时影响形状与颜色。')],
    ['b = q @ H',t('The first column predicts density. The other six determine appearance.','第一列决定密度，其余六列用来计算外观。')],
    ['s, b = normalize(b)',t('Scale density by 8,208 and subtract 0.48. Positive values are inside.','第一项除以 8,208 再减去 0.48。正值表示内部。')],
    ['g = gradient(du, u, H)',t('Differentiate one curve at a time to estimate the direction of surface change.','每次对一条轴曲线求导，估算表面变化方向。')],
    ['X, B = features(b, g, pos(v))',t('Collect colour, gradient, magnitude, position and bias into 14 inputs.','颜色、梯度、梯度大小、坐标和偏置合成 14 个输入。')],
    ['h = activate(X, w)',t('Use the field’s own hidden layer. The 30 kB model mixes tanh with sine.','使用该档的隐藏层。30 kB 档把双曲正切与正弦混合。')],
    ['C, D = coefficients(B, h, w)',t('Compute three base colours and eight directional coefficients.','计算三个基础颜色通道和八个方向系数。')],
    ['a = basis(-d)',t('The eight view terms change as you orbit. Their signs follow the original colour function.','八个视角项随相机旋转变化，方向符号沿用原始颜色函数。')],
    ['rgb = clip(C + D @ a, 0, 1)',t('Apply the directional correction to all three channels and clamp them.','把方向修正量同时加到三个颜色通道，再限制在 0 到 1。')]
  ];
  const listing=[...common,...points,
    ['return s, rgb',t('Read the field value and colour at the marked vertex. Triangles interpolate these colours on screen.','返回标记顶点的场值和颜色。屏幕上显示三角形内插值后的颜色。')]];
  const a=workspace(m);
  function* evaluate(){
    if(m.tiny){
      for(let i=0;i<3;i++){
        invoke('windowAxis',()=>windowAxis(a,i,(m,axis,x,k)=>invoke('logistic',()=>logistic(m,axis,x,k))));
        yield {line:2,value:'xyz'[i]+' · '+m.rank+t(' factors',' 个因子')};
      }
      invoke('windowProducts',()=>windowProducts(a));
      task.term=task.preferred??invoke('strongest',()=>strongest(a));
      yield {line:3,value:'w['+task.term+'] = '+num(a.q[task.term])};
      invoke('threshold',()=>threshold(a));
      yield {line:4,value:num(a.mass)+' − 0.51 = '+num(a.density)};
      invoke('windowRGB',()=>windowRGB(a));
      yield {line:5,value:vec(a.rgb)};
      return;
    }
    for(let i=0;i<3;i++){
      invoke('interpolate',()=>interpolate(a,i));
      yield {line:2,value:'xyz'[i]+' = '+num(a.v[i])+' · '+m.rank+t(' curves',' 条曲线')};
    }
    invoke('products',()=>products(a));
    task.term=task.preferred??invoke('strongest',()=>strongest(a));
    const j=task.term;
    const contribution=invoke('effect',()=>effect(a,j));
    yield {line:3,value:'q['+j+'] = '+num(a.q[j])+' · Δs '+num(contribution)};
    invoke('contract',()=>contract(a));
    yield {line:4,value:'b[0] = '+num(a.b[0])+' · H['+j+',0] = '+m.H[j*7]};
    invoke('normalize',()=>normalize(a));
    yield {line:5,value:num(a.b[0])+' − 0.48 = '+num(a.density)};
    invoke('gradient',()=>gradient(a));
    yield {line:6,value:vec(a.g)};
    invoke('pos',()=>pos(m,a.v,a.point));
    invoke('features',()=>features(a));
    yield {line:7,value:'X[6:9] = '+vec(a.X.subarray(6,9))};
    invoke('activate',()=>activate(a));
    yield {line:8,value:'h[0:3] = '+vec(a.hidden.subarray(0,3))};
    invoke('coefficients',()=>coefficients(a));
    yield {line:9,value:'C = '+vec(a.cd.subarray(0,3))};
  }
  function* colour(d){
    invoke('basis',()=>basis(a,d));
    yield {line:10,value:'a[0:3] = '+vec(a.basis.subarray(0,3))};
    invoke('light',()=>light(a));
    yield {line:11,value:'Δ = '+num(a.shift)+' · '+vec(a.rgb)};
  }
  function* P({point,direction}){
    const inside=invoke('gridCoord',()=>gridCoord(m,point,a.v));
    yield {line:1,value:vec(a.v)};
    if(inside){
      yield* nested('values',evaluate());
      if(!m.tiny)yield* nested('color',colour(direction));
    }else{
      a.density=-1;a.rgb.fill(0);
    }
    const result=[a.density,...a.rgb];
    task.result=result;
    yield {line:listing.length-1,value:vec(result)};
  }
  const task={
    lines:listing.map(row=>row[0]),notes:listing.map(row=>row[1]),a,
    result:null,term:null,preferred:null,vertex:0,
    reset(){this.result=null;this.term=null},
    readout(){return this.result},
    time(){return '#'+this.vertex},
    *tick(){
      this.result=null;this.term=null;
      const sample=invoke('sample',this.sample);
      this.vertex=sample.id;
      yield {line:0,value:'#'+sample.id+' · '+vec(sample.point)};
      yield* nested('P',P(sample));
      return true;
    }
  };
  return task;
}
