// sfx_data.js — WHAT PLAYS AND HOW LOUD (since b1105hk). Written by the listening site's own tool from its mixer (its fold 13), not
// by hand: every level is the one the user set by ear there (but for one track's line, combat_4 below, b1105jv). The tool is kept
// with the site, outside this repository; a level changed here holds only until the table is next written, so a lasting change is
// made on the site.
// A sound: its file under public/ without the extension, the extension it has on the release lines (the PT site serves every
// one as .wasm), and the level it plays at, of the game's volume. Several sounds may be one file at different levels.
export const SFX_VOLUME = 0.7;
export const SFX_SOUNDS = {
  shot_unit1: {"file": "sfx/m4_shot", "ext": ".mp3", "level": 0.28664},
  shot_unit9: {"file": "sfx/famas_shot_a", "ext": ".mp3", "level": 0.34448},
  shot_unit14: {"file": "sfx/ak47_shot_c", "ext": ".mp3", "level": 0.26344},
  shot_unit22: {"file": "sfx/hk_shot", "ext": ".mp3", "level": 0.15288},
  shot_unit4: {"file": "sfx/ump_shot_b", "ext": ".mp3", "level": 0.3176},
  shot_unit13: {"file": "sfx/ppsh_shot", "ext": ".mp3", "level": 0.1808},
  shot_unit15: {"file": "sfx/mpx_shot", "ext": ".mp3", "level": 0.22536},
  shot_unit17: {"file": "sfx/ump_shot_a", "ext": ".mp3", "level": 0.86884},
  shot_unit2: {"file": "sfx/shotgun_shot_e50l", "ext": ".mp3", "level": 0.271746},
  shot_unit11: {"file": "sfx/shotgun_shot_e50l", "ext": ".mp3", "level": 0.271746},
  shot_unit18: {"file": "sfx/shotgun_shot_e50l", "ext": ".mp3", "level": 0.271746},
  shot_unit12: {"file": "sfx/m249_shot_a", "ext": ".mp3", "level": 0.19556},
  shot_unit5: {"file": "sfx/negev_shot_b", "ext": ".mp3", "level": 0.32254},
  shot_unit21: {"file": "sfx/rifle3C_e60l", "ext": ".mp3", "level": 0.245016},
  shot_unit10: {"file": "sfx/m14_shot_body", "ext": ".mp3", "level": 0.20236},
  shotown_unit10: {"file": "sfx/m14_shot_ring", "ext": ".mp3", "level": 0.20236},
  shot_unit7: {"file": "sfx/implaser_shot_a_s100", "ext": ".mp3", "level": 0.9924},
  shot_unit20: {"file": "sfx/kar98_shot_e50l", "ext": ".mp3", "level": 0.4316},
  bolt_unit20: {"file": "sfx/kar98_bolt", "ext": ".mp3", "level": 0.8},
  shot_unit3: {"file": "sfx/scout_shot", "ext": ".mp3", "level": 0.31746},
  kei_charge: {"file": "sfx/kei_charge_a", "ext": ".mp3", "level": 0.16},
  kei_quick: {"file": "sfx/keib_quick_b_s100", "ext": ".mp3", "level": 0.67824},
  kei_full: {"file": "sfx/keib_full_b_s100", "ext": ".mp3", "level": 0.62796},
  shot_unit19: {"file": "sfx/awp_shot", "ext": ".mp3", "level": 0.2},
  bolt_unit19: {"file": "sfx/awp_bolt", "ext": ".mp3", "level": 0.4},
  reload_kei: {"file": "sfx/kei_recharge_c", "ext": ".mp3", "level": 0.4},
  reload_mg: {"file": "sfx/m249_reload", "ext": ".mp3", "level": 0.1684},
  reload_sniper: {"file": "sfx/awp_reload", "ext": ".mp3", "level": 0.5},
  reload_mag: {"file": "sfx/mag_reload", "ext": ".mp3", "level": 0.5},
  shell: {"file": "sfx/shotgun_shell", "ext": ".mp3", "level": 0.5},
  scope: {"file": "sfx/scope_in", "ext": ".mp3", "level": 0.5},
  step_1: {"file": "sfx/walk_1", "ext": ".mp3", "level": 0.364},
  step_2: {"file": "sfx/walk_2", "ext": ".mp3", "level": 0.364},
  step_3: {"file": "sfx/walk_3", "ext": ".mp3", "level": 0.364},
  step_4: {"file": "sfx/walk_4", "ext": ".mp3", "level": 0.364},
  step_5: {"file": "sfx/walk_5", "ext": ".mp3", "level": 0.364},
  run_1: {"file": "sfx/walk_1", "ext": ".mp3", "level": 0.364},
  run_2: {"file": "sfx/walk_2", "ext": ".mp3", "level": 0.364},
  run_3: {"file": "sfx/walk_3", "ext": ".mp3", "level": 0.364},
  run_4: {"file": "sfx/walk_4", "ext": ".mp3", "level": 0.364},
  run_5: {"file": "sfx/walk_5", "ext": ".mp3", "level": 0.364},
  dodge: {"file": "sfx/axe_swing", "ext": ".wav", "level": 0.351},
  jump: {"file": "sfx/cs_jump", "ext": ".mp3", "level": 0.195},
  land: {"file": "sfx/cs_land", "ext": ".mp3", "level": 0.26},
  hit: {"file": "sfx/hitmarker", "ext": ".wav", "level": 0.396},
  hurt: {"file": "sfx/hurt_punch", "ext": ".wav", "level": 0.72},
  // the shield's block (main.js blockSfx; PT b1105lu to b1105lx, here b1105ly; user 2026-11-28, with the recording: "Trim and use this shield block sound",
  // "there's a tearing sound at the beginning ... Try to remove that part", "tune the SB sound same volume as target-hit and getting-hit HUD sound"): two
  // lines written by hand — the listening site of that day has the same two rows (打到盾牌, 用盾擋下), a slider at 100 = these levels. One recording, a helmet
  // hit cut to start at its ring (0.36 s), at the level where it reads as loud as the sound it stands in for on a meter with the ear's quickness (K-weighted,
  // the 'Fast' 125 ms, the highest reading): the hit hint at 0.396 reads -23.3, the being-hit sound at 0.72 reads -18.6.
  block_hit: {"file": "sfx/shield_block", "ext": ".wav", "level": 0.14},
  block_hurt: {"file": "sfx/shield_block", "ext": ".wav", "level": 0.24},
  // the skill's press (client skills.js, main.js playSkillSound; PT b1105nv to b1105oc, here b1105od; user 2026-12-01: "Crop and extract
  // the sound effect that starts around 6 to 7 sec from this mp3. Put it on sound test board site for skill activation sound.", then of the
  // two cut: "Use sample B for sound effect."): a line written by hand, as the shield's are — the cut from 7.655 s, 2.745 s long, faded in
  // and out, at the level PT played it: 0.37 of the game's volume, as loud as the sniper's shot and the round's start. Heard from the
  // unit's place, as a shot is.
  skill_on: {"file": "sfx/skill_on", "ext": ".mp3", "level": 0.37},
  kill: {"file": "sfx/kill_2", "ext": ".mp3", "level": 0.4875},
  intro_team: {"file": "sfx/kill_2", "ext": ".mp3", "level": 0.4875},
  intro_start: {"file": "sfx/kill_1", "ext": ".mp3", "level": 0.4875},
  ui: {"file": "sfx/ui_main", "ext": ".wav", "level": 0.5},
  ui_small: {"file": "sfx/fx_ui_a", "ext": ".wav", "level": 0.5},
  ui_pause: {"file": "sfx/fx_ui_c", "ext": ".mp3", "level": 0.5},
};
// a unit's sounds (main.js THE UNIT'S SOUNDS): shot; shotOwn = the part of the shot that the unit's own player alone hears, added
// to it sample for sample (the two are one recording's halves); bolt, boltDelayMs after a shot that leaves rounds, boltCut = stopped by the
// unit's next shot; reload, at each of reloadAtMs after a reload's start; shell = the round going in, on every ammo gain;
// charge / quick / full = a beam unit's charge, the shot of a cancelled charge, the full beam; scope = at a charge's start, for
// the player whose unit it is
export const SFX_UNITS = {
  unit1: {"shot": "shot_unit1", "reload": "reload_mag", "reloadAtMs": [500]},
  unit9: {"shot": "shot_unit9", "reload": "reload_mag", "reloadAtMs": [500]},
  unit14: {"shot": "shot_unit14", "reload": "reload_mag", "reloadAtMs": [500]},
  unit22: {"shot": "shot_unit22", "reload": "reload_mag", "reloadAtMs": [500]},
  unit4: {"shot": "shot_unit4", "reload": "reload_mag", "reloadAtMs": [500]},
  unit13: {"shot": "shot_unit13", "reload": "reload_mag", "reloadAtMs": [500]},
  unit15: {"shot": "shot_unit15", "reload": "reload_mag", "reloadAtMs": [500]},
  unit17: {"shot": "shot_unit17", "reload": "reload_mag", "reloadAtMs": [500]},
  unit2: {"shot": "shot_unit2", "shell": "shell"},
  unit11: {"shot": "shot_unit11", "shell": "shell"},
  unit18: {"shot": "shot_unit18", "reload": "reload_mag", "reloadAtMs": [500]},
  unit12: {"shot": "shot_unit12", "reload": "reload_mg", "reloadAtMs": [140]},
  unit5: {"shot": "shot_unit5", "reload": "reload_mg", "reloadAtMs": [140]},
  unit21: {"shot": "shot_unit21", "reload": "reload_mg", "reloadAtMs": [140]},
  unit10: {"shot": "shot_unit10", "shotOwn": "shotown_unit10", "reload": "reload_mag", "reloadAtMs": [500]},
  unit7: {"shot": "shot_unit7", "shell": "shell"},
  unit20: {"shot": "shot_unit20", "bolt": "bolt_unit20", "boltDelayMs": 500, "boltCut": true, "reload": "reload_mag", "reloadAtMs": [500]},
  unit3: {"shot": "shot_unit3", "scope": "scope", "reload": "reload_sniper", "reloadAtMs": [500]},
  unit6: {"charge": "kei_charge", "quick": "kei_quick", "full": "kei_full", "reload": "reload_kei", "reloadAtMs": [0]},
  unit19: {"shot": "shot_unit19", "bolt": "bolt_unit19", "boltDelayMs": 500, "boltCut": false, "scope": "scope", "reload": "reload_sniper", "reloadAtMs": [500]},
};
export const SFX_SHELL_LEAD_MS = 361;   // the round's sound is started this long before the gain: its click falls on it
// the music: a track's file, the place it belongs to, its level (the tracks brought to one loudness, times where music stands)
export const BGM_TRACKS = {
  menu_1: {"file": "bgm/menu_1", "ext": ".mp3", "place": "menu", "level": 0.15},
  menu_2: {"file": "bgm/menu_2", "ext": ".mp3", "place": "menu", "level": 0.1932},
  menu_3: {"file": "bgm/menu_3", "ext": ".mp3", "place": "menu", "level": 0.13064},
  char_1: {"file": "bgm/char_1", "ext": ".mp3", "place": "char", "level": 0.12328},
  char_2: {"file": "bgm/char_2", "ext": ".mp3", "place": "char", "level": 0.1432},
  char_3: {"file": "bgm/char_3", "ext": ".mp3", "place": "char", "level": 0.08832},
  combat_1: {"file": "bgm/combat_1", "ext": ".mp3", "place": "combat", "level": 0.12328},
  combat_2: {"file": "bgm/combat_2", "ext": ".mp3", "place": "combat", "level": 0.1368},
  combat_3: {"file": "bgm/combat_3", "ext": ".mp3", "place": "combat", "level": 0.12472},
  // combat_4 (b1105jv, 2026-11-22; user, with the file: "Add this BGM to one of those randomly picked for battle. There should be four of
  // them now including this new one."): the one line of this table written by hand — the listening site was put away by then. Its rule is
  // kept: the site brought every track to one loudness (a level of 0.1875 at -11.5 LUFS, the measure ffmpeg's ebur128 gives, which reads
  // the site's own figure for each of the ten) and the game plays them at 0.8 of that (b1105il). This track reads -7.8 LUFS: 0.1225 on
  // the site's scale, 0.098 here.
  combat_4: {"file": "bgm/combat_4", "ext": ".mp3", "place": "combat", "level": 0.098},
  game_end: {"file": "bgm/game_end", "ext": ".mp3", "place": "end", "level": 0.10496},
};
export const BGM_SOFT = [["menu", "char"], ["end", "menu"]];   // the pairs of places between which the change is a cross-fade; any other change is a cut
export const BGM_FADE_MS = 1500;
