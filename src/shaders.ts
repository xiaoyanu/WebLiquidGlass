// Both the backdrop and each lens are drawn as a four-vertex strip.
// Work in top-left CSS coordinates so the optics do not change with DPR.
export const vertex = `#version 300 es
uniform vec2 stageSize;
uniform bool panelPass;
uniform vec4 rect;
uniform vec2 dropShadow;
uniform vec2 rail;
uniform highp int layer;
out vec2 point;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float pad = 3.0 * dropShadow.x + (layer==0?0.0:2.0);
  if (rail.y > 0.0) pad += rail.y + 1.0;
  point = rect.xy - pad + corner * (rect.zw + 2.0 * pad);
  // A top-layer panel may extend outside the stage. Map the entire panel
  // to its viewport while preserving stage coordinates for texture sampling.
  vec2 clip = (panelPass ? corner : point / stageSize) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

export const fragment = `#version 300 es
precision highp float;
uniform highp int layer;
uniform sampler2D underlay;
uniform sampler2D tabLabels;
uniform vec4 tabRect;
uniform vec4 patchOrigin;
uniform vec2 pixelScale;
uniform float softening;
uniform float magnification;
uniform sampler2D scene;
uniform sampler2D blurredScene;
uniform bool blurEnabled;
uniform bool backdrop;
uniform bool panelPass;
uniform vec2 stageSize;
uniform vec2 crop;
uniform vec3 ripple;
uniform vec4 rect;
uniform vec4 singleLens;
uniform float bottomRadius;
uniform vec4 singleLight;
uniform vec4 singleTint;
uniform vec3 singleInteraction;
uniform vec2 material; // rim reflection and local pressure enabled
float reflectionStrength;
vec2 displacement;
uniform vec4 control; // resting frost, clear surface, signed motion, rail fill or check stroke
uniform vec2 rail;
uniform bool vertical;
uniform highp sampler2D shapes;
uniform highp ivec2 shapeRange;
vec4 lens; // corner radius, optical depth, curved rim width, red-blue spread
vec4 light; // screen-space direction towards source, highlight, inner shadow
vec4 tint;
float contactLight;
uniform vec2 dropShadow; // offset in CSS pixels and opacity, zero during lens draws
in vec2 point;
out vec4 color;

// The sharp and blurred images must move together, even under a floating
// panel. Only the supplied stage texture is sampled, never page content.
vec2 scenePoint(vec2 p) {
  if (ripple.z < 0.0) return p;
  vec2 delta = p - ripple.xy;
  float d = length(delta);
  float t = ripple.z;
  float reach = min(680.0, .84 * length(stageSize));
  float wave = (d - reach * t * (2.0 - t)) / (32.0 + 38.0 * t);
  float amplitude = smoothstep(0.0, .12, t) * (1.0 - t);
  return p + delta / max(1.0, d) * wave * exp(-wave * wave) * 32.0 * amplitude;
}

vec4 background(vec2 p) {
  return textureLod(scene, (scenePoint(p) / stageSize - 0.5) * crop + 0.5, 0.0);
}

vec4 underlaySample(vec2 px) {
  px = clamp(px,vec2(0.5),patchOrigin.zw-0.5);
  return textureLod(underlay,px/vec2(textureSize(underlay,0)),0.0);
}

vec4 thumbColor(vec2 offset, vec2 shift, float blur) {
  vec2 px = gl_FragCoord.xy + offset * pixelScale - patchOrigin.xy;
  vec4 centre = underlaySample(px);
  if (lens.w > 0.0) {
    centre.r = underlaySample(px + shift * pixelScale).r;
    centre.b = underlaySample(px - shift * pixelScale).b;
  }
  if (blur < 0.1) return centre;
  vec2 stepSize = blur * abs(pixelScale);
  return 0.5 * centre + 0.125 * (underlaySample(px+stepSize) + underlaySample(px-stepSize)
    + underlaySample(px+vec2(stepSize.x,-stepSize.y)) + underlaySample(px+vec2(-stepSize.x,stepSize.y)));
}

// A white resting cap has a cool, rounded edge and a neutral centre.
vec3 frostColor(vec2 uv, float d, float limit) {
  float edge = pow(clamp(1.0 + d / max(limit, 0.01), 0.0, 1.0), 1.8);
  return vec3(1.0) - vec3(.097,.083,.060) * edge * (.72 + .28 * uv.y);
}

// The lip reflects a sliver of the local stage. A second, softer arc on the
// far side concentrates transmitted light. Both roll around the touch point.
vec3 polishGlass(vec3 base, float alpha, vec2 normal, vec2 uv, float d, float rim) {
  float edge = clamp(1.0+d/rim,0.0,1.0);
  vec2 direction = light.xy + singleInteraction.xy * (1.55 * singleInteraction.z);
  direction += (vertical ? vec2(0, 1) : vec2(1, 0)) * control.z * 2.0;
  // Fade the directional lobe when the finger opposes the key light.
  direction /= max(.5,length(direction));
  vec2 curved = normalize(normal + .44 * uv + vec2(.0001));
  float facing = dot(curved,direction);
  float key = pow(max(0.0,facing),8.0);
  float bounce = pow(max(0.0,-facing),4.0);
  float band = exp2(-65.0 * (edge-.7) * (edge-.7));
  float lip = smoothstep(.63,1.0,edge);
  vec2 mirror = vec2(.5) * rect.zw * (.78*normal - uv);
  vec4 reflected = underlaySample(gl_FragCoord.xy - patchOrigin.xy + mirror * pixelScale);
  float intensity = light.z * control.y;
  base = mix(base,reflected.rgb * (alpha / max(.001,reflected.a)),.28 * lip * intensity);
  vec3 lightColor = vec3(.88,.96,1.0) * key * (.20*band+.54*lip);
  lightColor += vec3(1.0,.94,.84) * bounce * (.17*band+.35*lip);
  lightColor += vec3(.8,.91,1.0) * (.12*lip + .13*contactLight*band);
  return base + (vec3(alpha)-base) * lightColor * intensity;
}

vec4 glassColor(vec2 p, float edge) {
  if (!blurEnabled) return background(p);
  vec4 soft = texture(blurredScene, scenePoint(p) / stageSize);
  // Keep the outer lip optically sharper than the flat centre.
  if (edge <= 0.0) return soft;
  return mix(soft, background(p), edge * 0.8);
}

// Sample beyond the local thumb capture. Near the outer edge the curved
// surface sees further out into the scene. Subtract the colour under that
// side of the lens so a uniform backdrop cannot tint the rim twice.
vec3 tabReflection(vec2 normal, float d, float limit) {
  float weight = clamp(1.0 + d / (0.58 * limit), 0.0, 1.0);
  if (weight <= 0.0) return vec3(0);
  vec2 lip = point - normal * d;
  float reach = clamp(0.55 * tabRect.w, 24.0, 96.0) * weight;
  vec2 look = normal * reach;
  vec3 outside = 0.25 * glassColor(lip + look * 0.4, 0.0).rgb
               + 0.35 * glassColor(lip + look * 0.7, 0.0).rgb
               + 0.40 * glassColor(lip + look, 0.0).rgb;
  vec3 inside = glassColor(lip - normal * min(limit, reach * 0.75), 0.0).rgb;
  return (outside - inside) * weight * control.y * light.z;
}

// The default checkbox is a cubic superellipse. Its normal turns gradually
// from the middle of each side, with no line-to-arc join. Divide the implicit
// field by its gradient length to keep the rim width in CSS pixels.
float roundedBox(vec2 p, vec2 halfSize, float radius, out vec2 normal) {
  if (radius < 0.0) {
    vec2 u = abs(p) / halfSize;
    float r = pow(dot(u * u, u), 1.0 / 3.0);
    if (r < 0.0001) {
      normal = vec2(0.0);
      return -min(halfSize.x, halfSize.y);
    }
    vec2 gradient = sign(p) * u * u / halfSize;
    float scale = length(gradient);
    normal = gradient / scale;
    return (r - 1.0) * r * r / scale;
  }
  vec2 q = abs(p) - halfSize + radius;
  vec2 outside = max(q, 0.0);
  float arc = length(outside);
  vec2 axis = q.x > q.y ? vec2(1, 0) : vec2(0, 1);
  normal = sign(p) * (arc > 0.0 ? outside / arc : axis);
  return arc + min(max(q.x, q.y), 0.0) - radius;
}

// Lift the outer rail around the current contact.
float railField(vec2 p, vec2 halfSize, float radius, out vec2 normal) {
  if (rail.y == 0.0) return roundedBox(p, halfSize, radius, normal);
  float x = p.x - rail.x;
  float reach = 1.32 * halfSize.y;
  float lift = rail.y * exp(-x * x / (reach * reach));
  float slope = -2.0 * x * lift / (reach * reach);
  float scale = halfSize.y / (halfSize.y + lift);
  p.y *= scale;
  float d = roundedBox(p, halfSize, radius, normal);
  // Transform the gradient too so refraction, highlights and shadow follow the curve.
  normal.x -= normal.y * p.y * slope / (halfSize.y + lift);
  normal.y *= scale;
  float len = max(0.5, length(normal));
  normal /= len;
  return d / len;
}

// With k = 2 * merge-distance, two parallel edges meet at the requested gap.
// The derivative of this polynomial is the blend weight for the two gradients.
float smoothUnion(float a, float b, float k, out float weight) {
  weight = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  if (weight >= 1.0) return b;
  return mix(a, b, weight) - k * weight * (1.0 - weight);
}

// Compute distance in CSS pixels so the highlight stays round on a wide pill.
float contactAt(vec2 local, vec2 halfSize, vec3 touch) {
  if (touch.z <= 0.0) return 0.0;
  vec2 delta = (local - touch.xy * halfSize) / max(1.0, min(halfSize.x, halfSize.y));
  return touch.z * exp2(-0.85 * dot(delta, delta));
}

// Radial gradient of a shallow depression. A compact support keeps the
// surrounding photograph still, including on very wide lenses.
vec2 pressOffset(vec2 p, vec2 halfSize, vec3 touch) {
  vec2 delta = p - touch.xy * halfSize;
  float radius = clamp(min(halfSize.x,halfSize.y) * .82, 18.0, 84.0);
  float falloff = max(0.0, 1.0 - dot(delta,delta) / (radius * radius));
  return delta * (.46 * touch.z * falloff * falloff);
}

float mergedField(out vec2 normal, out vec2 uv, out float limit, out vec3 shadow) {
  float d = 1e10;
  normal = vec2(0);
  uv = vec2(0);
  limit = 0.0;
  float distanceScale = 1.0;
  shadow = vec3(1e10,0,0);
  for (int i = 0; i < shapeRange.y; ++i) {
    int row = shapeRange.x + i;
    vec4 box = texelFetch(shapes, ivec2(0,row), 0);
    vec4 params = texelFetch(shapes, ivec2(1,row), 0);
    vec4 lighting = texelFetch(shapes, ivec2(2,row), 0);
    vec4 extra = texelFetch(shapes, ivec2(4,row), 0);
    vec2 p = point - box.xy;
    float extent = min(box.z, box.w);
    float radius = min(params.x, extent);
    vec2 gradient;
    float b = roundedBox(p, box.zw, radius, gradient);
    float k = max(0.0001, 2.0 * min(distanceScale, extra.x));
    float h;
    d = smoothUnion(d, b, k, h);
    distanceScale = mix(distanceScale, extra.x, h);
    normal = mix(normal, gradient, h);
    if (dropShadow.x > 0.0) {
      float t;
      float projected = roundedBox(p + lighting.xy * extra.y, box.zw, radius, gradient);
      shadow.x = smoothUnion(shadow.x, projected, k, t);
      shadow.yz = mix(shadow.yz, extra.yz, t);
    } else {
      uv = mix(uv, p / box.zw, h);
      limit = mix(limit, extent, h);
      lens = mix(lens, params, h);
      light = mix(light, lighting, h);
      tint = mix(tint, texelFetch(shapes, ivec2(3,row), 0), h);
      reflectionStrength = mix(reflectionStrength, extra.w, h);
      vec4 touch = texelFetch(shapes, ivec2(5,row), 0);
      if (touch.w > 0.0) displacement += pressOffset(p, box.zw, touch.xyz);
      else contactLight = max(contactLight, contactAt(p, box.zw, touch.xyz));
    }
  }
  // At the saddle the gradients cancel. Fade the bend continuously there.
  normal /= max(0.42, length(normal));
  return d;
}

vec2 rayOffset(float d, float rim, vec2 normal, float depth, out vec2 shift) {
  // Ease the surface normal towards the flat interior.
  // Snell's law gives the transmitted ray. Intersect it with the source plane.
  float u = clamp(1.0 + d / rim, 0.0, 1.0);
  float slope = u * u;
  vec2 bend = normal * slope;
  vec3 surface = vec3(bend, sqrt(max(0.0, 1.0 - dot(bend, bend))));
  vec3 ray = refract(vec3(0, 0, -1), surface, 1.0 / 1.49);
  // Limit the colour spread so both rays bend inward on shallow lenses.
  shift = normal * (0.5 * min(lens.w, 0.5 * depth) * slope);
  return ray.xy * (depth / -ray.z);
}

vec4 refractedColor(vec2 p, float d, float rim, vec2 normal, float depth) {
  vec2 shift;
  vec2 hit = p + displacement + rayOffset(d, rim, normal, depth, shift);
  float edge = smoothstep(-rim, 0.0, d);
  vec4 base = glassColor(hit, edge);
  if (lens.w <= 0.0) return base;

  vec4 red = glassColor(hit + shift, edge);
  vec4 blue = glassColor(hit - shift, edge);
  // Preserve coverage on transparent sources with premultiplied colours.
  if (red.a > 0.0) base.r = red.r / red.a * base.a;
  if (blue.a > 0.0) base.b = blue.b / blue.a * base.a;
  return base;
}

vec4 optics(float d, float aa, vec2 normal, float rim, float depth) {
  if (depth <= 0.0 || rim <= 0.0 || d <= -rim) {
    if (!blurEnabled) return background(point + displacement * smoothstep(0.0, aa * 2.0, -d));
    vec4 soft = glassColor(point + displacement, 0.0);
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

float shadowAlpha(vec3 shadow, float d) {
  // A tight contact shadow and a broader, displaced penumbra.
  float size = max(0.001, shadow.y);
  float soft = 1.0 - smoothstep(-1.5, 2.0, shadow.x / size);
  float contact = exp2(-max(d, 0.0) * 4.0 / size);
  return shadow.z * (0.72 * soft + 0.28 * contact);
}

vec3 shadeRim(vec3 base, float alpha, vec2 normal, vec2 localUV, float inset) {
  float facing = dot(normal, light.xy);
  float key = smoothstep(-0.12, 1.0, facing);
  float bounce = smoothstep(0.1, 1.0, -facing);
  // Vary the reflected light along the straight sections as well as the arcs.
  vec2 curved = normal + 0.32 * localUV;
  curved /= max(0.001, length(curved));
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

// The two round strokes use the same 24-unit coordinates as the SVG fallback.
float checkStroke(vec2 p, vec2 a, vec2 b, float progress) {
  vec2 line = b - a;
  float t = clamp(dot(p - a, line) / dot(line, line), 0.0, progress);
  return length(p - a - t * line);
}

void main() {
  if (backdrop) {
    color = background(point);
    return;
  }
  lens = singleLens;
  light = singleLight;
  tint = singleTint;
  contactLight = 0.0;
  displacement = vec2(0.0);
  reflectionStrength = material.x;
  vec2 normal, uv;
  float limit, d;
  vec3 shadow;
  if (shapeRange.y > 0) {
    d = mergedField(normal, uv, limit, shadow);
  } else {
    vec2 halfSize = rect.zw * 0.5;
    vec2 local = point - rect.xy - halfSize;
    if (material.y > 0.0) displacement = pressOffset(local, halfSize, singleInteraction);
    else contactLight = contactAt(local, halfSize, singleInteraction);
    limit = min(halfSize.x, halfSize.y);
    float radius = min(local.y > 0.0 ? bottomRadius : lens.x, limit);
    uv = local / halfSize;
    d = railField(local, halfSize, radius, normal);
    if (dropShadow.x > 0.0) {
      vec2 unused;
      float projected = railField(local + light.xy * dropShadow.x, halfSize, radius, unused);
      shadow = vec3(projected,dropShadow);
    }
  }
  // Keep the small, continuous edge equally soft at every angle.
  bool softCorners = shapeRange.y == 0 && lens.x < 0.0;
  bool roundOverlay = layer == 2 && lens.x >= limit && abs(rect.z - rect.w) < .01;
  float aa = max(0.0001, softCorners || roundOverlay ? 0.8 * length(vec2(dFdx(d), dFdy(d))) : 0.5 * fwidth(d));
  float coverage = 1.0 - smoothstep(-aa, aa, d);
  if (dropShadow.x > 0.0) {
    if (d < -aa) discard;
    color = vec4(0.0, 0.0, 0.0, shadowAlpha(shadow, d) * (1.0 - coverage));
    return;
  }
  if (d > aa) discard;
  // The antialiased part of a control covers the previous surface. Never
  // replace uncovered samples with the original photo behind the track.
  if(layer==1){
    if (control.w != 0.0) {
      float distance = uv.x * sign(control.w) - (2.0 * abs(control.w) - 1.0);
      float pixel = max(.00001, .5 * fwidth(uv.x));
      coverage *= 1.0 - smoothstep(-pixel,pixel,distance);
    }
    if (control.x > 0.0) tint.rgb = frostColor(uv,d,limit);
    color=vec4(tint.rgb,1.0)*(tint.a*coverage);
    return;
  }
  float rim = min(lens.z, limit);
  float depth = min(lens.y * (1.0 + 0.28 * contactLight), limit);
  // A thin highlight on a small circle can otherwise fall between two
  // pixel centres. Keep its width independent of the direction of the arc.
  float inset = max(0.0, -d) / clamp(limit / 36.0, roundOverlay ? .86 : softCorners ? .68 : .5, 1.0);
  bool lit = (light.z > 0.0 || light.w > 0.0) && inset < 32.0;
  // Only the stage already contains the scene. A separate panel starts
  // empty, so even its completely clear centre needs the background sample.
  float band = min(limit, max(10.0, rim));
  bool mirror = reflectionStrength > 0.0 && d > -band;
  if (!panelPass && layer==0 && !lit && !mirror && displacement == vec2(0.0) && contactLight == 0.0 && tint.a == 0.0 && !blurEnabled && (depth <= 0.0 || d <= -rim)) discard;
  bool tab = layer == 2 && tabRect.z > 0.0;
  vec2 offset = vec2(0.0);
  vec2 shift = vec2(0.0);
  float edge = 0.0;
  if (layer == 2) {
    if (tab && rim > 0.0) {
      // One optical path for both the labels and the bar beneath them.
      // The curved lip looks inwards far enough to fold the picture back
      // on itself. The centre stays legible and magnifies with the lift.
      edge = 1.0 - smoothstep(0.0, rim, -d);
      float profile = pow(clamp(-0.35 * d / rim, 0.0, 1.0), 1.0 / 1.4);
      float height = sqrt(profile * (2.0 - profile));
      float bend = pow(edge, 1.6);
      vec2 local = 0.5 * rect.zw * uv;
      offset = local / (1.0 + magnification * height) - local;
      offset -= normal * min(lens.y, limit) * bend;
      shift = -normal * min(0.5 * lens.w, 0.5 * lens.y) * bend;
    } else if (depth > 0.0 && rim > 0.0) {
      offset = rayOffset(d, rim, normal, depth, shift);
      float dome = max(0.0,1.0-dot(uv,uv));
      offset -= .5 * rect.zw * uv * magnification * dome;
      // Inertia shifts the optical centre independently of the selected value.
      offset += (vertical ? vec2(0, 1) : vec2(1, 0)) * control.z * limit * dome;
      edge = smoothstep(-rim,0.0,d);
      vec2 across = vertical ? vec2(uv.x, 0) : vec2(0, uv.y);
      offset -= across * limit * magnification * .42 * edge;
    }
    color = thumbColor(offset,shift,softening + .58 * edge * control.y);
    if(control.x>0.0)tint.rgb=frostColor(uv,d,limit);
  } else {
    color = optics(d, aa, normal, rim, depth);
  }
  vec3 surface = mix(color.rgb, tint.rgb * color.a, tint.a);
  if (mirror) {
    // Sample the supplied scene along the outward normal. Matching scenery
    // contributes no extra light, and transparent samples add no black fringe.
    float weight = smoothstep(-band, 0.0, d);
    vec2 lip = point - normal * d;
    vec2 reach = normal * min(96.0, limit) * (.25 + .75 * weight);
    vec4 outside = .5 * (background(lip + reach) + background(lip + .55 * reach));
    surface += (outside.rgb * color.a - surface * outside.a) * (.68 * weight * reflectionStrength);
  }
  if (lit) surface = shadeRim(surface, color.a, normal, uv, inset);
  if (layer==2 && control.y>0.0) {
    surface = polishGlass(surface,color.a,normal,uv,d,max(rim,1.0));
  } else if (contactLight > 0.0) {
    float glint = 0.09 + 0.46 * exp2(-0.6 * inset);
    surface = mix(surface, vec3(color.a), contactLight * light.z * glint);
  }
  if (layer == 2 && control.w > 0.0) {
    // Bend ink with the same ray as the panel. Attenuate the grazing rays
    // to keep the stroke from reflecting a second time in the outer rim.
    vec2 local = .5 * rect.zw * uv;
    local += .45 * offset * smoothstep(0.0, 3.0, -d);
    float bulge = min(.65, depth / limit) * (.22 + .19 * contactLight);
    float dome = max(0.0, 1.0 - dot(uv,uv));
    local *= 1.0 - bulge * dome * dome * dome;
    vec2 p = 12.0 + local * (12.0 / limit);
    vec2 joint = vec2(10.0, 16.5);
    float stroke = checkStroke(p, vec2(5.8, 12.2), joint, min(1.0, control.w * 3.0));
    if (control.w > 1.0 / 3.0)
      stroke = min(stroke, checkStroke(p, joint, vec2(18.4, 7.7), control.w * 1.5 - .5));
    float feather = max(.01, .5 * fwidth(stroke));
    float ink = (1.0 - smoothstep(1.35 - feather, 1.35 + feather, stroke)) * smoothstep(0.0, .09, control.w);
    surface = mix(surface, vec3(1.0), ink);
    color.a = mix(color.a, 1.0, ink);
  }
  if (tab) {
    vec3 reflected = tabReflection(normal, d, limit);
    surface = clamp(surface + max(reflected, 0.0) * (color.a - surface)
                            + min(reflected, 0.0) * surface * 0.65, 0.0, color.a);
    vec2 coord = (point + offset - tabRect.xy) / tabRect.zw;
    vec2 spread = shift / tabRect.zw;
    // The steep bend compresses many texels into the last few pixels.
    // The label strip is already at 2x. Limit filtering to one mip level
    // so the colour split remains visible on a phone-sized lens.
    float lod = pow(edge, 1.3) * control.y;
    vec4 label = textureLod(tabLabels, coord, lod);
    vec4 red = textureLod(tabLabels, coord + spread, lod);
    vec4 blue = textureLod(tabLabels, coord - spread, lod);
    surface = surface * (1.0 - vec3(red.a, label.a, blue.a)) + vec3(red.r, label.g, blue.b);
    color.a += (1.0 - color.a) * label.a;
  }
  if(layer==2 || panelPass)color=vec4(surface,color.a)*coverage;
  else color.rgb = mix(color.rgb, surface, coverage);
}`
