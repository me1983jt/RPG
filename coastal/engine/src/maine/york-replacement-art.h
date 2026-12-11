#pragma once

#include "maine/action-art.h"
#include <iterator>

#include "maine/york-replacement-pixels.h"

namespace fallout::maine {

struct YorkReplacement {
    ActionFrame dimensions{};
    short fps = 0;
    const unsigned char (*colors)[3] = nullptr;
    const unsigned char* pixels = nullptr;
    std::size_t colorCount = 0;
};

inline YorkReplacement yorkReplacement(int fid)
{
    if (FID_TYPE(fid) == OBJ_TYPE_SCENERY && (fid & 0xFFF) == 262) {
        static_assert(sizeof(york_tree_pixels) == 52 * 81);
        return {{52, 81, -5, 6}, 10, york_tree_colors, york_tree_pixels, std::size(york_tree_colors)};
    }
    if (FID_TYPE(fid) == OBJ_TYPE_WALL && (fid & 0xFFF) == 395) {
        static_assert(sizeof(york_wall_pixels) == 32 * 120);
        return {{32, 120, 0, 12}, 1, york_wall_colors, york_wall_pixels, std::size(york_wall_colors)};
    }
    return {};
}

inline void writeYorkReplacement(const YorkReplacement& replacement, unsigned char* data, const unsigned char* palette)
{
    const auto& dimensions = replacement.dimensions;
    Art art{};
    art.field_0 = 4;
    art.framesPerSecond = replacement.fps;
    art.frameCount = 1;
    std::fill_n(art.xOffsets, 6, dimensions.x);
    std::fill_n(art.yOffsets, 6, dimensions.y);
    const ArtFrame frame{dimensions.width, dimensions.height, dimensions.width * dimensions.height, 0, 0};
    art.dataSize = sizeof(frame) + frame.size;
    std::memcpy(data, &art, sizeof(art));
    std::memcpy(data + sizeof(art), &frame, sizeof(frame));

    unsigned char mapped[256]{};
    for (std::size_t i = 1; i < replacement.colorCount; ++i) {
        const auto& color = replacement.colors[i];
        mapped[i] = palette[((color[0] >> 3) << 10) | ((color[1] >> 3) << 5) | (color[2] >> 3)];
    }
    auto* pixels = data + sizeof(art) + sizeof(frame);
    for (int i = 0; i < frame.size; ++i) {
        pixels[i] = mapped[replacement.pixels[i]];
    }
}

} // namespace fallout::maine
