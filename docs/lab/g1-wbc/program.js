import {tag} from '../program-view/view.js?v=line2';
import {recorded} from '../program-view/recorded.js';
import * as steps from './steps.js';

export const repo='https://github.com/mornight-lab/code-as-wbc';
export function program(context,jump,pause){
  const t=context.tr;
  return recorded(context,jump,pause,{...steps,repo,first:233,
    note:t(
    'Selected operations in this controller tick. Each loop appears once. Select a row to inspect its value.',
    '本轮控制实际执行的关键步骤。循环汇总为一行。选择一行查看对应数值。'),
    intro(guide,numbered){
      const intro=tag(guide,'section','ms-summary');
      tag(intro,'h4','',t('What does G1 compute?','G1 在计算什么？'));
      tag(intro,'p','',t(
        'The browser runs the C++ controller on recorded joint and IMU readings, motion requests and arm references. It computes targets for the legs and waist. The measured pose shows how the robot moved during the recording.',
        '浏览器把实录的关节和惯性传感器读数、运动指令及手臂参考角输入 C++ 控制器，重新计算双腿和腰部的目标角。实测姿态展示的是录制时机器人的动作。'));
      tag(intro,'p','',t(
        'The orange ring marks the selected joint. Teal shows the computed target on the same pelvis after line 445. Use By line to slow down a single tick. The menu shows the requested direction and measured displacement during each command.',
        '橙色圆圈标出所选关节。第 445 行执行后，青色叠影显示同一骨盆姿态下的目标角。选“逐行慢放”可以拆开看一个控制周期。菜单显示指令方向和该段实测位移。'));
      numbered(intro,'native/src/controller.cpp',232);
    }
  });
}
