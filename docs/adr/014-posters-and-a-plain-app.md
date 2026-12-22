# ADR-014: A poster for every check-in, and a plain app around it

- Status: Accepted. Step 1 of 3 built (the new look, with posters made from the numbers)
- Date: 2026-12-22

## Scenario

The app worked, but it looked like many other dark dashboards: near-black with one mint accent, Inter, a giant number, and an animation on nearly everything. Nothing on the screen was particular to LiftLens or to the person using it. I liked a set of gig-style posters I had seen, where each one is different but they clearly belong together, and wanted that for check-ins: one poster each, later made from the check-in's own photo.

## Obstacle

1. A bold picture can say more than the measurement does. A poster that looks like a win would contradict a result of "no clear change".
2. The photo never leaves the device ([ADR-002](002-pose-extraction-in-browser.md)). A poster made from a photo shows a body, so uploading it would break that promise in a new way.
3. A browser doesn't promise to keep files. WebKit deletes everything a page has stored after [seven days of Safari use without any use of the site](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Apps added to the home screen count their own days, which start again with each use, and there WebKit doesn't expect to delete anything. The page doesn't say what applies to Chrome on an iPhone, which is what I use.
4. Check-ins saved before this have no picture, and any poster kept on a phone can be lost with it.
5. My mock-ups looked good partly because one stretched the body and another pushed the contrast, which made the muscles look more defined than they were.

## Action

A poster is a picture of a check-in and never evidence of progress. These rules follow from that:

- The verdict is the server's. The status picks the poster's colours and layout: paper and black for the baseline, blue for no clear change, red for a change, yellow with the number struck through for a check-in that doesn't count.
- A rise and a fall get the same layout and colours. The app doesn't know which one somebody wants.
- Nothing is exaggerated. The body in a photo is never stretched and gets no contrast boost.
- No centimetres anywhere, because the app doesn't know them.

There are two kinds of poster, built in three steps.

Step 1 (built) is the numbers poster, which every check-in has. It shows the ratio in heavy digits and the two measured widths as strips of tape, one above the other. The waist strip is one waist long and the shoulder strip as many waists as the ratio, with ten marks to a waist, so the picture is the measurement. After a change, both ends of the shoulder strip mark the difference from the baseline: solid for wider, dashed for narrower. It needs nothing but the saved numbers, so old check-ins and lost pictures are covered. There's no stand-in body and no broken-image icon.

Step 2 (planned) is the photo poster, made and kept on the phone. Only the finished poster is stored, never the photo. A "Save to Photos" button is the real backup, because the browser's storage isn't one. If the picture is gone, the check-in shows its numbers poster.

Step 3 (planned) brings the tape strips to the Progress page and gives the signed-out pages a new design.

The posters are the one loud thing in the app, so the rest became plain:

- Ink on grey, square corners, a black rule between the parts of a page and a thin line between rows. No cards, glow or tinted panels.
- Archivo instead of Inter. It has a width axis, so headings and poster digits are the wide cut of the same typeface as the text. It's hosted with the app, as Inter was.
- Red, blue and yellow belong to the posters and to a check-in's status. Red and yellow are too light on the grey page to be read as text, so they only fill shapes, and small red marks get a black outline. The live guide's green, amber and orange stay as they were tested on my phone ([ADR-013](013-live-pose-guide.md)).
- Entrance animations, rolling digits, the page wipe and the scan-line body are gone. One transition is left: the poster you press moves to its place on the report.
- Headlines say what a check-in means: "Up 7.4% since October 13", with the noise in the sentence under it. The slogans are gone.

Details settled while building:

- The digits on a poster are drawn from Archivo's outlines (`frontend/src/poster/digits.ts`), not set as text. They fit the poster exactly, never appear in a fallback font first, and step 2 can draw the same shapes into an image.
- All strips use one scale up to a ratio of 1.9, so posters can be compared with each other. Wider ones shrink to fit.
- Two check-ins in a row with the same status get different layouts, chosen by odd or even check-in number, so a long flat stretch isn't a wall of one poster.
- The Overview shows only the change since the baseline. The change since the previous check-in is on the report, and the chart is on Progress.

Alternatives considered:

- Uploading the posters. They'd be on every device and survive a lost phone, but the promise that photos stay on the device is worth more than a synced picture.
- Drawing the person as a silhouette or a mannequin when there's no photo. That invents a body from two numbers.
- Dressing up the existing dark design. The mint, the glow and the scan lines were what made it look like everything else.
- Tape strips, a printed plate or a logbook as the main idea, all mocked up. The logbook's plainness became the app around the posters, and the tape became the numbers poster.

## Result

Checked on 2026-12-22 on the laptop, with the preview's made-up check-ins:

- 16 screens and states at 320, 375, 768 and 1280 px wide: no sideways overflow, no button or link without a name, no button or field smaller than 24 px. The error page had no main heading; it does now.
- Text on the page has a contrast of 4.8 or more. The strips' names on red posters were at 3.2 and are black now, at 5.0. The red digits on a paper poster are at 3.2, which is enough at their size.
- The transition starts exactly on the pressed poster and ends exactly on the report's, in 0.35 s. With animations off, nothing moves.
- The whole check-in works with a simulated camera, from countdown to saved poster.
- In the production build, the posters, the font, the figure and the transition run under the Content Security Policy with no violations. One font file loads, 88 KB.
- No measuring, scoring or API code changed.

Not checked yet: a real phone, and Safari. Before step 2, the storage has to be tested on my iPhone: whether Chrome there follows the seven-day rule, and whether an app on the home screen shares storage with the browser.

This replaces the look described in [ADR-011](011-pages-around-the-score.md) and its scan-line figure. The pages, addresses and rules about verdicts from that decision still hold.
