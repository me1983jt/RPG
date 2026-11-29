#include "native-integration/york-rules.h"
#include <cassert>
#include <vector>
int main() {
 using namespace maine::york;
 assert(serviceOpen(Service::Merchant,9) && !serviceOpen(Service::Merchant,21));
 assert(serviceOpen(Service::Bar,23) && serviceOpen(Service::Doctor,3));
 assert(curfew(23).advisory && curfew(23).gateOpen && !curfew(23).automaticPenalty);
 assert(!curfew(12).advisory);
 std::vector<WitnessReport> reports;
 assert(!deliverWitnessReport(reports,7,2,false) && reports.empty());
 assert(deliverWitnessReport(reports,7,2,true) && reports.size()==1);
 assert(!deliverWitnessReport(reports,7,2,true) && reports.size()==1);
 assert(overallReputation({20,40,-30})==10);
 assert(adjustedBuyPrice(1000,100)==950 && adjustedBuyPrice(1000,-100)==1050);
 assert(rumorAvailable(0) && rumorAvailable(1) && !rumorAvailable(2));
 assert(!mayEnter(10,48) && mayEnter(48,48) && mayEnter(10,48,true));
 assert(playerSoldItemRetained(10,12) && !playerSoldItemRetained(10,13));
 return 0;
}
