/**
 * Traces an image that was drawn with a known, small palette (unstock's
 * duotone and flat styles). Every pixel is assigned to its nearest palette
 * color, or to the white background, and each color is traced on its own with
 * the same tracer and settings as the monochrome mode. The result is one clean
 * shape layer per color, instead of the thousands of anti-aliasing shades the
 * general color mode finds in these images.
 */

import { convertToMonochromeSVG } from './monochrome.js';

const WHITE = [255, 255, 255];
const toRGB = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * @param {ImageData} imageData
 * @param {string[]} colors Six-digit hex colors without '#', in drawing order.
 * @return {Promise<string>} The SVG text.
 */
const convertToPaletteSVG = async (imageData, colors) => {
  const { width, height, data } = imageData;
  const palette = [WHITE, ...colors.map(toRGB)];
  const nearest = new Uint8Array(width * height);
  for (let p = 0, i = 0; p < nearest.length; p++, i += 4) {
    if (data[i + 3] < 128) {
      continue; // transparent counts as background
    }
    let best = 0;
    let bestDistance = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const dr = data[i] - palette[c][0];
      const dg = data[i + 1] - palette[c][1];
      const db = data[i + 2] - palette[c][2];
      const distance = dr * dr + dg * dg + db * db;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = c;
      }
    }
    nearest[p] = best;
  }

  let open = '';
  const layers = [];
  for (let c = 1; c < palette.length; c++) {
    const mask = new ImageData(width, height);
    mask.data.fill(255);
    let used = false;
    for (let p = 0, i = 0; p < nearest.length; p++, i += 4) {
      if (nearest[p] === c) {
        mask.data[i] = mask.data[i + 1] = mask.data[i + 2] = 0;
        used = true;
      }
    }
    if (!used) {
      continue;
    }
    const svg = await convertToMonochromeSVG(mask);
    const match = svg && svg.match(/^([\s\S]*?<svg[^>]*>)([\s\S]*)<\/svg>\s*$/);
    if (!match || !/<path/.test(match[2])) {
      continue;
    }
    open = open || match[1];
    layers.push(match[2].replaceAll('fill="#000000"', `fill="#${colors[c - 1]}"`));
  }
  return layers.length ? `${open}${layers.join('')}</svg>` : '';
};

export { convertToPaletteSVG };
