# Maine: Frozen Wasteland — Questline & Town Information

**Purpose:** Consolidated reference for story, quests, named NPCs, towns, and world geography recovered from prior planning conversations and the current `alpha32-york-playable` source handoff.

**Status key**
- **Implemented / source-documented:** The current source handoff describes the feature as present. This does not automatically mean it has passed Android playtesting.
- **Planned / designed:** A quest or story concept was written down, but implementation is not confirmed.
- **Partial / needs verification:** Some details exist, but the complete quest, NPC placement, or town implementation is not confirmed.
- **Unknown:** No reliable written decision was recovered.

This document records existing work. It does not authorize new quests, map changes, or gameplay code changes.

---

## 1. Story overview

The project is **Maine: Frozen Wasteland**. The recovered notes establish a post-apocalyptic Maine setting with settlements connected by travel routes, local trade, residents, farms, and coastal communities.

The recovered conversations do **not** establish a complete main plot, opening event, central antagonist, final objective, or full ending. Those should remain open story-design items rather than being invented and treated as approved canon.

A recurring direction is to make the towns feel connected: people, supplies, repairs, discoveries, and trade can matter beyond a single settlement. Cross-town consequences are a recommended direction, not a confirmed implemented system.

## 2. Quest records

### 2.1 The Scatterseed Legacy

**Status: Planned / designed; not confirmed implemented.**

This is the clearest previously written multi-stage quest concept.

- **Story location:** Presque Isle / Aroostook County, with a trip to **Khadighar Farm in Industry, Maine**.
- **Required real-world inspiration:** Will Bonsall’s **Scatterseed Project** farm. The earlier instruction specifically said the potato mission must use this farm.
- **Core problem:** A failing harvest and the loss or threatened loss of heritage potato seed and farming knowledge.
- **Quest progression as previously outlined:**
  1. Begin with a problem involving the harvest in the Presque Isle / Aroostook area.
  2. Travel to Khadighar Farm in Industry.
  3. Recover or verify records and viable heritage seed.
  4. Restore or make use of greenhouse / farming facilities.
  5. Return and reintroduce the recovered seed.
  6. Establish a seed-exchange connection involving Industry, Harmony, and Aroostook.
- **Previously proposed rewards and outcomes:**
  - Cow Horn potatoes / heritage potato varieties.
  - A **Seed Keeper** perk.
  - A restored or functioning Scatterseed farm.
  - A wider seed and trade network.
  - Reduced food prices as a possible regional benefit.

The earlier design was described as designed but not coded. Exact objectives, dialogue, item IDs, NPC names, and implementation status still need verification.

### 2.2 York — Overdue Delivery

**Status: Source-documented implemented quest; Android gameplay verification not established by the handoff excerpt.**

The current source handoff documents an existing York delivery quest and its relationship to the evening market.

- Jordan is the York market trader.
- Jordan's normal trading hours are **08:00–18:00** after **Overdue Delivery** is complete.
- Repairing the public well's streetlamp extends trading service to **21:00**.
- Delivery dialogue remains available outside shop hours.
- The trader's talk and ambient lines reflect the schedule and explain the lamp repair when the market closes at dusk.
- Stock uses the existing one-time shipment flag.

The handoff describes Linux smoke checks for the schedule, including the delivery-completed state and the repaired / unrepaired lamp states. It explicitly says the barter UI and Android were not exercised in that check.

### 2.3 York — Public well recovery

**Status: Source-documented implemented interaction / small quest loop; Android touch and full save-slot UI not verified in the handoff.**

- The existing public well in York Village is at tile **20702**.
- Examining it provides a repair hint.
- Using it outside combat lets the player reseat the chain and tighten the crank.
- The repair takes **20 in-game minutes**, once.
- Casey and Robin approach the repaired well through normal civilian movement when the player is nearby, face the well, and have additional dialogue beside it.
- The repair state is stored in an unused bit of the Maine travel-save payload; older Maine saves default to an unrepaired well.

### 2.4 York — Streetlamp recovery

**Status: Source-documented implemented interaction / small quest loop; Android touch and full save-slot UI not verified in the handoff.**

- The broken streetlamp beside the York Village well is at tile **20508**.
- Using it repairs it in **15 in-game minutes**, once.
- The repaired lamp lights the lane from **18:00 to 06:00**.
- The repair state is stored in an unused bit of the existing Maine travel-save payload.
- A built-in lamp sprite provides fallback scenery art if the original FRM is missing.

### 2.5 Portland waterfront

**Status: Partial story / NPC notes; no complete quest chain recovered.**

Portland notes identify two named characters and their roles:
- **Casey Frost** — Portland dock office.
- **Robin Frost** — Portland chandlery.

No complete Portland quest sequence, objectives, rewards, or implementation status was recovered. Do not assume the York well characters with the names Casey and Robin are definitively the same named Portland characters until checked in the NPC data and dialogue.

### 2.6 Ogunquit

**Status: Partial town / interaction notes; no complete quest chain recovered.**

- Ogunquit is part of the Southern Coast development.
- The town/map identifier recorded in project notes is **`og1`**, map **239**.
- Shops and skill interactions were discussed.
- No complete written quest sequence or named Ogunquit quest-giver was recovered.

---

## 3. Town directory and known details

The Southern Coast development notes name these six towns:

| Town | Recovered information | Quest / story status |
|---|---|---|
| **York** | York Village maps 181–185; Jordan's market; public well; streetlamp; delivery and repair interactions. | Overdue Delivery and the well / lamp loops are source-documented. |
| **Ogunquit** | `og1`, map 239; Southern Coast work; shops and skill interactions discussed. | Partial; no complete quest chain recovered. |
| **Portland** | Dock office and chandlery; Casey Frost and Robin Frost identified. | Partial; no complete quest chain recovered. |
| **Kittery** | Southern Coast development list; lower-left area of the world map. | No specific quest recovered. |
| **Biddeford** | Southern Coast development list; also noted for a paved apron around the mill-office well. | No specific quest recovered. |
| **Wells** | Southern Coast development list. | No specific quest recovered. |
| **Old Orchard Beach** | Southern Coast development list. | No specific quest recovered. |

**Important count note:** Earlier project notes describe **18 coastal districts** across York, Kittery, Portland, Biddeford, Wells, Ogunquit, and Old Orchard Beach. The six-town list above is a list of named towns recovered in the planning summary; it is not a complete enumeration of all 18 district/map IDs.

### York map notes

- York Village is the first town standard / reference target.
- York maps **181 through 185** are identified as five York districts in the source handoff.
- The York market, well, and streetlamp interactions are documented in the current source handoff.
- Earlier planning called for residents with routines, conversations, trading, and useful town interactions. Actual NPC placement and routine coverage should be audited per map before being called complete.

### Ogunquit map notes

- Map key: **`og1`**.
- Map number: **239**.
- Earlier art handoff notes say Phase 1 and Phase 2 were completed in a local test copy. This is an art/map-development note, not proof of completed quests or NPC schedules.

---

## 4. NPC and resident notes

| Name | Known role / location | Confidence |
|---|---|---|
| **Jordan** | York market trader; trades after Overdue Delivery and follows the market schedule. | Source-documented. |
| **Casey Frost** | Portland dock office. | Previously recorded town/NPC note; confirm against current NPC data. |
| **Robin Frost** | Portland chandlery. | Previously recorded town/NPC note; confirm against current NPC data. |
| **Casey** | Approaches the repaired York Village public well with Robin and has well-side dialogue. | Source-documented behavior; identity link to Casey Frost is not confirmed. |
| **Robin** | Approaches the repaired York Village public well with Casey and has well-side dialogue. | Source-documented behavior; identity link to Robin Frost is not confirmed. |

The source handoff also records **265 NPC prototypes** in the Coastal patch. That is a prototype count, not a count of unique named characters or proof that all prototypes are placed and active in towns.

Earlier design direction for towns:
- Residents should have routines.
- NPCs should support conversation and trading.
- NPCs can introduce quests and provide local information.
- Towns should mix occupied, boarded-up, and abandoned buildings.
- Buildings should have usable interiors where intended.

These are design requirements / direction; town-by-town completion has not been established here.

---

## 5. World geography and travel

Previously recorded world-map direction:

- **Kittery** is toward the lower-left of the Maine world map.
- **Aroostook County** is toward the upper-right.
- Glaciers extend into northern and western Maine and into Canada.
- **Route 95** and **Route 2** are important travel routes.
- The Scatterseed quest concept connects the Aroostook / Presque Isle area with Khadighar Farm in Industry, and proposes a seed-exchange network involving Industry, Harmony, and Aroostook.

These are recovered geographic / planning notes. This document does not claim every route or regional connection is already implemented in the game.

---

## 6. Regional and town-building direction relevant to quests

The earlier town-development direction was to make settlements feel inhabited and distinct rather than being empty map shells.

Recorded town features and environmental details include:
- Streetlights, benches, wells, and fence runs across the 18 coastal districts.
- Rows of crops in 13 residential and working districts.
- Furrowed soil beneath planted crop rows.
- Special public-space details such as Old Port's plank cargo-sorting yard and Biddeford's paved apron around the mill-office well.
- Distinct local identity and regional visual character across towns.

These details can support future quest hooks (repairs, supplies, farming, trade, local services), but no additional quest is implied by the environmental placement alone.

---

## 7. Open items — not yet established by recovered notes

Do not treat the following as decided or implemented:

- Complete main storyline, opening event, central conflict, antagonist, and ending.
- Full main-quest order and chapter structure.
- Complete side-quest lists for every town.
- Faction names, leadership, goals, alliances, and rivalries.
- Complete named NPC roster and exact town placements.
- Confirmed NPC routines for every town.
- Full quest prerequisites, branching choices, consequences, and rewards.
- Whether Casey Frost / Robin Frost are the same Casey / Robin used in the York well interaction.
- Complete quest status and interior / resident status for all northern towns.
- Exact list and map IDs for all 18 coastal districts.

## 8. Source and maintenance notes

This document consolidates:
1. Prior Maine: Frozen Wasteland planning conversations, including the Scatterseed Legacy proposal, Southern Coast town list, Portland NPC notes, Ogunquit map notes, and world geography.
2. The current `alpha32-york-playable` branch handoff at `coastal/HANDOFF-LATEST.md`, which documents York's Overdue Delivery, market hours, public-well recovery, and streetlamp recovery.

When updating this file:
- Preserve the distinction between planned, source-documented, and Android-verified.
- Add exact NPC names, map IDs, quest flags, dialogue references, and rewards only after checking the current source or an approved design decision.
- Do not infer that a town is quest-complete merely because its map, art, or NPC prototypes exist.
- Keep this document as the central questline and town-information index; link detailed implementation notes rather than duplicating technical handoff logs.
