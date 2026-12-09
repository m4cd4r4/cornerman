// The sidebar page's script is a string inside the HTML, so nothing type-checks it and an
// error in it never reaches the extension host's log: the view just stays blank. That
// shipped in 0.7.3-0.7.5 (#209 deleted the `tree` declaration the script still used).
// This runs the script against a stub DOM and fails on any error it throws.
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { pageHtml } from "../extension/src/sidebar-page.ts";

// A stand-in for every DOM object: any property is another stub, any call returns one.
function stub() {
  const fn = function () {};
  return new Proxy(fn, {
    get: (_, p) => (p === Symbol.toPrimitive ? () => "" : p === "then" || p === Symbol.iterator ? undefined : stub()),
    set: () => true,
    apply: () => stub(),
    construct: () => stub(),
    has: () => true,
  });
}

function boot() {
  const html = pageHtml("n0nce", "vscode-resource:");
  const script = html.match(/<script nonce="n0nce">([\s\S]*)<\/script>/)[1];
  const posted = [];
  const listeners = {};
  const window = { addEventListener: (type, fn) => { listeners[type] = fn; } };
  const vscode = { getState: () => null, setState: () => {}, postMessage: (m) => posted.push(m) };
  runInNewContext(script, { acquireVsCodeApi: () => vscode, document: stub(), window, JSON, Object, Number, String });
  return { posted, listeners };
}

describe("sidebar page script", () => {
  it("runs to the end and tells the host it is ready", () => {
    const { posted } = boot();
    expect(posted).toContainEqual(expect.objectContaining({ type: "ready" }));
  });

  it("draws a model the host sends without throwing", () => {
    const { listeners } = boot();
    const model = { section: "handovers", query: "", sections: [] };
    expect(() => listeners.message({ data: { type: "model", json: JSON.stringify(model) } })).not.toThrow();
  });
});
