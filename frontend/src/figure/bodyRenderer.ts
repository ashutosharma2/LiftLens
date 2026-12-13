// Draws one angle of the anatomical figure on the graphics card: the sculpt,
// its side delts at any size between two rendered ones, and a tint on any
// muscle group. Colours are mixed here, so the pictures stay neutral.
import { BAND, HEIGHT, MUSCLES, SPAN, WIDTH } from './bodyModel'
import type { Frame } from './bodyFrames'

const VERTEX = `attribute vec2 corner;
varying vec2 at;
void main() {
  at = vec2(corner.x * .5 + .5, .5 - corner.y * .5);
  gl_Position = vec4(corner, 0., 1.);
}`

// Two pictures of the same muscle meet here: the sculpt as it is, and one with
// bigger or smaller delts. Each is slid to where the muscle should be at this
// size, and a pixel only counts where that picture can see it.
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 at;
uniform sampler2D body, muscles, sizes, moves, sizeMuscles;
uniform float measured[9], picked[9], size, focus;
uniform vec3 accent, neutral;
uniform vec2 band, span;

float row(vec2 p) { return (p.y - band.x) / (band.y - band.x); }
float inBand(float r) { return smoothstep(0., .07, r) * (1. - smoothstep(.9, 1., r)); }
vec2 move(vec2 p, float tile) {
  float r = row(p);
  vec2 stored = texture2D(moves, vec2(p.x, (clamp(r, .012, .988) + tile + (size > 0. ? 0. : 2.)) * .25)).rg;
  return (stored * 255. - 128.) / 127. * span * inBand(r);
}

void main() {
  float grown = abs(size);
  vec4 colour;
  vec3 upper, middle, lower;  // the nine muscle groups, three at a time
  if (grown < .002) {
    colour = texture2D(body, at);
    upper = texture2D(muscles, vec2(at.x / 3., at.y)).rgb;
    middle = texture2D(muscles, vec2((at.x + 1.) / 3., at.y)).rgb;
  } else {
    vec2 from = at, to = at;
    for (int i = 0; i < 6; i++) {
      from = at - grown * move(from, 0.);
      to = at + (1. - grown) * move(to, 1.);
    }
    float r = row(to), known = step(.001, inBand(r)), blend = grown * inBand(r), end = size > 0. ? 0. : 1.;
    float seenFrom = 1. - smoothstep(.002, .007, length(from + grown * move(from, 0.) - at));
    float seenTo = 1. - smoothstep(.002, .007, length(to - (1. - grown) * move(to, 1.) - at));
    vec4 a = texture2D(body, from);
    vec4 b = known * texture2D(sizes, vec2(to.x, (clamp(r, .003, .997) + end) * .5));
    float wa = a.a * (1. - blend) * (seenFrom + .002), wb = b.a * blend * (seenTo + .002), sum = max(wa + wb, .00001);
    float alpha = max(a.a * min(1., (1. - blend) * 5.) * seenFrom, b.a * min(1., blend * 5.) * seenTo);
    alpha = mix(alpha, max(a.a, b.a), (1. - seenFrom) * (1. - seenTo));
    colour = vec4((a.rgb / max(a.a, .004) * wa + b.rgb / max(b.a, .004) * wb) / sum * alpha, alpha);
    float mr = (clamp(r, .006, .994) + end) * .5;
    upper = (texture2D(muscles, vec2(from.x / 3., from.y)).rgb * wa + texture2D(sizeMuscles, vec2(to.x * .5, mr)).rgb * wb) / sum;
    middle = (texture2D(muscles, vec2((from.x + 1.) / 3., from.y)).rgb * wa + texture2D(sizeMuscles, vec2((to.x + 1.) * .5, mr)).rgb * wb) / sum;
  }
  if (colour.a < .004) { gl_FragColor = vec4(0.); return; }
  lower = texture2D(muscles, vec2((at.x + 2.) / 3., at.y)).rgb;

  float m = dot(upper, vec3(measured[0], measured[1], measured[2])) + dot(middle, vec3(measured[3], measured[4], measured[5])) + dot(lower, vec3(measured[6], measured[7], measured[8]));
  float p = dot(upper, vec3(picked[0], picked[1], picked[2])) + dot(middle, vec3(picked[3], picked[4], picked[5])) + dot(lower, vec3(picked[6], picked[7], picked[8]));
  vec3 grey = pow(colour.rgb / colour.a, vec3(1.7)) * vec3(.93, .98, .95);
  float light = dot(grey, vec3(.33));
  vec3 lit = accent * (.05 + 1.08 * pow(light, 1.25)) + vec3(pow(light, 6.) * .22);
  vec3 pale = neutral * (.02 + 1.22 * light);
  vec3 others = mix(grey, lit, clamp(m, 0., 1.)) * (1. - .52 * focus);
  gl_FragColor = vec4(mix(others, pale, clamp(p, 0., 1.)) * colour.a, colour.a);
}`

const TEXTURES = ['body', 'muscles', 'sizes', 'moves', 'sizeMuscles']
/** The pictures with a transparent background; the others hold numbers, which must not be touched on the way in. */
const PICTURES = new Set([0, 2])
/** The accent before the sculpt's own light and shade are laid over it; the lit muscle comes out as the app's accent. */
const ACCENT = [0.3, 0.92, 0.69]
const NEUTRAL = [0.85, 0.95, 0.9]

export interface Look {
  /** Delt size, -1 to 1 (bodyModel's deltSize). */
  size: number
  /** Strength of the accent on each muscle group, in MUSCLES order. */
  measured: Float32Array
  /** Strength of the neutral highlight on each muscle group. */
  picked: Float32Array
  /** 0 to 1: how far the rest of the body is dimmed to bring out the picked group. */
  focus: number
}

/** A drawing function for this canvas, or null where WebGL isn't available. */
export function bodyRenderer(canvas: HTMLCanvasElement): ((frame: Frame, look: Look) => void) | null {
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null

  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('The figure could not be drawn:', gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const textures = TEXTURES.map((name, unit) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.uniform1i(uniform(name), unit)
    return texture
  })
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.uniform2fv(uniform('band'), BAND)
  gl.uniform2fv(uniform('span'), SPAN)
  gl.uniform3fv(uniform('accent'), ACCENT)
  gl.uniform3fv(uniform('neutral'), NEUTRAL)
  gl.viewport(0, 0, WIDTH, HEIGHT)
  const [size, focus, measured, picked] = ['size', 'focus', 'measured', 'picked'].map(uniform)

  let shown: Frame | null = null
  return (frame, look) => {
    if (frame !== shown) {
      shown = frame
      frame.forEach((picture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, textures[unit])
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, PICTURES.has(unit))
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
      })
    }
    gl.uniform1f(size, look.size)
    gl.uniform1f(focus, look.focus)
    gl.uniform1fv(measured, look.measured)
    gl.uniform1fv(picked, look.picked)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

/**
 * The nine mask values under a point of the picture, in MUSCLES order,
 * averaged over a few pixels so a tap between two fibres still counts.
 */
export function muscleValues(frame: Frame, x: number, y: number): number[] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return MUSCLES.map(() => 0)
  const masks = frame[1]
  const third = masks.naturalWidth / 3
  const reach = 5
  return [0, 1, 2].flatMap((part) => {
    const left = part * third + Math.min(third - reach, Math.max(0, x * third - reach / 2))
    ctx.drawImage(masks, left, y * masks.naturalHeight - reach / 2, reach, reach, 0, 0, 1, 1)
    return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]
  })
}
