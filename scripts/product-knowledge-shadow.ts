/**
 * Examine an existing AWIN CSV/CSV.GZ file without modifying it or the catalog.
 * Example: node --import tsx scripts/product-knowledge-shadow.ts --file=/path/feed.csv.gz
 * Prints aggregate JSON only, never product names, identifiers, URLs or secrets.
 */
import {createReadStream, statSync} from "node:fs";
import {resolve, extname} from "node:path";
import {Readable} from "node:stream";
import {openGzipFile} from "../server/integrations/awin/input";
import {parseAwinCsv} from "../server/integrations/awin/csv";
import {ProductKnowledgeShadow} from "../shared/product-knowledge/shadow";

const MAX_FILE_BYTES = 250 * 1024 * 1024;
const LIMIT = 200_000;
const input = process.argv.slice(2);
const named = (key: string) => input.find(arg => arg.startsWith(key + "="))?.slice(key.length + 1);
const permitted = new Set(["--file", "--max-rows"]);
for (const item of input) {
  if (!item.startsWith("--") || !permitted.has(item.split("=")[0]) || !item.includes("=")) {
    throw Error("SHADOW_ARGUMENT_INVALID: --file=/path.csv[.gz] --max-rows=50000");
  }
}
const path = named("--file");
const count = named("--max-rows") ?? "50000";
if (!path || !/^\d{1,6}$/.test(count) || Number(count) < 1 || Number(count) > LIMIT) {
  throw Error("SHADOW_FILE_AND_LIMIT_REQUIRED");
}
if (!/\.csv(?:\.gz)?$/i.test(path)) throw Error("SHADOW_CSV_ONLY");

const absolute = resolve(path);
const meta = statSync(absolute);
if (!meta.isFile() || meta.size > MAX_FILE_BYTES) throw Error("SHADOW_FILE_LIMIT");
const maxRows = Number(count);

const nameFields = ["product_name", "productName", "product_title", "title", "name"];
const brandFields = ["brand_name", "brandName", "brand", "manufacturer"];
const merchantFields = ["merchant_id", "merchantId", "merchant_name", "merchantName"];
function choose(raw: Record<string, string>, keys: string[]) {
  for (const key of keys) if (raw[key]?.trim()) return raw[key].trim();
  return "";
}

const stream: Readable = absolute.toLowerCase().endsWith(".gz")
  ? openGzipFile(absolute, MAX_FILE_BYTES)
  : createReadStream(absolute);
const accumulator = new ProductKnowledgeShadow();
let inspected = 0;
try {
  for await (const {raw} of parseAwinCsv(stream)) {
    // Stop at fixed row budget; do not load the remaining feed into memory.
    if (inspected >= maxRows) break;
    if (!nameFields.some(key => Object.prototype.hasOwnProperty.call(raw, key))) {
      throw Error("SHADOW_PRODUCT_NAME_COLUMN_REQUIRED");
    }
    const productName = choose(raw, nameFields);
    const brand = choose(raw, brandFields);
    const source = choose(raw, merchantFields);
    accumulator.add({productName, sourceBrand: brand || null, source: source || null});
    inspected++;
  }
  process.stdout.write(JSON.stringify({
    ...accumulator.report(), bounded: inspected >= maxRows, maxRows,
    inputType: extname(absolute) === ".gz" ? "csv.gz" : "csv",
    // Filename intentionally withheld: local paths could contain identifiers.
  }, null, 2) + "\n");
} finally {
  stream.destroy();
}
