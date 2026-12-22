# ADR-011: Build the app around one figure and one score, with a page per check-in

- Status: Accepted. The look and the scan-line figure were replaced by [ADR-014](014-posters-and-a-plain-app.md); the pages, addresses and rules about verdicts still hold
- Date: 2026-12-13

## Scenario

The app worked, but everything after signing in was one long History page: the latest score, a trend, a list and a body map. It looked plain, and it didn't answer the two questions people open it for: where am I now, and is it really changing? I redesigned every screen.

## Obstacle

1. **There is only one score.** A dashboard full of numbers would mean inventing some. LiftLens measures two widths and nothing else.
2. **The server decides what counts as a change.** It scores each check-in against the baseline and against the one before it. A page that compares any two check-ins would need verdicts the server doesn't give, and the browser isn't allowed to work out its own ([ADR-002](002-pose-extraction-in-browser.md)).
3. **Small changes look big when they're drawn big.** A chart that zooms in on a 1% wobble tells a story that isn't there.
4. **A page per check-in needs an address.** The obvious one is its timestamp, but that has a dot in it, and CloudFront treats any path with a dot as a file ([ADR-010](010-cloudfront-hosting.md)). Opening a saved link would show an error.
5. **Every screen needs the history,** and each read loads all of it.

## Action

- **The figure is drawn from the score.** A body made of scan lines, with the shoulder line exactly as many times wider than the waist line as the person's ratio. The rest of the body is generic, because nothing else is measured.
- **Four pages instead of one.** Overview shows the latest score and what to do next. Progress has the trend and a comparison. Each check-in has its own report, with the formula and its inputs. Settings covers the profile, password, animations, privacy, downloads, signing out and credits. `/history` still works and leads to Progress.
- **Check-ins are numbered from 1 in their addresses** (`/check-ins/4`). Nothing can be deleted or inserted, so a number always means the same check-in, and it has no dot.
- **The comparison shows a verdict only for pairs the server scores.** For any other pair it shows both readings and says there's no verdict.
- **The noise band is on every chart,** and the scale always has room for the whole band, so a small change looks small. A change only turns green once it leaves the band. Nothing is coloured as good or bad.
- **One shared copy of the history,** loaded once per visit and again after saving. The check-in screen uses the same copy for the baseline's arm angle instead of reading it once per photo.
- **Animations can be switched off** in Settings, and the device's own setting is respected. Nothing depends on them.
- **A preview page with sample check-ins** (`frontend/preview.html`, development only) runs the real screens without an account or the API.
- **The look is written down** in [frontend/DESIGN.md](../../frontend/DESIGN.md).

Alternatives considered:

- **A dashboard of cards.** Common, but it would be one number surrounded by filler.
- **Scoring any pair in the browser.** Simple maths, but it's a second copy of the noise rule, which has gone wrong once already.
- **Scoring any pair in the API.** The right way to do it later; it's in the backlog.
- **The timestamp in the address with its dot replaced.** Works, but it's ugly and gains nothing over a number.

## Result

- Someone opening the app sees their score, whether it has really changed, and one button for the next check-in.
- A visit reads the history once, and once more after a save. Before, a check-in took three extra reads.
- 14 screens were checked at eight sizes from 320 to 1920 px, with the keyboard alone, with animations off, and under the Content Security Policy.
- If check-ins can ever be deleted, the numbers in saved links will shift, and this decision needs another look.
