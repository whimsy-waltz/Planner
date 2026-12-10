(function (root) {
  'use strict';

  var DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTH_NAMES_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  var PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
  var MS_PER_DAY = 86400000;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /**
   * Format a local Date as YYYY-MM-DD using local calendar getters.
   * Never uses toISOString(), which shifts dates in non-UTC timezones.
   */
  function toDateStr(date) {
    var d = date instanceof Date ? date : new Date(date);
    return (
      d.getFullYear() +
      '-' +
      pad2(d.getMonth() + 1) +
      '-' +
      pad2(d.getDate())
    );
  }

  function todayStr() {
    return toDateStr(new Date());
  }

  /**
   * Parse YYYY-MM-DD into a local Date at 00:00:00.000.
   */
  function parseDateStr(str) {
    if (typeof str !== 'string') return null;
    var parts = str.split('-');
    if (parts.length !== 3) return null;
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
      return null;
    }
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  function addDays(str, n) {
    var d = parseDateStr(str);
    if (!d) return null;
    d.setDate(d.getDate() + n);
    return toDateStr(d);
  }

  /**
   * Whole calendar day difference: (b - a) in local days.
   * Positive when b is after a; negative when b is before a.
   */
  function diffDays(a, b) {
    var da = parseDateStr(a);
    var db = parseDateStr(b);
    if (!da || !db) return 0;
    var utcA = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
    var utcB = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
    return Math.round((utcB - utcA) / MS_PER_DAY);
  }

  function isHabitDueOn(habit, dateStr) {
    if (!habit || !Array.isArray(habit.days)) return false;
    var d = parseDateStr(dateStr);
    if (!d) return false;
    return habit.days.indexOf(d.getDay()) !== -1;
  }

  function isHabitDoneOn(habit, dateStr) {
    if (!habit || !Array.isArray(habit.completions)) return false;
    return habit.completions.indexOf(dateStr) !== -1;
  }

  /**
   * Count consecutive scheduled days completed backwards from today.
   * If today is scheduled but not yet completed, start from the previous
   * scheduled day so the streak is not broken mid-day.
   */
  function habitStreak(habit, today) {
    if (!habit || !Array.isArray(habit.days)) return 0;
    var validDays = {};
    var hasValidDay = false;
    for (var i = 0; i < habit.days.length; i++) {
      var day = habit.days[i];
      if (Number.isInteger(day) && day >= 0 && day <= 6) {
        validDays[day] = true;
        hasValidDay = true;
      }
    }
    if (!hasValidDay) return 0;

    var doneSet = {};
    var completions = Array.isArray(habit.completions) ? habit.completions : [];
    for (var j = 0; j < completions.length; j++) {
      doneSet[completions[j]] = true;
    }

    var streak = 0;
    var startDate = parseDateStr(today);
    if (!startDate) return 0;

    var todayDue = !!validDays[startDate.getDay()];
    if (todayDue && doneSet[today]) {
      streak = 1;
    }

    var cursor = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() - 1,
      0, 0, 0, 0
    );

    for (var step = 0; step < 3650; step++) {
      if (validDays[cursor.getDay()]) {
        var key = toDateStr(cursor);
        if (doneSet[key]) {
          streak++;
        } else {
          break;
        }
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return streak;
  }

  function taskBucket(task, today) {
    if (!task || !task.dueDate) return 'nodate';
    var diff = diffDays(today, task.dueDate);
    if (diff < 0) return 'overdue';
    if (diff === 0) return 'today';
    if (diff === 1) return 'tomorrow';
    if (diff >= 2 && diff <= 7) return 'week';
    return 'later';
  }

  function priorityRank(priority) {
    return Object.prototype.hasOwnProperty.call(PRIORITY_RANK, priority)
      ? PRIORITY_RANK[priority]
      : 1;
  }

  function compareTasksForToday(a, b, today) {
    var aOverdue = a.dueDate < today ? 0 : 1;
    var bOverdue = b.dueDate < today ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;

    var pDiff = priorityRank(a.priority) - priorityRank(b.priority);
    if (pDiff !== 0) return pDiff;

    var aTime = a.dueTime || '99:99';
    var bTime = b.dueTime || '99:99';
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;

    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;

    var aCreated = a.createdAt || '';
    var bCreated = b.createdAt || '';
    if (aCreated !== bCreated) return aCreated < bCreated ? -1 : 1;
    return 0;
  }

  function todaysItems(state, today) {
    var allTasks = state && Array.isArray(state.tasks) ? state.tasks : [];
    var allHabits = state && Array.isArray(state.habits) ? state.habits : [];

    var tasks = allTasks
      .filter(function (t) {
        return !t.completedAt && t.dueDate && t.dueDate <= today;
      })
      .sort(function (a, b) {
        return compareTasksForToday(a, b, today);
      });

    var habits = allHabits
      .filter(function (h) {
        return isHabitDueOn(h, today);
      })
      .sort(function (a, b) {
        var aDone = isHabitDoneOn(a, today) ? 1 : 0;
        var bDone = isHabitDoneOn(b, today) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        var aCreated = a.createdAt || '';
        var bCreated = b.createdAt || '';
        return aCreated < bCreated ? -1 : aCreated > bCreated ? 1 : 0;
      });

    return { tasks: tasks, habits: habits };
  }

  function upcomingTasks(state, today, withinDays) {
    var horizon = typeof withinDays === 'number' ? withinDays : 3;
    var allTasks = state && Array.isArray(state.tasks) ? state.tasks : [];
    return allTasks
      .filter(function (t) {
        if (t.completedAt || !t.dueDate) return false;
        var diff = diffDays(today, t.dueDate);
        return diff >= 1 && diff <= horizon;
      })
      .sort(function (a, b) {
        if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
        return priorityRank(a.priority) - priorityRank(b.priority);
      });
  }

  function goalProgress(state, goalId) {
    var allTasks = state && Array.isArray(state.tasks) ? state.tasks : [];
    var allHabits = state && Array.isArray(state.habits) ? state.habits : [];

    var linkedTasks = allTasks.filter(function (t) {
      return t.goalId === goalId;
    });
    var tasksTotal = linkedTasks.length;
    var tasksDone = linkedTasks.filter(function (t) {
      return !!t.completedAt;
    }).length;
    var habits = allHabits.filter(function (h) {
      return h.goalId === goalId;
    }).length;
    var pct = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : null;

    return {
      tasksDone: tasksDone,
      tasksTotal: tasksTotal,
      habits: habits,
      pct: pct
    };
  }

  function formatDays(days) {
    if (!Array.isArray(days) || days.length === 0) return 'No days';
    var seen = {};
    var unique = [];
    for (var i = 0; i < days.length; i++) {
      var d = days[i];
      if (Number.isInteger(d) && d >= 0 && d <= 6 && !seen[d]) {
        seen[d] = true;
        unique.push(d);
      }
    }
    unique.sort(function (a, b) {
      return a - b;
    });

    if (unique.length === 7) return 'Every day';
    if (
      unique.length === 5 &&
      unique[0] === 1 &&
      unique[1] === 2 &&
      unique[2] === 3 &&
      unique[3] === 4 &&
      unique[4] === 5
    ) {
      return 'Weekdays';
    }
    if (unique.length === 2 && unique[0] === 0 && unique[1] === 6) {
      return 'Weekends';
    }
    return unique
      .map(function (d) {
        return DAY_NAMES_SHORT[d];
      })
      .join(', ');
  }

  function relativeDue(task, today) {
    if (!task || !task.dueDate) return '';
    var diff = diffDays(today, task.dueDate);
    var timeSuffix = task.dueTime ? ' ' + task.dueTime : '';

    if (diff < 0) {
      var n = -diff;
      return n === 1 ? 'Overdue by 1 day' : 'Overdue by ' + n + ' days';
    }
    if (diff === 0) return 'Today' + timeSuffix;
    if (diff === 1) return 'Tomorrow' + timeSuffix;

    var d = parseDateStr(task.dueDate);
    if (!d) return task.dueDate;
    return (
      DAY_NAMES_SHORT[d.getDay()] +
      ', ' +
      MONTH_NAMES_SHORT[d.getMonth()] +
      ' ' +
      d.getDate() +
      timeSuffix
    );
  }

  var Logic = {
    toDateStr: toDateStr,
    todayStr: todayStr,
    parseDateStr: parseDateStr,
    addDays: addDays,
    diffDays: diffDays,
    isHabitDueOn: isHabitDueOn,
    isHabitDoneOn: isHabitDoneOn,
    habitStreak: habitStreak,
    taskBucket: taskBucket,
    todaysItems: todaysItems,
    upcomingTasks: upcomingTasks,
    goalProgress: goalProgress,
    formatDays: formatDays,
    relativeDue: relativeDue
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Logic;
  } else {
    root.Logic = Logic;
  }
})(typeof window !== 'undefined' ? window : globalThis);
