(function () {
  'use strict';

  // ==========================================================================
  // 1. Supabase Configuration (Replace with your Project URL & Publishable/Anon Key)
  // ==========================================================================
  const SUPABASE_URL = 'https://djykerrgrbjsazheqyee.supabase.co';
  const SUPABASE_ANON_KEY = 'https://djykerrgrbjsazheqyee.supabase.co/rest/v1/';

  const SYNC_KEY_STORAGE = 'musashi_personal_sync_key';
  const ROUTINE_KEY = 'daily_task_tracker_routine_v2';
  const THEME_KEY = 'daily_task_tracker_theme';
  const SOUND_KEY = 'daily_task_tracker_sound';
  const CACHE_PREFIX = 'musashi_no_login_cache_';

  const XP_PER_TASK = 25;
  const XP_PER_LEVEL = 100;

  const RANKS = [
    { minLevel: 1, title: 'E-RANK' },
    { minLevel: 3, title: 'D-RANK' },
    { minLevel: 6, title: 'C-RANK' },
    { minLevel: 10, title: 'B-RANK' },
    { minLevel: 15, title: 'A-RANK' },
    { minLevel: 25, title: 'S-RANK MONARCH' }
  ];

  const QUOTES = [
    '"The way of the sword is the way of life. Master today."',
    '"Do nothing which is of no use." — Miyamoto Musashi',
    '"Today is victory over yourself of yesterday." — Miyamoto Musashi',
    '"Discipline is choosing between what you want now and what you want most."',
    '"Small daily improvements over time lead to stunning results."'
  ];

  function getLocalDateString(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const todayStr = getLocalDateString();

  const supabaseClient =
    window.supabase &&
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.startsWith('YOUR_')
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      : null;

  let state = {
    syncKey: localStorage.getItem(SYNC_KEY_STORAGE) || 'musashi-personal',
    tasksByDate: {},
    routineTemplate: loadJSON(ROUTINE_KEY, []),
    selectedDate: todayStr,
    filter: 'all',
    activeMobileTab: 'view-quests',
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    sound: localStorage.getItem(SOUND_KEY) !== 'false',
    realtimeChannel: null
  };

  state.tasksByDate = loadJSON(CACHE_PREFIX + state.syncKey, {});

  let focus = {
    title: '',
    seconds: 25 * 60,
    running: false,
    timerId: null
  };

  const $ = (id) => document.getElementById(id);

  // ==========================================================================
  // 2. Storage, Audio & Utility Helpers
  // ==========================================================================
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_PREFIX + state.syncKey, JSON.stringify(state.tasksByDate));
    } catch {}
  }

  function vibrate(ms = 25) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  function playTone(type) {
    if (!state.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;

      if (type === 'complete') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    } catch {}
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  function normalizeRow(row) {
    return {
      id: row.id,
      task_date: row.task_date,
      title: row.title,
      description: row.description || '',
      category: row.category || 'Other',
      status: row.status || 'pending',
      task_time: row.task_time || ''
    };
  }

  function groupRowsByDate(rows) {
    const map = {};
    (rows || []).forEach((r) => {
      const d = r.task_date;
      if (!map[d]) map[d] = [];
      map[d].push(normalizeRow(r));
    });
    return map;
  }

  function getTasks(dateStr) {
    return state.tasksByDate[dateStr] || [];
  }

  function calcStats(tasks) {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const pending = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pending, percent };
  }

  function calcXPAndStreak() {
    let doneAll = 0;
    Object.values(state.tasksByDate).forEach((arr) => {
      doneAll += arr.filter((t) => t.status === 'completed').length;
    });

    const totalXP = doneAll * XP_PER_TASK;
    const level = Math.floor(totalXP / XP_PER_LEVEL) + 1;
    const currXP = totalXP % XP_PER_LEVEL;

    let rank = RANKS[0].title;
    for (const r of RANKS) {
      if (level >= r.minLevel) rank = r.title;
    }

    let streak = 0;
    const d = new Date();
    const todayStats = calcStats(getTasks(todayStr));
    if (todayStats.total === 0 || todayStats.percent < 50) {
      d.setDate(d.getDate() - 1);
    }

    while (true) {
      const s = calcStats(getTasks(getLocalDateString(d)));
      if (s.total > 0 && s.percent >= 50) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }

    return { level, currXP, rank, streak };
  }

  // ==========================================================================
  // 3. Automatic Supabase Cloud Sync (No Login Required)
  // ==========================================================================
  async function syncFromCloud() {
    if (!supabaseClient) {
      $('sync-status-pill').textContent = '💾 LOCAL';
      return;
    }

    $('sync-status-pill').textContent = '☁️ SYNCING';
    const { data, error } = await supabaseClient
      .from('tasks')
      .select('*')
      .eq('sync_key', state.syncKey)
      .order('created_at', { ascending: true });

    if (error) {
      $('sync-status-pill').textContent = '⚠️ OFFLINE';
      return;
    }

    state.tasksByDate = groupRowsByDate(data);
    saveCache();
    $('sync-status-pill').textContent = '☁️ LIVE';
    renderAll();
  }

  function subscribeRealtime() {
    if (state.realtimeChannel && supabaseClient) {
      supabaseClient.removeChannel(state.realtimeChannel);
      state.realtimeChannel = null;
    }
    if (!supabaseClient) return;

    state.realtimeChannel = supabaseClient
      .channel('musashi-live-' + state.syncKey)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `sync_key=eq.${state.syncKey}`
        },
        (payload) => {
          const ev = payload.eventType;
          const newRow = payload.new;
          const oldRow = payload.old;

          if (ev === 'INSERT' && newRow) {
            const d = newRow.task_date;
            if (!state.tasksByDate[d]) state.tasksByDate[d] = [];
            if (!state.tasksByDate[d].some((t) => t.id === newRow.id)) {
              state.tasksByDate[d].push(normalizeRow(newRow));
            }
          } else if (ev === 'UPDATE' && newRow) {
            Object.keys(state.tasksByDate).forEach((d) => {
              state.tasksByDate[d] = state.tasksByDate[d].filter((t) => t.id !== newRow.id);
              if (!state.tasksByDate[d].length) delete state.tasksByDate[d];
            });
            const d = newRow.task_date;
            if (!state.tasksByDate[d]) state.tasksByDate[d] = [];
            state.tasksByDate[d].push(normalizeRow(newRow));
          } else if (ev === 'DELETE' && oldRow) {
            Object.keys(state.tasksByDate).forEach((d) => {
              state.tasksByDate[d] = state.tasksByDate[d].filter((t) => t.id !== oldRow.id);
              if (!state.tasksByDate[d].length) delete state.tasksByDate[d];
            });
          }

          saveCache();
          renderAll();
        }
      )
      .subscribe();
  }

  // ==========================================================================
  // 4. Rendering
  // ==========================================================================
  function renderAll() {
    renderHeader();
    renderTasks();
    renderCalendar();
    renderHistory();
    renderCategories();
  }

  function renderHeader() {
    const { level, currXP, rank, streak } = calcXPAndStreak();
    $('rank-badge').textContent = rank;
    $('streak-badge').textContent = `🔥 ${streak}d`;
    $('player-level').textContent = `LVL ${level}`;
    $('xp-text').textContent = `${currXP} / ${XP_PER_LEVEL} XP`;
    $('xp-bar-fill').style.width = `${(currXP / XP_PER_LEVEL) * 100}%`;

    $('date-picker').value = state.selectedDate;
    const [y, m, day] = state.selectedDate.split('-').map(Number);
    const labelDate = new Date(y, m - 1, day).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
    const tag = state.selectedDate === todayStr ? 'TODAY' : state.selectedDate < todayStr ? 'PAST LOG' : 'UPCOMING';
    $('display-date-sub').textContent = `${labelDate} • ${tag}`;

    const stats = calcStats(getTasks(state.selectedDate));
    $('stat-total').textContent = stats.total;
    $('stat-completed').textContent = stats.completed;
    $('stat-pending').textContent = stats.pending;
    $('stat-percent').textContent = `${stats.percent}%`;
    $('progress-fraction').textContent = `${stats.completed} / ${stats.total} Quests Cleared`;
    $('progress-fill').style.width = `${stats.percent}%`;
  }

  function renderTasks() {
    const listEl = $('task-list');
    const emptyEl = $('empty-state');
    const all = getTasks(state.selectedDate);
    const filtered = all.filter((t) => state.filter === 'all' || t.status === state.filter);

    listEl.innerHTML = '';
    if (filtered.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    filtered.forEach((task) => {
      const card = document.createElement('div');
      card.className = `task-card status-${task.status}`;

      card.innerHTML = `
        <div class="tc-top">
          <div class="tc-badges">
            <span class="tc-cat">${escapeHTML(task.category)}</span>
            ${task.task_time ? `<span class="tc-time">⏰ ${escapeHTML(task.task_time)}</span>` : ''}
          </div>
          <div class="tc-menu-btns">
            <button type="button" class="tc-icon-btn" data-act="focus" data-id="${task.id}" title="25m Focus Timer">⏱️</button>
            <button type="button" class="tc-icon-btn" data-act="edit" data-id="${task.id}" title="Edit Quest">✏️</button>
            <button type="button" class="tc-icon-btn" data-act="delete" data-id="${task.id}" title="Delete Quest">🗑️</button>
          </div>
        </div>
        <div class="tc-title">${escapeHTML(task.title)}</div>
        ${task.description ? `<div class="tc-desc">${escapeHTML(task.description)}</div>` : ''}
        <div class="tc-status-bar">
          <button type="button" class="thumb-status-btn ${task.status === 'completed' ? 'active-tick' : ''}" data-act="status" data-st="completed" data-id="${task.id}">✅ Done</button>
          <button type="button" class="thumb-status-btn ${task.status === 'failed' ? 'active-cross' : ''}" data-act="status" data-st="failed" data-id="${task.id}">❌ Cross</button>
          <button type="button" class="thumb-status-btn ${task.status === 'pending' ? 'active-pending' : ''}" data-act="status" data-st="pending" data-id="${task.id}">⬜ Pending</button>
        </div>
      `;

      let startX = 0;
      card.addEventListener('touchstart', (e) => {
        startX = e.changedTouches[0].clientX;
      }, { passive: true });

      card.addEventListener('touchend', (e) => {
        const diffX = e.changedTouches[0].clientX - startX;
        if (Math.abs(diffX) > 85) {
          setStatus(task.id, diffX > 0 ? 'completed' : 'failed');
        }
      }, { passive: true });

      listEl.appendChild(card);
    });
  }

  function renderCalendar() {
    const y = state.calYear;
    const m = state.calMonth;
    const first = new Date(y, m, 1);
    $('cal-month-label').textContent = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const startDay = first.getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const grid = $('calendar-days');
    grid.innerHTML = '';

    for (let i = 0; i < startDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-day empty';
      grid.appendChild(empty);
    }

    for (let d = 1; d <= totalDays; d++) {
      const dStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const tasks = getTasks(dStr);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day';
      cell.textContent = d;

      if (dStr === state.selectedDate) cell.classList.add('selected-day');

      if (tasks.length > 0) {
        const { percent } = calcStats(tasks);
        const dot = document.createElement('span');
        dot.className = 'cal-dot ' + (percent >= 80 ? 'dot-high' : percent >= 40 ? 'dot-mid' : 'dot-low');
        cell.appendChild(dot);
      }

      cell.addEventListener('click', () => {
        selectDate(dStr);
        switchMobileTab('view-quests');
      });

      grid.appendChild(cell);
    }
  }

  function renderHistory() {
    const list = $('history-list');
    const dates = Object.keys(state.tasksByDate)
      .filter((d) => state.tasksByDate[d].length > 0)
      .sort((a, b) => b.localeCompare(a));

    list.innerHTML = dates.length ? '' : '<p class="helper-text">No logs recorded yet.</p>';

    dates.slice(0, 15).forEach((dStr) => {
      const s = calcStats(state.tasksByDate[dStr]);
      const row = document.createElement('div');
      row.className = 'history-row';
      row.innerHTML = `
        <div>
          <div style="font-weight:600;font-size:0.84rem;">${dStr === todayStr ? 'Today (' + dStr + ')' : dStr}</div>
          <div style="font-size:0.72rem;color:var(--text-secondary);">${s.completed}/${s.total} cleared</div>
        </div>
        <div style="font-family:'Rajdhani',sans-serif;font-weight:700;font-size:1.1rem;color:${s.percent === 100 ? 'var(--green)' : 'var(--crimson)'};">
          ${s.percent}%
        </div>
      `;
      row.addEventListener('click', () => {
        selectDate(dStr);
        switchMobileTab('view-quests');
      });
      list.appendChild(row);
    });
  }

  function renderCategories() {
    const container = $('category-breakdown');
    const tasks = getTasks(state.selectedDate);
    const cats = ['Study', 'Fitness', 'Personal', 'Other'];
    container.innerHTML = tasks.length ? '' : '<p class="helper-text">No tasks logged for this date.</p>';

    cats.forEach((c) => {
      const sub = tasks.filter((t) => t.category === c);
      if (!sub.length) return;
      const done = sub.filter((t) => t.status === 'completed').length;
      const pct = Math.round((done / sub.length) * 100);
      const div = document.createElement('div');
      div.className = 'cat-row';
      div.innerHTML = `
        <div class="cat-head"><span>${c}</span><span>${done}/${sub.length} (${pct}%)</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      `;
      container.appendChild(div);
    });
  }

  // ==========================================================================
  // 5. Task Actions (Cloud + Local Cache)
  // ==========================================================================
  function selectDate(dStr) {
    if (!dStr) return;
    state.selectedDate = dStr;
    const [y, m] = dStr.split('-').map(Number);
    state.calYear = y;
    state.calMonth = m - 1;
    renderAll();
  }

  async function createOrUpdateTask({ editId, title, category, task_time, description }) {
    const dStr = state.selectedDate;
    const list = getTasks(dStr);

    if (list.some((t) => t.title.toLowerCase() === title.toLowerCase() && t.id !== editId)) {
      showToast('Task already exists on this date!');
      return false;
    }

    if (editId) {
      const target = list.find((t) => t.id === editId);
      if (target) {
        target.title = title;
        target.category = category;
        target.task_time = task_time || '';
        target.description = description;
      }
      saveCache();
      renderAll();

      if (supabaseClient) {
        const { error } = await supabaseClient
          .from('tasks')
          .update({
            title,
            category,
            task_time: task_time || null,
            description,
            updated_at: new Date().toISOString()
          })
          .eq('id', editId)
          .eq('sync_key', state.syncKey);
        if (error) showToast('Saved locally (cloud sync failed)');
      }
      showToast('Quest updated');
    } else {
      const tempId = 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      if (!state.tasksByDate[dStr]) state.tasksByDate[dStr] = [];
      state.tasksByDate[dStr].push({
        id: tempId,
        task_date: dStr,
        title,
        category,
        task_time: task_time || '',
        description,
        status: 'pending'
      });
      saveCache();
      renderAll();

      if (supabaseClient) {
        const { data, error } = await supabaseClient
          .from('tasks')
          .insert({
            sync_key: state.syncKey,
            task_date: dStr,
            title,
            category,
            task_time: task_time || null,
            description,
            status: 'pending'
          })
          .select()
          .single();

        if (!error && data) {
          state.tasksByDate[dStr] = state.tasksByDate[dStr].map((t) =>
            t.id === tempId ? normalizeRow(data) : t
          );
          saveCache();
          renderAll();
        } else {
          showToast('Saved locally (check Supabase table)');
        }
      }
      showToast('Quest added');
    }

    vibrate(25);
    playTone('click');
    return true;
  }

  async function setStatus(id, status) {
    const task = getTasks(state.selectedDate).find((t) => t.id === id);
    if (!task) return;

    task.status = status;
    saveCache();
    renderAll();
    vibrate(status === 'completed' ? 35 : 20);
    playTone(status === 'completed' ? 'complete' : 'click');

    if (supabaseClient && !id.startsWith('local_')) {
      const { error } = await supabaseClient
        .from('tasks')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('sync_key', state.syncKey);
      if (error) showToast('Cloud update failed');
    }
  }

  async function deleteTaskById(id) {
    if (!confirm('Delete this quest?')) return;
    const dStr = state.selectedDate;
    state.tasksByDate[dStr] = getTasks(dStr).filter((t) => t.id !== id);
    if (!state.tasksByDate[dStr].length) delete state.tasksByDate[dStr];
    saveCache();
    renderAll();
    showToast('Deleted');

    if (supabaseClient && !id.startsWith('local_')) {
      await supabaseClient.from('tasks').delete().eq('id', id).eq('sync_key', state.syncKey);
    }
  }

  function openDrawer(editTask = null) {
    $('drawer-backdrop').classList.remove('hidden');
    $('task-drawer').classList.remove('hidden');

    if (editTask) {
      $('drawer-heading').textContent = 'EDIT QUEST';
      $('edit-task-id').value = editTask.id;
      $('drawer-title').value = editTask.title;
      $('drawer-category').value = editTask.category;
      $('drawer-time').value = editTask.task_time || '';
      $('drawer-desc').value = editTask.description || '';
      $('drawer-submit-btn').textContent = 'Update Quest';
    } else {
      $('drawer-heading').textContent = 'NEW QUEST';
      $('edit-task-id').value = '';
      $('drawer-task-form').reset();
      $('drawer-submit-btn').textContent = 'Save Quest';
    }
    setTimeout(() => $('drawer-title').focus(), 80);
  }

  function closeDrawer() {
    $('drawer-backdrop').classList.add('hidden');
    $('task-drawer').classList.add('hidden');
  }

  function switchMobileTab(targetId) {
    state.activeMobileTab = targetId;
    document.querySelectorAll('.tab-view').forEach((el) => {
      el.classList.toggle('mobile-hidden', el.id !== targetId);
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.target === targetId);
    });
    vibrate(15);
  }

  function startFocus(title) {
    focus.title = title;
    focus.seconds = 25 * 60;
    focus.running = true;
    $('focus-task-name').textContent = title;
    $('focus-banner').classList.remove('hidden');
    $('focus-toggle-btn').textContent = 'Pause';
    clearInterval(focus.timerId);
    updateClock();
    focus.timerId = setInterval(() => {
      if (!focus.running) return;
      focus.seconds--;
      updateClock();
      if (focus.seconds <= 0) {
        clearInterval(focus.timerId);
        focus.running = false;
        vibrate(120);
        playTone('complete');
        showToast('Focus Session Complete!');
      }
    }, 1000);
  }

  function updateClock() {
    const m = String(Math.floor(focus.seconds / 60)).padStart(2, '0');
    const s = String(focus.seconds % 60).padStart(2, '0');
    $('focus-clock').textContent = `${m}:${s}`;
  }

  // ==========================================================================
  // 6. Routine, Bulk Actions & Event Bindings
  // ==========================================================================
  function saveRoutine() {
    const list = getTasks(state.selectedDate);
    if (!list.length) return showToast('Add tasks first!');
    state.routineTemplate = list.map(({ title, category, task_time, description }) => ({
      title,
      category,
      task_time,
      description
    }));
    localStorage.setItem(ROUTINE_KEY, JSON.stringify(state.routineTemplate));
    playTone('complete');
    showToast('Routine saved!');
  }

  async function loadRoutine() {
    if (!state.routineTemplate.length) return showToast('Save a routine first!');
    const dStr = state.selectedDate;
    const existing = getTasks(dStr);
    const missing = state.routineTemplate.filter(
      (tpl) => !existing.some((t) => t.title.toLowerCase() === tpl.title.toLowerCase())
    );
    if (!missing.length) return showToast('Routine already loaded');

    for (const tpl of missing) {
      await createOrUpdateTask({
        editId: '',
        title: tpl.title,
        category: tpl.category,
        task_time: tpl.task_time || '',
        description: tpl.description || ''
      });
    }
    showToast(`Loaded ${missing.length} routine quests`);
  }

  function bindEvents() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    $('theme-toggle-btn').textContent = savedTheme === 'dark' ? '☀️' : '🌙';
    $('sound-toggle-btn').textContent = state.sound ? '🔊' : '🔇';
    $('sync-key-input').value = state.syncKey;

    $('theme-toggle-btn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(THEME_KEY, next);
      $('theme-toggle-btn').textContent = next === 'dark' ? '☀️' : '🌙';
    });

    $('sound-toggle-btn').addEventListener('click', () => {
      state.sound = !state.sound;
      localStorage.setItem(SOUND_KEY, String(state.sound));
      $('sound-toggle-btn').textContent = state.sound ? '🔊' : '🔇';
      showToast(state.sound ? 'Sound ON' : 'Sound Muted');
    });

    // Date controls
    $('date-picker').addEventListener('change', (e) => selectDate(e.target.value));
    $('prev-day-btn').addEventListener('click', () => {
      const [y, m, d] = state.selectedDate.split('-').map(Number);
      selectDate(getLocalDateString(new Date(y, m - 1, d - 1)));
    });
    $('next-day-btn').addEventListener('click', () => {
      const [y, m, d] = state.selectedDate.split('-').map(Number);
      selectDate(getLocalDateString(new Date(y, m - 1, d + 1)));
    });
    $('today-btn').addEventListener('click', () => selectDate(todayStr));

    // Mobile Tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchMobileTab(btn.dataset.target));
    });

    // Desktop Add Form
    $('desktop-task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = $('df-title').value.trim();
      if (!title) return;
      const ok = await createOrUpdateTask({
        editId: '',
        title,
        category: $('df-category').value,
        task_time: $('df-time').value,
        description: $('df-desc').value.trim()
      });
      if (ok) $('desktop-task-form').reset();
    });

    // Drawer Add/Edit Form
    $('open-drawer-btn').addEventListener('click', () => openDrawer());
    $('close-drawer-btn').addEventListener('click', closeDrawer);
    $('drawer-backdrop').addEventListener('click', closeDrawer);

    $('drawer-task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = $('drawer-title').value.trim();
      if (!title) return;
      const ok = await createOrUpdateTask({
        editId: $('edit-task-id').value,
        title,
        category: $('drawer-category').value,
        task_time: $('drawer-time').value,
        description: $('drawer-desc').value.trim()
      });
      if (ok) closeDrawer();
    });

    // Delegated Task Card Buttons
    $('task-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const id = btn.dataset.id;

      if (act === 'status') {
        await setStatus(id, btn.dataset.st);
      } else if (act === 'edit') {
        const task = getTasks(state.selectedDate).find((t) => t.id === id);
        if (task) openDrawer(task);
      } else if (act === 'delete') {
        await deleteTaskById(id);
      } else if (act === 'focus') {
        const task = getTasks(state.selectedDate).find((t) => t.id === id);
        if (task) startFocus(task.title);
      }
    });

    // Filter Chips
    document.querySelectorAll('.chip[data-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-filter]').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.filter = chip.dataset.filter;
        renderTasks();
      });
    });

    // Routine & Bulk Controls
    $('desktop-save-routine').addEventListener('click', saveRoutine);
    $('mobile-save-routine').addEventListener('click', saveRoutine);
    $('desktop-load-routine').addEventListener('click', loadRoutine);
    $('mobile-load-routine').addEventListener('click', loadRoutine);

    $('reset-status-btn').addEventListener('click', async () => {
      const list = getTasks(state.selectedDate);
      if (!list.length || !confirm('Reset all tasks on this date to Pending?')) return;
      list.forEach((t) => (t.status = 'pending'));
      saveCache();
      renderAll();
      if (supabaseClient) {
        await supabaseClient
          .from('tasks')
          .update({ status: 'pending', updated_at: new Date().toISOString() })
          .eq('sync_key', state.syncKey)
          .eq('task_date', state.selectedDate);
      }
      showToast('Statuses reset');
    });

    $('clear-day-btn').addEventListener('click', async () => {
      const list = getTasks(state.selectedDate);
      if (!list.length || !confirm('Clear all tasks for this date?')) return;
      delete state.tasksByDate[state.selectedDate];
      saveCache();
      renderAll();
      if (supabaseClient) {
        await supabaseClient
          .from('tasks')
          .delete()
          .eq('sync_key', state.syncKey)
          .eq('task_date', state.selectedDate);
      }
      showToast('Day cleared');
    });

    // Sync Key Change & Force Refresh
    $('save-sync-key-btn').addEventListener('click', async () => {
      const newKey = $('sync-key-input').value.trim();
      if (!newKey) return showToast('Enter a valid Sync Key');
      state.syncKey = newKey;
      localStorage.setItem(SYNC_KEY_STORAGE, newKey);
      state.tasksByDate = loadJSON(CACHE_PREFIX + newKey, {});
      renderAll();
      await syncFromCloud();
      subscribeRealtime();
      showToast(`Sync Key set to "${newKey}"`);
    });

    $('force-sync-btn').addEventListener('click', async () => {
      await syncFromCloud();
      showToast('Cloud synced');
    });

    // Focus Timer Controls
    $('focus-toggle-btn').addEventListener('click', () => {
      focus.running = !focus.running;
      $('focus-toggle-btn').textContent = focus.running ? 'Pause' : 'Resume';
    });

    $('focus-reset-btn').addEventListener('click', () => {
      focus.seconds = 25 * 60;
      focus.running = false;
      $('focus-toggle-btn').textContent = 'Start';
      updateClock();
    });

    $('focus-close-btn').addEventListener('click', () => {
      clearInterval(focus.timerId);
      focus.running = false;
      $('focus-banner').classList.add('hidden');
    });

    // Calendar Month Controls
    $('cal-prev-month').addEventListener('click', () => {
      state.calMonth--;
      if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
      renderCalendar();
    });

    $('cal-next-month').addEventListener('click', () => {
      state.calMonth++;
      if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
      renderCalendar();
    });

    // JSON Backup Export & Import
    $('export-json-btn').addEventListener('click', () => {
      const blob = new Blob(
        [JSON.stringify({ tasksByDate: state.tasksByDate, routineTemplate: state.routineTemplate }, null, 2)],
        { type: 'application/json' }
      );
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `musashi-tracker-${todayStr}.json`;
      a.click();
      showToast('Backup downloaded');
    });

    $('import-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          const tasksMap = data.tasksByDate || data;
          const rowsToInsert = [];

          Object.keys(tasksMap).forEach((dKey) => {
            if (/^\d{4}-\d{2}-\d{2}$/.test(dKey) && Array.isArray(tasksMap[dKey])) {
              if (!state.tasksByDate[dKey]) state.tasksByDate[dKey] = [];
              tasksMap[dKey].forEach((t) => {
                if (t && t.title && !state.tasksByDate[dKey].some((ex) => ex.title.toLowerCase() === t.title.toLowerCase())) {
                  const status = ['pending', 'completed', 'failed'].includes(t.status) ? t.status : 'pending';
                  const time = t.task_time || t.time || '';
                  state.tasksByDate[dKey].push({
                    id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    task_date: dKey,
                    title: t.title,
                    description: t.description || '',
                    category: t.category || 'Other',
                    status,
                    task_time: time
                  });
                  rowsToInsert.push({
                    sync_key: state.syncKey,
                    task_date: dKey,
                    title: t.title,
                    description: t.description || '',
                    category: t.category || 'Other',
                    status,
                    task_time: time || null
                  });
                }
              });
            }
          });

          if (Array.isArray(data.routineTemplate)) {
            state.routineTemplate = data.routineTemplate;
            localStorage.setItem(ROUTINE_KEY, JSON.stringify(state.routineTemplate));
          }

          saveCache();
          renderAll();

          if (supabaseClient && rowsToInsert.length) {
            await supabaseClient.from('tasks').insert(rowsToInsert);
            await syncFromCloud();
          }
          showToast('Backup imported!');
        } catch {
          showToast('Invalid JSON file');
        } finally {
          $('import-json-input').value = '';
        }
      };
      reader.readAsText(file);
    });

    // Keyboard shortcut '/' on desktop
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        $('df-title').focus();
      } else if (e.key === 'Escape') {
        closeDrawer();
      }
    });
  }

  async function init() {
    $('motivational-quote').textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    bindEvents();
    switchMobileTab('view-quests');
    renderAll();
    await syncFromCloud();
    subscribeRealtime();
  }

  init();
})();
