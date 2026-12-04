#pragma once
#include "maine/hd-ui.h"
#include "maine/material-ui.h"
#include <algorithm>
#include <cstdio>
namespace maine::true_color_ui {
struct RGB { uint8_t r,g,b; };
inline constexpr RGB olive{80,88,61}, steel{48,56,59}, rust{136,81,55}, wood{105,81,60}, ivory{228,217,187}, amber{198,161,93};
inline RGB shade(RGB c,int delta) {
 return {uint8_t(std::clamp(int(c.r)+delta,0,255)),uint8_t(std::clamp(int(c.g)+delta,0,255)),uint8_t(std::clamp(int(c.b)+delta,0,255))};
}
// Register decoded 2x RGBA artwork without palette quantization.
inline bool artwork(int owner,int ww,int wh,int x,int y,int w,int h,
 const uint8_t* native,int pitch,const std::vector<uint8_t>& rgba) {
 std::vector<hd_ui::Pixel> pixels;
 return hd_ui::capture(rgba,w,h,native,pitch,pixels)
     && hd_ui::put(owner,ww,wh,x,y,w,h,pixels);
}
// Raw RGBA asset format: tightly packed 2x logical dimensions, no header.
// The caller supplies logical dimensions and decoded bytes.
inline bool rawArtwork(int owner,int ww,int wh,int x,int y,int w,int h,
 const uint8_t* native,int pitch,const uint8_t* bytes,size_t count) {
 if(!bytes||w<1||h<1||w>1024||h>768||count!=size_t(w)*h*16)return false;
 return artwork(owner,ww,wh,x,y,w,h,native,pitch,
     std::vector<uint8_t>(bytes,bytes+count));
}
// Optional loose artwork file; failure leaves the native window unchanged.
inline bool loadArtwork(int owner,int ww,int wh,int x,int y,int w,int h,
 const uint8_t* native,int pitch,const char* path) {
 if(!path||!native||w<1||h<1||w>1024||h>768||pitch<w)return false;
 std::vector<uint8_t> bytes(size_t(w)*h*16);
 auto* file=std::fopen(path,"rb");
 if(!file)return false;
 const auto count=std::fread(bytes.data(),1,bytes.size(),file);
 const bool valid=count==bytes.size() && std::fgetc(file)==EOF && !std::ferror(file);
 std::fclose(file);
 return valid && artwork(owner,ww,wh,x,y,w,h,native,pitch,bytes);
}
// Generate a true-color material layer with a native indexed fallback.
// Caller supplies the final native background before drawing text/buttons.
inline bool panel(int owner,int ww,int wh,int x,int y,int w,int h,const uint8_t* native,int pitch,RGB base,bool pressed=false,const uint8_t* mask=nullptr) {
 if(!native||w<2||h<2||w>1024||h>768||pitch<w||ww<1||wh<1||ww>1024||wh>768||x<0||y<0||w>ww-x||h>wh-y)return false;
 std::vector<uint8_t> rgba(size_t(w)*h*16);
 for(int j=0;j<h*2;++j)for(int i=0;i<w*2;++i){
  int edge=std::min({i,j,w*2-1-i,h*2-1-j});
  int grain=material_ui::weathering(i,j,12)-128;
  int light=pressed?-12:8;
  light+=grain/12+int(material_ui::hash(i,j)%5)-2;
  light+=edge<2?-35:edge<5?(j<h?22:-22):0;
  RGB c=shade(base,light);
  size_t k=(size_t(j)*w*2+i)*4;
  rgba[k]=c.r;rgba[k+1]=c.g;rgba[k+2]=c.b;rgba[k+3]=mask && !mask[size_t(j/2)*w+i/2] ? 0 : 255;
 }
 std::vector<hd_ui::Pixel> pixels;
 return hd_ui::capture(rgba,w,h,native,pitch,pixels)&&hd_ui::put(owner,ww,wh,x,y,w,h,pixels);
}
}
