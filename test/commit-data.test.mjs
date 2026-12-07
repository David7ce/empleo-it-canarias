import { describe, expect, it } from 'vitest';
import { DATA_PREFIX, dataSubject, plan } from '../scripts/commit-data.mjs';

const base = { branch: 'main', busy: null, changed: [' M data/offers.json'], aheadSubjects: [], hasUpstream: true, push: true };

describe('commit-data', () => {
  it('commits the data and pushes it when only data commits are pending', () => {
    expect(plan(base)).toEqual({ commit: true, push: true, reason: null });
    expect(plan({ ...base, aheadSubjects: [`${DATA_PREFIX}2026-12-06`] }).push).toBe(true);
  });

  it('never pushes the owner\'s unpublished work', () => {
    const decision = plan({ ...base, aheadSubjects: [`${DATA_PREFIX}2026-12-06`, 'feat: algo del dueño'] });
    expect(decision.commit).toBe(true);
    expect(decision.push).toBe(false);
    expect(decision.reason).toMatch(/no son de datos/);
  });

  it('does nothing off main or during a git operation', () => {
    expect(plan({ ...base, branch: 'feat/x' })).toMatchObject({ commit: false, push: false });
    expect(plan({ ...base, branch: '' }).reason).toMatch(/detached/);
    expect(plan({ ...base, busy: 'MERGE_HEAD' })).toMatchObject({ commit: false, push: false });
  });

  it('without changes it still publishes earlier data commits, and without --push it only commits', () => {
    expect(plan({ ...base, changed: [], aheadSubjects: [`${DATA_PREFIX}2026-12-06`] })).toEqual({ commit: false, push: true, reason: null });
    expect(plan({ ...base, changed: [] })).toMatchObject({ commit: false, push: false, reason: 'nada que publicar' });
    expect(plan({ ...base, push: false })).toEqual({ commit: true, push: false, reason: null });
    expect(plan({ ...base, hasUpstream: false }).push).toBe(false);
  });

  it('the subject carries the date and the number of offers', () => {
    const date = new Date('2026-12-07T08:00:00Z');
    expect(dataSubject(date, JSON.stringify({ offers: [1, 2, 3] }))).toBe(`${DATA_PREFIX}2026-12-07 (3 ofertas TIC)`);
    expect(dataSubject(date, 'no json')).toBe(`${DATA_PREFIX}2026-12-07`);
  });
});
