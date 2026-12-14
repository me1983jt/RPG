#pragma once

namespace maine::inland_interior_floors {

constexpr int timber = 7;
constexpr int masonry = 8;
constexpr int utility = 9;

constexpr int family(int map, int elevation, bool indoor, int tileArt, int x, int y)
{
    if (elevation != 0 || !indoor || tileArt != 2) {
        return -1;
    }

    // These districts' buildings are one square east of the common layout.
    if (map == 250 || map == 265 || map == 275) {
        --x;
    }
    // The shipped downtown maps share these two roof footprints.
    const bool frontBlock = x >= 57 && x <= 67 && y >= 37 && y <= 44;
    const bool rearBlock = x >= 18 && x <= 28 && y >= 75 && y <= 82;
    const bool sideBlock = x >= 44 && x <= 51 && y >= 60 && y <= 66;
    switch (map) {
    case 244: // Harmony
        return frontBlock || rearBlock ? timber : -1;
    case 249: // Waterville downtown
        return frontBlock ? masonry : rearBlock ? utility : -1;
    case 250: // Waterville industrial district
        return frontBlock ? utility : rearBlock ? timber : -1;
    case 264: // Skowhegan downtown
        return frontBlock ? timber : rearBlock ? masonry : -1;
    case 265: // Skowhegan river district
        return sideBlock ? timber : rearBlock ? utility : -1;
    case 273: // Lewiston downtown
        return frontBlock ? utility : rearBlock ? timber : -1;
    case 275: // Auburn downtown
        return frontBlock ? timber : rearBlock ? utility : -1;
    case 303: // Fort Kent downtown
        return frontBlock || rearBlock ? timber : -1;
    case 319: // Grand View Crossroads
        return frontBlock ? timber : rearBlock ? masonry : -1;
    case 320: // Grand View lake district
        return sideBlock ? masonry : rearBlock ? timber : -1;
    case 341: // Augusta downtown
        return frontBlock ? masonry : rearBlock ? timber : -1;
    default:
        return -1;
    }
}

} // namespace maine::inland_interior_floors
