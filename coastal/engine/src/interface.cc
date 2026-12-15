#include "maine/menu-button.h"
#include "combat_ai.h"
#include "maine/native.h"
#include "maine/material-ui.h"
#include "maine/true-color-ui.h"
#include "maine/painted-button.h"

#include <array>
#include "interface.h"
#include "maine/hud-control-art.h"

#include <string>

#include <stdio.h>
#include <string.h>

#include "actions.h"
#include "animation.h"
#include "art.h"
#include "color.h"
#include "combat.h"
#include "config.h"
#include "critter.h"
#include "cycle.h"
#include "debug.h"
#include "display_monitor.h"
#include "draw.h"
#include "endgame.h"
#include "game.h"
#include "game_mouse.h"
#include "game_sound.h"
#include "geometry.h"
#include "input.h"
#include "inventory.h"
#include "item.h"
#include "kb.h"
#include "map.h"
#include "memory.h"
#include "mouse.h"
#include "object.h"
#include "party_member.h"
#include "platform_compat.h"
#include "proto.h"
#include "proto_instance.h"
#include "proto_types.h"
#include "scripts.h"
#include "skill.h"
#include "stat.h"
#include "svga.h"
#include "text_font.h"
#include "tile.h"
#include "window_manager.h"

namespace fallout {

constexpr int kConditionWidth = 100;
constexpr int kConditionHeight = 25;

// Minimum radiation amount to display RADIATED indicator.
#define RADATION_INDICATOR_THRESHOLD 65

// Minimum poison amount to display POISONED indicator.
#define POISON_INDICATOR_THRESHOLD 0


// Available indicators.
//
// Indicator boxes in the bar are displayed according to the order of this enum.
typedef enum Indicator {
    INDICATOR_ADDICT,
    INDICATOR_SNEAK,
    INDICATOR_LEVEL,
    INDICATOR_POISONED,
    INDICATOR_RADIATED,
    INDICATOR_COUNT,
} Indicator;

// Provides metadata about indicator boxes.
typedef struct IndicatorDescription {
    // An identifier of title in `intrface.msg`.
    int title;

    // A flag denoting this box represents something harmful to the player. It
    // affects color of the title.
    bool isBad;

    // Prerendered indicator data.
    //
    // This value is provided at runtime during indicator box initialization.
    // It includes indicator box background with it's title positioned in the
    // center and is green colored if indicator is good, or red otherwise, as
    // denoted by [isBad] property.
    unsigned char* data;
} IndicatorDescription;

typedef struct InterfaceItemState {
    Object* item;
    unsigned char isDisabled;
    unsigned char isWeapon;
    int primaryHitMode;
    int secondaryHitMode;
    int action;
    int itemFid;
} InterfaceItemState;

static int _intface_redraw_items_callback(Object* a1, Object* a2);
static int _intface_change_fid_callback(Object* a1, Object* a2);
static void interfaceBarSwapHandsAnimatePutAwayTakeOutSequence(int previousWeaponAnimationCode, int weaponAnimationCode);
static int intface_init_items();
static int interfaceBarRefreshMainAction();
static int _intface_item_reload();
static int intface_fatal_error(int rc);
static int indicatorBarInit();
static void interfaceBarFree();
static void indicatorBarReset();
static int indicatorBoxCompareByPosition(const void* a, const void* b);
static void indicatorBarRender(int count);
static bool indicatorBarAdd(int indicator);

// 0x518F0C
static bool gInterfaceBarSwapHandsInProgress = false;

// 0x518F10
static bool gInterfaceBarEnabled = false;

// 0x518F14
static bool gInterfaceBarHidden = false;

// 0x518F18
static int gInventoryButton = -1;

// 0x518F24
static int gOptionsButton = -1;

// 0x518F30
static int gSkilldexButton = -1;

// 0x518F40

// 0x518F50
static int gPipboyButton = -1;

// 0x518F5C
static int gCharacterButton = -1;

// 0x518F68
static int gSingleAttackButton = -1;

// 0x518F78
static int gInterfaceCurrentHand = HAND_LEFT;

// 0x518F8C
static int gChangeHandsButton = -1;

// 0x518F9C
static bool gInterfaceBarEndButtonsIsVisible = false;

static bool gMainePlayerTurn = false;

// 0x518FB0
static int gEndTurnButton = -1;

// 0x518FBC
static int gEndCombatButton = -1;

// 0x518FE8
static IndicatorDescription gIndicatorDescriptions[INDICATOR_COUNT] = {
    { 102, true, nullptr }, // ADDICT
    { 100, false, nullptr }, // SNEAK
    { 101, false, nullptr }, // LEVEL
    { 103, true, nullptr }, // POISONED
    { 104, true, nullptr }, // RADIATED
};

// 0x519024
static int gInterfaceBarWindow = -1;

// 0x519028
static int gIndicatorBarWindow = -1;

// Each slot contains one of indicators or -1 if slot is empty.
//
// 0x5970E0
static int gIndicatorSlots[INDICATOR_COUNT];

// 0x5970F8
static InterfaceItemState gInterfaceItemStates[HAND_COUNT];

// 0x597138
static bool gIndicatorBarIsVisible;

constexpr int kEquipmentWidth = 156;
constexpr int kEquipmentOptionsWidth = 32;
constexpr int kEquipmentHeight = 64;
constexpr int kCombatActionHeight = 40;
constexpr int kEndTurnWidth = 116;
constexpr int kEndFightWidth = 110;

// intface_init
// 0x45D880
template <int Width, int Height>
using HudButtonArt = std::array<std::array<unsigned char, Width * Height>, 3>;

static HudButtonArt<kEquipmentWidth, kEquipmentHeight> gEquipmentArt;
constexpr int kCombatStartWidth = 90;
static HudButtonArt<kCombatStartWidth, kEquipmentHeight> gCombatStartArt;
static HudButtonArt<kEndTurnWidth, kCombatActionHeight> gEndTurnButtonArt;
static HudButtonArt<kEndFightWidth, kCombatActionHeight> gEndCombatButtonArt;
static int gMaineEquipmentControlsWindow = -1;
static int gMaineEquipmentOptionsButton = -1;
static bool gMaineEquipmentOptionsOpen = false;
static int gMaineVitalsButton = -1;
static bool gMaineShowVitalValues = false;
static int gMaineCombatStartWindow = -1;
static int gMaineCombatWindow = -1;
static int gMaineCombatStartButton = -1;
static int gMaineItemModeButton = -1;
static int gMaineShortcutsWindow = -1;
static int gMaineDrawerWindow = -1;
static int gMaineDrawerButton = -1;
static bool gMaineDrawerOpen = false;
static int gMaineMinimapWindow = -1;
static bool gMinimapArtworkCurrent = false;
static int gMaineMinimapButton = -1;
static int gMaineVitalsWindow = -1;
constexpr int kHudMapSize = 132;
constexpr int kHudMapHeight = kHudMapSize;
constexpr int kHudShortcutWidth = 106;
constexpr int kHudShortcutRow = 38;
constexpr int kHudDrawerWidth = 40;
constexpr int kHudDrawerRows = 5;
constexpr int kEquipmentControlWidth = 100;
constexpr int kEquipmentControlHeight = 36;
constexpr int kHudGap = 6;
constexpr int kHudMargin = 8;
constexpr int kVitalsWidth = 104;
constexpr int kVitalsHeight = 68;

struct MaineCompanionCard {
    int window = -1;
    int objectId = -1;
    int hp = -1;
    int maxHp = -1;
    int fid = -1;
    const char* travelBadge = nullptr;
};
static std::array<MaineCompanionCard, kMaineCompanionCards> gMaineCompanionCards;

static bool maineCompanionVisible(const Object* actor)
{
    return actor != gDude && actor->tile >= 0 && actor->elevation == gDude->elevation;
}

static void maineCompanionCommands(Object* actor)
{
    constexpr int width = 390;
    constexpr int height = 258;
    const int window = windowCreate((screenGetWidth() - width) / 2,
        (screenGetHeight() - height) / 2, width, height, _colorTable[0], WINDOW_MODAL | WINDOW_MOVE_ON_TOP);
    if (window == -1) return;
    auto* pixels = windowGetBuffer(window);
    mainePaintWindow(pixels, width, height, true);
    maineWindowTrueColor(window, pixels, width, height, true);
    windowDrawText(window, objectGetName(actor), 350, 20, 13, _colorTable[31381] | 0x2000000);
    const int distance = aiGetDistance(actor);
    const char* order = distance == DISTANCE_STAY_CLOSE ? "Combat distance: Stay close"
        : distance == DISTANCE_STAY ? "Combat distance: Hold position"
        : "Combat distance: Uses current tactics";
    windowDrawText(window, order, 350, 20, 37, _colorTable[31381] | 0x2000000);
    windowDrawText(window, maineCompanionTravelOrder(actor), 350, 20, 58, _colorTable[31381] | 0x2000000);
    std::array<MaineMenuButtonArt, 7> art;
    const int talk = maineMenuButton(window, {20, 82, 170, 38}, "Talk", 18100, art[0]);
    const int inventory = maineMenuButton(window, {200, 82, 170, 38}, "Inventory", 18101, art[1]);
    const int close = maineMenuButton(window, {20, 128, 170, 38}, "Stay close in combat", 18102, art[2]);
    const int hold = maineMenuButton(window, {200, 128, 170, 38}, "Hold in combat", 18103, art[3]);
    const int follow = maineMenuButton(window, {20, 174, 170, 38}, "Follow here", 18104, art[4]);
    const int wait = maineMenuButton(window, {200, 174, 170, 38}, "Wait here", 18105, art[5]);
    const int back = maineMenuButton(window, {200, 218, 170, 34}, "Back", KEY_ESCAPE, art[6]);
    const bool canStayClose = partyMemberSupportsDistance(actor, DISTANCE_STAY_CLOSE);
    const bool canHold = partyMemberSupportsDistance(actor, DISTANCE_STAY);
    int choice = KEY_ESCAPE;
    if (talk != -1 && inventory != -1 && close != -1 && hold != -1 && follow != -1 && wait != -1 && back != -1) {
        if (!canStayClose) buttonDisable(close);
        if (!canHold) buttonDisable(hold);
        windowRefresh(window);
        while (!_game_user_wants_to_quit) {
            sharedFpsLimiter.mark();
            const int event = inputGetInput();
            if (event == KEY_ESCAPE || (event >= 18100 && event <= 18105)) {
                choice = event;
                break;
            }
            renderPresent();
            sharedFpsLimiter.throttle();
        }
    }
    windowDestroy(window);
    if (choice == 18100) actionTalk(gDude, actor);
    else if (choice == 18101) inventoryOpenLooting(gDude, actor);
    else if (choice == 18102 && canStayClose) aiSetDistance(actor, DISTANCE_STAY_CLOSE);
    else if (choice == 18103 && canHold) aiSetDistance(actor, DISTANCE_STAY);
    else if (choice == 18104 || choice == 18105) maineSetCompanionFollow(actor, choice == 18104);
}

void interfaceTalkToCompanion(int slot)
{
    if (!gDude || !interfaceBarEnabled() || gInterfaceBarHidden || isInCombat()
        || slot < 0 || slot >= kMaineCompanionCards) {
        return;
    }
    const auto& card = gMaineCompanionCards[slot];
    if (card.window == -1) {
        return;
    }
    for (auto* actor : get_all_party_members_objects(false)) {
        if (actor->id == card.objectId && maineCompanionVisible(actor)) {
            maineCompanionCommands(actor);
            return;
        }
    }
}

void interfaceOpenCompanionInventory(int slot)
{
    if (!gDude || !interfaceBarEnabled() || gInterfaceBarHidden || isInCombat()
        || slot < 0 || slot >= kMaineCompanionCards) {
        return;
    }
    const auto& card = gMaineCompanionCards[slot];
    if (card.window == -1) {
        return;
    }
    for (auto* actor : get_all_party_members_objects(false)) {
        if (actor->id == card.objectId && maineCompanionVisible(actor)) {
            inventoryOpenLooting(gDude, actor);
            return;
        }
    }
}

static void maineHudClearCompanions()
{
    for (auto& card : gMaineCompanionCards) {
        if (card.window != -1) {
            windowDestroy(card.window);
        }
        card = MaineCompanionCard{};
    }
}

static void maineHudRenderCompanions()
{
    constexpr int cardWidth = 64;
    constexpr int cardHeight = 66;
    int slot = 0;
    for (auto* actor : get_all_party_members_objects(false)) {
        if (!maineCompanionVisible(actor)) {
            continue;
        }
        if (slot == kMaineCompanionCards) {
            break;
        }
        const int cardIndex = slot++;
        auto& card = gMaineCompanionCards[cardIndex];
        if (card.window == -1) {
            const int x = screenGetWidth() - kHudMargin - (cardIndex + 1) * cardWidth - cardIndex * kHudGap;
            const int y = screenGetHeight() - kEquipmentHeight - kEquipmentControlHeight - kCombatActionHeight - cardHeight - kHudMargin - 3 * kHudGap;
            card.window = windowCreate(x, y, cardWidth, cardHeight, _colorTable[0], WINDOW_HIDDEN | WINDOW_DONT_MOVE_TOP);
            if (card.window == -1) {
                continue;
            }
            if (buttonCreate(card.window, 0, 0, cardWidth, cardHeight, -1, -1, -1,
                    kMaineFirstCompanionEvent + cardIndex, nullptr, nullptr, nullptr, 0) == -1) {
                windowDestroy(card.window);
                card = MaineCompanionCard{};
                continue;
            }
            if (buttonCreate(card.window, 40, 3, 24, 24, -1, -1, -1,
                    kMaineFirstCompanionInventoryEvent + cardIndex, nullptr, nullptr, nullptr, 0) == -1) {
                windowDestroy(card.window);
                card = MaineCompanionCard{};
                continue;
            }
        }

        const int hp = critterGetHitPoints(actor);
        const int maxHp = critterGetStat(actor, STAT_MAXIMUM_HIT_POINTS);
        const int fid = buildFid(OBJ_TYPE_CRITTER, actor->fid & 0xFFF, ANIM_STAND, 0, 0);
        const char* travelBadge = maineCompanionTravelBadge(actor);
        if (card.objectId == actor->id && card.hp == hp && card.maxHp == maxHp && card.fid == fid && card.travelBadge == travelBadge) {
            continue;
        }
        card.objectId = actor->id;
        card.hp = hp;
        card.maxHp = maxHp;
        card.fid = fid;
        card.travelBadge = travelBadge;

        static const auto panel = [] {
            std::vector<uint8_t> art(128 * 132 * 4);
            if (!::maine::true_color_ui::readArtwork("maine/art/ui/panels/companion.rgba", art)) {
                art.clear();
            }
            return art;
        }();
        const auto rgb = [](int r, int g, int b) { return _colorTable[(r << 10) | (g << 5) | b]; };
        auto* pixels = windowGetBuffer(card.window);
        bufferFill(pixels, cardWidth, cardHeight, cardWidth, rgb(5, 4, 3));
        mainePaintIndexedArtwork(pixels, cardWidth, cardHeight, cardWidth, panel, 128, 132, 20, 20);
        mainePanelArtwork(card.window, cardWidth, cardHeight, 0, 0, cardWidth, cardHeight,
            pixels, cardWidth, panel, 128, 132, 20, 20);

        static const auto inventoryIcon = [] {
            std::vector<uint8_t> art(48 * 48 * 4);
            if (!::maine::true_color_ui::readArtwork("maine/art/ui/icons/inventory.rgba", art)) {
                art.clear();
            }
            return art;
        }();
        mainePaintIndexedArtwork(pixels + 3 * cardWidth + 40, 24, 24, cardWidth,
            inventoryIcon, 48, 48, 0, 0);

        const int font = fontGetCurrent();
        fontSetCurrent(101);
        if (const char* name = objectGetName(actor)) {
            fontDrawText(pixels + 44 * cardWidth + 5, name, cardWidth - 10, cardWidth, rgb(30, 27, 21));
        }
        if (card.travelBadge != nullptr && *card.travelBadge != '\0') {
            fontDrawText(pixels + 32 * cardWidth + 5, card.travelBadge,
                cardWidth - 10, cardWidth, rgb(31, 24, 13));
        }
        fontSetCurrent(font);
        constexpr int trackWidth = cardWidth - 10;
        auto* track = pixels + 58 * cardWidth + 5;
        bufferFill(track, trackWidth, 3, cardWidth, rgb(4, 3, 2));
        const int fill = maxHp > 0 ? trackWidth * std::clamp(hp, 0, maxHp) / maxHp : 0;
        if (fill > 0) {
            bufferFill(track, fill, 2, cardWidth, rgb(20, 23, 10));
        }
        windowShow(card.window);
        windowRefresh(card.window);
    }

    for (; slot < kMaineCompanionCards; ++slot) {
        auto& card = gMaineCompanionCards[slot];
        if (card.window != -1) {
            windowDestroy(card.window);
            card = MaineCompanionCard{};
        }
    }
}

static void maineHudRenderVitals(bool redraw)
{
    if (gMaineVitalsWindow == -1 || gDude == nullptr) {
        return;
    }

    auto* pixels = windowGetBuffer(gMaineVitalsWindow);
    if (pixels == nullptr) {
        return;
    }
    const int level = pcGetStat(PC_STAT_LEVEL);
    const int maxAP = critterGetStat(gDude, STAT_MAXIMUM_ACTION_POINTS);
    const std::array values{
        critterGetHitPoints(gDude), critterGetStat(gDude, STAT_MAXIMUM_HIT_POINTS),
        isInCombat() ? gDude->data.critter.combat.ap : maxAP, maxAP,
        pcGetStat(PC_STAT_EXPERIENCE), pcGetExperienceForNextLevel(),
        critterGetStat(gDude, STAT_ARMOR_CLASS), pcGetExperienceForLevel(level), level,
    };
    static std::array<int, values.size()> previous{};
    if (!redraw && values == previous) {
        return;
    }
    previous = values;

    constexpr int width = 2 * kVitalsWidth;
    constexpr int height = 2 * kVitalsHeight;
    constexpr int slotWidth = width / 3;
    constexpr int top = 15;
    constexpr int baseY = 94;
    constexpr int gaugeWidth = 32;
    auto rgba = maine::hudControlFace(kVitalsWidth, kVitalsHeight, 0);
    constexpr std::array<maine::HudColor, 3> accents{{
        {226, 79, 50}, {62, 152, 224}, {233, 161, 49}
    }};
    constexpr std::array labels{"HP", "AP", "XP"};
    constexpr maine::HudColor cream{239, 225, 194};

    for (int gauge = 0; gauge < 3; ++gauge) {
        const int middle = slotWidth / 2 + gauge * slotWidth;
        const int left = middle - gaugeWidth / 2;
        const int current = values[gauge * 2];
        const int maximum = values[gauge * 2 + 1];
        const int base = gauge == 2 ? values[7] : 0;
        const int span = maximum - base;
        const int fill = span > 0 ? int(static_cast<long long>(std::clamp(current - base, 0, span))
            * (baseY - top - 4) / span) : baseY - top - 4;

        for (int y = top - 3; y < baseY + 3; ++y) {
            for (int x = left - 3; x < left + gaugeWidth + 3; ++x) {
                auto* pixel = rgba.data() + (size_t(y) * width + x) * 4;
                const bool interior = x >= left && x < left + gaugeWidth && y >= top && y < baseY;
                maine::HudColor color = interior ? maine::HudColor{17, 15, 13} : maine::HudColor{120, 90, 60};
                if (interior && y >= baseY - 2 - fill && y < baseY - 2 && x > left + 1 && x < left + gaugeWidth - 2) {
                    const int gloss = std::max(0, 255 - std::abs(x - left - 10) * 12);
                    const int brightness = ((y - top) % 20 >= 18 ? 105 : 170) + gloss / 4;
                    for (int k = 0; k < 3; ++k) color[k] = uint8_t(accents[gauge][k] * brightness / 255);
                }
                maine::hudBlend(pixel, color, 255);
            }
        }
        char value[32];
        snprintf(value, sizeof(value), "%d", current);
        const char* caption = gMaineShowVitalValues ? value : labels[gauge];
        maine::hudText(rgba, width, height, middle - maine::hudTextWidth(caption) / 2, 99, caption, cream);
    }

    std::vector<::maine::hd_ui::Pixel> hd;
    maine::hudCapture(rgba, kVitalsWidth, kVitalsHeight, pixels, hd);
    ::maine::hd_ui::put(gMaineVitalsWindow, kVitalsWidth, kVitalsHeight,
        0, 0, kVitalsWidth, kVitalsHeight, hd);
    windowRefresh(gMaineVitalsWindow);
}

static void maineHudRefreshMap()
{
    if (gMaineMinimapWindow == -1 || gInterfaceBarHidden || gDude == nullptr
        || gDude->tile < 0 || gDude->tile >= 40000) {
        return;
    }

    static Uint32 lastRefresh = 0;
    static int previousTile = -1;
    static int previousElevation = -1;
    static int previousMap = -1;
    const Uint32 now = SDL_GetTicks();
    const int currentMap = mapGetCurrentMap();
    const bool positionChanged = previousTile != gDude->tile
        || previousElevation != gDude->elevation || previousMap != currentMap;
    if (gMinimapArtworkCurrent && now - lastRefresh < (positionChanged ? 150U : 500U)) {
        return;
    }
    lastRefresh = now;
    previousTile = gDude->tile;
    previousElevation = gDude->elevation;
    previousMap = currentMap;
    maineHudRenderVitals(false);
    const int gameMode = GameMode::getCurrentGameMode();
    if ((gameMode & ~(GameMode::kCombat | GameMode::kPlayerTurn)) == 0) {
        maineHudRenderCompanions();
    }

    constexpr int pitch = kHudMapSize;
    static std::array<unsigned char, pitch * pitch> stagedMap;
    auto* map = stagedMap.data();
    auto* windowPixels = windowGetBuffer(gMaineMinimapWindow);
    const auto rgb = [](int r, int g, int b) { return _colorTable[(r << 10) | (g << 5) | b]; };
    const ::maine::material_ui::Colors frame{
        rgb(4, 3, 2), rgb(8, 6, 4), rgb(12, 9, 6), rgb(5, 4, 3),
        rgb(14, 8, 4), rgb(19, 12, 7), 0, 0, 0, rgb(20, 15, 10)
    };
    ::maine::material_ui::texture(map, pitch, kHudMapSize, kHudMapSize,
        {0, 0, kHudMapSize, kHudMapSize}, frame, false);
    bufferFill(map + 5 * pitch + 5, kHudMapSize - 10, kHudMapSize - 10, pitch, rgb(9, 7, 5));

    constexpr int center = kHudMapSize / 2;
    const int col = gDude->tile % 200;
    const int row = gDude->tile / 200;
    for (int y = 5; y < pitch - 6; y += 2) {
        const int tileY = row + (y - center) / 2;
        if (tileY < 0 || tileY >= 200) continue;
        for (int x = 5; x < pitch - 6; x += 2) {
            const int tileX = col - (x - center) / 2;
            if (tileX < 0 || tileX >= 200) continue;
            const int tile = tileY * 200 + tileX;
            if (!maineWalked(tile, gDude->elevation)) continue;
            const int ground = tileMapGroundColor(tile, gDude->elevation);
            bufferFill(map + y * pitch + x, 2, 2, pitch, ground ? _colorTable[ground] : rgb(13, 11, 8));
        }
    }
    for (auto* obj = objectFindFirstAtElevation(gDude->elevation); obj != nullptr; obj = objectFindNextAtElevation()) {
        if (obj->tile < 0 || obj->tile >= 40000 || (obj->flags & OBJECT_SEEN) == 0
            || (obj->flags & OBJECT_HIDDEN) != 0) {
            continue;
        }
        const int x = center - 2 * (obj->tile % 200 - col);
        const int y = center + 2 * (obj->tile / 200 - row);
        if (x >= 5 && x < kHudMapSize - 6 && y >= 5 && y < kHudMapSize - 6) {
            const int type = PID_TYPE(obj->pid);
            const int ground = (type == OBJ_TYPE_SCENERY || type == OBJ_TYPE_WALL)
                ? tileMapGroundColor(obj->tile, gDude->elevation) : 0;
            if (ground != 0 && map[y * pitch + x] == rgb(9, 7, 5)) {
                bufferFill(map + y * pitch + x, 2, 2, pitch, _colorTable[ground]);
            }
            if (type == OBJ_TYPE_WALL) bufferFill(map + y * pitch + x, 2, 2, pitch, rgb(19, 15, 11));
            else if (type == OBJ_TYPE_SCENERY && ground == 0) bufferFill(map + y * pitch + x, 2, 2, pitch, rgb(12, 13, 8));
        }
    }
    // Exit grids are often hidden world objects. Their persisted seen bit controls map visibility.
    for (auto* obj = objectFindFirstAtElevation(gDude->elevation); obj != nullptr; obj = objectFindNextAtElevation()) {
        if (!isExitGridPid(obj->pid) || (obj->flags & OBJECT_SEEN) == 0
            || obj->tile < 0 || obj->tile >= 40000) {
            continue;
        }
        const int x = center - 2 * (obj->tile % 200 - col);
        const int y = center + 2 * (obj->tile / 200 - row);
        if (x >= 7 && x < pitch - 7 && y >= 7 && y < pitch - 7) {
            const auto marker = maineExitMatchesPin(obj->data.misc.map) ? rgb(12, 27, 25) : rgb(29, 20, 7);
            // A dark outline keeps the exit legible over both snow and soil.
            bufferFill(map + (y - 2) * pitch + x - 2, 5, 5, pitch, rgb(5, 4, 3));
            bufferFill(map + (y - 1) * pitch + x - 1, 3, 3, pitch, marker);
        }
    }
    // Ivory map marker, distinct from the discovered scenery.
    for (int j = 0; j < 5; ++j) {
        const int half = j / 2;
        bufferFill(map + (center - 3 + j) * pitch + center - half, half * 2 + 1, 1, pitch, rgb(31, 29, 23));
    }
    const bool firstMapDraw = !gMinimapArtworkCurrent;
    const bool mapChanged = firstMapDraw
        || !std::equal(stagedMap.begin(), stagedMap.end(), windowPixels);
    if (mapChanged) {
        std::copy(stagedMap.begin(), stagedMap.end(), windowPixels);
        if (!gMinimapArtworkCurrent) {
            // Paint the frame in true color without obscuring the live map.

            std::vector<uint8_t> frameMask(pitch * pitch, 0);
            for (int y = 0; y < pitch; ++y)
                for (int x = 0; x < pitch; ++x)
                    if (x < 5 || y < 5 || x >= pitch - 5 || y >= pitch - 5)
                        frameMask[y * pitch + x] = 1;
            if (!::maine::true_color_ui::loadArtwork(gMaineMinimapWindow, pitch, kHudMapHeight,
                    0, 0, pitch, pitch, map, pitch, "maine/art/ui/panels/minimap.rgba",
                    frameMask.data(), 125, 106)) {
                ::maine::true_color_ui::panel(gMaineMinimapWindow, pitch, kHudMapHeight,
                    0, 0, pitch, pitch, map, pitch, ::maine::true_color_ui::wood,
                    false, frameMask.data());
            }
        }
        // Register the interior separately so transparent frame cells cannot erase it.
        constexpr int inner = pitch - 10;
        std::vector<uint8_t> rgba(size_t(inner) * inner * 16);
        for (int y = 0; y < inner * 2; ++y) {
            for (int x = 0; x < inner * 2; ++x) {
                const uint8_t native = map[(5 + y / 2) * pitch + 5 + x / 2];
                int r = 50, g = 41, b = 33;
                if (native == rgb(13, 11, 8)) { r = 102; g = 87; b = 67; }
                if (native == rgb(19, 15, 11)) { r = 157; g = 125; b = 92; }
                else if (native == rgb(12, 13, 8)) { r = 96; g = 108; b = 65; }
                else if (native == rgb(29, 20, 7)) { r = 239; g = 175; b = 65; }
                else if (native == rgb(12, 27, 25)) { r = 102; g = 224; b = 207; }
                else if (native == rgb(5, 4, 3)) { r = 36; g = 29; b = 22; }
                else if (native == rgb(9, 14, 19)) { r = 74; g = 112; b = 154; }
                else if (native == rgb(12, 11, 10)) { r = 98; g = 90; b = 82; }
                else if (native == rgb(23, 24, 24)) { r = 189; g = 197; b = 197; }
                else if (native == rgb(9, 13, 7)) { r = 74; g = 106; b = 57; }
                else if (native == rgb(17, 14, 10)) { r = 139; g = 115; b = 82; }
                if (native == rgb(31, 29, 23)) { r = 247; g = 235; b = 192; }
                else {
                    const int grain = int(::maine::material_ui::hash(x + col * 4, y + row * 4) % 9) - 4;
                    r += grain; g += grain; b += grain;
                }
                const size_t k = (size_t(y) * inner * 2 + x) * 4;
                rgba[k] = uint8_t(r); rgba[k+1] = uint8_t(g); rgba[k+2] = uint8_t(b); rgba[k+3] = 255;
            }
        }
        ::maine::true_color_ui::artwork(gMaineMinimapWindow, pitch, kHudMapHeight,
            5, 5, inner, inner, map + 5 * pitch + 5, pitch, rgba);
        gMinimapArtworkCurrent = true;
    }
    if (mapChanged) windowRefresh(gMaineMinimapWindow);
}

static HudButtonArt<kHudShortcutWidth, kHudShortcutRow> gOptionsButtonArt;
static HudButtonArt<kHudShortcutWidth, kHudShortcutRow> gSkilldexButtonArt;
static HudButtonArt<kHudDrawerWidth, kHudShortcutRow> gDrawerButtonArt;
static std::array<HudButtonArt<kHudShortcutWidth, kHudShortcutRow>, 3> gQuickActionArt;
static HudButtonArt<kEquipmentOptionsWidth, kEquipmentHeight> gEquipmentOptionsArt;
static HudButtonArt<kEquipmentControlWidth, kEquipmentControlHeight> gChangeHandsButtonArt;
static HudButtonArt<kEquipmentControlWidth, kEquipmentControlHeight> gItemModeArt;

template <int Width, int Height>
static ::maine::hd_ui::ButtonArtwork hudButtonArtwork(int window, int x, int y,
    const char* label, HudButtonArt<Width, Height>& art, bool accent, bool expanded = false)
{
    ::maine::hd_ui::ButtonArtwork faces;
    faces.owner = window;
    faces.x = x;
    faces.y = y;
    faces.width = Width;
    faces.height = Height;
    for (int state = 0; state < 3; ++state) {
        auto rgba = maine::hudControlFace(Width, Height, state, accent);
        if (label != nullptr) maine::hudControlLabel(rgba, Width, Height, state, label);
        else maine::hudChevron(rgba, Width, Height, state, expanded);
        maine::hudCapture(rgba, Width, Height, art[state].data(), faces.states[state]);
    }
    return faces;
}

template <int Width, int Height>
static int maineHudButton(int x, int y, const char* label, int key,
    HudButtonArt<Width, Height>& art, int window, bool accent = false, int flags = 0)
{
    auto faces = hudButtonArtwork<Width, Height>(window, x, y, label, art, accent);
    const int id = buttonCreate(window, x, y, Width, Height, -1, -1, -1, key,
        art[0].data(), art[1].data(), nullptr, flags);
    if (id != -1) {
        _win_register_button_disable(id, art[2].data(), art[2].data(), art[2].data());
        ::maine::hd_ui::buttons.insert_or_assign(id, std::move(faces));
        ::maine::hd_ui::drawButton(id, windowGetWidth(window), windowGetHeight(window), 0);
        buttonSetCallbacks(id, _gsound_med_butt_press, _gsound_med_butt_release);
    }
    return id;
}

static void setMaineDrawerOpen(bool open)
{
    gMaineDrawerOpen = open;
    auto faces = hudButtonArtwork<kHudDrawerWidth, kHudShortcutRow>(
        gMaineDrawerWindow, 0, 0, nullptr, gDrawerButtonArt, false, open);
    ::maine::hd_ui::buttons.insert_or_assign(gMaineDrawerButton, std::move(faces));
    _win_register_button_image(gMaineDrawerButton, gDrawerButtonArt[0].data(), gDrawerButtonArt[1].data(), nullptr, true);
    if (open) windowShow(gMaineShortcutsWindow);
    else windowHide(gMaineShortcutsWindow);
}

static void toggleMaineDrawer(int, int) { setMaineDrawerOpen(!gMaineDrawerOpen); }
static void closeMaineDrawer(int, int) { setMaineDrawerOpen(false); }

static void toggleMaineEquipmentOptions(int, int)
{
    gMaineEquipmentOptionsOpen = !gMaineEquipmentOptionsOpen;
    if (gMaineEquipmentOptionsOpen) windowShow(gMaineEquipmentControlsWindow);
    else windowHide(gMaineEquipmentControlsWindow);
}

static void closeMaineEquipmentOptions(int, int)
{
    gMaineEquipmentOptionsOpen = false;
    windowHide(gMaineEquipmentControlsWindow);
}

static void toggleMaineVitals(int, int)
{
    gMaineShowVitalValues = !gMaineShowVitalValues;
    maineHudRenderVitals(true);
}

int interfaceInit()
{
    if (gInterfaceBarWindow != -1) {
        return -1;
    }

    const auto rgb = [](int r, int g, int b) { return _colorTable[(r << 10) | (g << 5) | b]; };
    const int bottom = screenGetHeight() - kHudMargin;
    const int reserve = std::max(110, screenGetWidth() / 5);
    const int combatX = screenGetWidth() - reserve - kCombatStartWidth;
    const int equipmentWindowWidth = kEquipmentWidth + kEquipmentOptionsWidth;
    const int equipmentX = combatX - kHudGap - equipmentWindowWidth;
    const int equipmentY = bottom - kEquipmentHeight;
    const int controlsY = equipmentY - kHudGap - kEquipmentControlHeight;
    const int controlsWidth = 2 * kEquipmentControlWidth + kHudGap;
    const int contextWidth = kEndTurnWidth + kHudGap + kEndFightWidth;
    const int contextX = combatX + kCombatStartWidth - contextWidth;
    const int contextY = controlsY - kHudGap - kCombatActionHeight;
    constexpr int panelFlags = WINDOW_HIDDEN | WINDOW_DONT_MOVE_TOP;

    gMaineEquipmentOptionsOpen = false;
    gMaineShowVitalValues = false;
    gInterfaceBarWindow = windowCreate(equipmentX, equipmentY, equipmentWindowWidth, kEquipmentHeight, rgb(5, 4, 3), panelFlags);
    gMaineEquipmentControlsWindow = windowCreate(equipmentX, controlsY, controlsWidth, kEquipmentControlHeight, rgb(5, 4, 3), panelFlags);
    gMaineCombatStartWindow = windowCreate(combatX, equipmentY, kCombatStartWidth, kEquipmentHeight, rgb(5, 4, 3), panelFlags);
    gMaineCombatWindow = windowCreate(contextX, contextY, contextWidth, kCombatActionHeight, rgb(5, 4, 3), panelFlags);
    if (gInterfaceBarWindow == -1 || gMaineEquipmentControlsWindow == -1
        || gMaineCombatStartWindow == -1 || gMaineCombatWindow == -1) {
        return intface_fatal_error(-1);
    }

    const int minimapX = screenGetWidth() - kHudMapSize - kHudMargin;
    gMaineDrawerOpen = false;
    gMaineDrawerWindow = windowCreate(kHudMargin, kHudMargin,
        kHudDrawerWidth, kHudShortcutRow, rgb(3, 3, 2), WINDOW_HIDDEN);
    gMaineShortcutsWindow = windowCreate(kHudMargin, kHudMargin + kHudShortcutRow + kHudGap,
        kHudShortcutWidth, kHudDrawerRows * kHudShortcutRow, rgb(3, 3, 2), WINDOW_HIDDEN);
    if (gMaineDrawerWindow == -1 || gMaineShortcutsWindow == -1) {
        return intface_fatal_error(-1);
    }
    gMaineDrawerButton = maineHudButton<kHudDrawerWidth, kHudShortcutRow>(
        0, 0, nullptr, -1, gDrawerButtonArt, gMaineDrawerWindow);
    if (gMaineDrawerButton == -1) return intface_fatal_error(-1);
    buttonSetMouseCallbacks(gMaineDrawerButton, nullptr, nullptr, nullptr, toggleMaineDrawer);

    gMaineMinimapWindow = windowCreate(minimapX, kHudMargin,
        kHudMapSize, kHudMapHeight, rgb(8, 9, 6), WINDOW_HIDDEN);
    if (gMaineMinimapWindow == -1) {
        return intface_fatal_error(-1);
    }

    const int vitalsX = kHudMargin;
    const int vitalsY = bottom - kVitalsHeight;
    gMaineVitalsWindow = windowCreate(vitalsX, vitalsY, kVitalsWidth, kVitalsHeight, rgb(5, 4, 3),
        WINDOW_HIDDEN | WINDOW_DONT_MOVE_TOP);
    if (gMaineVitalsWindow == -1) {
        return intface_fatal_error(-1);
    }

    gMaineMinimapButton = buttonCreate(gMaineMinimapWindow, 0, 0, kHudMapSize, kHudMapSize,
        -1, -1, -1, KEY_TAB, nullptr, nullptr, nullptr, 0);
    if (gMaineMinimapButton == -1) {
        return intface_fatal_error(-1);
    }

    gMaineVitalsButton = buttonCreate(gMaineVitalsWindow, 0, 0, kVitalsWidth, kVitalsHeight,
        -1, -1, -1, -1, nullptr, nullptr, nullptr, 0);
    if (gMaineVitalsButton == -1) return intface_fatal_error(-1);
    buttonSetMouseCallbacks(gMaineVitalsButton, nullptr, nullptr, nullptr, toggleMaineVitals);

    const auto shortcut = [&](int row, const char* label, int key,
                              HudButtonArt<kHudShortcutWidth, kHudShortcutRow>& art) {
        const int id = maineHudButton<kHudShortcutWidth, kHudShortcutRow>(0, row * kHudShortcutRow,
            label, key, art, gMaineShortcutsWindow, false, BUTTON_FLAG_0x40);
        if (id != -1) buttonSetMouseCallbacks(id, nullptr, nullptr, nullptr, closeMaineDrawer);
        return id;
    };
    gCharacterButton = shortcut(0, "Stats", KEY_LOWERCASE_C, gQuickActionArt[0]);
    gPipboyButton = shortcut(1, "Journal", KEY_LOWERCASE_P, gQuickActionArt[1]);
    gInventoryButton = shortcut(2, "Backpack", KEY_LOWERCASE_I, gQuickActionArt[2]);
    gSkilldexButton = shortcut(3, "Skills", KEY_LOWERCASE_S, gSkilldexButtonArt);
    gOptionsButton = shortcut(4, "Settings", KEY_LOWERCASE_O, gOptionsButtonArt);
    if (gCharacterButton == -1 || gPipboyButton == -1 || gInventoryButton == -1
        || gSkilldexButton == -1 || gOptionsButton == -1) return intface_fatal_error(-1);

    gSingleAttackButton = buttonCreate(gInterfaceBarWindow, 0, 0, kEquipmentWidth, kEquipmentHeight,
        -1, -1, -1, -20, gEquipmentArt[0].data(), gEquipmentArt[1].data(), nullptr, 0);
    if (gSingleAttackButton == -1) {
        return intface_fatal_error(-1);
    }

    _win_register_button_disable(gSingleAttackButton, gEquipmentArt[2].data(), gEquipmentArt[2].data(), nullptr);
    buttonSetRightMouseCallbacks(gSingleAttackButton, -1, KEY_LOWERCASE_N, nullptr, nullptr);
    buttonSetCallbacks(gSingleAttackButton, _gsound_lrg_butt_press, _gsound_lrg_butt_release);

    gMaineEquipmentOptionsButton = maineHudButton<kEquipmentOptionsWidth, kEquipmentHeight>(
        kEquipmentWidth, 0, "...", -1, gEquipmentOptionsArt, gInterfaceBarWindow);
    if (gMaineEquipmentOptionsButton == -1) return intface_fatal_error(-1);
    buttonSetMouseCallbacks(gMaineEquipmentOptionsButton, nullptr, nullptr, nullptr, toggleMaineEquipmentOptions);
    gChangeHandsButton = maineHudButton<kEquipmentControlWidth, kEquipmentControlHeight>(0, 0, "Swap", KEY_LOWERCASE_B, gChangeHandsButtonArt, gMaineEquipmentControlsWindow, false, BUTTON_FLAG_0x40);
    gMaineItemModeButton = maineHudButton<kEquipmentControlWidth, kEquipmentControlHeight>(kEquipmentControlWidth + kHudGap, 0, "Mode", KEY_LOWERCASE_N, gItemModeArt, gMaineEquipmentControlsWindow, false, BUTTON_FLAG_0x40);
    gMaineCombatStartButton = maineHudButton<kCombatStartWidth, kEquipmentHeight>(0, 0, "Combat", KEY_LOWERCASE_A, gCombatStartArt, gMaineCombatStartWindow, true);
    gEndTurnButton = maineHudButton<kEndTurnWidth, kCombatActionHeight>(0, 0, "End turn", KEY_SPACE, gEndTurnButtonArt, gMaineCombatWindow, true);
    gEndCombatButton = maineHudButton<kEndFightWidth, kCombatActionHeight>(kEndTurnWidth + kHudGap, 0, "End fight", KEY_RETURN, gEndCombatButtonArt, gMaineCombatWindow);
    if (gChangeHandsButton == -1 || gMaineItemModeButton == -1 || gMaineCombatStartButton == -1
        || gEndTurnButton == -1 || gEndCombatButton == -1) {
        return intface_fatal_error(-1);
    }
    buttonSetMouseCallbacks(gChangeHandsButton, nullptr, nullptr, nullptr, closeMaineEquipmentOptions);
    buttonSetMouseCallbacks(gMaineItemModeButton, nullptr, nullptr, nullptr, closeMaineEquipmentOptions);
    buttonDisable(gEndTurnButton);
    buttonDisable(gEndCombatButton);

    if (indicatorBarInit() == -1) {
        // NOTE: Uninline.
        return intface_fatal_error(-1);
    }

    gInterfaceCurrentHand = HAND_LEFT;

    // NOTE: Uninline.
    intface_init_items();

    const int logX = vitalsX + kVitalsWidth + kHudGap;
    if (displayMonitorInit(logX, equipmentX - logX - kHudGap, bottom) == -1) return intface_fatal_error(-1);
    tickersAdd(maineHudRefreshMap);

    gInterfaceBarEnabled = true;
    gInterfaceBarHidden = true;

    return 0;
}

// 0x45E3D0
void interfaceReset()
{
    interfaceBarEnable();

    // NOTE: Uninline.
    interfaceBarHide();
    interfaceBarEndButtonsHide(false);

    indicatorBarRefresh();
    displayMonitorReset();

    // NOTE: Uninline a seemingly inlined routine.
    indicatorBarReset();

    gInterfaceCurrentHand = 0;
}

// 0x45E440
void interfaceFree()
{
    for (int* window : { &gMaineEquipmentControlsWindow, &gMaineCombatStartWindow, &gMaineCombatWindow }) {
        if (*window != -1) {
            windowDestroy(*window);
            *window = -1;
        }
    }
    gChangeHandsButton = gMaineItemModeButton = gMaineCombatStartButton = -1;
    gEndTurnButton = gEndCombatButton = -1;
    gInterfaceBarEndButtonsIsVisible = gMainePlayerTurn = false;

    if (gInterfaceBarWindow != -1) {

        tickersRemove(maineHudRefreshMap);
        maineHudClearCompanions();
        displayMonitorExit();

        if (gSingleAttackButton != -1) {
            buttonDestroy(gSingleAttackButton);
            gSingleAttackButton = -1;
        }


        if (gCharacterButton != -1) {
            buttonDestroy(gCharacterButton);
            gCharacterButton = -1;
        }


        if (gPipboyButton != -1) {
            buttonDestroy(gPipboyButton);
            gPipboyButton = -1;
        }




        if (gSkilldexButton != -1) {
            buttonDestroy(gSkilldexButton);
            gSkilldexButton = -1;
        }


        if (gOptionsButton != -1) {
            buttonDestroy(gOptionsButton);
            gOptionsButton = -1;
        }


        if (gInventoryButton != -1) {
            buttonDestroy(gInventoryButton);
            gInventoryButton = -1;
        }


        if (gMaineMinimapWindow != -1) {
            windowDestroy(gMaineMinimapWindow);
            gMaineMinimapWindow = -1;
            gMinimapArtworkCurrent = false;
            gMaineMinimapButton = -1;
        }

        if (gMaineVitalsWindow != -1) {
            windowDestroy(gMaineVitalsWindow);
            gMaineVitalsWindow = -1;
            gMaineVitalsButton = -1;
        }

        if (gMaineDrawerWindow != -1) {
            windowDestroy(gMaineDrawerWindow);
            gMaineDrawerWindow = -1;
            gMaineDrawerButton = -1;
        }
        if (gMaineShortcutsWindow != -1) {
            windowDestroy(gMaineShortcutsWindow);
            gMaineShortcutsWindow = -1;
        }

        if (gInterfaceBarWindow != -1) {
            windowDestroy(gInterfaceBarWindow);
            gInterfaceBarWindow = -1;
            gMaineEquipmentOptionsButton = -1;
        }
    }


    interfaceBarFree();
}

// 0x45E860
int interfaceLoad(File* stream)
{
    if (gInterfaceBarWindow == -1) {
        if (interfaceInit() == -1) {
            return -1;
        }
    }

    bool interfaceBarEnabled;
    if (fileReadBool(stream, &interfaceBarEnabled) == -1) return -1;

    bool interfaceBarHidden;
    if (fileReadBool(stream, &interfaceBarHidden) == -1) return -1;

    int interfaceCurrentHand;
    if (fileReadInt32(stream, &interfaceCurrentHand) == -1) return -1;

    bool interfaceBarEndButtonsIsVisible;
    if (fileReadBool(stream, &interfaceBarEndButtonsIsVisible) == -1) return -1;

    if (!gInterfaceBarEnabled) {
        interfaceBarEnable();
    }

    if (interfaceBarHidden) {
        // NOTE: Uninline.
        interfaceBarHide();
    } else {
        interfaceBarShow();
    }

    interfaceRenderHitPoints(false);
    interfaceRenderArmorClass(false);

    gInterfaceCurrentHand = interfaceCurrentHand;

    interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);

    if (interfaceBarEndButtonsIsVisible != gInterfaceBarEndButtonsIsVisible) {
        if (interfaceBarEndButtonsIsVisible) {
            interfaceBarEndButtonsShow(false);
        } else {
            interfaceBarEndButtonsHide(false);
        }
    }

    if (!interfaceBarEnabled) {
        interfaceBarDisable();
    }

    indicatorBarRefresh();

    windowRefresh(gInterfaceBarWindow);

    return 0;
}

// 0x45E988
int interfaceSave(File* stream)
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    if (fileWriteBool(stream, gInterfaceBarEnabled) == -1) return -1;
    if (fileWriteBool(stream, gInterfaceBarHidden) == -1) return -1;
    if (fileWriteInt32(stream, gInterfaceCurrentHand) == -1) return -1;
    if (fileWriteBool(stream, gInterfaceBarEndButtonsIsVisible) == -1) return -1;

    return 0;
}

// NOTE: Inlined.
//
// 0x45E9E0
void interfaceBarHide()
{
    if (gInterfaceBarWindow != -1) {
        if (!gInterfaceBarHidden) {
            windowHide(gInterfaceBarWindow);
            windowHide(gMaineEquipmentControlsWindow);
            windowHide(gMaineCombatStartWindow);
            windowHide(gMaineCombatWindow);
            displayMonitorHide();
            if (gMaineVitalsWindow != -1) windowHide(gMaineVitalsWindow);
            maineHudClearCompanions();
            if (gMaineDrawerWindow != -1) windowHide(gMaineDrawerWindow);
            if (gMaineShortcutsWindow != -1) {
                windowHide(gMaineShortcutsWindow);
            }
            if (gMaineMinimapWindow != -1) {
                windowHide(gMaineMinimapWindow);
            }
            gInterfaceBarHidden = true;
        }
    }

    indicatorBarRefresh();
}

// 0x45EA10
void interfaceBarShow()
{
    if (gInterfaceBarWindow != -1) {
        if (gInterfaceBarHidden) {
            interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);
            interfaceRenderHitPoints(false);
            interfaceRenderArmorClass(false);
            windowShow(gInterfaceBarWindow);
            if (gMaineEquipmentOptionsOpen) windowShow(gMaineEquipmentControlsWindow);
            windowShow(gInterfaceBarEndButtonsIsVisible ? gMaineCombatWindow : gMaineCombatStartWindow);
            displayMonitorShow();
            if (gMaineVitalsWindow != -1) windowShow(gMaineVitalsWindow);
            if (gMaineDrawerWindow != -1) windowShow(gMaineDrawerWindow);
            if (gMaineDrawerOpen && gMaineShortcutsWindow != -1) {
                windowShow(gMaineShortcutsWindow);
            }
            if (gMaineMinimapWindow != -1) {
                windowShow(gMaineMinimapWindow);
            }
            gInterfaceBarHidden = false;
            maineHudRefreshMap();
        }
    }

    indicatorBarRefresh();
}

// 0x45EA64
void interfaceBarEnable()
{
    if (!gInterfaceBarEnabled) {
        buttonEnable(gInventoryButton);
        buttonEnable(gOptionsButton);
        buttonEnable(gSkilldexButton);
        buttonEnable(gMaineDrawerButton);
        buttonEnable(gMaineVitalsButton);
        buttonEnable(gMaineEquipmentOptionsButton);
        buttonEnable(gMaineMinimapButton);
        buttonEnable(gPipboyButton);
        buttonEnable(gCharacterButton);

        if (gInterfaceItemStates[gInterfaceCurrentHand].isDisabled == 0) {
            buttonEnable(gSingleAttackButton);
        }

        buttonEnable(gChangeHandsButton);
        buttonEnable(gMaineItemModeButton);
        buttonEnable(gMaineCombatStartButton);
        if (gMainePlayerTurn) {
            buttonEnable(gEndTurnButton);
            buttonEnable(gEndCombatButton);
        }
        displayMonitorEnable();

        gInterfaceBarEnabled = true;
    }
}

// 0x45EAFC
void interfaceBarDisable()
{
    if (gInterfaceBarEnabled) {
        displayMonitorDisable();
        buttonDisable(gInventoryButton);
        buttonDisable(gOptionsButton);
        buttonDisable(gSkilldexButton);
        buttonDisable(gMaineDrawerButton);
        buttonDisable(gMaineVitalsButton);
        buttonDisable(gMaineEquipmentOptionsButton);
        buttonDisable(gMaineMinimapButton);
        buttonDisable(gPipboyButton);
        buttonDisable(gCharacterButton);
        if (gInterfaceItemStates[gInterfaceCurrentHand].isDisabled == 0) {
            buttonDisable(gSingleAttackButton);
        }
        buttonDisable(gChangeHandsButton);
        buttonDisable(gMaineItemModeButton);
        buttonDisable(gMaineCombatStartButton);
        buttonDisable(gEndTurnButton);
        buttonDisable(gEndCombatButton);
        gInterfaceBarEnabled = false;
    }
}

// 0x45EB90
bool interfaceBarEnabled()
{
    return gInterfaceBarEnabled;
}

// 0x45EB98
void interfaceBarRefresh()
{
    if (gInterfaceBarWindow != -1) {
        interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);
        interfaceRenderHitPoints(false);
        interfaceRenderArmorClass(false);
        indicatorBarRefresh();
        windowRefresh(gInterfaceBarWindow);
    }
    indicatorBarRefresh();
}

// Render hit points.
//
// 0x45EBD8
void interfaceRenderHitPoints(bool /*animate*/)
{
    maineHudRenderVitals(true);
}

void interfaceRenderArmorClass(bool /*animate*/)
{
    maineHudRenderVitals(false);
}

// 0x45EE0C
void interfaceRenderActionPoints(int /*actionPointsLeft*/, int /*bonusActionPoints*/)
{
    // The floating vitals card replaces the classic row of colored AP lamps.
    maineHudRenderVitals(true);
}

// 0x45EF6C
int interfaceGetCurrentHitMode(int* hitMode, bool* aiming)
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    *aiming = false;

    switch (gInterfaceItemStates[gInterfaceCurrentHand].action) {
    case INTERFACE_ITEM_ACTION_PRIMARY_AIMING:
        *aiming = true;
        // FALLTHROUGH
    case INTERFACE_ITEM_ACTION_PRIMARY:
        *hitMode = gInterfaceItemStates[gInterfaceCurrentHand].primaryHitMode;
        return 0;
    case INTERFACE_ITEM_ACTION_SECONDARY_AIMING:
        *aiming = true;
        // FALLTHROUGH
    case INTERFACE_ITEM_ACTION_SECONDARY:
        *hitMode = gInterfaceItemStates[gInterfaceCurrentHand].secondaryHitMode;
        return 0;
    }

    return -1;
}

// 0x45EFEC
int interfaceUpdateItems(bool animated, int leftItemAction, int rightItemAction)
{
    if (isoIsDisabled()) {
        animated = false;
    }

    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    Object* oldCurrentItem = gInterfaceItemStates[gInterfaceCurrentHand].item;

    InterfaceItemState* leftItemState = &(gInterfaceItemStates[HAND_LEFT]);
    Object* item1 = critterGetItem1(gDude);
    if (item1 == leftItemState->item && leftItemState->item != nullptr) {
        if (leftItemState->item != nullptr) {
            leftItemState->isDisabled = dudeIsWeaponDisabled(item1);
            leftItemState->itemFid = itemGetInventoryFid(item1);
        }
    } else {
        Object* oldItem = leftItemState->item;
        int oldAction = leftItemState->action;

        leftItemState->item = item1;

        if (item1 != nullptr) {
            leftItemState->isDisabled = dudeIsWeaponDisabled(item1);
            leftItemState->primaryHitMode = HIT_MODE_LEFT_WEAPON_PRIMARY;
            leftItemState->secondaryHitMode = HIT_MODE_LEFT_WEAPON_SECONDARY;
            leftItemState->isWeapon = itemGetType(item1) == ITEM_TYPE_WEAPON;

            if (leftItemAction == INTERFACE_ITEM_ACTION_DEFAULT) {
                if (leftItemState->isWeapon != 0) {
                    leftItemState->action = INTERFACE_ITEM_ACTION_PRIMARY;
                } else {
                    leftItemState->action = INTERFACE_ITEM_ACTION_USE;
                }
            } else {
                leftItemState->action = leftItemAction;
            }

            leftItemState->itemFid = itemGetInventoryFid(item1);
        } else {
            leftItemState->isDisabled = 0;
            leftItemState->isWeapon = 1;
            leftItemState->action = INTERFACE_ITEM_ACTION_PRIMARY;
            leftItemState->itemFid = -1;

            // SFALL
            leftItemState->primaryHitMode = unarmedGetPunchHitMode(false);
            leftItemState->secondaryHitMode = unarmedGetPunchHitMode(true);

            // SFALL: Keep selected attack mode.
            // CE: Implementation is different.
            if (oldItem == nullptr) {
                leftItemState->action = oldAction;
            }
        }
    }

    InterfaceItemState* rightItemState = &(gInterfaceItemStates[HAND_RIGHT]);

    Object* item2 = critterGetItem2(gDude);
    if (item2 == rightItemState->item && rightItemState->item != nullptr) {
        if (rightItemState->item != nullptr) {
            rightItemState->isDisabled = dudeIsWeaponDisabled(rightItemState->item);
            rightItemState->itemFid = itemGetInventoryFid(rightItemState->item);
        }
    } else {
        Object* oldItem = rightItemState->item;
        int oldAction = rightItemState->action;

        rightItemState->item = item2;

        if (item2 != nullptr) {
            rightItemState->isDisabled = dudeIsWeaponDisabled(item2);
            rightItemState->primaryHitMode = HIT_MODE_RIGHT_WEAPON_PRIMARY;
            rightItemState->secondaryHitMode = HIT_MODE_RIGHT_WEAPON_SECONDARY;
            rightItemState->isWeapon = itemGetType(item2) == ITEM_TYPE_WEAPON;

            if (rightItemAction == INTERFACE_ITEM_ACTION_DEFAULT) {
                if (rightItemState->isWeapon != 0) {
                    rightItemState->action = INTERFACE_ITEM_ACTION_PRIMARY;
                } else {
                    rightItemState->action = INTERFACE_ITEM_ACTION_USE;
                }
            } else {
                rightItemState->action = rightItemAction;
            }
            rightItemState->itemFid = itemGetInventoryFid(item2);
        } else {
            rightItemState->isDisabled = 0;
            rightItemState->isWeapon = 1;
            rightItemState->action = INTERFACE_ITEM_ACTION_PRIMARY;
            rightItemState->itemFid = -1;

            // SFALL
            rightItemState->primaryHitMode = unarmedGetKickHitMode(false);
            rightItemState->secondaryHitMode = unarmedGetKickHitMode(true);

            // SFALL: Keep selected attack mode.
            // CE: Implementation is different.
            if (oldItem == nullptr) {
                rightItemState->action = oldAction;
            }
        }
    }

    if (animated) {
        Object* newCurrentItem = gInterfaceItemStates[gInterfaceCurrentHand].item;
        if (newCurrentItem != oldCurrentItem) {
            int animationCode = 0;
            if (newCurrentItem != nullptr) {
                if (itemGetType(newCurrentItem) == ITEM_TYPE_WEAPON) {
                    animationCode = weaponGetAnimationCode(newCurrentItem);
                }
            }

            interfaceBarSwapHandsAnimatePutAwayTakeOutSequence((gDude->fid & 0xF000) >> 12, animationCode);

            return 0;
        }
    }

    interfaceBarRefreshMainAction();

    return 0;
}

// 0x45F404
int interfaceBarSwapHands(bool animated)
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    gInterfaceCurrentHand = 1 - gInterfaceCurrentHand;

    if (animated) {
        Object* item = gInterfaceItemStates[gInterfaceCurrentHand].item;
        int animationCode = 0;
        if (item != nullptr) {
            if (itemGetType(item) == ITEM_TYPE_WEAPON) {
                animationCode = weaponGetAnimationCode(item);
            }
        }

        interfaceBarSwapHandsAnimatePutAwayTakeOutSequence((gDude->fid & 0xF000) >> 12, animationCode);
    } else {
        interfaceBarRefreshMainAction();
    }

    int mode = gameMouseGetMode();
    if (mode == GAME_MOUSE_MODE_CROSSHAIR || mode == GAME_MOUSE_MODE_USE_CROSSHAIR) {
        gameMouseSetMode(GAME_MOUSE_MODE_MOVE);
    }

    return 0;
}

// 0x45F4B4
int interfaceGetItemActions(int* leftItemAction, int* rightItemAction)
{
    *leftItemAction = gInterfaceItemStates[HAND_LEFT].action;
    *rightItemAction = gInterfaceItemStates[HAND_RIGHT].action;
    return 0;
}

// 0x45F4E0
int interfaceCycleItemAction()
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    InterfaceItemState* itemState = &(gInterfaceItemStates[gInterfaceCurrentHand]);

    int oldAction = itemState->action;
    if (itemState->isWeapon != 0) {
        bool done = false;
        while (!done) {
            itemState->action++;
            switch (itemState->action) {
            case INTERFACE_ITEM_ACTION_PRIMARY:
                done = true;
                break;
            case INTERFACE_ITEM_ACTION_PRIMARY_AIMING:
                if (critterCanAim(gDude, itemState->primaryHitMode)) {
                    done = true;
                }
                break;
            case INTERFACE_ITEM_ACTION_SECONDARY:
                if (itemState->secondaryHitMode != HIT_MODE_PUNCH
                    && itemState->secondaryHitMode != HIT_MODE_KICK
                    && weaponGetAttackTypeForHitMode(itemState->item, itemState->secondaryHitMode) != ATTACK_TYPE_NONE) {
                    done = true;
                }
                break;
            case INTERFACE_ITEM_ACTION_SECONDARY_AIMING:
                if (itemState->secondaryHitMode != HIT_MODE_PUNCH
                    && itemState->secondaryHitMode != HIT_MODE_KICK
                    && weaponGetAttackTypeForHitMode(itemState->item, itemState->secondaryHitMode) != ATTACK_TYPE_NONE
                    && critterCanAim(gDude, itemState->secondaryHitMode)) {
                    done = true;
                }
                break;
            case INTERFACE_ITEM_ACTION_RELOAD:
                if (ammoGetCapacity(itemState->item) != ammoGetQuantity(itemState->item)) {
                    done = true;
                }
                break;
            case INTERFACE_ITEM_ACTION_COUNT:
                itemState->action = INTERFACE_ITEM_ACTION_USE;
                break;
            }
        }
    }

    if (oldAction != itemState->action) {
        interfaceBarRefreshMainAction();
    }

    return 0;
}

// 0x45F5EC
void _intface_use_item()
{
    if (gInterfaceBarWindow == -1) {
        return;
    }

    InterfaceItemState* ptr = &(gInterfaceItemStates[gInterfaceCurrentHand]);

    if (ptr->isWeapon != 0) {
        if (ptr->action == INTERFACE_ITEM_ACTION_RELOAD) {
            if (isInCombat()) {
                int hitMode = gInterfaceCurrentHand == HAND_LEFT
                    ? HIT_MODE_LEFT_WEAPON_RELOAD
                    : HIT_MODE_RIGHT_WEAPON_RELOAD;

                int actionPointsRequired = itemGetActionPointCost(gDude, hitMode, false);
                if (actionPointsRequired <= gDude->data.critter.combat.ap) {
                    if (_intface_item_reload() == 0) {
                        if (actionPointsRequired > gDude->data.critter.combat.ap) {
                            gDude->data.critter.combat.ap = 0;
                        } else {
                            gDude->data.critter.combat.ap -= actionPointsRequired;
                        }
                        interfaceRenderActionPoints(gDude->data.critter.combat.ap, _combat_free_move);
                    }
                }
            } else {
                _intface_item_reload();
            }
        } else {
            gameMouseSetCursor(MOUSE_CURSOR_CROSSHAIR);
            gameMouseSetMode(GAME_MOUSE_MODE_CROSSHAIR);
            if (!isInCombat()) {
                _combat(nullptr);
            }
        }
    } else if (_proto_action_can_use_on(ptr->item->pid)) {
        gameMouseSetCursor(MOUSE_CURSOR_USE_CROSSHAIR);
        gameMouseSetMode(GAME_MOUSE_MODE_USE_CROSSHAIR);
    } else if (_obj_action_can_use(ptr->item)) {
        if (isInCombat()) {
            int actionPointsRequired = itemGetActionPointCost(gDude, ptr->secondaryHitMode, false);
            if (actionPointsRequired <= gDude->data.critter.combat.ap) {
                _obj_use_item(gDude, ptr->item);
                interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);
                if (actionPointsRequired > gDude->data.critter.combat.ap) {
                    gDude->data.critter.combat.ap = 0;
                } else {
                    gDude->data.critter.combat.ap -= actionPointsRequired;
                }

                interfaceRenderActionPoints(gDude->data.critter.combat.ap, _combat_free_move);
            }
        } else {
            _obj_use_item(gDude, ptr->item);
            interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);
        }
    }
}

// 0x45F7FC
int interfaceGetCurrentHand()
{
    return gInterfaceCurrentHand;
}

// 0x45F804
int interfaceGetActiveItem(Object** itemPtr)
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    *itemPtr = gInterfaceItemStates[gInterfaceCurrentHand].item;

    return 0;
}

// 0x45F838
int interfaceRefreshEquipment()
{
    return interfaceBarRefreshMainAction();
}

void interfaceBarEndButtonsShow(bool animated)
{
    if (gInterfaceBarWindow == -1 || gInterfaceBarEndButtonsIsVisible) {
        return;
    }
    gInterfaceBarEndButtonsIsVisible = true;
    interfaceBarEndButtonsRenderRedLights();
    if (!gInterfaceBarHidden) {
        windowHide(gMaineCombatStartWindow);
        windowShow(gMaineCombatWindow);
    }
    if (animated) {
        soundPlayFile("iciboxx1");
    }
}

void interfaceBarEndButtonsHide(bool animated)
{
    if (!gInterfaceBarEndButtonsIsVisible) {
        return;
    }
    gInterfaceBarEndButtonsIsVisible = false;
    gMainePlayerTurn = false;
    buttonDisable(gEndTurnButton);
    buttonDisable(gEndCombatButton);
    if (!gInterfaceBarHidden) {
        windowHide(gMaineCombatWindow);
        windowShow(gMaineCombatStartWindow);
    }
    if (animated) {
        soundPlayFile("icibcxx1");
    }
}

void interfaceBarEndButtonsRenderGreenLights()
{
    if (gInterfaceBarEndButtonsIsVisible) {
        gMainePlayerTurn = true;
        if (gInterfaceBarEnabled) {
            buttonEnable(gEndTurnButton);
            buttonEnable(gEndCombatButton);
        }
        soundPlayFile("icombat2");
    }
}

void interfaceBarEndButtonsRenderRedLights()
{
    if (gInterfaceBarEndButtonsIsVisible) {
        gMainePlayerTurn = false;
        buttonDisable(gEndTurnButton);
        buttonDisable(gEndCombatButton);
        soundPlayFile("icombat1");
    }
}

// NOTE: Inlined.
//
// 0x45FD2C
static int intface_init_items()
{
    // FIXME: For unknown reason these values initialized with -1. It's never
    // checked for -1, so I have no explanation for this.
    gInterfaceItemStates[HAND_LEFT].item = (Object*)-1;
    gInterfaceItemStates[HAND_RIGHT].item = (Object*)-1;

    return 0;
}

// 0x45FD88
static const char* maineAttackName(int mode)
{
    switch (mode) {
    case HIT_MODE_STRONG_PUNCH: return "Strong punch";
    case HIT_MODE_HAMMER_PUNCH: return "Hammer punch";
    case HIT_MODE_HAYMAKER: return "Lightning punch";
    case HIT_MODE_JAB: return "Chop punch";
    case HIT_MODE_PALM_STRIKE: return "Dragon punch";
    case HIT_MODE_PIERCING_STRIKE: return "Force punch";
    case HIT_MODE_STRONG_KICK: return "Strong kick";
    case HIT_MODE_SNAP_KICK: return "Snap kick";
    case HIT_MODE_POWER_KICK: return "Roundhouse";
    case HIT_MODE_HIP_KICK: return "Hip kick";
    case HIT_MODE_HOOK_KICK: return "Jump kick";
    case HIT_MODE_PIERCING_KICK: return "Death blossom";
    }

    switch (critterGetAnimationForHitMode(gDude, mode)) {
    case ANIM_THROW_PUNCH: return "Punch";
    case ANIM_KICK_LEG: return "Kick";
    case ANIM_THROW_ANIM: return "Throw";
    case ANIM_THRUST_ANIM: return "Thrust";
    case ANIM_SWING_ANIM: return "Swing";
    case ANIM_FIRE_SINGLE: return "Single";
    case ANIM_FIRE_BURST:
    case ANIM_FIRE_CONTINUOUS: return "Burst";
    default: return "Attack";
    }
}

// Draw the active item's actual inventory FRM with a soft offset shadow
// into the HD face, preserving transparent pixels around the silhouette.
static void paintMaineEquipmentIcon(std::vector<uint8_t>& face, const FrmImage& image, int state)
{
    const int sourceWidth = image.getWidth();
    const int sourceHeight = image.getHeight();
    if (sourceWidth <= 0 || sourceHeight <= 0) return;
    constexpr int previewWidth = 244;
    constexpr int previewHeight = 75;
    const float scale = std::min(float(previewWidth) / sourceWidth, float(previewHeight) / sourceHeight);
    const int width = std::max(1, int(sourceWidth * scale));
    const int height = std::max(1, int(sourceHeight * scale));
    constexpr int pitch = kEquipmentWidth * 2;
    const int left = (pitch - width) / 2;
    const int top = 13 + (previewHeight - height) / 2 + (state == 1 ? 3 : 0);
    const auto* indexed = image.getData();
    for (int y = 0; y < height; ++y) {
        for (int x = 0; x < width; ++x) {
            if (indexed[(y * sourceHeight / height) * sourceWidth + x * sourceWidth / width] == 0) continue;
            auto* pixel = face.data() + (size_t(top + y + 5) * pitch + left + x + 3) * 4;
            maine::hudBlend(pixel, {11, 8, 5}, 165);
        }
    }
    for (int y = 0; y < height; ++y) {
        for (int x = 0; x < width; ++x) {
            const int sx = x * sourceWidth / width;
            const int sy = y * sourceHeight / height;
            const int index = indexed[sy * sourceWidth + sx];
            if (index == 0) continue;
            const auto* source = _cmap + index * 3;
            maine::HudColor color{};
            for (int k = 0; k < 3; ++k) {
                const int light = (state == 2 ? 229 : 302) - y * 26 / height;
                color[k] = uint8_t(std::min(255, int(source[k]) * light / 64 + (k == 0 ? 5 : 1)));
            }
            auto* pixel = face.data() + (size_t(top + y) * pitch + left + x) * 4;
            maine::hudBlend(pixel, color, 255);
        }
    }
}

static int interfaceBarRefreshMainAction()
{
    if (gInterfaceBarWindow == -1 || gDude == nullptr) {
        return -1;
    }

    const auto& equipped = gInterfaceItemStates[gInterfaceCurrentHand];
    const char* action = "Equipped";
    int actionPoints = -1;
    int capacity = 0;
    int quantity = 0;
    bool aimed = false;

    if (equipped.isWeapon) {
        if (equipped.item != nullptr) {
            capacity = ammoGetCapacity(equipped.item);
            if (capacity > 0) {
                quantity = ammoGetQuantity(equipped.item);
            }
        }

        if (equipped.action == INTERFACE_ITEM_ACTION_RELOAD) {
            action = "Reload";
            const int mode = gInterfaceCurrentHand == HAND_LEFT ? HIT_MODE_LEFT_WEAPON_RELOAD : HIT_MODE_RIGHT_WEAPON_RELOAD;
            actionPoints = itemGetActionPointCost(gDude, mode, false);
        } else {
            int mode;
            if (interfaceGetCurrentHitMode(&mode, &aimed) == 0) {
                action = maineAttackName(mode);
                actionPoints = weaponGetActionPointCost(gDude, mode, aimed);
            }
        }
    } else if (equipped.item != nullptr) {
        if (_proto_action_can_use_on(equipped.item->pid)) {
            action = "Use on";
            actionPoints = itemGetActionPointCost(gDude, equipped.primaryHitMode, false);
        } else if (_obj_action_can_use(equipped.item)) {
            action = "Use";
            actionPoints = itemGetActionPointCost(gDude, equipped.primaryHitMode, false);
        }
        if (itemGetType(equipped.item) == ITEM_TYPE_MISC) {
            capacity = miscItemGetMaxCharges(equipped.item);
            if (capacity > 0) {
                quantity = miscItemGetCharges(equipped.item);
            }
        }
    }

    FrmImage itemArt;
    const bool hasIcon = equipped.itemFid != -1 && itemArt.lock(equipped.itemFid);
    ::maine::hd_ui::ButtonArtwork faces;
    faces.owner = gInterfaceBarWindow;
    faces.width = kEquipmentWidth;
    faces.height = kEquipmentHeight;
    for (int state = 0; state < 3; ++state) {
        auto rgba = maine::hudControlFace(kEquipmentWidth, kEquipmentHeight, state);
        if (hasIcon) paintMaineEquipmentIcon(rgba, itemArt, state);

        char ammo[32] = {};
        if (capacity > 0) snprintf(ammo, sizeof(ammo), "%d/%d", quantity, capacity);
        char description[64];
        if (actionPoints >= 0 && hasIcon) {
            snprintf(description, sizeof(description), "%s%s  %d AP", action, aimed ? "*" : "", actionPoints);
        } else {
            snprintf(description, sizeof(description), "%s", action);
        }
        std::string_view caption(description);
        const int ammoX = 2 * kEquipmentWidth - 13 - maine::hudTextWidth(ammo);
        while (maine::hudTextWidth(caption) > ammoX - 24) caption.remove_suffix(1);
        maine::hudControlLabel(rgba, kEquipmentWidth, kEquipmentHeight, state,
            caption, hasIcon ? 13 : -1, hasIcon ? 91 : 34);
        if (*ammo) maine::hudControlLabel(rgba, kEquipmentWidth, kEquipmentHeight, state, ammo, ammoX, 91);
        if (!hasIcon && actionPoints >= 0) {
            char ap[32];
            snprintf(ap, sizeof(ap), aimed ? "%d AP / aimed" : "%d AP", actionPoints);
            maine::hudControlLabel(rgba, kEquipmentWidth, kEquipmentHeight, state, ap, -1, 67);
        }

        maine::hudCapture(rgba, kEquipmentWidth, kEquipmentHeight, gEquipmentArt[state].data(), faces.states[state]);
    }
    ::maine::hd_ui::buttons.insert_or_assign(gSingleAttackButton, std::move(faces));

    if (equipped.isDisabled || !gInterfaceBarEnabled) {
        buttonDisable(gSingleAttackButton);
    } else {
        buttonEnable(gSingleAttackButton);
    }
    windowRefresh(gInterfaceBarWindow);
    return 0;
}

// 0x460658
static int _intface_redraw_items_callback(Object* a1, Object* a2)
{
    interfaceBarRefreshMainAction();
    return 0;
}

// 0x460660
static int _intface_change_fid_callback(Object* a1, Object* a2)
{
    gInterfaceBarSwapHandsInProgress = false;
    return 0;
}

// 0x46066C
static void interfaceBarSwapHandsAnimatePutAwayTakeOutSequence(int previousWeaponAnimationCode, int weaponAnimationCode)
{
    gInterfaceBarSwapHandsInProgress = true;

    reg_anim_clear(gDude);
    reg_anim_begin(ANIMATION_REQUEST_RESERVED);
    animationRegisterSetLightDistance(gDude, 4, 0);

    if (previousWeaponAnimationCode != 0) {
        const char* sfx = sfxBuildCharName(gDude, ANIM_PUT_AWAY, CHARACTER_SOUND_EFFECT_UNUSED);
        animationRegisterPlaySoundEffect(gDude, sfx, 0);
        animationRegisterAnimate(gDude, ANIM_PUT_AWAY, 0);
    }

    // TODO: Get rid of cast.
    animationRegisterCallbackForced(nullptr, nullptr, (AnimationCallback*)_intface_redraw_items_callback, -1);

    Object* item = gInterfaceItemStates[gInterfaceCurrentHand].item;
    if (item != nullptr && item->lightDistance > 4) {
        animationRegisterSetLightDistance(gDude, item->lightDistance, 0);
    }

    if (weaponAnimationCode != 0) {
        animationRegisterTakeOutWeapon(gDude, weaponAnimationCode, -1);
    } else {
        int fid = buildFid(OBJ_TYPE_CRITTER, gDude->fid & 0xFFF, ANIM_STAND, 0, gDude->rotation + 1);
        animationRegisterSetFid(gDude, fid, -1);
    }

    // TODO: Get rid of cast.
    animationRegisterCallbackForced(nullptr, nullptr, (AnimationCallback*)_intface_change_fid_callback, -1);

    if (reg_anim_end() == -1) {
        return;
    }

    bool interfaceBarWasEnabled = gInterfaceBarEnabled;

    interfaceBarDisable();
    _gmouse_disable(0);

    gameMouseSetCursor(MOUSE_CURSOR_WAIT_WATCH);

    while (gInterfaceBarSwapHandsInProgress) {
        sharedFpsLimiter.mark();

        if (_game_user_wants_to_quit) {
            break;
        }

        inputGetInput();

        renderPresent();
        sharedFpsLimiter.throttle();
    }

    gameMouseSetCursor(MOUSE_CURSOR_NONE);

    _gmouse_enable();

    if (interfaceBarWasEnabled) {
        interfaceBarEnable();
    }
}

// 0x460B20
static int _intface_item_reload()
{
    if (gInterfaceBarWindow == -1) {
        return -1;
    }

    bool v0 = false;
    while (weaponAttemptReload(gDude, gInterfaceItemStates[gInterfaceCurrentHand].item) != -1) {
        v0 = true;
    }

    interfaceCycleItemAction();
    interfaceUpdateItems(false, INTERFACE_ITEM_ACTION_DEFAULT, INTERFACE_ITEM_ACTION_DEFAULT);

    if (!v0) {
        return -1;
    }

    const char* sfx = sfxBuildWeaponName(WEAPON_SOUND_EFFECT_READY, gInterfaceItemStates[gInterfaceCurrentHand].item, HIT_MODE_RIGHT_WEAPON_PRIMARY, nullptr);
    soundPlayFile(sfx);

    return 0;
}

// NOTE: Inlined.
//
// 0x461128
static int intface_fatal_error(int rc)
{
    interfaceFree();

    return rc;
}

// 0x461134
static int indicatorBarInit()
{
    int oldFont = fontGetCurrent();

    if (gIndicatorBarWindow != -1) {
        return 0;
    }

    MessageList messageList;
    if (!messageListInit(&messageList)) {
        return -1;
    }

    char path[COMPAT_MAX_PATH];
    snprintf(path, sizeof(path), "%s%s", asc_5186C8, "intrface.msg");
    const bool localized = messageListLoad(&messageList, path);
    constexpr const char* defaultLabels[]{
        "Addicted", "Sneaking", "Level Up", "Poisoned", "Radiated",
    };
    static_assert(sizeof(defaultLabels) / sizeof(defaultLabels[0]) == INDICATOR_COUNT);

    static const auto panel = [] {
        std::vector<uint8_t> pixels(160 * 104 * 4);
        if (!::maine::true_color_ui::readArtwork("maine/art/ui/panels/conditions.rgba", pixels)) {
            pixels.clear();
        }
        return pixels;
    }();

    for (int index = 0; index < INDICATOR_COUNT; index++) {
        IndicatorDescription* indicatorDescription = &(gIndicatorDescriptions[index]);

        indicatorDescription->data = (unsigned char*)internal_malloc(kConditionWidth * kConditionHeight);
        if (indicatorDescription->data == nullptr) {
            debugPrint("\nINTRFACE: Error initializing indicator box graphics! **");

            while (--index >= 0) {
                internal_free(gIndicatorDescriptions[index].data);
                gIndicatorDescriptions[index].data = nullptr;
            }

            messageListFree(&messageList);

            return -1;
        }
    }

    fontSetCurrent(101);

    for (int index = 0; index < INDICATOR_COUNT; index++) {
        IndicatorDescription* indicator = &(gIndicatorDescriptions[index]);

        MessageListItem message{};
        message.num = indicator->title;
        const char* text = localized && messageListGetItem(&messageList, &message)
            ? message.text : defaultLabels[index];

        const int color = _colorTable[indicator->isBad ? ((29 << 10) | (20 << 5) | 11) : ((28 << 10) | (29 << 5) | 20)];
        bufferFill(indicator->data, kConditionWidth, kConditionHeight, kConditionWidth, _colorTable[(5 << 10) | (4 << 5) | 3]);
        mainePaintIndexedArtwork(indicator->data, kConditionWidth, kConditionHeight,
            kConditionWidth, panel, 160, 104, 20, 16);

        const int x = std::max(5, (kConditionWidth - fontGetStringWidth(text)) / 2);
        const int y = (kConditionHeight - fontGetLineHeight()) / 2;
        fontDrawText(indicator->data + kConditionWidth * y + x, text, kConditionWidth - x - 5, kConditionWidth, color);
    }

    gIndicatorBarIsVisible = true;
    indicatorBarRefresh();

    messageListFree(&messageList);
    fontSetCurrent(oldFont);

    return 0;
}

// 0x461454
static void interfaceBarFree()
{
    if (gIndicatorBarWindow != -1) {
        windowDestroy(gIndicatorBarWindow);
        gIndicatorBarWindow = -1;
    }

    for (int index = 0; index < INDICATOR_COUNT; index++) {
        IndicatorDescription* indicatorBoxDescription = &(gIndicatorDescriptions[index]);
        if (indicatorBoxDescription->data != nullptr) {
            internal_free(indicatorBoxDescription->data);
            indicatorBoxDescription->data = nullptr;
        }
    }
}

// NOTE: This function is not referenced in the original code.
//
// 0x4614A0
static void indicatorBarReset()
{
    if (gIndicatorBarWindow != -1) {
        windowDestroy(gIndicatorBarWindow);
        gIndicatorBarWindow = -1;
    }

    gIndicatorBarIsVisible = true;
}

// Updates indicator bar.
//
// 0x4614CC
int indicatorBarRefresh()
{
    if (gInterfaceBarWindow != -1 && gIndicatorBarIsVisible && !gInterfaceBarHidden) {
        for (int index = 0; index < INDICATOR_COUNT; index++) {
            gIndicatorSlots[index] = -1;
        }

        int count = 0;

        if (dudeHasState(DUDE_STATE_SNEAKING)) {
            if (indicatorBarAdd(INDICATOR_SNEAK)) {
                ++count;
            }
        }

        if (dudeHasState(DUDE_STATE_LEVEL_UP_AVAILABLE)) {
            if (indicatorBarAdd(INDICATOR_LEVEL)) {
                ++count;
            }
        }

        if (dudeHasState(DUDE_STATE_ADDICTED)) {
            if (indicatorBarAdd(INDICATOR_ADDICT)) {
                ++count;
            }
        }

        if (critterGetPoison(gDude) > POISON_INDICATOR_THRESHOLD) {
            if (indicatorBarAdd(INDICATOR_POISONED)) {
                ++count;
            }
        }

        if (critterGetRadiation(gDude) > RADATION_INDICATOR_THRESHOLD) {
            if (indicatorBarAdd(INDICATOR_RADIATED)) {
                ++count;
            }
        }

        if (count > 1) {
            qsort(gIndicatorSlots, count, sizeof(*gIndicatorSlots), indicatorBoxCompareByPosition);
        }

        if (gIndicatorBarWindow != -1) {
            windowDestroy(gIndicatorBarWindow);
            gIndicatorBarWindow = -1;
        }

        if (count != 0) {
            const int width = count * (kConditionWidth + kHudGap) - kHudGap;
            gIndicatorBarWindow = windowCreate(kHudMargin,
                screenGetHeight() - kHudMargin - kVitalsHeight - kHudGap - kConditionHeight,
                width, kConditionHeight,
                _colorTable[(5 << 10) | (4 << 5) | 3], WINDOW_DONT_MOVE_TOP);
            if (gIndicatorBarWindow != -1) {
                indicatorBarRender(count);
                windowRefresh(gIndicatorBarWindow);
            }
        }

        return count;
    }

    if (gIndicatorBarWindow != -1) {
        windowDestroy(gIndicatorBarWindow);
        gIndicatorBarWindow = -1;
    }

    return 0;
}

// 0x461624
static int indicatorBoxCompareByPosition(const void* a, const void* b)
{
    int indicatorBox1 = *(int*)a;
    int indicatorBox2 = *(int*)b;

    if (indicatorBox1 == indicatorBox2) {
        return 0;
    } else if (indicatorBox1 < indicatorBox2) {
        return -1;
    } else {
        return 1;
    }
}

// Renders indicator boxes into the indicator bar window.
//
// 0x461648
static void indicatorBarRender(int count)
{
    if (gIndicatorBarWindow == -1) {
        return;
    }

    if (count == 0) {
        return;
    }

    int windowWidth = windowGetWidth(gIndicatorBarWindow);
    unsigned char* windowBuffer = windowGetBuffer(gIndicatorBarWindow);

    for (int index = 0; index < count; ++index) {
        const int x = index * (kConditionWidth + kHudGap);
        const auto& indicator = gIndicatorDescriptions[gIndicatorSlots[index]];
        blitBufferToBuffer(indicator.data, kConditionWidth, kConditionHeight,
            kConditionWidth, windowBuffer + x, windowWidth);
    }
}

// Adds indicator to the indicator bar.
//
// Returns `true` if indicator was added, or `false` if there is no available
// space in the indicator bar.
//
// 0x4616F0
static bool indicatorBarAdd(int indicator)
{
    for (int index = 0; index < INDICATOR_COUNT; index++) {
        if (gIndicatorSlots[index] == -1) {
            gIndicatorSlots[index] = indicator;
            return true;
        }
    }

    debugPrint("\nINTRFACE: no free bar box slots!\n");

    return false;
}

// 0x461740
bool indicatorBarShow()
{
    bool oldIsVisible = gIndicatorBarIsVisible;
    gIndicatorBarIsVisible = true;

    indicatorBarRefresh();

    return oldIsVisible;
}

// 0x461760
bool indicatorBarHide()
{
    bool oldIsVisible = gIndicatorBarIsVisible;
    gIndicatorBarIsVisible = false;

    indicatorBarRefresh();

    return oldIsVisible;
}

// NOTE: Follows Sfall implementation of `GetCurrentAttackMode`. It slightly
// differs from `interfaceGetCurrentHitMode` (can return one of `reload` hit
// modes, the default is `punch`).
//
// 0x45EF6C
bool interface_get_current_attack_mode(int* hit_mode)
{
    if (gInterfaceBarWindow == -1) {
        return false;
    }

    switch (gInterfaceItemStates[gInterfaceCurrentHand].action) {
    case INTERFACE_ITEM_ACTION_PRIMARY_AIMING:
    case INTERFACE_ITEM_ACTION_PRIMARY:
        *hit_mode = gInterfaceItemStates[gInterfaceCurrentHand].primaryHitMode;
        break;
    case INTERFACE_ITEM_ACTION_SECONDARY_AIMING:
    case INTERFACE_ITEM_ACTION_SECONDARY:
        *hit_mode = gInterfaceItemStates[gInterfaceCurrentHand].secondaryHitMode;
        break;
    case INTERFACE_ITEM_ACTION_RELOAD:
        *hit_mode = gInterfaceCurrentHand == HAND_LEFT
            ? HIT_MODE_LEFT_WEAPON_RELOAD
            : HIT_MODE_RIGHT_WEAPON_RELOAD;
        break;
    default:
        *hit_mode = HIT_MODE_PUNCH;
        break;
    }

    return true;
}

} // namespace fallout
