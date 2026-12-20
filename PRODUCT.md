# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Small groups of friends playing together remotely, usually on laptops in the evening, while talking over a voice call (Discord or similar). One person creates a room and shares a code or link in the chat; the others join in seconds. Phones must work as a first-class target too: some players join from a phone.

## Product Purpose
slomp is a real-time multiplayer song-guessing game in the browser. Players hear a very short audio clip and try to name the song; every wrong guess or skip lengthens the clip (the "brackets"). The shorter the clip you need, the more points you get. Success is a game night that starts fast, stays readable at a glance, and keeps everyone in sync.

## Positioning
Unlike single-player daily guessers (Heardle, Songless), slomp is a live room: friends pick songs for each other (classic mode) or guess server-drawn chart hits together (random mode), and everyone sees the game advance at the same moment. The picker of a song watches the others' guesses live.

## Operating Context
- Played alongside a voice call; people talk while playing, so the screen should be glanceable rather than demanding reading.
- Invite flow: copy code or link, paste into a group chat.
- Sessions run a few minutes to an hour; rooms are ephemeral.

## Capabilities and Constraints
- No accounts. Identity is a temporary name (3 to 32 characters) bound to a room via a session cookie.
- Home: create a room, join by code (up to 8 chars), browse live public rooms (status lobby/picking/playing/results, mode, host, player count, songs, cleanup countdown for empty rooms, spectate when a game is in progress).
- Room phases: lobby, selecting (classic only), playing, round intermission, results, then restart back to lobby.
- Leader role: edits settings, room name, public/private visibility, promotes and kicks players, starts the game, returns to lobby. Automatic leader succession.
- Settings: game mode (classic/random), random song count, songs per player, min popularity (0 to 100), required artists, guess brackets in seconds (ascending list, e.g. 0.5, 1, 2.5, 5, 15, 30), album art on/off, unblur on/off, reveal effect (blur/pixelate) with per-bracket strength, hint field (none/artist/album), intermission seconds, round time limit, lock room after lobby.
- Selecting: search Deezer, preview 30s clips, pick up to the quota, remove picks; players list shows submission progress; leader starts when everyone is ready (at least 2 active players).
- Playing: play/pause the current bracket's clip, a bracket progress bar, an obscured cover that sharpens per bracket, search-to-guess with keyboard navigation, skip, own attempt history (correct / hint matched / wrong / skipped), round timer. The picker sees others' attempts live; spectators wait for the next game. Volume control persists.
- Intermission: reveals title, artist and cover, plays the preview, and animates the standings reordering with rank changes and points gained; counts down to the next round or final results.
- Results: final ranked scoreboard; leader restarts.
- Players can be disconnected with an auto-leave countdown, renamed inline, or marked as spectating.
- Music comes only from Deezer's public API; clips are server-trimmed.

## Brand Commitments
- Name: "slomp" (lowercase).
- Credit artists clearly: artist, title and cover are shown prominently when a song is revealed (ethics principle from Planering.md).

## Evidence on Hand
No real testimonials, stats or player counts. Covers and track data come live from Deezer; prototypes use mock data labeled synthetic.

## Product Principles
1. Get friends into a room in seconds: codes and links over forms.
2. Glanceable while talking: state of the game readable without reading paragraphs.
3. Fairness is visible: everyone sees the same moment; anti-cheat is server-side, not UX friction.
4. Credit the music: the reveal honours the artist.

## Accessibility & Inclusion
Phones are first class. Keyboard-driven guessing (arrow keys, Enter) must be preserved.
