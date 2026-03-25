import sharp from 'sharp';

// Create a 100x100 transparent image with a red pixel at (0,49)
const buf = await sharp({
  create: {
    width: 100,
    height: 100,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 }
  }
})
  .composite([{
    input: Buffer.from([255, 0, 0, 255]),
    raw: { width: 1, height: 1, channels: 4 },
    blend: 'over',
    left: 0,
    top: 49,
  }]})
  .raw()
  .toBuffer({ resolveWithObject: true });

const w = buf.info.width, h = buf.info.height;
console.log('Image size:', w, 'x', h);
const d = buf.data;

// Check pixel at (0,49) — should be red
const idx49 = (49 * w + 0) * 4;
console.log('(0,49) RGBA:', d[idx49], d[idx49+1], d[idx49+2], d[idx49+3]);
// Check pixel at (0,50) — should be transparent
const idx50 = (50 * w + 0) * 4;
console.log('(0,50) RGBA:', d[idx50], d[idx50+1], d[idx50+2], d[idx50+3]);

// Extract with top=49, height=1
const e1 = await sharp(d, { raw: { width: w, height: h, channels: 4 } })
  .extract({ left: 0, top: 49, width: w, height: 1 })
  .raw()
  .toBuffer();
console.log('\nextract(top=49, height=1) — 100 pixels, row 49');
console.log('pixel[0] RGBA (should be red):', e1[0], e1[1], e1[2], e1[3]);
console.log('pixel[1] RGBA (should be red):', e1[4], e1[5], e1[6], e1[7]);

// Extract with top=50, height=1
const e2 = await sharp(d, { raw: { width: w, height: h, channels: 4 } })
  .extract({ left: 0, top: 50, width: w, height: 1 })
  .raw()
  .toBuffer();
console.log('\nextract(top=50, height=1) — 100 pixels, row 50');
console.log('pixel[0] RGBA (should be transparent):', e2[0], e2[1], e2[2], e2[3]);
console.log('pixel[1] RGBA (should be transparent):', e2[4], e2[5], e2[6], e2[7]);
