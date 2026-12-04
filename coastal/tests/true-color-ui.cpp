#include "maine/true-color-ui.h"
#include <cassert>
int main(){
 using namespace maine;
 uint8_t native[64]={};
 assert(!true_color_ui::panel(1,8,8,0,0,9,8,native,8,true_color_ui::olive));
 assert(true_color_ui::panel(1,8,8,0,0,8,8,native,8,true_color_ui::olive));
 const auto& cells=hd_ui::layers.at(1).cells;
 assert(cells.size()==64);
 auto p=cells.at(36);
 uint8_t out[16];
 assert(hd_ui::composite(p,0,0,1,1,false,256,out));
 assert(out[3]==255);
 assert(!hd_ui::composite(p,1,0,1,1,false,256,out));
 assert(!hd_ui::composite(p,0,0,1,2,false,256,out));
 assert(!hd_ui::composite(p,0,0,1,1,true,256,out));
 assert(hd_ui::composite(p,0,0,1,1,false,128,out));
 assert(out[0]==p.rgba[0]/2);
 hd_ui::clear(1);
 assert(hd_ui::layers.empty());
 uint8_t mask[64]={}; mask[36]=1;
 assert(true_color_ui::panel(1,8,8,0,0,8,8,native,8,true_color_ui::olive,false,mask));
 assert(hd_ui::layers.at(1).cells.size()==1);
 assert(hd_ui::layers.at(1).cells.count(36)==1);
 hd_ui::clear(1);
}
