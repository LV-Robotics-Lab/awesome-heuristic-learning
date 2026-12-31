// Go2, FL FR RL RR. SI. No simulator include or state access.
#include <algorithm>
#include <cmath>
using std::clamp;
constexpr double dt = .002, L = .213, pi = 3.141592653589793;
// Input [quaternion wxyz, angular rate, specific force, q[12], dq[12],
//        sole loads[4]]. Output torques in Nm. Assumes a known lane heading.
struct Policy {
    double velocity=0, recovery=0;
    double turn=0, drift=0, strafe=0, last[4]{};
    // Estimate lateral travel from the world-frame motion of each planted
    // foot relative to the trunk. Trust the loaded feet more than swing feet.
    void odometry(const double* s) {
        const double A=2*(s[1]*s[2]+s[0]*s[3]);
        const double B=1-2*(s[1]*s[1]+s[3]*s[3]);
        const double C=2*(s[2]*s[3]-s[0]*s[1]);
        double sum=0, weights=0;
        for(int i=0;i<4;i++) {
            const double* q=s+10+3*i;
            double a=q[0], b=q[1], c=b+q[2], sign=i%2?-1:1;
            double x=(i<2?.1934:-.1934) - L*(sin(b)+sin(c))-.002*cos(c);
            double h=L*(cos(b)+cos(c))-.002*sin(c);
            double y=sign*(.0465+.0955*cos(a))+h*sin(a);
            double z=sign*.0955*sin(a)-h*cos(a);
            double rel=A*(x+.02557)+B*y+C*(z-.04232);
            double w=clamp(s[34+i]-8.,0.,65.);
            sum+=w*(last[i]-rel);
            weights+=w;
            last[i]=rel;
        }
        // A sharp blow invalidates the no-slip assumption. Coast on the
        // accelerometer for 250 ms, then re-anchor velocity with the feet.
        double acc=A*s[7]+B*s[8]+C*s[9];
        velocity+=dt*acc;
        recovery=std::max(0.,recovery-dt);
        if(fabs(acc)>22) recovery=0.25;
        if(t>0 && weights>5 && recovery==0)
            velocity+=dt/0.16*clamp(sum/(dt*weights)-velocity,-.5,.5);
        drift+=dt*(velocity-.055*drift);
        strafe+=dt/.09*(clamp(-1.05*drift,-.22,.22)-strafe);
    }
    double t = 0, prev[12]{};
    void tick(const double *s, double *out) {
        const double *q = s+10, *dq = q+12;
        constexpr double period=0.34, duty=0.58, height=0.259;
        double ramp=clamp((t-.30)/.48,0.,1.);
        odometry(s);
        double yaw=atan2(2*(s[0]*s[3]+s[1]*s[2]),1-2*(s[2]*s[2]+s[3]*s[3]));
        turn+=dt/.06*(clamp(-3.5*yaw-.28*s[6],-1.8,1.8)-turn);
        for(int i=0;i<4;i++) {
            double side=(i%2 ? -1:1), b=.0955*side;
            // Diagonal trot. Pull backwards in stance and arc forward in swing.
            double phase=fmod(t/period + (i==1||i==2 ? .5:0.),1.);
            double f=clamp((phase-duty)/(1-duty),0.,1.);
            double vx=0.9-turn*side*.166, vy=strafe+turn*(i<2?.1934:-.1934);
            double path=ramp*period*duty*(.5 - (phase<duty ? phase/duty : cos(pi*f)*.5+.5));
            double x=0.003 + vx*path;
            double y=b+0.065*side+vy*path, z=-height+ramp*0.064*pow(sin(pi*f),1.6);
            // Analytic abduction and equal-length two-link IK.
            double d=sqrt(y*y+z*z-b*b);
            double bend=acos(clamp(hypot(x,d)/(2*L),.49,.92));
            double cmd[3]={atan2(y,-z)-atan2(b,d),atan2(-x,d)+bend,-2*bend};
            // Approximate vertical support, joint PD and viscous compensation.
            double force=35.+ramp*((phase<duty ? 58.:0.)-35.);
            double ff[3]={-force*y,force*x,-force*L*sin(cmd[1]+cmd[2])};
            for(int k=0;k<3;k++) {
                int j=3*i+k;
                double desired=t>0 ? clamp((cmd[k]-prev[j])/dt,-15.,15.):0.;
                double u=ff[k]+115*(cmd[k]-q[j])+3.5*(desired-dq[j])+0.88*desired;
                // Loaded during swing? Back the toe out of the joint between
                // tiles before asking it to move forward again.
                if(f>0.15 && f<0.49 && s[34+i]>32 && k==1)
                    u=std::max(u,12.);
                double limit=k==2 ? 45.43:23.7;
                out[j]=clamp(u,-limit,limit);
                prev[j]=cmd[k];
            }
        }
        t+=dt;
    }
};
extern "C" void *create_policy(){return new Policy;}
extern "C" void tick(void* p,const double* sensors,double* torques){
    static_cast<Policy*>(p)->tick(sensors,torques);
}
extern "C" void destroy_policy(void* p){delete static_cast<Policy*>(p);}
