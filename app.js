(function () {
  'use strict';

  var STORAGE_KEY = 'planner.v1';
  var Logic = window.Logic;

  var viewRoot = document.getElementById('view-root');
  var toastContainer = document.getElementById('toast-container');

  var showCompletedTasks = false;
  var lastRenderedDate = Logic.todayStr();
  var activeToastTimer = null;

  function emptyState() {
    return {
      version: 1,
      tasks: [],
      habits: [],
      goals: []
    };
  }

  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function normalizeState(raw) {
    var base = emptyState();
    if (!raw || typeof raw !== 'object') return base;
    base.tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    base.habits = Array.isArray(raw.habits) ? raw.habits : [];
    base.goals = Array.isArray(raw.goals) ? raw.goals : [];
    return base;
  }

  function loadState() {
    try {
      var text = localStorage.getItem(STORAGE_KEY);
      if (!text) return emptyState();
      return normalizeState(JSON.parse(text));
    } catch (e) {
      return emptyState();
    }
  }

  var state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Could not save to browser storage.');
    }
  }

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findGoal(goalId) {
    if (!goalId) return null;
    for (var i = 0; i < state.goals.length; i++) {
      if (state.goals[i].id === goalId) return state.goals[i];
    }
    return null;
  }

  function findTask(taskId) {
    for (var i = 0; i < state.tasks.length; i++) {
      if (state.tasks[i].id === taskId) return state.tasks[i];
    }
    return null;
  }

  function findHabit(habitId) {
    for (var i = 0; i < state.habits.length; i++) {
      if (state.habits[i].id === habitId) return state.habits[i];
    }
    return null;
  }

  function greetingForHour(hour) {
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function formatFullDate(date) {
    var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return days[date.getDay()] + ', ' + date.getDate() + ' ' + months[date.getMonth()];
  }

  function checkIconSvg() {
    return '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function showToast(message, actionLabel, onAction) {
    toastContainer.innerHTML = '';
    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }

    var toast = document.createElement('div');
    toast.className = 'toast';

    var textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    if (actionLabel && typeof onAction === 'function') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = actionLabel;
      btn.addEventListener('click', function () {
        if (activeToastTimer) {
          clearTimeout(activeToastTimer);
          activeToastTimer = null;
        }
        toastContainer.innerHTML = '';
        onAction();
      });
      toast.appendChild(btn);
    }

    toastContainer.appendChild(toast);
    activeToastTimer = setTimeout(function () {
      toastContainer.innerHTML = '';
      activeToastTimer = null;
    }, 5000);
  }

  function completeTaskWithUndo(taskId, rowEl) {
    var task = findTask(taskId);
    if (!task || task.completedAt) return;
    task.completedAt = new Date().toISOString();
    saveState();

    var finish = function () {
      render();
      showToast('Task completed', 'Undo', function () {
        var t = findTask(taskId);
        if (t) {
          t.completedAt = null;
          saveState();
          render();
        }
      });
    };

    if (rowEl) {
      rowEl.classList.add('removing');
      setTimeout(finish, 180);
    } else {
      finish();
    }
  }

  function toggleTaskRestore(taskId) {
    var task = findTask(taskId);
    if (!task) return;
    task.completedAt = task.completedAt ? null : new Date().toISOString();
    saveState();
    render();
  }

  function toggleHabitToday(habitId) {
    var habit = findHabit(habitId);
    if (!habit) return;
    var today = Logic.todayStr();
    if (!Array.isArray(habit.completions)) habit.completions = [];
    var idx = habit.completions.indexOf(today);
    if (idx === -1) {
      habit.completions.push(today);
    } else {
      habit.completions.splice(idx, 1);
    }
    saveState();
    render();
  }

  /* ---------- Row render helpers ---------- */

  function renderTaskRowHtml(task, today, options) {
    var opts = options || {};
    var done = !!task.completedAt;
    var priority = task.priority || 'medium';
    var dueLabel = Logic.relativeDue(task, today);
    var isOverdue = !done && task.dueDate && task.dueDate < today;
    var goal = opts.hideGoal ? null : findGoal(task.goalId);

    var metaParts = [];
    if (dueLabel) {
      metaParts.push(
        '<span class="' + (isOverdue ? 'meta-overdue' : '') + '">' + esc(dueLabel) + '</span>'
      );
    }
    if (goal) {
      metaParts.push('<span class="goal-chip">' + esc(goal.title) + '</span>');
    }

    return (
      '<div class="item-row ' + (done ? 'is-done' : '') + '" data-task-id="' + esc(task.id) + '">' +
        '<button type="button" class="check-btn ' + (done ? 'checked' : '') + '" data-action="toggle-task" aria-label="' + (done ? 'Restore task' : 'Complete task') + '">' +
          checkIconSvg() +
        '</button>' +
        '<div class="item-main" data-action="edit-task">' +
          '<div class="item-title-line">' +
            '<span class="priority-dot priority-' + esc(priority) + '" title="' + esc(priority) + ' priority"></span>' +
            '<span class="item-title">' + esc(task.title) + '</span>' +
          '</div>' +
          (metaParts.length ? '<div class="item-meta">' + metaParts.join('') + '</div>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function renderHabitDotsHtml(habit, today) {
    var dots = [];
    for (var offset = -6; offset <= 0; offset++) {
      var dStr = Logic.addDays(today, offset);
      var due = Logic.isHabitDueOn(habit, dStr);
      var done = Logic.isHabitDoneOn(habit, dStr);
      var cls = done ? 'done' : due ? 'missed' : 'off';
      dots.push('<span class="history-dot ' + cls + '" title="' + esc(dStr) + '"></span>');
    }
    return '<div class="habit-history" aria-label="Last 7 days">' + dots.join('') + '</div>';
  }

  function renderHabitRowHtml(habit, today, options) {
    var opts = options || {};
    var done = Logic.isHabitDoneOn(habit, today);
    var streak = Logic.habitStreak(habit, today);
    var goal = opts.hideGoal ? null : findGoal(habit.goalId);

    var metaParts = [];
    if (opts.showSchedule) {
      metaParts.push('<span>' + esc(Logic.formatDays(habit.days)) + '</span>');
    }
    if (streak > 0 || opts.alwaysShowStreak) {
      metaParts.push('<span class="streak-badge">&#x1F525; ' + streak + '</span>');
    }
    if (goal) {
      metaParts.push('<span class="goal-chip">' + esc(goal.title) + '</span>');
    }

    var leftControl = opts.hideCheck
      ? ''
      : '<button type="button" class="check-btn ' + (done ? 'checked' : '') + '" data-action="toggle-habit" aria-label="' + (done ? 'Unmark habit for today' : 'Mark habit done for today') + '">' +
          checkIconSvg() +
        '</button>';

    return (
      '<div class="item-row ' + (!opts.hideCheck && done ? 'is-done' : '') + '" data-habit-id="' + esc(habit.id) + '">' +
        leftControl +
        '<div class="item-main" data-action="edit-habit">' +
          '<div class="item-title-line">' +
            '<span class="item-title">' + esc(habit.title) + '</span>' +
          '</div>' +
          (metaParts.length ? '<div class="item-meta">' + metaParts.join('') + '</div>' : '') +
        '</div>' +
        (opts.showHistory ? renderHabitDotsHtml(habit, today) : '') +
      '</div>'
    );
  }

  /* ---------- Views ---------- */

  function renderTodayView() {
    var now = new Date();
    var today = Logic.toDateStr(now);
    var items = Logic.todaysItems(state, today);

    // Count tasks completed today so the progress bar reflects today's work
    var completedTodayCount = state.tasks.filter(function (t) {
      if (!t.completedAt) return false;
      return Logic.toDateStr(new Date(t.completedAt)) === today;
    }).length;

    var habitsDoneTodayCount = items.habits.filter(function (h) {
      return Logic.isHabitDoneOn(h, today);
    }).length;

    var totalToday = items.tasks.length + completedTodayCount + items.habits.length;
    var doneToday = completedTodayCount + habitsDoneTodayCount;
    var pct = totalToday > 0 ? Math.round((doneToday / totalToday) * 100) : 0;

    var html =
      '<header class="page-header">' +
        '<div>' +
          '<h1 class="page-title">' + esc(greetingForHour(now.getHours())) + '</h1>' +
          '<p class="page-subtitle">' + esc(formatFullDate(now)) + '</p>' +
        '</div>' +
      '</header>';

    if (totalToday > 0) {
      html +=
        '<div class="progress-summary">' +
          '<div class="progress-meta">' +
            '<span>Today&#39;s progress</span>' +
            '<span>' + doneToday + ' of ' + totalToday + ' done today</span>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '</div>';
    }

    html += '<section class="section"><div class="section-header"><h2 class="section-title">Today&#39;s To-do</h2></div>';

    if (items.tasks.length === 0 && items.habits.length === 0) {
      html +=
        '<div class="empty-card">' +
          '<p>Nothing due today &#x1F389;</p>' +
          '<button type="button" class="btn btn-primary" data-action="quick-add-today">+ Add task</button>' +
        '</div>';
    } else {
      html += '<div class="item-list">';
      for (var i = 0; i < items.tasks.length; i++) {
        html += renderTaskRowHtml(items.tasks[i], today);
      }
      for (var j = 0; j < items.habits.length; j++) {
        html += renderHabitRowHtml(items.habits[j], today, { alwaysShowStreak: true });
      }
      html += '</div>';
    }
    html += '</section>';

    var upcoming = Logic.upcomingTasks(state, today, 3);
    if (upcoming.length > 0) {
      html +=
        '<section class="section">' +
          '<div class="section-header"><h2 class="section-title">Coming up (next 3 days)</h2></div>' +
          '<div class="item-list">';
      for (var k = 0; k < upcoming.length; k++) {
        html += renderTaskRowHtml(upcoming[k], today);
      }
      html += '</div></section>';
    }

    html += '<button type="button" class="fab" data-action="quick-add-today">+ Add</button>';
    viewRoot.innerHTML = html;
  }

  function renderTasksView() {
    var today = Logic.todayStr();
    var incomplete = state.tasks.filter(function (t) {
      return !t.completedAt;
    });

    var buckets = {
      overdue: [],
      today: [],
      tomorrow: [],
      week: [],
      later: [],
      nodate: []
    };

    for (var i = 0; i < incomplete.length; i++) {
      var b = Logic.taskBucket(incomplete[i], today);
      buckets[b].push(incomplete[i]);
    }

    var sortBucket = function (a, b) {
      var ad = a.dueDate || '9999-99-99';
      var bd = b.dueDate || '9999-99-99';
      if (ad !== bd) return ad < bd ? -1 : 1;
      var rank = { high: 0, medium: 1, low: 2 };
      var rDiff = (rank[a.priority] || 1) - (rank[b.priority] || 1);
      if (rDiff !== 0) return rDiff;
      return (a.dueTime || '99:99') < (b.dueTime || '99:99') ? -1 : 1;
    };

    var groups = [
      { key: 'overdue', label: 'Overdue', cls: 'overdue' },
      { key: 'today', label: 'Today', cls: '' },
      { key: 'tomorrow', label: 'Tomorrow', cls: '' },
      { key: 'week', label: 'This week', cls: '' },
      { key: 'later', label: 'Later', cls: '' },
      { key: 'nodate', label: 'No deadline', cls: '' }
    ];

    var html =
      '<header class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Tasks</h1>' +
          '<p class="page-subtitle">Keep deadlines tight so nothing piles up.</p>' +
        '</div>' +
        '<div class="header-actions">' +
          '<button type="button" class="btn btn-primary" data-action="new-task">+ New task</button>' +
        '</div>' +
      '</header>';

    if (incomplete.length === 0) {
      html +=
        '<div class="empty-card">' +
          '<p>No open tasks yet.</p>' +
          '<button type="button" class="btn btn-primary" data-action="new-task">+ Add your first task</button>' +
        '</div>';
    } else {
      for (var g = 0; g < groups.length; g++) {
        var grp = groups[g];
        var list = buckets[grp.key];
        if (list.length === 0) continue;
        list.sort(sortBucket);
        html +=
          '<section class="section">' +
            '<div class="section-header"><h2 class="section-title ' + grp.cls + '">' + esc(grp.label) + '</h2></div>' +
            '<div class="item-list">';
        for (var j = 0; j < list.length; j++) {
          html += renderTaskRowHtml(list[j], today);
        }
        html += '</div></section>';
      }
    }

    var completed = state.tasks
      .filter(function (t) { return !!t.completedAt; })
      .sort(function (a, b) {
        return a.completedAt > b.completedAt ? -1 : a.completedAt < b.completedAt ? 1 : 0;
      });

    if (completed.length > 0) {
      html +=
        '<section class="section">' +
          '<label class="toggle-row">' +
            '<input type="checkbox" id="toggle-show-completed" ' + (showCompletedTasks ? 'checked' : '') + ' />' +
            '<span>Show completed (' + completed.length + ')</span>' +
          '</label>';

      if (showCompletedTasks) {
        html += '<div class="item-list" style="margin-top:12px;">';
        for (var c = 0; c < completed.length; c++) {
          html += renderTaskRowHtml(completed[c], today);
        }
        html += '</div>';
      }
      html += '</section>';
    }

    viewRoot.innerHTML = html;
  }

  function renderHabitsView() {
    var today = Logic.todayStr();
    var html =
      '<header class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Habits</h1>' +
          '<p class="page-subtitle">Pick the days each habit repeats, like setting an alarm.</p>' +
        '</div>' +
        '<div class="header-actions">' +
          '<button type="button" class="btn btn-primary" data-action="new-habit">+ New habit</button>' +
        '</div>' +
      '</header>';

    if (state.habits.length === 0) {
      html +=
        '<div class="empty-card">' +
          '<p>No habits yet. Start small with something daily or a few days a week.</p>' +
          '<button type="button" class="btn btn-primary" data-action="new-habit">+ New habit</button>' +
        '</div>';
    } else {
      html += '<div class="item-list">';
      for (var i = 0; i < state.habits.length; i++) {
        html += renderHabitRowHtml(state.habits[i], today, {
          hideCheck: true,
          showSchedule: true,
          alwaysShowStreak: true,
          showHistory: true
        });
      }
      html += '</div>';
    }

    viewRoot.innerHTML = html;
  }

  function targetDateLabel(targetDate, today, isAchieved) {
    if (!targetDate) return 'No target date';
    if (isAchieved) return 'Target ' + targetDate;
    var diff = Logic.diffDays(today, targetDate);
    if (diff < 0) {
      var n = -diff;
      return n === 1 ? '1 day overdue' : n + ' days overdue';
    }
    if (diff === 0) return 'Target is today';
    if (diff === 1) return '1 day left';
    return diff + ' days left';
  }

  function renderGoalCardHtml(goal, today) {
    var prog = Logic.goalProgress(state, goal.id);
    var isOverdue = !goal.completedAt && goal.targetDate && goal.targetDate < today;
    var pct = prog.pct === null ? 0 : prog.pct;
    var stats = prog.tasksDone + '/' + prog.tasksTotal + ' tasks \u00B7 ' + prog.habits + (prog.habits === 1 ? ' habit' : ' habits');

    return (
      '<a href="#goal/' + esc(goal.id) + '" class="goal-card">' +
        '<h3 class="goal-card-title">' + esc(goal.title) + '</h3>' +
        '<div class="goal-card-meta ' + (isOverdue ? 'meta-overdue' : '') + '">' +
          esc(targetDateLabel(goal.targetDate, today, !!goal.completedAt)) +
        '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="goal-card-stats">' + esc(stats) + '</div>' +
      '</a>'
    );
  }

  function renderGoalsView() {
    var today = Logic.todayStr();
    var active = state.goals.filter(function (g) { return !g.completedAt; });
    var achieved = state.goals.filter(function (g) { return !!g.completedAt; });

    var html =
      '<header class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Long-Term Goals</h1>' +
          '<p class="page-subtitle">Break big goals down into concrete tasks and repeating habits.</p>' +
        '</div>' +
        '<div class="header-actions">' +
          '<button type="button" class="btn btn-primary" data-action="new-goal">+ New goal</button>' +
        '</div>' +
      '</header>';

    if (active.length === 0 && achieved.length === 0) {
      html +=
        '<div class="empty-card">' +
          '<p>No long-term goals yet.</p>' +
          '<button type="button" class="btn btn-primary" data-action="new-goal">+ Create a goal</button>' +
        '</div>';
    } else {
      if (active.length > 0) {
        html += '<section class="section"><div class="goal-grid">';
        for (var i = 0; i < active.length; i++) {
          html += renderGoalCardHtml(active[i], today);
        }
        html += '</div></section>';
      }

      if (achieved.length > 0) {
        html +=
          '<section class="section">' +
            '<div class="section-header"><h2 class="section-title">Achieved</h2></div>' +
            '<div class="goal-grid">';
        for (var j = 0; j < achieved.length; j++) {
          html += renderGoalCardHtml(achieved[j], today);
        }
        html += '</div></section>';
      }
    }

    viewRoot.innerHTML = html;
  }

  function renderGoalDetailView(goalId) {
    var goal = findGoal(goalId);
    if (!goal) {
      location.hash = '#goals';
      return;
    }

    var today = Logic.todayStr();
    var prog = Logic.goalProgress(state, goal.id);
    var pct = prog.pct === null ? 0 : prog.pct;
    var isAchieved = !!goal.completedAt;

    var openTasks = state.tasks.filter(function (t) {
      return t.goalId === goal.id && !t.completedAt;
    });
    var doneTasks = state.tasks.filter(function (t) {
      return t.goalId === goal.id && !!t.completedAt;
    });
    var linkedHabits = state.habits.filter(function (h) {
      return h.goalId === goal.id;
    });

    var html =
      '<a href="#goals" class="back-link">&larr; All goals</a>' +
      '<header class="page-header">' +
        '<div>' +
          '<h1 class="page-title">' + esc(goal.title) + '</h1>' +
          '<p class="page-subtitle">' + esc(targetDateLabel(goal.targetDate, today, isAchieved)) + '</p>' +
        '</div>' +
        '<div class="header-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-goal-achieved" data-goal-id="' + esc(goal.id) + '">' +
            (isAchieved ? 'Reopen goal' : 'Mark goal achieved') +
          '</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="edit-goal" data-goal-id="' + esc(goal.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete-goal" data-goal-id="' + esc(goal.id) + '">Delete</button>' +
        '</div>' +
      '</header>';

    if (goal.description) {
      html += '<p class="goal-description">' + esc(goal.description) + '</p>';
    }

    html +=
      '<div class="progress-summary">' +
        '<div class="progress-meta">' +
          '<span>' + prog.tasksDone + '/' + prog.tasksTotal + ' tasks completed</span>' +
          '<span>' + (prog.pct === null ? 'No tasks yet' : pct + '%') + '</span>' +
        '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '</div>';

    // Linked tasks
    html +=
      '<section class="section">' +
        '<div class="section-header">' +
          '<h2 class="section-title">Tasks</h2>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="add-goal-task" data-goal-id="' + esc(goal.id) + '">+ Add task</button>' +
        '</div>';

    if (openTasks.length === 0) {
      html += '<div class="item-list"><div class="empty-inline">No open tasks linked to this goal.</div></div>';
    } else {
      html += '<div class="item-list">';
      for (var i = 0; i < openTasks.length; i++) {
        html += renderTaskRowHtml(openTasks[i], today, { hideGoal: true });
      }
      html += '</div>';
    }

    if (doneTasks.length > 0) {
      html +=
        '<details style="margin-top:12px;">' +
          '<summary class="toggle-row">Completed (' + doneTasks.length + ')</summary>' +
          '<div class="item-list" style="margin-top:8px;">';
      for (var d = 0; d < doneTasks.length; d++) {
        html += renderTaskRowHtml(doneTasks[d], today, { hideGoal: true });
      }
      html += '</div></details>';
    }
    html += '</section>';

    // Linked habits
    html +=
      '<section class="section">' +
        '<div class="section-header">' +
          '<h2 class="section-title">Habits</h2>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="add-goal-habit" data-goal-id="' + esc(goal.id) + '">+ Add habit</button>' +
        '</div>';

    if (linkedHabits.length === 0) {
      html += '<div class="item-list"><div class="empty-inline">No habits linked to this goal.</div></div>';
    } else {
      html += '<div class="item-list">';
      for (var h = 0; h < linkedHabits.length; h++) {
        html += renderHabitRowHtml(linkedHabits[h], today, {
          hideGoal: true,
          hideCheck: true,
          showSchedule: true,
          alwaysShowStreak: true,
          showHistory: true
        });
      }
      html += '</div>';
    }
    html += '</section>';

    viewRoot.innerHTML = html;
  }

  /* ---------- Routing ---------- */

  function parseRoute() {
    var raw = (location.hash || '#today').replace(/^#/, '');
    if (raw.indexOf('goal/') === 0) {
      return { name: 'goal-detail', goalId: decodeURIComponent(raw.slice(5)) };
    }
    if (raw === 'tasks' || raw === 'habits' || raw === 'goals' || raw === 'today') {
      return { name: raw };
    }
    return { name: 'today' };
  }

  function updateNavHighlight(routeName) {
    var activeKey = routeName === 'goal-detail' ? 'goals' : routeName;
    var navItems = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < navItems.length; i++) {
      var el = navItems[i];
      if (el.getAttribute('data-nav') === activeKey) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    }
  }

  function render() {
    lastRenderedDate = Logic.todayStr();
    var route = parseRoute();
    updateNavHighlight(route.name);

    if (route.name === 'tasks') {
      renderTasksView();
    } else if (route.name === 'habits') {
      renderHabitsView();
    } else if (route.name === 'goals') {
      renderGoalsView();
    } else if (route.name === 'goal-detail') {
      renderGoalDetailView(route.goalId);
    } else {
      renderTodayView();
    }
  }

  /* ---------- Modals ---------- */

  function populateGoalSelect(selectEl, selectedId) {
    var opts = '<option value="">None</option>';
    for (var i = 0; i < state.goals.length; i++) {
      var g = state.goals[i];
      var sel = g.id === selectedId ? ' selected' : '';
      opts += '<option value="' + esc(g.id) + '"' + sel + '>' + esc(g.title) + '</option>';
    }
    selectEl.innerHTML = opts;
  }

  // Task Modal
  var taskDialog = document.getElementById('task-dialog');
  var taskForm = document.getElementById('task-form');
  var taskTitleInput = document.getElementById('task-title');
  var taskNotesInput = document.getElementById('task-notes');
  var taskDueDateInput = document.getElementById('task-due-date');
  var taskDueTimeInput = document.getElementById('task-due-time');
  var taskGoalSelect = document.getElementById('task-goal');
  var taskDeleteBtn = document.getElementById('task-delete-btn');
  var taskDialogTitle = document.getElementById('task-dialog-title');
  var editingTaskId = null;
  var selectedPriority = 'medium';

  function setTaskPriority(priority) {
    selectedPriority = priority || 'medium';
    var btns = document.querySelectorAll('#task-priority-seg .seg-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-priority') === selectedPriority);
    }
  }

  function syncDueChips() {
    var today = Logic.todayStr();
    var val = taskDueDateInput.value;
    var map = {
      today: today,
      tomorrow: Logic.addDays(today, 1),
      '3days': Logic.addDays(today, 3),
      week: Logic.addDays(today, 7),
      none: ''
    };
    var chips = document.querySelectorAll('#task-due-chips .chip-btn');
    for (var i = 0; i < chips.length; i++) {
      var preset = chips[i].getAttribute('data-due-preset');
      chips[i].classList.toggle('active', map[preset] === val);
    }
  }

  function openTaskModal(options) {
    var opts = options || {};
    var task = opts.taskId ? findTask(opts.taskId) : null;
    editingTaskId = task ? task.id : null;

    taskDialogTitle.textContent = task ? 'Edit task' : 'New task';
    taskTitleInput.value = task ? task.title : '';
    taskNotesInput.value = task ? (task.notes || '') : '';
    taskDueDateInput.value = task
      ? (task.dueDate || '')
      : (opts.defaultDueDate !== undefined ? opts.defaultDueDate : '');
    taskDueTimeInput.value = task ? (task.dueTime || '') : '';
    setTaskPriority(task ? task.priority : 'medium');
    populateGoalSelect(taskGoalSelect, task ? task.goalId : (opts.defaultGoalId || ''));
    taskDeleteBtn.classList.toggle('hidden', !task);
    syncDueChips();

    taskDialog.showModal();
    taskTitleInput.focus();
  }

  document.getElementById('task-due-chips').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-due-preset]');
    if (!btn) return;
    var today = Logic.todayStr();
    var preset = btn.getAttribute('data-due-preset');
    if (preset === 'today') taskDueDateInput.value = today;
    else if (preset === 'tomorrow') taskDueDateInput.value = Logic.addDays(today, 1);
    else if (preset === '3days') taskDueDateInput.value = Logic.addDays(today, 3);
    else if (preset === 'week') taskDueDateInput.value = Logic.addDays(today, 7);
    else if (preset === 'none') {
      taskDueDateInput.value = '';
      taskDueTimeInput.value = '';
    }
    syncDueChips();
  });

  taskDueDateInput.addEventListener('input', syncDueChips);

  document.getElementById('task-priority-seg').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-priority]');
    if (!btn) return;
    setTaskPriority(btn.getAttribute('data-priority'));
  });

  taskForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var title = taskTitleInput.value.trim();
    if (!title) return;

    var dueDate = taskDueDateInput.value || null;
    var dueTime = dueDate && taskDueTimeInput.value ? taskDueTimeInput.value : null;
    var goalId = taskGoalSelect.value || null;

    if (editingTaskId) {
      var task = findTask(editingTaskId);
      if (task) {
        task.title = title;
        task.notes = taskNotesInput.value.trim();
        task.dueDate = dueDate;
        task.dueTime = dueTime;
        task.priority = selectedPriority;
        task.goalId = goalId;
      }
    } else {
      state.tasks.push({
        id: genId(),
        title: title,
        notes: taskNotesInput.value.trim(),
        dueDate: dueDate,
        dueTime: dueTime,
        priority: selectedPriority,
        goalId: goalId,
        createdAt: new Date().toISOString(),
        completedAt: null
      });
    }

    saveState();
    taskDialog.close();
    render();
  });

  taskDeleteBtn.addEventListener('click', function () {
    if (!editingTaskId) return;
    if (!confirm('Delete this task?')) return;
    state.tasks = state.tasks.filter(function (t) { return t.id !== editingTaskId; });
    saveState();
    taskDialog.close();
    render();
  });

  // Habit Modal
  var habitDialog = document.getElementById('habit-dialog');
  var habitForm = document.getElementById('habit-form');
  var habitTitleInput = document.getElementById('habit-title');
  var habitNotesInput = document.getElementById('habit-notes');
  var habitGoalSelect = document.getElementById('habit-goal');
  var habitDeleteBtn = document.getElementById('habit-delete-btn');
  var habitDialogTitle = document.getElementById('habit-dialog-title');
  var habitDaysError = document.getElementById('habit-days-error');
  var editingHabitId = null;
  var selectedHabitDays = [0, 1, 2, 3, 4, 5, 6];

  function syncHabitDayChips() {
    var chips = document.querySelectorAll('#habit-days-picker .day-chip');
    for (var i = 0; i < chips.length; i++) {
      var day = Number(chips[i].getAttribute('data-day'));
      var active = selectedHabitDays.indexOf(day) !== -1;
      chips[i].classList.toggle('active', active);
      chips[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (selectedHabitDays.length > 0) {
      habitDaysError.classList.add('hidden');
    }
  }

  function openHabitModal(options) {
    var opts = options || {};
    var habit = opts.habitId ? findHabit(opts.habitId) : null;
    editingHabitId = habit ? habit.id : null;

    habitDialogTitle.textContent = habit ? 'Edit habit' : 'New habit';
    habitTitleInput.value = habit ? habit.title : '';
    habitNotesInput.value = habit ? (habit.notes || '') : '';
    selectedHabitDays = habit && Array.isArray(habit.days)
      ? habit.days.slice()
      : [0, 1, 2, 3, 4, 5, 6];
    populateGoalSelect(habitGoalSelect, habit ? habit.goalId : (opts.defaultGoalId || ''));
    habitDeleteBtn.classList.toggle('hidden', !habit);
    habitDaysError.classList.add('hidden');
    syncHabitDayChips();

    habitDialog.showModal();
    habitTitleInput.focus();
  }

  document.getElementById('habit-days-picker').addEventListener('click', function (e) {
    var chip = e.target.closest('.day-chip');
    if (!chip) return;
    var day = Number(chip.getAttribute('data-day'));
    var idx = selectedHabitDays.indexOf(day);
    if (idx === -1) {
      selectedHabitDays.push(day);
    } else {
      selectedHabitDays.splice(idx, 1);
    }
    selectedHabitDays.sort(function (a, b) { return a - b; });
    syncHabitDayChips();
  });

  document.querySelector('#habit-dialog .preset-links').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-days-preset]');
    if (!btn) return;
    var preset = btn.getAttribute('data-days-preset');
    if (preset === 'everyday') selectedHabitDays = [0, 1, 2, 3, 4, 5, 6];
    else if (preset === 'weekdays') selectedHabitDays = [1, 2, 3, 4, 5];
    else if (preset === 'weekends') selectedHabitDays = [0, 6];
    syncHabitDayChips();
  });

  habitForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var title = habitTitleInput.value.trim();
    if (!title) return;
    if (selectedHabitDays.length === 0) {
      habitDaysError.classList.remove('hidden');
      return;
    }

    var goalId = habitGoalSelect.value || null;
    if (editingHabitId) {
      var habit = findHabit(editingHabitId);
      if (habit) {
        habit.title = title;
        habit.notes = habitNotesInput.value.trim();
        habit.days = selectedHabitDays.slice();
        habit.goalId = goalId;
      }
    } else {
      state.habits.push({
        id: genId(),
        title: title,
        notes: habitNotesInput.value.trim(),
        days: selectedHabitDays.slice(),
        goalId: goalId,
        createdAt: new Date().toISOString(),
        completions: []
      });
    }

    saveState();
    habitDialog.close();
    render();
  });

  habitDeleteBtn.addEventListener('click', function () {
    if (!editingHabitId) return;
    if (!confirm('Delete this habit?')) return;
    state.habits = state.habits.filter(function (h) { return h.id !== editingHabitId; });
    saveState();
    habitDialog.close();
    render();
  });

  // Goal Modal
  var goalDialog = document.getElementById('goal-dialog');
  var goalForm = document.getElementById('goal-form');
  var goalTitleInput = document.getElementById('goal-title');
  var goalDescInput = document.getElementById('goal-description');
  var goalTargetInput = document.getElementById('goal-target-date');
  var goalDeleteBtn = document.getElementById('goal-delete-btn');
  var goalDialogTitle = document.getElementById('goal-dialog-title');
  var editingGoalId = null;

  function openGoalModal(goalId) {
    var goal = goalId ? findGoal(goalId) : null;
    editingGoalId = goal ? goal.id : null;

    goalDialogTitle.textContent = goal ? 'Edit goal' : 'New goal';
    goalTitleInput.value = goal ? goal.title : '';
    goalDescInput.value = goal ? (goal.description || '') : '';
    goalTargetInput.value = goal ? (goal.targetDate || '') : '';
    goalDeleteBtn.classList.toggle('hidden', !goal);

    goalDialog.showModal();
    goalTitleInput.focus();
  }

  function deleteGoalWithConfirm(goalId) {
    if (!confirm('Delete this goal? Linked tasks and habits will be kept without a goal.')) return;
    state.goals = state.goals.filter(function (g) { return g.id !== goalId; });
    for (var i = 0; i < state.tasks.length; i++) {
      if (state.tasks[i].goalId === goalId) state.tasks[i].goalId = null;
    }
    for (var j = 0; j < state.habits.length; j++) {
      if (state.habits[j].goalId === goalId) state.habits[j].goalId = null;
    }
    saveState();
    if (location.hash === '#goal/' + encodeURIComponent(goalId) || location.hash === '#goal/' + goalId) {
      location.hash = '#goals';
    } else {
      render();
    }
  }

  goalForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var title = goalTitleInput.value.trim();
    if (!title) return;

    if (editingGoalId) {
      var goal = findGoal(editingGoalId);
      if (goal) {
        goal.title = title;
        goal.description = goalDescInput.value.trim();
        goal.targetDate = goalTargetInput.value || null;
      }
    } else {
      state.goals.push({
        id: genId(),
        title: title,
        description: goalDescInput.value.trim(),
        targetDate: goalTargetInput.value || null,
        createdAt: new Date().toISOString(),
        completedAt: null
      });
    }

    saveState();
    goalDialog.close();
    render();
  });

  goalDeleteBtn.addEventListener('click', function () {
    if (!editingGoalId) return;
    goalDialog.close();
    deleteGoalWithConfirm(editingGoalId);
  });

  // Settings / Backup Modal
  var settingsDialog = document.getElementById('settings-dialog');
  var settingsFeedback = document.getElementById('settings-feedback');
  var importInput = document.getElementById('input-import-json');

  function openSettingsModal() {
    settingsFeedback.classList.add('hidden');
    settingsFeedback.textContent = '';
    settingsDialog.showModal();
  }

  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-open-settings-mobile').addEventListener('click', openSettingsModal);

  document.getElementById('btn-export-json').addEventListener('click', function () {
    var payload = JSON.stringify(state, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'planner-backup-' + Logic.todayStr() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  importInput.addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    importInput.value = '';
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !Array.isArray(parsed.tasks) ||
          !Array.isArray(parsed.habits) ||
          !Array.isArray(parsed.goals)
        ) {
          throw new Error('Invalid backup format: expected tasks, habits, and goals arrays.');
        }

        if (!confirm('Replace all current planner data with this backup?')) return;

        state = {
          version: 1,
          tasks: parsed.tasks,
          habits: parsed.habits,
          goals: parsed.goals
        };
        saveState();
        settingsDialog.close();
        render();
        showToast('Backup imported');
      } catch (err) {
        settingsFeedback.textContent = err.message || 'Could not read backup file.';
        settingsFeedback.classList.remove('hidden');
      }
    };
    reader.readAsText(file);
  });

  // Shared dialog close buttons
  document.addEventListener('click', function (e) {
    var closeBtn = e.target.closest('[data-close-dialog]');
    if (closeBtn) {
      var id = closeBtn.getAttribute('data-close-dialog');
      var dlg = document.getElementById(id);
      if (dlg && dlg.open) dlg.close();
    }
  });

  /* ---------- Delegated view events ---------- */

  viewRoot.addEventListener('click', function (e) {
    var actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    var action = actionEl.getAttribute('data-action');
    var taskRow = actionEl.closest('[data-task-id]');
    var habitRow = actionEl.closest('[data-habit-id]');

    if (action === 'toggle-task' && taskRow) {
      var taskId = taskRow.getAttribute('data-task-id');
      var task = findTask(taskId);
      if (task && !task.completedAt) {
        completeTaskWithUndo(taskId, taskRow);
      } else {
        toggleTaskRestore(taskId);
      }
    } else if (action === 'edit-task' && taskRow) {
      openTaskModal({ taskId: taskRow.getAttribute('data-task-id') });
    } else if (action === 'toggle-habit' && habitRow) {
      toggleHabitToday(habitRow.getAttribute('data-habit-id'));
    } else if (action === 'edit-habit' && habitRow) {
      openHabitModal({ habitId: habitRow.getAttribute('data-habit-id') });
    } else if (action === 'quick-add-today') {
      openTaskModal({ defaultDueDate: Logic.todayStr() });
    } else if (action === 'new-task') {
      openTaskModal();
    } else if (action === 'new-habit') {
      openHabitModal();
    } else if (action === 'new-goal') {
      openGoalModal();
    } else if (action === 'edit-goal') {
      openGoalModal(actionEl.getAttribute('data-goal-id'));
    } else if (action === 'delete-goal') {
      deleteGoalWithConfirm(actionEl.getAttribute('data-goal-id'));
    } else if (action === 'toggle-goal-achieved') {
      var goal = findGoal(actionEl.getAttribute('data-goal-id'));
      if (goal) {
        goal.completedAt = goal.completedAt ? null : new Date().toISOString();
        saveState();
        render();
      }
    } else if (action === 'add-goal-task') {
      openTaskModal({ defaultGoalId: actionEl.getAttribute('data-goal-id') });
    } else if (action === 'add-goal-habit') {
      openHabitModal({ defaultGoalId: actionEl.getAttribute('data-goal-id') });
    }
  });

  viewRoot.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'toggle-show-completed') {
      showCompletedTasks = e.target.checked;
      render();
    }
  });

  /* ---------- Lifecycle ---------- */

  window.addEventListener('hashchange', render);

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) render();
  });

  setInterval(function () {
    if (Logic.todayStr() !== lastRenderedDate) {
      render();
    }
  }, 60000);

  if (!location.hash) {
    location.replace('#today');
  }
  render();
})();
