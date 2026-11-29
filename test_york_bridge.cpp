#include "native-integration/york-runtime-bridge.h"
#include <cassert>
int main() {
 auto r=maine::integration::Runtime::start(0,0,9,153);
 auto v=maine::integration::inspectYork(r);
 assert(v.merchantOpen && v.merchantStockEntries==5);
 r.observe(23,153);
 v=maine::integration::inspectYork(r);
 assert(v.curfew.advisory && !v.merchantOpen && v.barOpen);
 return 0;
}
