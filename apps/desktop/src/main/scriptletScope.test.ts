import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { scopedScriptlet } from './scriptletScope';

// The shape of the uBO helper that ships in every proxying scriptlet: state kept on the function
// itself, and a `toString` wrapper that reads that state through the helper's name.
const SCRIPTLET = `function proxyHelper() {
  if (proxyHelper.nativeToString === undefined) {
    proxyHelper.nativeToString = Function.prototype.toString;
    Function.prototype.toString = new Proxy(Function.prototype.toString, {
      apply(_target, self) { return proxyHelper.nativeToString.call(self); },
    });
  }
}
proxyHelper();`;
const PROBE = 'Function.prototype.toString.call(function page() {})';

describe('scopedScriptlet', () => {
  it('lets two scriptlets with the same helper wrap toString without recursing', () => {
    const page = {};
    runInNewContext(scopedScriptlet(SCRIPTLET), page);
    runInNewContext(scopedScriptlet(SCRIPTLET), page);
    expect(runInNewContext(PROBE, page)).toBe('function page() {}');
  });

  it('is needed: unscoped, the second scriptlet makes toString call itself', () => {
    const page = {};
    runInNewContext(SCRIPTLET, page);
    runInNewContext(SCRIPTLET, page);
    expect(() => runInNewContext(PROBE, page) as unknown).toThrow(/call stack/);
  });

  it('lets scriptlets declare the same class', () => {
    const page = {};
    const script = 'class JSONPath {}; globalThis.count = (globalThis.count || 0) + 1;';
    runInNewContext(scopedScriptlet(script), page);
    runInNewContext(scopedScriptlet(script), page);
    expect(runInNewContext('count', page)).toBe(2);
  });
});
