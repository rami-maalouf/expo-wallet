// render the development ribbons on top of expo wallet's production artwork.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const asset = (name) => fileURLToPath(new URL(`../assets/${name}`, import.meta.url));
for (const [variant, label] of [['local', 'LOCAL'], ['develop', 'DEV']]) {
  const ribbon = Buffer.from(`<svg width="1024" height="150" xmlns="http://www.w3.org/2000/svg">
    <rect width="1024" height="150" fill="#192336"/>
    <text x="512" y="107" font-family="Helvetica Neue, sans-serif" font-weight="700"
      font-size="90" text-anchor="middle" letter-spacing="10" fill="#fffdf8">${label}</text>
  </svg>`);
  await sharp(asset('icon.png')).resize(1024, 1024)
    .composite([{ input: ribbon, gravity: 'south' }]).png().toFile(asset(`icon-${variant}.png`));
}
