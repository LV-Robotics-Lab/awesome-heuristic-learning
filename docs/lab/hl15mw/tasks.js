import {spec,starts} from './settings.js';

export const names={
  Basketball:['Basketball','投篮'],Assembly:['Assembly','套螺母'],Disassemble:['Disassemble','取螺母'],
  BinPicking:['Bin picking','跨箱搬运'],BoxClose:['Box close','盖盒子'],
  PegInsertSide:['Side insertion','侧向插销'],StickPush:['Stick push','推杆'],
  StickPull:['Stick pull','拉杆'],PickPlaceWall:['Over the wall','越墙放置'],ShelfPlace:['Shelf','上架']
};

export const rules={
  Basketball:['The ball must be within 80 mm of the hoop target, with height error counted twice. Passing through counts for Any. Final checks only step 500.',
    '球心到篮筐目标的加权距离须不超过 80 毫米，高度误差算两倍。经过也算曾达标，末步只看第 500 步。'],
  Assembly:['The nut centre must be below the top of the peg and within 20 mm of its axis. The policy can photograph the held ring to refine alignment.',
    '螺母中心须低于柱顶，且与柱轴的水平距离小于 20 毫米。抓起后可再拍照修正对中误差。'],
  Disassemble:['Raise the specified marker on the nut above the target. The signed gap turns negative above the goal. Gripper release is optional.',
    '把螺母上的指定标记提到目标高度以上。读数为目标高度减去标记高度，高过目标时为负。夹爪可继续夹着螺母。'],
  BinPicking:['Move the green block within 50 mm of the destination bin centre. Its blue shape provides a reference for the source bin.',
    '把绿色方块搬到离目标箱中心不超过 50 毫米处。蓝色目标箱也为第一只箱子提供定位参考。'],
  BoxClose:['The lid reference point must be less than 80 mm from its target. The camera uses a gray handle and a green marker.',
    '盒盖参考点到目标的距离须小于 80 毫米。相机从灰色把手和绿色标记定位。'],
  PegInsertSide:['Position the peg head within 70 mm. The distance doubles both the lateral and vertical offsets before taking the norm.',
    '把插销头送入 70 毫米的加权范围内。计算距离前，横向和高度偏差各乘以二。'],
  StickPush:['The lifted stick must be near the gripper. The offset slot point also has to finish within 120 mm of the goal.',
    '抬起的杆要靠近夹爪，槽位的偏移参考点也要进入目标的 120 毫米范围。'],
  StickPull:['The slot must be within 120 mm while the tip is inserted. Relative tip coordinates in mm must satisfy x ≥ 0, |y| ≤ 40 and |z| ≤ 60.',
    '开口与目标相距不超过 120 毫米，杆尖还须插在开口里。相对坐标按毫米计，须满足 x ≥ 0、|y| ≤ 40、|z| ≤ 60。'],
  PickPlaceWall:['Clear the wall and reach the blue marker within 70 mm. The controller can triangulate its height from top and side views.',
    '越过隔墙，把方块放到蓝色标记 70 毫米以内。策略可以通过俯视与侧视图三角测量目标高度。'],
  ShelfPlace:['Put the block within 70 mm of the goal. The policy uses the white shelf edges. The green site is offset by the shelf transform, so the evaluator uses its own target position.',
    '把方块放到目标 70 毫米以内。策略从白色搁板边缘定位。绿色标记受搁架坐标变换影响，实际判定以评测器保存的目标位置为准。']
};

export function settings(search){
  const raw=search.get('task'),choice=search.get('actor'),layout=Number(search.get('layout'));
  const task=Object.hasOwn(spec,raw)?raw:'Basketball';
  const kind=task!=='Basketball'||choice==='quality'?'quality':choice==='paired'?'paired':'timed';
  const index=Number.isInteger(layout)&&layout>0&&layout<=500?layout:1;
  const seed=starts[kind==='quality'?'quality':'paired'][index-1];
  const lens=search.get('draw')==='vertex'?'vertex':'classic';
  const selection=search.get('revision');
  const stop=task==='StickPull'&&['loss','hit'].includes(selection)?selection:'read';
  return {task,kind,index,seed,lens,stop};
}
