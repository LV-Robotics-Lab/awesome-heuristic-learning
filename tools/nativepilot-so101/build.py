"""Build the C++ episode with value probes and a browser physics bridge."""
import os, shutil,subprocess,tempfile
from pathlib import Path

root=Path(__file__).resolve().parents[2]/'docs/lab/nativepilot-so101'
src=root/'source'
sim=(src/'so101_mujoco_sim.cpp.txt').read_text().splitlines()
policy=(src/'so101_policy.cpp.txt').read_text().splitlines()

def probes(lines,markers):
    for i,text in markers.items():
        lines[i-1]+='\nevent('+text+');'

probes(policy,{
    29:'16,dist,step_mag',
    56:'17,det',
    82:'18,pitch_err',
    97:'19,q_out[0],q_out[1],q_out[2],q_out[3]',
    120:'7,rux,ruy,tux,tuy',
    140:'8,hold_dx,hold_dy,hold_xy_err',
    225:'9+o->stage,goal[0],goal[1],goal[2],jaw_cmd',
    227:'20,act.next_stage,act.next_stage_steps,jaw_cmd'
})
probes(sim,{
    117:'1,mass_kg,fric,tgt_x,tgt_y',
    136:'2,cube_x,cube_y',
    185:'3,obs.stage,obs.stage_steps,obs.q[5],step',
    192:'4,obs.jac_pos[0],obs.jac_pos[1],obs.jac_pos[2]',
    203:'5,obs.obj_pos[0],obs.obj_pos[1],obs.obj_pos[2]',
    213:'6,max_obj_z,xy_err,obj_spd,settled_steps',
    225:'6,max_obj_z,xy_err,obj_spd,settled_steps',
    234:'21,cmd.dof[5],viol.clamped,cmd.dof[0],cmd.dof[1]',
    242:'22,obs.stage,obs.stage_steps',
    247:'23,rep.duration_s'
})
sim[228]+='last={obs,pact};'
sim[246]+='if(step+1<MAX_STEPS)co_await std::suspend_always{};'
sim[102]=sim[102].replace('So101EpisodeReport run_so101_episode','Episode run_episode')
with tempfile.TemporaryDirectory() as temp:
    p=Path(temp)
    (p/'nativepilot').mkdir()
    for f in ('so101_sim.hpp','autonomy_core.hpp'):
        shutil.copyfile(src/(f+'.txt'),p/'nativepilot'/f)
    (p/'policy.inc').write_text('\n'.join(policy)+'\n')
    (p/'episode.inc').write_text('\n'.join(sim[90:]).replace('return rep;', 'co_return rep;')+'\n')
    subprocess.run([str(Path(os.environ['WASI_SDK'])/'bin/clang++'),'-O3','-ffp-contract=off','-std=c++23','-fno-exceptions',
        '-mexec-model=reactor','-Wl,--strip-all','-I'+temp,str(Path(__file__).with_name('bridge.cpp')),
        '-o',str(root/'episode.wasm')],check=True)
