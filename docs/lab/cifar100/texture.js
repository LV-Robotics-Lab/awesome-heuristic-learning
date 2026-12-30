import {invoke} from '../calls.js';
// Both samplers read the same tile layout. The browser computes the
// features from pixels. No feature vectors or decisions are shipped.
export async function encoder(bytes){
  const module=await WebAssembly.compile(bytes);
  if(WebAssembly.Module.imports(module).length)throw Error('Unexpected texture import');
  const {exports:e}=await WebAssembly.instantiate(module);
  return e;
}
export function texture(key,weights){
  const spread=Number(key.startsWith('pairs')),groups=key.endsWith('256')?256:1024;
  const h=groups===256?128:256;
  if(weights.length!==200+groups*100*5/8)throw Error('Bad texture parameters');
  const view=new DataView(weights.buffer,weights.byteOffset,weights.length);
  const bias=Int32Array.from({length:100},(_,c)=>view.getInt16(2*c,true));
  // One word per block and class. The first 100 signed shorts occupy 200 bytes.
  const words=new Uint8Array(groups*100);
  for(let i=0;i<words.length;i++){
    const bit=i*5,k=200+(bit>>3);
    words[i]=((weights[k]|weights[k+1]<<8)>>(bit&7))&31;
  }
  return {texture:true,key,weights,bias,h,spread,groups,words};
}
export function fresh(model){
  return {model,scores:new Int32Array(100),q:null,patch:null};
}
const show=x=>Number(x).toPrecision(5);
export function* encode(e,state,rgb){
  const {spread,h}=state.model;
  new Uint8Array(e.memory.buffer,e.pixels(),3072).set(rgb);
  yield {line:0,value:'32 × 32 · L[16,16] = '+show(invoke('e.dye',()=>e.dye(h)))};
  for(let mirror=0;mirror<=1;mirror++){
    yield {line:1,value:'mirror = '+mirror};
    for(let k=0;k<3;k++){
      const spacing=2*k+2,radius=k===2?2:1;
      state.patch={mirror,spacing,radius};
      yield {line:2,value:'r = '+radius+' · s = '+spacing};
      yield {line:3,value:'A['+h+' × 256] · A[0,0] = '+show(invoke('e.sample',()=>e.sample(mirror,k)))};
      yield {line:4,value:'G[0,0] = '+show(invoke('e.accumulate',()=>e.accumulate()))};
    }
    state.patch=null;
    yield {line:5,value:'scale = '+show(invoke('e.unit',()=>e.unit()))};
    for(let i=0;i<6;i++)yield {line:6,value:(i+1)+' / 6 · G[0,0] = '+show(invoke('e.refine',()=>e.refine()))};
    yield {line:7,value:'v[0] = '+show(invoke('e.selectClues',()=>e.selectClues(spread)))};
  }
  const scale=invoke('e.quantize',()=>e.quantize(spread));
  state.q=new Int8Array(e.memory.buffer,invoke('e.values',()=>e.values(spread)),h*h/4).slice();
  yield {line:8,value:'scale = '+show(scale)+' · q[0] = '+state.q[0]};
  state.scores.set(state.model.bias);
  yield {line:9,value:'100 × int16 · bias[0] = '+state.scores[0]};
}

export function addBlock(state,i){
  const {model:{words},q,scores}=state;
  for(let c=0;c<100;c++){
    const word=words[i*100+c],v=q[16*i+(word&15)];
    scores[c]+=word<16?v:-v;
  }
}
// Inspect the packed bits corresponding to a particular score increment.
export function detail(state,i,c){
  const bit=5*(100*i+c),start=200+(bit>>3),end=200+((bit+12)>>3);
  const word=state.model.words[i*100+c],j=word&15,index=16*i+j;
  const x=state.q[index],vote=word<16?x:-x;
  return {start,end,shift:bit&7,word,j,index,x,vote};
}
export function classify(e,model,rgb){
  const state=fresh(model);
  for(const _ of encode(e,state,rgb)){/* complete both views */}
  for(let i=0;i<model.groups;i++)addBlock(state,i);
  return state.scores.indexOf(Math.max(...state.scores));
}

export function textureGuide(model,t){
  const {spread,h,groups}=model;
  const lines=[
    'paint, v = prepare(rgb, '+groups*16+')',
    'for flip, G, M in fresh_views(2):',
    '    for r, s in [(1,2), (1,4), (2,6)]:',
    '        A = patches(paint, r, s, flip)',
    '        G += bf16_dot_rows(A)',
    '    G = unit(G)',
    '    for _ in range(6): G, M = refine(G, M)',
    '    v += '+(spread?'spread_pairs':'fixed_columns')+'(G + M)',
    'q = clip(round(unit(v) * '+(h*4)+'), -127, 127)',
    'scores = int16_le(weights[:200])',
    'for i in range('+groups+'):',
    '    w = read_5bits(weights[200:], i, 100)',
    '    scores += signed_pick(q[16*i:16*i+16], w)',
    'label = argmax(scores)'
  ];
  const guide={
    title:t('Which textures occur together?','哪些纹理会一起出现？'),
    summary:t('A photo gives us light, color and edge patterns. We compare how often two patterns respond in the same places. Each class has its own learned choices of which comparisons to reward. Select Parameters to inspect any choice and its bytes.',
      '从照片中读出亮度、色差和边缘，再计算哪些特征经常在同一位置响应。每个类别学到了各自该看哪些特征、怎样加减分。打开“参数”可逐项查看所用的字节。')+
      t(' The browser implements the x86 operations in WebAssembly. The byte count describes the published program and weights.',' 浏览器用 WebAssembly 实现原版 x86 的计算。字节数指作者发布的程序和权重。'),
    notes:[
      t('Start v at zero. Read three 32 × 32 color planes. L is (R + 2G + B)/4 − 128. Add red–green and blue–green differences, edge responses in four directions and distance from the center.','先清空向量 v。读入红、绿、蓝三张 32 × 32 色彩图。亮度 L = (R + 2G + B)/4 − 128。再加红绿差、蓝绿差、四个方向的边缘和到中心的距离信息。'),
      t('Process the original and its mirror. Each view starts with an empty similarity matrix G and accumulator M. The two views share the same learned weights.','依次读取原图和水平镜像。每个视角分别清空相似度矩阵 G 和累积量 M，两个视角共用学习参数。'),
      t('The radius r controls how far to look for an edge. The spacing s separates cells of a 4 × 4 grid. Dots on the photo mark the centers of the first grid’s 3 × 3 windows.','半径 r 是测边缘时向两边看的距离。间距 s 决定 4 × 4 采样网格的疏密。图上的点标出第一个网格里各个 3 × 3 窗口的中心。'),
      t('Take 16 local readings of each of eight signals. Each column is one normalized patch. There are 256 patch positions.','每种信号取 16 个局部读数，共 8 种。每一列是一个归一化的局部区域，总共取 256 个位置。')+(h===256?t(' Append each reading squared times 5.4.',' 另外附上每个读数的平方乘以 5.4。'):''),
      t('Convert each reading to bfloat16. G[i,j] accumulates the dot product between rows i and j over all positions and spacings.','将读数转成 bfloat16。G[i,j] 累加第 i 行和第 j 行在各位置、各间距上的内积。'),
      t('Divide the matrix by its total Euclidean length. The port reproduces the reciprocal square root approximation in the original assembly.','用整个矩阵展开后的欧氏长度归一化。移植版按原汇编的指令近似计算平方根倒数。'),
      t('Update M to 1.25 × (G + M) and G to 3G − G Gᵀ with BF16 dot products. Both updates use the previous G. Repeat six times.','将 M 更新为 1.25 × (G + M)，G 更新为 3G − G Gᵀ，点积使用 BF16。两者都用更新前的 G，共做六轮。'),
      spread?t('Sample one quarter of the tiled matrix using the fixed sequence x = (1664525 x + 1013904223) mod H² from x = 0. Add the two views.','从 x = 0 开始，按 x = (1664525 x + 1013904223) mod H² 的固定序列从分块矩阵取四分之一。两种视角的结果相加。'):
        t('In every 32 consecutive entries of the tiled matrix, take positions 1, 3, …, 15. Add the two views.','分块矩阵每 32 个连续元素中取第 1、3、…、15 项，索引从 0 开始。两个视角的结果相加。'),
      t('Normalize the selected values together. Multiply by four times the matrix width, round ties to even and limit the magnitude to 127.','统一归一化，乘以矩阵宽度的 4 倍，遇到正好一半时向偶数取整，绝对值不超过 127。'),
      t('weights holds ','weights 共 ')+model.weights.length+t(' learned bytes. The first 200 store a little-endian signed 16-bit starting score per class. Scores accumulate as integers.',' 字节。前 200 字节给出 100 类各自的起始分数，每项是小端有符号 16 位整数。之后使用整数累加。'),
      t('Each block contains 16 measurements. One block updates all 100 class scores.','每组有 16 个读数，每组都对 100 类分别计分。'),
      t('A block holds one five-bit choice per class. Four bits select a reading and one bit selects its sign. Adjacent choices may share a byte.','每一类用 5 位作选择，低 4 位选读数，最高位决定正负。相邻两项可能共用同一字节。'),
      t('For each class add the chosen reading if the high bit is zero, otherwise subtract it. Open Parameters to select any class.','最高位为 0 时加上读数，为 1 时减去读数。在“参数”中可以选择任意类别检查。'),
      t('Choose the highest score after all blocks. Ties go to the lower class ID.','所有组处理完后选择最高分，同分时选编号小的一类。')
    ]
  };
  return {lines,guide};
}
