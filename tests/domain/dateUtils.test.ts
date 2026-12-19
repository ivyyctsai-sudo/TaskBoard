import { describe, it, expect } from 'vitest';
import {
  addDays,
  formatShortDate,
  getDayOfWeekTaipei,
  getNowIsoTaipei,
  getOverdueDays,
  getQuickDatePreset,
  getTodayTaipei,
} from '../../src/domain/dateUtils';

describe('dateUtils', () => {
  it('computes YYYY-MM-DD in Asia/Taipei regardless of UTC boundary', () => {
    // 2026-12-13 17:30:00 UTC is 2026-12-14 01:30:00 in Asia/Taipei (+08:00)
    const utcDate = new Date('2026-12-13T17:30:00.000Z');
    expect(getTodayTaipei(utcDate)).toBe('2026-12-14');
    expect(getNowIsoTaipei(utcDate)).toBe('2026-12-14T01:30:00+08:00');
  });

  it('computes day of week correctly in Taipei', () => {
    // 2026-12-13 is Sunday (0), 2026-12-18 is Friday (5), 2026-12-19 is Saturday (6)
    expect(getDayOfWeekTaipei('2026-12-13')).toBe(0);
    expect(getDayOfWeekTaipei('2026-12-14')).toBe(1);
    expect(getDayOfWeekTaipei('2026-12-18')).toBe(5);
    expect(getDayOfWeekTaipei('2026-12-19')).toBe(6);
  });

  it('computes overdue days accurately', () => {
    expect(getOverdueDays('', '2026-12-13')).toBeNull();
    expect(getOverdueDays('2026-12-11', '2026-12-13')).toBe(2);
    expect(getOverdueDays('2026-12-13', '2026-12-13')).toBe(0);
    expect(getOverdueDays('2026-12-16', '2026-12-13')).toBe(-3);
  });

  it('adds days cleanly across month/year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('calculates quick date presets including Friday and weekend boundaries', () => {
    // Sunday 2026-12-13
    expect(getQuickDatePreset('today', '2026-12-13')).toBe('2026-12-13');
    expect(getQuickDatePreset('tomorrow', '2026-12-13')).toBe('2026-12-14');
    expect(getQuickDatePreset('plus3', '2026-12-13')).toBe('2026-12-16');
    expect(getQuickDatePreset('this_friday', '2026-12-13')).toBe('2026-12-18');
    expect(getQuickDatePreset('next_monday', '2026-12-13')).toBe('2026-12-14');

    // Monday 2026-12-14
    expect(getQuickDatePreset('this_friday', '2026-12-14')).toBe('2026-12-18');
    expect(getQuickDatePreset('next_monday', '2026-12-14')).toBe('2026-12-21');

    // Friday 2026-12-18
    expect(getQuickDatePreset('this_friday', '2026-12-18')).toBe('2026-12-18');
    expect(getQuickDatePreset('next_monday', '2026-12-18')).toBe('2026-12-21');

    // Saturday 2026-12-19
    expect(getQuickDatePreset('this_friday', '2026-12-19')).toBe('2026-12-25');
    expect(getQuickDatePreset('next_monday', '2026-12-19')).toBe('2026-12-21');
  });

  it('formats short dates for display', () => {
    expect(formatShortDate('2026-12-18')).toBe('12/18');
    expect(formatShortDate('')).toBe('');
  });
});
