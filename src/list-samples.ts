

import * as fs from "fs";
import * as path from "path";
import * as process from "process";
import dotenv from "dotenv";
import type { SyncedDocument, AudiotoolClient } from "@audiotool/nexus";
import { NexusEntity } from "@audiotool/nexus/document";

////////////////////////////////////////////////////////////////////////////////
// 1) Load .env (double insurance: first dotenv, then manual parsing)
////////////////////////////////////////////////////////////////////////////////

// Prefer CWD/.env
const ENV_PATHS_TO_TRY = [
  path.resolve(process.cwd(), ".env"),
  // Then try the script’s own directory’s .env (in case CWD is not project root)
  path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.env"),
];

function safeRead(p: string): string | null {
  try {
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
    return null;
  } catch { return null; }
}

// First try regular dotenv loading
dotenv.config({ path: ENV_PATHS_TO_TRY[0] });

// Then manually parse (only overwrite undefined keys)
function manualEnvInject() {
  for (const p of ENV_PATHS_TO_TRY) {
    const raw = safeRead(p);
    if (!raw) continue;

    // Handle CRLF, BOM, and Chinese punctuation
    const text = raw.replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/);

    const found: Record<string, string> = {};
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;

      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();

      // Remove paired quotes
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      found[key] = val;
      if (process.env[key] === undefined) process.env[key] = val;
    }

    console.log(`[env] Loaded from ${p}:`, Object.keys(found).sort());
    if (found.POSTGAINS) console.log("[env] file POSTGAINS =", found.POSTGAINS);
    if (found.PANS) console.log("[env] file PANS      =", found.PANS);
    // As long as one file is read, stop trying next paths
    break;
  }
}
manualEnvInject();

////////////////////////////////////////////////////////////////////////////////
// 2) Parse arguments (including cleaning Chinese commas/whitespace etc.)
////////////////////////////////////////////////////////////////////////////////

const TARGET_COUNT = 8;

function normalizeListString(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/[，、；;]+/g, ",")   // Chinese comma/list/semicolon -> comma
    .replace(/\s+/g, ",")         // Any whitespace -> comma
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // Remove zero-width/invisible
    .replace(/,+/g, ",")          // Merge multiple commas
    .replace(/^,|,$/g, "")        // Trim leading/trailing commas
    .trim();
}

function parseNumberList(raw: string | undefined, expectedLen: number, fallback: number): number[] {
  const norm = normalizeListString(raw);
  const parts = norm ? norm.split(",") : [];
  const arr = parts
    .map((s) => s.trim())
    .filter(Boolean)
    .map((v) => Number(v))
    .map((v) => (Number.isFinite(v) ? v : fallback));

  while (arr.length < expectedLen) arr.push(fallback);
  return arr.slice(0, expectedLen);
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// —— Read env —— //
const AT_PAT = process.env.AT_PAT ?? "";
const AT_PROJECT_URL = process.env.AT_PROJECT_URL ?? "";
const AT_NEXUS_MODULE = process.env.AT_NEXUS_MODULE || undefined;
const DOWNLOAD_DIR = process.env.DOWNLOAD_DIR || "downloads";

const rawPOSTGAINS = process.env.POSTGAINS;
const rawPANS = process.env.PANS;

const POSTGAINS = parseNumberList(rawPOSTGAINS, TARGET_COUNT, 0.7079399824142456).map((g) =>
  clamp(g, 0.0, 1.0)
);
const PANS = parseNumberList(rawPANS, TARGET_COUNT, 0.0).map((p) => clamp(p, -1.0, 1.0));

// Helpful banner so you can see environment status immediately
console.log("[ok] TS + Node env working. .env loaded:", {
  cwd: process.cwd(),
  AT_PAT: Boolean(AT_PAT),
  AT_PROJECT_URL,
  AT_NEXUS_MODULE: AT_NEXUS_MODULE ?? "(auto-discover)",
  DOWNLOAD_DIR,
  POSTGAINS_raw: rawPOSTGAINS ?? "(not set)",
  PANS_raw: rawPANS ?? "(not set)",
  POSTGAINS,
  PANS,
});

if (!AT_PAT) throw new Error("Missing AT_PAT in .env");
if (!AT_PROJECT_URL) throw new Error("Missing AT_PROJECT_URL in .env");

////////////////////////////////////////////////////////////////////////////////
// 3) Load Audiotool SDK & open project
////////////////////////////////////////////////////////////////////////////////

function discoverAudiotoolCandidates(): string[] {
  const candidates = new Set<string>();
  if (AT_NEXUS_MODULE) candidates.add(AT_NEXUS_MODULE);
  candidates.add("@audiotool/nexus");
  candidates.add("@audiotool/nexus-js");
  candidates.add("audiotool-nexus");

  try {
    const scopeDir = path.join(process.cwd(), "node_modules", "@audiotool");
    const entries = fs.readdirSync(scopeDir, { withFileTypes: true });
    for (const e of entries) if (e.isDirectory()) candidates.add(`@audiotool/${e.name}`);
  } catch {}

  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkgJson = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const deps = { ...(pkgJson.dependencies || {}), ...(pkgJson.devDependencies || {}) };
    for (const name of Object.keys(deps)) if (name.startsWith("@audiotool/")) candidates.add(name);
  } catch {}

  return [...candidates];
}

async function loadAudiotoolModule(): Promise<any | null> {
  for (const id of discoverAudiotoolCandidates()) {
    try {
      const mod = await import(id);
      console.log(`[ok] Loaded Audiotool SDK module: ${id}`);
      return mod;
    } catch {}
  }
  console.warn("[info] Could not load Audiotool SDK. Please install nexus.tgz or set AT_NEXUS_MODULE.");
  return null;
}

async function openSyncedProject(mod: any): Promise<{ client: AudiotoolClient; nexus: SyncedDocument; startStyle: "new" | "old"; }> {
  if (typeof mod.createAudiotoolClient === "function") {
    const client = await mod.createAudiotoolClient({ pat: AT_PAT });
    if (typeof client.setPAT === "function") client.setPAT(AT_PAT);
    const nexus = await client.createSyncedDocument({ mode: "online", project: AT_PROJECT_URL });
    if (typeof nexus.start === "function") await nexus.start();
    return { client, nexus, startStyle: "new" as const };
  }
  if (typeof mod.createClient === "function" && typeof mod.createSyncedDocument === "function") {
    const client = mod.createClient();
    if (typeof client.setPAT === "function") client.setPAT(AT_PAT);
    const nexus = mod.createSyncedDocument({ mode: "online", project: AT_PROJECT_URL });
    if (typeof nexus.start === "function") await nexus.start(client);
    return { client, nexus, startStyle: "old" as const };
  }
  throw new Error("Unsupported @audiotool/nexus API shape.");
}

////////////////////////////////////////////////////////////////////////////////
/** 4) Apply 8 sets of postGain & pan to the first 8 mixer channels */
////////////////////////////////////////////////////////////////////////////////
async function applyMixToFirstEight(nexus: SyncedDocument) {
  console.log("\n=== APPLYING MIX (first 8 mixer channels) ===");

  const mixerChannels = nexus.queryEntities.ofTypes("mixerChannel").get().sort((a: any, b: any) => {
    const ai = a.fields?.channelIndex?.value ?? a.fields?.index?.value ?? 1e9;
    const bi = b.fields?.channelIndex?.value ?? b.fields?.index?.value ?? 1e9;
    if (ai !== bi) return ai - bi;
    const an = (a.fields?.name?.value ?? "").toString();
    const bn = (b.fields?.name?.value ?? "").toString();
    return an.localeCompare(bn);
  });

  console.log(`Found ${mixerChannels.length} mixer channels in project.`);
  const targets = mixerChannels.slice(0, TARGET_COUNT);

  targets.forEach((ch: any, i: number) => {
    const idx = ch.fields?.channelIndex?.value ?? ch.fields?.index?.value ?? "(n/a)";
    const name = (ch.fields?.name?.value ?? "").toString();
    console.log(`Target[${i}] -> index=${idx}, name="${name}"`);
  });

  for (let i = 0; i < targets.length; i++) {
    const channel = targets[i];
    const setGain = POSTGAINS[i];
    const setPan = PANS[i];

    console.log(`\n→ Applying to channel #${i + 1}: postGain=${setGain}, pan=${setPan}`);

    await nexus.modify((t: any) => {
      const f = channel.fields?.faderParameters?.fields;
      if (!f) { console.log("  ⚠️  No faderParameters; skipping."); return; }

      if (f.postGain) {
        console.log(`  postGain: ${f.postGain.value} → ${setGain}`);
        t.update(f.postGain, setGain);
      } else {
        console.log(`  ⚠️  No 'postGain'. Fields: ${f ? Object.keys(f).join(", ") : "none"}`);
      }

      const panField = f.pan || f.balance || f.stereoPosition || f.panning;
      if (panField) {
        console.log(`  pan: ${panField.value} → ${setPan}`);
        t.update(panField, setPan);
      } else {
        console.log("  ⚠️  No pan-like field.");
      }
    });
  }

  console.log("\n✓ Mix applied to target channels.");
}

////////////////////////////////////////////////////////////////////////////////
/** 5) ADDED: List and (optionally) download all samples referenced by the project */
////////////////////////////////////////////////////////////////////////////////
// async function listAndMaybeDownloadSamples(client: AudiotoolClient, nexus: SyncedDocument) {
//   console.log("\n=== LISTING AND DOWNLOADING SAMPLES ===");

//   // Query all `sample` entities from the project graph
//   const regions = nexus.queryEntities.ofTypes("audioRegion").get()
//   regions.forEach((r: NexusEntity<"audioRegion">) => {
//     console.log("region", r.fields.region.fields.displayName.value)
//     const sample = nexus.queryEntities.getEntity(r.fields.sample.value.entityId)
//     console.log("sample", sample.id)
//   })
//   throw new Error("stop")

//   const samples = nexus.queryEntities.ofTypes("sample").get();
//   console.log(`Found ${samples.length} samples in project.`);

//   if (samples.length === 0) {
//     console.log("No samples found to download.");
//     return;
//   }
//   // Ensure output dir exists
//   fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

//   let downloadedCount = 0;
//   for (const s of samples) {
//     // `sample` entity has a field `sampleId` we can use with SampleService.GetSample
//     const sampleId = s?.fields?.sampleId?.value as string;
//     if (!sampleId) {
//       console.log("— — —\n(sample without sampleId field — skipping)");
//       continue;
//     }

//     try {
//       const res = await client.api.sampleService.getSample({ name: sampleId });

//       console.log("— — —");
//       console.log(`sampleId: ${sampleId}`);

//       if (res && res.sample) {
//         const keys = Object.keys(res.sample);
//         console.log(`metadata keys: ${keys.join(", ")}`);

//         const url =
//           (res.sample as any)?.wavUrl ||
//           (res.sample as any)?.flacUrl ||
//           (res.sample as any)?.mp3Url;

//         if (url) {
//           const outExt = (url.includes(".mp3") && "mp3") || (url.includes(".flac") && "flac") || "wav";
//           const safeSampleId = sampleId.replace(/\//g, "_");
//           const outPath = path.join(DOWNLOAD_DIR, `${safeSampleId}.${outExt}`);

//           const r = await fetch(url, {
//             headers: { Authorization: `Bearer ${AT_PAT}` },
//           });

//           if (!r.ok) {
//             throw new Error(`HTTP ${r.status}: ${r.statusText}`);
//           }

//           const buf = Buffer.from(await r.arrayBuffer());
//           fs.writeFileSync(outPath, buf);
//           downloadedCount++;
//           console.log(`✓ Downloaded → ${outPath}`);
//         } else {
//           console.log("(no direct download URL found on this sample metadata)");
//         }
//       } else {
//         console.log("(GetSample returned no sample payload)");
//       }
//     } catch (error) {
//       console.error(`✗ Failed to download sample ${sampleId}:`, error);
//     }
//   }

//   console.log(`\nSuccessfully downloaded ${downloadedCount}/${samples.length} samples to ${DOWNLOAD_DIR}/`);
// }

////////////////////////////////////////////////////////////////////////////////
/** 5) List and (optionally) download all samples referenced by the project */
////////////////////////////////////////////////////////////////////////////////
async function listAndMaybeDownloadSamples(client: AudiotoolClient, nexus: SyncedDocument) {
  console.log("\n=== LISTING AND DOWNLOADING SAMPLES ===");

  // 0) 小工具：清理文件名不安全字符
  const sanitize = (s: string) =>
    s.replace(/[\/\\?%*:|"<>]/g, "_").replace(/\s+/g, " ").trim();

  // 1) 先从 audioRegion 收集映射： sampleId -> [regionDisplayName...]
  const regions = nexus.queryEntities.ofTypes("audioRegion").get();
  const sampleIdToRegionNames = new Map<string, string[]>();

  for (const r of regions) {
    // region 的显示名：不同模型版本字段路径可能不同，做个兜底
    const displayName =
      r?.fields?.region?.fields?.displayName?.value ??
      r?.fields?.displayName?.value ??
      "region";

    // region -> sample（实体引用）
    const sampleRef = r?.fields?.sample?.value;
    const sampleEntityId: string | undefined = sampleRef?.entityId;
    if (!sampleEntityId) continue;

    // 实体里取 sampleId（API name）
    const sampleEntity = nexus.queryEntities.getEntity(sampleEntityId);
    const sampleId: string | undefined = sampleEntity?.fields?.sampleId?.value;
    if (!sampleId) continue;

    const list = sampleIdToRegionNames.get(sampleId) ?? [];
    list.push(String(displayName));
    sampleIdToRegionNames.set(sampleId, list);
  }

  // 2) 遍历所有 sample 实体（用于取 sampleId & 下载）
  const samples = nexus.queryEntities.ofTypes("sample").get();
  console.log(`Found ${samples.length} samples in project.`);

  if (samples.length === 0) {
    console.log("No samples found to download.");
    return;
  }

  // 3) 确保输出目录存在
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

  // 4) 已使用的文件名集合（避免重名覆盖）
  const usedFilenames = new Set<string>();
  const ensureUnique = (base: string): string => {
    let name = base;
    let i = 2;
    while (usedFilenames.has(name)) {
      name = `${base} (${i++})`;
    }
    usedFilenames.add(name);
    return name;
  };

  let downloadedCount = 0;

  for (const s of samples) {
    // API 需要用 sampleId
    const sampleId = s?.fields?.sampleId?.value as string | undefined;
    if (!sampleId) {
      console.log("— — —\n(sample without sampleId field — skipping)");
      continue;
    }

    // 5) 用 region 的 displayName 当文件名（若找不到，就退回用实体 id）
    const regionNames = sampleIdToRegionNames.get(sampleId);
    const preferredName =
      (regionNames && regionNames.length > 0 ? regionNames[0] : String(s?.id ?? "")) || "sample";

    // 清理 & 去重
    const baseFileName = ensureUnique(sanitize(preferredName));

    try {
      const res = await client.api.sampleService.getSample({ name: sampleId });

      console.log("— — —");
      console.log(`fetch meta by sampleId: ${sampleId}`);
      console.log(`save file as region  : ${baseFileName}`);

      if (res && res.sample) {
        const meta: any = res.sample;
        const url = meta?.wavUrl || meta?.flacUrl || meta?.mp3Url;

        if (!url) {
          console.log("(no direct download URL found on this sample metadata)");
          continue;
        }

        const outExt =
          (url.includes(".mp3") && "mp3") ||
          (url.includes(".flac") && "flac") ||
          "wav";

        const outPath = path.join(DOWNLOAD_DIR, `${baseFileName}.${outExt}`);

        const r = await fetch(url, {
          headers: { Authorization: `Bearer ${AT_PAT}` },
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${r.statusText}`);

        const buf = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(outPath, buf);
        downloadedCount++;
        console.log(`✓ Downloaded → ${outPath}`);
      } else {
        console.log("(GetSample returned no sample payload)");
      }
    } catch (error) {
      console.error(`✗ Failed to download sample (sampleId=${sampleId}):`, error);
    }
  }

  console.log(`\nSuccessfully downloaded ${downloadedCount}/${samples.length} samples to ${DOWNLOAD_DIR}/`);
}

////////////////////////////////////////////////////////////////////////////////
// 6) Main process
////////////////////////////////////////////////////////////////////////////////
async function main() {
  console.log("=== AUDIOTOOL MIXER APPLIER (8 tracks) ===\n");

  const mod = await loadAudiotoolModule();
  if (!mod) return;

  console.log("Connecting to Audiotool project...");
  const { client, nexus } = await openSyncedProject(mod);
  console.log("✓ Connected!\n");

  try {
    // Step 1: apply per-track mix
    await applyMixToFirstEight(nexus);

    // Step 2 (ADDED): list & download referenced samples
    await listAndMaybeDownloadSamples(client, nexus);

    console.log("\n=== DONE ===");
  } catch (err: any) {
    console.error("Error:", err?.message || err);
  } finally {
    if (typeof (nexus as any)?.stop === "function") {
      console.log("Disconnecting...");
      await (nexus as any).stop();
    }
  }
}

main().catch((e) => {
  console.error("Fatal error:", e);
  process.exit(1);
});