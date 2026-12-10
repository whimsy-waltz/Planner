# Planner

A minimal, zero-dependency personal schedule-managing app that runs locally in your browser.

## How to open

Double-click `index.html` to open it in any modern browser (Chrome, Edge, Firefox, Safari). No server, build step, or installation is required.

Tip: Bookmark the page or pin the tab in your browser so it is always one click away.

## Sections

- **Today**: Shows everything due today (tasks and repeating habits), a daily progress bar, and a "Coming up" preview of the next 3 days. Checking off a task removes it (with an Undo toast); checking off a habit marks it done for the day.
- **Tasks**: Create, edit, and organize tasks with deadlines (Today, Tomorrow, In 3 days, This week, custom date/time, or No deadline), priorities, and optional goal links.
- **Habits**: Repeating tasks with an alarm-style weekday selector (`S M T W T F S` or presets like Every day / Weekdays / Weekends), streak counter, and 7-day history dots.
- **Long-Term Goals**: Group tasks and habits under long-term goals and track completion progress.
- **Data & Backup**: Click the gear icon in the sidebar (or Backup tab on mobile) to export or import a JSON backup.

## Where your data lives

All data is stored locally in your browser's `localStorage` under the key `planner.v1`. It never leaves your computer.

Because clearing browser site data or switching browsers/profiles can erase `localStorage`, use **Data & Backup → Export JSON backup** regularly to save a backup file (`planner-backup-YYYY-MM-DD.json`).
