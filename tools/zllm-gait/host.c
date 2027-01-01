// Adapter for the 250 Hz Native exchange in demos/gait/communication/bridge.py.
// Compile the upstream C directly. The Python plant/sensor conversions below
// follow simulation/{sensors,contacts,observe}.py (Apache-2.0, Chao Liu).
// All times passed to the original CAN network are integer nanoseconds.
#include <stdint.h>
#include <string.h>
#include <math.h>
#include "world.c"  // shared tools/mj315 ABI, compiled with the pinned 3.17.0 source
#include "engine.h"
#include "network.h"
#include "drive.h"
#include "probe.h"

void z_attitude_reset(double *q);
void z_update(const double *sample);
void z_update_mag(const double *sample);
void z_quat(double *out, int compass);
uint32_t hw_initial(struct session *, unsigned int, struct hw_reference *);

enum { SAMPLES = 8, WORDS = 85, MAX_EDGES = 64, MAX_PATHS = 512 };
_Static_assert(sizeof(struct hw_input) == WORDS * 4, "Observation ABI");
_Static_assert(sizeof(struct hw_output) == 66 * 4, "Motor ABI");
_Static_assert(sizeof(struct hw_report) == 4 * 160, "CAN report ABI");
_Static_assert(sizeof(struct hw_view) == 4 * 10, "Frame ABI");
_Static_assert(sizeof(struct hw_motion_log) == 4 * 11, "Navigation ABI");
_Static_assert(sizeof(double) == sizeof(mjtNum), "MuJoCo precision");
_Static_assert(mjVERSION_HEADER == 3017000, "MuJoCo release");

// Ordered by first visit. Node zero is the host call. A fresh tap is armed
// by the JS stepping harness immediately before each real entry.
struct tap { int parent, id, count; };
static struct tap paths[MAX_PATHS];
static int npaths, active, armed, child[MAX_PATHS], sibling[MAX_PATHS];
int z_enter(int id) {
    if (!armed) return -1;
    int parent = active;
    for (int i = child[parent]; i; i = sibling[i]) {
        if (paths[i].parent == parent && paths[i].id == id) {
            ++paths[i].count;
            active = i;
            return parent;
        }
    }
    if (++npaths >= MAX_PATHS) __builtin_trap();
    paths[npaths] = (struct tap){parent,id,1};
    child[npaths] = 0;
    sibling[npaths] = child[parent];
    child[parent] = active = npaths;
    return parent;
}
void z_leave(int *parent) { if (*parent >= 0) active = *parent; }
SHOW(tap) void tap(int on) { armed=on; child[0]=npaths=active=0; }
SHOW(path_count) int path_count(void) { if (active) __builtin_trap(); return npaths; }
SHOW(paths) const struct tap *path_ptr(void) { return paths+1; }

struct host_setup {
    double pose[7], bias[22], idx[22], beams[4][3];
    double imu_bias[6], pad_gain[8];
};
struct filter {
    float value[10], report[10];
    uint32_t sample_us;
    uint16_t range[4], available[4], pressure[8];
    uint32_t ready;
    double analog[8], origin[3], directions[4][3], raw_distance[4];
};
struct clock_state {
    unsigned int mode, compass, camera, automatic, electric;
    unsigned int cycle, steps, n, saturated;
    uint64_t phase, delay, due[22][2];
    int width, bearing;
    struct hw_view view, held;
    struct hw_input exposure;
    struct filter filter;
};

// One evaluation row for each complete call of Instruments.advance.
// Keep all quaternions and joint angles. Only the three base translational
// velocities are read by evaluate.py. Other channels stay visible in the UI.
struct row {
    double time, qpos[29], qvel[3], span[4], bottom[2], nav[11], camera[10];
    double temperature[22], current[22], energy, voltage, saturation;
    double head[8], raw[8], regions[8], stats[2][3], sections[2];
};
static struct row rec;
static struct host_setup cfg;
static struct clock_state ctx;
static struct session controller;
static struct hw_reference home;
static struct hw_telemetry diag;
static struct hw_motion_log logrow;
static struct hw_report report;
static struct ax650x_can_frame tx[HW_PACKETS];
static struct hw_input observation;
static struct hw_output request, command;
static uint8_t pixels[HW_RGB_BYTES];
static double *imuNoise, *magNoise, *rangeNoise, *padNoise;
static int *floorId, *channels;
static uint8_t *codes, *regions;
static int left, right, base, gyroAddr, accAddr, magAddr, soles[2];
static void *drive, *bus;

#define ADDRESS(key,var) SHOW(key) void *ptr_##key(void){ return (void*)&(var); }
ADDRESS(setup,cfg) ADDRESS(home,home) ADDRESS(rx,report) ADDRESS(tx,tx)
ADDRESS(observation,observation) ADDRESS(exposure,ctx.exposure)
ADDRESS(request,request) ADDRESS(command,command)
ADDRESS(future,ctx.due) ADDRESS(telemetry,diag) ADDRESS(nav,logrow)
ADDRESS(frame,ctx.view) ADDRESS(held,ctx.held) ADDRESS(pixels,pixels)
ADDRESS(adc,ctx.filter.pressure) ADDRESS(beams,ctx.filter.origin)
ADDRESS(imu,ctx.filter.report) ADDRESS(range,ctx.filter.available)
ADDRESS(row,rec) ADDRESS(goal,controller.settings)
ADDRESS(live_goal,controller.engine.goal)
ADDRESS(loads,controller.odometry.load)
ADDRESS(reference,controller.ref[2])
ADDRESS(use_view,controller.s.view)
ADDRESS(target,controller.action.target)
ADDRESS(anchors,*display->xanchor)
ADDRESS(actual_camera_position,*display->cam_xpos)
ADDRESS(actual_camera_matrix,*display->cam_xmat)
ADDRESS(body_pos,*display->xpos) ADDRESS(body_mat,*display->xmat)
SHOW(row_words) int row_words(void) { return sizeof(rec)/8; }
SHOW(goal_words) int goal_words(void) { return sizeof(controller.settings)/8; }
SHOW(telemetry_bytes) int telemetry_bytes(void) { return sizeof(diag); }
SHOW(release) void release(void *memory) { free(memory); }
SHOW(uses_compass) int compass(void) { return ctx.compass; }

static double scratch[48];
SHOW(status) const double *status(void) {
    const struct session *r=&controller;
    double fields[] = {
        ctx.cycle, ctx.steps, ctx.saturated, r->task, r->run, r->action.phase,
        r->s.grade, r->s.steer, r->s.clearance, r->s.heading, r->s.stance_error,
        r->s.lateral_step, r->odometry.x_m, r->odometry.speed,
        r->engine.ready, r->engine.course.count, r->engine.course.distance,
        r->engine.paused, r->action.done, r->action.weight,
        r->s.near_grade, r->s.far_grade, r->s.preview_offset,
        r->ref[2].left_load, r->ref[2].pitch, r->scan, r->accepted,
        ctx.width, ctx.bearing, ctx.filter.ready, ctx.filter.sample_us, r->epoch,
        r->engine.valid, r->s.tick, r->action.steady, r->engine.course.finish,
        r->action.contact, r->action.hands, r->action.thrust, r->action.omega,
        r->scan_back, r->x_obstacle, r->engine.course.clearance, r->engine.course.launch,
        r->odometry.support[0], r->odometry.support[1], r->settled, r->action.duration
    };
    _Static_assert(sizeof fields == sizeof scratch, "display ABI");
    memcpy(scratch,fields,sizeof fields);
    return scratch;
}

SHOW(controller_init) int controller_init(int mode, int camera) {
    memset(&ctx,0,sizeof ctx);
    memset(&controller,0,sizeof controller);
    memset(&observation,0,sizeof observation);
    memset(&request,0,sizeof request);
    memset(&command,0,sizeof command);
    memset(&report,0,sizeof report);
    memset(&logrow,0,sizeof logrow);
    memset(&rec,0,sizeof rec);
    memset(&diag,0,sizeof diag);
    memset(tx,0,sizeof tx);
    memset(pixels,0,sizeof pixels);
    ctx.mode=mode;
    ctx.compass=hw_use_compass(mode);
    ctx.automatic=mode==HW_CIRCUIT || mode==HW_AUTO;
    ctx.camera=camera;
    struct session *init=calloc(1,sizeof *init);
    if (!init) return -1;
    ctx.n=hw_initial(init,mode,&home);
    free(init);
    if (hw_set_mode(&controller,mode)!=ctx.n) return -2;
    return ctx.n;
}

static int object(mjtObj kind,const char *name) {
    int i=mj_name2id(model,kind,name);
    if (i<0) __builtin_trap();
    return i;
}
static int address(const char *s) { return model->sensor_adr[object(mjOBJ_SENSOR,s)]; }
static void coordinates(double q[22],double dq[22]) {
    for (int j=0;j<22;j++) {
        int id=(int)cfg.idx[j];
        q[j]=data->qpos[7+id];
        dq[j]=data->qvel[6+id];
    }
}

SHOW(start) int start(int electric,double volts,double resistance,int phase,int delay,
                      void *noise,int *lookup) {
    if (!model || model->nq<29 || model->nv<28 || model->nu!=22) return -1;
    if (!ctx.n || ctx.n>HW_MAX_FRAMES) return -2;
    if (!drive) drive=calloc(1,hw_drive_size());
    if (!bus) bus=calloc(1,hw_network_size());
    if (!drive || !bus) return -3;
    memset(drive,0,hw_drive_size());
    memset(bus,0,hw_network_size());
    ctx.electric=electric;
    ctx.phase=phase;
    ctx.delay=delay;
    int duration=ctx.n*8+64;
    imuNoise=noise;
    magNoise=imuNoise+(duration/2+1)*6;
    rangeNoise=magNoise+(duration/40+1)*3;
    padNoise=rangeNoise+(duration/40+1)*4;
    floorId=lookup;
    channels=floorId+model->ngeom;
    codes=(uint8_t*)(channels+model->ngeom);
    regions=codes+model->ngeom*model->ngeom;
    base=object(mjOBJ_BODY,"base");
    left=object(mjOBJ_GEOM,"left_foot");
    right=object(mjOBJ_GEOM,"right_foot");
    soles[0]=object(mjOBJ_SITE,"left_sole");
    soles[1]=object(mjOBJ_SITE,"right_sole");
    gyroAddr=address("imu_gyro");
    accAddr=address("imu_acc");
    magAddr=address("imu_mag");
    mj_resetData(model,data);
    double z=data->qpos[2];
    memcpy(data->qpos,cfg.pose,sizeof cfg.pose);
    data->qpos[2]=z;
    for (int j=0;j<22;j++) data->qpos[7+(int)cfg.idx[j]]=home.q[j];
    mj_forward(model,data);
    // cfg.pose[2] is the result of the model-specific sole placement in
    // run.initialize, before a command or a single step of integration.
    data->qpos[2]=cfg.pose[2];
    mj_forward(model,data);
    double q[22],dq[22],orientation[4];
    coordinates(q,dq);
    hw_drive_init(drive,volts,resistance);
    hw_drive_home(drive,home.q);
    hw_network_init(bus,drive,q,cfg.bias,&diag);
    z_attitude_reset(orientation);
    for (int i=0;i<4;i++)
        ctx.filter.report[i]=ctx.filter.value[i]=(float)orientation[i];
    return 0;
}

SHOW(measure) int measure(void) {
    struct filter *f=&ctx.filter;
    if(hw_network_measure(bus,&diag,f->report,f->sample_us,ctx.cycle*4000,&report)) return -1;
    if (f->ready) {
        memcpy(&report.imu[13],f->available,sizeof f->available);
        report.imu[15]=f->ready*20000;
    }
    if (ctx.compass) report.imu[0]|=0x80000000;
    return 0;
}
SHOW(decode) int decode(void) {
    struct hw_report packet=report;
    if ((packet.imu[0]>>31)!=ctx.compass) return -2;
    packet.imu[0]&=0x7fffffff;
    return hw_sensors(&packet,&observation);
}
SHOW(expose) void expose(void) { ctx.exposure=observation; }
SHOW(see) void see(uint32_t seq,uint32_t us) {
    ctx.view.sequence=seq;
    ctx.view.captured_us=us;
    hw_see(pixels,&ctx.exposure,&ctx.view);
    if (ctx.automatic)
        ctx.width=hw_corridor(pixels,&ctx.exposure,&ctx.bearing);
}
SHOW(control) void control(void) {
    ctx.held=ctx.view;
    if (ctx.camera==2) {
        hw_set_view(&controller.s,&ctx.held);
        if(ctx.automatic) hw_set_corridor(&controller.s,ctx.width,ctx.bearing);
    }
    hw_control(&controller,&observation,&request);
}
SHOW(encode) void encode(void) {
    hw_commands(&request,tx);
    if(ctx.mode>=HW_AUTO) hw_motion_report(&controller.s,&logrow);
}
SHOW(dispatch) int dispatch(void) {
    if(hw_unpack_commands(tx,&command)) return -1;
    uint64_t t=ctx.cycle*4000000ull;
    return hw_network_dispatch(bus,tx,t,t+ctx.phase+ctx.delay,ctx.due);
}

static double bounded(double a,double lo,double hi) {
    return fmin(hi,fmax(lo,a));
}
static double quant(double a,double s) {
    return bounded(nearbyint(a*s),-32768,32767)/s;
}
static void imu(int step) {
    struct filter *f=&ctx.filter;
    if(step%2==0) {
        int n=step/2-1;
        double reading[6],mag[3],q[4];
        for(int j=0;j<6;j++) {
            double sensor=data->sensordata[(j<3?gyroAddr:accAddr)+j%3];
            reading[j]=quant(sensor+cfg.imu_bias[j]+imuNoise[6*n+j],j<3?512.:256.);
        }
        z_update(reading);
        if(step%40==0) {
            int k=step/40-1;
            for(int j=0;j<3;j++)
                mag[j]=quant(data->sensordata[magAddr+j]*1e6+magNoise[3*k+j],20.);
            if(ctx.compass) z_update_mag(mag);
        }
        if(step%10==0) {
            z_quat(q,ctx.compass);
            for (int i=0;i<4;i++) f->value[i]=(float)(nearbyint(q[i]*16384)/16384);
            for (int i=0;i<6;i++) f->value[i+4]=(float)reading[i];
        }
    } else if(step%10==1 && step>1) {
        memcpy(f->report,f->value,sizeof f->value);
        f->sample_us=(step-1)*500;
    }
}

static void ranger(int step) {
    struct filter *f=&ctx.filter;
    if(step%40==0) {
        const double mount[]={.105,0,.18};
        const double *rot=data->xmat+9*base;
        mju_mulMatVec3(f->origin,rot,mount);
        mju_addTo3(f->origin,data->xpos+3*base);
        for(int j=0;j<4;j++) {
            mju_mulMatVec3(f->directions[j],rot,cfg.beams[j]);
            double d=mj_ray(model,data,f->origin,f->directions[j],NULL,1,base,NULL,NULL);
            f->raw_distance[j]=d;
            double noise=rangeNoise[4*(step/40-1)+j];
            f->range[j]=(d>=.04 && d<=1.5)?(uint16_t)bounded(nearbyint(d*1000+noise),40,1500):0;
        }
    } else if(step%40==8) {
        f->ready=step/40;
        memcpy(f->available,f->range,sizeof f->range);
    }
}

static void pressure(int step) {
    struct filter *f=&ctx.filter;
    double reading[8]={0},force[6];
    for(int i=0;i<data->ncon;i++) {
        const mjContact *c=data->contact+i;
        int a=c->geom[0],b=c->geom[1];
        if(model->geom_bodyid[a] && model->geom_bodyid[b]) continue;
        int k=channels[model->geom_bodyid[a] ? a:b];
        if(k<0) continue;
        mj_contactForce(model,data,i,force);
        double normal=fmax(0.,force[0]);
        if(k<4) {
            int site=soles[k/2];
            double forward=0;
            for(int j=0;j<3;j++)
                forward+=(c->pos[j]-data->site_xpos[3*site+j])*data->site_xmat[9*site+3*j];
            double toe=bounded(.5+forward/.22,0.,1.);
            reading[k]+=normal*(1.-toe);
            reading[k+1]+=normal*toe;
        } else reading[k]+=normal;
    }
    for(int i=0;i<8;i++) {
        f->analog[i]+=.52*(reading[i]-f->analog[i]);
        double r=4*cfg.pad_gain[i]*f->analog[i]+32+padNoise[8*(step/4-1)+i];
        f->pressure[i]=(uint16_t)bounded(nearbyint(r),0,4095);
    }
    hw_pressure_sample(bus,f->pressure);
}

static void sample_contacts(int sub) {
    int bits=0,parts=0;
    double head=0;
    for(int i=0;i<data->ncon;i++) {
        const mjContact *c=data->contact+i;
        int pair=c->geom[0]*model->ngeom+c->geom[1];
        bits|=codes[pair];
        parts|=regions[pair];
        if(regions[pair]&1) {
            double f[6];
            mj_contactForce(model,data,i,f);
            head+=f[0];
        }
    }
    rec.head[sub]=head;
    rec.raw[sub]=bits;
    rec.regions[sub]=parts;
}

static void point_speed(int geom,const double *p,double *v) {
    if(!model->geom_bodyid[geom]) { mju_zero3(v);return; }
    double twist[6],lever[3];
    mj_objectVelocity(model,data,mjOBJ_GEOM,geom,twist,0);
    mju_sub3(lever,p,data->geom_xpos+3*geom);
    mju_cross(v,twist,lever);
    mju_addTo3(v,twist+3);
}
static void measure_contacts(void) {
    memset(rec.stats,0,sizeof rec.stats);
    memset(rec.sections,0,sizeof rec.sections);
    int feet[2]={left,right};
    for(int i=0;i<data->ncon;i++) {
        const mjContact *c=data->contact+i;
        int a=c->geom[0],b=c->geom[1];
        int ground=floorId[a]>=0?a:b,sole=ground==a?b:a;
        if((sole!=left && sole!=right) || floorId[ground]<0) continue;
        int side=sole==left?0:1;
        rec.sections[side]=(double)((uint64_t)rec.sections[side]|(1ull<<floorId[ground]));
        double force[6];
        mj_contactForce(model,data,i,force);
        if(force[0]<=0) continue;
        double v[3],w[3];
        point_speed(sole,c->pos,v);
        point_speed(ground,c->pos,w);
        mju_subFrom3(v,w);
        double s=mju_dot3(c->frame+3,v),t=mju_dot3(c->frame+6,v);
        rec.stats[side][0]+=force[0];
        rec.stats[side][1]+=force[0]*c->friction[0];
        rec.stats[side][2]+=force[0]*sqrt(s*s+t*t);
    }
    for(int i=0;i<2;i++) {
        int gid=feet[i];
        double half=0,depth=0;
        for(int a=0;a<3;a++) {
            half+=fabs(data->geom_xmat[9*gid+a])*model->geom_size[3*gid+a];
            depth+=fabs(data->geom_xmat[9*gid+6+a])*model->geom_size[3*gid+a];
        }
        double x=data->geom_xpos[3*gid];
        rec.span[2*i]=x-half;
        rec.span[2*i+1]=x+half;
        rec.bottom[i]=data->geom_xpos[3*gid+2]-depth;
    }
}

SHOW(motor) int motor(void) {
    double q[22],dq[22];
    coordinates(q,dq);
    if(hw_network_step(bus,drive,q,dq,cfg.bias,&diag,ctx.electric)) return -1;
    for(int j=0;j<22;j++) data->ctrl[(int)cfg.idx[j]]=diag.actual[j];
    ctx.saturated+=diag.stats[3]>0;
    return 0;
}
SHOW(integrate) int integrate(void) {
    mj_step(model,data);
    int sub=ctx.steps%8;
    sample_contacts(sub);
    int step=++ctx.steps;
    imu(step);
    ranger(step);
    if(step%4==0) pressure(step);
    return (int)rec.raw[sub];
}
SHOW(advance) int advance(void) {
    int flag=0;
    for(int i=0;i<SAMPLES;i++) {
        if(motor()) return -1;
        flag|=integrate();
    }
    return flag;
}
SHOW(sample) int sample(void) {
    if(ctx.steps!=8*(ctx.cycle+1)) return -1;
    measure_contacts();
    rec.time=data->time;
    memcpy(rec.qpos,data->qpos,sizeof rec.qpos);
    memcpy(rec.qvel,data->qvel,sizeof rec.qvel);
    int32_t logged[11],view[10];
    memcpy(logged,&logrow,sizeof logrow);
    memcpy(view,&ctx.held,sizeof ctx.held);
    for(int i=0;i<11;i++) rec.nav[i]=logged[i];
    for(int i=0;i<10;i++) rec.camera[i]=view[i];
    memcpy(rec.temperature,diag.winding,sizeof rec.temperature);
    memcpy(rec.current,diag.current,sizeof rec.current);
    rec.energy=diag.stats[2];
    rec.voltage=diag.stats[0];
    rec.saturation=ctx.saturated*.0005;
    return ++ctx.cycle;
}
