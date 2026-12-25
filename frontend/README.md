# LiftLens frontend

React + TypeScript + Vite. Pose detection and measurement run in the browser (see `docs/adr/002-pose-extraction-in-browser.md`); photos never leave the device.

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (Vitest)
npm run build   # type-check and production build
```

`src/measure/` holds the measurement engine:

- `models.ts` wraps the MediaPipe pose landmarker, which returns the joints and the body outline (browser only, [ADR-007](../docs/adr/007-pose-model-outline.md)).
- `maths.ts` is pure functions on landmarks and mask rows, unit-tested without any model.

`src/poster/` draws a poster for every check-in ([ADR-014](../docs/adr/014-posters-and-a-plain-app.md)). `design.ts` decides what goes where from the two measured widths and the server's status, and `Poster.tsx` draws it.

`src/figure/` holds the anatomical figure on the sign-in pages and the body map. `BodyFigure.tsx` shows it, `frames/` holds its pictures, `body.json` the numbers made with them, `bodyModel.ts` the maths and `bodyRenderer.ts` the WebGL drawing ([ADR-012](../docs/adr/012-anatomical-body-map.md)).

`preview.html` runs the real screens with sample check-ins, in development only: `/preview.html?data=full#/check-ins/11`.

## Credits

The figure's muscles are adapted from [human-muscle-rig](https://github.com/robin38n/human-muscle-rig) © 2026 Robin Neubauer, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science, licensed under CC Attribution 4.0 International. Changes: reposed, reshaped, fused and resculpted. Head made with MakeHuman (CC0).
