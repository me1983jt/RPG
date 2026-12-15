#pragma once

#include "maine/true-color-ui.h"

namespace maine::york_painted_map {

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
