'use strict';
const booking = (() => {
  function localDate(now = new Date()) {
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function amount(raw) {
    const text = String(raw).trim().replace(/\s*€$/, '');
    if (!/^(?:\d+(?:[,.]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2}|[,.]\d{1,2})$/.test(text)) return NaN;
    const value = Number(text.includes(',') ? text.replaceAll('.', '').replace(',', '.') : text);
    return Number.isSafeInteger(Math.round(value * 100)) ? value : NaN;
  }

  // Keep the original day even after February or a short month.
  function nextDate(first, last, period, step) {
    const [year, month] = last.split('-').map(Number);
    const day = Number(first.slice(-2));
    const offset = month - 1 + step * (period === 'jährlich' ? 12 : 1);
    const limit = new Date(Date.UTC(year, offset + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, offset, Math.min(day, limit))).toISOString().slice(0, 10);
  }
  return {localDate, amount, nextDate};
})();
if (typeof module !== 'undefined') module.exports = booking;
