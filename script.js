/**
 * PERSONAL DAILY TASK TRACKER V2.0
 * Features: Date-keyed LocalStorage, XP/Rank System, Streak Engine,
 * Focus Pomodoro Timer, Routine Templates, Drag & Drop Reorder, Web Audio SFX
 */

(function () {
  'use strict';

  // ==========================================================================
  // 1. Constants & State
  // ==========================================================================
  const STORAGE_KEY = 'daily_task_tracker_v1';
  const ROUTINE_KEY = 'daily_task_tracker_routine_v2';
  const THEME_KEY = 'daily_task_tracker_theme';
  const SOUND_KEY = 'daily_task_tracker_sound';

  const XP_PER_TASK = 25;
  const XP_PER_LEVEL = 100;

  const RANKS = [
    { minLevel: 1, title: 'E-RANK INITIATE' },
    { minLevel: 3, title: 'D-RANK CHALLENGER' },
    { minLevel: 6, title: 'C-RANK DISCIPLINED' },
    { minLevel: 10, title: 'B-RANK VANGUARD' },
    { minLevel: 15, title: 'A-RANK MASTER' },
    { minLevel: 25, title: 'S-RANK MONARCH' }
  ];

  const MOTIVATIONAL_QUOTES = [
    '"Discipline is choosing between what you want now and what you want most."',
    '"Small daily improvements over time lead to stunning results."',
    '"Focus on the process, not the outcome. Clear one quest at a time."',
    '"You do not rise to the level of your goals; you fall to the level of your systems."',
    '"Consistency beats intensity when intensity fades."'
  ];

  function getLocalDateString(dateObj = new Date()) {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const todayStr = getLocalDateString();

  let appState = {
    tasksByDate: loadJSON(STORAGE_KEY, {}),
    routineTemplate: loadJSON(ROUTINE_KEY, []),
    selectedDate: todayStr,
    currentFilter: 'all',
    searchQuery: '',
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    soundEnabled: localStorage.getItem(SOUND_KEY) !== 'false',
    draggedTaskId: null
  };

  // Focus Timer State
  let focusState = {
    activeTaskTitle: '',
    secondsLeft: 25 * 60,
    isRunning: false,
    intervalId: null
  };

  // ==========================================================================
  // 2. DOM References
  // ==========================================================================
  const dom = {
    rankBadge: document.getElementById('rank-badge'),
    streakBadge: document.getElementById('streak-badge'),
    playerLevel: document.getElementById('player-level'),
    xpText: document.getElementById('xp-text'),
    xpFill: document.getElementById('xp-fill'),

    datePicker: document.getElementById('date-picker'),
    prevDayBtn: document.getElementById('prev-day-btn'),
    nextDayBtn: document.getElementById('next-day-btn'),
    todayBtn: document.getElementById('today-btn'),
    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeIcon: document.getElementById('theme-icon'),
    themeLabel: document.getElementById('theme-label'),
    quoteEl: document.getElementById('motivational-quote'),

    focusBar: document.getElementById('focus-bar'),
    focusTaskName: document.getElementById('focus-task-name'),
    focusTimerDisplay: document.getElementById('focus-timer-display'),
    focusStartPauseBtn: document.getElementById('focus-start-pause-btn'),
    focusResetBtn: document.getElementById('focus-reset-btn'),
    focusCloseBtn: document.getElementById('focus-close-btn'),

    displayDateFull: document.getElementById('display-date-full'),
    dateStatusPill: document.getElementById('date-status-pill'),
    saveRoutineBtn: document.getElementById('save-routine-btn'),
    loadRoutineBtn: document.getElementById('load-routine-btn'),
    statTotal: document.getElementById('stat-total'),
    statCompleted: document.getElementById('stat-completed'),
    statPending: document.getElementById('stat-pending'),
    statPercent: document.getElementById('stat-percent'),
    progressFraction: document.getElementById('progress-fraction'),
    progressFill: document.getElementById('progress-fill'),

    taskForm: document.getElementById('task-form'),
    formHeading: document.getElementById('form-heading'),
    editTaskId: document.getElementById('edit-task-id'),
    taskTitle: document.getElementById('task-title'),
    taskCategory: document.getElementById('task-category'),
    taskPriority: document.getElementById('task-priority'),
    taskTime: document.getElementById('task-time'),
    taskDesc: document.getElementById('task-desc'),
    submitTaskBtn: document.getElementById('submit-task-btn'),
    cancelEditBtn: document.getElementById('cancel-edit-btn'),

    filterBtns: document.querySelectorAll('.filter-btn'),
    searchInput: document.getElementById('search-input'),
    resetStatusBtn: document.getElementById('reset-status-btn'),
    clearDayBtn: document.getElementById('clear-day-btn'),
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),

    calPrevMonth: document.getElementById('cal-prev-month'),
    calNextMonth: document.getElementById('cal-next-month'),
    calMonthLabel: document.getElementById('cal-month-label'),
    calendarDays: document.getElementById('calendar-days'),
    categoryBreakdown: document.getElementById('category-breakdown'),
    historyList: document.getElementById('history-list'),

    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonInput: document.getElementById('import-json-input'),
    toast: document.getElementById('toast')
  };

  // ==========================================================================
  // 3. Synthetic Web Audio Sound Effects (Zero external MP3s required)
  // ==========================================================================
  function playTone(type) {
    if (!appState.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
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
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.start(now);
        osc.stop(now + 0.32);
      } else if (type === 'fail') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(150, now + 0.2);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    } catch {
      // Ignore if browser blocks audio before gesture
    }
  }

  // ==========================================================================
  // 4. Storage & Utility Helpers
  // ==========================================================================
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function saveTasksToStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState.tasksByDate));
  }

  function saveRoutineToStorage() {
    localStorage.setItem(ROUTINE_KEY, JSON.stringify(appState.routineTemplate));
  }

  function getTasksForDate(dateStr) {
    return appState.tasksByDate[dateStr] || [];
  }

  function formatReadableDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatShortDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function calculateDayStats(tasks) {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const pendingOrMissed = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pendingOrMissed, percent };
  }

  function calculateGlobalXPAndStreak() {
    let totalCompleted = 0;
    Object.values(appState.tasksByDate).forEach((tasks) => {
      totalCompleted += tasks.filter((t) => t.status === 'completed').length;
    });

    const totalXP = totalCompleted * XP_PER_TASK;
    const level = Math.floor(totalXP / XP_PER_LEVEL) + 1;
    const currentLevelXP = totalXP % XP_PER_LEVEL;

    let rankTitle = RANKS[0].title;
    for (const r of RANKS) {
      if (level >= r.minLevel) rankTitle = r.title;
    }

    let streak = 0;
    const checkDate = new Date();
    const todayStats = calculateDayStats(getTasksForDate(todayStr));
    if (todayStats.total === 0 || todayStats.percent < 50) {
      checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
      const dStr = getLocalDateString(checkDate);
      const dayTasks = getTasksForDate(dStr);
      const stats = calculateDayStats(dayTasks);
      if (stats.total > 0 && stats.percent >= 50) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    return { level, currentLevelXP, rankTitle, streak };
  }

  let toastTimer = null;
  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2800);
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ==========================================================================
  // 5. Theme & Sound Toggles
  // ==========================================================================
  function initThemeAndSound() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    applyTheme(savedTheme);
    dom.soundToggleBtn.textContent = appState.soundEnabled ? '🔊' : '🔇';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    dom.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
    dom.themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';
  }

  // ==========================================================================
  // 6. Focus Pomodoro Timer Logic
  // ==========================================================================
  function openFocusTimer(taskTitle) {
    focusState.activeTaskTitle = taskTitle;
    focusState.secondsLeft = 25 * 60;
    focusState.isRunning = true;
    dom.focusTaskName.textContent = taskTitle;
    dom.focusBar.classList.remove('hidden');
    updateFocusDisplay();
    startFocusInterval();
    playTone('click');
  }

  function startFocusInterval() {
    clearInterval(focusState.intervalId);
    dom.focusStartPauseBtn.textContent = 'Pause';
    focusState.intervalId = setInterval(() => {
      if (!focusState.isRunning) return;
      focusState.secondsLeft--;
      updateFocusDisplay();
      if (focusState.secondsLeft <= 0) {
        clearInterval(focusState.intervalId);
        focusState.isRunning = false;
        dom.focusStartPauseBtn.textContent = 'Done';
        playTone('complete');
        showToast(`Focus session complete for "${focusState.activeTaskTitle}"!`);
      }
    }, 1000);
  }

  function closeFocusTimer() {
    clearInterval(focusState.intervalId);
    focusState.isRunning = false;
    dom.focusBar.classList.add('hidden');
  }

  function updateFocusDisplay() {
    const mins = String(Math.floor(focusState.secondsLeft / 60)).padStart(2, '0');
    const secs = String(focusState.secondsLeft % 60).padStart(2, '0');
    dom.focusTimerDisplay.textContent = `${mins}:${secs}`;
  }

  // ==========================================================================
  // 7. Rendering Functions
  // ==========================================================================
  function renderAll() {
    renderHUDAndDashboard();
    renderTaskList();
    renderCalendar();
    renderCategoryBreakdown();
    renderHistoryList();
  }

  function renderHUDAndDashboard() {
    const { level, currentLevelXP, rankTitle, streak } = calculateGlobalXPAndStreak();
    dom.playerLevel.textContent = `LVL ${level}`;
    dom.xpText.textContent = `${currentLevelXP} / ${XP_PER_LEVEL} XP`;
    dom.xpFill.style.width = `${(currentLevelXP / XP_PER_LEVEL) * 100}%`;
    dom.rankBadge.textContent = rankTitle;
    dom.streakBadge.textContent = `🔥 ${streak} DAY STREAK`;

    const dateStr = appState.selectedDate;
    dom.datePicker.value = dateStr;
    dom.displayDateFull.textContent = formatReadableDate(dateStr);

    if (dateStr === todayStr) {
      dom.dateStatusPill.textContent = 'TODAY';
      dom.dateStatusPill.className = 'status-pill today-pill';
    } else if (dateStr < todayStr) {
      dom.dateStatusPill.textContent = 'PAST LOG';
      dom.dateStatusPill.className = 'status-pill past-pill';
    } else {
      dom.dateStatusPill.textContent = 'UPCOMING';
      dom.dateStatusPill.className = 'status-pill past-pill';
    }

    const tasks = getTasksForDate(dateStr);
    const stats = calculateDayStats(tasks);

    dom.statTotal.textContent = stats.total;
    dom.statCompleted.textContent = stats.completed;
    dom.statPending.textContent = stats.pendingOrMissed;
    dom.statPercent.textContent = `${stats.percent}%`;

    dom.progressFraction.textContent = `${stats.completed} / ${stats.total} Quests Cleared`;
    dom.progressFill.style.width = `${stats.percent}%`;
  }

  function renderTaskList() {
    const allTasks = getTasksForDate(appState.selectedDate);
    const query = appState.searchQuery.toLowerCase();

    const filteredTasks = allTasks.filter((task) => {
      const matchesFilter = appState.currentFilter === 'all' || task.status === appState.currentFilter;
      const matchesSearch =
        !query ||
        task.title.toLowerCase().includes(query) ||
        (task.description && task.description.toLowerCase().includes(query));
      return matchesFilter && matchesSearch;
    });

    dom.taskList.innerHTML = '';

    if (filteredTasks.length === 0) {
      dom.emptyState.classList.remove('hidden');
      return;
    }

    dom.emptyState.classList.add('hidden');

    const statusTextMap = {
      completed: 'Cleared',
      not_completed: 'Failed',
      pending: 'Pending'
    };

    const priorityLabelMap = {
      high: 'HIGH',
      medium: 'MED',
      low: 'LOW'
    };

    filteredTasks.forEach((task) => {
      const priority = task.priority || 'medium';
      const card = document.createElement('div');
      card.className = `task-item status-${task.status}`;
      card.setAttribute('draggable', 'true');
      card.dataset.id = task.id;

      const timeBadge = task.time ? `<span class="time-tag">⏰ ${escapeHTML(task.time)}</span>` : '';
      const descBlock = task.description ? `<p class="task-desc-text">${escapeHTML(task.description)}</p>` : '';

      card.innerHTML = `
        <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
        <div class="task-info">
          <div class="task-top-meta">
            <span class="category-tag">${escapeHTML(task.category)}</span>
            <span class="priority-pill priority-${priority}">${priorityLabelMap[priority]}</span>
            ${timeBadge}
            <span class="status-badge-text">• ${statusTextMap[task.status]}</span>
          </div>
          <div class="task-title-text">${escapeHTML(task.title)}</div>
          ${descBlock}
        </div>

        <div class="task-controls">
          <button type="button" class="edit-delete-btn" data-action="focus" data-id="${task.id}" title="Start 25m Focus Timer">⏱️</button>
          <div class="action-divider"></div>

          <button
            type="button"
            class="status-btn ${task.status === 'completed' ? 'active-tick' : ''}"
            data-action="status"
            data-status="completed"
            data-id="${task.id}"
            title="Mark Completed (+25 XP)"
          >✅</button>

          <button
            type="button"
            class="status-btn ${task.status === 'not_completed' ? 'active-cross' : ''}"
            data-action="status"
            data-status="not_completed"
            data-id="${task.id}"
            title="Mark Not Completed"
          >❌</button>

          <button
            type="button"
            class="status-btn ${task.status === 'pending' ? 'active-pending' : ''}"
            data-action="status"
            data-status="pending"
            data-id="${task.id}"
            title="Keep Pending"
          >⬜</button>

          <div class="action-divider"></div>

          <button type="button" class="edit-delete-btn" data-action="edit" data-id="${task.id}" title="Edit Task">✏️</button>
          <button type="button" class="edit-delete-btn delete-btn" data-action="delete" data-id="${task.id}" title="Delete Task">🗑️</button>
        </div>
      `;

      card.addEventListener('dragstart', () => {
        appState.draggedTaskId = task.id;
        card.classList.add('dragging');
      });

      card.addEventListener('dragend', () => {
        appState.draggedTaskId = null;
        card.classList.remove('dragging');
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!appState.draggedTaskId || appState.draggedTaskId === task.id) return;
        reorderTasks(appState.draggedTaskId, task.id);
      });

      dom.taskList.appendChild(card);
    });
  }

  function renderCategoryBreakdown() {
    const tasks = getTasksForDate(appState.selectedDate);
    const categories = ['Study', 'Fitness', 'Personal', 'Other'];
    dom.categoryBreakdown.innerHTML = '';

    if (tasks.length === 0) {
      dom.categoryBreakdown.innerHTML = `<p class="history-sub-text">Add tasks to view category distribution.</p>`;
      return;
    }

    categories.forEach((cat) => {
      const catTasks = tasks.filter((t) => t.category === cat);
      if (catTasks.length === 0) return;

      const done = catTasks.filter((t) => t.status === 'completed').length;
      const pct = Math.round((done / catTasks.length) * 100);

      const row = document.createElement('div');
      row.className = 'cat-row';
      row.innerHTML = `
        <div class="cat-row-header">
          <span>${cat}</span>
          <span>${done}/${catTasks.length} (${pct}%)</span>
        </div>
        <div class="cat-bar-track">
          <div class="cat-bar-fill" style="width: ${pct}%;"></div>
        </div>
      `;
      dom.categoryBreakdown.appendChild(row);
    });
  }

  function renderCalendar() {
    const year = appState.calendarYear;
    const month = appState.calendarMonth;
    const monthDate = new Date(year, month, 1);

    dom.calMonthLabel.textContent = monthDate.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric'
    });

    const firstDayIndex = monthDate.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    dom.calendarDays.innerHTML = '';

    for (let i = 0; i < firstDayIndex; i++) {
      const emptyCell = document.createElement('div');
      emptyCell.className = 'cal-day empty';
      dom.calendarDays.appendChild(emptyCell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const cellDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayTasks = getTasksForDate(cellDateStr);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day';
      cell.textContent = day;

      if (cellDateStr === appState.selectedDate) cell.classList.add('selected-day');
      if (cellDateStr === todayStr) cell.classList.add('is-today');

      if (dayTasks.length > 0) {
        const { percent } = calculateDayStats(dayTasks);
        const dot = document.createElement('span');
        dot.className = 'cal-dot';
        if (percent >= 80) dot.classList.add('dot-high');
        else if (percent >= 40) dot.classList.add('dot-mid');
        else dot.classList.add('dot-low');
        cell.appendChild(dot);
        cell.title = `${cellDateStr}: ${percent}% (${dayTasks.length} tasks)`;
      }

      cell.addEventListener('click', () => selectDate(cellDateStr));
      dom.calendarDays.appendChild(cell);
    }
  }

  function renderHistoryList() {
    const savedDates = Object.keys(appState.tasksByDate)
      .filter((d) => appState.tasksByDate[d].length > 0)
      .sort((a, b) => b.localeCompare(a));

    dom.historyList.innerHTML = '';

    if (savedDates.length === 0) {
      dom.historyList.innerHTML = `<p class="history-sub-text">No historical logs yet.</p>`;
      return;
    }

    savedDates.slice(0, 15).forEach((dateStr) => {
      const tasks = appState.tasksByDate[dateStr];
      const stats = calculateDayStats(tasks);

      const item = document.createElement('div');
      item.className = `history-item ${dateStr === appState.selectedDate ? 'active-history' : ''}`;
      item.innerHTML = `
        <div>
          <div class="history-date-text">${dateStr === todayStr ? 'Today (' + formatShortDate(dateStr) + ')' : formatShortDate(dateStr)}</div>
          <div class="history-sub-text">${stats.completed}/${stats.total} quests cleared</div>
        </div>
        <div class="history-percent-badge ${stats.percent === 100 ? 'full-complete' : ''}">
          ${stats.percent}%
        </div>
      `;

      item.addEventListener('click', () => selectDate(dateStr));
      dom.historyList.appendChild(item);
    });
  }

  // ==========================================================================
  // 8. Core CRUD, Routine Templates & Reorder
  // ==========================================================================
  function selectDate(newDateStr) {
    if (!newDateStr) return;
    cancelEditMode();
    appState.selectedDate = newDateStr;
    const [y, m] = newDateStr.split('-').map(Number);
    appState.calendarYear = y;
    appState.calendarMonth = m - 1;
    renderAll();
  }

  function shiftSelectedDate(offsetDays) {
    const [y, m, d] = appState.selectedDate.split('-').map(Number);
    selectDate(getLocalDateString(new Date(y, m - 1, d + offsetDays)));
  }

  function handleTaskFormSubmit(e) {
    e.preventDefault();
    const title = dom.taskTitle.value.trim();
    if (!title) return;

    const category = dom.taskCategory.value;
    const priority = dom.taskPriority.value;
    const time = dom.taskTime.value;
    const description = dom.taskDesc.value.trim();
    const editingId = dom.editTaskId.value;

    const dateStr = appState.selectedDate;
    if (!appState.tasksByDate[dateStr]) appState.tasksByDate[dateStr] = [];
    const dayTasks = appState.tasksByDate[dateStr];

    const isDuplicate = dayTasks.some(
      (t) => t.title.toLowerCase() === title.toLowerCase() && t.id !== editingId
    );
    if (isDuplicate) {
      showToast('Duplicate quest! Already exists on this date.');
      return;
    }

    if (editingId) {
      const target = dayTasks.find((t) => t.id === editingId);
      if (target) {
        target.title = title;
        target.category = category;
        target.priority = priority;
        target.time = time;
        target.description = description;
        showToast('Objective updated.');
      }
      cancelEditMode();
    } else {
      dayTasks.push({
        id: 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        title,
        category,
        priority,
        time,
        description,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      dom.taskForm.reset();
      showToast('Objective added!');
    }

    playTone('click');
    saveTasksToStorage();
    renderAll();
  }

  function reorderTasks(sourceId, targetId) {
    const list = getTasksForDate(appState.selectedDate);
    const fromIdx = list.findIndex((t) => t.id === sourceId);
    const toIdx = list.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    saveTasksToStorage();
    renderTaskList();
  }

  function startEditTask(taskId) {
    const task = getTasksForDate(appState.selectedDate).find((t) => t.id === taskId);
    if (!task) return;

    dom.editTaskId.value = task.id;
    dom.taskTitle.value = task.title;
    dom.taskCategory.value = task.category;
    dom.taskPriority.value = task.priority || 'medium';
    dom.taskTime.value = task.time || '';
    dom.taskDesc.value = task.description || '';

    dom.formHeading.textContent = 'EDIT OBJECTIVE';
    dom.submitTaskBtn.textContent = 'Save Changes';
    dom.cancelEditBtn.classList.remove('hidden');
    dom.taskTitle.focus();
  }

  function cancelEditMode() {
    dom.editTaskId.value = '';
    dom.taskForm.reset();
    dom.formHeading.innerHTML = `NEW OBJECTIVE <span class="shortcut-hint">(Press '/' to focus)</span>`;
    dom.submitTaskBtn.textContent = '+ Add Quest';
    dom.cancelEditBtn.classList.add('hidden');
  }

  function updateTaskStatus(taskId, newStatus) {
    const task = getTasksForDate(appState.selectedDate).find((t) => t.id === taskId);
    if (!task) return;

    task.status = newStatus;
    if (newStatus === 'completed') playTone('complete');
    else if (newStatus === 'not_completed') playTone('fail');
    else playTone('click');

    saveTasksToStorage();
    renderAll();
  }

  function deleteTask(taskId) {
    if (!confirm('Delete this objective permanently?')) return;
    const dateStr = appState.selectedDate;
    const dayTasks = getTasksForDate(dateStr);
    appState.tasksByDate[dateStr] = dayTasks.filter((t) => t.id !== taskId);

    if (appState.tasksByDate[dateStr].length === 0) {
      delete appState.tasksByDate[dateStr];
    }

    if (dom.editTaskId.value === taskId) {
      cancelEditMode();
    }

    playTone('click');
    saveTasksToStorage();
    renderAll();
    showToast('Objective deleted.');
  }

  function resetSelectedDayStatuses() {
    const dayTasks = getTasksForDate(appState.selectedDate);
    if (dayTasks.length === 0) {
      showToast('No tasks to reset on this date.');
      return;
    }
    if (!confirm('Reset all tasks on this date back to Pending (⬜)?')) return;

    dayTasks.forEach((task) => {
      task.status = 'pending';
    });

    playTone('click');
    saveTasksToStorage();
    renderAll();
    showToast('All task statuses reset to Pending.');
  }

  function clearSelectedDayTasks() {
    const dayTasks = getTasksForDate(appState.selectedDate);
    if (dayTasks.length === 0) {
      showToast('No tasks to clear on this date.');
      return;
    }
    if (!confirm(`Delete ALL ${dayTasks.length} tasks for ${appState.selectedDate}?`)) return;

    delete appState.tasksByDate[appState.selectedDate];
    cancelEditMode();
    playTone('click');
    saveTasksToStorage();
    renderAll();
    showToast('Cleared all tasks for selected date.');
  }

  function saveCurrentDayAsRoutine() {
    const dayTasks = getTasksForDate(appState.selectedDate);
    if (dayTasks.length === 0) {
      showToast('Add at least one task first to save as a routine.');
      return;
    }

    appState.routineTemplate = dayTasks.map((t) => ({
      title: t.title,
      category: t.category,
      priority: t.priority || 'medium',
      time: t.time || '',
      description: t.description || ''
    }));

    saveRoutineToStorage();
    playTone('complete');
    showToast(`Saved ${appState.routineTemplate.length} tasks as your Daily Routine!`);
  }

  function loadRoutineIntoSelectedDate() {
    if (!Array.isArray(appState.routineTemplate) || appState.routineTemplate.length === 0) {
      showToast('No routine saved yet. Use "📌 Save as Routine" first.');
      return;
    }

    const dateStr = appState.selectedDate;
    if (!appState.tasksByDate[dateStr]) appState.tasksByDate[dateStr] = [];
    const dayTasks = appState.tasksByDate[dateStr];

    let addedCount = 0;
    appState.routineTemplate.forEach((tpl, idx) => {
      const exists = dayTasks.some((t) => t.title.toLowerCase() === tpl.title.toLowerCase());
      if (!exists) {
        dayTasks.push({
          id: 'task_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6),
          title: tpl.title,
          category: tpl.category,
          priority: tpl.priority || 'medium',
          time: tpl.time || '',
          description: tpl.description || '',
          status: 'pending',
          createdAt: new Date().toISOString()
        });
        addedCount++;
      }
    });

    if (addedCount > 0) {
      saveTasksToStorage();
      renderAll();
      playTone('complete');
      showToast(`Loaded ${addedCount} routine quest(s) into ${dateStr}.`);
    } else {
      showToast('Routine tasks are already present on this date.');
    }
  }

  // ==========================================================================
  // 9. JSON Backup Export & Import
  // ==========================================================================
  function exportBackupJSON() {
    const payload = {
      app: 'DailyTaskTrackerV2',
      exportedAt: new Date().toISOString(),
      tasksByDate: appState.tasksByDate,
      routineTemplate: appState.routineTemplate
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-tracker-backup-${todayStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    playTone('click');
    showToast('JSON backup exported.');
  }

  function importBackupJSON(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      try {
        const parsed = JSON.parse(event.target.result);
        const importedTasks = parsed.tasksByDate || parsed;

        if (typeof importedTasks !== 'object' || importedTasks === null || Array.isArray(importedTasks)) {
          throw new Error('Invalid JSON structure');
        }

        if (!confirm('Import backup and merge tasks for matching dates?')) {
          dom.importJsonInput.value = '';
          return;
        }

        Object.keys(importedTasks).forEach((dateKey) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(importedTasks[dateKey])) {
            appState.tasksByDate[dateKey] = importedTasks[dateKey];
          }
        });

        if (Array.isArray(parsed.routineTemplate)) {
          appState.routineTemplate = parsed.routineTemplate;
          saveRoutineToStorage();
        }

        saveTasksToStorage();
        renderAll();
        playTone('complete');
        showToast('Backup restored successfully!');
      } catch (err) {
        console.error(err);
        showToast('Invalid JSON backup file.');
      } finally {
        dom.importJsonInput.value = '';
      }
    };
    reader.readAsText(file);
  }

  // ==========================================================================
  // 10. Event Listeners & Initialization
  // ==========================================================================
  function bindEvents() {
    dom.datePicker.addEventListener('change', (e) => selectDate(e.target.value));
    dom.prevDayBtn.addEventListener('click', () => shiftSelectedDate(-1));
    dom.nextDayBtn.addEventListener('click', () => shiftSelectedDate(1));
    dom.todayBtn.addEventListener('click', () => selectDate(todayStr));

    dom.soundToggleBtn.addEventListener('click', () => {
      appState.soundEnabled = !appState.soundEnabled;
      localStorage.setItem(SOUND_KEY, String(appState.soundEnabled));
      dom.soundToggleBtn.textContent = appState.soundEnabled ? '🔊' : '🔇';
      showToast(appState.soundEnabled ? 'Sound effects ON' : 'Sound effects MUTED');
    });

    dom.themeToggleBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Focus timer buttons
    dom.focusStartPauseBtn.addEventListener('click', () => {
      focusState.isRunning = !focusState.isRunning;
      dom.focusStartPauseBtn.textContent = focusState.isRunning ? 'Pause' : 'Resume';
    });

    dom.focusResetBtn.addEventListener('click', () => {
      focusState.secondsLeft = 25 * 60;
      focusState.isRunning = false;
      dom.focusStartPauseBtn.textContent = 'Start';
      updateFocusDisplay();
    });

    dom.focusCloseBtn.addEventListener('click', closeFocusTimer);

    // Routine buttons
    dom.saveRoutineBtn.addEventListener('click', saveCurrentDayAsRoutine);
    dom.loadRoutineBtn.addEventListener('click', loadRoutineIntoSelectedDate);

    // Task form
    dom.taskForm.addEventListener('submit', handleTaskFormSubmit);
    dom.cancelEditBtn.addEventListener('click', cancelEditMode);

    // Task list actions (delegated)
    dom.taskList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;

      const action = btn.dataset.action;
      const taskId = btn.dataset.id;

      if (action === 'status') {
        updateTaskStatus(taskId, btn.dataset.status);
      } else if (action === 'edit') {
        startEditTask(taskId);
      } else if (action === 'delete') {
        deleteTask(taskId);
      } else if (action === 'focus') {
        const task = getTasksForDate(appState.selectedDate).find((t) => t.id === taskId);
        if (task) openFocusTimer(task.title);
      }
    });

    // Filter tabs & search
    dom.filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        dom.filterBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        appState.currentFilter = btn.dataset.filter;
        renderTaskList();
      });
    });

    dom.searchInput.addEventListener('input', (e) => {
      appState.searchQuery = e.target.value.trim();
      renderTaskList();
    });

    // Bulk day buttons
    dom.resetStatusBtn.addEventListener('click', resetSelectedDayStatuses);
    dom.clearDayBtn.addEventListener('click', clearSelectedDayTasks);

    // Calendar month nav
    dom.calPrevMonth.addEventListener('click', () => {
      appState.calendarMonth--;
      if (appState.calendarMonth < 0) {
        appState.calendarMonth = 11;
        appState.calendarYear--;
      }
      renderCalendar();
    });

    dom.calNextMonth.addEventListener('click', () => {
      appState.calendarMonth++;
      if (appState.calendarMonth > 11) {
        appState.calendarMonth = 0;
        appState.calendarYear++;
      }
      renderCalendar();
    });

    // Backup export & import
    dom.exportJsonBtn.addEventListener('click', exportBackupJSON);
    dom.importJsonInput.addEventListener('change', importBackupJSON);

    // Keyboard shortcuts ('/' focuses task input, 'Escape' cancels edit)
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        dom.taskTitle.focus();
      } else if (e.key === 'Escape' && !dom.cancelEditBtn.classList.contains('hidden')) {
        cancelEditMode();
      }
    });
  }

  function init() {
    initThemeAndSound();
    dom.quoteEl.textContent = MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
    bindEvents();
    renderAll();
  }

  init();
})();