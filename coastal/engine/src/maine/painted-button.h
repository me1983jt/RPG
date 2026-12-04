#pragma once

#include <array>

#include "color.h"
#include "maine/true-color-ui.h"

namespace fallout {

enum class MaineButtonState { Normal, Pressed, Disabled };

inline void mainePaintIndexedArtwork(unsigned char* pixels, int width, int height, int pitch,
    const std::vector<uint8_t>& image, int sourceWidth, int sourceHeight,
    int horizontalInset, int verticalInset)
{
    if (image.empty() || width <= 0 || height <= 0) {
        return;
    }

    // Keep the bevels and clipped ends when fitting controls to their hitboxes.
    const auto sample = [](int pos, int dest, int src, int inset) {
        const int edge = std::min(inset / 2, dest / 3);
        if (pos < edge) {
            return pos * inset / edge;
        }
        if (pos >= dest - edge) {
            return src - (dest - pos) * inset / edge;
        }
        return inset + (pos - edge) * (src - 2 * inset) / (dest - 2 * edge);
    };
    for (int y = 0; y < height; ++y) {
        const int sy = sample(y, height, sourceHeight, verticalInset);
        for (int x = 0; x < width; ++x) {
            const int sx = sample(x, width, sourceWidth, horizontalInset);
            const auto* rgba = image.data() + (sy * sourceWidth + sx) * 4;
            if (rgba[3] >= 128) {
                pixels[y * pitch + x] = _colorTable[((rgba[0] >> 3) << 10)
                    | ((rgba[1] >> 3) << 5) | (rgba[2] >> 3)];
            }
        }
    }
}

// Convert the painted faces to the active palette so the native button manager
// can switch states and redraw them through its normal input path.
inline void mainePaintButton(unsigned char* pixels, int width, int height, MaineButtonState state)
{
    constexpr int sourceWidth = 320;
    constexpr int sourceHeight = 80;
    constexpr std::array paths{
        "maine/art/ui/controls/normal.rgba",
        "maine/art/ui/controls/pressed.rgba",
        "maine/art/ui/controls/disabled.rgba",
    };
    static const auto faces = [&] {
        std::array<std::vector<uint8_t>, paths.size()> images;
        for (size_t index = 0; index < paths.size(); ++index) {
            auto& image = images[index];
            image.resize(sourceWidth * sourceHeight * 4);
            if (!::maine::true_color_ui::readArtwork(paths[index], image)) {
                image.clear();
            }
        }
        return images;
    }();
    const auto& image = faces[static_cast<size_t>(state)];
    if (image.empty() || width <= 0 || height <= 0) {
        return;
    }

    mainePaintIndexedArtwork(pixels, width, height, width, image, sourceWidth, sourceHeight, 36, 16);
}

} // namespace fallout
