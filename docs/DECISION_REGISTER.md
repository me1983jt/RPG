# Maine Frozen Wasteland — Decision Register
Updated: 2026-11-29. Source: user-approved decisions from design conversations. This is a **design backup**, not proof of implemented features.

## How to use this file
- **Approved** = user explicitly selected or accepted; preserve until explicitly changed.
- **Paused** = do not implement or reopen without user request.
- **Proposed** = assistant suggestion not yet confirmed.
- When a decision changes, edit this file, date the change, and keep a brief changelog. Do not silently replace decisions.
- See `docs/york-town-implementation-spec-2026-11-29.md` for York-focused implementation acceptance criteria.

## Approved: product, priorities, art
- Game: Maine Frozen Wasteland, post-apocalyptic Fallout 2-inspired isometric RPG for Android; Maine geography as accurate as practical.
- York is the first **fully fleshed-out populated town** and takes priority over expansion to other towns.
- User prefers playable results, but explicitly deferred APK testing and known York-start crash work until a later version.
- UI: olive drab, rusty gunmetal, weathered wood, rough post-apocalyptic look; functional touch UI.
- Avoid unnecessary NPC animations: merchants/doctors/guards stay near assigned workplaces, using simple idles.

## Approved: world map and settlements
- Geographically faithful Maine world map, with York in the south; rotated composition from Kittery toward Aroostook, regionally appropriate terrain, snow, mountains, flooded/coastal features, bridges and crossings. Roads travel faster; rough terrain slower.
- Towns are initially hidden; discover by travel, NPC conversation and occasionally purchased maps. Rumors may uncover hidden locations.
- Other settlements may be ghost towns without living NPCs, with ruins and fixed searchable loot. Do not assume their implementation is complete without auditing files.
- All buildings should be enterable where practical; locked doors, keys, time-of-day restrictions, stairs, basements and multiple-floor map transitions; furniture generally stationary.
- Abandoned-building loot is fixed and non-respawning; merchants, caravans and encounters replenish the broader economy.

## Approved: York and town routines
- Residents have day/night schedules; merchants mostly open by day, bars active at night.
- York curfew around 10 PM is advisory/ambient, no automatic punishment; gate remains open. Other towns may differ.
- Merchants, doctors and other service NPCs remain near their stations, minimizing bespoke animations.
- Local services, housing, interiors and navigable town maps should be fleshed out before moving to other populated towns.

## Approved: merchants and caravans
- Finite merchant funds and inventory; restock every few days; items sold by player retained about 3 in-game days.
- Barter, reputation and regional shortages influence prices modestly, not dramatically.
- Caravans follow predictable schedules and arrivals, with occasional weather delays. Merchant dialogue can mention deliveries.

## Approved: crime, witnesses and guards
- Minor infractions can trigger suspicion, warnings, dialogue, fines/confiscation and escalating penalties rather than instant combat.
- Witnesses must physically approach guards before reports propagate; no telepathic alarms.
- Guards investigating a discovered incapacitated NPC do not automatically blame the player absent evidence/witness.
- Temporary exclusion (example ~48 hours) is possible, but **no permanent town lockout**: retain a way to return through time, help or restitution.
- Silent/stealth outcomes depend on RPG skill and NPC awareness; keep fictional gameplay abstraction.

## Approved: reputation
- Separate local town and faction reputation; overall reputation mainly derives from town standings.
- Overall reputation affects first impressions even in unvisited towns; news travels gradually through travelers and caravans, not instantly.
- NPC/faction opinions may differ; helping one faction can upset another.
- Damaged reputation is repairable: minor offenses fade with time and good acts; serious harm requires major help/restitution; individual NPCs may still hold grudges.
- Reputation only **slightly** changes merchant prices; more significant effects on greetings, dialogue, service and trust.

## Approved: rumors and information
- Rumors provide actionable game information: real hidden locations, quest leads, discoveries, useful hints.
- Some rumors may be wrong or lead to in-game ambush encounters.
- Important rumors can be repeated once or twice to avoid missing them; avoid endless repetitive dialogue.
- Quest **implementation** remains paused even though quest leads may be designed.

## Approved: NPCs, companions, combat
- NPC roles include traders, guards, doctors, scavengers, raiders, soldiers, wildlife and ghouls; role-appropriate behavior.
- Scavengers may retreat or surrender; raiders have morale; wildlife behaves self-preservingly; Maine black bears replace deathclaw-style wildlife; soldiers coordinate and heal allies; feral ghouls may react to nearby agitation.
- Fallout 2-style action points, line of sight and cover; avoid unnecessary stance/overwatch complexity.
- Hireable mercenaries can serve players and factions; weekly pay, advance reminders and short grace period, loyalty shaped by pay and affiliations.
- Companions: follow/wait, adjustable distance/aggression, equipment exchange, heal mode automatic/ask/never, healing priorities.

## Approved: basic weather and travel
- Clear, light snow, heavy snow and blizzard can influence travel speed and visibility at a basic level. Advanced effects remain paused.
- Outdoorsman skill influences encounters and wilderness travel. Southern regions have more trader/scavenger encounters; remote regions more wildlife.

## Paused / deferred — do not silently resume
- Weapon condition, degradation and maintenance.
- Survival mode and freezing/cold damage.
- Advanced weather systems.
- Crafting implementation.
- Quest implementation (rumor hooks/design allowed).
- Super mutant redesign.
- York crash debugging, APK compilation and testing until a later version.
- Town events (market days, special events).
- Environmental storytelling additions (notes, decorative clutter and room-story scenes).
- Choosing individual town landmarks and unique features.

## Verification and work tracking
- Approved design is **not** the same as coded or tested.
- Known historical test: character creation reached Start; entering York crashed. No verified successful York playable build.
- GitHub repository: `me1983jt/RPG`; York work branch: `integration/v60-v51-york`.
- Current source/map file locations have not been verified. Audit actual files before implementation and avoid overwriting existing work.

## Changelog
- 2026-11-29: Initial consolidated decision register, including recent York, reputation, rumors, animation and paused-feature decisions.
