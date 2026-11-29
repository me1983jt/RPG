#pragma once
// York-specific gameplay rules compatible with v60 C++17 integration style.
// Pure functions only: no native wallet, map, inventory or engine mutation.
#include <algorithm>
#include <stdexcept>
#include <vector>
namespace maine::york {
struct Curfew { bool advisory; bool gateOpen; bool automaticPenalty; };
inline void validateHour(int hour) { if(hour<0 || hour>23) throw std::out_of_range("York hour"); }
inline Curfew curfew(int hour) { validateHour(hour); return {hour>=22 || hour<6, true, false}; }
enum class Service { Merchant, Bar, Doctor };
inline bool serviceOpen(Service s,int hour) {
 validateHour(hour);
 switch(s) {
  case Service::Merchant: return hour>=8 && hour<18;
  case Service::Bar: return hour>=18 || hour<2;
  case Service::Doctor: return true;
 }
 return false;
}
struct WitnessReport { int witness; int guard; };
inline bool deliverWitnessReport(std::vector<WitnessReport>& reports,int witness,int guard,bool reachedGuard) {
 if(!reachedGuard) return false;
 for(const auto& r:reports) if(r.witness==witness && r.guard==guard) return false;
 reports.push_back({witness,guard}); return true;
}
inline int overallReputation(const std::vector<int>& townReputations) {
 if(townReputations.empty()) return 0;
 long long sum=0;
 for(int r:townReputations) sum+=std::clamp(r,-100,100);
 return int(sum/static_cast<long long>(townReputations.size()));
}
inline int adjustedBuyPrice(int basePrice,int reputation) {
 if(basePrice<=0) throw std::invalid_argument("base price");
 // Reputation discounts/surcharges capped at five percent; integer rounding.
 int rep=std::clamp(reputation,-100,100);
 long long scaled=static_cast<long long>(basePrice)*(2000-rep);
 return std::max(1,int((scaled+1000)/2000));
}
inline bool rumorAvailable(int timesTold,int maximum=2) {
 return timesTold>=0 && maximum>0 && timesTold<maximum;
}
inline bool mayEnter(long long nowHour,long long banUntilHour,bool restitutionAccepted=false) {
 return restitutionAccepted || banUntilHour<0 || nowHour>=banUntilHour;
}
inline bool playerSoldItemRetained(int soldDay,int currentDay) {
 return soldDay>=0 && currentDay>=soldDay && currentDay-soldDay<3;
}
} // namespace maine::york
