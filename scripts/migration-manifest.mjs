import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const directory = new URL("supabase/migrations/", root);
const normalize = (source) => source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

export async function verifyMigrationManifest() {
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  const manifest = normalize(await readFile(new URL("reports/testing/MIGRATION_MANIFEST.md", root), "utf8"));
  const entries = [...manifest.matchAll(/^\| (\d+) \| ([^|]+?\.sql) \| ([a-f0-9]{64}) \|$/gm)];
  assert.ok(files.length, "No migrations found");
  assert.deepEqual(entries.map((entry) => entry[2]), files, "Migration order disagrees with the manifest");
  for (const [index, [, order, file, checksum]] of entries.entries()) {
    assert.equal(Number(order), index + 1, `Unexpected manifest position for ${file}`);
    const source = normalize(await readFile(new URL(file, directory), "utf8"));
    assert.equal(createHash("sha256").update(source).digest("hex"), checksum, `Migration checksum changed: ${file}`);
  }
  return files.map((file) => file.split("_", 1)[0]);
}
