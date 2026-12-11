const isMobileApp = window.location.protocol === 'file:'
  || window.location.protocol === 'capacitor:'
  || (window.location.hostname === 'localhost' && window.location.port !== '5000');
const API = isMobileApp
  ? 'http://192.168.43.152:5000/api'
  : `${window.location.origin}/api`;

// ─── HELPERS ──────────────────────────────────────────────────
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TOKEN_KEY = 'sleepai_token';
const USER_KEY = 'sleepai_user';
let authMode = 'login';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  updateAccountUI();
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  updateAccountUI();
}

function updateAccountUI() {
  const userRaw = localStorage.getItem(USER_KEY);
  const userDisplay = document.getElementById('userDisplay');
  const logoutBtn = document.getElementById('logoutBtn');
  if (userRaw && getToken()) {
    try {
      const user = JSON.parse(userRaw);
      if (userDisplay) userDisplay.textContent = `👤 ${user.name}`;
      if (logoutBtn) logoutBtn.style.display = 'flex';
      return;
    } catch (_) {}
  }
  if (userDisplay) userDisplay.textContent = 'Not signed in';
  if (logoutBtn) logoutBtn.style.display = 'none';
}

function setAuthMode(mode) {
  authMode = mode;
  const isReg = mode === 'register';
  document.getElementById('tabLogin').classList.toggle('active', !isReg);
  document.getElementById('tabRegister').classList.toggle('active', isReg);
  document.getElementById('nameFieldWrap').style.display = isReg ? 'block' : 'none';
  document.getElementById('authName').required = isReg;
  document.getElementById('authSubmitBtn').textContent = isReg ? 'Create Account' : 'Sign In';
  document.getElementById('authSubtitle').textContent = isReg
    ? 'Create your account to save sleep logs & insights'
    : 'Sign in to track your sleep quality & recovery';
  document.getElementById('authError').style.display = 'none';
}

function showAuthOverlay() {
  const overlay = document.getElementById('authOverlay');
  if (overlay) overlay.style.display = 'flex';
}

function hideAuthOverlay() {
  const overlay = document.getElementById('authOverlay');
  if (overlay) overlay.style.display = 'none';
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('authError');
  errEl.style.display = 'none';
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const name = document.getElementById('authName').value.trim();

  try {
    const endpoint = authMode === 'register' ? '/auth/register' : '/auth/login';
    const payload = authMode === 'register' ? { name, email, password } : { email, password };
    const data = await fetchJson(`${API}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    setSession(data.token, data.user);
    hideAuthOverlay();
    toast(`Welcome, ${data.user.name}!`);
    if (typeof loadDashboard === 'function') loadDashboard();
  } catch (err) {
    errEl.textContent = err.message || 'Authentication failed';
    errEl.style.display = 'block';
  }
}

function logout() {
  clearSession();
  showAuthOverlay();
  toast('Signed out');
}

// ─── OFFLINE / LOCAL STORAGE FALLBACK FOR MOBILE APK ─────────
function localSleepAnalysis(data) {
  const bed = new Date(`2000-01-01T${data.bedtime}:00`);
  let wake = new Date(`2000-01-01T${data.wakeTime}:00`);
  if (wake <= bed) wake = new Date(`2000-01-02T${data.wakeTime}:00`);
  const duration = (wake - bed) / 3600000;
  const deepSleep = parseFloat((duration * (0.15 + (data.quality / 10) * 0.05)).toFixed(1));
  const remSleep = parseFloat((duration * (0.20 + (data.mood / 10) * 0.05)).toFixed(1));
  const lightSleep = parseFloat((duration * 0.50).toFixed(1));
  const awake = parseFloat(Math.max(0, duration - deepSleep - remSleep - lightSleep).toFixed(1));
  const durPts = duration >= 7 && duration <= 9 ? 40 : duration >= 6 ? 25 : 15;
  const score = Math.min(100, Math.round(durPts + data.quality * 3 + data.mood * 2 + 10));
  return {
    score,
    stage: score >= 80 ? 'Optimal' : score >= 60 ? 'Good' : 'Needs Improvement',
    duration: parseFloat(duration.toFixed(1)),
    sleepDebt: parseFloat(Math.max(0, 8 - duration).toFixed(1)),
    deepSleep, remSleep, lightSleep, awake,
    recoveryScore: Math.min(100, Math.round(score * 0.9 + data.mood)),
    consistencyScore: Math.min(100, Math.round(score * 0.85 + data.quality * 1.5)),
    insights: [score >= 80 ? '✅ Great sleep session!' : '⚠️ Aim for 7–9h consistent sleep.'],
    recommendations: ['Keep a consistent bedtime and cool, dark room.']
  };
}

function handleOfflineRequest(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const logs = JSON.parse(localStorage.getItem('sleepai_offline_logs') || '[]');

  if (url.includes('/auth/register') || url.includes('/auth/login')) {
    const user = { id: 'local_user', name: body.name || (body.email || 'User').split('@')[0], email: body.email };
    return { token: 'offline_local_token', user };
  }
  if (url.includes('/sleep') && method === 'POST') {
    const log = { _id: `local_${Date.now()}`, ...body, analysis: localSleepAnalysis(body), createdAt: new Date().toISOString() };
    logs.unshift(log);
    localStorage.setItem('sleepai_offline_logs', JSON.stringify(logs));
    return log;
  }
  if (url.includes('/sleep/') && method === 'DELETE') {
    const id = url.split('/').pop();
    const filtered = logs.filter(l => l._id !== id);
    localStorage.setItem('sleepai_offline_logs', JSON.stringify(filtered));
    return { success: true };
  }
  if (url.includes('/history')) return logs;
  if (url.includes('/analysis')) {
    if (!logs.length) return { avgScore: 0, avgDuration: 0, avgQuality: 0, avgMood: 0, avgRecovery: 0, avgSleepDebt: 0, cumulativeDebt7d: 0, avgConsistency: 0, totalLogs: 0, weekly: [], monthly: [] };
    const avg = (fn) => logs.reduce((a, b) => a + fn(b), 0) / logs.length;
    const weekly = logs.slice(0, 7).map(l => ({ date: l.createdAt, score: l.analysis.score, duration: l.analysis.duration, quality: Number(l.quality) })).reverse();
    return {
      avgScore: Math.round(avg(l => l.analysis.score)),
      avgDuration: parseFloat(avg(l => l.analysis.duration).toFixed(1)),
      avgQuality: parseFloat(avg(l => Number(l.quality)).toFixed(1)),
      avgMood: parseFloat(avg(l => Number(l.mood)).toFixed(1)),
      avgRecovery: Math.round(avg(l => l.analysis.recoveryScore)),
      avgSleepDebt: parseFloat(avg(l => l.analysis.sleepDebt).toFixed(1)),
      cumulativeDebt7d: parseFloat(logs.slice(0, 7).reduce((a, b) => a + b.analysis.sleepDebt, 0).toFixed(1)),
      avgConsistency: Math.round(avg(l => l.analysis.consistencyScore)),
      totalLogs: logs.length,
      weekly,
      monthly: weekly
    };
  }
  if (url.includes('/insights')) {
    return logs.length
      ? [{ icon: '🌟', text: `Offline Mode: ${logs.length} sleep log(s) saved on your device.`, type: 'success' }]
      : [{ icon: '🌙', text: 'Log your first sleep entry to see AI insights!', type: 'info' }];
  }
  return {};
}

async function fetchJson(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (_) {
    if (isMobileApp) {
      return handleOfflineRequest(url, options);
    }
    throw new Error(`Cannot reach server (${API})`);
  }
  let data = null;
  try { data = await res.json(); } catch (_) {}
  if (res.status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
    clearSession();
    showAuthOverlay();
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.isHttp = true;
    throw err;
  }
  if (!data) {
    throw new Error(`Invalid response from server (${API})`);
  }
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  updateAccountUI();
  if (!getToken()) {
    showAuthOverlay();
  }
});

function setEngineStatus(online) {
  const el = document.getElementById('backendStatus');
  if (!el) return;
  el.innerHTML = online
    ? '<span class="status-dot online"></span><span>Engine Ready</span>'
    : '<span class="status-dot offline"></span><span>Backend Offline</span>';
}

// ─── NAVIGATION & SCROLLSPY ──────────────────────────────────
function scrollToSection(sectionId, btn) {
  const viewport = document.getElementById('dashboardViewport');
  const target = document.getElementById(sectionId);
  if (viewport && target) {
    const vpRect = viewport.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    viewport.scrollTop = Math.max(0, viewport.scrollTop + (targetRect.top - vpRect.top) - 16);
  } else if (target) {
    target.scrollIntoView({ block: 'start' });
  }
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const activeBtn = btn || document.querySelector(`.nav-btn[data-section="${sectionId}"]`);
  if (activeBtn) activeBtn.classList.add('active');
  closeMenu();
}

function toggleMenu() {
  document.getElementById('appSidebar').classList.toggle('open');
  document.getElementById('sidebarBackdrop').classList.toggle('open');
}
function closeMenu() {
  document.getElementById('appSidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');
}

function setupScrollSpy() {
  const viewport = document.getElementById('dashboardViewport');
  const sections = Array.from(document.querySelectorAll('.dash-section'));
  if (!viewport || !sections.length) return;

  viewport.addEventListener('scroll', () => {
    const top = viewport.scrollTop + 140;
    let current = sections[0].id;
    for (const sec of sections) {
      if (sec.offsetTop <= top) current = sec.id;
    }
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.section === current);
    });
  }, { passive: true });
}

// ─── LIVE CLOCK & CIRCADIAN STATUS ────────────────────────────
function updateCircadianClock() {
  const now = new Date();
  const clockEl = document.getElementById('liveClock');
  const badgeEl = document.getElementById('circadianBadge');
  const h = now.getHours();

  if (clockEl) {
    clockEl.textContent = now.toLocaleDateString('en-US', {
      weekday: 'long', month: 'short', day: 'numeric'
    }) + ' · ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
  if (badgeEl) {
    if (h >= 5 && h < 11) badgeEl.textContent = '🌅 Morning Light Window';
    else if (h >= 11 && h < 15) badgeEl.textContent = '☀️ Peak Alertness (Caffeine Cutoff 2 PM)';
    else if (h >= 15 && h < 20) badgeEl.textContent = '🌆 Afternoon / Recovery Prep';
    else if (h >= 20 && h < 23) badgeEl.textContent = '🌙 Wind-Down & Melatonin Rise';
    else badgeEl.textContent = '🛌 Deep Sleep & Repair Window';
  }
}

// ─── TOAST ────────────────────────────────────────────────────
function toast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3500);
}

// ─── ANIMATED SCORE CIRCLE ────────────────────────────────────
function animateScore(selector, score, circumference) {
  const fill = document.querySelector(selector);
  if (!fill) return;
  const offset = circumference - ((score || 0) / 100) * circumference;
  setTimeout(() => { fill.style.strokeDashoffset = offset; }, 100);
}

// ─── UNIFIED DASHBOARD LOAD ───────────────────────────────────
let weeklyChart = null, durationChart = null;

async function refreshAllData() {
  await Promise.all([loadDashboard(), loadHistory()]);
}

async function loadDashboard() {
  try {
    const [analysis, insights] = await Promise.all([
      fetchJson(`${API}/analysis`),
      fetchJson(`${API}/insights`)
    ]);
    setEngineStatus(true);

    const hasLogs = (analysis.totalLogs || 0) > 0;

    document.getElementById('d-score').textContent = hasLogs ? analysis.avgScore : '--';
    document.getElementById('d-dur').textContent = hasLogs ? analysis.avgDuration + 'h' : '--';
    document.getElementById('d-qual').textContent = hasLogs ? analysis.avgQuality : '--';
    document.getElementById('d-recovery').textContent = hasLogs ? analysis.avgRecovery : '--';
    document.getElementById('d-total').textContent = analysis.totalLogs || 0;

    document.getElementById('m-score').textContent = hasLogs ? analysis.avgScore : '--';
    document.getElementById('m-dur').textContent = hasLogs ? analysis.avgDuration + 'h' : '--h';
    document.getElementById('m-rec').textContent = hasLogs ? analysis.avgRecovery + '%' : '--%';
    document.getElementById('m-mood').textContent = hasLogs ? analysis.avgMood : '--';
    document.getElementById('m-debt').textContent = hasLogs ? (analysis.cumulativeDebt7d ?? 0) + 'h' : '--h';
    document.getElementById('m-consistency').textContent = hasLogs ? (analysis.avgConsistency ?? 0) + '%' : '--%';
    document.getElementById('sb-logs').textContent = analysis.totalLogs || 0;

    animateScore('.score-fill', hasLogs ? (analysis.avgScore || 0) : 0, 408);

    if (hasLogs) {
      updateStageBar(analysis.avgDuration, analysis.avgQuality);
    } else {
      resetStageBar();
    }

    if (analysis.weekly && analysis.weekly.length) {
      renderWeeklyChart(analysis.weekly);
      renderDurationChart(analysis.weekly);
    } else {
      if (weeklyChart) { weeklyChart.destroy(); weeklyChart = null; }
      if (durationChart) { durationChart.destroy(); durationChart = null; }
    }

    renderInsightCards(insights);
  } catch (e) {
    setEngineStatus(false);
    console.error('Dashboard load error:', e);
  }
}

function resetStageBar() {
  const defaults = { deep: '20%', rem: '22%', light: '50%', awake: '8%' };
  Object.entries(defaults).forEach(([seg, width]) => {
    const el = document.getElementById('seg-' + seg);
    if (el) { el.style.width = width; el.removeAttribute('title'); }
    const txt = document.getElementById('st-' + seg);
    if (txt) txt.textContent = '';
  });
}

function updateStageBar(duration, quality) {
  if (!duration || duration <= 0) { resetStageBar(); return; }
  const deep = parseFloat((duration * (0.15 + (quality / 10) * 0.05)).toFixed(1));
  const rem = parseFloat((duration * 0.22).toFixed(1));
  const light = parseFloat((duration * 0.50).toFixed(1));
  const awake = parseFloat(Math.max(0, duration - deep - rem - light).toFixed(1));
  const total = deep + rem + light + awake;
  if (!total || total <= 0) { resetStageBar(); return; }

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) { el.style.width = ((val / total) * 100) + '%'; el.title = `${val}h`; }
  };
  set('seg-deep', deep); set('seg-rem', rem); set('seg-light', light); set('seg-awake', awake);

  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val > 0 ? val + 'h' : ''; };
  setText('st-deep', deep); setText('st-rem', rem); setText('st-light', light); setText('st-awake', awake);
}

function renderWeeklyChart(weekly) {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('weeklyChart');
  if (!ctx) return;
  if (weeklyChart) weeklyChart.destroy();
  const labels = weekly.map(w => new Date(w.date).toLocaleDateString('en', { weekday: 'short', month: 'numeric', day: 'numeric' }));
  weeklyChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Sleep Score',
        data: weekly.map(w => w.score),
        borderColor: '#00e5ff',
        backgroundColor: 'rgba(0,229,255,0.08)',
        fill: true, tension: 0.4, pointBackgroundColor: '#00e5ff',
        pointBorderColor: '#00e5ff', pointRadius: 5, pointHoverRadius: 8,
        borderWidth: 2
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 11 } } },
        y: { min: 0, max: 100, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 11 } } }
      },
      animation: { duration: 800, easing: 'easeOutQuart' }
    }
  });
}

function renderDurationChart(weekly) {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('durationChart');
  if (!ctx) return;
  if (durationChart) durationChart.destroy();
  const labels = weekly.map(w => new Date(w.date).toLocaleDateString('en', { weekday: 'short' }));
  durationChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Duration (h)',
        data: weekly.map(w => w.duration),
        backgroundColor: weekly.map(w => w.duration >= 7 ? 'rgba(16,185,129,0.75)' : w.duration >= 6 ? 'rgba(245,158,11,0.75)' : 'rgba(239,68,68,0.75)'),
        borderRadius: 8, borderSkipped: false,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 11 } } },
        y: { min: 0, max: 12, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 11 } } }
      },
      animation: { duration: 700 }
    }
  });
}

function renderInsightCards(insights) {
  const el = document.getElementById('insightCards');
  if (!el) return;
  if (!Array.isArray(insights) || !insights.length) {
    el.innerHTML = '<div class="insight-card"><div class="i-icon">💡</div><div class="i-text">Log your first sleep to get personalized AI insights.</div></div>';
    return;
  }
  el.innerHTML = insights.map(i => `
    <div class="insight-card ${escapeHtml(i.type || '')}">
      <div class="i-icon">${escapeHtml(i.icon || '💡')}</div>
      <div class="i-text">${escapeHtml(i.text)}</div>
    </div>`).join('');
}

// ─── LOG SLEEP ────────────────────────────────────────────────
function toggleFactor(btn, text) {
  const el = document.getElementById('notes');
  if (!el) return;
  const isActive = btn.classList.toggle('active');
  const parts = el.value.split(',').map(s => s.trim()).filter(Boolean);
  const existsIdx = parts.findIndex(p => p.toLowerCase() === text.toLowerCase());
  if (isActive && existsIdx === -1) {
    parts.push(text);
  } else if (!isActive && existsIdx !== -1) {
    parts.splice(existsIdx, 1);
  }
  el.value = parts.join(', ');
}

async function logSleep() {
  const btn = document.getElementById('logBtn');
  const data = {
    bedtime: document.getElementById('bedtime').value,
    wakeTime: document.getElementById('wakeTime').value,
    quality: parseInt(document.getElementById('quality').value, 10),
    mood: parseInt(document.getElementById('mood').value, 10),
    notes: document.getElementById('notes').value
  };

  if (!data.bedtime || !data.wakeTime) { toast('Please fill in bedtime and wake time.', 'error'); return; }

  btn.textContent = 'Analyzing...'; btn.classList.add('loading');
  try {
    const log = await fetchJson(`${API}/sleep`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (log && log.analysis) showResult(log.analysis);
    await refreshAllData();
    toast('✅ Sleep logged and analyzed!');
    document.getElementById('notes').value = '';
    document.querySelectorAll('.factor-chip.active').forEach(c => c.classList.remove('active'));
  } catch (e) {
    toast(e.isHttp ? `❌ ${e.message}` : '❌ Cannot reach SleepAI Pro engine.', 'error');
  } finally {
    btn.textContent = '⚡ Analyze My Sleep & Health Impact'; btn.classList.remove('loading');
  }
}

function showResult(a) {
  const panel = document.getElementById('resultPanel');
  panel.classList.add('show');

  document.getElementById('r-num').textContent = a.score;
  document.getElementById('r-stage').textContent = (a.stage || '--') + ' Sleep Quality';
  document.getElementById('r-details').textContent = `${a.duration}h slept · ${a.sleepDebt}h sleep debt · Recovery ${a.recoveryScore}% · Consistency ${a.consistencyScore ?? a.score}%`;

  const ins = document.getElementById('r-insights');
  ins.innerHTML = (a.insights || []).map(i => `<li>${escapeHtml(i)}</li>`).join('');

  const recs = document.getElementById('r-recs');
  const recList = a.recommendations || [];
  recs.innerHTML = recList.length
    ? recList.map(r => `<span class="rec-pill">💡 ${escapeHtml(r)}</span>`).join('')
    : '<span class="rec-pill">🌟 Great sleep! Keep it up.</span>';

  updateResultStage(a);

  const fill = document.querySelector('.r-fill');
  if (fill) setTimeout(() => { fill.style.strokeDashoffset = 264 - ((a.score || 0) / 100) * 264; }, 100);

  const viewport = document.getElementById('dashboardViewport');
  if (viewport) {
    const vpRect = viewport.getBoundingClientRect();
    const pRect = panel.getBoundingClientRect();
    if (pRect.bottom > vpRect.bottom) {
      viewport.scrollTop += pRect.bottom - vpRect.bottom + 24;
    }
  }
}

function updateResultStage(a) {
  const total = (a.deepSleep || 0) + (a.remSleep || 0) + (a.lightSleep || 0) + (a.awake || 0);
  if (!total || total <= 0) return;
  ['deep', 'rem', 'light', 'awake'].forEach(s => {
    const hours = s === 'rem' ? a.remSleep : s === 'light' ? a.lightSleep : s === 'awake' ? a.awake : a.deepSleep;
    const el = document.getElementById('rs-' + s);
    if (el) { el.style.width = (((hours || 0) / total) * 100) + '%'; el.title = `${hours || 0}h`; }
  });
}

// ─── 90-MINUTE SLEEP CYCLE PLANNER ────────────────────────────
let cycleMode = 'wake';

function setCycleMode(mode) {
  cycleMode = mode;
  document.getElementById('modeWakeBtn').classList.toggle('active', mode === 'wake');
  document.getElementById('modeSleepBtn').classList.toggle('active', mode === 'sleep');
  const timeInput = document.getElementById('cycleTime');
  if (timeInput) timeInput.value = mode === 'wake' ? '07:00' : '23:00';
  calculateCycles();
}

function formatTime12(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function formatTime24(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function applyCycleTimes(bed24, wake24) {
  const bedEl = document.getElementById('bedtime');
  const wakeEl = document.getElementById('wakeTime');
  if (bedEl) bedEl.value = bed24;
  if (wakeEl) wakeEl.value = wake24;
  toast(`Applied ${bed24} → ${wake24} to Sleep Logger`);
}

function calculateCycles() {
  const input = document.getElementById('cycleTime');
  const container = document.getElementById('cycleResults');
  if (!input || !container || !input.value) return;

  const [hh, mm] = input.value.split(':').map(Number);
  const baseMins = hh * 60 + mm;
  const onsetLatency = 15;
  const cycles = [6, 5, 4, 3];

  container.innerHTML = cycles.map(c => {
    const sleepMins = c * 90;
    const hours = (sleepMins / 60).toFixed(1).replace('.0', '');
    const targetMins = cycleMode === 'wake'
      ? baseMins - sleepMins - onsetLatency
      : baseMins + onsetLatency + sleepMins;
    const bed24 = cycleMode === 'wake' ? formatTime24(targetMins) : formatTime24(baseMins);
    const wake24 = cycleMode === 'wake' ? formatTime24(baseMins) : formatTime24(targetMins);
    const cls = (c === 5 || c === 6) ? 'optimal' : c === 4 ? 'good' : '';
    const label = c === 6 ? 'Full Recovery (Optimal)' : c === 5 ? 'Recommended (Optimal)' : c === 4 ? 'Minimum Viable' : 'Short Rest';
    const prefix = cycleMode === 'wake' ? 'Bedtime' : 'Wake at';

    return `<button type="button" class="cycle-card ${cls}" onclick="applyCycleTimes('${bed24}', '${wake24}')" title="Click to apply to Sleep Logger">
      <div class="cycle-time-big">${formatTime12(targetMins)}</div>
      <div class="cycle-meta">${prefix} · ${c} cycles (${hours}h sleep)</div>
      <span class="cycle-tag">${label} · Click to apply</span>
    </button>`;
  }).join('');
}

// ─── HISTORY ──────────────────────────────────────────────────
let allLogs = [];
let historyFilter = 'all';
let histScoreChart = null, histMoodChart = null;

function getFilteredLogs() {
  if (historyFilter === 'week') return allLogs.filter(l => new Date(l.createdAt) > new Date(Date.now() - 7 * 86400000));
  if (historyFilter === 'month') return allLogs.filter(l => new Date(l.createdAt) > new Date(Date.now() - 30 * 86400000));
  return allLogs;
}

async function loadHistory() {
  const el = document.getElementById('logsList');
  if (!el) return;
  try {
    const logs = await fetchJson(`${API}/history`);
    allLogs = Array.isArray(logs) ? logs : [];
    renderLogs(getFilteredLogs());
    if (allLogs.length) {
      renderHistoryCharts(allLogs.slice(0, 14).reverse());
    } else {
      if (histScoreChart) { histScoreChart.destroy(); histScoreChart = null; }
      if (histMoodChart) { histMoodChart.destroy(); histMoodChart = null; }
    }
  } catch (e) {
    el.innerHTML = '<div class="empty-state"><div class="e-icon">⚠️</div><p>Cannot connect to backend.</p></div>';
  }
}

function filterLogs(f, btn) {
  historyFilter = f;
  document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
  const targetBtn = btn || document.querySelector(`.filter-btn[data-filter="${f}"]`);
  if (targetBtn) targetBtn.classList.add('active');
  renderLogs(getFilteredLogs());
}

function renderLogs(logs) {
  const el = document.getElementById('logsList');
  const countEl = document.getElementById('historyCount');
  if (countEl) {
    countEl.textContent = allLogs.length ? `Showing ${logs.length} of ${allLogs.length} session${allLogs.length === 1 ? '' : 's'}` : '';
  }
  if (!logs.length) {
    el.innerHTML = '<div class="empty-state"><div class="e-icon">🌙</div><p>No sleep logs match this filter yet. Log your first session above!</p></div>';
    return;
  }
  el.innerHTML = logs.map(l => {
    const a = l.analysis || {};
    const score = a.score ?? 0;
    const cls = score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'fair' : 'poor';
    const d = new Date(l.createdAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const noteHtml = l.notes ? `<span class="log-notes-line">📝 ${escapeHtml(l.notes)}</span>` : '';
    return `<div class="log-item">
      <div class="log-score-badge ${cls}">
        <div class="ls">${escapeHtml(score)}</div>
        <div class="lg">${escapeHtml(a.stage || '--')}</div>
      </div>
      <div class="log-meta">
        <strong>${escapeHtml(d)}</strong>
        <span>${escapeHtml(l.bedtime)} → ${escapeHtml(l.wakeTime)} · ${escapeHtml(a.duration ?? '--')}h</span>
        ${noteHtml}
      </div>
      <div class="log-chips">
        <span class="log-chip">😴 Quality ${escapeHtml(l.quality)}/10</span>
        <span class="log-chip">😊 Mood ${escapeHtml(l.mood)}/10</span>
        <span class="log-chip">💤 Debt ${escapeHtml(a.sleepDebt ?? 0)}h</span>
        <span class="log-chip">💪 Recovery ${escapeHtml(a.recoveryScore ?? 0)}%</span>
      </div>
      <button class="del-btn" onclick="deleteLog('${escapeHtml(l._id)}')" title="Delete log">✕</button>
    </div>`;
  }).join('');
}

function renderHistoryCharts(logs) {
  if (typeof Chart === 'undefined') return;
  const labels = logs.map(l => new Date(l.createdAt).toLocaleDateString('en', { month: 'numeric', day: 'numeric' }));

  const ctx1 = document.getElementById('histScoreChart');
  if (ctx1) {
    if (histScoreChart) histScoreChart.destroy();
    histScoreChart = new Chart(ctx1, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Score', data: logs.map(l => (l.analysis && l.analysis.score) || 0), borderColor: '#00e5ff', fill: false, tension: 0.4, pointRadius: 4, borderWidth: 2 },
          { label: 'Recovery', data: logs.map(l => (l.analysis && l.analysis.recoveryScore) || 0), borderColor: '#a855f7', fill: false, tension: 0.4, pointRadius: 4, borderWidth: 2, borderDash: [4, 4] }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 }, boxWidth: 12 } } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 10 } } },
          y: { min: 0, max: 100, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 10 } } }
        }
      }
    });
  }

  const ctx2 = document.getElementById('histMoodChart');
  if (ctx2) {
    if (histMoodChart) histMoodChart.destroy();
    histMoodChart = new Chart(ctx2, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Quality', data: logs.map(l => l.quality), backgroundColor: 'rgba(0,229,255,0.6)', borderRadius: 6 },
          { label: 'Mood', data: logs.map(l => l.mood), backgroundColor: 'rgba(168,85,247,0.6)', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 }, boxWidth: 12 } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 10 } } },
          y: { min: 0, max: 10, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', font: { size: 10 } } }
        }
      }
    });
  }
}

async function deleteLog(id) {
  try {
    await fetchJson(`${API}/sleep/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast('Log deleted.');
    await refreshAllData();
  } catch (e) { toast('Error deleting log.', 'error'); }
}

// ─── AI COACH ─────────────────────────────────────────────────
const coachResponses = {
  keywords: {
    'stress': "Stress raises evening cortisol, delaying sleep onset and suppressing deep sleep. Try a 5-minute brain dump journal or 4-7-8 breathing before bed.",
    'caffeine': "Caffeine has a half-life of ~5–6 hours! If you drink coffee at 4 PM, half is still active at 9–10 PM. Cut off caffeine by 2 PM for deeper sleep.",
    'coffee': "Caffeine has a half-life of ~5–6 hours! Cut off coffee by 2 PM so adenosine sleep pressure can build naturally.",
    'waking': "Frequent night wakings often stem from a warm bedroom (>70°F), late alcohol/caffeine, stress, or airway issues. Keep your room at 65–68°F and avoid checking bright phone screens.",
    'wake': "Waking up at the same time daily—even weekends—is the #1 habit for sleep quality and circadian alignment.",
    'deep': "To boost deep slow-wave sleep: get morning sunlight, exercise earlier in the day, keep your room cool (65–68°F), avoid alcohol, and maintain a fixed bedtime.",
    'rem': "Most REM sleep happens in the final 2 hours of sleep. Getting 7–9 hours and avoiding alcohol before bed protects REM for memory and mood.",
    'tired': "Waking up tired despite 7–8h can point to fragmented deep sleep, inconsistent timing, or sleep apnea. Track your quality/notes and consult a doctor if snoring or gasping occurs.",
    'insomnia': "If you're awake in bed for >20 minutes, step out and read in dim light until sleepy so your brain associates bed only with sleep.",
    'melatonin': "Dim indoor lights and avoid screens 1–2 hours before bed to let endogenous melatonin rise naturally, and get 10–15 min of morning sunlight.",
    'bedtime': "A consistent 20–30 minute wind-down routine (dim lights, reading, paced breathing) cues your parasympathetic nervous system.",
    'dream': "Dreams occur primarily in REM sleep. Cutting sleep short at 5–6 hours trims off your longest REM cycles.",
    'snore': "Loud or frequent snoring can fragment sleep and lower oxygen levels. Side sleeping helps, and persistent snoring warrants screening for sleep apnea.",
    'nap': "Keep naps to 10–20 minutes before 3 PM so you boost alertness without draining nighttime sleep pressure.",
    'alcohol': "Even 1–2 drinks suppress REM sleep by up to 24% and cause second-half night awakenings as alcohol metabolizes.",
    'screen': "Blue light from phones/TVs suppresses melatonin and keeps the brain stimulated. Use warm night mode and stop screens 60 minutes before bed.",
    'exercise': "Regular aerobic or resistance exercise boosts deep sleep by ~20%. Finish intense workouts at least 2–3 hours before bedtime."
  },
  defaults: [
    "Consistent sleep and wake times (±30 minutes daily) are the foundation of healthy circadian rhythm and metabolic recovery.",
    "Pair a cool (65–68°F), dark bedroom with a 20-minute screen-free wind-down for faster sleep onset and deeper N3 slow-wave sleep.",
    "Get 10–15 minutes of outdoor morning sunlight soon after waking—it anchors cortisol in the morning and melatonin 14–16 hours later.",
    "You can't fully repay multi-day sleep debt in one weekend binge; prioritize steady 7–9 hour nights."
  ]
};

function getCoachResponse(msg) {
  const lower = msg.toLowerCase();
  for (const [key, resp] of Object.entries(coachResponses.keywords)) {
    if (lower.includes(key)) return resp;
  }
  return coachResponses.defaults[Math.floor(Math.random() * coachResponses.defaults.length)];
}

function appendChatMessage(role, text) {
  const chat = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = text;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function askCoachPrompt(promptText) {
  const input = document.getElementById('coachInput');
  if (!input) return;
  input.value = promptText;
  sendCoachMsg();
}

function sendCoachMsg() {
  const input = document.getElementById('coachInput');
  const msg = input.value.trim();
  if (!msg) {
    toast('Type a sleep question first.', 'error');
    input.focus();
    return;
  }

  appendChatMessage('user', msg);
  input.value = '';

  setTimeout(() => {
    const resp = getCoachResponse(msg);
    appendChatMessage('ai', `🤖 ${resp}`);
  }, 450);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement.id === 'coachInput') sendCoachMsg();
});

// ─── SLIDER DISPLAY ───────────────────────────────────────────
document.addEventListener('input', e => {
  if (e.target.id === 'quality') document.getElementById('qval').textContent = e.target.value;
  if (e.target.id === 'mood') document.getElementById('mval').textContent = e.target.value;
});

// ─── BEDTIME BREATHING TEXT ───────────────────────────────────
let breathTimer = null;
let breathPaused = false;
let breathMode = '4-4';

function startBreathingCycle() {
  const el = document.getElementById('breatheLabel');
  const ring = document.getElementById('breatheRing');
  if (breathTimer) clearInterval(breathTimer);
  if (breathPaused) return;
  if (ring) ring.classList.remove('paused');

  if (breathMode === '4-4') {
    let inhale = true;
    if (el) el.textContent = 'Breathe In...';
    breathTimer = setInterval(() => {
      inhale = !inhale;
      const label = document.getElementById('breatheLabel');
      if (label) label.textContent = inhale ? 'Breathe In...' : 'Breathe Out...';
    }, 4000);
  } else {
    const steps = [
      { text: 'Inhale (4s)...', sec: 4 },
      { text: 'Hold (7s)...', sec: 7 },
      { text: 'Exhale (8s)...', sec: 8 }
    ];
    let idx = 0;
    let remaining = steps[0].sec;
    if (el) el.textContent = `${steps[0].text} ${remaining}`;
    breathTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        idx = (idx + 1) % steps.length;
        remaining = steps[idx].sec;
      }
      const label = document.getElementById('breatheLabel');
      if (label) label.textContent = `${steps[idx].text} ${remaining}`;
    }, 1000);
  }
}

function toggleBreathing() {
  breathPaused = !breathPaused;
  const ring = document.getElementById('breatheRing');
  const btn = document.getElementById('breathToggleBtn');
  if (breathPaused) {
    if (breathTimer) clearInterval(breathTimer);
    if (ring) ring.classList.add('paused');
    if (btn) { btn.textContent = '▶ Resume Breathing'; btn.classList.remove('active'); }
  } else {
    if (btn) { btn.textContent = '⏸ Pause Breathing'; btn.classList.add('active'); }
    startBreathingCycle();
  }
}

function toggleBreathingMode() {
  breathMode = breathMode === '4-4' ? '4-7-8' : '4-4';
  const btn = document.getElementById('breathModeBtn');
  if (btn) btn.textContent = breathMode === '4-4' ? 'Mode: 4-4 Calm' : 'Mode: 4-7-8 Relax';
  if (!breathPaused) startBreathingCycle();
}

// ─── INIT ─────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  refreshAllData();
  setupScrollSpy();
  updateCircadianClock();
  setInterval(updateCircadianClock, 30000);
  calculateCycles();
  startBreathingCycle();

  const now = new Date();
  const wake = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  document.getElementById('wakeTime').value = wake;
  document.getElementById('bedtime').value = '23:00';
});

// ─── PWA SERVICE WORKER ───────────────────────────────────────
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
