/* PushT-v0 subset adapted from gym-pusht 0.1.5, Apache-2.0.
 * The simulation uses the Chipmunk2D C sources bundled with Pymunk 6.11.1.
 * Only the pusher position and freshly rasterized RGB go into the policy.
 * See ../../docs/lab/pixel/NOTICE.md. */
#include <chipmunk/chipmunk.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>

static cpSpace *world;
static cpBody *disc, *block;
static cpShape *shapes[7];
static int contacts;
static const cpVect crossbar[4]={{-60,30},{60,30},{60,0},{-60,0}};
static const cpVect stem[4]={{-15,30},{-15,120},{15,120},{15,30}};
static cpVect goal[2][4];
static double state[11];

static void count(cpArbiter *arb, cpSpace *s, cpDataPointer data){
    contacts+=cpArbiterGetCount(arb);
}

void clear_world(void){
    if(!world)return;
    for(int i=0;i<7;i++){
        cpSpaceRemoveShape(world,shapes[i]);
        cpShapeFree(shapes[i]);
    }
    cpSpaceRemoveBody(world,disc);cpBodyFree(disc);
    cpSpaceRemoveBody(world,block);cpBodyFree(block);
    cpSpaceFree(world);world=NULL;
}

double *measure(void){
    cpVect p=cpBodyGetPosition(disc),v=cpBodyGetVelocity(disc);
    cpVect t=cpBodyGetPosition(block),u=cpBodyGetVelocity(block);
    state[0]=p.x;state[1]=p.y;state[2]=v.x;state[3]=v.y;
    state[4]=t.x;state[5]=t.y;state[6]=cpBodyGetAngle(block);
    state[7]=u.x;state[8]=u.y;state[9]=cpBodyGetAngularVelocity(block);
    state[10]=contacts;
    return state;
}

void reset_world(double x,double y,double bx,double by,double angle){
    clear_world();
    world=cpSpaceNew();contacts=0;
    cpSpaceSetGravity(world,cpvzero);
    cpSpaceSetDamping(world,0);
    cpBody *fixed=cpSpaceGetStaticBody(world);
    const cpVect corners[5]={{5,506},{5,5},{506,5},{506,506},{5,506}};
    for(int i=0;i<4;i++){
        cpVect a=corners[i+(i==3)],b=corners[i+(i!=3)];
        shapes[i]=cpSpaceAddShape(world,cpSegmentShapeNew(fixed,a,b,2));
    }
    disc=cpBodyNewKinematic();
    cpBodySetPosition(disc,cpv(256,400));
    cpSpaceAddBody(world,disc);
    shapes[4]=cpSpaceAddShape(world,cpCircleShapeNew(disc,15,cpvzero));
    // The reference uses the crossbar twice for inertia and sets friction
    // on the Python bodies. The shapes retain their default zero friction.
    cpFloat moment=cpMomentForPoly(1,4,crossbar,cpvzero,0);
    block=cpBodyNew(1,moment+moment);
    shapes[5]=cpPolyShapeNew(block,4,crossbar,cpTransformIdentity,0);
    shapes[6]=cpPolyShapeNew(block,4,stem,cpTransformIdentity,0);
    cpBodySetCenterOfGravity(block,cpvmult(cpvadd(cpShapeGetCenterOfGravity(shapes[5]),
                                                cpShapeGetCenterOfGravity(shapes[6])),.5));
    cpBodySetAngle(block,0);
    cpBodySetPosition(block,cpv(256,300));
    cpSpaceAddBody(world,block);
    cpSpaceAddShape(world,shapes[5]);
    cpSpaceAddShape(world,shapes[6]);
    cpSpaceAddCollisionHandler(world,0,0)->postSolveFunc=count;
    cpBodySetPosition(disc,cpv(x,y));
    // Legacy assignment order changes the geometric origin on rotation.
    cpBodySetPosition(block,cpv(bx,by));
    cpBodySetAngle(block,angle);
    cpSpaceStep(world,.01);
    cpVect u=cpvforangle(0.78539816339744830962);
    for(int j=0;j<2;j++)for(int i=0;i<4;i++){
        cpVect p=cpPolyShapeGetVert(shapes[5+j],i);
        goal[j][i]=cpvadd(cpv(256,256),cpvrotate(p,u));
    }
}

void begin_action(void){contacts=0;}
void update_velocity(double ax,double ay){
    cpVect v=cpBodyGetVelocity(disc);
    cpBodySetVelocity(disc,cpvadd(v,cpvmult(cpv(ax,ay),.01)));
}
void advance_world(void){cpSpaceStep(world,.01);}

// Sutherland–Hodgman clipping of two convex pieces. The two rectangles in
// each T have disjoint interiors, so four pairwise areas can be added.
static double clipped(const cpVect *p,const cpVect *goal_part){
    cpVect tmp[2][16];
    for(int i=0;i<4;i++)tmp[0][i]=p[i];
    int n=4;
    for(int j=0;j<4&&n;j++){
        cpVect a=goal_part[j],e=cpvsub(goal_part[(j+1)%4],a);
        cpVect *src=tmp[j&1],*dest=tmp[1-(j&1)];
        cpVect last=src[n-1];
        double d=cpvcross(e,cpvsub(last,a));
        int k=0;
        for(int i=0;i<n;i++){
            cpVect now=src[i];
            double next=cpvcross(e,cpvsub(now,a));
            if((d<0)!=(next<0))dest[k++]=cpvlerp(last,now,d/(d-next));
            if(next>=0)dest[k++]=now;
            last=now;d=next;
        }
        n=k;
    }
    double area=0;
    for(int i=1;i+1<n;i++){
        area+=cpvcross(cpvsub(tmp[0][i],tmp[0][0]),cpvsub(tmp[0][i+1],tmp[0][0]));
    }
    return fabs(area)*.5;
}
double coverage(void){
    cpVect p[4];
    double sum=0;
    for(int j=0;j<2;j++){
        for(int i=0;i<4;i++)p[i]=cpBodyLocalToWorld(block,cpPolyShapeGetVert(shapes[5+j],i));
        for(int k=0;k<2;k++)sum+=clipped(p,goal[k]);
    }
    return sum/6300.;
}

// Keep the debug renderer's true shape order and contact segments.
// Row tags are 1 goal, 2 block, 3 disc, 4 wall and 5 contact.
static int32_t drawing[1+9*64];
static int32_t *add(int tag){
    int n=drawing[0]++;
    if(n>=64)abort();
    int32_t *op=drawing+1+9*n;
    *op++=tag;
    return op;
}
static void point(int32_t *out,cpVect p){
    out[0]=(int)nearbyint(p.x);out[1]=(int)nearbyint(p.y);
}
static void quad(int tag,const cpVect *poly){
    int32_t *q=add(tag);
    for(int i=0;i<4;i++)point(q+i*2,poly[i]);
}
typedef cpSpaceDebugColor Color;
static void circle(cpVect p,cpFloat a,cpFloat r,Color c,Color f,cpDataPointer d){
    point(add(3),p);
}
static void segment(cpVect a,cpVect b,Color c,cpDataPointer d){
    int32_t *q=add(5);point(q,a);point(q+2,b);
}
static void wall(cpVect a,cpVect b,cpFloat r,Color c,Color f,cpDataPointer d){
    int32_t *q=add(4);point(q,a);point(q+2,b);
}
static void poly(int n,const cpVect *pts,cpFloat r,Color c,Color f,cpDataPointer d){
    if(n!=4)abort();
    quad(2,pts);
}
static Color color(cpShape *s,cpDataPointer d){return (Color){0};}
int32_t *commands(void){
    drawing[0]=0;
    quad(1,goal[0]);quad(1,goal[1]);
    cpSpaceDebugDrawOptions options={
        .drawCircle=circle,.drawSegment=segment,.drawFatSegment=wall,.drawPolygon=poly,
        .colorForShape=color,.transform=cpTransformIdentity,
        .flags=CP_SPACE_DEBUG_DRAW_SHAPES|CP_SPACE_DEBUG_DRAW_COLLISION_POINTS
    };
    cpSpaceDebugDraw(world,&options);
    return drawing;
}
