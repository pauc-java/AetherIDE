/**
 * AetherIDE v2.0.0 Core — Smart Plugin, Class & Package Renamer
 * Safely renames plugin names, Java classes (including filenames), and packages across an entire project.
 */
const fs = require("fs");
const path = require("path");

const IGNORE_DIRS = new Set(["node_modules", ".git", "target", "build", ".gradle", ".idea", "dist", "out"]);
const TEXT_EXTS = new Set([".java", ".kt", ".kts", ".yml", ".yaml", ".xml", ".gradle", ".json", ".properties", ".md", ".txt"]);

function collectProjectFiles(rootDir) {
  const results = [];
  function walk(dir) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!IGNORE_DIRS.has(e.name)) walk(path.join(dir, e.name));
      } else {
        if (TEXT_EXTS.has(path.extname(e.name).toLowerCase())) {
          results.push(path.join(dir, e.name));
        }
      }
    }
  }
  walk(rootDir);
  return results;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function previewRenameInMemory(filesMap, { oldName, newName, matchCase = true, wholeWord = false }) {
  const from = String(oldName || "").trim();
  const to = String(newName || "").trim();
  if (!from || !to || from === to) return { totalMatches: 0, affectedFiles: [], renamedFiles: [] };

  const flags = matchCase ? "g" : "gi";
  const pattern = wholeWord ? `\\b${escapeRegExp(from)}\\b` : escapeRegExp(from);
  const re = new RegExp(pattern, flags);

  let totalMatches = 0;
  const affectedFiles = [];
  const renamedFiles = [];

  for (const [id, content] of Object.entries(filesMap || {})) {
    const matches = (String(content).match(re) || []).length;
    if (matches > 0) {
      totalMatches += matches;
      affectedFiles.push({ file: id, matches });
    }
    const base = path.basename(id);
    if (base === `${from}.java` || base === `${from}.kt`) {
      const nextId = id.slice(0, id.length - base.length) + base.replace(from, to);
      renamedFiles.push({ from: id, to: nextId });
    }
  }

  return { totalMatches, affectedFiles, renamedFiles };
}

function applyRenameOnDisk(rootDir, { oldName, newName, renameFiles = true, matchCase = true, wholeWord = false }) {
  const from = String(oldName || "").trim();
  const to = String(newName || "").trim();
  if (!from || !to || from === to) throw new Error("Укажите старое и новое название.");
  if (!rootDir || !fs.existsSync(rootDir)) throw new Error("Папка проекта на диске не найдена.");

  const flags = matchCase ? "g" : "gi";
  const pattern = wholeWord ? `\\b${escapeRegExp(from)}\\b` : escapeRegExp(from);
  const re = new RegExp(pattern, flags);

  const files = collectProjectFiles(rootDir);
  let replacedOccurrences = 0;
  let updatedFilesCount = 0;
  const renamedPaths = [];

  for (const fullPath of files) {
    let content = fs.readFileSync(fullPath, "utf8");
    const count = (content.match(re) || []).length;
    if (count > 0) {
      content = content.replace(re, to);
      fs.writeFileSync(fullPath, content, "utf8");
      replacedOccurrences += count;
      updatedFilesCount++;
    }

    if (renameFiles) {
      const base = path.basename(fullPath);
      if (base === `${from}.java` || base === `${from}.kt`) {
        const nextPath = path.join(path.dirname(fullPath), base.replace(from, to));
        if (!fs.existsSync(nextPath)) {
          fs.renameSync(fullPath, nextPath);
          renamedPaths.push({ from: path.relative(rootDir, fullPath), to: path.relative(rootDir, nextPath) });
        }
      }
    }
  }

  return { replacedOccurrences, updatedFilesCount, renamedPaths };
}

module.exports = {
  previewRenameInMemory,
  applyRenameOnDisk
};
