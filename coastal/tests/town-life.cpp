#include "maine/town-life.h"
#include "maine/population-dialogue.h"
#include <cassert>
#include <set>
int main(){ using namespace maine::town_life; std::set<int> ids; for(auto r:residents){ assert(ids.insert(r.pid).second); assert(maine::population::greeting(r.pid)); assert(ambient(r.pid,900,0)); assert(ambient(r.pid,2300,0)); } assert(ids.size()==265); assert(!ambient(-1,900,0)); assert(!open(759)&&open(800)&&open(1759)&&!open(1800)); }
