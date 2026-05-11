'use strict';

// ─── Constants ────────────────────────────────────────────────────────────────
const CIRCUMFERENCE = 597; // 2 * π * 95

const ACHIEVEMENTS_DEF = [
  { id: 'first',    icon: '🍅', name: 'First Tomato',    desc: 'Complete your first session',        threshold: 1  },
  { id: 'ten',      icon: '🔟', name: 'Getting Started', desc: 'Complete 10 sessions',               threshold: 10 },
  { id: 'fifty',    icon: '🏅', name: 'Bronze Focuser',  desc: 'Complete 50 sessions',               threshold: 50 },
  { id: 'hundred',  icon: '🥇', name: 'Gold Focuser',    desc: 'Complete 100 sessions',              threshold: 100 },
  { id: 'marathon', icon: '🏃', name: 'Marathon',        desc: 'Complete 8+ sessions in one day',    threshold: 8, type: 'daily' },
  { id: 'week',     icon: '📅', name: 'Week Warrior',    desc: '7-day focus streak',                 threshold: 7, type: 'streak' },
  { id: 'month',    icon: '🌟', name: 'Deep Worker',     desc: '30-day focus streak',                threshold: 30, type: 'streak' },
  { id: 'nightowl', icon: '🦉', name: 'Night Owl',       desc: 'Focus after 22:00',                  threshold: 1, type: 'hour', hours: [22,23,0,1,2,3] },
  { id: 'earlybird',icon: '🐦', name: 'Early Bird',      desc: 'Focus before 07:00',                 threshold: 1, type: 'hour', hours: [5,6] },
];

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  mode: 'focus',       // 'focus' | 'short-break' | 'long-break'
  running: false,
  timeLeft: 0,
  totalTime: 0,
  sessionCount: 0,     // focus sessions completed in this round (resets after long break)

  tasks: [],
  currentTaskId: null,
  formEstimate: 1,

  settings: {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    longBreakInterval: 4,
    autoStartBreak: false,
    autoStartFocus: false,
    alwaysOnTop: false,
    sound: true,
  },

  stats: {
    total: 0,
    today: 0,
    todayDate: null,
    streak: 0,
    lastDate: null,
    totalMinutes: 0,
    weeklyData: {},   // 'YYYY-MM-DD' → count
    achievements: {}, // id → true
    nightOwlDone: false,
    earlyBirdDone: false,
  },
};

let timerHandle = null;
let expectedAt = 0;

// ─── LocalStorage ─────────────────────────────────────────────────────────────
function save() {
  localStorage.setItem('pomo_state', JSON.stringify({
    tasks: state.tasks,
    currentTaskId: state.currentTaskId,
    settings: state.settings,
    stats: state.stats,
  }));
}

function load() {
  try {
    const raw = localStorage.getItem('pomo_state');
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.tasks)         state.tasks         = data.tasks;
    if (data.currentTaskId !== undefined) state.currentTaskId = data.currentTaskId;
    if (data.settings)      Object.assign(state.settings, data.settings);
    if (data.stats)         Object.assign(state.stats, data.stats);
  } catch { /* ignore corrupt data */ }
}

// ─── Timer Engine ─────────────────────────────────────────────────────────────
function durationFor(mode) {
  if (mode === 'focus')       return state.settings.focusDuration * 60;
  if (mode === 'short-break') return state.settings.shortBreakDuration * 60;
  return state.settings.longBreakDuration * 60;
}

function resetTimer(mode) {
  stopTimer();
  state.mode     = mode || state.mode;
  state.timeLeft = durationFor(state.mode);
  state.totalTime = state.timeLeft;
  applyMode();
  renderTimer();
}

function startTimer() {
  if (state.running) return;
  state.running = true;
  expectedAt = Date.now() + 1000;
  timerHandle = setTimeout(tick, 1000);
  el('btn-start-pause').textContent = 'Pause';
  el('ring-wrap') && el('ring-wrap').classList.add('running');
}

function pauseTimer() {
  if (!state.running) return;
  state.running = false;
  clearTimeout(timerHandle);
  timerHandle = null;
  el('btn-start-pause').textContent = 'Resume';
}

function stopTimer() {
  state.running = false;
  clearTimeout(timerHandle);
  timerHandle = null;
}

function tick() {
  const drift = Date.now() - expectedAt;
  state.timeLeft = Math.max(0, state.timeLeft - 1);
  renderTimer();

  if (state.timeLeft === 0) {
    onPhaseComplete();
    return;
  }
  expectedAt += 1000;
  timerHandle = setTimeout(tick, Math.max(0, 1000 - drift));
}

function onPhaseComplete() {
  stopTimer();
  playBell();

  if (state.mode === 'focus') {
    recordSession();
    state.sessionCount++;
    const isLongBreak = state.sessionCount >= state.settings.longBreakInterval;
    const nextMode = isLongBreak ? 'long-break' : 'short-break';

    if (isLongBreak) {
      state.sessionCount = 0;
      notify('🎉 Great job! Take a long break!', `You completed ${state.settings.longBreakInterval} sessions in a row.`);
    } else {
      notify('☕ Time to take a break!', 'Focus session done. Rest for a bit.');
    }

    resetTimer(nextMode);
    if (state.settings.autoStartBreak) startTimer();
  } else {
    const msg = state.mode === 'long-break'
      ? '💪 Back to work! Long break is over.'
      : '🔔 Break over! Time to focus.';
    notify('Back to work!', msg);
    resetTimer('focus');
    if (state.settings.autoStartFocus) startTimer();
  }
}

function skipPhase() {
  stopTimer();
  if (state.mode === 'focus') {
    state.sessionCount++;
    const isLong = state.sessionCount >= state.settings.longBreakInterval;
    if (isLong) state.sessionCount = 0;
    resetTimer(isLong ? 'long-break' : 'short-break');
  } else {
    resetTimer('focus');
  }
}

// ─── Session Recording ────────────────────────────────────────────────────────
function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function recordSession() {
  const today = todayKey();

  // Update streak
  if (state.stats.lastDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = yesterday.toISOString().slice(0, 10);
    if (state.stats.lastDate === yKey) {
      state.stats.streak++;
    } else if (state.stats.lastDate !== today) {
      state.stats.streak = 1;
    }
    state.stats.lastDate = today;
  }

  // Daily reset
  if (state.stats.todayDate !== today) {
    state.stats.today = 0;
    state.stats.todayDate = today;
  }

  state.stats.total++;
  state.stats.today++;
  state.stats.totalMinutes += state.settings.focusDuration;
  state.stats.weeklyData[today] = (state.stats.weeklyData[today] || 0) + 1;

  // Increment current task
  if (state.currentTaskId) {
    const task = state.tasks.find(t => t.id === state.currentTaskId);
    if (task && !task.completed) {
      task.done = (task.done || 0) + 1;
      if (task.done >= task.estimate) task.completed = true;
    }
  }

  checkAchievements();
  save();
  renderMiniStats();
  renderStatsTab();
  renderTasks();
}

// ─── Achievements ─────────────────────────────────────────────────────────────
function checkAchievements() {
  const { total, today, streak } = state.stats;
  const hour = new Date().getHours();
  const ach = state.stats.achievements;
  let changed = false;

  function unlock(id) {
    if (!ach[id]) { ach[id] = true; changed = true; }
  }

  ACHIEVEMENTS_DEF.forEach(a => {
    if (a.type === 'streak') { if (streak >= a.threshold) unlock(a.id); }
    else if (a.type === 'daily') { if (today >= a.threshold) unlock(a.id); }
    else if (a.type === 'hour') { if (a.hours.includes(hour)) unlock(a.id); }
    else { if (total >= a.threshold) unlock(a.id); }
  });

  if (changed) save();
}

// ─── Rendering: Timer ─────────────────────────────────────────────────────────
function applyMode() {
  document.body.className = `mode-${state.mode}`;
  const labels = { focus: 'FOCUS', 'short-break': 'BREAK', 'long-break': 'LONG BREAK' };
  const subs   = { focus: 'Focus Time', 'short-break': 'Short Break', 'long-break': 'Long Break' };
  el('mode-badge').textContent = labels[state.mode];
  el('timer-sub').textContent  = subs[state.mode];
}

function renderTimer() {
  const m = Math.floor(state.timeLeft / 60);
  const s = state.timeLeft % 60;
  const display = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  el('timer-digits').textContent = display;

  const progress = state.totalTime > 0 ? state.timeLeft / state.totalTime : 1;
  el('ring-fill').style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  const roundNum = Math.floor(state.stats.total / state.settings.longBreakInterval) + 1;
  el('round-label').textContent = `Round ${roundNum}`;

  renderDots();
  updateTray(display);
}

function renderDots() {
  const dots = document.querySelectorAll('.dot');
  const interval = state.settings.longBreakInterval;
  dots.forEach((dot, i) => {
    dot.className = 'dot';
    if (i < state.sessionCount) dot.classList.add('done');
    else if (i === state.sessionCount && state.mode === 'focus') dot.classList.add('filled');
  });
  // show/hide extra dots if interval != 4
  dots.forEach((dot, i) => {
    dot.style.display = i < interval ? '' : 'none';
  });
}

function renderMiniStats() {
  const today = todayKey();
  if (state.stats.todayDate !== today && state.stats.today > 0) {
    // Render what we have
  }
  el('mini-today').textContent   = state.stats.today;
  el('mini-minutes').textContent = state.stats.totalMinutes >= 60
    ? `${Math.floor(state.stats.totalMinutes / 60)}h${state.stats.totalMinutes % 60}m`
    : `${state.stats.totalMinutes}m`;
  el('mini-streak').textContent  = `${state.stats.streak}🔥`;

  el('mini-today').textContent = state.stats.today;
}

function renderCurrentTask() {
  const task = state.tasks.find(t => t.id === state.currentTaskId);
  el('current-task-name').textContent = task ? task.name : '— no task selected —';
}

// ─── Rendering: Tasks ─────────────────────────────────────────────────────────
function renderTasks() {
  const list = el('task-list');
  const empty = el('tasks-empty');
  const active = state.tasks.filter(t => !t.completed);
  const done   = state.tasks.filter(t => t.completed);
  const ordered = [...active, ...done];

  if (ordered.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';

  list.innerHTML = ordered.map(task => {
    const selected = task.id === state.currentTaskId;
    const progress = `${task.done || 0}/${task.estimate} 🍅`;
    const pClass   = `task-priority-badge priority-${task.priority}`;
    const pLabel   = task.priority !== 'normal' ? `<span class="${pClass}">${task.priority}</span>` : '';
    const checkCls = task.completed ? 'task-check done' : 'task-check';

    return `
      <div class="task-item ${selected ? 'selected' : ''} ${task.completed ? 'completed' : ''}"
           data-id="${task.id}">
        <div class="${checkCls}" data-action="complete" data-id="${task.id}"></div>
        <div class="task-body">
          <div class="task-name">${escHtml(task.name)}</div>
          <div class="task-meta">
            <span class="task-progress">${progress}</span>
            ${pLabel}
          </div>
        </div>
        <button class="task-delete" data-action="delete" data-id="${task.id}" title="Delete">✕</button>
      </div>`;
  }).join('');

  renderCurrentTask();
}

// ─── Rendering: Stats ─────────────────────────────────────────────────────────
function renderStatsTab() {
  const hours = Math.floor(state.stats.totalMinutes / 60);
  const mins  = state.stats.totalMinutes % 60;
  const hStr  = hours > 0 ? `${hours}h${mins > 0 ? mins + 'm' : ''}` : `${mins}m`;

  el('s-today').textContent  = state.stats.today;
  el('s-total').textContent  = state.stats.total;
  el('s-streak').textContent = state.stats.streak;
  el('s-hours').textContent  = hStr || '0m';

  renderWeekChart();
  renderAchievements();
}

function renderWeekChart() {
  const days   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const today  = new Date();
  const todayKey_ = todayKey();
  const cols   = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key   = d.toISOString().slice(0, 10);
    const count = state.stats.weeklyData[key] || 0;
    const dayLabel = days[d.getDay()];
    cols.push({ key, count, dayLabel, isToday: key === todayKey_ });
  }

  const max = Math.max(...cols.map(c => c.count), 1);

  el('week-chart').innerHTML = cols.map(c => {
    const pct = Math.round((c.count / max) * 100);
    const barH = Math.max(pct, c.count > 0 ? 10 : 3);
    const barCls = c.isToday ? 'chart-bar today' : (c.count > 0 ? 'chart-bar has-data' : 'chart-bar');
    return `
      <div class="chart-col">
        <div class="chart-num">${c.count || ''}</div>
        <div class="chart-bar-wrap">
          <div class="${barCls}" style="height:${barH}%"></div>
        </div>
        <div class="chart-day">${c.dayLabel}</div>
      </div>`;
  }).join('');
}

function renderAchievements() {
  el('achievements').innerHTML = ACHIEVEMENTS_DEF.map(a => {
    const unlocked = !!state.stats.achievements[a.id];
    return `
      <div class="achievement-item ${unlocked ? 'unlocked' : ''}">
        <div class="achievement-icon">${a.icon}</div>
        <div class="achievement-body">
          <div class="achievement-name">${a.name}</div>
          <div class="achievement-desc">${a.desc}</div>
        </div>
        ${unlocked ? '<span class="achievement-badge">UNLOCKED</span>' : ''}
      </div>`;
  }).join('');
}

// ─── Settings ─────────────────────────────────────────────────────────────────
function loadSettingsUI() {
  el('s-focus').value    = state.settings.focusDuration;
  el('s-short').value    = state.settings.shortBreakDuration;
  el('s-long').value     = state.settings.longBreakDuration;
  el('s-interval').value = state.settings.longBreakInterval;
  el('s-auto-break').checked  = state.settings.autoStartBreak;
  el('s-auto-focus').checked  = state.settings.autoStartFocus;
  el('s-always-top').checked  = state.settings.alwaysOnTop;
  el('s-sound').checked       = state.settings.sound;
}

function saveSettings() {
  const s = state.settings;
  s.focusDuration        = clamp(parseInt(el('s-focus').value) || 25, 1, 90);
  s.shortBreakDuration   = clamp(parseInt(el('s-short').value) || 5, 1, 30);
  s.longBreakDuration    = clamp(parseInt(el('s-long').value) || 15, 5, 60);
  s.longBreakInterval    = clamp(parseInt(el('s-interval').value) || 4, 2, 10);
  s.autoStartBreak       = el('s-auto-break').checked;
  s.autoStartFocus       = el('s-auto-focus').checked;
  s.alwaysOnTop          = el('s-always-top').checked;
  s.sound                = el('s-sound').checked;

  if (window.electronAPI) {
    window.electronAPI.setAlwaysOnTop(s.alwaysOnTop);
  }

  stopTimer();
  resetTimer(state.mode);
  save();
  loadSettingsUI();
  flashMsg('Settings saved!');
}

// ─── Sound ────────────────────────────────────────────────────────────────────
function playBell() {
  if (!state.settings.sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;

    [[523.25, t, 0.8], [659.25, t + 0.18, 0.7], [783.99, t + 0.36, 1.0]]
      .forEach(([freq, start, dur]) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.25, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.start(start);
        osc.stop(start + dur);
      });
  } catch { /* audio not available */ }
}

// ─── Notifications ────────────────────────────────────────────────────────────
function notify(title, body) {
  if (window.electronAPI) {
    window.electronAPI.notify(title, body);
  } else if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

function updateTray(timeDisplay) {
  if (!window.electronAPI) return;
  const modeEmoji = { focus: '🍅', 'short-break': '☕', 'long-break': '🛋️' };
  const emoji = modeEmoji[state.mode] || '🍅';
  window.electronAPI.updateTray(
    `${emoji} ${timeDisplay}`,
    `Pomodoro — ${state.mode} — ${timeDisplay}`
  );
}

// ─── Task Form ────────────────────────────────────────────────────────────────
function showTaskForm() {
  state.formEstimate = 1;
  el('task-name-input').value    = '';
  el('pomo-estimate').textContent = 1;
  el('task-priority').value      = 'normal';
  el('task-form').style.display  = 'flex';
  el('task-name-input').focus();
}

function hideTaskForm() {
  el('task-form').style.display = 'none';
}

function saveTask() {
  const name = el('task-name-input').value.trim();
  if (!name) { el('task-name-input').focus(); return; }
  const task = {
    id:        Date.now().toString(),
    name,
    estimate:  state.formEstimate,
    priority:  el('task-priority').value,
    done:      0,
    completed: false,
    createdAt: Date.now(),
  };
  state.tasks.unshift(task);
  hideTaskForm();
  save();
  renderTasks();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  if (state.currentTaskId === id) state.currentTaskId = null;
  save();
  renderTasks();
  renderCurrentTask();
}

function completeTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  save();
  renderTasks();
}

function selectTask(id) {
  state.currentTaskId = id === state.currentTaskId ? null : id;
  save();
  renderTasks();
  renderCurrentTask();
}

// ─── Tab Navigation ───────────────────────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === name);
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `tab-${name}`);
  });
  if (name === 'stats') renderStatsTab();
}

// ─── Utilities ────────────────────────────────────────────────────────────────
function el(id) { return document.getElementById(id); }
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function flashMsg(msg) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    Object.assign(toast.style, {
      position: 'fixed', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
      background: '#333', color: '#fff', padding: '8px 18px', borderRadius: '20px',
      fontSize: '13px', fontWeight: '600', zIndex: '9999', pointerEvents: 'none',
      transition: 'opacity .3s',
    });
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toast.style.opacity = '0'; }, 2000);
}

// ─── Event Listeners ──────────────────────────────────────────────────────────
function bindEvents() {
  // Titlebar
  el('btn-minimize').addEventListener('click', () => {
    if (window.electronAPI) window.electronAPI.minimizeWindow();
  });
  el('btn-close').addEventListener('click', () => {
    if (window.electronAPI) window.electronAPI.minimizeWindow();
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Timer controls
  el('btn-start-pause').addEventListener('click', () => {
    if (state.running) pauseTimer(); else startTimer();
  });

  el('btn-reset').addEventListener('click', () => {
    stopTimer();
    resetTimer(state.mode);
    el('btn-start-pause').textContent = 'Start';
  });

  el('btn-skip').addEventListener('click', () => {
    skipPhase();
    el('btn-start-pause').textContent = 'Start';
  });

  // Task form
  el('btn-add-task').addEventListener('click', showTaskForm);
  el('btn-cancel-task').addEventListener('click', hideTaskForm);
  el('btn-save-task').addEventListener('click', saveTask);

  el('task-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveTask();
    if (e.key === 'Escape') hideTaskForm();
  });

  el('pomo-inc').addEventListener('click', () => {
    state.formEstimate = Math.min(20, state.formEstimate + 1);
    el('pomo-estimate').textContent = state.formEstimate;
  });

  el('pomo-dec').addEventListener('click', () => {
    state.formEstimate = Math.max(1, state.formEstimate - 1);
    el('pomo-estimate').textContent = state.formEstimate;
  });

  // Task list (delegated)
  el('task-list').addEventListener('click', e => {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) {
      const item = e.target.closest('.task-item');
      if (item) selectTask(item.dataset.id);
      return;
    }
    e.stopPropagation();
    const { action, id } = actionEl.dataset;
    if (action === 'delete')   deleteTask(id);
    if (action === 'complete') completeTask(id);
  });

  // Settings
  el('btn-save-settings').addEventListener('click', saveSettings);

  el('btn-reset-data').addEventListener('click', () => {
    if (!confirm('Reset all statistics and achievements? Tasks will be kept.')) return;
    state.stats = {
      total: 0, today: 0, todayDate: null,
      streak: 0, lastDate: null, totalMinutes: 0,
      weeklyData: {}, achievements: {},
    };
    save();
    renderMiniStats();
    renderStatsTab();
    flashMsg('Data reset.');
  });

  // Tray actions (from main process)
  if (window.electronAPI) {
    window.electronAPI.onTrayAction(action => {
      if (action === 'toggle') {
        if (state.running) pauseTimer(); else startTimer();
      }
      if (action === 'reset') {
        stopTimer();
        resetTimer(state.mode);
        el('btn-start-pause').textContent = 'Start';
      }
    });
  }

  // Request notification permission in browser context
  if (!window.electronAPI && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  load();
  loadSettingsUI();
  resetTimer('focus');

  // Ensure today's stats are fresh
  const today = todayKey();
  if (state.stats.todayDate !== today) {
    state.stats.today = 0;
    state.stats.todayDate = today;
  }

  renderTasks();
  renderMiniStats();
  renderCurrentTask();
  bindEvents();

  if (window.electronAPI && state.settings.alwaysOnTop) {
    window.electronAPI.setAlwaysOnTop(true);
  }
}

document.addEventListener('DOMContentLoaded', init);
