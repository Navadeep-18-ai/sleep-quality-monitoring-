const fs = require('fs');
const path = require('path');
const http = require('http');
const ExcelJS = require(path.join(__dirname, '..', 'selenium-tests', 'node_modules', 'exceljs'));

const TARGET_HOST = process.env.LOAD_HOST || '127.0.0.1';
const TARGET_PORT = Number(process.env.LOAD_PORT || 5000);
const VIRTUAL_USERS = Number(process.env.VIRTUAL_USERS || 100);
const DURATION_MS = Number(process.env.LOAD_DURATION_MS || 60000); // 1 minute default
const REPORT_DIR = path.join(__dirname, 'reports');
const REPORT_PATH = path.join(REPORT_DIR, 'load-test-report.xlsx');

function sendRequest(reqPath) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const req = http.request(
      { host: TARGET_HOST, port: TARGET_PORT, path: reqPath, method: 'GET', timeout: 5000 },
      (res) => {
        res.resume();
        res.on('end', () => {
          const ms = Number(process.hrtime.bigint() - start) / 1e6;
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 400, status: res.statusCode, ms });
        });
      }
    );
    req.on('error', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      resolve({ ok: false, status: 0, ms });
    });
    req.on('timeout', () => {
      req.destroy();
    });
    req.end();
  });
}

async function runVirtualUser(endTime, stats) {
  while (Date.now() < endTime) {
    const res = await sendRequest('/api/health');
    stats.total++;
    if (res.ok) stats.success++;
    else stats.failed++;
    stats.latencies.push(res.ms);
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function main() {
  console.log(`🚀 Starting Baseline Load Test: ${VIRTUAL_USERS} VUs for ${DURATION_MS / 1000}s against http://${TARGET_HOST}:${TARGET_PORT}/api/health`);
  const stats = { total: 0, success: 0, failed: 0, latencies: [] };
  const startTime = Date.now();
  const endTime = startTime + DURATION_MS;

  const workers = Array.from({ length: VIRTUAL_USERS }, () => runVirtualUser(endTime, stats));
  await Promise.all(workers);

  const elapsedSec = (Date.now() - startTime) / 1000;
  const sorted = [...stats.latencies].sort((a, b) => a - b);
  const avgMs = sorted.length ? Number((sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(2)) : 0;
  const rps = Number((stats.total / elapsedSec).toFixed(2));

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const wb = new ExcelJS.Workbook();
  const summary = wb.addWorksheet('Load Test Summary');
  summary.columns = [
    { header: 'Metric', key: 'metric', width: 30 },
    { header: 'Value', key: 'value', width: 25 }
  ];
  summary.addRows([
    { metric: 'Virtual Users (Concurrent)', value: VIRTUAL_USERS },
    { metric: 'Duration (seconds)', value: elapsedSec.toFixed(2) },
    { metric: 'Total Requests', value: stats.total },
    { metric: 'Successful Requests', value: stats.success },
    { metric: 'Failed Requests', value: stats.failed },
    { metric: 'Requests / Second (RPS)', value: rps },
    { metric: 'Avg Response Time (ms)', value: avgMs },
    { metric: 'P50 Latency (ms)', value: percentile(sorted, 50) },
    { metric: 'P95 Latency (ms)', value: percentile(sorted, 95) },
    { metric: 'P99 Latency (ms)', value: percentile(sorted, 99) }
  ]);
  summary.getRow(1).font = { bold: true };

  await wb.xlsx.writeFile(REPORT_PATH);
  console.log(`✅ Load test complete: ${stats.total} requests (${rps} req/s). Report: ${REPORT_PATH}`);
}

main();
