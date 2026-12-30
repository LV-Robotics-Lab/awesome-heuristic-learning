export const revision='4ee6d1f71594b4ecb7c70d24855195ea0638d203';
export const repo='gaoypeng/gaoypeng.github.io';
export const path='code-solve-jepa/';
export const gao='https://github.com/'+repo+'/blob/'+revision+'/'+path;
export const image='https://pbs.twimg.com/media/HauFWRlXIAAGQ3F.jpg?name=orig';
export const peer='https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/';
export const source=id=>id==='jepa4868'?'https://x.com/ZenghaoTang/status/2137949095679443322':gao+'policy.py';
export function settings(params,id){
  const task=params.get('task'),layout=Number(params.get('layout')),tang=id==='jepa4868';
  return {id,tang,task:['jepa','tracking','cube','marker','airpods'].includes(task)?task:tang?'tracking':'jepa',
    index:Number.isInteger(layout)&&layout>=1&&layout<=100?layout-1:0};
}
