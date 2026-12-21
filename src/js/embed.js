/**
 * Embedded mode for unstock.ai.
 *
 * unstock.ai loads this page in a hidden frame as `/?src=<image id>&embed` when
 * someone presses "Download SVG". The page traces the image with the same
 * tracer and settings as when it is opened normally (once per color for images
 * with a known palette, see palette.js), optimizes the result the way the Save
 * button does, and hands the SVG text back to the page that embedded it.
 */

import { svgOutput } from './domrefs.js';
import { optimizeSVG } from './svgo.js';

// The only pages allowed to receive the result.
const PARENTS = [
  'https://unstock.ai',
  'https://www.unstock.ai',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const params = new URL(location.href).searchParams;
const embedded = params.has('embed') && window.parent !== window;
let sent = false;

const post = (message) => {
  // postMessage only delivers to a parent whose origin matches, so trying each
  // allowed origin reaches the real parent and nobody else.
  for (const origin of PARENTS) {
    window.parent.postMessage({ ...message, src: params.get('src') }, origin);
  }
};

/**
 * The colors the image was drawn with, when the embedding page knows them
 * (`&colors=000000,FF6B35`). Empty means a plain black-on-white trace.
 */
const palette = embedded
  ? (params.get('colors') || '')
      .split(',')
      .filter((color) => /^[0-9a-fA-F]{6}$/.test(color))
      .slice(0, 4)
  : [];

/** Called after every finished trace; reports the first real result. */
const reportToParent = async () => {
  const raw = svgOutput.innerHTML;
  if (!embedded || sent || !raw.includes('<path')) {
    return;
  }
  sent = true;
  let svg = raw;
  try {
    svg = (await optimizeSVG(raw)) || raw;
  } catch (err) {
    // The unoptimized SVG is still a valid file.
  }
  post({ type: 'unstock-svg', svg });
};

/** Called when the image could not be loaded from either host. */
const reportFailure = () => {
  if (!embedded || sent) {
    return;
  }
  sent = true;
  post({ type: 'unstock-svg-error' });
};

export { reportToParent, reportFailure, palette };
