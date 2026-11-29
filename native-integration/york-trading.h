#pragma once
#include "york-runtime-bridge.h"
#include "merchant-payment.h"
namespace maine::integration {
// Gate native, atomic v60 merchant payments by York's actual runtime clock.
// The caller supplies the authoritative native inventory adapter; no shadow caps.
enum class YorkTradeResult { closed, paymentSuccess, invalid, unavailable, busy, insufficient, failed, rollbackFailed };
inline YorkTradeResult tradeResult(economy::PaymentResult p) {
 switch(p) {
  case economy::PaymentResult::success:return YorkTradeResult::paymentSuccess;
  case economy::PaymentResult::invalid:return YorkTradeResult::invalid;
  case economy::PaymentResult::unavailable:return YorkTradeResult::unavailable;
  case economy::PaymentResult::busy:return YorkTradeResult::busy;
  case economy::PaymentResult::insufficient:return YorkTradeResult::insufficient;
  case economy::PaymentResult::failed:return YorkTradeResult::failed;
  case economy::PaymentResult::rollbackFailed:return YorkTradeResult::rollbackFailed;
 }
 return YorkTradeResult::failed;
}
template<class NativeInventory>
YorkTradeResult yorkBuy(Runtime& runtime,NativeInventory& inventory,int stockSlot) {
 if(!inspectYork(runtime).merchantOpen) return YorkTradeResult::closed;
 return tradeResult(economy::paidBuy(inventory,runtime.merchants[0],stockSlot,runtime.world));
}
template<class NativeInventory>
YorkTradeResult yorkSell(Runtime& runtime,NativeInventory& inventory,int pid) {
 if(!inspectYork(runtime).merchantOpen) return YorkTradeResult::closed;
 return tradeResult(economy::paidSell(inventory,runtime.merchants[0],pid,runtime.world));
}
} // namespace maine::integration
