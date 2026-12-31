// Additional read-only buffers for Gymnasium's observations and the renderer.
// No extra forward call. Expose exactly the data left by each Gymnasium step.
EXPORT(geom_xpos) double* pp_geom_xpos(void) { return d->geom_xpos; }
EXPORT(geom_xmat) double* pp_geom_xmat(void) { return d->geom_xmat; }
EXPORT(site_xpos) double* pp_site_xpos(void) { return d->site_xpos; }
EXPORT(xanchor) double* pp_anchor(void) { return d->xanchor; }
EXPORT(qfrc_constraint) double* pp_qfrc_constraint(void) { return d->qfrc_constraint; }
EXPORT(nsite) int pp_nsite(void) { return m->nsite; }
EXPORT(ngeom) int pp_ngeom(void) { return m->ngeom; }
EXPORT(njnt) int pp_njnt(void) { return m->njnt; }
EXPORT(ncon) int pp_ncon(void) { return d->ncon; }
