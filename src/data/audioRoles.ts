/**
 * What every audio file in the repository is (SITE UPGRADE PHASE F audit).
 *
 * Decided from the file and from where the site plays it, not from its name
 * (docs/SITE_UPGRADE_PHASE_F.md has the measurements). Two measures did most
 * of the work: how pitched the long-term spectrum is ("tonal", 0–1) and how
 * much of the energy is above 2 kHz ("hf"). The real ambiences are noise —
 * the alley's air, the night insects outside — with most of their energy up
 * high; every song sits low and is strongly pitched. The file called
 * `ambient.m4a` measures as a song (tonal 0.96, hf 0.03, a 134 BPM pulse),
 * and the site already plays it only as the radio's NIGHT station.
 *
 * Nothing here plays anything; src/systems/audio.ts does. This is the
 * record the tests hold the players to.
 */
export type AudioRole = 'AMBIENT' | 'MUSIC' | 'SFX' | 'UI' | 'UNUSED' | 'UNKNOWN'

export interface AudioFile {
  readonly role: AudioRole
  /** Where it plays, or why it does not. */
  readonly use: string
}

const A = '/assets/audio'

export const AUDIO_ROLES: Readonly<Record<string, AudioFile>> = {
  // ── AMBIENT: the air of a place. Noise, not tune (hf 0.93–0.96). ──
  [`${A}/ambience/alley.m4a`]: { role: 'AMBIENT', use: 'the alley, from ENTER until the shutter is up' },
  [`${A}/ambience/playground_night.m4a`]: { role: 'AMBIENT', use: 'outside, under the playground song (night insects)' },
  [`${A}/ambience/night_ambience.m4a`]: { role: 'AMBIENT', use: 'the stars page, after the first touch (crickets, soft night air) — ElevenLabs 11-26' },
  // ── MUSIC: one at a time. ──
  [`${A}/music/garage.m4a`]: { role: 'MUSIC', use: "the garage's own song; radio GARAGE 88.1 (no longer the rhythm game's, 11-30)" },
  [`${A}/ambient.m4a`]: { role: 'MUSIC', use: 'radio NIGHT 91.7 — a song despite its name (tonal 0.96, hf 0.03)' },
  [`${A}/sfx/radio_static_bed.m4a`]: { role: 'MUSIC', use: 'radio DOKKA NEWS 96.4 and STATIC 103.2: what the radio plays, so it takes the music slot' },
  [`${A}/music/playground.m4a`]: { role: 'MUSIC', use: 'outside (first edition only: 2.0 has no outside)' },
  [`${A}/music/archive.m4a`]: { role: 'MUSIC', use: 'the secret storage (first edition only: 2.0 has no archive)' },
  [`${A}/music/music_box.m4a`]: { role: 'MUSIC', use: "the archive's music box; takes the slot from the archive song while it plays (first edition only)" },
  // Each arcade game its own song (11-30) — before, all seven played on under the garage's.
  [`${A}/music/poko.m4a`]: { role: 'MUSIC', use: "game: story (POKO's puzzle, 2.0); mugunghwa (first edition) — POKO's theme" },
  [`${A}/music/snack.m4a`]: { role: 'MUSIC', use: "game: memory (RUKI's cards, 2.0); snack (first edition) — RUKI's snack errand" },
  [`${A}/music/parcel.m4a`]: { role: 'MUSIC', use: "game: bugs (NUNU's bug hunt, 2.0); parcel (first edition)" },
  [`${A}/music/tiny_office_tumbles.m4a`]: { role: 'MUSIC', use: "game: ideas (MOMO's idea catch) — 'Tiny Office Tumbles', crew music 07-20, first used 11-30" },
  [`${A}/music/moon_lantern_drift.m4a`]: { role: 'MUSIC', use: "game: starfall — 'Moon Lantern Drift', crew music 07-20, first used 11-30" },
  [`${A}/music/little_drawer_clue.m4a`]: { role: 'MUSIC', use: "game: treat (REVEN's treat hunt) — 'Little Drawer Clue', crew music 07-20, first used 11-30" },
  [`${A}/music/desk_morning.m4a`]: { role: 'MUSIC', use: "game: tidy (MOMO, 12-07; the rhythm game's song before it) — 'Dokkaebi Desk Morning', crew music 07-20, first used 11-30" },
  // ── UI: the machines answering a touch. Small. ──
  [`${A}/sfx/pc_on.m4a`]: { role: 'UI', use: 'the PC opens' },
  [`${A}/sfx/pc_click.m4a`]: { role: 'UI', use: 'PC desktop icons, back/open; the monitor beep' },
  [`${A}/sfx/tv_channel.m4a`]: { role: 'UI', use: 'the TV opens, a channel changes' },
  [`${A}/sfx/radio_tune.m4a`]: { role: 'UI', use: "the radio's knob, off → on, once" },
  [`${A}/sfx/ui_menu.m4a`]: { role: 'UI', use: 'a crew member\'s play menu opens; the nav\'s "more" menu opens' },
  [`${A}/sfx/ui_open.m4a`]: { role: 'UI', use: 'the sticker book opens (minihompy)' },
  [`${A}/sfx/notify.m4a`]: { role: 'UI', use: "today's visit stamp lands (minihompy)" },
  // ── SFX: things in the room and in the games. ──
  [`${A}/sfx/fridge_open.m4a`]: { role: 'SFX', use: 'the fridge opens' },
  [`${A}/sfx/drawer_open.m4a`]: { role: 'SFX', use: 'the records cabinet opens' },
  [`${A}/sfx/door_open.m4a`]: { role: 'SFX', use: 'the outside door, the secret door, the parcel game door' },
  [`${A}/sfx/paper.m4a`]: { role: 'SFX', use: 'workbench, wall pictures, records, archive papers' },
  [`${A}/sfx/shutter_open.m4a`]: { role: 'SFX', use: 'the shutter rising at ENTER, and leaving' },
  [`${A}/sfx/broom.m4a`]: { role: 'SFX', use: 'the broom sweeping' },
  [`${A}/sfx/crew_step_01.m4a`]: { role: 'SFX', use: "the crew's footsteps (one gate for all of them)" },
  [`${A}/sfx/star_get.m4a`]: { role: 'SFX', use: 'a star found; a game won' },
  [`${A}/sfx/secret_unlock.m4a`]: { role: 'SFX', use: 'the secret door unlocking' },
  [`${A}/sfx/lantern.m4a`]: { role: 'SFX', use: 'archive lanterns' },
  [`${A}/sfx/game_start.m4a`]: { role: 'SFX', use: 'a game starts' },
  [`${A}/sfx/game_fail.m4a`]: { role: 'SFX', use: 'a game lost' },
  [`${A}/sfx/stall_bell.m4a`]: { role: 'SFX', use: 'game: snack, the stall bell' },
  [`${A}/sfx/momo_jump.m4a`]: { role: 'SFX', use: 'game: parcel, MOMO jumps' },
  [`${A}/sfx/momo_run_1.m4a`]: { role: 'SFX', use: 'game: parcel, MOMO running (1 of 3)' },
  [`${A}/sfx/momo_run_2.m4a`]: { role: 'SFX', use: 'game: parcel, MOMO running (2 of 3)' },
  [`${A}/sfx/momo_run_3.m4a`]: { role: 'SFX', use: 'game: parcel, MOMO running (3 of 3)' },
  [`${A}/sfx/eat.m4a`]: { role: 'SFX', use: 'game: sneak, a bite' },
  [`${A}/sfx/eat_soft.m4a`]: { role: 'SFX', use: 'game: sneak, a small bite' },
  [`${A}/sfx/poko_turn.m4a`]: { role: 'SFX', use: 'game: sneak, POKO turns round (the cue)' },
  [`${A}/sfx/poko_step.m4a`]: { role: 'SFX', use: 'game: sneak, POKO steps' },
  // 2.0 (11-26, ElevenLabs Sound Effects, scripts/sfx_gen.mjs + sfx_finish.py):
  [`${A}/sfx/welcome_chime.m4a`]: { role: 'SFX', use: 'the first time the garage is entered in a visit' },
  [`${A}/sfx/keyboard_typing.m4a`]: { role: 'SFX', use: 'a crew member settles at the PC' },
  [`${A}/sfx/chair_scoot.m4a`]: { role: 'SFX', use: 'a crew member sits down (not on the sofa)' },
  [`${A}/sfx/cup_set.m4a`]: { role: 'SFX', use: 'a crew member sits on the sofa' },
  [`${A}/sfx/tools_clink.m4a`]: { role: 'SFX', use: 'a crew member settles at the workbench' },
  [`${A}/sfx/cat_meow.m4a`]: { role: 'SFX', use: 'REVEN is touched' },
  [`${A}/sfx/cat_purr.m4a`]: { role: 'SFX', use: 'REVEN is petted' },
  [`${A}/sfx/cat_cushion.m4a`]: { role: 'SFX', use: 'REVEN settles on a cushion' },
  [`${A}/sfx/pet_happy.m4a`]: { role: 'SFX', use: 'another crew member is petted' },
  [`${A}/sfx/guestbook_post.m4a`]: { role: 'SFX', use: 'a guestbook note is posted' },
  [`${A}/sfx/album_open.m4a`]: { role: 'SFX', use: 'the photo album viewer opens' },
  [`${A}/sfx/sticker_stick.m4a`]: { role: 'SFX', use: 'a sticker is earned (toast)' },
  [`${A}/sfx/star_select.m4a`]: { role: 'SFX', use: 'a star is chosen on the stars page' },
  [`${A}/sfx/star_twinkle.m4a`]: { role: 'SFX', use: 'the supporter-star preview changes shape, colour or size' },
  [`${A}/sfx/message_open.m4a`]: { role: 'SFX', use: "a star's message opens" },
  [`${A}/sfx/ideas_catch.m4a`]: { role: 'SFX', use: 'game: ideas, a bulb caught' },
  [`${A}/sfx/memory_flip.m4a`]: { role: 'SFX', use: 'game: memory, a card flips' },
  [`${A}/sfx/memory_match.m4a`]: { role: 'SFX', use: 'game: memory, a pair matches' },
  [`${A}/sfx/treat_sniff.m4a`]: { role: 'SFX', use: 'game: treat, a sniff' },
  [`${A}/sfx/story_place.m4a`]: { role: 'SFX', use: 'game: story, a piece placed' },
  [`${A}/sfx/rhythm_hit.m4a`]: { role: 'SFX', use: "game: tidy, a cassette put away (the rhythm game's hit before 12-07)" },
  [`${A}/sfx/starfall_catch.m4a`]: { role: 'SFX', use: 'game: starfall, a star caught' },
  [`${A}/sfx/bugs_squash.m4a`]: { role: 'SFX', use: 'game: bugs, a bug squashed' },
  [`${A}/sfx/game_clear.m4a`]: { role: 'SFX', use: 'an arcade game won' },
  [`${A}/sfx/round_tick.m4a`]: { role: 'SFX', use: 'each number of a game\'s "3, 2, 1"' },
  // ── UNUSED: kept, not played. ──
  [`${A}/sfx/shutter_close.m4a`]: { role: 'UNUSED', use: 'wired to leaveGarage() (src/app/world.ts), but nothing in 2.0 leaves the garage back to the alley yet (no exit object, onExit never called). Kept for that door. 11-26' },
  [`${A}/sfx/radio_static.m4a`]: { role: 'UNUSED', use: 'source of radio_static_bed (scripts/static_bed.py); same recording as radio_tune (correlation 0.995). ARCHIVE' },
}
