// Compile with a wasm32 compiler to obtain offsets for the mj330 view.
#include <mujoco/mujoco.h>
#include <stddef.h>
#define FIELD(T, x) const int T##_##x = offsetof(T, x)
FIELD(mjData, qpos);
FIELD(mjData, qvel);
FIELD(mjData, qacc_warmstart);
FIELD(mjData, ctrl);
FIELD(mjData, ncon);
FIELD(mjData, nefc);
FIELD(mjData, contact);
FIELD(mjData, efc_force);
FIELD(mjContact, geom);
FIELD(mjContact, efc_address);
const int sizeContact=sizeof(mjContact);
