import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "../src/app";
import { buildOpenApiDocument } from "../src/openapi";

/**
 * Writes the static OpenAPI document consumed by the AI frontend guide and
 * other tooling. The same document is served at runtime from
 * `GET /api/v1/openapi.json`.
 */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const outputPath = resolve(repoRoot, "docs/api/openapi.json");
const document = buildOpenApiDocument(app);

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");

console.log(`Wrote ${outputPath}`);
