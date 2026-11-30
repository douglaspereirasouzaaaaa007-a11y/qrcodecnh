/**
 * Post-build patch: breaks circular ESM dependencies in _libs/*.mjs files.
 *
 * Nitro's node-server build puts the Rolldown runtime helpers (__commonJSMin,
 * __toESM, __require) into createServerFn-*.mjs and has every _libs chunk
 * import them from there. But createServerFn-*.mjs itself statically imports
 * from those same _libs files (via @tanstack/react-router → @radix-ui/…),
 * creating a cycle. In Node.js ESM a cycle means the re-entered module's
 * exports are still undefined-initialised when first used.
 *
 * Fix: for every _libs/*.mjs that imports any of those three helpers from
 * createServerFn-*.mjs, remove those aliases from the import and inject an
 * inline, self-contained copy of the helpers instead. This severs the
 * cross-module dependency entirely.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Individual helper snippets — we inject only the ones not already declared.
const HELPER_SNIPPETS = {
  __createReq:   `import { createRequire as __createReq } from "node:module";\n`,
  __create:      `const __create = Object.create;\n`,
  __defProp:     `const __defProp = Object.defineProperty;\n`,
  __getOwnPropDesc: `const __getOwnPropDesc = Object.getOwnPropertyDescriptor;\n`,
  __getOwnPropNames: `const __getOwnPropNames = Object.getOwnPropertyNames;\n`,
  __getProtoOf:  `const __getProtoOf = Object.getPrototypeOf;\n`,
  __hasOwnProp:  `const __hasOwnProp = Object.prototype.hasOwnProperty;\n`,
  __commonJSMin: `const __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod), cb = null), mod.exports);\n`,
  __copyProps:   `const __copyProps = (to, from, except, desc) => {\n  if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {\n    key = keys[i];\n    if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {\n      get: ((k) => from[k]).bind(null, key),\n      enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable\n    });\n  }\n  return to;\n};\n`,
  __toESM:       `const __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target, mod));\n`,
  __require:     `const __require = /* #__PURE__ */ (() => __createReq(import.meta.url))();\n`,
};

// Matches: import { ..., b as __require, ..., x as __toESM, ..., y as __commonJSMin, ... } from "...createServerFn-...mjs"
const CREATESERVERFN_IMPORT_RE = /^import \{([^}]*)\} from "([^"]*createServerFn-[^"]*\.mjs)";?\n?/m;

function hasAnyHelper(namedImports) {
  return /\b\S+ as __require\b|\b\S+ as __toESM\b|\b\S+ as __commonJSMin\b/.test(namedImports);
}

async function patchFile(filePath) {
  const src = await readFile(filePath, "utf8");

  const match = CREATESERVERFN_IMPORT_RE.exec(src);
  if (!match) return false;

  const namedImports = match[1]; // e.g. " b as __require, x as __toESM "
  if (!hasAnyHelper(namedImports)) return false;

  // Determine which helpers are imported (and thus need to be inlined)
  const needsCommonJSMin = /\b\S+ as __commonJSMin\b/.test(namedImports);
  const needsToESM       = /\b\S+ as __toESM\b/.test(namedImports);
  const needsRequire     = /\b\S+ as __require\b/.test(namedImports);

  // Remove the three helper aliases from the named imports list
  let cleaned = namedImports
    .replace(/,?\s*\S+ as __require\s*/g, "")
    .replace(/,?\s*\S+ as __toESM\s*/g, "")
    .replace(/,?\s*\S+ as __commonJSMin\s*/g, "")
    .replace(/^\s*,\s*/, "")
    .replace(/\s*,\s*$/, "")
    .trim();

  let patched;
  if (cleaned.length === 0) {
    patched = src.slice(0, match.index) + src.slice(match.index + match[0].length);
  } else {
    const newImport = `import { ${cleaned} } from "${match[2]}";\n`;
    patched = src.slice(0, match.index) + newImport + src.slice(match.index + match[0].length);
  }

  // Build only the helpers that are (a) needed and (b) not already declared in the file
  const alreadyDeclared = (name) =>
    new RegExp(`(^|\\n)(const|var|let)\\s+${name}\\s*=|^import\\s+\\{[^}]*\\b${name}\\b`, "m").test(patched);

  let helpersToInject = "";

  // __createReq is needed by __require; add it only if __require is needed and not present
  const needsCreateReq = needsRequire && !alreadyDeclared("__createReq") && !alreadyDeclared("createRequire");

  if (needsCreateReq) helpersToInject += HELPER_SNIPPETS.__createReq;

  const deps = ["__create", "__defProp", "__getOwnPropDesc", "__getOwnPropNames", "__getProtoOf", "__hasOwnProp"];
  const needsDeps = (needsCommonJSMin || needsToESM);

  for (const dep of deps) {
    if (needsDeps && !alreadyDeclared(dep)) {
      helpersToInject += HELPER_SNIPPETS[dep];
    }
  }

  if (needsCommonJSMin && !alreadyDeclared("__commonJSMin")) {
    helpersToInject += HELPER_SNIPPETS.__commonJSMin;
  }
  if ((needsCommonJSMin || needsToESM) && !alreadyDeclared("__copyProps")) {
    helpersToInject += HELPER_SNIPPETS.__copyProps;
  }
  if (needsToESM && !alreadyDeclared("__toESM")) {
    helpersToInject += HELPER_SNIPPETS.__toESM;
  }
  if (needsRequire && !alreadyDeclared("__require")) {
    helpersToInject += HELPER_SNIPPETS.__require;
  }

  if (!helpersToInject) {
    // Nothing new to inject — but we still removed the bad import, so save
    await writeFile(filePath, patched);
    return true;
  }

  // Insert helpers after the last import statement
  const lines = patched.split("\n");
  let lastImportLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("import ")) lastImportLine = i;
  }

  const insertAt = lastImportLine + 1;
  lines.splice(insertAt, 0, helpersToInject);
  patched = lines.join("\n");

  await writeFile(filePath, patched);
  return true;
}

async function walkDir(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      await walkDir(full);
    } else if (e.name.endsWith(".mjs")) {
      const changed = await patchFile(full);
      if (changed) console.log("Patched:", full);
    }
  }
}

await walkDir(".output/server");
console.log("patch-cjs-helpers: done.");
