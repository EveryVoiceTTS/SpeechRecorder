import type { Peak, Spectrogram } from '../../core/audio/audio-analysis';

/**
 * Drawing for `AudioView`. Colours come from the Material theme's
 * `--mat-sys-*` tokens, so the pictures follow light and dark themes.
 */

/** Decibels below the loudest point that still show; quieter is background. */
const SPECTROGRAM_RANGE_DB = 80;

/** One column per peak, centred, with clipped columns in the error colour. */
export function drawWaveform(canvas: HTMLCanvasElement, peaks: Peak[]): void {
  const context = canvas.getContext('2d');
  if (!context) return; // e.g. in tests
  canvas.width = peaks.length;
  const { height } = canvas;
  const middle = height / 2;
  const normal = themeColor(canvas, '--mat-sys-primary');
  const clipped = themeColor(canvas, '--mat-sys-error');

  context.clearRect(0, 0, canvas.width, height);
  context.fillStyle = themeColor(canvas, '--mat-sys-outline-variant');
  context.fillRect(0, middle, canvas.width, 1);
  peaks.forEach((peak, x) => {
    const top = middle - peak.max * middle;
    const bottom = middle - peak.min * middle;
    context.fillStyle = peak.clipped ? clipped : normal;
    context.fillRect(x, top, 1, Math.max(1, bottom - top));
  });
}

/**
 * Time runs left to right and pitch bottom to top; louder is closer to the
 * primary colour, quieter closer to the background.
 */
export function drawSpectrogram(canvas: HTMLCanvasElement, data: Spectrogram): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.width = data.columns;
  canvas.height = data.rows;
  const background = rgb(themeColor(canvas, '--mat-sys-surface-container-lowest'));
  const loud = rgb(themeColor(canvas, '--mat-sys-primary'));

  const image = context.createImageData(data.columns, data.rows);
  for (let column = 0; column < data.columns; column++) {
    for (let row = 0; row < data.rows; row++) {
      const db = data.decibels[column * data.rows + row];
      const t = Math.max(0, Math.min(1, 1 + db / SPECTROGRAM_RANGE_DB));
      const y = data.rows - 1 - row; // low pitch at the bottom
      const i = (y * data.columns + column) * 4;
      for (let channel = 0; channel < 3; channel++) {
        image.data[i + channel] = background[channel] + (loud[channel] - background[channel]) * t;
      }
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

/**
 * A theme token's colour as the browser resolves it (e.g. `rgb(…)`), by
 * applying it to the canvas's own text colour.
 */
function themeColor(canvas: HTMLCanvasElement, token: string): string {
  canvas.style.color = `var(${token})`;
  return getComputedStyle(canvas).color;
}

/** Red, green and blue (0-255) from a computed colour. */
function rgb(color: string): [number, number, number] {
  const numbers = (color.match(/[\d.]+/g) ?? []).map(Number);
  // `color(srgb 0.1 0.2 0.3)` gives 0-1 values; `rgb(…)` gives 0-255.
  const scale = color.startsWith('color(') ? 255 : 1;
  return [numbers[0] * scale || 0, numbers[1] * scale || 0, numbers[2] * scale || 0];
}
