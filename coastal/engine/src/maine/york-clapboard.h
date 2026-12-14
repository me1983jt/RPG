#pragma once

#include "obj_types.h"

namespace fallout::maine {

constexpr int yorkClapboardFid(int map, int fid)
{
    if (map != 181 || FID_TYPE(fid) != OBJ_TYPE_WALL) {
        return fid;
    }

    constexpr int indexMask = 0xFFF;
    int replacement = 0;
    switch (fid & indexMask) {
    case 395: replacement = 2112; break;
    case 396: replacement = 2113; break;
    case 248: replacement = 2114; break;
    case 249: replacement = 2115; break;
    case 393: replacement = 2116; break;
    case 394: replacement = 2117; break;
    default: return fid;
    }
    return (fid & ~indexMask) | replacement;
}

} // namespace fallout::maine
