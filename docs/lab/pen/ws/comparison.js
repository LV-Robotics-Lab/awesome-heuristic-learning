// Only the UI imports this file. No figures or native results are sent to a worker.
// The small reference table has scalar outcomes and no commands, poses or sensors.
import {verified} from '../../upstream.js';

const digest='1381cdf1f40811adec1b8685cc162a1a3f9d51a9dd5ee258a60f8db7c8fdb5e9';
let rows;
async function fetchRows(){
  const url=new URL('./native.json?v='+digest.slice(0,12),import.meta.url);
  const response=await fetch(url);
  if(!response.ok)throw Error('Reference HTTP '+response.status);
  const bytes=await verified(await response.arrayBuffer(),digest);
  const {seeds}=JSON.parse(new TextDecoder().decode(bytes));
  return seeds;
}
const mark=x=>x==null?'—':x?'✓':'×';
const decimal=x=>x==null?'—':x.toFixed(3);
const name=base=>base?'365 B':'30,019 B';

export function record(r){
  const d=r.diag;
  return [Number(r.score.passed),r.score.turns,r.floor||0,d?.verified_turns??null,
    d?.final_5s_sweep??null,d?Number(d.passed):null];
}

export function scorecard(caption,seed,base,t){
  const panel=document.createElement('div');
  panel.className='ws-pair';
  panel.hidden=true;
  caption.after(panel);
  let cpu,latest,pending=false,unavailable=false;
  function draw(){
    if(!latest)return;
    const diff=[],body=[];
    const row=(which,kind,r)=>{
      const [pass,turns,floor,whole,last,extra]=r;
      return `<tr data-${kind}="${which?'base':'ws'}"><th scope="row">${kind==='cpu'?
        t('Native','原生'):t('Here','本页')} ${name(which)}</th>
        <td>${mark(pass)} ${decimal(turns)}</td>
        <td>${whole??'—'}</td><td>${last==null?'—':decimal(Math.abs(last))}</td>
        <td>${floor?decimal(.005*floor)+' s':mark(extra)}</td></tr>`;
    };
    for(const which of [base,!base]){
      const live=latest[which?'base':'ws'],reference=cpu?.[Number(which)];
      if(!live)continue;
      body.push(row(which,'live',live));
      if(!reference)continue;
      body.push(row(which,'cpu',reference));
      if(live[0]!==reference[0])diff.push(name(which)+t(' · original test',' · 原判'));
      else if(live[5]!==reference[5])diff.push(name(which)+t(' · extra test',' · 追加判定'));
    }
    panel.hidden=false;
    panel.innerHTML=`<strong>${seed}</strong>
      <span>${diff.length?t('Different verdicts on ','判定有差异 · ')+diff.join(' / '):
        cpu?t('Local and native verdicts agree','本页与原生判定相同'):
        unavailable?t('Native results unavailable','未取得原生结果'):t('Loading native results…','正在获取原生结果…')}</span>
      <table><thead><tr><th>${t('Program','程序')}</th><th>${t('Turns','原判')}</th><th>${t('Whole','整圈')}</th>
        <th>${t('Last 5 s','末五秒')}</th><th>${t('Extra / floor','追加或触地')}</th></tr></thead>
        <tbody>${body.join('')}</tbody></table>
      <p>${t('“Here” shows completed runs in this tab. “Native” shows independent macOS arm64 tests. Rounding in friction can change a later contact.',
        '本页数字来自当前浏览器。原生数字来自另跑的 macOS arm64 测试。摩擦计算中的舍入差异可能改变后续接触。')}</p>`;
    panel.classList.toggle('ws-diff',!!diff.length);
  }
  return seen=>{
    if(!seen||latest===seen)return;
    latest=seen;draw();
    if(cpu||pending||unavailable)return;
    pending=true;
    (rows??=fetchRows()).then(result=>{cpu=result[seed];draw()}).catch(()=>{
      unavailable=true;rows=null;draw();
    });
  };
}
