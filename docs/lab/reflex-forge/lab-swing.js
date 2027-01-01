export function policy(o, step, mem) {
  const P = {
    maxVx: 0.75,
    kp: 0.201,
    kd: 0.207,
    damping: 1.6,
    cross: 18.674,
    limit: 2.05,
    horizon: 156,
    vertical: 0.133,
    anticipate: 0.7
  };
  const clip = (a, m) => Math.max(-m, Math.min(m, a));
  let pace = clip((o.padX-o.x)*0.034, P.maxVx);
  let aim = o.padY-o.ropeLen;
  let rate = 0;
  for (const g of o.gates) {
    if (o.x > g.x+g.w+P.cross) continue;
    aim = g.gapY-o.ropeLen/2;
    rate = P.anticipate*g.gapVy;
    if (g.x-o.x > 25 && g.x-o.x < 72 && Math.abs(aim-o.y)>24) pace *= 0.35;
    break;
  }
  for (const w of o.staticObstacles) {
    if (o.x+P.horizon < w.x || o.x > w.x+w.w+P.cross) continue;
    const top = w.y-o.ropeLen-P.cross;
    const low = w.y+w.h+P.cross;
    if (aim > top && aim < low) {
      aim = top>28 && (low>o.height-o.ropeLen-20 || Math.abs(o.y-top)<Math.abs(o.y-low)) ? top : low;
      rate = 0;
    }
  }
  const climb = clip((aim-o.y)*P.vertical+rate,P.limit);
  const ax = P.kp*(pace-o.vx)+0.033*pace+P.damping*o.ropeOmega;
  const ay = P.kd*(climb-o.vy)+0.033*climb;
  const fx = clip((ax-o.windX)/0.34,1);
  const fy = clip((ay-o.gravity)/0.38,1);
  return {fx,fy};
}
