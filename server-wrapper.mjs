/**
 * Production server entry point.
 *
 * The @lovable.dev/vite-tanstack-config Nitro build generates _libs/*.mjs
 * files that reference `__commonJSMin` as a bare global identifier (a pattern
 * from Cloudflare Workers where all files share one global scope).  In
 * Node.js ESM each module has its own scope, so we must define it on
 * globalThis BEFORE any of those modules are imported.
 */
globalThis.__commonJSMin = (cb, mod) => () => (
  mod || (cb((mod = { exports: {} }).exports, mod), cb = null),
  mod.exports
);

await import("./.output/server/index.mjs");
