
// MuJoCo 3.3.2. Keep the live dynamics state, IK scratch space, tactile
// reconstruction and render data separate. All calls are single-threaded.
COUNT(nsensor)
FIELD(model,jnt_type) FIELD(model,body_jntadr) FIELD(model,body_gravcomp)
FIELD(model,body_subtreemass) FIELD(model,sensor_adr) FIELD(model,sensor_dim)
FIELD(model,actuator_forcerange) FIELD(model,actuator_gainprm) FIELD(model,actuator_biasprm)
FIELD(model,geom_pos) FIELD(model,geom_quat)
FIELD(data,subtree_com)
SHOW(sensor_name) const char *sensor_name(int i){return mj_id2name(model,mjOBJ_SENSOR,i);}
SHOW(mesh_name) const char *mesh_name(int i){return mj_id2name(model,mjOBJ_MESH,i);}
SHOW(actuator_name) const char *actuator_name(int i){return mj_id2name(model,mjOBJ_ACTUATOR,i);}

static mjData *ik=NULL,*proprio=NULL;
static mjData *state(int i){return i==1?ik:(i==2?proprio:data);}
SHOW(recycle) void recycle(void){
  if(ik) mj_deleteData(ik);
  if(proprio) mj_deleteData(proprio);
  ik=proprio=NULL;
}
SHOW(initialize) void initialize(int with_proprio){
  if(!ik) ik=mj_makeData(model);
  if(with_proprio && !proprio) proprio=mj_makeData(model);
  mj_resetData(model,data);
  mj_resetData(model,ik);
  if(proprio) mj_resetData(model,proprio);
}
SHOW(field) double *g1field(int i, int f){
  mjData *d=state(i);
  switch(f){
    case 0:return d->qpos;          case 1:return d->qvel;
    case 2:return d->xpos;          case 3:return d->xmat;
    case 4:return d->xquat;         case 5:return d->subtree_com;
    case 6:return d->qfrc_bias;     case 7:return d->sensordata;
    case 8:return d->actuator_force;
    case 9:return d->qfrc_applied;  case 10:return d->xfrc_applied;
    case 11:return d->ctrl;
    default:return NULL;
  }
}
SHOW(eval_state) void eval_state(int i,int op,int n){
  mjData *d=state(i);
  if(op==0) mj_kinematics(model,d);
  else if(op==1) mj_comPos(model,d);
  else if(op==2) mj_comVel(model,d);
  else if(op==3) mj_rne(model,d,0,d->qfrc_bias);
  else if(op==4) mj_forward(model,d);
  else if(op==5) for(int k=0;k<n;++k) mj_step(model,d);
}
SHOW(jac) void jac(int i,double *xyz,double *ang,double *p,int b){
  if(p) mj_jac(model,state(i),xyz,ang,p,b);
  else mj_jacBody(model,state(i),xyz,ang,b);
}
SHOW(contacts) int contacts(double *a,int cap){
  if(data->ncon>cap) return -1;
  for(int i=0;i<data->ncon;i++,a+=14){
    const mjContact *c=data->contact+i;
    a[0]=c->geom[0];a[1]=c->geom[1];
    mju_copy3(a+2,c->pos);mju_copy3(a+5,c->frame);
    mj_contactForce(model,data,i,a+8);
  }
  return data->ncon;
}
SHOW(view) void view(void) {
  mju_copy(display->qpos,data->qpos,model->nq);
  mj_kinematics(model,display);
}
