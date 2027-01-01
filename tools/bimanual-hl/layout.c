/* Use the exact field order of mj_saveModel. This helper has no MuJoCo calls. */
#include <stdint.h>
#include <stdlib.h>
#include <mujoco/mujoco.h>
#include <mujoco/mjxmacro.h>
typedef void (*chunk_fn)(const char*, const char*, int, int, int);
void fields(const mjModel* m, chunk_fn chunk) {
  chunk("header", "int", 5, 1, 4);
  #define X(name) chunk("size." #name, "mjtSize", 1, 1, sizeof(m->name));
  MJMODEL_SIZES
  #undef X
  chunk("options","opt",1,1,sizeof(mjOption));
  chunk("visual","vis",1,1,sizeof(mjVisual));
  chunk("statistic","stat",1,1,sizeof(mjStatistic));
  MJMODEL_POINTERS_PREAMBLE(m);
  #define X(type,name,nr,nc) chunk(#name, #type, m->nr,nc,sizeof(type));
  MJMODEL_POINTERS
  #undef X
}
