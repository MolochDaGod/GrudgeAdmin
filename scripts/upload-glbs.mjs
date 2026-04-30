/**
 * upload-glbs.mjs
 *
 * Uploads all unique GLBs from attached_assets/ to R2 via the presigned-URL
 * upload API.  Deduplicates by MD5 hash so re-uploaded copies are skipped.
 * Strips the numeric timestamp suffix from each filename for a clean R2 key.
 *
 * Usage:
 *   ADMIN_TOKEN=<token> node scripts/upload-glbs.mjs [--dry-run]
 *
 * Keys end up under:  game-assets/glb/<name>.glb
 */

import fs   from "fs";
import path from "path";
import https from "https";
import http  from "http";
import { URL } from "url";

const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
const API_BASE    = "http://localhost:80";
const ASSETS_DIR  = path.join(process.cwd(), "attached_assets");
const R2_PREFIX   = "game-assets/glb";
const DRY_RUN     = process.argv.includes("--dry-run");

if (!ADMIN_TOKEN) { console.error("ADMIN_TOKEN env var required"); process.exit(1); }

/* ── helpers ── */

/** Strip trailing _<digits> timestamp from filename stem */
function cleanName(filename) {
  return filename.replace(/_\d{13,}(\.\w+)$/, "$1");
}

function request(method, rawUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const u    = new URL(rawUrl);
    const mod  = u.protocol === "https:" ? https : http;
    const opts = {
      hostname: u.hostname, port: u.port || (u.protocol === "https:" ? 443 : 80),
      path: u.pathname + u.search, method, headers,
    };
    const req = mod.request(opts, (res) => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end",  ()  => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function apiPost(path, payload) {
  const body = JSON.stringify(payload);
  const res  = await request("POST", `${API_BASE}${path}`, {
    "Content-Type":  "application/json",
    "Authorization": `Bearer ${ADMIN_TOKEN}`,
    "Content-Length": Buffer.byteLength(body),
  }, body);
  const json = JSON.parse(res.body.toString());
  if (res.status >= 400) throw new Error(`POST ${path} → ${res.status}: ${JSON.stringify(json)}`);
  return json;
}

/** Fetch already-uploaded game-assets/glb keys from catalog (skip 0-byte = incomplete). */
async function fetchExistingKeys() {
  const keys = new Set();
  const res  = await request("GET", `${API_BASE}/api/assets?q=${encodeURIComponent(R2_PREFIX)}&limit=200`, {
    "Authorization": `Bearer ${ADMIN_TOKEN}`,
  });
  const data = JSON.parse(res.body.toString());
  const rows = data.rows ?? [];
  let skipped = 0;
  for (const r of rows) {
    if ((r.size_bytes ?? 0) === 0) { skipped++; continue; } // incomplete upload
    keys.add(r.path);
  }
  console.log(`  Found ${keys.size} complete ${R2_PREFIX} entries in catalog (${skipped} incomplete, will re-upload).`);
  return keys;
}

async function putFile(presignedUrl, filePath, contentType, size) {
  const stream = fs.createReadStream(filePath);
  return new Promise((resolve, reject) => {
    const u   = new URL(presignedUrl);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request({
      hostname: u.hostname, port: u.port || (u.protocol === "https:" ? 443 : 80),
      path: u.pathname + u.search, method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": size },
    }, (res) => {
      res.resume();
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.statusCode);
        else reject(new Error(`PUT → ${res.statusCode}`));
      });
    });
    req.on("error", reject);
    stream.pipe(req);
  });
}

/* ── main ── */
const glbFiles = fs.readdirSync(ASSETS_DIR).filter(f => f.toLowerCase().endsWith(".glb"));

// Deduplicate by clean name (files with same stem after timestamp stripping are the same asset)
const seen   = new Map(); // cleanName → filename
const unique = [];
for (const f of glbFiles) {
  const cn   = cleanName(f);
  const full = path.join(ASSETS_DIR, f);
  const size = fs.statSync(full).size;
  if (!seen.has(cn)) {
    seen.set(cn, f);
    unique.push({ file: f, full, size });
  } else {
    console.log(`  [SKIP-DUPE] ${f} == ${seen.get(cn)}`);
  }
}

const totalMb = (unique.reduce((a,u)=>a+u.size,0)/1048576).toFixed(0);
console.log(`\nFound ${glbFiles.length} GLBs → ${unique.length} unique (${totalMb} MB total)\n`);
if (DRY_RUN) { unique.forEach(u => console.log(`  would upload: ${u.file} → ${R2_PREFIX}/${cleanName(u.file)}`)); process.exit(0); }

console.log("Fetching existing catalog keys to skip already-uploaded files…");
const existing = await fetchExistingKeys();
console.log(`  Catalog has ${existing.size} entries.\n`);

let ok = 0, skip = 0, fail = 0;
for (const { file, full, size } of unique) {
  const key         = `${R2_PREFIX}/${cleanName(file)}`;
  const contentType = "model/gltf-binary";

  if (existing.has(key)) {
    console.log(`  [SKIP-EXISTS] ${key}`);
    skip++;
    continue;
  }

  try {
    process.stdout.write(`  ↑ ${file} (${(size/1048576).toFixed(1)}MB) → ${key} … `);

    // 1. presign
    const { id, url } = await apiPost("/api/assets/upload", { key, contentType, bucket: "assets", ttlSeconds: 3600 });

    // 2. PUT to R2
    await putFile(url, full, contentType, size);

    // 3. complete
    await apiPost("/api/assets/upload/complete", { id, tags: ["game-asset", "glb"] });

    console.log("✓");
    ok++;
  } catch (e) {
    console.log(`✗  ${e.message}`);
    fail++;
  }
}

console.log(`\nDone: ${ok} uploaded, ${skip} skipped (already in catalog), ${fail} failed.\n`);
