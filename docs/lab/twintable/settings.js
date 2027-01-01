import {examples,stress,draws} from './starts.js';
import {repo,sha} from './manifest.js';
export const names={bud:['Earbud','耳机入盒'],disturbed:['Recover','推后复位'],
  letters:['JEPA','字母排队'],markers:['Two pens','双笔入杯'],cube:['Turn','转动方块']};
export const link='https://github.com/'+repo+'/blob/'+sha+'/';
export function choices(task,shift){
  const publicKey=examples.find(([t,s])=>t===task&&s===+shift);
  const cases=task==='bud'?stress.filter(x=>x[1]===+shift).map(x=>x[0]):[];
  const extra=draws.filter(([t,s])=>t===task&&s===!!shift).map(x=>x[2]);
  return {cases,extra,example:publicKey[2]};
}
export function settings(search){
  const task=Object.hasOwn(names,search.get('task'))?search.get('task'):'bud';
  const shift=search.get('shift')!=='0';
  const code=search.get('layout');
  const seed=/^(0|[1-9]\d{0,5})$/.test(code)?Number(code):task==='bud'?809:choices(task,shift).example;
  const wanted=search.get('revision');
  const revision=wanted==='idle'?'idle':task==='bud'&&wanted!=='after'?'before':'after';
  return {task,seed,shift,revision};
}
export function describe(reason,t){
  const zh={
    ok:'通过',timeout:'超时',solver:'求解器异常','image limit':'读图次数超限','invalid command':'指令无效',
    'command speed':'速度超限','command range':'目标越界','inter-arm contact':'两爪碰撞',
    'finger-table contact':'指垫触桌','finger-cup contact':'指垫触杯','lid before insertion':'入槽前推盖',
    'wrong gripper':'使用了错误夹爪','simultaneous insertion':'插笔顺序不符','lowered before withdrawal':'撤爪前已放低',
    retract:'未撤爪','not released':'未松开','no physical lift':'未实际提起',unsettled:'未稳定',
    'need both hands':'未用双爪','missing recovery':'未完成两次复位','block pose':'字母姿态超差',
    'layer turn':'转角或位置超差','not seated':'未触及底面',markers:'双笔位姿超差','bud or lid':'耳机或盒盖超差'
  };
  return t(reason==='ok'?'Pass':reason,zh[reason]||reason);
}
