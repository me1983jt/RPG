#pragma once

#include <algorithm>
#include <array>
#include <cstdint>
#include <string_view>

namespace maine::york_storefront {

enum class Panel { None, Sign, Window };

inline Panel panelFor(int map, int tile, int artNumber)
{
    if (map != 181 || artNumber != 376) return Panel::None;
    if (tile == 10458) return Panel::Sign;
    if (tile == 10454 || tile == 10462) return Panel::Window;
    return Panel::None;
}

inline std::array<int, 5> glyph(char c)
{
    switch (c) {
    case 'A': return {2, 5, 7, 5, 5};
    case 'E': return {7, 4, 6, 4, 7};
    case 'G': return {7, 4, 5, 5, 7};
    case 'K': return {5, 5, 6, 5, 5};
    case 'L': return {4, 4, 4, 4, 7};
    case 'N': return {5, 7, 7, 7, 5};
    case 'O': return {7, 5, 5, 5, 7};
    case 'R': return {6, 5, 6, 5, 5};
    case 'S': return {7, 4, 7, 1, 7};
    case 'T': return {7, 2, 2, 2, 2};
    case 'Y': return {5, 5, 2, 2, 2};
    default: return {};
    }
}

inline bool paint(Panel type, unsigned char* pixels, int width, int height,
    const unsigned char* colorTable)
{
    if (type == Panel::None || !pixels || !colorTable || width != 32 || height != 120) return false;
    const auto color = [&](int r, int g, int b) { return colorTable[(r << 10) | (g << 5) | b]; };
    const auto put = [&](int x, int y, unsigned char shade) {
        auto& pixel = pixels[(y + (31 - x) / 4) * width + x];
        if (pixel > 0 && pixel < 229 && shade > 0 && shade < 229) pixel = shade;
    };
    for (int y = 34; y < 74; ++y) {
        for (int x = 1; x < 31; ++x) {
            const bool frame = x < 3 || x > 28 || y < 37 || y > 71;
            const unsigned grain = (static_cast<unsigned>(x) * 137u + static_cast<unsigned>(y) * 197u) % 4;
            unsigned char shade;
            if (y == 34 || (y == 73 && grain < 3)) shade = color(24, 25, 25);
            else if (frame) shade = color(13 + grain, 9 + grain, 5 + grain);
            else if (type == Panel::Sign) shade = color(8 + grain, 5 + grain, 3);
            else if (x == 15 || x == 16 || y == 52 || y == 53) shade = color(9, 6, 4);
            else shade = color(30, 11 + (y - 37) / 3 + grain, 3 + grain);
            put(x, y, shade);
        }
    }
    if (type == Panel::Sign) {
        constexpr std::array<std::string_view, 3> lines{"YORK", "GENERAL", "STORE"};
        for (int row = 0; row < static_cast<int>(lines.size()); ++row) {
            int x = (width - static_cast<int>(lines[row].size()) * 4 + 1) / 2;
            for (char letter : lines[row]) {
                const auto pixels = glyph(letter);
                for (int y = 0; y < 5; ++y) {
                    for (int col = 0; col < 3; ++col) {
                        if (pixels[y] & (4 >> col)) put(x + col, 40 + row * 10 + y, color(30, 27, 18));
                    }
                }
                x += 4;
            }
        }
    }
    return true;
}

}
