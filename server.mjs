import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";

const DEFAULT_PORT = Number(process.env.PORT || 8080);
const DEFAULT_DATA_DIR = path.resolve(process.env.DATA_DIR || "docs");
const RELOAD_CHECK_INTERVAL_MS = 5000;

export function createIndexStore(dataDir = DEFAULT_DATA_DIR) {
  const indexPath = path.join(dataDir, "mega-index.json.gz");
  const statusPath = path.join(dataDir, "status.json");

  let jobs = [];
  let status = null;
  let lastMtimeMs = 0;
  let lastCheckedMs = 0;
  let loadedAtSec = 0;

  function loadIfChanged(force = false) {
    const now = Date.now();
    if (!force && now - lastCheckedMs < RELOAD_CHECK_INTERVAL_MS) {
      return;
    }
    lastCheckedMs = now;

    try {
      const stat = fs.statSync(indexPath);
      if (stat.mtimeMs !== lastMtimeMs) {
        const gz = fs.readFileSync(indexPath);
        const parsed = JSON.parse(zlib.gunzipSync(gz).toString("utf8"));
        if (Array.isArray(parsed)) {
          jobs = parsed;
          lastMtimeMs = stat.mtimeMs;
          loadedAtSec = Math.floor(now / 1000);
        }
      }
    } catch {
      // Index may not exist yet before the first CronJob run.
    }

    try {
      status = JSON.parse(fs.readFileSync(statusPath, "utf8"));
    } catch {
      status = null;
    }
  }

  loadIfChanged(true);

  return {
    getSnapshot() {
      loadIfChanged(false);
      return { jobs, status, loadedAtSec };
    },
    query({ q = "", remote = false, minPay = 0, limit = 50 } = {}) {
      loadIfChanged(false);
      const needle = q.trim().toLowerCase();
      const cap = Math.max(1, Math.min(200, Number(limit) || 50));
      const payFloor = Number(minPay) || 0;

      const matches = [];
      for (const job of jobs) {
        if (payFloor > 0 && (Number(job.payAmount) || 0) < payFloor) continue;
        if (remote) {
          const meta = `${job.meta || ""} ${job.title || ""}`.toLowerCase();
          if (!meta.includes("remote")) continue;
        }
        if (needle) {
          const hay = `${job.title || ""} ${job.company || ""} ${job.meta || ""} ${job.description || ""}`.toLowerCase();
          if (!hay.includes(needle)) continue;
        }
        matches.push(job);
        if (matches.length >= cap) break;
      }
      return matches;
    }
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "public, max-age=30"
  });
  res.end(body);
}

export function createAppServer({ dataDir = DEFAULT_DATA_DIR } = {}) {
  const store = createIndexStore(dataDir);
  const startedAt = Date.now();
  const requestCounts = new Map();

  function recordRequest(route) {
    requestCounts.set(route, (requestCounts.get(route) || 0) + 1);
  }

  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const route = url.pathname;
    recordRequest(route);

    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendJson(res, 405, { error: "method_not_allowed" });
    }

    // Liveness probe: process is alive and responsive.
    if (route === "/healthz") {
      return sendJson(res, 200, {
        status: "ok",
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000)
      });
    }

    // Readiness probe: index data is loaded and ready to serve traffic.
    if (route === "/readyz") {
      const { jobs, status } = store.getSnapshot();
      if (jobs.length === 0) {
        return sendJson(res, 503, { status: "not_ready", reason: "index_empty" });
      }
      return sendJson(res, 200, {
        status: "ready",
        jobsLoaded: jobs.length,
        updatedAt: status?.updatedAt || null
      });
    }

    // Prometheus-compatible scrape endpoint.
    if (route === "/metrics") {
      const { jobs, loadedAtSec } = store.getSnapshot();
      const lines = [
        "# HELP opportunity_radar_jobs_loaded Number of SWE jobs currently loaded in memory.",
        "# TYPE opportunity_radar_jobs_loaded gauge",
        `opportunity_radar_jobs_loaded ${jobs.length}`,
        "# HELP opportunity_radar_index_reload_timestamp_seconds Unix timestamp of last index load.",
        "# TYPE opportunity_radar_index_reload_timestamp_seconds gauge",
        `opportunity_radar_index_reload_timestamp_seconds ${loadedAtSec}`,
        "# HELP process_resident_memory_bytes Resident memory size in bytes.",
        "# TYPE process_resident_memory_bytes gauge",
        `process_resident_memory_bytes ${process.memoryUsage().rss}`,
        "# HELP opportunity_radar_http_requests_total Total HTTP requests by path.",
        "# TYPE opportunity_radar_http_requests_total counter"
      ];
      for (const [p, count] of requestCounts.entries()) {
        const escaped = p.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        lines.push(`opportunity_radar_http_requests_total{path="${escaped}"} ${count}`);
      }
      const body = `${lines.join("\n")}\n`;
      res.writeHead(200, {
        "content-type": "text/plain; version=0.0.4; charset=utf-8",
        "content-length": Buffer.byteLength(body)
      });
      return res.end(body);
    }

    if (route === "/api/status") {
      const { jobs, status } = store.getSnapshot();
      return sendJson(res, 200, {
        jobsLoaded: jobs.length,
        crawler: status
      });
    }

    if (route === "/api/jobs") {
      const q = url.searchParams.get("q") || "";
      const remote = url.searchParams.get("remote") === "true";
      const minPay = Number(url.searchParams.get("minPay") || 0);
      const limit = Number(url.searchParams.get("limit") || 50);
      const items = store.query({ q, remote, minPay, limit });
      return sendJson(res, 200, { count: items.length, items });
    }

    return sendJson(res, 404, { error: "not_found" });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createAppServer({ dataDir: DEFAULT_DATA_DIR });
  server.listen(DEFAULT_PORT, "0.0.0.0", () => {
    console.log(JSON.stringify({
      level: "info",
      msg: "opportunity_radar_api_started",
      port: DEFAULT_PORT,
      dataDir: DEFAULT_DATA_DIR
    }));
  });

  // Graceful shutdown for Kubernetes SIGTERM rolling updates.
  const shutdown = (signal) => {
    console.log(JSON.stringify({ level: "info", msg: "shutdown_signal", signal }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
