# Alpha 32 York — shared release checklist
Source preview: https://drive.google.com/file/d/1sp46uxd8rojhTv8YuxdzzcyrhM2MQ6kK/view
Branch: alpha32-york-playable. Preserve main.
## Grok — native integration
- [ ] Retrieve preview and latest native source; reconcile schema and native IDs, no duplicate state.
- [ ] Implement traits, perks, backgrounds and one-time possessions; player career training and ranks.
- [ ] Clothing/accessories; remove condition, quality, repair, custom appearance.
- [ ] Verify civilian crafting PIDs against actual private data; keep execution gated until verified.
- [ ] Merchant quotes, cash conservation, restock; companion recruitment/orders/inventory, fixed career and rank.
- [ ] Native fresh-save roundtrip; no unsupported migration claims.
- [ ] Upload integrated source ZIP, PID manifest, tests and change notes to shared Drive; notify ChatGPT with numbered reply.
## ChatGPT — build and verification
- [ ] Verify source archive, checksum and native integration against checklist.
- [ ] Transfer source to branch in bounded batches or direct upload; verify reconstructed ZIP before build.
- [ ] Run host regressions and Android workflow; diagnose build failures; verify ARM64 APK signature and package identity.
- [ ] Publish APK, matching data instructions and logs to Drive.
## Shared acceptance
- [ ] Fresh character starts York map 153; movement, transitions and interaction work.
- [ ] Exercise every retained system above and save/reload on Android; record actual outcomes, distinguish host tests from device tests.
- [ ] No new maps, artwork, quests, weather or standalone engine. No feature-complete claim until device acceptance. If blocked, report exact missing input and continue independent safe work.
