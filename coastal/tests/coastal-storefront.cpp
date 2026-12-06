#include "maine/york-storefront.h"

#include <array>
#include <cassert>
#include <set>

int main()
{
    using namespace maine::york_storefront;
    std::array<unsigned char, 32768> palette{};
    for (std::size_t i = 0; i < palette.size(); ++i) {
        palette[i] = static_cast<unsigned char>(2 + i % 226);
    }

    std::set<int> maps;
    for (const auto& landmark : landmarks) {
        assert(maps.insert(landmark.map).second);
        const auto* entry = landmarkFor(landmark.map);
        assert(panelFor(entry, landmark.center, wallArt) == Panel::Sign);
        assert(panelFor(entry, landmark.center - 4, wallArt) == Panel::Window);
        assert(panelFor(entry, landmark.center + 4, wallArt) == Panel::Window);
        assert(panelFor(entry, landmark.center, wallArt + 1) == Panel::None);
        assert(panelFor(entry, landmark.center + 2, wallArt) == Panel::None);

        for (const auto line : landmark.sign) {
            assert(!line.empty() && line.size() <= 8);
            for (const char letter : line) {
                const auto shape = glyph(letter);
                assert(std::any_of(shape.begin(), shape.end(), [](int row) { return row != 0; }));
            }
        }
    }
    assert(maps.size() == 14);
    assert(landmarkFor(0) == nullptr);

    std::array<unsigned char, 32 * 120> wall;
    wall.fill(1);
    wall[40 * 32 + 24] = 0;
    wall[40 * 32 + 25] = 229;
    auto sign = wall;
    auto window = wall;
    assert(paint(Panel::Sign, sign.data(), 32, 120, palette.data(), landmarks[1].sign));
    assert(paint(Panel::Window, window.data(), 32, 120, palette.data(), landmarks[1].sign));
    assert(sign != wall && window != wall && sign != window);
    for (const auto& texture : {sign, window}) {
        assert(texture[40 * 32 + 24] == 0);
        assert(texture[40 * 32 + 25] == 229);
    }
}
