import {arena} from './scene.js';
import {put} from './ui.js';

export function readout(ctx,pause){
  const {panel,tr:t}=ctx;
  const $=q=>panel.querySelector(q),all=q=>[...panel.querySelectorAll(q)];
  const canvas=$('.ant-world'),focus=$('.ant-focus'),mode=$('.ant-mode');
  const probe=$('.ant-probe'),samples=$('.ant-samples'),legend=$('.ant-legend'),tag=$('.ant-tag');
  const compare=$('.ant-compare'),metrics=all('.ant-metrics output');
  const frame=$('.ant-inset'),map=frame.querySelector('canvas'),caption=frame.querySelector('figcaption');
  const colorbar='<i class="ant-bar"></i>',wire='<i class="ant-wire"></i>';
  const layers=$('.ant-layers');
  let exploded=false,scene,snapshot,board,model,coords,selection=0,focusMode='split',choose=false,numbers=0;
  let boardProbe=null,webglUnavailable=false;
  const fixed=(v,n=5)=>Number.isFinite(v)?v.toFixed(n):'—';
  function inspect(hit){
    pause();boardProbe=hit;draw();
  }
  function clearBoard(){
    boardProbe=null;scene?.clear();
  }
  function selected(q){
    if(!snapshot?.pred)return;
    pause();clearBoard();choose=true;selection=q;draw();
  }
  function inset(d){
    const matrix=d.matrix,links=d.links,kernels=d.kernels;
    frame.hidden=!!d.pred||!!d.volts&&!links||!matrix&&!links&&!kernels;
    if(frame.hidden)return;
    const g=map.getContext('2d');
    g.clearRect(0,0,144,144);
    if(matrix){
      const n=Math.round(Math.sqrt(matrix.length)),step=144/n;
      matrix.forEach((x,i)=>{
        g.fillStyle=`hsl(${192-168*Math.sqrt(x/255)} 70% ${12+62*Math.sqrt(x/255)}%)`;
        g.fillRect(i%n*step,Math.floor(i/n)*step,Math.ceil(step),Math.ceil(step));
      });
      put(caption,'|A| · '+n+'×'+n);
    }else if(links){
      links.forEach((x,i)=>{
        g.fillStyle=`hsl(${i%2?174:23} 83% ${14+62*Math.sqrt(x/255)}%)`;
        const q=i>>1;
        g.fillRect(12*(q%12),Math.floor(q/12)*12+(i%2)*5,10,5);
      });
      put(caption,'|Q| · 144×2');
    }else{
      const k=Math.max(...kernels.map(([,v])=>v));
      kernels.forEach(([,v],j)=>{
        g.fillStyle='#7fdac4';
        const h=Math.sqrt(v/k)*140;
        g.fillRect(5.5*j,144-h,4,h);
      });
      put(caption,t('26 kernels','26 个算子'));
    }
  }
  function labels(d){
    const auto=d.pred&&!exploded&&(focusMode!=='sheet');
    const left=focusMode!=='field'||!d.pred;
    const txt=d.volts?t('Edge |V|','边缘 |V|'):d.pixels?t('Surface','表面'):
      d.edges?t('Rim','裸露边缘'):d.nodes?t('Nodes','节点'):d.rays?t('Mask samples','插值掩膜'):
      d.echo?t('Ray response','射线响应'):t('Copper mask','金属掩膜');
    const color=mode.value==='error'?'|ΔP|  0 '+colorbar+' ≥0.2':'P  0 '+colorbar+' 1';
    const line=mode.value==='both'&&d.ref?wire+' FDTD':'';
    legend.classList.toggle('ant-delta',mode.value==='error');
    legend.innerHTML=auto?color+line:txt+(d.pixels||d.volts||d.inner?'  0 '+colorbar+' '+t('peak','峰值'):'');
    layers.hidden=!left;
    layers.setAttribute('aria-pressed',String(exploded));
    tag.hidden=!auto||!left;
    put(tag,txt);
    focus.hidden=!d.pred||exploded;
    put(focus,focusMode==='split'?t('Field ↗','场强 ↗'):
      focusMode==='field'?t('Board ↗','贴片 ↗'):t('Both ↗','并排 ↗'));
    mode.hidden=!d.ref||!auto;
    probe.hidden=!auto;
    if(boardProbe){
      const {k,edge}=boardProbe;
      probe.hidden=false;
      probe.title=t('Close this reading','关闭此读数');
      if(edge){
        const [x,y,nx,ny]=d.edges;
        put(probe,t('Edge ','边 ')+k+' ×');
        const position='('+x[k]/2+', '+y[k]/2+') mm';
        const value=d.volts?'|V| '+Math.hypot(d.real[k],d.imag[k]).toPrecision(4)+' ∠'+
          Math.round(Math.atan2(d.imag[k],d.real[k])*180/Math.PI)+'°':'n = ('+nx[k]+', '+ny[k]+')';
        put(samples,position+'  '+value);
      }else{
        put(probe,t('Metal ×','金属 ×'));
        const p='['+Math.floor(k/64)+', '+k%64+']';
        put(samples,'mask'+p+' = 1'+(d.pixels?'  ·  '+t('relative','相对强度')+' ≈ '+fixed(d.pixels[k]/255,3):''));
      }
    }else if(auto){
      const q=selection;
      put(probe,'θ '+Math.floor(q/24)*10+'°  φ '+q%24*15+'°');
      const point='P '+fixed(d.pred[q],3);
      let values=d.ref?point+'   FDTD '+fixed(d.ref[q],3)+(d.diff?'   Δ '+fixed(d.diff[q],3):''):point;
      if(numbers&&d.field){
        const j=(numbers-1)*2;
        const magnitude=f=>Math.hypot(f[j][q],f[j+1][q]);
        const format=f=>magnitude(f).toPrecision(3)+'∠'+Math.round(Math.atan2(f[j+1][q],f[j][q])*180/Math.PI)+'°';
        values=(j?'Eφ  ':'Eθ  ')+format(d.field);
        if(d.targetField)values+='  FDTD '+format(d.targetField);
      }
      put(samples,values);
      probe.title=t('Cycle power, Eθ and Eφ. Arrow keys move the probe.','切换功率、Eθ、Eφ。方向键移动探针。');
    }else{
      const note=exploded?t('Exploded view · dielectric 1.524 mm · gaps enlarged','分层示意 · 介质厚 1.524 毫米 · 间距放大'):
        d.volts?t('Height shows |V|. Pick a bar to inspect it.','柱高表示 |V|。点击小柱查看电压。'):
        d.nodes?t('Folded vertices · one per symmetry group','折叠顶点 · 每组保留一个'):
        t('Drag to rotate · Pick a cell · 64 mm × 64 mm','拖动旋转 · 点击网格查看 · 64 毫米 × 64 毫米');
      put(samples,note);
    }
  }
  function draw(){
    if(!snapshot)return;
    const d=snapshot;
    if(!d.diff&&mode.value==='error'||!d.ref)mode.value='both';
    mode.querySelector('[value=error]').disabled=!d.diff;
    if(!choose&&d.pred)selection=d.pred.indexOf(Math.max(...d.pred));
    labels(d);inset(d);
    if(!scene&&!webglUnavailable){
      try{scene=arena(canvas,selected,inspect)}catch{scene=null}
      if(!scene){
        webglUnavailable=true;
        const message=document.createElement('p');
        message.className='ant-graphics';
        message.textContent=t('3D needs WebGL 2. The numerical results, probe and Python trace are still available.',
          '立体视图需要 WebGL 2。仍可查看数值、方向探针和 Python 执行记录。');
        canvas.after(message);
        $('.ant-home').disabled=true;
      }
    }
    if(webglUnavailable){focus.hidden=layers.hidden=mode.hidden=tag.hidden=true;return}
    scene.show(board,d,{mode:mode.value,focus:exploded?'sheet':focusMode,probe:selection,layers:exploded});
  }
  function arrows(event){
    if(!snapshot?.pred)return;
    const a={ArrowDown:[1,0],ArrowUp:[-1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[event.key];
    if(!a)return;
    event.preventDefault();event.stopPropagation();
    const j=(selection%24+a[1]+24)%24,k=Math.max(0,Math.min(18,Math.floor(selection/24)+a[0]));
    selected(k*24+j);
  }
  [canvas,probe].forEach(el=>el.addEventListener('keydown',arrows));
  probe.onclick=()=>{pause();if(boardProbe)clearBoard();else numbers=(numbers+1)%3;draw()};
  mode.onchange=()=>{pause();clearBoard();draw()};
  layers.onclick=()=>{pause();exploded=!exploded;draw()};
  focus.onclick=()=>{pause();clearBoard();focusMode={split:'field',field:'sheet',sheet:'split'}[focusMode];draw()};
  $('.ant-home').onclick=()=>{
    clearBoard();exploded=false;focusMode='split';choose=false;numbers=0;scene?.reset();draw();
  };
  return {
    show(run,picture,alternate,finished){
      if(coords!==run.index){
        exploded=false;focusMode='split';choose=false;numbers=0;mode.value='both';coords=run.index;
      }
      if(picture!==snapshot)clearBoard();
      board=run.mask;snapshot=picture;model=run.version;
      draw();
      const d=snapshot;
      put(metrics[0],fixed(d.rmse));
      put(metrics[1],Number.isFinite(d.rel)?fixed(d.rel*100,2)+'%':'—');
      put(metrics[2],Number.isFinite(d.phase)?fixed(d.phase,2)+'°':'—');
      const next=model===9?'H10':'H9';
      put(compare.querySelector('span'),next+' RMSE');
      put(metrics[3],finished&&alternate?fixed(alternate.metrics[0]):'—');
      compare.title=t('Inspect the other solve on this board','查看同板的另一版结果');
      compare.disabled=!alternate||!finished;
      compare.classList.toggle('ant-best',!!alternate&&finished&&alternate.metrics[0]<d.rmse);
      metrics[0].classList.toggle('ant-best',!!alternate&&finished&&alternate.metrics[0]>d.rmse);
    },
    dispose(){scene?.dispose()}
  };
}
