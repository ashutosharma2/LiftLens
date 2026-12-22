# ADR-012: An anatomical figure for the body map, drawn from pictures

- Status: Accepted. Since [ADR-014](014-posters-and-a-plain-app.md) the measured parts are blue instead of green, the figure no longer turns or grows by itself when a page opens, and a poster stands in for it when the pictures or WebGL aren't available
- Date: 2026-12-13

## Scenario

A check-in's report shows which parts of the body LiftLens measures. That map was drawn by hand as flat shapes, and it didn't look like a real body. It now uses a 3D anatomical figure: you can turn it, tap a muscle, and see its side delts grow or shrink with the score.

## Obstacle

1. **The model is far too big for a web page.** It has about a million points and a 51 MB source file.
2. **Nobody's own ratio fits this body.** The figure is very muscular: its shoulders are 2.00 times as wide as its waist. Most people are between 1.3 and 1.9, and at 1.6 its side delts would have to disappear.
3. **It must not look like a claim.** LiftLens measures two widths. A realistic body can easily read as "this is you", or as a rating of every muscle.
4. **The production security policy only allows the app's own files,** so pictures can't be embedded in the code.

## Action

- **Pictures instead of a 3D engine.** The figure was rendered from 48 angles. Each angle has five small files: the body, which muscle each pixel belongs to, the shoulders at their largest and smallest, how each pixel moves between those sizes, and the muscles at those sizes. A small WebGL program (`frontend/src/figure/bodyRenderer.ts`) blends them. No new package.
- **The figure shows the change, not the ratio.** If the ratio is 7.4% above the baseline, the figure's shoulders are drawn 7.4% wider than normal. The waist never changes. The percentage comes from the server's score, so the browser still works out no verdicts of its own. It covers changes from about -12% to +14%; past that the text says the figure has stopped.
- **The words say what it is.** The text beside the figure opens with "This is an example body, not yours". Only the shoulders and waist are green, and only from the front. Any other muscle says it isn't measured.
- **A flagged check-in leaves the figure at its normal size,** because it isn't compared with anything.
- **The signed-out pages use it too (added 2026-12-13),** in place of the scan-line body. There the slider sets the figure's own ratio, from 1.75 to 2.30, so the number is always the one that's drawn. The scan-line body is the fallback when the pictures or WebGL aren't available. Visitors can't open Settings, so the credit is also under the figure.
- **The files are ordinary build assets,** never embedded (`?url&no-inline`), so the policy allows them and browsers keep them for a year.

Alternatives considered:

- **A 3D engine (three.js) with a reduced model.** Smooth from every angle, but it adds a large package, and the muscle fibres are lost at a size that loads quickly.
- **Drawing the person's real ratio.** Accurate for the number, but this body can't go below about 1.75 without looking broken.
- **Keeping the hand-drawn map.** Smallest by far, but it was the part of the app that looked least real.

## Result

- 240 files, 3.3 MB in total. The first view needs seven angles (about 0.55 MB); the rest load in the background on the report, and only when someone reaches for the figure on the signed-out pages. Hosting stays at $0: it adds under a tenth to the 45 MB site.
- Turning ran at 60 frames a second on a laptop, and nothing is drawn while the figure stands still. It hasn't been tried on a real phone yet.
- The drawn shoulder line is within one percentage point of the change it stands for, and within 0.03 of a ratio set with the slider; tests check both.
- The Blender sources are too big for the repository and are kept outside it. The pictures can't be rebuilt from the repository alone.
- The muscles are adapted from [human-muscle-rig](https://github.com/robin38n/human-muscle-rig) © 2026 Robin Neubauer ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), itself adapted from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science (CC Attribution 4.0 International). The licence requires this credit wherever the figure appears, so Settings shows it too.
- The figure is a man. There is no female version yet.
