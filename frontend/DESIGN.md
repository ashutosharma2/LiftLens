---
version: alpha
name: LiftLens
description: A plain web app with one bold element, a poster for every check-in, that measures shoulder-to-waist ratio from front photos and tracks it against the user's own baseline.

colors:
  ground: "#DCDEDB"
  paper: "#EEEFE9"
  ink: "#121314"
  muted: "#484C4B"
  faint: "#5A5F5D"
  edge: "#747A77"
  line: "#B7BBB7"
  red: "#F0472A"
  blue: "#2546D2"
  yellow: "#F6C927"
  error: "#B0260F"
  guide-ready: "#45D6A0"
  guide-near: "#F2C14E"
  guide-far: "#F2762E"

typography:
  heading:
    fontFamily: Archivo
    fontSize: clamp(28px, 19px + 2.4vw, 48px)
    fontWeight: 800
    fontStretch: 118%
    lineHeight: 1.06
    letterSpacing: -0.02em
  reading:
    fontFamily: Archivo
    fontSize: 72px
    fontWeight: 900
    fontStretch: 125%
    lineHeight: 0.9
    letterSpacing: -0.04em
  section:
    fontFamily: Archivo
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.4
  body-lg:
    fontFamily: Archivo
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: Archivo
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.625
  body-sm:
    fontFamily: Archivo
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: Archivo
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.5

rounded:
  none: 0px
  full: 9999px

spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 20px
  xl: 32px
  2xl: 56px
  gutter-mobile: 20px
  gutter-desktop: 32px
  container-max: 1152px

motion:
  poster-move:
    duration: 350ms
    timingFunction: cubic-bezier(0.2, 0.8, 0.2, 1)

components:
  page:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    padding: 0 20px
    height: 48px
  button-secondary:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    padding: 0 20px
    height: 48px
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: 0 14px
    height: 48px
  notice-info:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  notice-flag:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.ink}"
  notice-error:
    backgroundColor: "{colors.error}"
    textColor: "{colors.paper}"
---

# LiftLens

## Overview

LiftLens is a web app for people who train and want to know whether their shape is really changing. The user takes three front photos. The browser finds the body's outline, reads the width of the shoulders and the waist, and saves one number: shoulder width divided by waist width, for example 1.72. Later check-ins are compared with the user's own first one.

It is not a workout tracker, a form checker or a calorie app.

The signature element is the poster. Every check-in has one, and they are the only loud thing in the app. Everything around them is plain: ink on grey, square corners, black rules. If a screen needs more interest, the answer is a bigger poster, not more decoration. The reasons are in [ADR-014](../docs/adr/014-posters-and-a-plain-app.md).

### What the product can and can't show

Designs must use only data the app has:

- One score per check-in: the shoulder-to-waist ratio, shown with two decimals. Plausible values run from 0.8 to 3.0; most people fall between 1.3 and 1.9.
- Percent change against the user's baseline (their first check-in) and against the previous check-in.
- A noise band of ±6.2%. A smaller change is reported as "No clear change".
- A status: baseline, increased, decreased, no clear change or flagged.
- The date, a one-sentence explanation, and the formula with its inputs.

It has no body-fat estimate, muscle scores, symmetry score, points out of 100, weight, calories, streaks, rankings, side or back photos, stored photos, social features or AI chat. It doesn't know any length in centimetres.

### Screens

1. Sign in and sign up. The question "How wide are your shoulders next to your waist?", three short facts, the anatomical figure with a "Try a ratio" slider, and the form. A credit for the muscle model sits under the figure, because visitors can't open Settings.
2. Overview. The latest poster at full size, what it means in one headline and one sentence, and the earlier posters below.
3. Check-in. Setup tips and a picture of the setup, the live camera with a body outline and a 10-second countdown, photo review, measuring on the device, then the three readings and their average in a table before saving.
4. Check-in report. The poster stays in view on the left. On the right: the headline, both changes on rulers, what was measured on the anatomical figure, the formula with its inputs, and how certain it is.
5. Progress. The chart, two posters side by side to compare, and every check-in in a list.
6. Settings. Name, password, animations, privacy, data download, sign out and credits, as rows divided by rules.

## Posters

A poster shows the ratio in heavy digits and the two measured widths as strips of tape. The waist strip is one waist long and the shoulder strip as many waists as the ratio, both on one centre line, with ten marks to a waist. It is 3 wide by 4 high and drawn as SVG in `src/poster/`.

The status from the server picks the colours and the layout. Two layouts per status alternate with the check-in number, except for the baseline and flagged ones.

| Status | Ground | Strips | Number |
|---|---|---|---|
| Baseline | Paper | Ink | Ink, along the bottom |
| No clear change | Blue, or paper | Paper on blue, or blue | Paper and turned up the side, or ink along the top |
| Increased or decreased | Red, or paper | Paper on red, or ink | Ink along the bottom, or red along the top |
| Flagged | Yellow | Ink, dashed outlines only | Ink, struck through in red |

After a change, both ends of the shoulder strip mark the difference from the baseline: solid when the shoulders are wider, a dashed outline when they are narrower. Both use the same colour, ink on red and red on paper.

Rules for any new poster:

- It illustrates a check-in and is never evidence of progress. The verdict comes from the server.
- Rises and falls look the same apart from the strip itself.
- The strips are always at the real ratio. Posters share one scale up to a ratio of 1.9; a wider one shrinks to fit.
- A person in a photo is never stretched and gets no contrast boost.
- Without a photo, show the numbers poster. No silhouette, mannequin or broken-image icon.
- No centimetres.

## Colors

- Ground is the page. Paper is anything raised off it: inputs, posters, the noise band, a hovered row.
- Ink is text, rules and the main button. Muted is secondary text, faint is hints. Edge outlines things you can use, line only divides.
- Red, blue and yellow belong to the posters and to a status anywhere else, such as a point on the chart. Red is a change in either direction, blue is no clear change, yellow is flagged. Blue also marks what's measured on the figure, and keyboard focus.
- Red and yellow never carry text on the page: their contrast with it is 2.8 and 1.2. Small red marks get an ink outline.
- Error is for a failed action and nothing else.
- The three guide colours are only for the live camera guide. They were tested on a phone from 2 m, so don't change them for looks.

Increased and decreased are never green and red. People have different goals, so the app doesn't call either one good.

## Typography

Archivo is the only typeface, in its variable version with a width axis. Headings and large readings use the wide, heavy cut; text uses the normal one. The digits on posters are outlines taken from the same font, so they always fit.

- One heading per page, and it says what the page tells you: "No clear change since October 13".
- Hierarchy comes from size, weight and rules, not from capitals or a second typeface.
- Numbers in columns use tabular figures.
- Keep text lines under about 75 characters.

## Layout

- Content is at most 1152px wide and left-aligned, with 32px gutters on desktop and 20px on phones.
- A 2px ink rule separates the parts of a page, and a 1px line separates rows. Nothing sits in a card.
- Desktop navigation is a 64px bar with the wordmark, three text links and "New check-in". On phones it's a bottom bar with the same three and "New check-in" as a black block. The button appears once per view.
- During a check-in the navigation disappears, so the camera gets the whole screen.
- On phones the poster comes first, as wide as the page, and the words follow. Before the first check-in the steps come first.

## Shapes

Corners are square. The only round things are the points on the chart. There are no shadows, gradients, glass panels or glow; the outlines over the camera picture have a dark shadow so they can be read against anything.

Icons are rare: arrows on the previous, next and swap buttons.

## Motion

One transition: the poster you press moves to its place on the report, and the rest of the page changes at once. The figure turns when it's dragged, tapped or asked to, and its shoulders follow the slider. A loading placeholder pulses, the camera flashes, and a bar runs down with the countdown.

Nothing moves by itself when a page opens. Everything has a still version, for people whose device or Settings ask for less motion.

## Voice

- Plain, short sentences in sentence case. Say what happened and what to do next.
- Neutral about the body: "up 7.4%", never "better"; "no clear change", never "no progress".
- State the noise next to every change: "Repeat photos of the same body vary by about 6.2%, so this counts as a change."
- Use the same words everywhere: check-in, baseline, shoulder to waist, noise band, flagged.
- Buttons name the action: New check-in, Open camera, Measure it, Save check-in, Download CSV.
- Say what the app doesn't know, and state privacy as a fact where it matters: "Photos are measured on this device and never uploaded."
- No slogans, hype, emoji, exclamation marks or motivational lines.

## Components

- Change ruler: ticks centred on no change, the noise band in paper, and a marker with its value above. The marker is blue inside the band and red outside it, with an ink outline.
- Trend chart: an ink line with a point per check-in in its status colour, a dashed baseline and the noise band. The axis always shows the whole band, so small wobbles look small. Pressing a point puts that check-in in the comparison.
- Check-in row: a small poster, the date, what it says, the ratio and the percent change. The whole row opens the report.
- Body map: one anatomical figure in the look of a plaster cast, with visible muscles and grey shorts. Shoulders and waist are blue with an ink line across each width. A chosen muscle turns dark while the rest fades, and the text says whether it's measured. From behind nothing is blue, because there is only a front photo. Its shoulders are as many percent wider or narrower than normal as the ratio is above or below the baseline, and the text says it's an example body.
- Buttons: primary (ink, one per view), secondary (ink outline) and text links with an underline. At least 44px tall.
- Inputs: label above, paper fill, 1px edge that turns to ink on hover.
- Notices: one or two sentences on paper, yellow or error red, without an icon.
- Empty and error states: three numbered first steps; the reason and a "Try again" button.

## Checks for a new screen

- Use realistic values: ratios such as 1.61 or 1.72, changes such as +2.4% or +7.4%.
- Look at it with no check-ins, one, many, a flagged latest one and a failed load. `preview.html` has a sample for each.
- Keep text contrast at WCAG AA or better, with a visible blue focus outline.
- Look at it at 320, 375, 768 and 1280px, with the keyboard and with animations off.
- Don't invent metrics or health claims, use photos of models, or lay a page out as a grid of identical cards.
