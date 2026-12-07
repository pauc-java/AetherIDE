/**
 * Prepares web-dist/ for Tauri v2 native bundling while preserving exact relative paths (../../assets/*)
 */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "web-dist");

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
copyDir(path.join(root, "src", "renderer"), path.join(outDir, "src", "renderer"));
copyDir(path.join(root, "assets"), path.join(outDir, "assets"));

fs.writeFileSync(
  path.join(outDir, "index.html"),
  `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>html,body{margin:0;background:#090c12;}</style><script>window.location.replace("src/renderer/index.html");</script></head><body></body></html>\n`,
  "utf8"
);
console.log("Prepared web-dist/ for Tauri v2 Rust bundle.");
