import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET() {
  const wasm = await readFile(join(process.cwd(), "node_modules/node-unrar-js/esm/js/unrar.wasm"));
  return new Response(new Uint8Array(wasm), { headers: {
    "Content-Type": "application/wasm", "Cache-Control": "public, max-age=86400",
  } });
}
