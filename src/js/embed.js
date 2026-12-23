/**
 * Embedded mode for unstock.ai.
 *
 * unstock.ai loads this page in a hidden frame as `/?src=<image id>&embed` when
 * someone presses "Download SVG". The page traces the image with the same
 * tracer and settings as when it is opened normally (once per color for images
 * with a known palette, see palette.js), optimizes the result the way the Save
 * button does, and hands the SVG text back to the page that embedded it.
 *
 * With `/?file=<id>&embed` instead of `src`, the image does not come from a URL:
 * the page says it is ready, and the embedding page sends the visitor's own
 * file (unstock.ai/png-to-svg). It stays in the browser the whole time.
 */

import { svgOutput, inputImage } from './domrefs.js';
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
    window.parent.postMessage(
      { ...message, src: params.get('src') || params.get('file') },
      origin,
    );
  }
};

/**
 * The colors the image was drawn with, when the embedding page knows them
 * (`&colors=000000,FF6B35`). Empty means a plain black-on-white trace.
 */
const parseColors = (list) =>
  list.filter((color) => /^[0-9a-fA-F]{6}$/.test(color)).slice(0, 6);
const palette = embedded
  ? parseColors((params.get('colors') || '').split(','))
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

/** True when the embedding page sends the image itself. */
const awaitsFile = embedded && !params.has('src') && params.has('file');

/** Called once the page can trace: asks the embedding page for its image. */
const requestFile = () => {
  if (!awaitsFile) {
    return;
  }
  const onMessage = ({ data, origin, source }) => {
    if (
      source !== window.parent ||
      !PARENTS.includes(origin) ||
      data?.type !== 'unstock-trace-file' ||
      !(data.file instanceof Blob)
    ) {
      return;
    }
    window.removeEventListener('message', onMessage);
    const blobURL = URL.createObjectURL(data.file);
    inputImage.addEventListener('error', reportFailure, { once: true });
    inputImage.src = blobURL;
  };
  window.addEventListener('message', onMessage);
  post({ type: 'unstock-ready' });
};

export {
  reportToParent,
  reportFailure,
  requestFile,
  embedded,
  awaitsFile,
  palette,
};
