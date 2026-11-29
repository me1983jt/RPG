#pragma once
#include "runtime.h"
#include "york-rules.h"
namespace maine::integration {
// Read-only bridge into v60's authoritative clock and merchant ledger.
// Does not create a second wallet, stock ledger, or modify schema-7 saves.
struct YorkTownView {
 int localHour;
 int gameDay;
 bool merchantOpen;
 bool barOpen;
 bool doctorOpen;
 york::Curfew curfew;
 int merchantStockEntries;
};
inline YorkTownView inspectYork(const Runtime& runtime) {
 const int hour=int(runtime.absoluteHour%24);
 int entries=0;
 // York is the first of the six regional merchant ledgers.
 for(const auto& item:runtime.merchants[0].stock) if(item.count>0) ++entries;
 return {hour,runtime.world.day,
  york::serviceOpen(york::Service::Merchant,hour),
  york::serviceOpen(york::Service::Bar,hour),
  york::serviceOpen(york::Service::Doctor,hour),
  york::curfew(hour),entries};
}
} // namespace maine::integration
