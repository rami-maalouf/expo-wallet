import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';
import { TurboModuleRegistry } from 'react-native';

const width = 384;
const height = 240;

// each pixel measures the boundary between its two nearest crystal seeds.
const crystalKernel = `
@group(0) @binding(0) var<storage, read_write> pixels: array<u32>;

fn seed(p: vec2<f32>) -> vec2<f32> {
  let h = vec2(dot(p, vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)));
  return fract(sin(h) * 43758.5453);
}

@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= 384u || id.y >= 240u) { return; }
  let uv = vec2<f32>(id.xy) / vec2(384.0,240.0);
  let p = uv * vec2(22.0,14.0);
  let cell = floor(p);
  var nearest = 8.0;
  var second = 8.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let neighbor = cell + vec2<f32>(f32(x),f32(y));
      let d = distance(p, neighbor + seed(neighbor));
      second = min(second, max(nearest,d));
      nearest = min(nearest,d);
    }
  }
  let seam = 1.0 - smoothstep(0.014,0.085,second-nearest);
  let edge = smoothstep(0.30,1.04,uv.x * 0.75 + uv.y * 0.35);
  let alpha = edge * (0.035 + 0.36 * seam);
  pixels[id.y * 384u + id.x] = pack4x8unorm(vec4(0.78,0.91,0.99,alpha));
}`;

async function makeFrost(): Promise<SkImage | null> {
  if (!TurboModuleRegistry.get('WebGPUModule')) return null;
  // loading the binding here keeps the skia path available inside expo go.
  await import('react-native-webgpu');
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const byteLength = width * height * 4;
  let output: GPUBuffer | undefined;
  let staging: GPUBuffer | undefined;
  try {
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: crystalKernel }), entryPoint: 'main' },
    });
    output = device.createBuffer({ size: byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    staging = device.createBuffer({ size: byteLength, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const bindings = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.dispatchWorkgroups(width / 8, height / 8);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, staging, 0, byteLength);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(staging.getMappedRange()).slice();
    staging.unmap();
    return Skia.Image.MakeImage(
      { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul },
      Skia.Data.fromBytes(bytes),
      width * 4,
    );
  } finally {
    staging?.destroy();
    output?.destroy();
    device.destroy();
  }
}

let cached: Promise<SkImage | null> | undefined;

export function frozenPatina() {
  // the shared texture is immutable and costs one dispatch per app session.
  return cached ??= makeFrost().catch(() => null);
}
