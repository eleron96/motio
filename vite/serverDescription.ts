import type { Plugin } from "vite";

import { readAppVersion } from "./releaseArtifacts";

// What a Motio server says about itself at /.well-known/motio.json. The mobile apps
// connect to any server by its address and need its public client key, which differs
// on every install; without this file they have to dig it out of the web bundle.
//
// `schema` grows only with an incompatible change: the apps skip fields they do not
// know, so a new field does not touch it. Nothing secret may ever go in here — the
// client key is public, every browser that opens the site already gets it.

const FILE_NAME = ".well-known/motio.json";
const SCHEMA = 1;

const isServiceKey = (key: string): boolean => {
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8"));
    return payload?.role === "service_role";
  } catch {
    // Not a JWT.
    return false;
  }
};

/** Emits the file with the version and the client key this very build is made with. */
export const serverDescriptionPlugin = (root: string, anonKey: string | undefined): Plugin => ({
  name: "motio-server-description",
  generateBundle() {
    const key = anonKey?.trim();
    if (!key) return;
    if (isServiceKey(key)) {
      this.warn(
        `VITE_SUPABASE_ANON_KEY holds the service key, so ${FILE_NAME} was not made. ` +
        "Put the public client key (role \"anon\") there and replace the service key: this build carries it too.",
      );
      return;
    }
    this.emitFile({
      type: "asset",
      fileName: FILE_NAME,
      source: `${JSON.stringify({ schema: SCHEMA, name: "Motio", version: readAppVersion(root), anonKey: key }, null, 2)}\n`,
    });
  },
});
