export const modes={
  'cpg-run':'cpg_warpfb',
  'cpg-walk':'cpg_warpfb@walk',
  'cpg-mpc':'mpc',
  'cpg-reset':'cpg_reset',
  'cpg-basic':'cpg',
  'cpg-fsm':'fsm'
};
export const defaults='cpg-run';
export const names=t=>({
  'cpg-run':t('CPG · Run','CPG · 跑'),
  'cpg-walk':t('CPG · Walk','CPG · 走'),
  'cpg-mpc':t('CPG + MPC','CPG + MPC'),
  'cpg-reset':t('CPG · Reset','CPG · 触地'),
  'cpg-basic':t('CPG · Basic','CPG · 基础'),
  'cpg-fsm':t('FSM · Control','FSM · 对照')
});
export const seeds=Array.from({length:50},(_,i)=>1000+i);
export const valid=seed=>seeds.includes(Number(seed))?Number(seed):seeds[0];
