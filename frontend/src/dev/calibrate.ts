// The dev-only calibration page (calibrate.html). Runs repeat photos through
// the app's own measuring code, exactly as a check-in does, and prints the
// noise threshold and pose tolerance they give (docs/scoring.md), plus each
// side's numbers for the arm-angle sweep (docs/arm-angle-sweep.md). The Python
// reference measures some photos up to 8% differently, mostly because it runs
// the model on the CPU and the app on the GPU, so thresholds come from here.
// Photos stay in the browser.
import "../index.css";
import { fileToCanvas } from "../capture/photo";
import { noiseThreshold, perSideTable, poseTolerance, type PerSide } from "../measure/calibration";
import { assess } from "../measure/checkin";
import { detectPerson, PERSON_VALUE, preloadModels } from "../measure/models";
import { PHOTOS_PER_CHECKIN } from "../measure/photoSet";

const input = document.querySelector<HTMLInputElement>("#photos")!;
const out = document.querySelector<HTMLPreElement>("#out")!;

/** The GPU and browser doing the measuring. A GPU reads photos differently from a CPU, and maybe from another GPU, so label the readings. */
function deviceName(): string {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return `no WebGL 2 | ${navigator.userAgent}`;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu: unknown = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return `${String(gpu)} | ${navigator.userAgent}`;
}

async function measure(files: File[]): Promise<string> {
  const models = await preloadModels();
  const lines: string[] = [`device: ${deviceName()}`, ""];
  const ratios: number[] = [];
  const angles: number[] = [];
  const perSide: { name: string; measurements: PerSide }[] = [];
  for (const file of files) {
    const photo = await fileToCanvas(file);
    const person = detectPerson(models, photo);
    // No baseline: calibration photos only need to be in the first check-in's pose range.
    const outcome = person
      ? assess(person.landmarks, photo.width, photo.height, person.maskRowAt, PERSON_VALUE, null)
      : assess(null, photo.width, photo.height, () => new Uint8Array(0), PERSON_VALUE, null);
    if (outcome.kind === "measured" && !outcome.flagged) {
      ratios.push(outcome.measurements.shoulderToWaist);
      angles.push(outcome.measurements.armAngleDeg);
      perSide.push({ name: file.name, measurements: outcome.measurements });
      lines.push(`${file.name}  ratio ${outcome.measurements.shoulderToWaist.toFixed(3)}  arms ${outcome.measurements.armAngleDeg.toFixed(1)}°`);
    } else {
      lines.push(`${file.name}  left out: ${outcome.kind === "measured" ? "flagged" : `retake (${outcome.kind})`}`);
    }
    out.textContent = lines.join("\n");
  }

  lines.push("", `measured ${ratios.length} of ${files.length}`);
  if (perSide.length > 0) lines.push("", "Per side (angles and tilt in degrees, widths in pixels, tab-separated):", perSideTable(perSide), "");
  if (ratios.length < 2) return [...lines, "Need at least 2 measured photos."].join("\n");
  const noise = noiseThreshold(ratios);
  const pose = poseTolerance(angles);
  lines.push(
    `one photo SD:         ${(noise.sd * 100).toFixed(2)}%`,
    `NOISE_THRESHOLD:      ${noise.threshold.toFixed(3)}  (±${(noise.threshold * 100).toFixed(1)}% for ${PHOTOS_PER_CHECKIN}-photo check-ins)`,
    `arm angle SD:         ${pose.sd.toFixed(2)}°`,
    `POSE_TOLERANCE_DEG:   ${pose.tolerance.toFixed(1)}`,
    `readings:             ${ratios.map((r) => r.toFixed(3)).join(" ")}`,
  );
  if (ratios.length < 10) lines.push("note: fewer than 10 photos; the SD estimate is rough");
  return lines.join("\n");
}

input.addEventListener("change", () => {
  const files = [...(input.files ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  if (files.length === 0) return;
  out.textContent = "Loading the measuring models…";
  measure(files)
    .then((text) => (out.textContent = text))
    .catch((err) => (out.textContent = `Measuring failed: ${err instanceof Error ? err.message : String(err)}`));
});
