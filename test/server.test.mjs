import assert from "node:assert/strict";
import test from "node:test";
import { createAppServer } from "../server.mjs";

test("Opportunity Radar API serves health, readiness, filtered jobs, and Prometheus metrics", async (t) => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const healthRes = await fetch(`${base}/healthz`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.status, "ok");

  const readyRes = await fetch(`${base}/readyz`);
  assert.equal(readyRes.status, 200);
  const ready = await readyRes.json();
  assert.equal(ready.status, "ready");
  assert.ok(ready.jobsLoaded > 0, "expected crawled SWE jobs to be loaded");

  const jobsRes = await fetch(`${base}/api/jobs?limit=5&remote=true`);
  assert.equal(jobsRes.status, 200);
  const jobs = await jobsRes.json();
  assert.ok(jobs.count <= 5);
  assert.ok(Array.isArray(jobs.items));

  const metricsRes = await fetch(`${base}/metrics`);
  assert.equal(metricsRes.status, 200);
  const metricsText = await metricsRes.text();
  assert.match(metricsText, /opportunity_radar_jobs_loaded \d+/);
  assert.match(metricsText, /opportunity_radar_http_requests_total\{path="\/healthz"\}/);
});
