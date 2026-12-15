#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string_view>
#include <vector>

#include "color.h"
#include "maine/hd-ui.h"
#include "maine/hud-font.h"

namespace fallout::maine {

using HudColor = std::array<uint8_t, 3>;

inline const HudGlyph& hudGlyph(unsigned char c)
{
    return hudGlyphs[(c >= 32 && c <= 126 ? c : '?') - 32];
}

inline int hudTextWidth(std::string_view text)
{
    int width = 0;
    for (unsigned char c : text) width += hudGlyph(c).width;
    return width;
}

inline void hudBlend(uint8_t* pixel, HudColor color, int coverage)
{
    for (int k = 0; k < 3; ++k) {
        pixel[k] = (pixel[k] * (255 - coverage) + color[k] * coverage + 127) / 255;
    }
}

inline void hudText(std::vector<uint8_t>& pixels, int width, int height, int x, int y,
    std::string_view text, HudColor color)
{
    for (unsigned char c : text) {
        const auto& glyph = hudGlyph(c);
        for (int row = 0; row < hudGlyphHeight && y + row < height; ++row) {
            for (int col = 0; col < glyph.width && x + col < width; ++col) {
                if (x + col < 0 || y + row < 0) continue;
                const char alpha = glyph.opacity[row * glyph.width + col];
                if (alpha == '0') continue;
                const int coverage = (alpha <= '9' ? alpha - '0' : alpha - 'a' + 10) * 17;
                hudBlend(pixels.data() + (size_t(y + row) * width + x + col) * 4, color, coverage);
            }
        }
        x += glyph.width;
    }
}

inline std::vector<uint8_t> hudControlFace(int width, int height, int state, bool accent = false)
{
    const int w = 2 * width;
    const int h = 2 * height;
    const float top = state == 1 ? 5.0f : 1.0f;
    const float bottom = h - (state == 1 ? 3.0f : 7.0f);
    const auto distance = [&](float x, float y) {
        constexpr float radius = 10.0f;
        const float dx = std::abs(x - w / 2.0f) - (w / 2.0f - 2.0f - radius);
        const float dy = std::abs(y - (top + bottom) / 2.0f) - ((bottom - top) / 2.0f - radius);
        return std::hypot(std::max(dx, 0.0f), std::max(dy, 0.0f)) + std::min(std::max(dx, dy), 0.0f) - radius;
    };
    std::vector<uint8_t> pixels(size_t(w) * h * 4);
    for (int y = 0; y < h; ++y) {
        for (int x = 0; x < w; ++x) {
            auto* p = pixels.data() + (size_t(y) * w + x) * 4;
            const float d = distance(x + .5f, y + .5f);
            const int shade = std::max(0, (h / 2 - y) * 31 / h);
            const int shadow = distance(x + .5f, y - 3.5f) <= 0 ? 7 : 0;
            p[0] = 23 - shadow;
            p[1] = 22 - shadow;
            p[2] = 18 - shadow;
            p[3] = 255;
            if (d >= .5f) continue;
            const float bevel = std::clamp((d + 4.0f) / 4.0f, 0.0f, 1.0f);
            const int press = state == 1 ? 10 : 0;
            const HudColor face = state == 2 ? HudColor{42, 42, 38}
                : accent ? HudColor{uint8_t(89 + shade - press), uint8_t(60 + shade - press), uint8_t(40 + shade - press)}
                         : HudColor{uint8_t(49 + shade - press), uint8_t(52 + shade - press), uint8_t(43 + shade - press)};
            const HudColor edge = y < h / 2 ? HudColor{154, 126, 87} : HudColor{77, 62, 47};
            const HudColor rim = state == 2 ? HudColor{79, 76, 67} : edge;
            HudColor color{};
            for (int k = 0; k < 3; ++k) color[k] = uint8_t(face[k] + (rim[k] - face[k]) * bevel);
            hudBlend(p, color, int(std::clamp(.5f - d, 0.0f, 1.0f) * 255));
        }
    }
    return pixels;
}

inline void hudChevron(std::vector<uint8_t>& pixels, int width, int height, int state, bool expanded)
{
    const int w = width * 2;
    const int centerY = height + (state == 1 ? 3 : 0);
    const HudColor color = state == 2 ? HudColor{140, 135, 119} : HudColor{247, 221, 174};
    for (int offset = -12; offset <= 12; ++offset) {
        for (int x = width - 15; x <= width + 15; ++x) {
            const int path = width + (expanded ? -1 : 1) * (7 - std::abs(offset));
            const int alpha = std::clamp(324 - std::abs(path - x) * 100, 0, 255);
            hudBlend(pixels.data() + (size_t(centerY + offset) * w + x) * 4, color, alpha);
        }
    }
}

inline void hudControlLabel(std::vector<uint8_t>& pixels, int width, int height, int state,
    std::string_view label, int x = -1, int y = -1)
{
    if (x < 0) x = width - hudTextWidth(label) / 2;
    if (y < 0) y = height - hudGlyphHeight / 2 - 2;
    if (state == 1) y += 3;
    hudText(pixels, 2 * width, 2 * height, x, y + 2, label, {18, 16, 13});
    hudText(pixels, 2 * width, 2 * height, x, y, label,
        state == 2 ? HudColor{151, 148, 136} : HudColor{245, 230, 202});
}

inline void hudCapture(const std::vector<uint8_t>& rgba, int width, int height,
    unsigned char* native, std::vector<::maine::hd_ui::Pixel>& hd)
{
    for (int y = 0; y < height; ++y) {
        for (int x = 0; x < width; ++x) {
            const auto* p = rgba.data() + (size_t(y) * width * 4 + 2 * x) * 4;
            const int pitch = width * 8;
            const auto sample = [&](int k) { return (p[k] + p[k + 4] + p[k + pitch] + p[k + pitch + 4]) / 32; };
            native[y * width + x] = _colorTable[(sample(0) << 10) | (sample(1) << 5) | sample(2)];
        }
    }
    ::maine::hd_ui::capture(rgba, width, height, native, width, hd);
}

} // namespace fallout::maine
