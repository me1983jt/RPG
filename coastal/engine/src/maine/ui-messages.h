#pragma once

#include <cstddef>

#include "message.h"

namespace fallout::maine {

struct UiMessage {
    int id;
    const char* text;
};

template <std::size_t Count>
bool addUiMessages(MessageList& list, const UiMessage (&entries)[Count])
{
    for (const auto& entry : entries) {
        if (!messageListAddText(&list, entry.id, entry.text)) {
            messageListFree(&list);
            return false;
        }
    }
    return true;
}

inline constexpr UiMessage preferencesMessages[] = {
    {4, "Apply"},
    {101, "Game difficulty"}, {102, "Combat difficulty"},
    {103, "Combat gore"}, {104, "Target outlines"}, {105, "Combat looks"},
    {106, "Combat detail"}, {107, "Combat taunts"}, {108, "Language filter"},
    {109, "Movement"}, {110, "Subtitles"}, {111, "Item outlines"},
    {112, "Combat speed"}, {113, "Text display time"}, {114, "Master volume"},
    {115, "Music"}, {116, "Sound effects"}, {117, "Voices"},
    {118, "Brightness"}, {119, "Pointer speed"},
    {120, "Restore defaults"}, {121, "Cancel"}, {122, "Apply speed to player"},
    {201, "On"}, {202, "Off"}, {203, "Easy"}, {204, "Normal"}, {205, "Hard"},
    {206, "Easy"}, {207, "Normal"}, {208, "Hard"}, {209, "Normal"},
    {210, "Fast"}, {211, "Brief"}, {212, "Detailed"}, {213, "Target only"},
    {214, "None"}, {215, "Low"}, {216, "High"}, {217, "Short"},
    {218, "Fast"}, {219, "Always run"}, {221, "Low"}, {222, "High"},
    {223, "Bright"},
};

inline constexpr UiMessage saveMessages[] = {
    {100, "Load journey"}, {101, "Choose a quick-load slot"},
    {102, "Save journey"}, {103, "Choose a quick-save slot"},
    {104, "Confirm"}, {105, "Back"},
    {106, "Could not read saves"}, {107, "Check the save folder."}, {108, "Folder: SAVEGAME"},
    {109, "Save"}, {110, "Slot"}, {111, "Empty"}, {112, "Unreadable"}, {113, "Incompatible"},
    {114, "This slot is empty."}, {115, "This save could not be read."},
    {116, "This save needs a different game version."},
    {117, "Jan"}, {118, "Feb"}, {119, "Mar"}, {120, "Apr"}, {121, "May"},
    {122, "Jun"}, {123, "Jul"}, {124, "Aug"}, {125, "Sep"}, {126, "Oct"},
    {127, "Nov"}, {128, "Dec"},
    {131, "Replace the existing save in this slot?"},
    {132, "Save failed"}, {133, "Your journey could not be saved."},
    {134, "Load failed"}, {135, "Your journey could not be loaded."},
    {136, "The selected save could not be opened."},
    {140, "Journey saved."}, {141, "Journey loaded."},
};

inline constexpr UiMessage editorMenuMessages[] = {
    {100, "Done"}, {101, "Options"}, {102, "Cancel"}, {103, "Print"},
    {104, "Age"}, {107, "Male"}, {108, "Female"}, {109, "Perks"},
    {110, "Reputation"}, {111, "Defeated"}, {112, "Skill points"},
    {116, "Attribute points"}, {117, "Skills"},
    {118, "Unspent attribute points"}, {119, "Assign the remaining points to continue."},
    {120, "Attribute points"}, {121, "Use these points to set your starting attributes."},
    {122, "Next level"}, {123, "Experience needed to reach your next level."},
    {130, "Skill points"}, {131, "Spend these points to improve your skills."},
    {138, "Tags left"}, {139, "Optional traits"},
    {142, "Choose your tagged skills"}, {143, "Tag the remaining skills to continue."},
    {144, "Tagged skill"}, {145, "Tag a skill to develop it faster."},
    {146, "Traits"}, {147, "Traits change how your character plays."},
    {150, "Skills"}, {151, "Skills affect the actions your character can perform."},
    {157, "Attribute limit exceeded"}, {158, "Adjust your attributes before continuing."},
    {160, "No name entered"}, {161, "Continue with the default name?"},
};

} // namespace fallout::maine
