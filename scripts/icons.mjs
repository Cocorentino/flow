import sharp from 'sharp';
import { readFile, mkdir } from 'node:fs/promises';
await mkdir('public/icons', { recursive: true });
const svg = await readFile('public/favicon.svg');
for (const size of [192, 512, 180])
  await sharp(svg)
    .resize(size, size)
    .png()
    .toFile(`public/icons/${size === 180 ? 'apple-touch-icon' : `icon-${size}`}.png`);
const mask = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#496c58"/><path d="M160 330V215a50 50 0 0 1 96 0 50 50 0 0 1 96 0v115" fill="none" stroke="#fbfaf6" stroke-width="37" stroke-linecap="round"/><circle cx="352" cy="155" r="22" fill="#dce7a9"/></svg>',
);
await sharp(mask).png().toFile('public/icons/maskable-512.png');
