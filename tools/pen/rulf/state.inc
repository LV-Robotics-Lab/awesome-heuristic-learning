
// Rulf forecasts branch from the full integration state, including time,
// velocity and the solver warm start. Reuse MuJoCo's native state layout.
SHOW(state_size) int state_size(void) {
  return mj_stateSize(model, mjSTATE_INTEGRATION);
}
SHOW(snapshot) void snapshot(double *storage) {
  mj_getState(model, data, storage, mjSTATE_INTEGRATION);
}
SHOW(restore) void restore(const double *storage) {
  mj_resetData(model, data);
  mj_setState(model, data, storage, mjSTATE_INTEGRATION);
}
