// Both the backdrop and each lens are drawn as a four-vertex strip.
// Work in top-left CSS coordinates so the optics do not change with DPR.
export const vertex = `#version 300 es
uniform vec2 stageSize;
uniform vec4 rect;
uniform vec2 dropShadow;
out vec2 point;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float pad = 3.0 * dropShadow.x;
  point = rect.xy - pad + corner * (rect.zw + 2.0 * pad);
  vec2 clip = point / stageSize * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform sampler2D blurredScene;
uniform bool blurEnabled;
uniform bool backdrop;
uniform vec2 stageSize;
uniform vec2 crop;
uniform vec4 rect;
uniform vec4 lens; // corner radius, optical depth, curved rim width, red-blue spread
uniform vec4 light; // screen-space direction towards source, highlight, inner shadow
uniform vec4 tint;
uniform vec2 dropShadow; // offset in CSS pixels and opacity, zero during lens draws
in vec2 point;
out vec4 color;

vec4 background(vec2 p) {
  return textureLod(scene, (p / stageSize - 0.5) * crop + 0.5, 0.0);
}

vec4 glassColor(vec2 p, float edge) {
  if (!blurEnabled) return background(p);
  vec4 soft = texture(blurredScene, p / stageSize);
  // Keep the outer lip optically sharper than the flat centre.
  if (edge <= 0.0) return soft;
  return mix(soft, background(p), edge * 0.8);
}

// Exact signed distance and outward gradient, including the straight sections.
float roundedBox(vec2 p, vec2 halfSize, float radius, out vec2 normal) {
  vec2 q = abs(p) - halfSize + radius;
  vec2 outside = max(q, 0.0);
  float arc = length(outside);
  vec2 axis = q.x > q.y ? vec2(1, 0) : vec2(0, 1);
  normal = sign(p) * (arc > 0.0 ? outside / arc : axis);
  return arc + min(max(q.x, q.y), 0.0) - radius;
}

vec4 refractedColor(vec2 p, float d, float rim, vec2 normal, float depth) {
  // Ease the surface normal towards the flat interior.
  // Snell's law gives the transmitted ray. Intersect it with the source plane.
  float u = clamp(1.0 + d / rim, 0.0, 1.0);
  float slope = u * u;
  vec3 surface = vec3(normal * slope, sqrt(max(0.0, 1.0 - slope * slope)));
  vec3 ray = refract(vec3(0, 0, -1), surface, 1.0 / 1.49);
  vec2 hit = p + ray.xy * (depth / -ray.z);
  float edge = smoothstep(-rim, 0.0, d);
  vec4 base = glassColor(hit, edge);
  if (lens.w <= 0.0) return base;

  // Approximate dispersion around the green ray. Limit the spread for shallow
  // lenses so red and blue both bend inward, even at maximum dispersion.
  vec2 shift = normal * (0.5 * min(lens.w, 0.5 * depth) * slope);
  vec4 red = glassColor(hit + shift, edge);
  vec4 blue = glassColor(hit - shift, edge);
  // Preserve coverage on transparent sources with premultiplied colours.
  if (red.a > 0.0) base.r = red.r / red.a * base.a;
  if (blue.a > 0.0) base.b = blue.b / blue.a * base.a;
  return base;
}

vec4 optics(float d, float aa, vec2 normal, float rim, float depth) {
  if (depth <= 0.0 || rim <= 0.0 || d <= -rim) {
    if (!blurEnabled) return background(point);
    vec4 soft = glassColor(point, 0.0);
    return d < -aa ? soft : mix(soft, background(point), smoothstep(-aa, aa, d));
  }

  // Supersample only the steepest section of the rim along its normal.
  if (d < -0.18 * rim) return refractedColor(point, d, rim, normal, depth);
  vec4 result = vec4(0);
  for (int i=0; i<4; ++i) {
    float delta = (float(i) * 0.5 - 0.75) * aa;
    vec2 p = point + normal * delta;
    float dist = d + delta;
    result += 0.25 * (dist < 0.0
      ? refractedColor(p, dist, rim, normal, depth)
      : background(p));
  }
  return result;
}

float shadowAlpha(vec2 local, vec2 halfSize, float radius, float d) {
  // A tight contact shadow and a broader, displaced penumbra.
  vec2 unused;
  float size = dropShadow.x;
  float projected = roundedBox(local + light.xy * size, halfSize, radius, unused);
  float soft = 1.0 - smoothstep(-1.5, 2.0, projected / size);
  float contact = exp2(-max(d, 0.0) * 4.0 / size);
  return dropShadow.y * (0.72 * soft + 0.28 * contact);
}

vec3 shadeRim(vec3 base, float alpha, vec2 normal, vec2 localUV, float inset) {
  float facing = dot(normal, light.xy);
  float key = smoothstep(-0.12, 1.0, facing);
  float bounce = smoothstep(0.1, 1.0, -facing);
  // Vary the reflected light along the straight sections as well as the arcs.
  vec2 curved = normalize(normal + 0.32 * localUV);
  float glint = pow(max(dot(curved, light.xy), 0.0), 12.0);
  float line = 1.0 - smoothstep(0.45, 1.85, inset);
  float halo = exp2(-0.36 * inset);
  float reflection = line * (0.12 + 0.60 * key + 0.30 * bounce + 0.28 * glint)
                   + halo * (0.13 * key + 0.07 * bounce + 0.24 * glint);
  float inner = (0.14 + 0.86 * bounce) * smoothstep(0.0, 2.8, inset)
              * exp2(-0.19 * max(inset - 2.8, 0.0));
  base *= 1.0 - light.w * inner;
  return mix(base, vec3(alpha), min(1.0, light.z * reflection));
}

void main() {
  if (backdrop) {
    color = background(point);
    return;
  }
  vec2 halfSize = rect.zw * 0.5;
  vec2 local = point - rect.xy - halfSize;
  float limit = min(halfSize.x, halfSize.y);
  float radius = min(lens.x, limit);
  vec2 normal;
  float d = roundedBox(local, halfSize, radius, normal);
  float aa = max(0.0001, 0.5 * fwidth(d));
  float coverage = 1.0 - smoothstep(-aa, aa, d);
  if (dropShadow.x > 0.0) {
    if (d < -aa) discard;
    color = vec4(0.0, 0.0, 0.0, shadowAlpha(local, halfSize, radius, d) * (1.0 - coverage));
    return;
  }
  if (d > aa) discard;
  float rim = min(lens.z, limit);
  float depth = min(lens.y, limit);
  float inset = max(0.0, -d) / clamp(limit / 36.0, 0.5, 1.0);
  bool lit = (light.z > 0.0 || light.w > 0.0) && inset < 32.0;
  if (!lit && tint.a == 0.0 && !blurEnabled && (depth <= 0.0 || d <= -rim)) discard;
  color = optics(d, aa, normal, rim, depth);
  vec3 surface = mix(color.rgb, tint.rgb * color.a, tint.a);
  if (lit) surface = shadeRim(surface, color.a, normal, local / halfSize, inset);
  color.rgb = mix(color.rgb, surface, coverage);
}`
