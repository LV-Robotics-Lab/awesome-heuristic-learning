export const robots=Object.freeze({
  unitree_g1:'Unitree G1',
  unitree_h1:'Unitree H1',
  t2:'Booster T2',
  booster_t1_29dof:'Booster T1',
  engineai_pm01:'EngineAI PM01',
  x2_ultra:'AgiBot X2 Ultra'
});
export const isCross=name=>Object.hasOwn(robots,name);
