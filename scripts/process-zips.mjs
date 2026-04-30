#!/usr/bin/env node
/**
 * process-zips.mjs
 *
 * Extracts, converts (FBX→GLB via assimp), and uploads game assets from
 * target ZIP packs in attached_assets/ to R2 via the presigned-URL API.
 *
 * Handles: GLB (direct), FBX→GLB (assimp), PNG/JPG (2D sprites/textures)
 *
 * Usage:
 *   ADMIN_TOKEN=<token> node scripts/process-zips.mjs [--dry-run] [--pack=<name>]
 *
 * Examples:
 *   ADMIN_TOKEN=xxx node scripts/process-zips.mjs
 *   ADMIN_TOKEN=xxx node scripts/process-zips.mjs --pack=kaykit-dungeon
 *   ADMIN_TOKEN=xxx node scripts/process-zips.mjs --dry-run
 */

import fs from "fs";
import path from "path";
import os from "os";
import https from "https";
import http from "http";
import { execFileSync } from "child_process";
import { URL } from "url";

const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
const API_BASE    = "http://localhost:80";
const ASSIMP      = "/nix/store/cw1kjhlqzk2yjycayp45iyhikcgzmz4i-assimp-5.4.3/bin/assimp";
const ATTACHED    = path.join(process.cwd(), "attached_assets");
const WORKDIR     = path.join(os.tmpdir(), "grudge-process");
const DRY_RUN     = process.argv.includes("--dry-run");
const PACK_FILTER = (process.argv.find(a => a.startsWith("--pack=")) ?? "").slice(7) || null;

if (!ADMIN_TOKEN) { console.error("ADMIN_TOKEN env var required"); process.exit(1); }

// ── Pack Definitions ─────────────────────────────────────────────────────────
// Only one copy is listed for duplicate ZIPs — deduplication handled here.

const PACKS = [
  {
    name: "kaykit-dungeon",
    zip:  "KayKit_Dungeon_Pack_1.0_1776382336084.zip",
    r2Prefix: "game-assets/glb/kaykit",
    tags: ["game-asset", "glb", "dungeon", "prop"],
    glb: true, fbx: false, img: false,
    // KayKit names files like "weapon.gltf.glb" — normalize to "weapon.glb"
    cleanKey: (rel) => rel.replace(/\.gltf\.glb$/i, ".glb"),
  },
  {
    name: "battle-monsters",
    zip:  "battle_monsters_1776394675473.zip",
    r2Prefix: "game-assets/glb/battle-monsters",
    tags: ["game-asset", "glb", "monster"],
    glb: true, fbx: true, img: false,
  },
  {
    name: "fantasy-props",
    zip:  "Fantasy_Props_MegaKit[Standard]_1777390553366.zip",
    r2Prefix: "game-assets/glb/fantasy-props",
    tags: ["game-asset", "glb", "fantasy", "prop"],
    glb: false, fbx: true, img: false,
  },
  {
    name: "crafting-animations",
    zip:  "HumanCraftingAnimationsFREE_1777430662964.zip",
    r2Prefix: "game-assets/glb/crafting-animations",
    tags: ["game-asset", "glb", "animation", "crafting"],
    glb: false, fbx: true, img: false,
  },
  {
    name: "character-customization",
    zip:  "Low_Poly_-_Character_Customization_1776387704792.zip",
    r2Prefix: "game-assets/glb/character-customization",
    tags: ["game-asset", "glb", "character", "modular"],
    glb: false, fbx: true, img: false,
  },
  {
    name: "modular-men",
    zip:  "Ultimate_Modular_Men-_Feb_2022-20260428T125922Z-3-001_1777381802126.zip",
    r2Prefix: "game-assets/glb/modular-men",
    tags: ["game-asset", "glb", "character", "modular"],
    glb: false, fbx: true, img: false,
  },
  {
    name: "modular-women",
    zip:  "Ultimate_Modular_Women_-_April_2022-20260428T125619Z-3-001_1777381136515.zip",
    r2Prefix: "game-assets/glb/modular-women",
    tags: ["game-asset", "glb", "character", "modular"],
    glb: false, fbx: true, img: false,
  },
  {
    name: "base-characters",
    // Second copy is identical — use first only
    zip:  "Universal_Base_Characters[Standard]_1777381797465.zip",
    r2Prefix: "game-assets/glb/base-characters",
    tags: ["game-asset", "glb", "character", "base"],
    glb: false, fbx: true,
    // Also upload texture PNGs alongside models
    img: true, imgPrefix: "game-assets/textures/base-characters",
    imgTags: ["game-asset", "texture", "character", "base"],
  },
  {
    name: "rpg-ui",
    // Second copy is identical — use first only
    zip:  "craftpix-896711-rpg-game-ui_1777422326634.zip",
    r2Prefix: "game-assets/2d/rpg-ui",
    tags: ["game-asset", "2d", "ui", "rpg"],
    glb: false, fbx: false, img: true,
  },
  {
    name: "muzzle-flash",
    // Second copy is identical — use first only
    zip:  "MuzzleFlashVFX_1777430761242.zip",
    r2Prefix: "game-assets/vfx/muzzle-flash",
    tags: ["game-asset", "vfx", "2d", "sprite"],
    glb: false, fbx: false, img: true,
  },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function request(method, rawUrl, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const u   = new URL(rawUrl);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === "https:" ? 443 : 80),
      path: u.pathname + u.search,
      method, headers,
    }, (res) => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end",  () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function apiPost(urlPath, payload) {
  const body = JSON.stringify(payload);
  const res  = await request("POST", `${API_BASE}${urlPath}`, {
    "Content-Type":   "application/json",
    "Authorization":  `Bearer ${ADMIN_TOKEN}`,
    "Content-Length": Buffer.byteLength(body),
  }, body);
  const json = JSON.parse(res.body.toString());
  if (res.status >= 400) throw new Error(`POST ${urlPath} → ${res.status}: ${JSON.stringify(json)}`);
  return json;
}

async function putFile(presignedUrl, filePath, contentType, size) {
  const stream = fs.createReadStream(filePath);
  return new Promise((resolve, reject) => {
    const u   = new URL(presignedUrl);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === "https:" ? 443 : 80),
      path: u.pathname + u.search,
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": size },
    }, (res) => {
      res.resume();
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve();
        else reject(new Error(`PUT → ${res.statusCode}`));
      });
    });
    req.on("error", reject);
    stream.pipe(req);
  });
}

/** Fetch all keys already in catalog under a given prefix to skip re-uploads. */
async function fetchExistingKeys(prefix) {
  const keys = new Set();
  let offset = 0;
  const limit = 200;
  while (true) {
    const res  = await request("GET",
      `${API_BASE}/api/assets?q=${encodeURIComponent(prefix)}&limit=${limit}&offset=${offset}`,
      { "Authorization": `Bearer ${ADMIN_TOKEN}` }
    );
    const data = JSON.parse(res.body.toString());
    const rows = data.rows ?? [];
    for (const r of rows) {
      if ((r.size_bytes ?? 0) > 0) keys.add(r.path);
    }
    if (rows.length < limit) break;
    offset += limit;
  }
  return keys;
}

/** Upload a single file (already on disk) to R2, register in catalog. */
async function uploadOne(localPath, r2Key, contentType, tags, existingKeys) {
  const size = fs.statSync(localPath).size;
  if (size === 0) return "skip-empty";
  if (existingKeys.has(r2Key)) return "skip-exists";

  if (DRY_RUN) {
    console.log(`    [dry-run] would upload ${path.basename(localPath)} → ${r2Key}`);
    return "dry-run";
  }

  const { id, url } = await apiPost("/api/assets/upload", {
    key: r2Key, contentType, bucket: "assets", ttlSeconds: 3600,
  });
  await putFile(url, localPath, contentType, size);
  await apiPost("/api/assets/upload/complete", { id, tags });
  existingKeys.add(r2Key); // prevent re-upload within same run
  return "ok";
}

/** Run up to `concurrency` async tasks at a time from an iterable of thunks. */
async function pooled(thunks, concurrency = 6) {
  const results = [];
  const queue   = [...thunks];
  async function worker() {
    while (queue.length) {
      const thunk = queue.shift();
      results.push(await thunk());
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

/** Convert FBX → GLB in-place (output sits next to input). Returns output path or null on failure. */
function convertFbx(fbxPath) {
  const glbPath = fbxPath.replace(/\.fbx$/i, ".glb");
  try {
    execFileSync(ASSIMP, ["export", fbxPath, glbPath], { stdio: "pipe", timeout: 60_000 });
    if (!fs.existsSync(glbPath) || fs.statSync(glbPath).size === 0) return null;
    return glbPath;
  } catch {
    return null;
  }
}

/** Walk a directory recursively and yield all file paths matching an ext set. */
function* walkFiles(dir, exts) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkFiles(full, exts);
    } else if (exts.has(path.extname(entry.name).toLowerCase())) {
      yield full;
    }
  }
}

/** Build a clean R2 key from the local path relative to extractDir. */
function buildKey(prefix, extractDir, localPath, cleanKeyFn) {
  let rel = path.relative(extractDir, localPath);
  // Remove leading pack-name dir that most ZIPs include
  const parts = rel.split(path.sep);
  if (parts.length > 1) rel = parts.slice(1).join("/"); // drop top-level folder
  rel = rel.replace(/\\/g, "/");
  if (cleanKeyFn) rel = cleanKeyFn(rel);
  return `${prefix}/${rel}`;
}

/** Content type by extension. */
function contentTypeFor(ext) {
  switch (ext.toLowerCase()) {
    case ".glb":  return "model/gltf-binary";
    case ".gltf": return "model/gltf+json";
    case ".png":  return "image/png";
    case ".jpg":
    case ".jpeg": return "image/jpeg";
    case ".webp": return "image/webp";
    default:      return "application/octet-stream";
  }
}

// ── Process one pack ─────────────────────────────────────────────────────────

async function processPack(pack) {
  const zipPath = path.join(ATTACHED, pack.zip);
  if (!fs.existsSync(zipPath)) {
    console.log(`  [SKIP] ZIP not found: ${pack.zip}`);
    return;
  }

  const extractDir = path.join(WORKDIR, pack.name);
  fs.mkdirSync(extractDir, { recursive: true });

  console.log(`\n${"═".repeat(60)}`);
  console.log(`  Pack: ${pack.name}`);
  console.log(`  ZIP:  ${pack.zip} (${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(0)} MB)`);
  console.log(`  Dest: ${extractDir}`);
  console.log(`${"═".repeat(60)}`);

  // Extract
  process.stdout.write("  Extracting… ");
  try {
    execFileSync("unzip", ["-q", "-o", zipPath, "-d", extractDir], {
      stdio: ["ignore", "ignore", "pipe"], timeout: 120_000,
    });
    console.log("done");
  } catch (e) {
    console.log(`FAILED: ${e.message}`);
    return;
  }

  // Fetch existing catalog keys to skip re-uploads
  const existingKeys = await fetchExistingKeys(pack.r2Prefix);
  console.log(`  Catalog: ${existingKeys.size} existing entries under ${pack.r2Prefix}`);

  const stats = { ok: 0, skip: 0, fail: 0, convert_fail: 0 };

  // ── GLBs ──────────────────────────────────────────────────────────────────
  if (pack.glb) {
    const glbFiles = [...walkFiles(extractDir, new Set([".glb"]))];
    if (glbFiles.length) {
      console.log(`\n  GLBs (${glbFiles.length} files) — uploading (6 concurrent)…`);
      let done = 0;
      const thunks = glbFiles.map(f => async () => {
        const key = buildKey(pack.r2Prefix, extractDir, f, pack.cleanKey);
        try {
          const result = await uploadOne(f, key, "model/gltf-binary", pack.tags, existingKeys);
          done++;
          process.stdout.write(`\r    ${done}/${glbFiles.length} — last: ${path.basename(f)} [${result}]          `);
          if (result === "ok") stats.ok++;
          else stats.skip++;
        } catch (e) {
          console.log(`\n    ✗ ${path.basename(f)}: ${e.message}`);
          stats.fail++;
        }
      });
      await pooled(thunks, 6);
      console.log();
    }
  }

  // ── FBX → GLB ─────────────────────────────────────────────────────────────
  if (pack.fbx) {
    const fbxFiles = [...walkFiles(extractDir, new Set([".fbx"]))];
    if (fbxFiles.length) {
      // Convert phase (serial — spawns assimp subprocess)
      console.log(`\n  FBX→GLB conversion (${fbxFiles.length} files)…`);
      const readyGlbs = [];
      for (let i = 0; i < fbxFiles.length; i++) {
        const f = fbxFiles[i];
        process.stdout.write(`\r    converting ${i + 1}/${fbxFiles.length} — ${path.basename(f)}          `);
        const glbPath = convertFbx(f);
        if (!glbPath) { stats.convert_fail++; continue; }
        readyGlbs.push(glbPath);
      }
      console.log(`\n    converted ${readyGlbs.length}/${fbxFiles.length} (${stats.convert_fail} failed)`);

      // Upload phase (concurrent)
      if (readyGlbs.length) {
        console.log(`  Uploading ${readyGlbs.length} GLBs (6 concurrent)…`);
        let done = 0;
        const thunks = readyGlbs.map(glbPath => async () => {
          const key = buildKey(pack.r2Prefix, extractDir, glbPath, pack.cleanKey);
          try {
            const result = await uploadOne(glbPath, key, "model/gltf-binary", pack.tags, existingKeys);
            done++;
            process.stdout.write(`\r    ${done}/${readyGlbs.length} — last: ${path.basename(glbPath)} [${result}]          `);
            if (result === "ok") stats.ok++;
            else stats.skip++;
          } catch (e) {
            console.log(`\n    ✗ ${path.basename(glbPath)}: ${e.message}`);
            stats.fail++;
          }
        });
        await pooled(thunks, 6);
        console.log();
      }
    }
  }

  // ── Images (PNG/JPG) ──────────────────────────────────────────────────────
  if (pack.img) {
    const imgFiles = [...walkFiles(extractDir, new Set([".png", ".jpg", ".jpeg", ".webp"]))];
    if (imgFiles.length) {
      const imgPrefix   = pack.imgPrefix ?? pack.r2Prefix;
      const imgTags     = pack.imgTags   ?? pack.tags;
      const imgExisting = imgPrefix === pack.r2Prefix
        ? existingKeys
        : await fetchExistingKeys(imgPrefix);

      console.log(`\n  Images (${imgFiles.length} files) — uploading (8 concurrent)…`);
      let done = 0;
      const thunks = imgFiles.map(f => async () => {
        const ext = path.extname(f).toLowerCase();
        const key = buildKey(imgPrefix, extractDir, f, pack.cleanKey);
        try {
          const result = await uploadOne(f, key, contentTypeFor(ext), imgTags, imgExisting);
          done++;
          process.stdout.write(`\r    ${done}/${imgFiles.length} — last: ${path.basename(f)} [${result}]          `);
          if (result === "ok") stats.ok++;
          else stats.skip++;
        } catch (e) {
          console.log(`\n    ✗ ${path.basename(f)}: ${e.message}`);
          stats.fail++;
        }
      });
      await pooled(thunks, 8);
      console.log();
    }
  }

  // Cleanup extract dir to free disk space
  fs.rmSync(extractDir, { recursive: true, force: true });

  console.log(`\n  ── ${pack.name} summary ──`);
  console.log(`     uploaded: ${stats.ok}`);
  console.log(`     skipped:  ${stats.skip}`);
  console.log(`     failed:   ${stats.fail}`);
  console.log(`     conv-err: ${stats.convert_fail}`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

fs.mkdirSync(WORKDIR, { recursive: true });

const packs = PACK_FILTER
  ? PACKS.filter(p => p.name === PACK_FILTER)
  : PACKS;

if (packs.length === 0) {
  console.error(`No pack matching --pack=${PACK_FILTER}`);
  process.exit(1);
}

console.log(`\nGrudge Nexus — ZIP Asset Processor`);
console.log(`Packs: ${packs.map(p => p.name).join(", ")}`);
console.log(`Mode:  ${DRY_RUN ? "DRY RUN" : "LIVE UPLOAD"}\n`);

for (const pack of packs) {
  await processPack(pack);
}

// Final cleanup
fs.rmSync(WORKDIR, { recursive: true, force: true });

console.log("\n✓ All packs processed.");
