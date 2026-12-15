---
version: alpha
name: LiftLens
description: A dark, precise web app that measures shoulder-to-waist ratio from front photos and tracks it against the user's own baseline.

colors:
  primary: "#45D6A0"
  primary-hover: "#5FE3B1"
  secondary: "#398F70"
  ground: "#07110E"
  surface: "#0C1A15"
  raised: "#12251E"
  line: "#1D352C"
  ink: "#E9F3EE"
  muted: "#9DB3A9"
  faint: "#73897F"
  flag: "#E7B35A"
  error: "#F28B7A"
  info-tint: "#0D251D"
  flag-tint: "#1D2116"
  error-tint: "#1F1D19"

typography:
  score:
    fontFamily: Inter
    fontSize: 224px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.04em
    fontFeature: "'tnum'"
  score-mobile:
    fontFamily: Inter
    fontSize: 104px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.04em
    fontFeature: "'tnum'"
  display:
    fontFamily: Inter
    fontSize: 60px
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: -0.035em
  title:
    fontFamily: Inter
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.025em
  title-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.025em
  heading:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.025em
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.625
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.43
  caption:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4

rounded:
  sm: 6px
  md: 10px
  lg: 12px
  full: 9999px

spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 20px
  xl: 32px
  2xl: 40px
  3xl: 64px
  gutter-mobile: 20px
  gutter-desktop: 32px
  container-max: 1152px

motion:
  press:
    duration: 200ms
    timingFunction: cubic-bezier(0.2, 0.8, 0.2, 1)
  page-wipe:
    duration: 500ms
    timingFunction: cubic-bezier(0.2, 0.8, 0.2, 1)
  digit-roll:
    duration: 1000ms
    timingFunction: cubic-bezier(0.2, 0.8, 0.2, 1)
  needle:
    duration: 1200ms
    timingFunction: cubic-bezier(0.34, 1.3, 0.64, 1)
  body-scan:
    duration: 1700ms
    timingFunction: linear

components:
  page:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ground}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 0 20px
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.ground}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 0 20px
    height: 44px
  button-secondary-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  button-quiet:
    textColor: "{colors.muted}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 0 20px
    height: 44px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 0 14px
    height: 44px
  check-in-row:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 14px 12px
  check-in-row-hover:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  chart-tooltip:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 8px 12px
  notice-info:
    backgroundColor: "{colors.info-tint}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 12px 14px
  notice-flag:
    backgroundColor: "{colors.flag-tint}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 12px 14px
  notice-error:
    backgroundColor: "{colors.error-tint}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 12px 14px
  hairline:
    backgroundColor: "{colors.line}"
    height: 1px
  noise-band:
    backgroundColor: "{colors.secondary}"
    height: 44px
  flagged-value:
    textColor: "{colors.flag}"
    typography: "{typography.score}"
  error-icon:
    textColor: "{colors.error}"
    size: 16px
  helper-text:
    textColor: "{colors.faint}"
    typography: "{typography.caption}"
---

# LiftLens

## Overview

LiftLens is a web app for people who train and want to know whether their shape is really changing. The user takes three front photos. The browser finds the body's outline, reads the width of the shoulders and the waist, and saves one number: shoulder width divided by waist width, for example 1.72. Later check-ins are compared with the user's own first one.

It is not a workout tracker, a form checker or a calorie app.

**Character:** a precise measuring instrument that happens to be about a body. Dark, calm, technical and athletic. Big numbers, thin lines, a lot of open space. It should feel closer to a lab readout than to a gym poster.

**The signature element** is a human figure made only of horizontal scan lines, from the head to mid-thigh. The shoulder row is drawn exactly as many times wider than the waist row as the user's score, so the score draws the body. Those two rows are straight, bright and capped with small vertical ticks like calipers. Every other row is dimmer and sags slightly, like a ring around a torso. There is one scan figure per screen at most, and it is the boldest thing on the page.

**The second figure** is a realistic anatomical body, used on the signed-out pages and for the body map on the report. It is an example, never the user: it shows where the two widths are taken and which muscles aren't measured. The scan figure shows the user's score; the anatomical one explains what a score is.

### What the product can and can't show

Designs must use only data the app has:

- One score per check-in: the shoulder-to-waist ratio, shown with two decimals. Plausible values run from 0.8 to 3.0; most people fall between 1.3 and 1.9.
- Percent change against the user's baseline (their first check-in) and against the previous check-in.
- A noise band of ±6.2%. A smaller change is reported as "No clear change".
- A status: Baseline, Increased, Decreased, No clear change or Flagged.
- The date, a one-sentence explanation, and the formula with its inputs.

It has no body-fat estimate, muscle scores, symmetry score, points out of 100, weight, calories, streaks, rankings, side or back photos, stored photos, social features or AI chat.

### Screens

1. **Sign in and sign up.** Form on one side. On the other, the headline "Track your shape, not just your weight.", three short facts, and the anatomical figure with a "Try a ratio" slider. Its side delts grow and shrink to match the number, from 1.75 to 2.30, and its waist stays put. It runs through a few examples until someone takes over. Phones show it from the thighs up. A short credit for the muscle model sits under it, because visitors can't open Settings.
2. **Overview.** Greeting, the latest ratio as a huge numeral, its explanation, the change gauge, and the figure at full height on the right. Below: trend chart and recent check-ins.
3. **Check-in.** Setup tips and a capture panel, live camera with a body outline and a 10-second countdown, photo review, on-device measuring, then the three photos averaged into one number before saving.
4. **Check-in report.** One check-in in full: the ratio, both changes on gauges, what was measured on an anatomical figure that turns, the formula with its inputs, and how certain it is.
5. **Progress.** A large trend chart, a comparison of any two check-ins with both bodies overlaid, and every check-in in a list.
6. **Settings.** Name, password, animations on or off, privacy, data download, sign out and credits, as plain rows divided by hairlines.

## Colors

A green-black ground with one mint accent. All neutrals carry a little green, so nothing looks like plain grey.

- **Primary `#45D6A0`:** measured things and the main action only. The shoulder and waist lines, the chart line, a change that has left the noise band, the active tab marker and the primary button.
- **Secondary `#398F70`:** structure related to a measurement. The figure's other rows, the baseline, the noise band (at about 20% opacity) and hover borders.
- **Ground `#07110E`:** the page. **Surface `#0C1A15`:** inputs and the capture panel. **Raised `#12251E`:** hover and tooltips.
- **Line `#1D352C`:** hairlines and borders.
- **Ink `#E9F3EE`:** headings, numbers and primary text. **Muted `#9DB3A9`:** body text. **Faint `#73897F`:** captions and axis labels.
- **Flag `#E7B35A`:** a flagged check-in, and nothing else.
- **Error `#F28B7A`:** a failed action.

Increased and decreased are never green and red. People have different goals, so the app doesn't call either one good. A change inside the noise band is shown in ink, not in the accent.

## Typography

Inter is the only typeface, in its variable version with optical sizes, so large text uses the tighter display shapes.

- The score is the subject of the page, up to 224px on desktop and 104px on phones, semibold with tight tracking. Nothing else comes close to its size.
- All numbers use tabular figures, so digits don't shift while they change.
- Headings are semibold in sentence case. Body text is regular.
- Hierarchy comes from size and colour (ink, muted, faint), not from capitals, extra weights or a second typeface.
- Keep text lines under about 70 characters.

## Layout

Desktop is designed first, then phones.

- Content is at most 1152px wide and left-aligned, with 32px side gutters on desktop and 20px on phones.
- The page is open. Sections are separated by hairlines and space, not boxed into cards. Use a container only when the thing is one: an input, the capture panel, a tooltip.
- Two-column splits are uneven, for example 1.15 to 1 on Overview and 1.6 to 1 under it.
- Space steps: 4, 8, 12, 20, 32, 40, 64px. About 40px above and below a section heading's block, and 64px between report sections.
- **Desktop navigation:** a 64px top bar with the wordmark, Overview, Progress, Settings, and a "New check-in" button on the right. No sidebar.
- **Phone navigation:** a 72px bottom bar with Overview, Progress, Settings and a highlighted Check in action.
- During a check-in the navigation disappears, so the camera gets the whole screen.
- On phones the score comes first and the figure follows it.

## Elevation & Depth

There are no drop shadows, blurred glass panels or gradient backgrounds. Depth comes from three surface tones (ground, surface, raised) and 1px lines. The only glow in the app is a soft mint light around the two measured lines on the figure and around the scan line while a photo is measured.

## Shapes

- 10px corners on buttons, inputs, notices and tooltips. 6px on small inner pieces. 12px on photos and the camera picture.
- Full rounding for line ends, chart points and switches. Buttons are never pills.
- The recurring motif is the horizontal line. The logo is four stacked lines that narrow from shoulders to waist; each check-in in a list has a small two-line version drawn at its own ratio.
- Four corner brackets, like a camera viewfinder, frame the photo capture panel and nothing else.
- Icons are thin line icons (Lucide, 1.75px stroke), used sparingly next to text.

## Motion & Micro-interaction

Everything moves the way a measurement does: it draws, opens, rolls or settles. Nothing fades and slides up.

- **Figure:** scans in from head to thigh, then the two calipers open from the centre outwards. At rest it breathes slightly and turns towards the pointer. Between check-ins it morphs.
- **Body map:** the body turns to face the front, the two lines open from the middle, then its side delts grow or shrink to this check-in's size. After that it only moves when it's dragged, tapped or turned with the buttons.
- **Score:** digits roll to their value like a counter.
- **Gauge:** the needle swings out from zero and settles with a small overshoot.
- **Charts and hairlines:** draw from left to right.
- **Page changes:** the new page is revealed from top to bottom, like a scan, while the top bar stays still and its marker slides to the new tab.
- **Buttons:** press in slightly. A light sweeps across the primary one on hover.

One entrance sequence per page. Every animation has a still version for people who ask for less motion.

## Voice & Content Strategy

- Plain, short sentences in sentence case. Say what happened and what to do next.
- Neutral about the body: "increased", never "better"; "no clear change", never "no progress".
- Use the same words everywhere: check-in, baseline, shoulder to waist, noise band, flagged.
- Buttons name the action: New check-in, Open camera, Measure it, Save check-in, Download CSV.
- Say what the app doesn't know. Example: "LiftLens takes a front photo only, so it can't see your back."
- Privacy is stated as a fact where it matters: "Photos are measured on this device and never uploaded."
- Don't mix in slogans, hype, emoji, exclamation marks or motivational lines.

## Components

- **Scan figure:** see Overview. Optional dotted outline of a second body for comparison. Amber for a flagged check-in, dim green when it is only an example.
- **Score numeral:** the ratio in ink, with "Shoulder to waist" above it in muted text and the explanation below. Amber when flagged.
- **Change gauge:** a horizontal ruler with small ticks, centred on no change. A shaded band in the middle shows the ±6.2% noise. A vertical needle marks the change, with its value above. The needle is ink inside the band and mint outside it.
- **Trend chart:** one mint line with a point per check-in, a dashed baseline and the shaded noise band. The axis always shows the whole band, so small wobbles look small. Moving along it selects the nearest check-in.
- **Check-in row:** the two-line glyph, the ratio, the date with its status, the percent change and a chevron. Rows are divided by hairlines and link to the report.
- **Body map:** one large anatomical figure with visible muscle fibres and grey shorts. Drag to turn it, or use Front and Back. Shoulders and waist are mint with an ink line across each width; every other muscle is grey. A chosen muscle turns pale while the rest of the body dims, and the text says whether it's measured. From behind nothing is mint, because there is only a front photo. Its shoulders are as many percent wider or narrower than normal as the ratio is above or below the baseline. The text says it's an example body.
- **Capture panel:** the corner brackets around "Open camera" and "Choose a photo". The brackets close in when a photo is dragged over it.
- **Buttons:** primary (mint, one per view), secondary (surface with a border) and quiet (text only). All are 44px tall.
- **Inputs:** label above, surface fill, 1px border. A mint line grows along the bottom edge on focus.
- **Notices:** an icon and one or two sentences on a tinted background, in mint, amber or coral.
- **Loading, empty and error states:** placeholder blocks with the figure still scanning; three numbered first steps; the reason and a "Try again" button.

## Do's and Don'ts

**Do**

- Make the ratio and the figure the two strongest things on a page, and keep everything around them quiet.
- Show a change next to the noise band whenever a change is shown.
- Use realistic values: ratios such as 1.61 or 1.72, changes such as +2.4% or +7.4%.
- Keep text contrast at WCAG AA or better, with visible keyboard focus in mint.
- Design the one-check-in and no-check-in states, not only a full history.

**Don't**

- Invent metrics, scores out of 100, muscle ratings or health claims.
- Use photos of models, gym stock images or illustrated mascots.
- Lay out pages as grids of identical rounded cards with an icon, a label and a number.
- Add a sidebar, gradient blobs, glass panels, neon glow or a second accent colour.
- Set labels in spaced capitals or use a monospace font for numbers.
- Colour a rising ratio green and a falling one red.
- Use mint for decoration.

## Open to new ideas

Fixed: the colours, Inter, the single score, the noise band, the neutral wording, and the scan-line figure as the signature.

Open: page composition, how the figure and the number share the space, the report's structure, the chart and comparison views, the check-in steps, navigation on phones, and how the signed-out page introduces the product.
