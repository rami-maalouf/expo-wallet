import { Skia } from '@shopify/react-native-skia';

// the engraving follows two overlapping families of offset ellipses.
export const metal = Skia.RuntimeEffect.Make(`
uniform float2 size;
uniform float tilt;
uniform float frost;

half4 main(float2 point) {
  float2 uv = point / size;
  float2 p = float2(uv.x * 1.586, uv.y);
  float grain = fract(sin(dot(floor(point * 1.7), float2(12.9898, 78.233))) * 43758.5453);
  float light = clamp(0.40 + uv.x * 0.32 - uv.y * 0.35 + tilt * 0.12, 0.0, 1.0);
  float3 navy = mix(float3(.047,.082,.132), float3(.18,.25,.31), light);
  float3 slate = mix(float3(.16,.21,.25), float3(.42,.50,.54), light);
  float3 base = mix(navy, slate, frost) + (grain - .5) * .018;

  float2 a = p - float2(1.58, -.09);
  float2 b = p - float2(1.39, -.18);
  float r = length(a * float2(.80, 1.18)) + .055 * sin(a.y * 5.0 + a.x * 2.6);
  float s = length(b * float2(.92, 1.03)) + .045 * cos(b.y * 5.0 - b.x * 3.7);
  float band = smoothstep(.35,.41,r) * (1.0 - smoothstep(1.06,1.15,r));
  float halo = smoothstep(.28,.48,s) * (1.0 - smoothstep(.80,.94,s));
  float line = 1.0 - smoothstep(.035,.19,abs(fract(r * 46.0) - .5));
  float crossLine = 1.0 - smoothstep(.035,.19,abs(fract(s * 52.0) - .5));
  float glint = pow(max(0.0, 1.0 - abs(uv.x * .8 + uv.y * .38 - .71 - tilt * .27)), 5.0);
  float3 foil = mix(float3(.47,.275,.18),float3(1.0,.78,.53),glint);
  foil = mix(foil, mix(float3(.44,.58,.65),float3(.87,.96,1.0),glint),frost);
  float ink = max(line * band, crossLine * halo * .52);
  return half4(mix(base, foil, ink * (.74 + .22 * glint)),1);
}
`);
