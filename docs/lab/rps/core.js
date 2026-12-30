// The two expressions below are byte-identical to muto404's models/cycle.js
// and labs/dollar/decoder.js at 8c147a5. Copyright 2026 muto404, MIT (LICENSE).
import {Runner} from '../runner.js';
import {invoke,nested} from '../calls.js';

export const create=p=>a=>(p=8/a|p/4)%3;
export const decode=x=>a=>x>>(x>>6)+(x=x%64+a*64)/64&3;
export const revision='8c147a564befdd72fac26aa94c41db32c96ee10b';
export const upstream='https://github.com/muto404/1-byte-rock-paper-scissors';
export const lines=[
  'if (n === 0) locked = opening()',
  'human = take()',
  'turn = reveal(human, locked)',
  'if (turn.called != null) {',
  '  a = hands.at(-1).human',
  '  hi = 8 / a | 0',
  '  lo = p / 4 | 0',
  '  p = hi | lo',
  '  check(p % 3, packed(a), turn.called)',
  '} score(turn)',
  'if (n < 30) locked = seal(human, turn.other)',
  'else finish()'
];
export const names=t=>[t('Rock','石头'),t('Paper','布'),t('Scissors','剪刀')];
const hex=v=>'0x'+v.toString(16).toUpperCase().padStart(2,'0');

// One generator per round. No code in the predictor's call tree can obtain
// a future input. The pending values never enter Runner's trace or readout.
export function game(t,byte,random=Math.random){
  if(byte!==0x24)throw Error('Expected rps.bin = 0x24');
  const label=names(t);
  const result=[t('Draw','平局'),t('You win','你赢'),t('Model wins','模型赢')];
  const lockedText=n=>t('Round '+n+' locked','已锁定第 '+n+' 拳');
  let predict,packed,locked,inbox,p,x,turn,review,n,hits,scoreboard,hands,waiting;
  const runner=new Runner({lines,tick,readout,time:()=>n+' / 30'});
  function readout(){
    return {n,hits,attempts:Math.max(0,n-1),score:scoreboard.slice(),hands:hands.slice(),
      turn:{...turn},review:review&&{...review},waiting};
  }
  function opening(){
    predict=invoke('create',create);
    packed=invoke('decode',()=>decode(byte));
    return Object.freeze({other:Math.floor(invoke('random',random)*3),called:null});
  }
  function take(){
    if(inbox==null)throw Error('A throw is required');
    const human=inbox;
    inbox=null;
    return human;
  }
  function reveal(human,ready){
    return {human,other:ready.other,called:ready.called};
  }
  function score(turn){
    turn.result=(3+turn.human-turn.other)%3;
    scoreboard[[2,0,1][turn.result]]++;
    if(turn.called===turn.human)hits++;
    hands.push(Object.freeze(turn));
    n++;
  }
  function seal(human,other){
    // The session passes both throws. cycle.js takes one argument.
    const called=invoke('predict',()=>predict(human,other));
    const counter=invoke('counter',()=>(called+1)%3);
    return Object.freeze({called,other:counter});
  }
  function finish(){locked=null;waiting=false}
  // The original closure's private register stays private. After opening the
  // sealed throw, recompute its register and run the independent packed model.
  function* audit(){
    const a=hands.at(-1).human;
    review={a,before:p,old:x};
    yield {line:4,value:'a = '+a+' · '+label[a]};
    const hi=8/a|0;
    review.hi=hi;
    yield {line:5,value:'8 / '+a+' = '+(8/a)+' → '+hi};
    const lo=p/4|0;
    review.lo=lo;
    yield {line:6,value:String(p)+' / 4 = '+(p/4)+' → '+lo};
    p=hi|lo;
    review.p=p;
    yield {line:7,value:hi+' | '+lo+' = '+p};
    const other=invoke('packed',()=>packed(a));
    invoke('check',()=>check(p%3,other,turn.called));
    yield {line:8,value:p+' % 3 = '+other+' · '+hex(review.old)+' → '+hex(x)};
  }
  function check(rebuilt,other,called){
    const offset=(x>>6)+review.a;
    const bits=x>>offset&3;
    if(called!==rebuilt||called!==other||other!==bits)throw Error('Forecast mismatch');
    x=x%64+review.a*64;
    Object.assign(review,{offset,bits,after:x});
  }
  function* tick(){
    if(n===0){
      locked=invoke('opening',opening);
      waiting=true;
      yield {line:0,value:lockedText(1)};
    }
    const human=invoke('take',take);
    turn={human};review=null;
    yield {line:1,value:'human = '+human+' · '+label[human]};
    turn=invoke('reveal',()=>reveal(human,locked));
    yield {line:2,value:label[turn.other]+' · '+(turn.called==null?t('Random opener','随机首拳'):t('Guess ','预测 ')+label[turn.called])};
    const auditPrior=turn.called!=null;
    yield {line:3,value:auditPrior?t('Check revealed guess','核对已揭晓预测'):t('Skip · no forecast','首轮无预测，跳过')};
    if(auditPrior)yield* nested('audit',audit());
    invoke('score',()=>score(turn));
    yield {line:9,value:result[turn.result]+' · '+hits+' / '+Math.max(0,n-1)+t(' correct',' 次猜中')};
    if(n<30){
      locked=invoke('seal',()=>seal(human,turn.other));
      waiting=true;
      yield {line:10,value:lockedText(n+1)};
      return false;
    }
    invoke('finish',finish);
    yield {line:11,value:t('Final score ','最终比分 ')+scoreboard.slice(0,2).join(' – ')};
    return true;
  }
  function reset(){
    runner.clear();
    n=hits=0;scoreboard=[0,0,0];hands=[];turn={};review=null;
    x=byte;p=undefined;inbox=locked=null;waiting=false;
    runner.next(); // Lock an opening move before enabling input.
  }
  function submit(move){
    if(!Number.isInteger(move)||move<0||move>2)throw RangeError('Expected 0, 1 or 2');
    if(!waiting||runner.done)return false;
    waiting=false;inbox=move;
    return runner.next();
  }
  function step(){
    if(waiting||runner.done)return false;
    if(!runner.next())throw Error('Unexpected end of turn');
    if(runner.event.line>=10&&runner.next())throw Error('Extra operation after turn');
    return true;
  }
  reset();
  return {reset,submit,step,state:()=>runner.state()};
}
