#include "native-integration/york-trading.h"
#include <cassert>
struct NativeMock {int money=100,items=0,oldMoney=0,oldItems=0;bool active=false,fail=false;
 bool begin(){if(active)return false;active=true;oldMoney=money;oldItems=items;return true;}
 int caps(){return money;}int available(int){return items;}
 bool debitCaps(int n){money-=n;return true;}bool creditCaps(int n){money+=n;return !fail;}
 bool addOutput(int,int n){items+=n;return !fail;}bool take(int,int n){items-=n;return true;}
 bool rollback(){money=oldMoney;items=oldItems;active=false;return true;}void commit(){active=false;}
};
int main(){using namespace maine::integration;
 auto r=Runtime::start(0,0,23,153);NativeMock inv;
 assert(yorkBuy(r,inv,2)==YorkTradeResult::closed);
 assert(inv.money==100&&inv.items==0&&r.merchants[0].stock[2].count==4);
 r.observe(32,153);assert(yorkBuy(r,inv,2)==YorkTradeResult::paymentSuccess);
 assert(inv.money==88&&inv.items==1&&r.merchants[0].stock[2].count==3);
 inv.fail=true;assert(yorkSell(r,inv,550)==YorkTradeResult::failed);
 assert(inv.money==88&&inv.items==1&&r.merchants[0].stock[2].count==3);
 inv.fail=false;assert(yorkSell(r,inv,550)==YorkTradeResult::paymentSuccess);
 assert(inv.money==94&&inv.items==0&&r.merchants[0].stock[2].count==4);
 auto copy=Runtime::decode(r.encode());assert(copy.merchants[0].stock[2].count==4);
 return 0;
}
