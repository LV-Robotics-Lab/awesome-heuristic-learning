// The newer X2 release supports a sloping floor and planner-specific contacts.
#define VARIABLE_GROUND 1
#include "../world.c"

SHOW(matrixQuat) void matrix_quat(void) { mju_mat2Quat(buffer+9,buffer); }
SHOW(sole) int sole(mjModel *m, int to_c) {
  double *b = buffer;
  FIELD(m->geom_solimp, mjNIMP*m->ngeom);
  for (int i=0; i<m->ngeom; ++i) {
    if (to_c) m->geom_contype[i] = (int)*b++;
    else *b++ = m->geom_contype[i];
  }
  for (int i=0; i<m->ngeom; ++i) {
    if (to_c) m->geom_conaffinity[i] = (int)*b++;
    else *b++ = m->geom_conaffinity[i];
  }
  return b-buffer;
}
static int observed;
void note_lag(int lag) { observed=lag; }
SHOW(lag) int observed_lag(void) { return observed; }

typedef int Estimator(mjModel *,mjData *,void *,void *,double *,int,int,int,double);
extern Estimator estimate0, estimate1;
extern int drive(Estimator *,void **,void *,void *,void **,double *,int,int,int,int,int,int,double);
SHOW(stepX2) int step_x2(mjModel *model,mjData *state,mjModel *nominal,mjModel *plan,mjData *solver,
    void *work,double *out,double *angles,void *filter,void *rows,double *sent,
    double *q,double *v,double *pos,double *rot,double *vel,
    int tick,int count,int n,int len,int palms,int initial,double deadline) {
  void *fixed[]={model,state,nominal,plan,solver,work,out,angles};
  void *refs[]={q,v,pos,rot,vel};
  return drive(palms?estimate1:estimate0,fixed,filter,rows,refs,sent,tick,count,n,len,palms,initial,deadline);
}
