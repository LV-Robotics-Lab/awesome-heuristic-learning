// Shared single-world adapter. EnvPool also reads contact loads and sites.
#include "../mj315/world.c"
FIELD(display, xanchor)
FIELD(data, xipos)
FIELD(data, cfrc_ext)
FIELD(data, qfrc_constraint)
FIELD(data, qfrc_applied)
FIELD(data, site_xpos)
FIELD(model, body_mass)
COUNT(njnt) COUNT(nsite)
SHOW(post) void post(void) { mj_rnePostConstraint(model, data); }
