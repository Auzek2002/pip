// Draws Pip as a solid, lit object. One small shader, no libraries.
// const pip = createPip(canvas); pip.look(x, y); pip.speak(0..1); returns null without WebGL.
function createPip(canvas, { still = false, tilt = 0 } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null

  const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
  const FRAGMENT = `
precision highp float;
uniform vec2 size, turn;
uniform float open, blink, breath;

mat3 facing;

// A puffed-up square: round everywhere, with soft corners.
float body(vec3 p) {
  p.y /= 1.0 - breath * 0.012;
  p.xz /= 1.0 + breath * 0.008;
  vec3 q = abs(p) / vec3(1.0, 1.0, 0.74);
  float n = 2.9;
  float r = pow(pow(q.x, n) + pow(q.y, n) + pow(q.z, n), 1.0 / n);
  return (r - 1.0) * 0.74;
}

float ellipsoid(vec3 p, vec3 r) {
  float a = length(p / r), b = length(p / (r * r));
  return a * (a - 1.0) / max(b, 0.0001);
}

float eyes(vec3 p) {
  p.x = abs(p.x);
  return ellipsoid(p - vec3(0.315, 0.13, 0.675), vec3(0.125, max(0.205 * blink, 0.04), 0.1));
}

// A smile is an arc pressed into the surface. Talking opens it into a round mouth.
float mouth(vec3 p) {
  vec3 a = p - vec3(0.0, 0.02, 0.71);
  float angle = clamp(atan(a.x, -a.y), -0.56, 0.56);
  vec3 on = vec3(sin(angle), -cos(angle), 0.0) * 0.415;
  float smile = length((a - on) * vec3(1.0, 1.0, 0.42)) - 0.048;
  float round = ellipsoid(p - vec3(0.0, -0.36, 0.71), vec3(0.2, 0.03 + 0.2 * open, 0.2));
  return mix(smile, round, smoothstep(0.02, 0.12, open));
}

float smoothMax(float a, float b, float k) {
  float h = clamp(0.5 - 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) + k * h * (1.0 - h);
}

// x: distance, y: which material.
vec2 scene(vec3 p) {
  p = facing * p;
  float b = smoothMax(body(p), -mouth(p), 0.035);
  float e = eyes(p);
  return e < b ? vec2(e, 1.0) : vec2(b, 0.0);
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.004, 0.0);
  return normalize(vec3(
    scene(p + e.xyy).x - scene(p - e.xyy).x,
    scene(p + e.yxy).x - scene(p - e.yxy).x,
    scene(p + e.yyx).x - scene(p - e.yyx).x));
}

// A large rectangular studio light, as it would look reflected in a glossy surface.
float softbox(vec3 ray, vec3 from, vec2 box, float blur) {
  vec3 f = normalize(from), s = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, s);
  float facingLight = dot(ray, f);
  vec2 at = vec2(dot(ray, s), dot(ray, u)) / max(facingLight, 0.001);
  vec2 d = smoothstep(box + blur, box - blur, abs(at));
  return facingLight > 0.0 ? d.x * d.y : 0.0;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - size) / min(size.x, size.y);
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  facing = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, -sx, 0.0, sx, cx);

  vec3 eye = vec3(0.0, 0.0, 6.2);
  vec3 ray = normalize(vec3(uv * 1.28 + vec2(0.0, -0.1), -5.2));

  float pixel = 2.0 * 1.28 / (5.2 * min(size.x, size.y));
  float t = 4.6, nearest = 10.0;
  vec2 hit = vec2(1.0, -1.0);
  if (length(uv - vec2(0.0, 0.08)) < 1.25) {
    for (int i = 0; i < 80; i++) {
      hit = scene(eye + ray * t);
      nearest = min(nearest, hit.x / (pixel * t));
      if (hit.x < 0.0004 || t > 8.0) break;
      t += hit.x * 0.86;
    }
  }

  // The shadow it stands in: wide and faint, then small and dark where it touches.
  vec2 g = uv - vec2(turn.x * 0.03, -0.655);
  float wide = exp(-dot(g / vec2(0.82, 0.17), g / vec2(0.82, 0.17)) * 1.5);
  float close = exp(-dot(g / vec2(0.46, 0.05), g / vec2(0.46, 0.05)) * 1.6);
  vec2 rim = smoothstep(0.0, 0.16, 0.5 - abs(gl_FragCoord.xy / size - 0.5));
  float shade = clamp(wide * 0.36 + close * 0.46, 0.0, 0.8) * rim.x * rim.y;
  vec4 result = vec4(vec3(0.16, 0.02, 0.0) * shade, shade);

  // Solid where it was hit, and a soft edge just outside.
  float cover = hit.y >= 0.0 && hit.x < 0.002 ? 1.0 : clamp(1.0 - nearest * 0.9, 0.0, 1.0);
  if (t <= 8.0 && cover > 0.0) {
    vec3 p = eye + ray * t;
    vec3 n = normalAt(p);
    vec3 local = facing * p;
    vec3 back = reflect(ray, n);
    vec3 key = normalize(vec3(-0.62, 0.86, 0.66));
    float edge = pow(1.0 - max(dot(n, -ray), 0.0), 4.0);

    // How hemmed in the point is, so the mouth and eye sockets sit in the surface.
    float ao = clamp(0.35 + scene(p + n * 0.09).x * 5.0 + scene(p + n * 0.22).x * 1.2, 0.0, 1.0);

    vec3 c;
    if (hit.y > 0.5) {
      c = vec3(0.012, 0.011, 0.013);
      c += softbox(back, vec3(-0.75, 1.05, 0.95), vec2(0.36, 0.3), 0.03) * vec3(0.95);
      c += softbox(back, vec3(1.5, 0.1, 0.7), vec2(0.14, 0.7), 0.1) * vec3(0.34, 0.2, 0.16);
      c += edge * vec3(0.3, 0.09, 0.04);
    } else {
      float light = dot(n, key);
      float wrap = clamp((light + 0.42) / 1.42, 0.0, 1.0);
      vec3 paint = vec3(1.0, 0.165, 0.03);
      // Light soaks in a little, so the shaded side goes red and not grey.
      vec3 lit = paint * (wrap * wrap * vec3(1.18, 1.12, 1.05));
      lit += paint * vec3(0.66, 0.36, 0.3) * (1.0 - wrap * wrap) * (0.8 + 0.2 * n.y);
      lit += paint * clamp(-n.y, 0.0, 1.0) * vec3(0.3, 0.26, 0.2);
      lit += softbox(back, vec3(-0.8, 1.15, 0.8), vec2(0.5, 0.32), 0.34) * vec3(0.42, 0.3, 0.24) * 0.62;
      lit += softbox(back, vec3(1.7, 0.35, -0.1), vec2(0.5, 1.2), 0.5) * vec3(0.5, 0.3, 0.2) * 0.42;
      lit += edge * vec3(0.5, 0.15, 0.06);
      float inside = smoothstep(0.024, -0.002, mouth(local));
      c = mix(lit * mix(vec3(0.5, 0.26, 0.22), vec3(1.0), ao), vec3(0.035, 0.008, 0.008), inside);
    }
    c = c / (1.0 + max(c - 0.82, 0.0));
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    c += grain * 0.012;
    result = mix(result, vec4(c, 1.0), cover);
  }
  gl_FragColor = result;
}`

  const compile = (type, source) => {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    return shader
  }
  const program = gl.createProgram()
  try {
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
  } catch (error) {
    console.warn('Pip could not be drawn in 3D.', error.message)
    return null
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  const at = Object.fromEntries(['size', 'turn', 'open', 'blink', 'breath'].map((n) => [n, gl.getUniformLocation(program, n)]))

  const now = { x: 0, y: tilt, open: 0 }
  const want = { x: 0, y: tilt, open: 0 }
  let nextBlink = 2400
  let shown = false
  // More dots than the screen has, so the edges of the eyes come out smooth.
  let sharpness = Math.min((devicePixelRatio || 1) * 1.5, 2)
  let slow = 0
  let last = 0

  const draw = (time) => {
    const width = Math.max(1, Math.round(canvas.clientWidth * sharpness))
    const height = Math.max(1, Math.round(canvas.clientHeight * sharpness))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    let blink = 1
    if (time > nextBlink) {
      const part = (time - nextBlink) / 170
      blink = part < 1 ? Math.abs(part * 2 - 1) : 1
      if (part >= 1) nextBlink = time + 2200 + Math.random() * 3200
    }
    gl.uniform2f(at.size, width, height)
    gl.uniform2f(at.turn, now.x, now.y)
    gl.uniform1f(at.open, now.open)
    gl.uniform1f(at.blink, still ? 1 : blink)
    gl.uniform1f(at.breath, still ? 0 : Math.sin(time / 800))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const loop = (time) => {
    if (!shown) return
    requestAnimationFrame(loop)
    const passed = Math.min(time - last, 100)
    last = time
    // On a slow graphics chip, draw fewer dots instead of fewer frames.
    slow = passed > 34 ? slow + 1 : Math.max(0, slow - 1)
    if (slow > 10 && sharpness > 0.6) {
      sharpness *= 0.8
      slow = 0
    }
    const ease = 1 - Math.exp(-passed / 130)
    now.x += (want.x - now.x) * ease
    now.y += (want.y - now.y) * ease
    now.open += (want.open - now.open) * (1 - Math.exp(-passed / 32))
    draw(time)
  }
  new IntersectionObserver(([entry]) => {
    const before = shown
    shown = entry.isIntersecting
    if (still) draw(0)
    else if (shown && !before) requestAnimationFrame(loop)
  }).observe(canvas)
  if (still) new ResizeObserver(() => draw(0)).observe(canvas)

  return {
    /** Both from -1 to 1. Positive is right and down. */
    look: (x, y) => {
      want.x = x * 0.55
      want.y = tilt + y * 0.34
    },
    speak: (level) => {
      want.open = level
    },
  }
}
