// Copies TensorFlow.js WebAssembly binaries into public/ so the style booth
// serves them from this site, always matching the installed package version.
const fs = require("fs");
const path = require("path");

const src = path.join(
  path.dirname(require.resolve("@tensorflow/tfjs-backend-wasm/package.json")),
  "dist"
);
const dst = path.join(__dirname, "..", "public", "tfjs-wasm");
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src).filter((f) => f.endsWith(".wasm"))) {
  fs.copyFileSync(path.join(src, f), path.join(dst, f));
}
console.log(
  `copied tfjs wasm binaries to ${path.relative(process.cwd(), dst)}`
);
