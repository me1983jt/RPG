#pragma once

#include "obj_types.h"

namespace fallout::maine {

// Separate cache keys let these frames bypass the native wall list. The
// renderer constructs them only for the selected buildings.
constexpr int townHouseWallTag = 1 << 28;
constexpr int portlandWallFirst = 1792;
constexpr int kitteryWallFirst = 1856;
constexpr int wellsWallFirst = 1984;
constexpr int houseWallCount = 6;

constexpr int townHouseWallFid(int map, int tile, int elevation, int fid)
{
    if (elevation != 0 || FID_TYPE(fid) != OBJ_TYPE_WALL) {
        return fid;
    }
    int first = 0;
    if (map == 204 && tile >= 18114 && tile <= 18136) {
        first = kitteryWallFirst;
    } else if (map == 219 && tile >= 18114 && tile <= 18136) {
        first = portlandWallFirst;
    } else if (map == 336 && tile >= 18116 && tile <= 18138) {
        first = wellsWallFirst;
    } else {
        return fid;
    }

    int slot = 0;
    switch (fid & 0xFFF) {
    case 395: slot = 0; break;
    case 396: slot = 1; break;
    case 248: slot = 2; break;
    case 249: slot = 3; break;
    case 393: slot = 4; break;
    case 394: slot = 5; break;
    default: return fid;
    }
    return (OBJ_TYPE_WALL << 24) | townHouseWallTag | (first + slot);
}

constexpr const char* townHouseArtPrefix(int fid)
{
    if (FID_TYPE(fid) != OBJ_TYPE_WALL || (fid & 0x70000000) != townHouseWallTag) {
        return nullptr;
    }
    const int index = fid & 0xFFF;
    if (index >= portlandWallFirst && index < portlandWallFirst + houseWallCount) return "mfpo";
    if (index >= kitteryWallFirst && index < kitteryWallFirst + houseWallCount) return "mfky";
    if (index >= wellsWallFirst && index < wellsWallFirst + houseWallCount) return "mfwe";
    return nullptr;
}

} // namespace fallout::maine
