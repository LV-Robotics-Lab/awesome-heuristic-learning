// Equivalent to VQF(0.001, magTs=0.020, tauAcc=3.0) in simulation/sensors.py.
// The VQF implementation comes from the pinned MIT release, unmodified.
#include "vqf.hpp"

static VQF estimator(0.001, -1, 0.020);

extern "C" void z_attitude_reset(double q[4]) {
    VQFParams p;
    p.tauAcc = 3.0;
    estimator = VQF(p, 0.001, -1, 0.020);
    estimator.getQuat6D(q);
}

extern "C" void z_update(const double *a) { estimator.update(a, a+3); }
extern "C" void z_update_mag(const double *b) { estimator.updateMag(b); }
extern "C" void z_quat(double *q, int compass) {
    if (compass) estimator.getQuat9D(q);
    else estimator.getQuat6D(q);
}
