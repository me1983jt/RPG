#include "maine/world-art.h"
#include <cassert>
#include <climits>
using namespace maine::world_art;
int main(){
 Image a;
 assert(loadRGBA(2,1,{200,100,50,255,255,0,0,0},a));
 assert(!loadRGBA(2,1,{1},a)&&a.valid());
 assert(!loadRGBA(-1,1,{},a));
 std::vector<uint8_t> d(12,20);
 assert(composite(d.data(),d.size(),2,1,12,a,0,0,128));
 assert(d[0]==100&&d[1]==50&&d[2]==25&&d[3]==255);
 for(int i=4;i<12;++i)assert(d[i]==20);
 assert(!composite(d.data(),7,2,1,8,a,0,0));
 assert(!composite(d.data(),d.size(),2,1,0,a,0,0));
 assert(composite(d.data(),d.size(),2,1,12,a,INT_MAX,INT_MIN));
 assert(loadRGBA(2,1,{0,0,0,0,220,120,20,128},a));
 d.assign(12,20);
 assert(composite(d.data(),d.size(),2,1,12,a,-1,0));
 assert(d[0]==120&&d[1]==70&&d[2]==20&&d[3]==255);
 for(int i=4;i<12;++i)assert(d[i]==20);
}
