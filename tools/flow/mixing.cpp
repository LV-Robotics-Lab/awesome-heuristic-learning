// Passive dye in a driven square cavity. Numerical specification and coordinate
// conventions follow BEACON mixing-v0 (Viquerat et al.). See README for tests.
// One layer of ghost cells surrounds 100 x 100 interior cells. The fast index
// is y, positive upwards. Velocities live on west and south faces.
#include <math.h>
#include <stdint.h>
#include <string.h>
#define API(name) __attribute__((export_name(#name)))

namespace {
constexpr int N = 100, W = N + 2, Count = W * W;
constexpr double h = 0.01, dt = 0.002, Re = 100., Pe = 10000.;
struct Field {
    double v[Count];
    double &operator()(int i,int j) { return v[i * W + j]; }
};
struct State {
    Field dye, u, v, p;
};
State state;
Field uStar, vStar, rhs, buf[2];

void walls(int a) {
    // 0, 1 move the horizontal pair. 2, 3 move the vertical pair.
    double top = (a == 1) - (a == 0);
    double right = (a == 2) - (a == 3);
    double left = (a == 3) - (a == 2);
    double bottom = (a == 0) - (a == 1);
    auto &[c,u,v,p] = state;
    for (int k=1; k<=N; ++k) {
        u(1,k) = u(N+1,k) = v(k,1) = v(k,N+1) = 0.;
        c(0,k) = c(1,k);
        c(N+1,k) = c(N,k);
        c(k,0) = c(k,1);
        c(k,N+1) = c(k,N);
    }
    for (int j=2; j<=N; ++j) {
        v(0,j) = 2.0*left - v(1,j);
        v(N+1,j) = 2.0*right - v(N,j);
    }
    for (int i=1; i<=N+1; ++i) {
        u(i,0) = 2.0*bottom - u(i,1);
        u(i,N+1) = 2.0*top - u(i,N);
    }
}

inline double lap(Field &f,int i,int j) {
    double two = 2.*f(i,j);
    return (f(i+1,j) - two + f(i-1,j))/(h*h) + (f(i,j+1) - two + f(i,j-1))/(h*h);
}

// Momentum balance in flux form, using centered values at the faces.
inline double mid(double a,double b) { return (a+b)*.5; }
inline double sq(double x) { return x*x; }
void momentum() {
    auto &[c,u,v,p] = state;
    for (int i=2; i<=N; ++i) {
        for (int j=1; j<=N; ++j) {
            double x = u(i,j);
            double du = (sq(mid(x,u(i+1,j))) - sq(mid(x,u(i-1,j))))/h;
            double dv = (mid(x,u(i,j+1))*mid(v(i,j+1),v(i-1,j+1))
                       - mid(x,u(i,j-1))*mid(v(i,j),v(i-1,j)))/h;
            uStar(i,j) = x + dt*(lap(u,i,j)/Re - (du+dv) - (p(i,j)-p(i-1,j))/h);
        }
    }
    for (int i=1; i<=N; ++i) {
        for (int j=2; j<=N; ++j) {
            double y = v(i,j);
            double du = (mid(y,v(i+1,j))*mid(u(i+1,j),u(i+1,j-1))
                       - mid(y,v(i-1,j))*mid(u(i,j),u(i,j-1)))/h;
            double dv = (sq(mid(y,v(i,j+1))) - sq(mid(y,v(i,j-1))))/h;
            vStar(i,j) = y + dt*(lap(v,i,j)/Re - (du+dv) - (p(i,j)-p(i,j-1))/h);
        }
    }
}

// Jacobi pressure correction. The divergence is held fixed in this solve.
// Use a double buffer so each iteration reads the full previous iterate.
Field *pressure() {
    for(int i=1; i<=N; ++i) {
        for(int j=1; j<=N; ++j) {
            double div = (uStar(i+1,j)-uStar(i,j))/h + (vStar(i,j+1)-vStar(i,j))/h;
            rhs(i,j) = (div/dt)*h*h*h*h;
        }
    }
    memset(&buf[0],0,sizeof(Field));
    for (int k=0; k<300000; ++k) {
        Field &old = buf[k&1], &next = buf[(k+1)&1];
        for (int i=1; i<=N; ++i) {
            for (int j=1; j<=N; ++j) {
                double x = (old(i-1,j)+old(i+1,j))*h*h;
                double y = (old(i,j-1)+old(i,j+1))*h*h;
                next(i,j) = .5*(x+y-rhs(i,j))/(2.*h*h);
            }
        }
        // Zero at the top, zero normal gradient on the three other walls.
        for(int m=1; m<=N; ++m) {
            next(0,m) = next(1,m);
            next(N+1,m) = next(N,m);
            next(m,0) = next(m,1);
        }
        double s0=0,s1=0,s2=0,s3=0;
        for (int a=0; a<Count; a+=4) {
            s0+=sq(next.v[a]   - old.v[a]);
            s1+=sq(next.v[a+1] - old.v[a+1]);
            s2+=sq(next.v[a+2] - old.v[a+2]);
            s3+=sq(next.v[a+3] - old.v[a+3]);
        }
        if((s0+s1)+(s2+s3)<=1e-4)return &next;
    }
    return nullptr;
}

void project(Field &change) {
    auto &[c,u,v,p] = state;
    for (int a=0; a<Count; ++a) p.v[a]+=change.v[a];
    for (int i=2; i<=N; ++i)
        for (int j=1; j<=N; ++j)
            u(i,j)=uStar(i,j)-dt*(change(i,j)-change(i-1,j))/h;
    for (int i=1; i<=N; ++i)
        for (int j=2; j<=N; ++j)
            v(i,j)=vStar(i,j)-dt*(change(i,j)-change(i,j-1))/h;
}

// The benchmark updates the dye in place, with y as the inner loop.
// A double-buffered transport stencil changes the benchmark trajectories.
void advect() {
    auto &[c,u,v,p] = state;
    for (int i=1; i<=N; ++i) {
        for (int j=1; j<=N; ++j) {
            double q=c(i,j);
            double dx=(u(i+1,j)*mid(q,c(i+1,j))-u(i,j)*mid(q,c(i-1,j)))/h;
            double dy=(v(i,j+1)*mid(q,c(i,j+1))-v(i,j)*mid(q,c(i,j-1)))/h;
            c(i,j)=q + dt*(lap(c,i,j)/Pe - (dx+dy));
        }
    }
}
}  // namespace

extern "C" {
API(fields) uintptr_t fields() { return reinterpret_cast<uintptr_t>(&state); }
API(reset) void reset() {
    memset(&state,0,sizeof(state));
    // BEACON initializes the patch in array coordinates, including the halo.
    for(int i=25; i<75; ++i)
        for(int j=25; j<75; ++j) state.dye(i,j)=1.;
}
API(run) int run(int a, int n) {
    if (a<0 || a>3 || n<1 || n>250) return 0;
    for(int i=0;i<n;++i) {
        walls(a);
        momentum();
        auto *phi=pressure();
        if(!phi)return 0;
        project(*phi);
        advect();
    }
    return 1;
}
API(reward) double reward() {
    double sum = 0;
    for(double c:state.dye.v) sum+=fabs(c-.25);
    return -sum/Count;
}
}
