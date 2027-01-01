// Appended to tools/mj36/world.c. Keep both the evaluator scratch space
// and the renderer out of the integration state, including warm starts.
static mjData *scratch, *view;
static mjtNum mass[8], inertia[24];

EXPORT(prepare) int prepare(void) {
  if (m->nbody != 8 || m->nq != 9 || m->nv != 9 || m->nu != 6 ||
      m->njnt != 9 || m->ngeom != 8 || m->opt.integrator != mjINT_RK4 ||
      m->opt.timestep != .002) return 0;
  scratch = mj_makeData(m);
  view = mj_makeData(m);
  if (!scratch || !view) return 0;
  mju_copy(mass, m->body_mass, 8);
  mju_copy(inertia, m->body_inertia, 24);
  return 1;
}

EXPORT(scale_bodies) void scale_bodies(double ratio) {
  for (int k=1; k<8; ++k) {
    m->body_mass[k] = mass[k] * ratio;
    for (int j=0; j<3; ++j) {
      m->body_inertia[3*k+j] = inertia[3*k+j] * ratio;
    }
  }
  mj_setConst(m, scratch);
}

EXPORT(body_mass) double *bodies(void) { return m->body_mass; }
EXPORT(body_inertia) double *inertias(void) { return m->body_inertia; }
EXPORT(render) void render(void) { mj_fwdPosition(m, view); }
EXPORT(view_qpos) double *positions(void) { return view->qpos; }
EXPORT(geom_xyz) double *xyz(void) { return view->geom_xpos; }
EXPORT(geom_mat) double *mat(void) { return view->geom_xmat; }
EXPORT(anchors) double *joints(void) { return view->xanchor; }
