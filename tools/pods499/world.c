// Adapter for the scalar 3.2.7 MuJoCo engine. No embedded scene or motion.
// The JavaScript side transfers model fields by name from the MJCF parser.
// This adapter accepts only the primitive, plugin-free SCARA scene.
#include <stdlib.h>
#include <math.h>
#include <mujoco/mujoco.h>
#include <mujoco/mjxmacro.h>
#include "engine/engine_io.h"
#include "sizes.h"

#define EXPORT(name) __attribute__((export_name(#name)))
static mjModel *m;
static mjData *d;
static mjModel in;
extern int count(const char *name);
extern void field(const char *name, void *dst, int length, int width);

EXPORT(closeWorld) void closeWorld(void) {
  if (d) mj_deleteData(d);
  if (m) mj_deleteModel(m);
  d=NULL;
  m=NULL;
}

EXPORT(openWorld) int openWorld(void) {
  closeWorld();
#define X(name) in.name = count(#name);
  MJMODEL_INTS
#undef X
  if (in.nq!=20 || in.nv!=18 || in.nu!=6 || in.nbody!=12 || in.ngeom!=231 ||
      in.nsite!=1 || in.nmesh || in.nflex || in.nmocap || in.nplugin ||
      in.narena!=8*1024*1024 || in.nkey || in.nsensor || in.neq || in.nwrap) return -1;
  mj_makeModel(&m, SIZES);
  if (!m) return -2;
  // The allocation padding is private to this engine.
  size_t allocated=m->nbuffer;
#define X(name) m->name = in.name;
  MJMODEL_INTS
#undef X
  m->nbuffer=allocated;
  MJMODEL_POINTERS_PREAMBLE(m)
#define X(type, name, rows, cols) if (m->rows && (cols)) \
  field(#name, m->name, m->rows*(cols), sizeof(type));
  MJMODEL_POINTERS
#undef X
  mj_defaultOption(&m->opt);
#define IMPORT(key) field("opt." #key,&m->opt.key,1,sizeof(m->opt.key))
  IMPORT(timestep);
  IMPORT(cone);
  IMPORT(integrator);
  IMPORT(iterations);
  IMPORT(impratio);
  IMPORT(tolerance);
#undef IMPORT
  if (m->opt.timestep!=.001 || m->opt.cone!=mjCONE_ELLIPTIC ||
      m->opt.integrator!=mjINT_IMPLICITFAST || m->opt.iterations!=55) return -3;
  if (mj_validateReferences(m)) return -4;
  d=mj_makeData(m);
  if (!d) return -5;
  m->opt.disableflags |= mjDSBL_CONTACT;
  mj_setConst(m,d);
  m->opt.disableflags &= ~mjDSBL_CONTACT;
  mj_resetData(m,d);
  return mj_version();
}
EXPORT(reset) void reset(void) {mj_resetData(m,d);}
EXPORT(step) void step(void) {for (int i=0;i<10;i++) mj_step(m,d);}
EXPORT(forward) void forward(void) {mj_forward(m,d);}
EXPORT(elapsed) double elapsed(void){return d->time;}
EXPORT(qpos) double *qpos(void){return d->qpos;}
EXPORT(ctrl) double *ctrl(void){return d->ctrl;}
EXPORT(site) double *site(void){return d->site_xpos;}
EXPORT(geompos) double *geompos(void){return d->geom_xpos;}
EXPORT(geomrot) double *geomrot(void){return d->geom_xmat;}
EXPORT(warnings) int *warnings(void) {
  static int buf[mjNWARNING];
  for(int i=0;i<mjNWARNING;i++)buf[i]=d->warning[i].number;
  return buf;
}
EXPORT(ncon) int ncon(void){return d->ncon;}
EXPORT(contacts) int *contacts(void) {
  static int pairs[2048];
  if(d->ncon>1024)return NULL;
  for(int i=0;i<d->ncon;i++)for(int j=0;j<2;j++)pairs[i*2+j]=d->contact[i].geom[j];
  return pairs;
}
