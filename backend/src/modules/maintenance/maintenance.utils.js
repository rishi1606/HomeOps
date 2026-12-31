/**
 * Date helper utilities for maintenance and repairs.
 */

export const formatDateYYYYMMDD = (date) => {
  if (!date) return null;
  if (typeof date === 'string') {
    const match = date.match(/^\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
  }
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Calculates the next due date based on frequency and interval.
 */
export const calculateNextDueDate = (currentDueDate, frequency, intervalValue, intervalUnit) => {
  const d = new Date(currentDueDate);
  if (isNaN(d.getTime())) {
    throw new Error('Invalid current due date');
  }

  switch (frequency) {
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'half_yearly':
      d.setMonth(d.getMonth() + 6);
      break;
    case 'yearly':
      d.setFullYear(d.getFullYear() + 1);
      break;
    case 'custom': {
      const val = parseInt(intervalValue, 10) || 1;
      const unit = (intervalUnit || 'months').toLowerCase();
      if (unit === 'days') {
        d.setDate(d.getDate() + val);
      } else if (unit === 'weeks') {
        d.setDate(d.getDate() + val * 7);
      } else if (unit === 'months') {
        d.setMonth(d.getMonth() + val);
      } else if (unit === 'years') {
        d.setFullYear(d.getFullYear() + val);
      } else {
        d.setMonth(d.getMonth() + val);
      }
      break;
    }
    default:
      d.setMonth(d.getMonth() + 1);
  }

  return formatDateYYYYMMDD(d);
};
