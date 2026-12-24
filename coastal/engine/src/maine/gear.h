#pragma once

namespace maine {

// Closest Fallout item under each Maine name. The name, the description,
// and the inventory picture are Maine. The prototype supplies the rules.
struct Gear {
    int pid;
    const char* name;
    const char* description;
    const char* icon;
    int carried;
    int stocked;
};

inline constexpr Gear kit[] = {
    {4, "Belt knife", "A short knife for rope, fish, and anything that gets too close.", "mi_knife.frm", 1, 2},
    {313, "Revolver", "A six-shot revolver. It works after the weather gets into it.", "mi_revlv.frm", 0, 1},
    {10, "Hunting rifle", "A long rifle for deer and anything crossing a field.", "mi_rifle.frm", 0, 1},
    {94, "Shotgun", "A short shotgun for the house and the tree line.", "mi_shotg.frm", 0, 1},
    {31, "Revolver rounds", "Six-gun cartridges, loose in a paper box.", "mi_ammo3.frm", 0, 24},
    {95, "12-gauge shells", "Paper shells for the shotgun.", "mi_shell.frm", 0, 20},
    {433, "Beanie", "A knit cap. It keeps the wet snow off your ears.", "mi_beani.frm", 1, 2},
    {74, "Flannel", "A worn flannel shirt, darned at the elbows.", "mi_flanl.frm", 1, 2},
    {379, "Slicker", "An oilskin coat for the rain off the water.", "mi_slick.frm", 0, 1},
    {1, "Wool coat", "A heavy wool coat. It still smells like wood smoke.", "mi_wcoat.frm", 0, 1},
    {262, "Boots", "Work boots with the soles patched.", "mi_boots.frm", 0, 2},
    {126, "Canteen", "A metal canteen. Fill it when the well is open.", "mi_cantn.frm", 1, 3},
    {226, "Beans", "A can of beans. Cold, if you are in a hurry.", "mi_beani.frm", 1, 6},
    {103, "Chowder", "A jar of fish chowder.", "mi_chowd.frm", 0, 4},
    {284, "Jerky", "Dried meat. It keeps.", "mi_jerky.frm", 2, 6},
    {81, "Lobster", "Cooked lobster, packed to travel.", "mi_lobst.frm", 0, 3},
    {71, "Whoopie pie", "Two soft cookies with cream in the middle.", "mi_whopi.frm", 0, 4},
    {227, "Maple syrup", "A jar of maple syrup.", "mi_syrup.frm", 0, 3},
    {79, "Lantern", "A storm lantern. Light it when the road goes dark.", "mi_lantr.frm", 0, 2},
    {59, "Compass", "A pocket compass. The needle still settles.", "mi_cmpas.frm", 0, 1},
    {127, "Duct tape", "A roll of tape for boots, packs, and cracked handles.", "mi_dtape.frm", 0, 3},
    {75, "Fishing tackle", "Hooks, line, and a sinker.", "mi_tackl.frm", 0, 2},
    {276, "Scrap", "A bundle of useful scrap.", "mi_scrap.frm", 0, 6},
    {89, "Battery", "A dry battery. It still has a charge.", "mi_batry.frm", 0, 3},
    {98, "Spark plug", "A spark plug, cleaned and gapped.", "mi_spark.frm", 0, 3},
    {273, "Bandages", "A tin of cloth bandages.", "mi_aidtn.frm", 2, 6},
};

inline const Gear* findGear(int pid)
{
    for (const Gear& gear : kit) {
        if (gear.pid == pid) return &gear;
    }
    return nullptr;
}

inline const char* gearName(int pid)
{
    const Gear* gear = findGear(pid);
    return gear != nullptr ? gear->name : nullptr;
}

inline const char* gearDescription(int pid)
{
    const Gear* gear = findGear(pid);
    return gear != nullptr ? gear->description : nullptr;
}

inline const char* gearIcon(int pid)
{
    const Gear* gear = findGear(pid);
    return gear != nullptr ? gear->icon : nullptr;
}

// Energy weapons, power armor, and the old chems do not belong in a York shop.
inline bool gearBanned(int pid)
{
    switch (pid) {
    case 3:
    case 11:
    case 12:
    case 15:
    case 16:
    case 24:
    case 26:
    case 28:
    case 38:
    case 39:
    case 40:
    case 48:
    case 109:
    case 118:
    case 120:
    case 144:
    case 232:
    case 233:
    case 348:
    case 349:
        return true;
    default:
        return false;
    }
}

} // namespace maine
