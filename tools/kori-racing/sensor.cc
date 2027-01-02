// Reuse drive/camera.cc with the vertical culling range extended to row 4.
// R, G from the actual policy support only. No car pixels intersect these bins.
#include "projection.inc"

namespace {
uint8_t pixels[710];
int sample(int y,int x){
    const Bin row(y,H),col(x,W);
    int sum=((col.horizontal(plane[H-1-row.start])*row.left)>>14)
            +((col.horizontal(plane[H-1-row.last])*row.right)>>14);
    for(int k=row.start+1;k<row.last;k++)sum+=col.horizontal(plane[H-1-k]);
    return (sum*row.gain)>>16;
}
void road(int count,bool red){
    for(int j=0;j<H;j++)if(live[j])std::memset(plane[j],0,W);
    const double field[]={edge,edge, edge,-edge, -edge,-edge, -edge,edge};
    quad(field,red?102:204);
    for(int x=-20;x<20;x+=2)for(int y=-20;y<20;y+=2){
        double a=x*cell,b=y*cell;
        double patch[]={a+cell,b, a,b, a,b+cell, a+cell,b+cell};
        quad(patch,red?102:230);
    }
    for(int i=0;i<count;++i){
        quad(mesh[i],status[i]&2?102:102+int((i%3)*2.55));
        if(mesh[i][8])quad(mesh[i]+9,!red&&i%2?0:255);
    }
}
}
API(data) uint8_t* data(){return pixels;}
API(observe) void observe(int n,double x,double y,double angle,double zoom,double speed){
    if(unsigned(n)>600)__builtin_trap();
    cosine=std::cos(-angle);sine=std::sin(-angle);scale=zoom;
    u=W*.5+(cosine*(-x*scale)-sine*(-y*scale));
    v=H*.25+(sine*(-x*scale)+cosine*(-y*scale));
    for(int y=4;y<=64;++y){
        Bin row(y,H);
        for(int k=row.start;k<=row.last;k++)live[H-1-k]=true;
    }
    for(int channel=0;channel<2;channel++){
        road(n,channel==0);
        int pos=channel;
        for(int col=0;col<96;col++,pos+=2)pixels[pos]=sample(54,col);
        for(int row=64;row>=4;--row)for(int col=46;col<50;col++,pos+=2)pixels[pos]=sample(row,col);
    }
    // The environment draws an opaque black dashboard and then a white speed bar.
    for(int j=700;j<H;++j){
        std::memset(plane[H-1-j]+120,0,48);
        if(speed>1e-4&&j>=int(780-20*(.02*speed))&&j<=780)run(H-1-j,125,150,255);
    }
    int pos=680;
    for(int row=85;row<95;row++)for(int col=12;col<15;col++)pixels[pos++]=sample(row,col);
}
