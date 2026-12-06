#include "maine/portland-street-surfaces.h"

#include <cassert>

int main()
{
    using namespace maine::floor_library;
    using maine::portland_streets::apply;
    const auto inFamily = [](int texture, int material) {
        return texture >= ranges[material][0] && texture < ranges[material][0] + ranges[material][1];
    };
    const Blend base = {variant(0, 0, 2289), -1, 0};
    const auto samples = [&](std::string_view map, int x, int y) {
        return apply(base, map, 0, false, 2289, x, y, 42, y * 100 + x);
    };

    assert(inFamily(samples("p1port.map", 70, 50).first, 7));
    assert(inFamily(samples("p2cong.map", 70, 47).first, 5));
    assert(inFamily(samples("p1port.map", 51, 67).first, 2));
    assert(inFamily(samples("p2cong.map", 51, 67).first, 5));

    const auto border = samples("p1port.map", 70, 53);
    assert(border.first == base.first && border.weight == 96 && inFamily(border.second, 7));
    const auto outside = samples("p1port.map", 20, 20);
    assert(outside.first == base.first && outside.second == base.second);
    assert(samples("p3west.map", 70, 50).first == base.first);
    assert(apply(base, "p1port.map", 1, false, 2289, 70, 50, 42, 5070).first == base.first);
    assert(apply(base, "p1port.map", 0, true, 2289, 70, 50, 42, 5070).first == base.first);
    assert(apply(base, "p1port.map", 0, false, 2, 70, 50, 42, 5070).first == base.first);
}
