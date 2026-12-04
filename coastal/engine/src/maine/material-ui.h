#pragma once
#include <algorithm>
namespace maine::material_ui {
struct Rect {int x,y,w,h;};
struct Colors {unsigned char edge,olive,oliveLight,oliveDark,rust,rustLight,pine,pineLight,pineDark,rivet;};
inline unsigned hash(unsigned x,unsigned y){unsigned n=x*374761393u+y*668265263u;n=(n^(n>>13))*1274126177u;return n^(n>>16);}
inline int weathering(int x, int y, int scale)
{
 const int cellX=x/scale, cellY=y/scale;
 const int weightX=x%scale, weightY=y%scale;
 const auto sample=[](int u,int v){return static_cast<int>(hash(u,v)&255u);};
 const int top=sample(cellX,cellY)*(scale-weightX)+sample(cellX+1,cellY)*weightX;
 const int bottom=sample(cellX,cellY+1)*(scale-weightX)+sample(cellX+1,cellY+1)*weightX;
 return (top*(scale-weightY)+bottom*weightY)/(scale*scale);
}

inline void texture(unsigned char* b,int pitch,int w,int h,Rect r,Colors c,bool wood,bool pressed=false,bool selected=false,bool enabled=true){
 if(!b||w<=0||h<=0||pitch<w||r.w<2||r.h<2)return;
 for(int y=std::max(0,r.y);y<std::min(h,r.y+r.h);++y)for(int x=std::max(0,r.x);x<std::min(w,r.x+r.w);++x){
  int u=x-r.x,v=y-r.y;unsigned n=hash(u,v);unsigned char p;
  if(u==0||v==0||u==r.w-1||v==r.h-1)p=c.edge;
  else if (wood) {
   const int seam=v%13;
   const int grain=weathering(u/4,v+(v/13)*11,4);
   p=c.pine;
   if (seam==0 || grain<82) p=c.pineDark;
   else if ((seam==1 && grain>118) || grain>181) p=c.pineLight;
  }
  else {
   const int right=r.w-1-u, bottom=r.h-1-v;
   const int dx=std::min(u,right), dy=std::min(v,bottom);
   const int radius=std::min({7,r.w/4,r.h/4});
   int edge=std::min(dx,dy);
   if (dx<radius && dy<radius) {
    const int cornerX=radius-dx, cornerY=radius-dy;
    const int distance=cornerX*cornerX+cornerY*cornerY;
    edge=0;
    while (edge<radius && distance<=(radius-edge)*(radius-edge)) ++edge;
   }
   const bool raised=enabled&&!pressed;
   p=raised?c.olive:c.oliveDark;
   if (edge==0) p=c.edge;
   else if (edge==1) p=(raised && (v<bottom || u<right))?c.rustLight:c.oliveDark;
   else if (edge==2) p=raised?c.oliveLight:c.oliveDark;
   else if (raised && edge>=3) {
    const int patina=weathering(u,v,22);
    const int wear=(patina*3+weathering(u,v,6))/4;
    const int grain=static_cast<int>(n&31u)-16;
    if (wear+grain<91) p=c.oliveDark;
    else if (wear+grain>174) p=c.oliveLight;

    // Oxidation collects near seams and breaks into small pits over the plate.
    const int corrosion=weathering(u+13,v+29,9)+grain;
    if (patina<129 && corrosion>215 && (edge<10 || patina<84)) {
     p=(n%7==0)?c.rustLight:c.rust;
    }
   }
   if (raised && edge>=1 && edge<=3 && hash(u/5,v/3)%17==0) p=edge==1?c.rustLight:c.rust;
   if (selected && raised && edge==2) p=c.rivet;
  }
  if(enabled&&r.w>=24&&r.h>=18&&(u==5||u==r.w-6)&&(v==5||v==r.h-6))p=c.rivet;
  b[y*pitch+x]=p;
 }
}
inline void frame(unsigned char* b,int pitch,int w,int h,Rect r,Colors c,unsigned char paper,unsigned char grain,int border){
 texture(b,pitch,w,h,r,c,true);if(!b||w<=0||h<=0||pitch<w||border<1||r.w<=2*border||r.h<=2*border)return;
 for(int y=std::max(0,r.y+border);y<std::min(h,r.y+r.h-border);++y)for(int x=std::max(0,r.x+border);x<std::min(w,r.x+r.w-border);++x)b[y*pitch+x]=hash(x-r.x,y-r.y)%113==0?grain:paper;
}
}
