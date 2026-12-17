import * as tf from "@tensorflow/tfjs-core";
import type { GraphModel } from "@tensorflow/tfjs-converter";

/** Longest side the photo is shrunk to before it is stylized. */
export const SIZES = { fast: 384, sharp: 640 } as const;
/** The style network was trained on 256px style images. */
export const STYLE_SIZE = 256;

export type Nets = { style: GraphModel; transformer: GraphModel };

/** Scale (w, h) so the longest side is at most `max`, keeping the aspect ratio. */
export function fitSize(w: number, h: number, max: number) {
  const s = Math.min(1, max / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * s)),
    height: Math.max(1, Math.round(h * s)),
  };
}

/**
 * Stylize `content` (H x W x 3, values 0..1) with `style` (H x W x 3, 0..1).
 * `strength` 1 uses the style fully; lower values blend in the photo's own
 * style vector, which keeps more of the original colors and detail.
 * Returns an H x W x 3 tensor with values clipped to 0..1. Caller disposes it.
 */
export function stylize(
  nets: Nets,
  content: tf.Tensor3D,
  style: tf.Tensor3D,
  strength = 1
): tf.Tensor3D {
  return tf.tidy(() => {
    const c = tf.expandDims(content, 0) as tf.Tensor4D;
    const s = tf.expandDims(style, 0) as tf.Tensor4D;
    let bottleneck = nets.style.predict(s) as tf.Tensor4D;
    if (strength < 1) {
      const own = nets.style.predict(c) as tf.Tensor4D;
      bottleneck = blend(bottleneck, own, strength);
    }
    const out = nets.transformer.predict([c, bottleneck]) as tf.Tensor4D;
    return tf.clipByValue(tf.squeeze(out, [0]), 0, 1) as tf.Tensor3D;
  });
}

/** strength * a + (1 - strength) * b, with strength clamped to 0..1. */
export function blend<T extends tf.Tensor>(a: T, b: T, strength: number): T {
  const k = Math.min(1, Math.max(0, strength));
  return tf.tidy(() => tf.add(tf.mul(a, k), tf.mul(b, 1 - k))) as T;
}
