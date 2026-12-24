#pragma once

#include <cstdint>

namespace maine::ui_palette {

struct Color {
    std::uint8_t red;
    std::uint8_t green;
    std::uint8_t blue;
    std::uint8_t alpha;
};

constexpr Color rgba(std::uint32_t value)
{
    return {static_cast<std::uint8_t>(value >> 24), static_cast<std::uint8_t>(value >> 16),
        static_cast<std::uint8_t>(value >> 8), static_cast<std::uint8_t>(value)};
}

// Shared Maine interface colors. Constants use 0xRRGGBBAA.
inline constexpr auto olive = rgba(0x50583DFF);
inline constexpr auto steel = rgba(0x30383BFF);
inline constexpr auto rust = rgba(0x885137FF);
inline constexpr auto wood = rgba(0x69513CFF);
inline constexpr auto ivory = rgba(0xE4D9BBFF);
inline constexpr auto amber = rgba(0xC6A15DFF);

inline constexpr auto gaugeTrack = rgba(0x211A15FF);
inline constexpr auto health = rgba(0xC65C42FF);
inline constexpr auto healthEdge = rgba(0xF59973FF);
inline constexpr auto action = rgba(0x98B451FF);
inline constexpr auto actionEdge = rgba(0xD2EC83FF);
inline constexpr auto experience = rgba(0xD29439FF);

} // namespace maine::ui_palette
