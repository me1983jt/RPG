# York — town implementation specification (2026-11-29)

Status: design and integration checklist, NOT evidence of implemented gameplay or a passing Android build. Keep York as the sole populated-town priority until fully playable. Preserve existing maps and code; audit before changing them.

## Town and navigation
- Fallout 2-inspired isometric York, Maine coastal settlement; rugged olive drab, rusty gunmetal, weathered wood UI.
- Walkable streets and enterable buildings, doors (open, locked, keyed), interiors and appropriate floor/basement transitions; correct return points.
- Merchants, doctors and guards remain near assigned posts with simple idle animations; minimize unique animations and Android overhead.
- Day/night: merchants work daytime; nighttime quieter, bar active. York curfew around 22:00 is advisory dialogue, not an automatic penalty; gate remains open.

## NPCs and economy
- Distinct merchants, guards, doctor, residents; schedules and dialogue tied to local roles.
- Merchant stock and money finite; restock every few days. Player-sold goods remain for three days. Reputation influences prices only slightly.
- Caravans follow predictable schedules, with occasional storm delays. Supplies affect regional markets modestly.

## Reputation, dialogue and discovery
- Reputation tracked by town and faction; overall reputation derives mainly from town standing and influences first impressions in unfamiliar towns.
- Information spreads gradually through travelers/caravans; faction reactions differ. Minor misdeeds can fade; serious offenses require substantial restitution. Never permanently lock out the player from York solely for a past mistake.
- NPC rumors point to real places, hidden quest hooks, game information or occasionally false/trap leads. Important rumors may repeat once or twice. Quest *implementation* remains deferred.

## Crime and guard behavior
- Suspicion before confrontation for minor theft; clear witnessed offenses can trigger an immediate response.
- Witness must physically reach a guard before reporting; no instant shared knowledge.
- Guard discovery of an incapacitated NPC triggers investigation and patrol changes, not automatic blame without evidence.
- Escalation: warning, fines/confiscation, refusal of service, temporary ban (roughly 48 hours), force for serious threats. Keep a route to re-entry and reputation recovery.

## Exploration
- Searchable containers, fixed non-respawning loot in abandoned buildings, optional hidden caches; furniture remains stationary.
- World-map discovery via travel, NPC dialogue and occasional maps. Preserve geographic Maine context.

## Deferred — do not implement without new instruction
- Weapon condition/maintenance; survival and cold health effects; advanced weather; crafting; quests; special super-mutant redesign; town events; environmental storytelling; town-specific landmark selection; APK testing and York crash debugging.

## Integration checklist (unverified)
- Locate authoritative engine and York map data; inventory assets and identifiers.
- Map loads after character creation; collision, pathing, doors and return transitions.
- NPC spawns/schedules, merchant dialogue and inventory, crime witness routing, reputation persistence, rumor flags.
- Inventory, combat, save/load and Android touch controls.
- When testing pause is lifted: compile, test map entry, inspect logs and run smoke tests.
