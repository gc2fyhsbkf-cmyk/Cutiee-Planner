/* Date + scheduling helpers. Works in the browser (window.ChoreDates) and Node (require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChoreDates = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;

  function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  /** Add a frequency ({value, unit}) to a date. Months clamp to the end of shorter months. */
  function addInterval(date, value, unit) {
    const d = new Date(date);
    const n = Number(value) || 0;
    if (unit === 'days') d.setDate(d.getDate() + n);
    else if (unit === 'weeks') d.setDate(d.getDate() + 7 * n);
    else if (unit === 'months') {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, last));
    }
    return d;
  }

  /** Whole calendar days from a to b (b - a). */
  function daysBetween(a, b) {
    return Math.round((startOfDay(b) - startOfDay(a)) / DAY);
  }

  /** Status of a due date relative to now. */
  function status(due, now) {
    now = now || new Date();
    if (!due) return { state: 'ok', days: Infinity, label: 'No date' };
    const days = daysBetween(now, due);
    if (days < 0) {
      const n = -days;
      return { state: 'overdue', days, label: n + ' day' + (n === 1 ? '' : 's') + ' overdue' };
    }
    if (days === 0) return { state: 'today', days, label: 'Due today' };
    if (days === 1) return { state: 'soon', days, label: 'Due tomorrow' };
    return { state: days <= 3 ? 'soon' : 'ok', days, label: 'Due in ' + days + ' days' };
  }

  function ago(date, now) {
    if (!date) return 'never';
    const n = daysBetween(date, now || new Date());
    if (n <= 0) return 'today';
    if (n === 1) return 'yesterday';
    if (n < 14) return n + ' days ago';
    if (n < 60) return Math.round(n / 7) + ' weeks ago';
    return Math.round(n / 30) + ' months ago';
  }

  const UNIT_WORD = { days: 'day', weeks: 'week', months: 'month' };
  function freqLabel(f) {
    if (!f) return '';
    const w = UNIT_WORD[f.unit] || f.unit;
    if (Number(f.value) === 1) return f.unit === 'days' ? 'Every day' : 'Every ' + w;
    if (f.unit === 'weeks' && Number(f.value) === 2) return 'Every fortnight';
    return 'Every ' + f.value + ' ' + w + 's';
  }

  function fmtDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  /** Date -> 'YYYY-MM-DD' (local) for <input type=date>. */
  function toInput(d) {
    const x = new Date(d);
    return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  }
  /** 'YYYY-MM-DD' -> local Date at midday (avoids timezone edge cases). */
  function fromInput(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0);
  }

  return { DAY, startOfDay, addInterval, daysBetween, status, ago, freqLabel, fmtDate, toInput, fromInput };
});
