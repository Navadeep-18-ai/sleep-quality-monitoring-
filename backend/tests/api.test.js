const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../server');

let authToken = '';
let createdLogId = '';

test('GET /api/health returns running status', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.ok(res.body.status.includes('SleepAI Pro'));
});

test('POST /api/auth/register creates a new user and returns JWT', async () => {
  const email = `test_${Date.now()}@example.com`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Test User', email, password: 'password123' });

  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, email);
  authToken = res.body.token;
});

test('GET /api/history rejects unauthenticated requests', async () => {
  const res = await request(app).get('/api/history');
  assert.equal(res.status, 401);
});

test('POST /api/sleep creates a sleep log and computes duration, stages, and score', async () => {
  const res = await request(app)
    .post('/api/sleep')
    .set('Authorization', `Bearer ${authToken}`)
    .send({
      bedtime: '23:00',
      wakeTime: '07:00',
      quality: 8,
      mood: 8,
      notes: 'Slept well'
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.analysis.duration, 8);
  assert.ok(res.body.analysis.score > 0);
  assert.ok(res.body.analysis.deepSleep > 0);
  assert.ok(res.body.analysis.lightSleep > 0);
  createdLogId = res.body._id;
});

test('GET /api/analysis returns weekly and monthly aggregates', async () => {
  const res = await request(app)
    .get('/api/analysis')
    .set('Authorization', `Bearer ${authToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.totalLogs, 1);
  assert.equal(res.body.avgDuration, 8);
  assert.ok(Array.isArray(res.body.weekly));
  assert.ok(Array.isArray(res.body.monthly));
});

test('GET /api/insights returns personalized suggestions', async () => {
  const res = await request(app)
    .get('/api/insights')
    .set('Authorization', `Bearer ${authToken}`);

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.ok(res.body.length > 0);
});

test('DELETE /api/sleep/:id deletes the user sleep log', async () => {
  const res = await request(app)
    .delete(`/api/sleep/${createdLogId}`)
    .set('Authorization', `Bearer ${authToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});
