/**
 * The blocker's scriptlets are written to run each in a scope of its own, but Ghostery's Electron
 * adapter runs them at the top level of the page, where they redeclare one another's helpers. The
 * second one to wrap `Function.prototype.toString` then calls itself for ever, and every
 * `toString()` on the page throws (YouTube's signed-in player never starts).
 */
export function scopedScriptlet(code: string): string {
  return `(function(){${code}\n})();`;
}
