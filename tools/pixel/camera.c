/* RGB observation for the PushT-v0 physics adapter.
 * Adapted from gym-pusht 0.1.5 (Apache-2.0) and its Pymunk debug palette.
 * Integer rasterization specific to the handful of primitives in this task.
 * Coordinates arrive rounded to the nearest even pixel by world.c. */
#include <stdint.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>

extern int32_t *commands(void);
typedef struct {uint8_t r,g,b;} Pixel;
static Pixel field[512][512], frame[96][96];
static const Pixel target={144,238,144}, wall={211,211,211};
static const Pixel blue={65,105,225}, pale={78,126,255};
static const Pixel outline={119,136,153}, fill={143,163,184};
static const Pixel mark={231,76,60};

static void point(int x,int y,Pixel c){
    if((unsigned)x<512 && (unsigned)y<512) field[y][x]=c;
}
static void span(int x0,int x1,int y,Pixel c){
    if((unsigned)y>=512)return;
    if(x0<0)x0=0;
    if(x1>511)x1=511;
    for(int x=x0;x<=x1;x++)field[y][x]=c;
}

// Half widths of the three discrete filled circles, from rim to centre.
// Pixel centres straddle the mathematical centre symmetrically.
static void circle(int x,int y,int r,Pixel c){
    static const int tiny[]={1,2};
    static const int inner[]={3,5,6,8,8,9,10,10,11,11,11};
    static const int outer[]={3,6,8,9,10,11,12,13,13,14,14,14,15,15,15};
    const int *width=r==2?tiny:r==11?inner:outer;
    for(int i=0;i<r;i++){
        int w=width[i];
        span(x-w,x+w-1,y-r+i,c);
        span(x-w,x+w-1,y+r-i-1,c);
    }
}

// Convex quads are closed at both ends. Intersections are truncated only
// after the full (unrounded) x position has been computed.
static void quad(const int *p,Pixel c){
    int low=p[1],high=p[1];
    for(int i=3;i<8;i+=2){
        if(p[i]<low)low=p[i];
        if(p[i]>high)high=p[i];
    }
    for(int y=low;y<=high;y++){
        int left=512,right=-1;
        for(int i=0;i<8;i+=2){
            int j=(i+2)%8;
            int a=p[i],b=p[i+1],u=p[j],v=p[j+1];
            if((y<b && y<v)||(y>b && y>v))continue;
            int x=(b==v)?a:(a*(v-y)+u*(y-b))/(v-b);
            if(x<left)left=x;
            if(x>right)right=x;
            if(b==v){
                if(u<left)left=u;
                if(u>right)right=u;
            }
        }
        span(left,right,y,c);
    }
}

// Four-pixel Bresenham stroke, offset quad and two circular caps.
static void edge(int x,int y,int u,int v,Pixel c){
    int w=abs(u-x),h=abs(v-y);
    if(!w&&!h)return;
    int sx=u<x?-1:1, sy=v<y?-1:1;
    // Clip the starting pen to the surface before rasterization, keeping
    // the slope of the original edge even for a partially visible block.
    int a0=x,b0=y;
    double q=0;
    if(w && (x<0 || x>512))q=(double)(x<0?-x:x-512)/w;
    if(h && (y<0 || y>512))q=fmax(q,(double)(y<0?-y:y-512)/h);
    if(q>0){
        a0+=(int)round(q*(u-x));b0+=(int)round(q*(v-y));
    }
    if(w>h){
        for(int i=0;i<=abs(u-a0);i++){
            int yy=b0+sy*((2*i*h+w-1)/(2*w));
            for(int j=-1;j<=2;j++)point(a0+sx*i,yy+j,c);
        }
    }else{
        for(int i=0;i<=abs(v-b0);i++){
            int xx=a0+sx*((2*i*w+h-1)/(2*h));
            span(xx-1,xx+2,b0+sy*i,c);
        }
    }
    double scale=2/sqrt((double)(w*w+h*h));
    int a=(int)nearbyint(h*scale),b=(int)nearbyint(w*scale);
    int box[8]={x-a,y-b,x+a,y+b,u+a,v+b,u-a,v-b};
    quad(box,c);
    circle(x,y,2,c);circle(u,v,2,c);
}

static void blend(int x,int y,int swap,float f){
    int i=swap?y:x,j=swap?x:y;
    if((unsigned)i>=512 || (unsigned)j>=512)return;
    Pixel t=field[j][i];
    t.r=mark.r*f+t.r*(1-f);
    t.g=mark.g*f+t.g*(1-f);
    t.b=mark.b*f+t.b*(1-f);
    field[j][i]=t;
}

// Short contact normals, drawn over both bodies and walls.
static void contact(int x,int y,int u,int v){
    int swap=abs(y-v)>abs(x-u);
    if(swap){int t=x;x=y;y=t;t=u;u=v;v=t;}
    if(x>u){int t=x;x=u;u=t;t=y;y=v;v=t;}
    blend(x,y,swap,1);
    if(u==x)return;
    float q=y,delta=(float)(v-y)/(u-x);
    for(int i=x+1;i<u;i++){
        q+=delta;
        int j=(int)floorf(q);
        float f=q-j;
        blend(i,j,swap,1-f);
        blend(i,j+1,swap,f);
    }
    blend(u,v,swap,1);
}

Pixel *paint(void){
    memset(field,255,sizeof(field));
    const int *ops=commands();
    for(int op=0;op<ops[0];op++){
        const int *p=ops+2+9*op;
        switch(p[-1]){
            case 1: quad(p,target);break;
            case 2:
                quad(p,fill);
                for(int j=0;j<8;j+=2)edge(p[j],p[j+1],p[(j+2)%8],p[(j+3)%8],outline);
                break;
            case 3: circle(p[0],p[1],15,blue);circle(p[0],p[1],11,pale);break;
            case 4: edge(p[0],p[1],p[2],p[3],wall);break;
            case 5: contact(p[0],p[1],p[2],p[3]);break;
        }
    }
    return &field[0][0];
}

// Centre-aligned OpenCV INTER_LINEAR for this fixed scale. At 512:96
// the fractional pixel offsets cycle through 1/6, 1/2, 5/6.
static uint8_t channel(int a,int b,int c,int d,int u,int v){
    int top=(a*(2048-u)+b*u)>>4;
    int bottom=(c*(2048-u)+d*u)>>4;
    int sum=(((2048-v)*top)>>16)+((v*bottom)>>16);
    return (sum+2)>>2;
}

Pixel *sensor(void){
    static const int weight[]={341,1024,1707};
    paint();
    for(int i=0;i<96;i++){
        int y=(i*16+6)/3,v=weight[i%3];
        for(int j=0;j<96;j++){
            int x=(j*16+6)/3,u=weight[j%3];
            Pixel a=field[y][x],b=field[y][x+1],c=field[y+1][x],d=field[y+1][x+1];
            frame[i][j]=(Pixel){channel(a.r,b.r,c.r,d.r,u,v),
                               channel(a.g,b.g,c.g,d.g,u,v),
                               channel(a.b,b.b,c.b,d.b,u,v)};
        }
    }
    return &frame[0][0];
}
