// Single-worker binding to upstream MuJoCo 3.4.0, with a separate observer.
#include <emscripten/emscripten.h>
#include <mujoco/mujoco.h>
#include <string.h>

#define API EMSCRIPTEN_KEEPALIVE

_Static_assert(mjVERSION_HEADER == 340, "MuJoCo 3.4.0");
_Static_assert(sizeof(mjtNum) == 8, "double precision");

static mjModel *model;
static mjData *data, *observer;
static char problem[2048];
static int key, gyro, feet[2], soles[2], ground;
static double xyzn[2][8];

API void dispose(void) {
    if (data) mj_deleteData(data);
    if (observer) mj_deleteData(observer);
    if (model) mj_deleteModel(model);
    model = NULL; data = NULL; observer = NULL;
}

API const char *prepare(void) {
    dispose();
    model = mj_loadXML("/walk.xml", NULL, problem, (int)sizeof problem);
    if (!model) return problem;
    if (mj_version() != 340 || model->nbody != 16 || model->nq != 21 || model->nv != 20
        || model->nu != 14 || model->nmesh != 4 || model->ngeom != 6 || model->njnt != 15)
        return "Unexpected robot_walk.xml dimensions";
    key = mj_name2id(model, mjOBJ_KEY, "STAND");
    gyro = mj_name2id(model, mjOBJ_SENSOR, "imu_ang_vel");
    feet[0] = mj_name2id(model, mjOBJ_SITE, "left_foot");
    feet[1] = mj_name2id(model, mjOBJ_SITE, "right_foot");
    soles[0] = mj_name2id(model, mjOBJ_GEOM, "left_foot_collision");
    soles[1] = mj_name2id(model, mjOBJ_GEOM, "right_foot_collision");
    ground = mj_name2id(model, mjOBJ_GEOM, "floor");
    if (key<0 || gyro<0 || feet[0]<0 || feet[1]<0 || soles[0]<0 || soles[1]<0 || ground<0)
        return "Missing joint, sensor, keyframe or floor";
    gyro = model->sensor_adr[gyro];
    data = mj_makeData(model); observer = mj_makeData(model);
    if (!data || !observer) return "Cannot allocate the world";
    return NULL;
}

#ifdef DUCK_ARM_MATH
/* Optional dispatch to another WebAssembly function only after its result
 * has been checked on this CPU. Otherwise use the C library's software fma. */
typedef double (*madd_fn)(double x, double y, double z);
extern double __real_fma(double, double, double);
static madd_fn accelerated;
double __wrap_fma(double x,double y,double z) {
    return accelerated ? accelerated(x,y,z) : __real_fma(x,y,z);
}
API int install_madd(madd_fn fn) {
    if (!fn || fn(1.0+0x1p-27,1.0-0x1p-27,-1.0) != -0x1p-54) return 0;
    accelerated=fn;
    return 1;
}
#endif

API int id(int type) {
    return ((int[]){key,ground,soles[0],soles[1],feet[0],feet[1],gyro})[type];
}
API const char *nameAt(int kind,int id) {
    return mj_id2name(model,kind?mjOBJ_BODY:mjOBJ_JOINT,id);
}
API int jointAt(int actuator) { return model->actuator_trnid[2*actuator]; }
API void timestep(double value) { model->opt.timestep=value; }
API void reset(void) { mj_resetDataKeyframe(model,data,key); }
API void refresh(void) { mj_forward(model,data); }
API void advance(void) { mj_step(model,data); }
API int warnings(void) {
    int mask=0;
    for (int i=0; i<mjNWARNING; ++i) if (data->warning[i].number) mask |= (1<<i);
    return mask;
}

API double *home(void) {return model->key_ctrl+key*model->nu;}
API double *joint_limits(void) {return model->jnt_range+2;}
API double *qpos(void) {return data->qpos;}
API double *qvel(void) {return data->qvel;}
API double *control(void) {return data->ctrl;}
API double *force(void) {return data->xfrc_applied+6;}
API double *angular(void) {return data->sensordata+gyro;}
API double *matrix(void) {return data->xmat+9;}
API double *moment(void) {return data->actuator_force;}
API double *foot(int side) {return data->site_xpos+3*feet[side];}
API double clock_s(void) {return data->time;}
API int count(void) {return data->ncon;}
API int pair_at(int n,int j) {return data->contact[n].geom[j];}
API int support(void) {
    int mask=0;
    for (int n=0;n<data->ncon;n++) {
        const int *g=data->contact[n].geom;
        int other=g[0]==ground ? g[1] : g[1]==ground ? g[0] : -1;
        if (other==soles[0]) mask |= 1;
        if (other==soles[1]) mask |= 2;
    }
    return mask;
}

// An inspection uses new body poses and sites without changing the live
// integration state. Contact forces refer to the most recent force solve.
API void observe(void) {
    memcpy(observer->qpos,data->qpos,model->nq*sizeof(double));
    mj_kinematics(model,observer);
    for(int side=0;side<2;side++) {
        double *out=xyzn[side];
        memcpy(out,observer->site_xpos+3*feet[side],3*sizeof(double));
        memset(out+3,0,5*sizeof(double));
        for(int n=0;n<data->ncon;n++) {
            mjContact *c=data->contact+n;
            if (!((c->geom[0]==ground && c->geom[1]==soles[side]) ||
                  (c->geom[1]==ground && c->geom[0]==soles[side]))) continue;
            double wrench[6]={0};
            mj_contactForce(model,data,n,wrench);
            for(int j=0;j<3;j++) out[3+j]+=c->pos[j];
            out[6]+=wrench[0];
            out[7]++;
        }
        if(out[7]) for(int j=0;j<3;j++) out[3+j]/=out[7];
    }
}
API double *bodies(void) {return observer->xpos;}
API double *rotations(void) {return observer->xquat;}
API double *markers(void) {return xyzn[0];}
API double *live_positions(void) {return data->xpos;}
API double *live_orientations(void) {return data->xquat;}
