// Both the backdrop and each lens are drawn as a four-vertex strip.
// Work in top-left CSS coordinates so the optics do not change with DPR.
export const vertex = `#version 300 es
uniform vec2 stageSize;
uniform vec4 rect;
out vec2 point;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  point = rect.xy + corner * rect.zw;
  vec2 clip = point / stageSize * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform vec2 stageSize;
uniform vec2 crop;
uniform vec4 rect;
uniform vec3 lens; // corner radius, optical depth, curved rim width
in vec2 point;
out vec4 color;

vec4 background(vec2 p) {
  return texture(scene, (p / stageSize - 0.5) * crop + 0.5);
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

vec2 traceRay(float d, float rim, vec2 normal, float depth) {
  // Ease the surface normal towards the flat interior.
  // Snell's law gives the transmitted ray. Intersect it with the source plane.
  float u = clamp(1.0 + d / rim, 0.0, 1.0);
  float slope = u * u;
  vec3 surface = vec3(normal * slope, sqrt(max(0.0, 1.0 - slope * slope)));
  vec3 ray = refract(vec3(0, 0, -1), surface, 1.0 / 1.49);
  return ray.xy * (depth / -ray.z);
}

void main() {
  if (lens.y <= 0.0) {
    color = background(point);
    return;
  }
  vec2 halfSize = rect.zw * 0.5;
  float limit = min(halfSize.x, halfSize.y);
  float rim = min(lens.z, limit);
  float depth = min(lens.y, limit);
  vec2 normal;
  float d = roundedBox(point - rect.xy - halfSize, halfSize, min(lens.x, limit), normal);
  float aa = max(0.0001, 0.5 * fwidth(d));
  if (d > aa || d <= -rim) discard;

  // Supersample only the steepest section of the rim along its normal.
  if (d < -0.18 * rim) {
    color = background(point + traceRay(d, rim, normal, depth));
    return;
  }
  color = vec4(0);
  for (int i=0; i<4; ++i) {
    float delta = (float(i) * 0.5 - 0.75) * aa;
    vec2 offset = d + delta < 0.0 ? traceRay(d + delta, rim, normal, depth) : vec2(0);
    color += 0.25 * background(point + normal * delta + offset);
  }
}`
