import {fmt,ladder,revision,upstream} from './decode.js';
import {num,vec,effect} from './trace.js';
const local=name=>new URL('./original/'+name,import.meta.url).href;
const safe='target="_blank" rel="noopener noreferrer"';
export const budgetName=m=>m.tiny?'500 B':m.k+' kB';
export function guide(box,t,m,scores,choose){
  const table=ladder.map(model=>{
    const s=scores[model.id];
    return `<tr ${model.id===m.id?'aria-current="true"':''}>
      <td><button data-level="${model.id}">${budgetName(model)}</button></td><td>${fmt(model.bytes)}</td>
      <td>${model.rank}</td><td>${s.mean.toFixed(3)}</td><td>${model.foreground.toFixed(3)}</td></tr>`;
  }).join('');
  box.innerHTML=`<h3>${t('What fits in '+fmt(m.bytes)+' bytes?',fmt(m.bytes)+' 字节装下了什么？')}</h3>
    <p>${t('Click a point on the loader. A marker snaps to a nearby mesh vertex. The trace samples the published field there, using the camera’s current direction.',
      '点击装载机上的一点，标记会落在附近的网格顶点上。逐行执行用当前相机方向查询该顶点的场值和颜色。')}</p>
    <h4>${t('From three curves to a surface','从三条曲线到表面')}</h4>
    <p>${m.tiny?t('The 496-byte program uses 19 mirrored logistic windows. Multiply each window’s three axis weights, then add the 19 products. The surface lies where this sum reaches 0.51. Colour is a weighted average and stays fixed when the camera moves.',
      '496 字节程序使用 19 个镜像逻辑函数窗口。每个窗口把三个轴上的权重相乘，19 项相加等于 0.51 的位置就是表面。颜色用加权平均得到，转动相机时保持不变。'):
      t('Each of the '+m.rank+' terms multiplies one x, y and z curve. A weighted sum divided by 8,208 gives density. Its 0.48 contour defines the surface. A small network with '+m.net[0]+' hidden units produces base colour and eight directional coefficients.',
      '每个 CP 项把 x、y、z 三条曲线在当前位置的值相乘。'+m.rank+' 项加权求和后除以 8,208 得到密度，密度等于 0.48 的位置形成表面。含 '+m.net[0]+' 个隐藏单元的小网络给出基础颜色和八个方向系数。')}</p>
    <p>${t('The browser decodes the packed bytes, samples a '+m.N.map(n=>n+1).join(' × ')+' grid and runs Surface Nets. A vertex averages the edge crossings in one cell, so its field value can differ slightly from zero.',
      '浏览器解开原始字节，在 '+m.N.map(n=>n+1).join(' × ')+' 的网格上求值，再运行 Surface Nets。每个顶点取格子内各边交点的平均位置，因此顶点场值可能略偏离零。')}</p>
    <h4>${t('Inspect a single term','查看单个分量')}</h4>
    <p>${t('Term mode colours the contribution to the field at each vertex. Orange adds density and blue subtracts it. Auto selects the strongest absolute contribution at the marked vertex. The surface still uses all terms.',
      '分量模式按该项在各个顶点上对场值的贡献着色。橙色增加密度，蓝色降低密度。自动模式选中标记点上绝对贡献最大的项。整个表面仍由全部分量共同决定。')}</p>
    <h4>${t('Nine byte budgets','九档字节预算')}</h4>
    <table><thead><tr><th>${t('Budget','预算')}</th><th>${t('Bytes','字节')}</th><th>CP</th><th>RGB</th><th>${t('FG','前景')}</th></tr></thead><tbody>${table}</tbody></table>
    <p>${t('The byte count includes world.py and all its parameters. The shared renderer, cameras and libraries are excluded. Select a row to change fields. One kB is 1,000 bytes.',
      '字节数包含 world.py 中的解码器和全部参数。共享渲染器、相机和库另计。点击预算切换模型。1 kB 等于 1,000 字节。')}</p>
    <h4>${t('How the authors scored the fields','作者如何评测')}</h4>
    <p>${t('The authors searched over curve representations, quantization and decoders, then fitted coefficients using 100 training images of this one scene. They used 100 validation views to select a candidate at each budget. The 200 test images were excluded.',
      '作者搜索曲线表示、量化方法与解码器，再用同一场景的 100 张训练图拟合系数。每档用 100 个验证视角选出候选，未使用 200 张测试图。')}</p>
    <p>${t('RGB is the mean of 100 per-view PSNR values in the authors’ CSV. FG is the reported foreground mean with reference alpha above 0.5. Both are dB on white at 800 × 800, using Blender Cycles at eight samples per pixel. The interactive preview uses WebGL rasterization.',
      'RGB 取作者 CSV 中 100 个逐视角 PSNR 的平均值。前景列取作者报告的参考图透明度大于 0.5 区域的平均值。两者均以 dB 表示，白底 800 × 800，Blender Cycles 每像素 8 次采样。交互预览使用 WebGL 光栅化。')}</p>
    <p><a href="${upstream}/tree/${revision}" ${safe}>henry123-boy ↗</a> · <a href="${local('psnr.csv')}" download>psnr.csv ↓</a> · <a href="${local('LICENSE')}" ${safe}>MIT ↗</a></p>`;
  for(const btn of box.querySelectorAll('button'))btn.onclick=()=>choose(btn.dataset.level);
}

export function original(box,t){
  box.innerHTML=`<div class="hcf-files">
      <select aria-label="${t('Source or weights','源文件或权重')}">
       <option value="program">world.py</option>
       <option value="weights">${t('Weights','权重')}</option>
       <option value="renderer.py">renderer.py</option>
       <option value="render.py">render.py</option>
      </select>
      <a class="hcf-up" ${safe}>GitHub ↗</a><a class="hcf-download" download></a>
    </div>
    <div class="hcf-read"><pre tabindex="0"></pre>
      <div class="hcf-weights" hidden>
        <h3></h3>
        <div class="hcf-params"><select aria-label="${t('Array','数组')}"></select>
        <input type="number" min="0" step="1" aria-label="${t('Weight index','权重下标')}">
        <span></span></div>
        <div class="hcf-bits"></div><output></output>
        <div class="hcf-selected"></div>
      </div></div>
    <div class="hcf-credit"><a href="${local('LICENSE')}" ${safe}>MIT · henry123-boy</a><span></span></div>`;
  const $=s=>box.querySelector(s);
  const choose=$('.hcf-files select'),pre=$('pre'),array=$('.hcf-params select'),idx=$('input'),weights=$('.hcf-weights');
  let files,m,task;
  function values(){
    if(!m)return;
    const key=array.value,data=m[key],n=Math.max(0,Math.min(data.length-1,Math.trunc(Number(idx.value)||0)));
    idx.max=data.length-1;idx.value=n;
    $('.hcf-params span').textContent='/ '+fmt(data.length-1);
    const bits=$('.hcf-bits');
    bits.replaceChildren();
    const start=Math.max(0,Math.min(data.length-24,n-11));
    for(let k=start;k<start+24;k++){
      const button=document.createElement('button');
      button.textContent=data[k];button.title=key+'['+k+'] = '+data[k];
      button.setAttribute('aria-pressed',String(k===n));
      button.onclick=()=>{idx.value=k;values()};
      bits.append(button);
    }
    $('output').textContent=key+'['+n+'] = '+data[n]+'  ·  '+t('decoded integer','解码后的整数');
  }
  function probe(){
    if(!m||task?.term==null){$('.hcf-selected').textContent='';return}
    const a=task.a,j=task.term;
    const vals=a.u.map(u=>u[j]);
    const text=m.tiny?['p = '+vec(m.p.subarray(3*j,3*j+3)),'s = '+vec(m.s.subarray(3*j,3*j+3)),'c = '+vec(m.c.subarray(3*j,3*j+3))]:
      ['u = '+vec(vals),'H['+j+'] = ['+m.H.subarray(7*j,7*j+7).join(', ')+']'];
    $('.hcf-selected').textContent=[t('Term ','分量 ')+j,...text,'q = '+num(a.q[j])+'   Δs = '+num(effect(a,j))].join('\n');
  }
  function file(){
    if(!files)return;
    const key=choose.value;
    const isData=key==='weights';
    const [text,path,name]=files[key]||files.program;
    pre.hidden=isData;weights.hidden=!isData;
    $('.hcf-up').href=upstream+'/blob/'+revision+'/'+path;
    const download=$('.hcf-download');
    download.href=local(name);download.download=path.split('/').pop();download.textContent=fmt(text.length)+' B ↓';
    pre.textContent=text;
    $('.hcf-credit span').textContent=revision.slice(0,8)+' · SHA-256 ✓';
    if(isData){values();probe()}
  }
  choose.onchange=file;
  array.onchange=()=>{idx.value=0;values()};
  idx.onchange=values;
  return {probe,
    set(model,sample,sources){
      m=model;task=sample;files=sources;
      array.replaceChildren();
      const names=m.tiny?['b','p','s','c']:['b','H','w',...(m.J.length?['J']:[])];
      for(const key of names)array.add(new Option(key+' · '+fmt(m[key].length),key));
      $('h3').textContent=t('Integer coefficients','整数系数');
      $('.hcf-selected').textContent='';
      idx.value=0;file();
    }};
}
