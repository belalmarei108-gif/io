## RULE: never break old fixes
Before EVERY commit/push run `bash tests/run.sh` and push only when it prints ALL PASS.
It checks the old fixes: face scan saves, face scan is fast (<5 s when opened after the game loads), shooting hits a person (7+/8), no hits on an empty wall, every gun reloads with no errors, the grenade stays where it was thrown and explodes there.
When a new fix lands, add a check for it to tests/run.sh so it can't break later.

# طخطخة (Takhtakha) — Guide for Claude

Read this first. It is the full handoff for anyone (Claude) continuing work on this game.

## Who you work for
- Owner: Belal. He writes in **Levantine Arabic** (often by voice, with typos) — **always reply in Levantine Arabic**, short and clear, no jargon.
- He is not a programmer. When he asks for a change, **just do it end-to-end**: edit the code, test it, commit, and push to `main`. Don't ask him to run commands.
- Pushing to `main` on GitHub (`belalmarei108-gif/io`) **auto-deploys to Render** (render.yaml). That is how he "opens the app and finds it changed".
- Push command (retry up to 4 times on network errors):
  `git -c push.negotiate=true push -q origin main`
- Be honest: say what was tested (browser/Playwright) and what wasn't (real iPhone/iPad/Android/Safari).
- Never recreate a specific existing commercial game; build original mechanics only.
- Never commit secrets (.env, config.json). ADMIN_KEY and GOOGLE_CLIENT_ID come from Render env vars.
- ElevenLabs (if connected) spends his credits — only use it when he asks for professional voices; check `estimate_only` first; never retry a generation.

## What the game is
A multiplayer **AR shooting game in the phone browser**: you point the rear camera at real people and shoot them. Landscape only (except an upright fallback inside Instagram). Arabic UI.

## Stack / files
- `server.js` — Node + Express 5 + Socket.IO. Rooms (4-letter code, up to 20 players, 10 v 10), modes: `ffa`, `teams`, `duel` (1v1, best of 5, a kill ends the round), `zombie` (one random zombie, killed humans become zombies; humans win if any survive the timer). Time-based rounds, respawn after 10s, damage zones, grenades, radar (allies only), walkie floor control, 25s offline grace then removed, `/api/top` (today's top players, in memory), `/api/remember` (long-lived cookie backup of the player's saved setup), `/api/google` (Google login if GOOGLE_CLIENT_ID set), `/robots.txt`, `/sitemap.xml`, compression.
- `public/index.html` — all screens (gate START box, login, device picker, shirt-color step, home, lobby, game HUD, settings, end screen, coach tutorial, pre-play notice, Instagram helpers).
- `public/style.css` — styles. Later blocks at the end override earlier ones (the AR HUD block "واجهة AR جديدة" is the current game layout).
- `public/js/main.js` — client logic (big file). Key parts: store (localStorage `tt.*` + cookie backup KEEP list), onboarding (`afterGate`, `setupSteps`: name → shirt color → home, each asked once ever), quality picked automatically per device (`autoTier` → `applyQuality`; the old device picker is hidden — never ask the phone type), face ID (`face.js` + `faceTick`/`faceHit`: optional face photo in the lobby, asked once; identifies players wearing the same uniform; lib in `public/vendor/face/`), motion prediction for the target frame (`track`/`predShift` in vision.js), camera/vision loop, firing/HUD (ammo segments, mags + floor-scan pickup, damage numbers, HP×5), grenades + "اهرب" warning, walkie (`bindTalk`, hold T on laptops), XP/levels (`addXp`, `RANKS`), quick chat (`QC`), zombie events, WhatsApp invite, daily top, end stats.
- `public/js/vision.js` + `vision-worker.js` + `vision-core.js` — MediaPipe PoseLandmarker in a **module Worker** (the worker patches `self.import` so the wasm loader works; if this breaks, vision falls back to the main thread and the game freezes on laptops/iPads). `hitAt` = head / body / limbs.
- `public/js/audio.js` — sound buses (weapons/voices/fx/music), BOOST + limiter, samples in `public/audio/sfx/` (real recordings), Arabic lines, `voice()` plays ElevenLabs clips `vrun/vwin/vlose`, `egy()` = Egyptian line on every death.
- `public/js/voice.js` — walkie (16kHz, noise gate, filters).
- `public/js/fpanim.js` — first-person weapon animation (sway, recoil, ADS). Weapon images: `public/img/fp/*.webp`.
- `public/audio/menu.mp3` — menu music (home screen only).
- `config.default.json` — game balance (copy to config.json to override; config.json is gitignored).
- `public/admin.html` — admin panel (needs ADMIN_KEY).

## Run & test
- Install: `npm install`. Run: `PORT=3000 node server.js`.
- Check syntax after edits: `node --check server.js && node --check public/js/main.js`.
- Test with Playwright Chromium (preinstalled in Claude Code cloud): fake camera via `--use-fake-device-for-media-stream`; for a person video use `--use-file-for-fake-video-capture=<file.y4m>` and strip `facingMode` from getUserMedia in an init script. Pre-set localStorage to skip onboarding: `tt.account`, `tt.device`, `tt.colorSet`, `tt.permsAsked`, `tt.coachDone`, `tt.preOk`.
- Socket tests: `socket.io-client` against localhost.
- Take screenshots at 844x390 (phone landscape) and 1080x810 (iPad) and look at them before saying a layout is done.

## Things Belal cares about (keep them working)
- Ask things **once in a lifetime** (login, permissions, tutorial, pre-play notice). Never nag.
- Shirt colour + face scan: **required on every visit** again (Belal: another person may be holding the phone / changed clothes). Skipped only when auto-returning to a match within 20 min. «لاحقًا» on the face step only appears after 15s. Tests set `tt.skipSetup`.
- Face scan saves only a **full frontal face** (`faceFull` in face.js: score ≥0.6, all 68 landmarks inside, read twice and consistent), automatically, no button, with 3 guide steps + live hints (قرّب / بعّد / لا تلف وجهك). Colour step has a 📸 camera tile next to the colours.
- Held weapon (viewmodel) is on the **right** (Belal tried left, then asked to put it back).
- Room option «لما حدا يموت»: `respawn` (back after 5s) or `out` (out till round ends, spectates teammates; team wiped = round over). server: `r.death`, `outMode`, `checkWipe`.
- Battery/heat: no rAF loops outside play (drawFx, radar, fpanim idle-poll), snow uses `translate` (not `top`), ≤12 flakes on phones, no filter/box-shadow animations; camera+mic auto-off 40s after leaving play (20s in background). Face scan: light `faceBox` check first, heavy `faceFull` only when placed.
- Orientation: everything is **landscape** (menus + game), EXCEPT the colour step and face/shirt scans, which require the phone **upright** (`.need-up` cover + `sideways()`; `#devModal.colorstep`). Android: `screen.orientation.lock` portrait for scans, landscape after (iPhone Safari can't lock — shows «أدر الهاتف بالعرض»). Playwright: start landscape, exit fullscreen, then resize to portrait for scans.
- Rejoin: same token takes over even if the old socket still looks online. Joining mid-round = `waiting` (overlay), enters when anyone respawns or next round. Quit keeps «ارجع» button (`lastRoom.quit`, no auto-return).
- No freezing on laptops/iPads (vision must stay in the Worker; quality from the device picker).
- Real (not cartoon) weapon sounds, loud sound, menu music on home only.
- Buttons that don't work must be removed.
- Game name for search: «طخطخة IO» (title/meta/manifest). Slot icons are auto-fitted to fill their box (`fitBox`), knife untouched. Recording: stopping opens save/share at once (iPhone: «حفظ الفيديو»; a web page cannot write to Photos silently).
- Inside Instagram: show "انتقل إلى سفاري/كروم" button (x-safari-https on iOS, intent:// on Android) + arrow guide to ⋯ as fallback.
- Every grenade warns enemies nearby ("اهرب اهرب").
- Reply in Arabic, then he tests on his iPhone 15.
- First visit: logo + START → «اختر لغتك / Choose your language» screen (once, `tt.langAsked`, preselected from the phone language; English switches live via `liveEn`), then login/colour/face.
- **English option** (`public/js/i18n.js` + `public/js/en.js`): 🌐 «اللغة · Language» chip on home/login/settings; `tt.lang`='en' translates every Arabic text node/attribute live (MutationObserver) from the EN dictionary, sets dir=ltr, and reloads on switch. **When you add new Arabic text, add its English to en.js** (exact string or fragment). Canvas text uses `T()`. CSS `content:` texts need an `html.lang-en` override.

## Dec 23 notes
- Room time = TOTAL game time; each round = minutes ÷ rounds (server startRound). Lobby shows "كل جولة X".
- Old devices: `tt.perfLvl` (2 = lightest: vweak, 480 camera). Set up-front for iPhone XR/11 and older (dpr<3), iPads ≤1080, weak Android. A runtime monitor (vis.ms / frame jank, 12s after enterGame) lowers it while playing; a level set by the monitor expires after 2 days.
- The camera stays on while in a room (not just in play), and enterGame restarts it if it's dead → no black screen at round start.
- Shots: crosshair centre (hitAt(0.5,0.5)) decides the zone; head wins → headshot kill in every mode, including practice. The head zone includes the forehead.
- Reopening the game within 20 min always rejoins lastRoom, even after quit.

## Dec 25 notes
- Orientation: landscape for EVERYTHING now, including the colour step and face/shirt scans (the upright requirement was removed; the flip-flopping annoyed users).
- Hit filtering: pose confidence 0.5, poses without visible shoulders/face or with a tiny mask are dropped, and the hit point needs mask > 70. This stops lamps/objects counting.
- Identity: tighter colour thresholds (30/27, dark 17). Dark/neutral colour (chroma < 22) + saved face → the face must confirm (faceNeeded is on). If a face is read and doesn't match any player (faceMiss), it's not a player.
- Damage: head = 50 (max(headshotDamage, weapon dmg × 1.1), so the sniper still kills); pistol body = 25.
- Face scan is more lenient (far/close by size only, edge landmarks no longer say "close", one bad read doesn't reset progress).
- Lobby: time/rounds settings collapsed under a «⚙️ … تغيير» summary; rules are shown as picture tiles; mode buttons have emoji.
- Identity is stricter (Dec 25b): if the best match has a saved face, the face must confirm. Dark colours always need the face; other colours fall back to colour after 2.5s of aiming. Two players in near-identical colours (Δ < 9) → never guess (unsure).
- In-game menu button = red door icon (keep the FIRST simple door; the user rejected the fancier one).
- Radar/map markers: shirt-colour fill, blue ring = ally, red ring = enemy, initial letter. Map has a legend (إنت/معك/ضدك).
- Walkie-talkie: one button. For a leader in teams it opens #talkPick (فريقي / العدو) → then the mic starts. Non-leaders talk to their team straight away.
- Screen off / app in background: the server keeps the player 3 min (OFFLINE_MS); on return the client calls rejoinRoom() and stays in the game (it no longer goes home after 25s). #talkPick is small and semi-transparent.
- Room codes: 6 digits now.
- "Real human" gate (Dec 25c): describePose sets p.human (shoulders + nose/hips visibility > 0.6, mask actually under those points, area > 0.8%, head/shoulder ratio sane), and track() counts p.seen. hitAt ignores poses that aren't human or have seen < 3, so lamps and doors that flicker for a frame don't count.
- Store prep: public/privacy.html (AR+EN, linked on the login screen), public/sw.js (pass-through, no caching) registered from main.js. Play Store via TWA/Bubblewrap still needs assetlinks.json (with the signing key fingerprint) and Render on an always-on plan.
- Ground drop (Dec 25d): no box. #boxOpen .bx shows an SVG of a magazine and loose bullets (or a bandage) lying on the floor (DROP_ART in main.js, gradient ids prefixed dp-); tapping the art or the button picks it up.
- Dec 25e:
  - Reload: magFx() in main.js cuts the magazine out of the gun photo (CSS mask hole, MAG_AT rects), drops it, and a gloved hand pushes a new one in. The shotgun shows shells going in instead.
  - Each gun racks its own way (pistol slide, smg/rifle charging handle, shotgun pump, sniper bolt): RK in fpanim.js plus per-gun clicks in sfx.reload(ms, id). The gun lifts and tilts during the reload so the magazine stays in view.
  - Damage (no one-shot kills except the sniper headshot): pistol 20, smg 14, rifle 28, shotgun 9×8, sniper 60 (body = 2 shots, headKill true), knife 50. Head = clamp(body×pellets×2, 50, headshotMax 90).
  - Time warning: #timeWarn banner plus sfx.alarm at 5/3/1 min and 30 s before the round/game ends (only if the round is long enough).
- Dec 25f:
  - Practice: the magazine empties and must be reloaded, but magazines are infinite (× ∞) and there is no ground drop.
  - No full-screen loader: prepare() no longer awaits initVision. The small #aimLoad chip shows until aim is ready, and the vision preload also starts 2.5 s after page load.
  - sw.js has no fetch handler (a no-op handler slows requests).
  - Perf check at 4× CPU: game ~55 fps with no >200 ms freezes while shooting/reloading; home/lobby 60 fps.
- Shirt scan modal (Dec 25g): same grid as the face modal (text and buttons on one side, 4:3 camera on the other); checked at 844x390, 667x375 and 1024x768 with no overlap.
- Hang fix (Dec 25h): loadFace() no longer starts in afterGate/openColorStep. It ran with the shirt scan and froze the phone for 2.5 s at 4× CPU; now it only loads when the face step opens (measured: 0 long tasks during the shirt scan).
  - The vision preload waits until no modal is open; the page-load preload was removed.
  - In-game faceTick gap is 1.6 s (3.5 s on weak devices or when vis.ms > 120).
- Dec 25i: «كيف تلعب» renamed to «طريقة اللعب».
  - Full freeze audit (scratchpad audit.js, 4× CPU, real duel vs a socket bot): no frame over 300 ms in intro, home, settings, how-to, lobby, start, shooting, weapon switch, map, quick chat, pause, hit/respawn or idle.
  - The only stall is about 1.8 s on joining a room before the vision preload has finished (0 when preloaded).
  - Tests need a getUserMedia shim that drops facingMode (the fake camera has no 'environment').
- Dec 25j: the lobby time/rounds/death settings are always open (details open, summary not clickable, no «تغيير»).
  - Stricter human gate in describePose:
    - shoulders visibility > 0.75 and roughly level;
    - nose above the shoulder midpoint and centred;
    - hips 0.6–3.8 shoulder-widths below, with a sane width;
    - at least 60% of a 4×4 torso grid has mask > 150.
  - hitAt also needs seen >= 4. Real person: head and chest still hit; empty room: 0 hits.
- Reload like the user's reference video (Dec 25k): body.reloading moves #viewmodel with the CSS translate property (the pistol's scale:-1 mirror doesn't flip it) to the centre and up; fpanim adds reloadS scale; the SVG glove (GLOVE in main.js) brings the new mag in from the top-left.
- Face scan for kids (Dec 25l): faceSay() speaks steps via speechSynthesis (ar-SA/en-US); a spoken intro plays first, and the face is not saved until it finishes (introDone, max 6.5 s). An iPhone-style faceRing (SVG tick lines that turn green) plus a direction arrow (left/right/up/down/closer/further, the picture is mirrored).
- Dec 25m: reload uses the REAL support hand cropped from the gun sprite (HAND_AT) — it drops away, comes back carrying the new mag (MAG_AT crop) and pushes it in; gunImg mask has holes for mag+hand (mask-composite exclude). The SVG glove was removed. The face ring was removed (the old oval is back); faceSay speaks short hints (closer/further/left/right) without blocking the save.
- Dec 25n: real hand cut-outs. img/fp/{pistol,rifle,smg}-hand.webp (the whole support hand with its fingers, cut on a polygon) and -nohand.webp (the gun without it; the hidden gun part inpainted, smg tube copied from a column). magFx swaps gunImg to -nohand during the reload and animates the -hand image (with the new mag clip) away and back. The cut script lives in the scratchpad (cut.py), not the repo.
- Dec 25o: the cut-outs now include the support hand's fingertips on the grip front (the grip under them is mirrored and softened), plus a {gun}-mag.webp of the whole magazine (removed from -nohand), so the whole mag drops and the new one comes in with the hand. rFlex adds a small grip-and-release motion. Video frames were made with page.clock plus paused CSS animations (rec2.js in the scratchpad).
- Dec 25p: hand cut-outs for all 5 guns (sniper and shotgun too). The pistol hand follows the trigger guard so the guard stays on the gun; the SMG/rifle hand no longer carries handguard metal; the shotgun and sniper behind-the-hand parts are rebuilt from bands and strips along the barrel or stock slope. Order: the mag drops first (0-26%), then the hand leaves (14-38%), brings the new mag (rNewMag2 from 34%) and pushes it in (55-58%). The shotgun hand pushes 2 shells into the port, then pumps. handsReady() only uses the cut-outs once the images are decoded.
- Dec 25q: sniper zoom / close-up hits. describePose also accepts a pose as human with no shoulders when the face is clear: nose and both eyes visibility > 0.8, eyes level, nose under the eyes and between them, ears (if seen) a sane width apart, and the mask > 120 on at least 3 of 4 face points (nose, eyes, forehead). Objects still fail (no confident face, empty mask); hitAt still needs seen >= 4. All guns use the same rule.
- Dec 26a: realistic reload = frame sequence. public/img/rl/{gun}-{n}.webp (640 px, made in the scratchpad from the Gemini hand photos, aligned keyframes + optical-flow tweens; RL table in main.js has frame count and key frames). loadRL(id) loads only the held gun's frames (setGun). magFx → rlPlay: body.rlvid drops #viewmodel down, #rlv (img next to #viewmodel, bottom-right) rises and plays the frames over reloadMs (key frames weigh 3×), then the gun comes back. Falls back to the old cut-out magFx while frames load.
- Dec 26b: reload frames are 2× denser (pistol/shotgun/sniper 40, rifle/smg 32, 600 px) and rlPlay crossfades two stacked imgs (.a/.b) so there are no jumps; rlon+rlvid are removed together at the end (no empty frame). Sniper sprites recoloured black (the green parts) to match the reload frames. A 3D route is in progress in the scratchpad (t3d/rl3d.html: Tripo GLB of the pistol with the right hand, slide/baseplate split by plane, WebXR generic left hand driven by custom FK, renders frames); not in the game yet.

## Dec 26c — 3D guns in game (pistol, smg, rifle, shotgun)
- Belal approved the 3D reload videos and asked to put them in the game.
- Frames are rendered from Tripo 3D models (scratchpad t3d: rl3d.html pistol, g3d.html other guns) with a transparent background, 960x540 webp in `public/img/rl/{gun}-{n}.webp`.
- The idle sprite `public/img/fp/{gun}.webp` is frame 0 of the same render, so idle → reload → idle has no jump or shape change.
- `G3` set in main.js: for these guns `#rlv` is moved inside `#viewmodel` and laid exactly over `#gunImg` (it moves with sway/recoil); the gun no longer drops away during reload. If the frames are not loaded yet, nothing old is shown (the old cut-out had a different shape).
- CSS `body.g3`: bigger box bottom-right (`min(74vw,132vh)`), muzzle `--mx/--my` from the 3D projection.
- Sniper stays on the old frames until its 3D model is made (scheduled task tomorrow when the free HF quota is back).
- Grenade: the landing spot is anchored to the world (compass heading + camera elevation from beta/gamma), so turning or tilting the phone moves it on screen instead of it following the camera; the blast uses its current screen spot.
- Dec 26d: face scan black screen on iPhone: front camera opens after a 350 ms pause once the rear camera is released, is checked for real (non-black) frames and retried once; the face models load only after the camera shows; «later» appears after 12 s no matter what. RL frames load one after another and other guns' frames are dropped from memory.
- Face scan faster: one faceFull pass per loop (no faceBox pre-pass), 60 ms between reads, inputSize 224 with looser size/centre/turn limits; a clear face (score ≥ 0.7) saves on the first read; face model files are prefetched (network only) 1.5 s after the app opens.
- Dec 26e: 3D guns no longer mix with the old reload: fpanim vmReload (tilt/scale) is skipped for G3; frames load every 4th first (whole reload playable early, partial play when ≥6 frames) and all 4 G3 guns preload one after another so the first reload after switching works.
- Dec 26f: smoother 3D reloads: 15 fps frames (every 2nd render frame, ~58–60 per gun), reload time follows the animation (G3_MS pistol 2800, smg/rifle/shotgun 2900; config.default reloadMs updated to match; client uses max(cfg, G3_MS)); frames fade at the top/left edge; after the rack pull the hand moves out and drops down out of view instead of flying up.
- Dec 26g: reload sounds follow the 3D motion (mag out / in click / rack back / forward; shotgun 2 shells + pump); faster reloads (G3_MS pistol 2300, others 2400; config defaults too); grenade anchor now uses the full device orientation (camera yaw + elevation from alpha/beta/gamma), so it stays put even without a compass; sniper reload is one smooth procedural move (no frame swap) until its 3D model exists.
- Dec 26h: real reload sounds (Belal approved): `public/audio/sfx/rl_{gun}.mp3`, each mixed to the gun's reload timing from CC0 recordings (Freesound via zees-games/fc-weapons handling cues: Sig P229 slide, Taurus mag release, AR-15 mag/charging handle, Remington 870 pump, SPAS-12 shells, Mosin Nagant bolt). audio.js `sfx.reload` plays them (rate fitted to the reload time), falling back to the synthesized clacks until loaded.
- Dec 26i: aim fix — hits needed the same person seen in 4 scans in a row and the count reset after one missed scan or a gap > 600 ms (slow phones never hit). Now 2 scans, gap up to 1.5 s, and the last seen people are remembered across one empty scan. Practice test: 0–4/8 → 7–8/8 on a person, 0/8 on a plain wall. Grenade: countdown moved small to the side (was fixed above the centre, looked like the grenade following you); after landing the grenade is drawn only if the motion sensor works and only while its spot is on screen.
- Dec 26j: Belal's video showed the grenade still glued to the screen on iPhone: no deviceorientation data reached the page. Now (1) pressing the grenade button asks iOS for motion permission again if no data, and (2) without the sensor the landing spot follows the camera image itself (flowStep: 96×54 grey frame, block match ±12/±8 px every 45 ms while a grenade is out). Tested with a panning fake camera: the grenade stays on the person and explodes there.
- Dec 29: hang fixes — face scan again uses the cheap faceBox every loop and the heavy faceFull (descriptor net) only once the face is in place, 150 ms between loops (the 60 ms faceFull-every-loop of Dec 26 overloaded iPhones); reload frames: only the held gun's frames stay in memory (others are dropped; no more preloading all 4 G3 guns = 240 images).
- Dec 29b: face scan faster: face models start loading as soon as the front camera plays (in parallel with the black-frame check); one clear read (score ≥ 0.55) saves.
- Dec 29c: aim: a shot anywhere inside the person's outline box (from body points, +10% above for the head) now counts as head/body even when the person mask is weak (dim light, dark clothes on iPhone). Still requires a confirmed human seen twice, so walls/lamps still don't hit (tested 8/8 person, 8/8 dim, 0/8 wall).
- Dec 29d: sniper is now 3D like the others (Belal's Tripo GLB, normalised ×0.525, rot +90°, tinted dark). Reload = mag swap + bolt rack (same anim.js timeline as rifle), 60 frames, 2600 ms; new rl_sniper.mp3 (mag out/in + bolt lift/back/fwd/down timed to it). GUN_IMG sniper muzzle .468/.579.
- Dec 29e: new zoom (ADS) for every gun: #adsGun full-screen sprite /img/fp/{gun}-ads.webp (3D gun from behind, sight exactly at screen centre; sniper lens punched transparent with reticle, rifle holo red dot). body.ads3d hides viewmodel/scope/xhair; reload exits zoom; kick on fire.
- Dec 29f: gun moves with the phone: fpanim sway bigger (±10%, follows the turn direction) and, when deviceorientation is missing (iPhone without permission), main.js measures camera-image motion (64×36 block match every 80 ms while playing) and feeds vmLook(). In zoom the 3D gun sprite sways at 25% so the sight stays centred. Pan test: +5% on right turn, −5% back.
- Dec 29g: face scan fast again: the whole face reader (loadFace) now loads in the background 1.2 s after the page opens, but only when the face scan is coming this visit (skipVisit false) — loading it mid-game slowed aim for a few seconds (caught by tests: 5/8). Scan went 10.5 s → 3.4 s. New test: 'face scan fast (<5s)'.
- Dec 29h: pistol zoom re-rendered (eye on the rear→front sight line, further back: view no longer blocked). Sway much stronger: ±15% move, tilts with the turn (sx*0.9), stays leaned while turning (decay 0.08^dt). Pan test: ±13%, ±11°.
- Dec 29i: red-dot sights (3D glass window + red dot, rds.js in scratchpad t3d) on the pistol, SMG and shotgun zoom sprites (Belal approved the pictures). In zoom the gun sways at 50% and tilts (st.sr*0.35).
- Dec 30: guns follow the phone (Belal's request): fpanim keeps `pos` (1 right, 0 middle, -1 left), moved by the real camera yaw (TURN = 20° from right to middle; it stays where you stop, no spring back). Side view on the right → from-behind view `#midGun` (`{gun}-mid.webp`) in the middle (body.gm) → mirrored side view on the left. During a reload it shows the side view. The knife only flips sides. In zoom the sight stays at the screen centre and the gun leans around it (--sk); the pistol has a straight picture `pistol-adsc.webp` for the middle and is mirrored on the left. The rifle holo lens was solid black: now a real see-through window. iPhone Home-Screen app: innerHeight is 59px short right after opening → fixViewport uses 100vh when isApp(). Tests: look.js.
- Jan 1: hang fixes + natural guns. (1) The Dec 30 right/middle/left flip (mid sprite, mirrored left, skew) looked strange and 'spun to the screen edge' → disabled (MID={}, turn() no-op): the gun stays right and moves/leans with the phone (full st.sx, st.sr); zoom sway 50%, no skew. (2) Startup memory: the page-open face preload (Dec 29g) could overlap the shirt camera — the known freeze → removed. Face reader split: loadFaceLite (detector+landmarks, ~0.2 s) starts the guide at once; loadFace adds the 6 MB recognition net in the background. (3) Reload frames load only once playing (+2.5 s) and are 800×450 (was 960×540, ~30% less memory). Tests: face finder <1 s, scan <13 s, look.js now checks the gun stays right and moves >3% on a 30° turn.
- Jan 1b: (1) real-looking sights: pistol RMR-style (t3d/rds2.js addRMR), smg+shotgun Aimpoint-Micro-style tube with turrets+mount (addMicro); re-rendered pistol/smg/shotgun-ads.webp with baked glowing dot. (2) calmer gun sway (tx ±7, ty ±5, tilt 0.35, smoothing dt*6). (3) reload while zoomed → zooms back after the reload (doReload backAds). Test: look.js 'zoom back after reload'.
- Jan 1c: (1) red hit-direction arrow (.hitDir in #dmgLayer, window.__hitDir(rel)): server 'hurt' now carries shooter pos {lat,lon,acc,hd}; client sends hd (compass heading) with 'pos'; bearing from GPS when far enough, else shooter heading+180; needs compassOk. (2) loading screen (scope design, Belal chose to add it): inline #boot in index.html, fades in only after 250 ms, self-advances to 92%, main.js end calls __bootDone, 15 s failsafe. Google Fonts CSS made non-blocking (media=print onload). Game entry unchanged (already instant with #aimLoad chip). Tests: loading screen goes away, hit arrow.
- Jan 1d: Belal wants the loading screen seen: #boot now shows immediately on every open, minimum 1.2 s, fills to 100%, then fades (~1.8 s total). look.js waits up to 4 s for it to go.
- Jan 1e: pistol zoom was yawed right (the model's slide top runs ~10° off its local z). t3d/adsp7.js fits the barrel line from the slide's top vertices (x = a0 + k·z), puts the RMR on it rotated to match, and looks down that line (extra yaw YW=-0.04). Re-rendered pistol-ads.webp.
- Jan 1f: Belal: gun in zoom always straight → #adsGun never rotates (rotate 0), --fl always 1, small translate only (sx*0.15, sy*0.4).
- Jan 1g: pistol zoom still leaned up-right (Belal). t3d/adsp8.js renders the slide alone (HIDE=1) and meas.py fits the centre-line slope; YW=-0.13 gives slope ~0, DX=0.038 centres it (cx 0). Final pistol-ads.webp from YW=-0.13 DX=0.038.
- Jan 2: (1) bullet line now starts at the gun's muzzle (#muzzle rect, or ADS_MZ px below centre in zoom) and travels to the target in 90 ms, impact marks when it arrives; zoom has its own flash #adsFlash below the sight. (2) Range: phones detect on a 384 px image so far people were missed. Without zoom, detection now crops the centre 2x (FAR_CROP=2; knife/grenade use full frame); coverScale() multiplies by cropZoom/vis.crop so screen↔detection mapping stays right; screenScale() (old formula) for camera-flow/sway. Far person 0/8 → 8/8. Knife unchanged (50 dmg = 2 stabs, close only). Tests: far/close person videos, parse.js (catches syntax errors node --check missed).
- Jan 2b: Belal: zoom flash covered the lens → #adsFlash moved left of the gun front (ADS_MZX px left: pistol -82, smg -115, rifle -150, shotgun -110, sniper -165), smaller; the zoom bullet line starts there too.
- Jan 2c: realistic shot (Belal approved the video): realShot() on the fx canvas — ~60 ms jagged flash (radial core + 5-7 spikes + forward tongue) at muzzlePt, 3-5 smoke puffs rising/growing 0.9 s, brass casing ejecting up-right with gravity+spin (shotgun red shell after 300 ms pump, sniper after 650 ms bolt). Glowing bullet line removed (real bullets are invisible); impact marks 30 ms after. Old #muzzle/#adsFlash blobs hidden (visibility) but kept for muzzle position.
- Jan 2d: FACE SCAN REGRESSION fixed. 3d027c5 removed the early face preload, so on a slow phone network the scan waited for the 6MB recognition net and the circle sat frozen ~10-15 s ("stuck / doesn't take my face"). Now: (1) faceGuide keeps following the face with the lite detector while the big net loads ("خليك ثابت… لحظة عم نجهّز"), never blocks; (2) the face files are prefetched (network only, no parse/GPU → no freeze) 4 s after page open via requestIdleCallback(go,{timeout}) — NOTE requestIdleCallback's 2nd arg must be an options object, a number throws. New test `faceslow.js` delays face_recognition_model.bin 8 s; old code failed it (13.8 s), new follows in ~3 s. Battery: phone idle detection gap 130→170 ms (aiming still 70), camera-motion sway sampling 80→110 ms.
