// Simple frontend logic updated to include BP and sleep
const apiBase = '';
const el = (id) => document.getElementById(id);

let typingStart = null;

function show(elId) {
  document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
  document.querySelectorAll('#dashboard').forEach(c => c.classList.add('hidden'));
  el(elId).classList.remove('hidden');
}

function showDashboard() {
  el('welcome').textContent = `Welcome, ${localStorage.getItem('username') || ''}`;
  el('login-form').classList.add('hidden');
  el('register-form').classList.add('hidden');
  el('dashboard').classList.remove('hidden');
  fetchHistory();
}

document.addEventListener('DOMContentLoaded', () => {
  // toggle forms
  el('show-register').addEventListener('click', (e) => { e.preventDefault(); el('login-form').classList.add('hidden'); el('register-form').classList.remove('hidden'); });
  el('show-login').addEventListener('click', (e) => { e.preventDefault(); el('register-form').classList.add('hidden'); el('login-form').classList.remove('hidden'); });

  // register
  el('btn-register').addEventListener('click', async () => {
    const username = el('reg-username').value.trim();
    const password = el('reg-password').value;
    el('reg-msg').textContent = '';
    if (!username || !password) { el('reg-msg').textContent = 'Enter username & password'; return; }
    try {
      const res = await fetch(`${apiBase}/auth/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) { el('reg-msg').textContent = data.error || 'Register failed'; return; }
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.user.username);
      showDashboard();
    } catch (err) {
      el('reg-msg').textContent = 'Network error';
    }
  });

  // login
  el('btn-login').addEventListener('click', async () => {
    const username = el('login-username').value.trim();
    const password = el('login-password').value;
    el('login-msg').textContent = '';
    if (!username || !password) { el('login-msg').textContent = 'Enter username & password'; return; }
    try {
      const res = await fetch(`${apiBase}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) { el('login-msg').textContent = data.error || 'Login failed'; return; }
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.user.username);
      showDashboard();
    } catch (err) {
      el('login-msg').textContent = 'Network error';
    }
  });

  // logout
  el('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    el('mood-text').value = '';
    el('bp-sys').value = '';
    el('bp-dia').value = '';
    el('sleep-hours').value = '';
    el('response').classList.add('hidden');
    el('history').innerHTML = '';
    // show login form
    el('login-form').classList.remove('hidden');
    el('register-form').classList.add('hidden');
    el('dashboard').classList.add('hidden');
  });

  // typing start tracking
  el('mood-text').addEventListener('keydown', (e) => {
    if (!typingStart) typingStart = Date.now();
  });

  // submit mood
  el('btn-submit').addEventListener('click', async () => {
    const text = el('mood-text').value.trim();
    const bpSys = el('bp-sys').value.trim();
    const bpDia = el('bp-dia').value.trim();
    const sleepVal = el('sleep-hours').value.trim();

    if (!text) return alert('Type something about your mood first.');

    // validate BP and sleep (optional)
    const start = typingStart || Date.now();
    const end = Date.now();
    const words = text.split(/\s+/).filter(Boolean).length;
    let elapsedMinutes = (end - start) / 60000;
    if (elapsedMinutes <= 0) elapsedMinutes = 1/60;
    const wpmLocal = Math.round(words / elapsedMinutes);
    el('wpm-display').textContent = `WPM: ${wpmLocal}`;

    const token = localStorage.getItem('token');
    if (!token) return alert('Not authenticated — please login again.');

    try {
      const body = { text, startTime: start, endTime: end };
      if (bpSys !== '') body.bpSystolic = Number(bpSys);
      if (bpDia !== '') body.bpDiastolic = Number(bpDia);
      if (sleepVal !== '') body.sleepHours = Number(sleepVal);

      const res = await fetch(`${apiBase}/mood`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'Submission failed');

      el('res-mood').textContent = data.mood;
      el('res-score').textContent = data.score;
      el('res-wpm').textContent = data.wpm;
      el('res-bp').textContent = data.bp && data.bp.systolic != null ? `${data.bp.systolic}/${data.bp.diastolic} mmHg` : 'Not provided';
      el('res-bp-status').textContent = data.bp && data.bp.status ? data.bp.status : 'N/A';
      el('res-sleep').textContent = data.sleepHours != null ? String(data.sleepHours) : 'Not provided';
      el('res-sleep-status').textContent = data.sleepStatus || 'N/A';
      el('res-tips').textContent = data.tips;
      el('res-support').textContent = data.support;
      el('response').classList.remove('hidden');
      typingStart = null;
      fetchHistory();
    } catch (err) {
      alert('Network error');
    }
  });

  // if token present, show dashboard
  if (localStorage.getItem('token')) {
    showDashboard();
  } else {
    el('login-form').classList.remove('hidden');
  }
});

async function fetchHistory() {
  const token = localStorage.getItem('token');
  if (!token) return;
  try {
    const res = await fetch(`/mood/history`, { headers: { 'Authorization': 'Bearer ' + token } });
    const data = await res.json();
    if (!res.ok) { console.error(data); return; }
    const ul = el('history');
    ul.innerHTML = '';
    data.entries.forEach(e => {
      const bpText = e.bp && e.bp.systolic != null ? `${e.bp.systolic}/${e.bp.diastolic} mmHg (${e.bp.status})` : 'BP: N/A';
      const sleepText = e.sleepHours != null ? `${e.sleepHours} hrs (${e.sleepStatus})` : 'Sleep: N/A';
      const li = document.createElement('li');
      li.innerHTML = `<strong>${new Date(e.createdAt).toLocaleString()}</strong> — <em>${e.mood}</em> (WPM: ${e.wpm})<br/>${escapeHtml(e.text)}<br/><small>${bpText} · ${sleepText}</small>`;
      ul.appendChild(li);
    });
  } catch (err) {
    console.error('history fetch error', err);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}