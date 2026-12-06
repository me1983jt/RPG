#pragma once

#include "maine/floor-library.h"

namespace maine::portland_streets {

enum Material {
    Gravel = 2,
    Paving = 5,
    Planks = 7,
};

struct SurfaceArea {
    int left;
    int top;
    int right;
    int bottom;
    Material material;
};

// Square coordinates from the ground elevation of p1port and p2cong.
// Order matters where a surface meets the next one.
inline constexpr SurfaceArea oldPort[] = {
    {59, 45, 66, 51, Planks}, // Dock office apron.
    {66, 47, 79, 53, Planks}, // Loading platform along the warehouses.
    {55, 43, 80, 55, Gravel}, // Cargo hardstand behind the platform.
    {43, 64, 53, 70, Gravel}, // Service yard south of the road.
};

inline constexpr SurfaceArea congressStreet[] = {
    {54, 44, 77, 51, Paving}, // Continuous storefront promenade.
    {38, 48, 53, 52, Paving}, // Arrival plaza and market approach.
    {29, 61, 41, 66, Paving}, // Southern shop frontage.
    {43, 64, 54, 69, Paving}, // Pedestrian link to the south shops.
};

template <std::size_t N>
inline floor_library::Blend applyAreas(const SurfaceArea (&areas)[N],
    floor_library::Blend base, int tile, int x, int y, unsigned seed, unsigned square)
{
    for (const auto& area : areas) {
        const int distance = std::min({x - area.left, y - area.top, area.right - x, area.bottom - y});
        if (distance < 0) continue;

        const auto surface = floor_library::terrainBlend(area.material, tile, false, false, x, y, seed, 0, square);
        if (distance >= 2) return surface;
        return {base.first, surface.first, distance == 0 ? 96 : 192};
    }
    return base;
}

inline floor_library::Blend apply(floor_library::Blend base, std::string_view map,
    int elevation, bool indoor, int tile, int x, int y, unsigned seed, unsigned square)
{
    // The authored areas cover only the shared grass and asphalt placeholders.
    // Keep native markings, special tiles, and all surfaces under a roof.
    if (elevation != 0 || indoor || (tile != 18 && tile != 2289)) return base;
    if (map == "p1port.map" || map == "p1port") {
        return applyAreas(oldPort, base, tile, x, y, seed, square);
    }
    if (map == "p2cong.map" || map == "p2cong") {
        return applyAreas(congressStreet, base, tile, x, y, seed, square);
    }
    return base;
}

}
