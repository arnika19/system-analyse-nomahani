import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePatientInput } from "./src/validation.js";
import { analyzePatient, getModelInfo } from "./src/ai-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "public");
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY_BYTES = 40 * 1024;
const requestCounts = new Map();

const MIME = {
  ".html":"text/html; charset=utf-8",
  ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8",
  ".json":"application/json; charset=utf-8",
  ".svg":"image/svg+xml",
  ".png":"image/png",
  ".ico":"image/x-icon"
};

function headers(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
}

function json(res, status, value) {
  headers(res);
  res.writeHead(status, { "Content-Type":"application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const error = new Error("حجم اطلاعات ارسالی بیش از حد مجاز است.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    const error = new Error("ساختار JSON ارسالی معتبر نیست.");
    error.status = 400;
    throw error;
  }
}

function rateLimit(req) {
  const key = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const current = requestCounts.get(key);
  if (!current || now - current.startedAt > 60_000) {
    requestCounts.set(key, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= 20;
}

async function staticFile(res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { json(res, 400, { error:"مسیر درخواست معتبر نیست." }); return; }

  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const target = path.resolve(PUBLIC_DIR, relative);
  if (target !== PUBLIC_DIR && !target.startsWith(PUBLIC_DIR + path.sep)) {
    json(res, 403, { error:"دسترسی غیرمجاز است." });
    return;
  }

  try {
    const content = await fs.readFile(target);
    headers(res);
    res.writeHead(200, { "Content-Type":MIME[path.extname(target)] || "application/octet-stream" });
    res.end(content);
  } catch {
    json(res, 404, { error:"فایل پیدا نشد." });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && url.pathname === "/api/health") {
      json(res, 200, { ok:true, status:"online", model:getModelInfo() });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/analyze") {
      if (!rateLimit(req)) {
        json(res, 429, { ok:false, error:"تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." });
        return;
      }

      let body;
      try { body = await readBody(req); }
      catch (error) {
        json(res, error.status || 400, { ok:false, error:error.message });
        return;
      }

      const validation = validatePatientInput(body);
      if (!validation.ok) {
        json(res, 400, { ok:false, error:"اطلاعات ورودی کامل یا معتبر نیست.", details:validation.errors });
        return;
      }

      // No patient information is persisted or sent to an external AI provider.
      const result = analyzePatient(validation.patient);
      json(res, 200, { ok:true, result });
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      json(res, 405, { error:"متد درخواست پشتیبانی نمی‌شود." });
      return;
    }
    await staticFile(res, url.pathname);
  } catch (error) {
    console.error("Server error:", error.message);
    if (!res.headersSent) json(res, 500, { error:"خطای داخلی سرور رخ داد." });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Clinical AI Assistant is running at http://localhost:${PORT}`);
  console.log("Custom JavaScript reasoning engine is active. No external API key is required.");
});
