import { createHash, randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile, link, unlink, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const API_URL = "http://127.0.0.1:3900/v1/audio/speech";
export const PROFILE = Object.freeze({
  model: "indextts2", voice: "5449c98c", language: "Spanish",
  seed: 2104365521, response_format: "wav"
});
const MAX_BYTES = 32 * 1024 * 1024;
const MAX_TEXT = 3000;
const sha256 = value => createHash("sha256").update(value).digest("hex");

export function spokenText(text) {
  if (typeof text !== "string") throw new Error("Text must be a string");
  const result = text.normalize("NFC").trim()
    .replace(/\bAyRPC(?:\s+2026)?\b/gi, "Armado y Reparación de Computadoras");
  if (!result || result.length > MAX_TEXT) throw new Error("Text length out of range");
  return result;
}

// Only reviewed static utterances. Reject drafts, arbitrary profiles, duplicates,
// path traversal and unexpected fields. Never consume student data or chat input.
export function planCatalog(catalog) {
  if (!catalog || catalog.schemaVersion !== 1 || catalog.approved !== true ||
      !Array.isArray(catalog.entries) || catalog.entries.length > 1000)
    throw new Error("Expected approved static catalog v1");
  if (Object.keys(catalog).some(k => !["schemaVersion","approved","entries"].includes(k)))
    throw new Error("Unexpected catalog field");
  const ids = new Set();
  return catalog.entries.map(entry => {
    if (!entry || entry.approved !== true ||
        Object.keys(entry).some(k => !["id","text","approved"].includes(k)) ||
        typeof entry.id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(entry.id) ||
        ids.has(entry.id)) throw new Error("Invalid or duplicate approved utterance");
    ids.add(entry.id);
    const text = spokenText(entry.text);
    const key = sha256(JSON.stringify([1, PROFILE, text]));
    return { id: entry.id, text, key, filename: key + ".wav" };
  });
}

export function validateWav(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44 || buffer.length > MAX_BYTES ||
      buffer.toString("ascii", 0, 4) !== "RIFF" ||
      buffer.toString("ascii", 8, 12) !== "WAVE" ||
      buffer.readUInt32LE(4) + 8 !== buffer.length) throw new Error("Invalid RIFF/WAVE");
  let format = null, dataSize = 0, offset = 12;
  while (offset + 8 <= buffer.length) {
    const tag = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8, end = start + size;
    if (end > buffer.length || end + (size % 2) > buffer.length) throw new Error("Truncated WAV chunk");
    if (tag === "fmt ") {
      if (format || size < 16) throw new Error("Invalid WAV format");
      const encoding = buffer.readUInt16LE(start), channels = buffer.readUInt16LE(start + 2);
      const rate = buffer.readUInt32LE(start + 4), byteRate = buffer.readUInt32LE(start + 8);
      const align = buffer.readUInt16LE(start + 12), bits = buffer.readUInt16LE(start + 14);
      if (![1, 3].includes(encoding) || channels < 1 || channels > 2 ||
          rate < 8000 || rate > 192000 || ![8,16,24,32].includes(bits) ||
          (encoding === 3 && bits !== 32) || align !== channels * bits / 8 ||
          byteRate !== rate * align) throw new Error("Unsupported WAV format");
      format = { encoding, channels, rate, align };
    }
    if (tag === "data") {
      if (dataSize || !size) throw new Error("Invalid WAV data chunk");
      dataSize = size;
    }
    offset = end + size % 2;
  }
  if (offset !== buffer.length || !format || !dataSize || dataSize % format.align)
    throw new Error("Missing or malformed WAV audio");
  return { bytes: buffer.length, sha256: sha256(buffer) };
}

export async function requestAudio(text, fetchImpl = globalThis.fetch) {
  // Fixed loopback endpoint. No arbitrary URL, redirects or secrets.
  const response = await fetchImpl(API_URL, {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ ...PROFILE, input: spokenText(text) }),
    signal: AbortSignal.timeout(20 * 60 * 1000)
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("VoiceStudio HTTP " + response.status);
  }
  if (!response.body) throw new Error("VoiceStudio returned no body");
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) throw new Error("Audio exceeds maximum size");
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const buffer = Buffer.concat(chunks);
  validateWav(buffer);
  return buffer;
}

async function existing(path) {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > MAX_BYTES) throw new Error("Invalid cached file");
    return validateWav(await readFile(path));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function runCatalog({ catalog, cacheDir, generate = false, synthesize = requestAudio }) {
  if (!cacheDir) throw new Error("Explicit cache directory required");
  const plan = planCatalog(catalog);
  const results = [];
  // Single sequential producer. No writes in plan mode. Immutable content keys.
  for (const item of plan) {
    const out = resolve(cacheDir, item.filename);
    try {
      const cached = await existing(out);
      if (cached) { results.push({ id: item.id, key: item.key, status: "cached", ...cached }); continue; }
      if (!generate) { results.push({ id: item.id, key: item.key, status: "missing" }); continue; }
      const audio = await synthesize(item.text);
      const verified = validateWav(audio);
      await mkdir(cacheDir, { recursive: true });
      const part = out + "." + randomUUID() + ".part";
      try {
        await writeFile(part, audio, { flag: "wx" });
        // Link is atomic and refuses to replace a valid existing file.
        try { await link(part, out); }
        catch (error) {
          if (error.code !== "EEXIST") throw error;
          const concurrent = await existing(out);
          if (!concurrent) throw new Error("Concurrent cache entry unavailable");
          results.push({ id: item.id, key: item.key, status: "cached", ...concurrent });
          continue;
        }
        results.push({ id: item.id, key: item.key, status: "generated", ...verified });
      } finally { await unlink(part).catch(error => { if (error.code !== "ENOENT") throw error; }); }
    } catch (error) {
      results.push({ id: item.id, key: item.key, status: "failed", error: error.message });
    }
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, catalogPath, cacheDir, ...extra] = process.argv.slice(2);
  if (!["--plan", "--generate"].includes(mode) || !catalogPath || !cacheDir || extra.length)
    throw new Error("Usage: node tools/pelusita/tts-worker.mjs --plan|--generate catalog.json cache-directory");
  const catalog = JSON.parse((await readFile(catalogPath, "utf8")).replace(/^\uFEFF/, ""));
  const result = await runCatalog({ catalog, cacheDir, generate: mode === "--generate" });
  console.log(JSON.stringify(result, null, 2));
  if (result.some(x => x.status === "failed")) process.exitCode = 1;
}
