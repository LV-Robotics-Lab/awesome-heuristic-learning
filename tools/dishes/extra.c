
// Separate planning scratch state from the live integration state. The FK view
// can reuse this storage, since every planner FK starts by sending fresh qpos.
COUNT(nplugin)
FIELD(model, jnt_type) FIELD(model, jnt_bodyid)
FIELD(model, geom_pos) FIELD(model, geom_quat)
FIELD(data, efc_force)
SHOW(nefc) int n_constraint(void) {return data->nefc;}
SHOW(planner_velocity) double *planner_velocity(void) {return display->qvel;}
SHOW(planner_fk) void planner_fk(int op) {
  if (op==0) mj_kinematics(model,display);
  else if (op==1) mj_comPos(model,display);
  else if (op==2) mj_fwdPosition(model,display);
  else if (op==3) mj_forward(model,display);
}
SHOW(jac) void jac(int live, double *out, double *point, int body) {
  mj_jac(model, live?data:display, out, NULL, point, body);
}
SHOW(mul) void mul(double *out, double *in) {mj_mulM(model,data,out,in);}
SHOW(contacts) int contacts(double *a, int cap) {
  if (data->ncon>cap) return -1;
  for (int i=0;i<data->ncon;i++,a+=8) {
    const mjContact *c = data->contact+i;
    a[0]=c->geom[0]; a[1]=c->geom[1];
    a[2]=c->efc_address;
    a[3]=a[2]>=0?data->efc_force[c->efc_address]:0;
    mju_copy3(a+4,c->pos);
    a[7]=c->dist;
  }
  return data->ncon;
}
SHOW(view) void view(void) {
  mju_copy(display->qpos,data->qpos,model->nq);
  mj_kinematics(model,display);
}
SHOW(passive) double passive(void) {
  double m=0;
  for (int i=0;i<model->nv;i++) {
    if (i>=69) m=mju_max(m, mju_abs(data->qfrc_actuator[i]));
    m=mju_max(m, mju_abs(data->qfrc_applied[i]));
  }
  for (int i=0;i<model->nbody*6;i++) m=mju_max(m,mju_abs(data->xfrc_applied[i]));
  return m;
}
