export function program(v,t){
  const old=v===1,follow=v===2?'118':old?'y':`y if x > ${v===3?100:150} else 118`;
  const offset=v<6?'':v===6?' - 8':' + offset(dy)';
  const lead=v<43?'0':v<45?'vy / 2':v<56?'anticipate(vy)':'clip(anticipate(vy), -14, 14)';
  const lines=[
    'if not visible: return FIRE',
    'target = '+follow,
    v<10?'# project every incoming ball':v>=17&&v<=52?'if close: target = edge_adjust(y, dy)':'if close: target = y',
    (v<10?'if':'elif')+' dx > 0: target = project('+(old?'190':'188')+')'+offset,
    old?'# no reflection correction':'    target = reflect(target, 42, 208)',
    'tol = '+(old?'3':v<33?'4':v<78?'2 if close else 4':`tolerance(x, dx, last=${v>=81?0:1})`),
    'lead = '+lead,
    'gap = target - (py + lead)',
    v<39?'# no braking rule':'if coasting(gap, vy): return NOOP',
    'return choose(gap, tol)'
  ];
  const guide={
    title:t('One observation, two decisions','同一个观测，两种决策'),
    summary:t('Each row of the author’s log records the ball and paddle. Run any archived rule on that row and compare it with the final decision. The plot follows the recorded game, so an earlier rule cannot change what happens next. Margin comes from the author’s 30 fixed games per snapshot.',
      '原日志逐帧记录球和球拍的状态。让任意一版程序读取同一行，与终版的决策比较。曲线沿用原始对局，因此早期版本选了其他动作也不会改变下一帧。分差来自作者对每份存档的 30 局固定评测。'),
    notes:[
      t('x and y are ball coordinates read from game memory. dx and dy are changes per step. A hidden ball calls for a serve. Positive y points down.','x、y 是从游戏内存读出的球坐标，dx、dy 是每步位移。球不可见时发球。y 轴向下为正。'),
      t('When the ball moves away, decide whether to follow its height or return to a waiting position at y = 118. The first rule always follows the ball.','球远离时，可以跟随当前球高，也可以返回 y = 118 等待。第一版总是跟随球高。'),
      t('Close means an incoming ball at x ≥ 196. Some middle versions compensate for top and bottom corners. Later versions use the current y here.','close 指球朝球拍飞来，且 x ≥ 196。部分中间版本会在上下角附近加补偿，后来的版本在这里直接使用当前 y。'),
      t('Project to the chosen x using y + dy × max(0, x_goal − x) / dx. From snapshot 007 onward an upward or level flight gets an extra −8.','按 y + dy × max(0, 目标横坐标 − x) / dx 外推。自 007 起，球上行或水平移动时再减 8。'),
      t('Reflect a predicted height at the two walls until it is back inside. The first version misses these bounces.','如果预测高度越过边界，就在上下边界上反射，直到回到区间。首版没有考虑反弹。'),
      t('A small tolerance lets the paddle coast near its target. At x ≥ 204 the final rule uses no tolerance for an incoming ball.','tol 为允许的偏差，误差小时可不动。终版在来球 x ≥ 204 时将容差降为零。'),
      t('py is the paddle height and vy is its last displacement. The final version adds half of vy or three quarters at speeds above 12, capped at ±14.','py 是球拍高度，vy 是上一步的位移。终版加上 vy 的一半，速度绝对值超过 12 时改为四分之三，最大补偿为 ±14。'),
      t('Subtract the anticipated paddle position from the target. A negative gap calls for moving up.','从目标位置中减去预估的球拍位置。负数表示目标在上方。'),
      t('If the gap is at most 10 and the paddle is already moving toward the target faster than 4 units per step, stop sending movement commands.','距离不超过 10、球拍正往目标移动且速度超过每步 4 个单位时，停止发出移动指令。'),
      t('UP for a gap below −tol, DOWN above +tol and NOOP in between. Numeric actions are 2, 3 and 0 respectively. FIRE is 1.','小于 −tol 时上移，大于 +tol 时下移，中间保持。动作编号依次为 2、3、0。发球是 1。')
    ]
  };
  return {lines,guide};
}
