import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { serverDescriptionPlugin } from "../../../vite/serverDescription";

// The mobile apps read /.well-known/motio.json to learn a server's public client key
// and version. The web build makes it, from the same values as the bundle.

const root = process.cwd();
const VERSION = readFileSync(resolve(root, "VERSION"), "utf8").trim();

const jwt = (payload: Record<string, unknown>) =>
  [{ alg: "HS256", typ: "JWT" }, payload]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .concat("signature")
    .join(".");

const ANON_KEY = jwt({ role: "anon", iss: "supabase" });

/** What the plugin hands over to a build made with this key. */
const generate = (anonKey: string | undefined) => {
  const files: Array<{ fileName: string; source: string }> = [];
  const warnings: string[] = [];
  const hook = serverDescriptionPlugin(root, anonKey).generateBundle as unknown as (this: {
    emitFile: (file: { fileName: string; source: string }) => void;
    warn: (message: string) => void;
  }) => void;
  hook.call({ emitFile: (file) => files.push(file), warn: (message) => warnings.push(message) });
  return { files, warnings };
};

describe("server description file", () => {
  it("lies in the built site and carries the version and the key of that build", () => {
    // realpath: macOS hands out a temporary folder behind a symlink, which Vite refuses.
    const site = mkdtempSync(join(realpathSync(tmpdir()), "motio-server-description-"));
    try {
      writeFileSync(join(site, "index.html"), "<!doctype html><title>Motio</title>");
      writeFileSync(join(site, "vite.config.ts"), [
        `import { serverDescriptionPlugin } from ${JSON.stringify(resolve(root, "vite/serverDescription.ts"))};`,
        `export default { plugins: [serverDescriptionPlugin(${JSON.stringify(root)}, ${JSON.stringify(ANON_KEY)})] };`,
      ].join("\n"));
      execFileSync(process.execPath, [resolve(root, "node_modules/vite/bin/vite.js"), "build", site], { stdio: "pipe" });
      expect(JSON.parse(readFileSync(join(site, "dist/.well-known/motio.json"), "utf8")))
        .toEqual({ schema: 1, name: "Motio", version: VERSION, anonKey: ANON_KEY });
    } finally {
      rmSync(site, { recursive: true, force: true });
    }
  });

  it("is made from the app build's own key", () => {
    expect(readFileSync(resolve(root, "vite.config.ts"), "utf8"))
      .toContain("serverDescriptionPlugin(__dirname, env.VITE_SUPABASE_ANON_KEY),");
  });

  it("takes a key that is not a JWT as it is", () => {
    const { files, warnings } = generate("placeholder-key");
    expect(files.map((file) => JSON.parse(file.source).anonKey)).toEqual(["placeholder-key"]);
    expect(warnings).toEqual([]);
  });

  it.each([undefined, "", "  "])("is left out quietly when the key is %j", (anonKey) => {
    expect(generate(anonKey)).toEqual({ files: [], warnings: [] });
  });

  it("never publishes the service key, and warns without printing it", () => {
    const serviceKey = jwt({ role: "service_role", iss: "supabase" });
    const { files, warnings } = generate(serviceKey);
    expect(files).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("VITE_SUPABASE_ANON_KEY");
    for (const part of serviceKey.split(".")) expect(warnings[0]).not.toContain(part);
  });
});
