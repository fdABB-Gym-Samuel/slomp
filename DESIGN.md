---
name: slomp
description: A live song-guessing room dressed as a 7-inch single on a turntable.
colors:
  ink: "#151311"
  ink-raised: "#1d1a17"
  rule: "#3b342c"
  rule-strong: "#5b5145"
  cream: "#f3ead6"
  cream-muted: "#c8bea8"
  tangerine: "#ff7a1a"
  tangerine-text: "#ff8f3f"
  cobalt: "#2346d8"
  cobalt-text: "#8ea4ff"
  green: "#0e6b4a"
  green-text: "#3fcf8f"
  cherry: "#c8102e"
  cherry-text: "#ff6b80"
typography:
  display:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "clamp(4.5rem, 11vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.85
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  section:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
  catalogue:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "0.16em"
    fontFeature: "tnum"
  code:
    fontFamily: "Jost, Futura, Century Gothic, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.14em"
    fontFeature: "tnum"
rounded:
  field: "4px"
  tab: "12px"
  pill: "999px"
spacing:
  m: "8px"
  m2: "16px"
  m3: "24px"
  m4: "32px"
  m5: "40px"
  m6: "48px"
  m8: "64px"
components:
  button-cream:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-cream-hover:
    backgroundColor: "#fff8e8"
  button-phase:
    backgroundColor: "{colors.tangerine}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.cream}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-line-hover:
    backgroundColor: "{colors.ink-raised}"
  button-danger:
    backgroundColor: "{colors.cherry}"
    textColor: "{colors.cream}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-danger-hover:
    backgroundColor: "#dc1636"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cream}"
    rounded: "{rounded.pill}"
    height: "44px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.cream}"
    rounded: "{rounded.pill}"
    size: "40px"
  input:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.cream}"
    rounded: "{rounded.field}"
    height: "48px"
    padding: "0 12px"
  chip:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 6px 0 14px"
  status-ink:
    textColor: "{colors.cream}"
    rounded: "{rounded.pill}"
    height: "24px"
    padding: "0 10px"
  header-band:
    backgroundColor: "{colors.tangerine}"
    textColor: "{colors.ink}"
    height: "96px"
  dialog:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cream}"
    width: "448px"
  play-button:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "56px"
---

# Design System: slomp

## Overview

**Creative North Star: "The Seven-Inch Single"**

slomp is printed, not rendered. The ground is warm off-black press ink, one tangerine label ink floods the header band and the primary panels, and cream label print carries the text. Every surface reads like a record sleeve or a centre label: flat inks, crisp 2px rules, covers framed as plates, and metadata set as tracked catalogue lines. The round screen is a real 45 rpm single: the obscured cover is the centre label, each guess bracket is a track on the record, and the tonearm drops onto your current groove when you press play.

The system is built on one construction module (M = 8px). Gaps, control heights, panel padding and the record geometry are all multiples or halves of M, so the layout keeps the even rhythm of a printed label. One colour scheme runs through every phase: lobby, picking, playing and results all flood tangerine, and the other inks appear only as status and outcome signals.

It refuses the dark streaming-app clone (no blurred glass, no gradient glows, no neon accents) and generic SaaS cards (no rounded shadowed boxes nested in boxes). Panels are flat printed fields separated by rules, not lifted cards.

**Key Characteristics:**
- Warm off-black ground, one tangerine label ink, cream print.
- Jost geometric type, bold and tight in headings, with tracked uppercase catalogue lines for metadata.
- Flat inks and 2px rules; elevation only on the record itself.
- Pill buttons and chips, 4px fields, square panels.
- Covers always framed as plates, never sampled for colour.
- Spinning vinyl with a tonearm as the signature component.

## Colors

A press-ink palette: one warm black, one cream, one loud tangerine, and three signal inks held back for status and outcomes.

### Primary
- **Label Tangerine** (#ff7a1a): The label ink. Floods the header band, invite and create panels, the save bar, the start panel, the record's centre label and bracket pills, the selected-row accents and the progress fill. Text on it is always Press Ink. Its lighter text tint (#ff8f3f) is for tangerine text, warnings and urgency set directly on the ink ground.

### Secondary (signal inks)
- **Cobalt** (#2346d8): The picking status chip only. Text tint #8ea4ff.
- **Groove Green** (#0e6b4a): Correct guesses, the correct result plate, the playing status chip. Text tint #3fcf8f for connection dots, done counts and positive rank movement.
- **Cherry** (#c8102e): Wrong guesses, the results status chip, danger buttons and danger dialog headers. Text tint #ff6b80 for field errors and negative rank movement.

### Neutral
- **Press Ink** (#151311): The page ground, text on tangerine and cream, the selected tab.
- **Raised Ink** (#1d1a17): Inputs, the multiselect, your own row in player lists and standings.
- **Hairline** (#3b342c): 1px row dividers and track bars on the ink ground.
- **Control Rule** (#5b5145): 2px control borders, disabled dashed borders, empty-slot outlines, scrollbar thumb (3:1 against ink).
- **Label Cream** (#f3ead6): Primary text, the cream button, selected segmented option, chips, section rules and the focus ring.
- **Faded Cream** (#c8bea8): Secondary text, hints, table headings, inactive segmented options.

### Named Rules
**The One Label Rule.** Every phase floods the same tangerine. The `data-phase` hooks remain, but they all resolve to tangerine; a phase never changes the band colour.

**The Ink Tint Rule.** A saturated ink is a fill, never text on the ink ground. Text on Press Ink uses the `-t` tint of that ink (tangerine #ff8f3f, cobalt #8ea4ff, green #3fcf8f, cherry #ff6b80), each at least 4.5:1.

**The Signal Rule.** Green and cherry mean correct and wrong (cherry also means danger). Don't use them as decoration.

## Typography

**Font:** Jost (self-hosted variable woff2, weights 500 to 700, latin and latin-ext subsets), falling back to Futura and Century Gothic. A geometric sans with record-sleeve character. Body runs at 500, controls and labels at 600, headings at 700. No second family.

### Hierarchy
- **Display** (700, clamp(4.5rem, 11vw, 6rem), line-height 0.85, -0.04em): The home masthead only.
- **Headline** (700, 2 to 4rem, line-height 1, -0.03em): Reveal credit title (3rem), result-plate score (4rem), round timer (3rem), start panel (2.5rem), create panel and result headings (2rem).
- **Title** (700, 1.5rem, line-height 1.1, -0.02em): Room name in the band, dialog headers, "your song".
- **Section** (700, 1.25rem): Section heads above a 2px cream rule.
- **Wordmark** (700, 1.75rem, -0.04em, lowercase "slomp"; 1.375rem below 720px).
- **Body** (500, 1rem, line-height 1.45): Default text. Hints and descriptions drop to 0.8125rem at line-height 1.5, capped at 58 to 62ch.
- **Label** (600, 0.875rem): Field labels, small buttons, error lines.
- **Catalogue** (600, 0.75rem, 0.16em tracking, uppercase, tabular numerals): Metadata lines that sit beside or inside their subject: the room's catalogue number in the band, the live count inside the public-rooms heading, table column heads (0.14em to 0.16em).
- **Code** (700, 2.25rem, 0.14em, tabular): The join code. The join input uses 1.375rem at 0.24em.

### Named Rules
**The Tabular Rule.** Every number that can change (scores, timers, counts, brackets, ranks, codes) uses tabular lining numerals.

**The Catalogue Rule.** Tracked uppercase is for metadata a record label would print (catalogue numbers, column heads, live counts), set inline or beside its subject. It never sits above a heading as a kicker.

## Layout

Everything derives from M = 8px (`--m`). Spacing in use: 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64px, almost always written as `calc(n * var(--m))`.

- **Container:** `.wrap`, max 1312px, 40px side padding (16px at 720px and below). Main content: 32px top, 80px bottom (home: 56px top).
- **Band:** A full-bleed header grid (wordmark | room | meta), at least 96px tall. Lobby tabs hang from its bottom edge.
- **Two-column screens:** Lobby 1.7fr / 1fr, picking 1.6fr / 1fr, settings 1fr / 1fr, all with 48px gaps. Round: a 620px record column plus a side column with a 64px gap, max 1200px. Reveal 1.05fr / 1fr with a 56px gap. Results 440px / 1fr.
- **Breakpoints:** 1180px (reveal credit stacks), 900px (every two-column grid stacks; on the round screen the side column reorders to timer, guess, attempts, skip), 720px (tighter padding, band wraps, tables collapse into grid rows).
- **Rows:** Lists are ruled rows (1px hairline) of 64px (players, standings) or 48 to 52px (attempts, listbox), never cards.

## Elevation & Depth

Flat. The interface has no box shadows; depth comes from ink layering (Press Ink, then Raised Ink) and from rules. `box-shadow` appears only as an inset 2px ring marking your own row or the previewing result, which is a border technique, not elevation.

The record is the one physical object and the only thing with depth: an offset translucent black disc beneath it, a faint sheen gradient across the grooves, and a soft drop shadow under the tonearm.

**Shadow Vocabulary:**
- **Self ring** (`inset 0 0 0 2px var(--cream)`): your row in players, standings and the scoreboard.
- **Preview ring** (`inset 0 0 0 2px var(--tangerine-t)`): the search result whose preview is playing.
- **Tonearm** (`drop-shadow(4px 8px 6px rgba(0,0,0,.45))`): the tonearm only.
- **Scrim** (`rgba(10,9,8,.78)`): behind dialogs. No blur.

### Named Rules
**The Flat Print Rule.** UI surfaces never lift. If a panel needs separation, give it a flood, a 2px rule or Raised Ink, not a shadow.

## Shapes

Three radii. Pills (999px) for every button, chip, status ink, tag, switch and segmented control. 4px for text fields, the multiselect, the bracket editor and keyboard hints. 12px top corners for lobby tabs only. Panels, floods, dialogs, plates and result plates are square.

Borders are 2px solid for controls and section rules (cream under section heads, the deck and the meta row), 1px hairlines between rows, and 2px dashed for anything disabled, read-only or empty (disabled buttons and inputs, read-only chips, empty states, open pick slots).

Covers are always framed as **plates**: Press Ink behind, a 1px cream border, 3px inset (6px on the reveal credit), image set to `object-fit: cover`.

## Components

### Buttons
Printed pills. 44px tall (32px small, 56px large), 20px horizontal padding, Jost 600 at 1rem, 2px border, an 8px gap to a 16 to 20px icon. Pressing nudges them 1px down.
- **Cream** (primary on ink): Label Cream fill, Press Ink text; hover #fff8e8.
- **Phase:** tangerine fill, ink text; hover mixes 14% cream.
- **Line** (secondary): transparent, cream text, Control Rule border; hover cream border on Raised Ink.
- **Danger:** Cherry fill, cream text; hover #dc1636.
- **On-phase** (on a tangerine flood): transparent with an ink border, inverting to ink on hover.
- **Ink** (on tangerine): Press Ink fill, cream text; hover #000.
- **Text:** Faded Cream text, no border; hover cream.
- **Disabled:** transparent, Faded Cream text, 2px dashed Control Rule border.
- **Icon button:** 40px circle with a Control Rule border; when pressed or expanded it fills cream with ink text.
- **Focus:** a 3px cream outline offset 2px, switching to ink inside tangerine floods.

### Inputs
Flat 48px fields on Raised Ink with a 2px Control Rule border and a 4px radius. Placeholder #a59a85. Hover border #7d7161; focus turns the border cream and adds a 3px tangerine-tint outline. Errors turn the border cherry tint and add a 600-weight cherry line with an alert icon below. Disabled fields go dashed and transparent. Leading icons sit 14px in. The guess field is 56px at 1.125rem with a matching 56px icon button.

### Switch, segmented, range
- **Switch:** a 44×24 pill track with a 16px thumb; when checked the track is tangerine and the thumb ink. Disabled goes dashed.
- **Segmented:** a 2px Control Rule pill containing 34px pill options; the selected option is cream on ink. Read-only goes dashed.
- **Range:** a 4px track filled cream to the value, with an 18px cream thumb. The bracket preview scrubber uses a tangerine fill and a cream thumb with a 3px tangerine border.

### Chips and status inks
- **Chip:** a 32px cream pill with ink text and a 24px circular remove button. Read-only chips are transparent with a Control Rule border.
- **Status ink:** a 24px pill in the phase signal ink (lobby tangerine/ink, picking cobalt, playing green, results cherry, all with cream text except lobby).
- **Tag:** a 22px outlined pill at 0.75rem. "lead" fills tangerine, "you" outlines cream, "warn" outlines tangerine tint.
- **Band pill:** a 28px pill with a currentColor border; the solid version inverts to ink with tangerine text and a status dot.
- **Outcome marks** (attempt rows and feed results): wrong is cherry with cream, hint is tangerine with ink, correct is green with cream, skip is outlined in Control Rule.

### Panels
- **Section head:** a Section-size heading and a muted side note above a 2px cream rule, 12px under the text and 16px before the content.
- **Flood:** a tangerine panel with ink text and 24px padding. Inside it hints and muted text turn ink and focus rings turn ink.
- **Save bar:** a sticky tangerine strip at least 72px tall at the bottom of settings.
- **Empty / read-only note / help:** 2px bordered or dashed boxes on the ink ground, never filled cards.

### Dialog
Square and flat. 448px wide max, Press Ink with a 2px cream border, rising 12px over 240ms above a 78% ink scrim. The header is a tangerine flood with a 1.5rem title (cherry with cream in the danger variant). The body has 24px padding with Faded Cream text, and the actions sit right-aligned in the footer.

### Navigation
The header band holds the wordmark, the room name after a 2px divider with its catalogue line, the meta pills and a Leave on-phase button. Lobby tabs are 48px, 600 weight, with 12px top corners. The selected tab is ink with cream text, so it joins the page below; hovering an unselected tab tints it 12% ink. Count badges are outlined pills, and an unsaved dot marks a tab with unsaved changes.

### Signature: The Record
An SVG 7" single at 480 units: a near-black vinyl (#0d0c0b) with faint white groove lines. Each bracket is a track band on the record, with the longest clip on the outer track. The tangerine centre label carries the obscured cover and ink label print, and tangerine bracket pills run at 12 o'clock. The guessers' markers are lettered circles in their outcome inks. The record spins up to 45 rpm through the Web Animations API (600ms up, 900 to 1400ms down), and the cream-headed tonearm swings onto the current bracket's groove. Under reduced motion it doesn't spin. The deck below holds a 56px cream Play pill with a 40px tangerine key, a tabular clock and the volume range.

## Do's and Don'ts

### Do:
- **Do** derive every gap and control size from M = 8px (`calc(n * var(--m))`).
- **Do** flood tangerine (#ff7a1a) for the header band and primary panels on every phase, with Press Ink (#151311) text.
- **Do** use the `-t` tint for any signal-coloured text on the ink ground.
- **Do** separate content with 2px cream section rules and 1px hairlines (#3b342c) instead of cards.
- **Do** frame every cover as a plate (1px cream border, 3px inset).
- **Do** use tabular numerals for every score, timer, count and code.
- **Do** mark disabled, read-only and empty states with a 2px dashed Control Rule border.
- **Do** switch focus rings to ink inside tangerine floods.

### Don't:
- **Don't** give UI surfaces drop shadows, glass blur or gradient glows; the record is the only object with depth.
- **Don't** nest cards in cards or round panels; panels stay square and flat.
- **Don't** change the band colour per phase.
- **Don't** use green or cherry for anything but correct, wrong or danger.
- **Don't** sample cover art for theme colour.
- **Don't** set tracked uppercase as a kicker above a heading; catalogue lines sit inline with their subject.
- **Don't** add a second typeface or use Jost below weight 500.
- **Don't** use icon glyphs or emoji; icons are inline Lucide-geometry SVGs with a 2px stroke.
