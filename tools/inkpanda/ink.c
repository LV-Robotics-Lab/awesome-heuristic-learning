
// Additional exports for the hand and marker. Appended to tools/mj315/world.c.
// These rows return the values the Python evaluator accesses immediately after
// mj_step. No call to mj_forward is inserted between integration and scoring.
#include <string.h>

FIELD(data,qfrc_actuator)
FIELD(data,qfrc_bias)
FIELD(data,site_xpos)
FIELD(data,cam_xpos)
FIELD(data,cam_xmat)
FIELD(model,actuator_forcerange)
SHOW(ink_key) void ink_key(void) {mj_resetDataKeyframe(model,data,0);}
SHOW(ink_time) void ink_time(double value) {data->time=value;}
SHOW(ink_ready) int ink_ready(double mass,double hand,double table,double paper){
  if(model->nu!=23 || model->nq!=30 || model->nv!=29 || model->ncam!=3) return -1;
  int id=mj_name2id(model,mjOBJ_BODY,"pen");
  int t=mj_name2id(model,mjOBJ_GEOM,"table");
  int p=mj_name2id(model,mjOBJ_GEOM,"paper");
  if(id<0 || t<0 || p<0 || model->body_mass[id]<=0) return -2;
  // Load a fresh, unscaled MJB per trial. The placeholder coefficients
  // 1.125, .625, .375 in the compiled scene mark randomized materials.
  for(int i=0;i<model->ngeom;i++){
    if(model->geom_friction[3*i]==1.125) model->geom_friction[3*i]=hand;
  }
  model->geom_friction[3*t]=table;
  model->geom_friction[3*p]=paper;
  double scale=mass/model->body_mass[id];
  for(int i=0;i<3;i++) model->body_inertia[id*3+i]*=scale;
  model->body_mass[id]=mass;
  mj_setConst(model,data);
  return id;
}
SHOW(ink_ray) double ink_ray(double x,double y,double z,double i,double j,double k,int excluded){
  const mjtByte visible[6]={1,1,1,0,0,0};
  const mjtNum o[3]={x,y,z}, r[3]={i,j,k};
  return mj_ray(model,data,o,r,visible,1,excluded,NULL,NULL);
}
SHOW(ink_contacts) int ink_contacts(double *out,int cap,int pen){
  if(data->ncon>cap) return -1;
  for(int i=0;i<data->ncon;i++,out+=11){
    const mjContact *c=data->contact+i;
    out[0]=c->geom[0]; out[1]=c->geom[1];
    memcpy(out+2,c->pos,3*sizeof(double));
    if(model->geom_bodyid[c->geom[0]]==pen || model->geom_bodyid[c->geom[1]]==pen)
      mj_contactForce(model,data,i,out+5);
    else memset(out+5,0,6*sizeof(double));
  }
  return data->ncon;
}
SHOW(ink_rot) double ink_rot(double x,double y,double z,double a,double b,double c,double f,int axis){
  mjtNum result[3];
  const mjtNum vec[3]={x,y,z}, quat[4]={a,b,c,f};
  mju_rotVecQuat(result,vec,quat);
  return result[axis];
}

SHOW(ink_pos) const double* ink_pos(void){return display->xpos;}
SHOW(ink_quat) const double* ink_quat(void){return display->xquat;}
FIELD(model,geom_pos)
FIELD(model,geom_quat)

SHOW(ink_align) double ink_align(double x,double y,double z,int k){
  mjtNum quat[4];
  const mjtNum v[3]={x,y,z};
  mju_quatZ2Vec(quat,v);
  return quat[k];
}
