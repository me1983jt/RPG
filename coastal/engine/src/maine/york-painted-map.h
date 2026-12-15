#pragma once

#include "maine/true-color-ui.h"

namespace maine::york_painted_map {

inline constexpr int storeInteriorWidth = 785;
inline constexpr int storeInteriorHeight = 421;

inline const std::vector<uint8_t>& storeInterior()
{
    static const auto interior = [] {
        std::vector<uint8_t> pixels(storeInteriorWidth * storeInteriorHeight * 4);
        if (!true_color_ui::readArtwork("maine/art/maps/york-store-interior.rgba", pixels)) {
            pixels.clear();
        }
        return pixels;
    }();
    return interior;
}

class Plate {
public:
    static constexpr int size = 304;

    explicit Plate(const char* path) : pixels_(size * size * 4)
    {
        if (!true_color_ui::readArtwork(path, pixels_)) pixels_.clear();
    }

    bool available() const { return !pixels_.empty(); }
    const uint8_t* sample(int x, int y) const
    {
        return pixels_.data() + 4 * (mirror(y) * size + mirror(x));
    }

    // Crossfade overlapping, independently offset patches. Keep the
    // weights in world space so scrolling cannot shift the snow.
    std::array<int, 3> ground(int x, int y) const
    {
        constexpr int spacing = 96;
        const auto local = [](int value) { return (value % spacing + spacing) % spacing; };
        const int dx = local(x);
        const int dy = local(y);
        const int cellX = (x - dx) / spacing;
        const int cellY = (y - dy) / spacing;
        const auto smooth = [](int value) {
            return value * value * (3 * spacing - 2 * value) / (spacing * spacing);
        };
        const int wx = smooth(dx);
        const int wy = smooth(dy);
        std::array<int, 3> rgb{};
        for (int row = 0; row < 2; ++row) {
            for (int col = 0; col < 2; ++col) {
                const uint32_t key = uint32_t(cellX + col) * 0x8da6b343u
                    ^ uint32_t(cellY + row) * 0xd8163841u;
                const uint32_t hash = (key ^ (key >> 16)) * 0x7feb352du;
                constexpr int range = size - 2 * spacing;
                const int u = spacing + int(hash % range) + dx - col * spacing;
                const int v = spacing + int((hash >> 16) % range) + dy - row * spacing;
                const auto* pixel = pixels_.data() + 4 * (v * size + u);
                const int weight = (col ? wx : spacing - wx) * (row ? wy : spacing - wy);
                for (int channel = 0; channel < 3; ++channel) rgb[channel] += pixel[channel] * weight;
            }
        }
        for (int& channel : rgb) channel /= spacing * spacing;
        return rgb;
    }

private:
    static int mirror(int position)
    {
        const int phase = (position % (2 * size) + 2 * size) % (2 * size);
        return phase < size ? phase : 2 * size - phase - 1;
    }
    std::vector<uint8_t> pixels_;
};

inline std::array<int, 3> shade(const uint8_t* paint, const uint8_t* native, int opacity)
{
    std::array<int, 3> rgb{};
    for (int k = 0; k < 3; ++k)
        rgb[k] = (opacity * paint[k] + (256 - opacity) * std::min(255, int(native[k]) * 4)) / 256;
    return rgb;
}

} // namespace maine::york_painted_map
