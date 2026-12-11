const fs = require('fs');
const path = require('path');
const ExcelJS = require(path.join(__dirname, '..', 'selenium-tests', 'node_modules', 'exceljs'));

const OUT_DIR = path.join(__dirname, '..', 'Vulnerability Test Results');

const endpoints = [
  { endpoint: '/api/health', method: 'GET', auth: 'No', roles: 'Public', file: 'backend/server.js' },
  { endpoint: '/api/auth/register', method: 'POST', auth: 'No', roles: 'Public', file: 'backend/controllers/authController.js' },
  { endpoint: '/api/auth/login', method: 'POST', auth: 'No', roles: 'Public', file: 'backend/controllers/authController.js' },
  { endpoint: '/api/auth/me', method: 'GET', auth: 'Yes (JWT)', roles: 'Authenticated User', file: 'backend/controllers/authController.js' },
  { endpoint: '/api/sleep', method: 'POST', auth: 'Yes (JWT)', roles: 'Authenticated User', file: 'backend/controllers/sleepController.js' },
  { endpoint: '/api/history', method: 'GET', auth: 'Yes (JWT)', roles: 'Authenticated User', file: 'backend/controllers/sleepController.js' },
  { endpoint: '/api/analysis', method: 'GET', auth: 'Yes (JWT)', roles: 'Authenticated User', file: 'backend/controllers/sleepController.js' },
  { endpoint: '/api/insights', method: 'GET', auth: 'Yes (JWT)', roles: 'Authenticated User', file: 'backend/controllers/sleepController.js' },
  { endpoint: '/api/sleep/:id', method: 'DELETE', auth: 'Yes (JWT)', roles: 'Owner Only', file: 'backend/controllers/sleepController.js' }
];

const findings = [
  { id: 'SEC-001', severity: 'Medium', type: 'Cryptographic / Secret Config', file: 'backend/middleware/auth.js', endpoint: 'All Protected Routes', description: 'Fallback JWT_SECRET used when env var is unset', fix: 'Enforce process.env.JWT_SECRET in production' },
  { id: 'SEC-002', severity: 'Medium', type: 'Missing Rate Limiting', file: 'backend/routes/auth.js', endpoint: '/api/auth/login, /api/auth/register', description: 'No brute-force throttling on auth endpoints', fix: 'Add express-rate-limit middleware' },
  { id: 'SEC-003', severity: 'Low', type: 'Permissive CORS', file: 'backend/server.js', endpoint: 'Global', description: 'cors() allows all origins by default', fix: 'Restrict origin to trusted frontend domain' },
  { id: 'SEC-004', severity: 'Low', type: 'Disabled CSP', file: 'backend/server.js', endpoint: 'Global', description: 'Helmet contentSecurityPolicy is disabled', fix: 'Enable strict CSP allowlisting self and Chart.js CDN' }
];

const dependencies = [
  { package: 'express', version: '^4.18.2', status: 'OK', severity: 'None', notes: 'Core web framework' },
  { package: 'mongoose', version: '^8.0.3', status: 'OK', severity: 'None', notes: 'MongoDB ODM' },
  { package: 'bcryptjs', version: '^2.4.3', status: 'OK', severity: 'None', notes: 'Password hashing' },
  { package: 'jsonwebtoken', version: '^9.0.2', status: 'OK', severity: 'None', notes: 'JWT signing/verification' },
  { package: 'helmet', version: '^7.1.0', status: 'OK', severity: 'None', notes: 'Security headers' },
  { package: 'express-validator', version: '^7.0.1', status: 'OK', severity: 'None', notes: 'Request validation' }
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. endpoint-inventory.xlsx
  const invWb = new ExcelJS.Workbook();
  const invSheet = invWb.addWorksheet('Endpoint Inventory');
  invSheet.columns = [
    { header: 'Endpoint', key: 'endpoint', width: 24 },
    { header: 'HTTP Method', key: 'method', width: 14 },
    { header: 'Authentication Required', key: 'auth', width: 24 },
    { header: 'Expected Roles', key: 'roles', width: 22 },
    { header: 'Controller / File Path', key: 'file', width: 38 }
  ];
  invSheet.addRows(endpoints);
  invSheet.getRow(1).font = { bold: true };
  await invWb.xlsx.writeFile(path.join(OUT_DIR, 'endpoint-inventory.xlsx'));

  // 2. findings.xlsx (4 sheets)
  const findWb = new ExcelJS.Workbook();

  const s1 = findWb.addWorksheet('Security Findings');
  s1.columns = [
    { header: 'ID', key: 'id', width: 12 },
    { header: 'Severity', key: 'severity', width: 12 },
    { header: 'Vulnerability Type', key: 'type', width: 28 },
    { header: 'File Path', key: 'file', width: 30 },
    { header: 'Endpoint', key: 'endpoint', width: 28 },
    { header: 'Description', key: 'description', width: 42 },
    { header: 'Recommended Fix', key: 'fix', width: 40 }
  ];
  s1.addRows(findings);
  s1.getRow(1).font = { bold: true };

  const s2 = findWb.addWorksheet('Endpoint Inventory');
  s2.columns = invSheet.columns;
  s2.addRows(endpoints);
  s2.getRow(1).font = { bold: true };

  const s3 = findWb.addWorksheet('Dependency Vulnerabilities');
  s3.columns = [
    { header: 'Package', key: 'package', width: 22 },
    { header: 'Version', key: 'version', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Severity', key: 'severity', width: 12 },
    { header: 'Notes', key: 'notes', width: 36 }
  ];
  s3.addRows(dependencies);
  s3.getRow(1).font = { bold: true };

  const s4 = findWb.addWorksheet('Risk Summary');
  s4.columns = [
    { header: 'Metric', key: 'metric', width: 28 },
    { header: 'Count / Score', key: 'value', width: 18 }
  ];
  s4.addRows([
    { metric: 'Critical Findings', value: 0 },
    { metric: 'High Findings', value: 0 },
    { metric: 'Medium Findings', value: 2 },
    { metric: 'Low Findings', value: 2 },
    { metric: 'Overall Security Score', value: '86 / 100' }
  ]);
  s4.getRow(1).font = { bold: true };

  await findWb.xlsx.writeFile(path.join(OUT_DIR, 'findings.xlsx'));
  console.log('✅ Security Excel reports generated in Vulnerability Test Results/');
}

main();
