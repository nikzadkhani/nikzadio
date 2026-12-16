/**
 * The model file the page loads, from public/chess/. To ship a new model, drop the file in
 * with its hash in the name and change this one line. A test checks the name, size and hash.
 *   sha256sum khanini17.bin | cut -c1-10
 */
export const MODEL = { file: "khanini17-6157172fdc.bin", bytes: 1_205_380 };

export const MODEL_URL = `/chess/${MODEL.file}`;
