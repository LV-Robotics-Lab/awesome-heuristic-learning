import {identify, fitCosine, rhs, predict, rk4} from './fit.js';

const lineColor='#ff6435',reference='#a8d9d6',fg='#e4e8df';
const randFit=()=>Array.from({length:401},(_,i)=>(i-200)*Math.PI/80);
const base=x=>x*x;
const norm=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
const formulae=['x₀²','x₀² + cos(x₃)','x₀² + 2.4566472 cos(x₃)','a x₀² + b cos(x₃) + c'];
const formulas=['x0 ** 2','x0 ** 2 + cos(x3)','x0 ** 2 + 2.4566472 * cos(x3)','a*x0**2 + b*cos(x3) + c'];
const pad=n=>n.toFixed(4);
const stateText=v=>v.map(x=>x.toFixed(2)).join(', ');
export async function load({id,view,zh,restart}){
  const lorenz=id==='sindy',tr=(a,b)=>zh?b:a;
  const source=lorenz?'https://github.com/dynamicslab/pysindy/blob/c4421fcec275c8f4cc5c1e93bebb961b212067ae/examples/1_feature_overview/example.py':'https://github.com/astroautomata/PySR/blob/a306393b1888d72fefab6c44b8ba3246a7c8fa67/README.md';
  const canvas=document.createElement('canvas');
  canvas.style.cssText='width:100%;height:100%;display:block';
  canvas.setAttribute('aria-label',tr('Model and reference trajectories','模型和参考轨迹'));
  const parent=document.createElement('div');
  parent.style.cssText='height:100%;display:grid;grid-template-rows:minmax(0,1fr) auto;padding:10px 16px 16px';
  const bar=document.createElement('div');
  bar.style.cssText='display:flex;gap:12px;align-items:center;justify-content:space-between;color:#e7eae5;font-size:13px';
  const select=document.createElement('select');
  select.style.cssText='color:white;border:1px solid #525652;background:#282c2a;border-radius:6px;padding:5px;max-width:70%';
  const options=lorenz?['x / z','x / y','y / z']:formulae;
  for(let i=0;i<options.length;i++)select.add(new Option(options[i],String(i)));
  const label=tr(lorenz?'Projection':'Candidate',lorenz?'投影':'候选公式');
  select.setAttribute('aria-label',label);
  bar.append(label,select);parent.append(canvas,bar);view.replaceChildren(parent);
  const g=canvas.getContext('2d'),terms=['1','x','y','z','xx','xy','xz','yy','yz','zz'];
  let W,fitABC,k,x,y,model,ref,total,dirty=true,choice=lorenz?0:2;
  select.value=String(choice);
  const xs=randFit();
  function reset(){
    x=[8,7,15];y=x.slice();k=0;model=[];ref=[];total=0;dirty=true;W=null;fitABC=null;
  }
  reset();
  function* lorenzTick(){
    if(!W){
      W=identify();
      yield {line:0,value:W.flat().filter(Boolean).length+' / 30 '+tr('terms','项')};
    }
    const d=predict(W,x);
    for(let j=0;j<3;j++)yield {line:1+j,value:pad(d[j])};
    for(let i=0;i<5;i++){
      x=rk4(v=>predict(W,v),x);y=rk4(rhs,y);
    }
    k++;model.push(x);ref.push(y);dirty=true;
    yield {line:4,value:stateText(x)};
    yield {line:5,value:pad(norm(x,y))};
    return k>=1500;
  }
  function* sliceTick(){
    if(choice===3&&!fitABC){
      fitABC=fitCosine();
      yield {line:0,value:fitABC.map(pad).join(', ')};
    }
    const off=choice===3?1:0;
    const x3=xs[k];
    yield {line:off,value:pad(x3)};
    const x0=.15*x3;
    yield {line:off+1,value:pad(x0)};
    const target=base(x0)+2.5382*Math.cos(x3)-.5;
    yield {line:off+2,value:pad(target)};
    const [a,b,c]=fitABC||[[1,0,0],[1,1,0],[1,2.4566472,0]][choice];
    const result=a*base(x0)+b*Math.cos(x3)+c;
    yield {line:off+3,value:pad(result)};
    ref.push(target);model.push(result);total+=(result-target)**2;k++;dirty=true;
    yield {line:off+4,value:pad(Math.sqrt(total/k))};
    return k>=xs.length;
  }
  function lines(){
    return lorenz?['W = threshold_fit(X, degree=2, cut=0.1)','dx = W[0] @ features(x, y, z)','dy = W[1] @ features(x, y, z)','dz = W[2] @ features(x, y, z)','state = rk4(model, state, dt=.002, n=5)','gap = norm(state - reference)']:
      [...(choice===3?['a, b, c = fit(square, cosine, bias)']:[]),'x3 = test_grid[k]','x0 = 0.15 * x3','target = x0**2 + 2.5382*cos(x3) - .5','y = '+formulas[choice],'error = running_rmse(y, target)'];
  }
  function draw(){
    if(!dirty)return;dirty=false;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
    canvas.width=w*dpr;canvas.height=h*dpr;
    g.scale(dpr,dpr);
    const line=(a,b,c,d,color)=>{g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.strokeStyle=color;g.stroke()};
    const label=(x,y,s,col)=>{g.fillStyle=col;g.font='12px ui-monospace,monospace';g.fillText(s,x,y)};
    label(5,18,'● '+tr('Reference','参考'),reference);label(w*.52,18,'● '+tr('Prediction','预测'),lineColor);
    const height=h-52,width=w-32;
    for(let i=0;i<=8;i++)line(16+width*i/8,33,16+width*i/8,h-19,'#303532');
    for(let i=0;i<=6;i++)line(16,33+i*height/6,w-16,33+i*height/6,'#303532');
    const axes=[[0,2],[0,1],[1,2]][choice];
    if(lorenz){
      const [i,j]=axes;
      label(w-27,h-4,'xyz'[i],fg);label(2,44,'xyz'[j],fg);
      if(W)api.raw=W.map((row,i)=>'d'+'xyz'[i]+'/dt = '+row.map((c,k)=>c?(c>0?'+ ':'− ')+Math.abs(c).toFixed(5)+' '+terms[k]:'').filter(Boolean).join(' ')).join('\n')+'\n\n'+tr('Coefficients fitted in this browser.','当前浏览器拟合的系数。');
    }else{
      label(14,h-4,'−2.5π','#c8cbc6');label(w-72,h-4,'x₃  2.5π','#c8cbc6');
    }
    function path(values,color,thick){
      g.lineWidth=thick;g.beginPath();
      let a,b;
      for(let i=0;i<values.length;i++){
        const v=values[i];
        if(lorenz){
          a=w/2+width*v[axes[0]]/53;
          b=33+height*(axes[1]===2?1-v[2]/55:.5-v[1]/60);
        }else{a=16+width*i/400;b=33+height*(.55-v/8)}
        g.lineTo(a,b);
      }
      g.strokeStyle=color;g.stroke();
      if(values.length){g.beginPath();g.arc(a,b,4,0,2*Math.PI);g.fillStyle=color;g.fill()}
    }
    path(ref,reference,2.8);path(model,lineColor,1.65);
  }
  const ro=new ResizeObserver(()=>{dirty=true;draw()});ro.observe(canvas);
  const raw=lorenz?'dx/dt = 10(y − x)\ndy/dt = x(28 − z) − y\ndz/dt = xy − 8z/3':'y = 2.5382 cos(x₃) + x₀² − 0.5';
  const api={raw,source,lines:lines(),tick:lorenz?lorenzTick:sliceTick,dt:lorenz?.018:.032,draw,reset,
    time:()=>lorenz?(k/100).toFixed(2)+' s':k+' / 401',
    readout:()=>lorenz?[[tr('Terms','项数'),W?String(W.flat().filter(Boolean).length):'—'],[tr('State gap','状态误差'),pad(norm(x,y))]]:
       [[tr('Predicted','预测'),k?pad(model.at(-1)):'—'],['RMSE',k?pad(Math.sqrt(total/k)):'—']],
    destroy(){ro.disconnect();parent.remove()}};
  select.onchange=()=>{
    choice=Number(select.value);
    if(lorenz){dirty=true;draw()}
    else {reset();api.lines=lines();restart()}
  };
  return api;
}
