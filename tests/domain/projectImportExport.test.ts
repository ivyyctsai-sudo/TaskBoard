import { describe, it, expect } from 'vitest';
import {
  exportProjectToMarkdown,
  exportProjectsToCsv,
  exportProjectsToJson,
  mergeImportedProjects,
  parseProjectsImport,
} from '../../src/domain/projectImportExport';
import type { Project } from '../../src/types/models';

const sampleProject: Project = {
  id: 'prj_1',
  name: '結帳重構專案',
  status: 'active',
  priority: 'high',
  systems: ['OMS', '金流系統'],
  people: ['Alex', 'Bella'],
  departments: ['RD', 'QA'],
  background: '既有轉換率偏低，且對帳常出現異常',
  objective: '提升成功率至 99.5%',
  scope_and_plan: 'Phase 1: API\nPhase 2: "自動補帳"',
  progress: '65% UAT 中',
  description: '重點專案',
  latest_status: '完成首輪壓測',
  latest_status_at: '2026-12-13',
  created_at: '2026-12-01T09:00:00+08:00',
  updated_at: '2026-12-13T18:00:00+08:00',
};

describe('projectImportExport', () => {
  it('round-trips projects via RFC-4180 CSV with commas, quotes, newlines, and UTF-8 BOM', () => {
    const csv = exportProjectsToCsv([sampleProject]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('background');
    expect(csv).toContain('scope_and_plan');

    const parsed = parseProjectsImport(csv);
    expect(parsed.format).toBe('csv');
    expect(parsed.errors).toEqual([]);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]).toMatchObject({
      id: 'prj_1',
      name: '結帳重構專案',
      background: '既有轉換率偏低，且對帳常出現異常',
      objective: '提升成功率至 99.5%',
      scope_and_plan: 'Phase 1: API\nPhase 2: "自動補帳"',
      progress: '65% UAT 中',
      systems: ['OMS', '金流系統'],
    });
  });

  it('imports JSON array or wrapped object and validates missing project name', () => {
    const json = exportProjectsToJson([sampleProject]);
    const parsed = parseProjectsImport(json);
    expect(parsed.format).toBe('json');
    expect(parsed.errors).toEqual([]);
    expect(parsed.items[0].name).toBe('結帳重構專案');

    const invalid = parseProjectsImport(JSON.stringify([{ background: '無名稱' }]));
    expect(invalid.errors.length).toBeGreaterThan(0);
  });

  it('supports append and upsert_by_id merge modes', () => {
    const incoming = [
      { id: 'prj_1', name: '結帳重構專案 (更新)', progress: '80%' },
      { id: '', name: '全新導入專案', background: '自動化流程' },
    ];

    const upserted = mergeImportedProjects(
      [sampleProject],
      incoming,
      'upsert_by_id',
      '2026-12-14T09:00:00+08:00',
      () => 'prj_new_1',
    );
    expect(upserted.updatedCount).toBe(1);
    expect(upserted.addedCount).toBe(1);
    expect(upserted.merged.find((p) => p.id === 'prj_1')?.progress).toBe('80%');
    expect(upserted.merged.find((p) => p.id === 'prj_new_1')?.background).toBe('自動化流程');

    const appended = mergeImportedProjects(
      [sampleProject],
      [{ id: 'prj_1', name: '複製版專案' }],
      'append',
      '2026-12-14T09:00:00+08:00',
      () => 'prj_copy_2',
    );
    expect(appended.addedCount).toBe(1);
    expect(appended.merged).toHaveLength(2);
  });

  it('exports Markdown including all 4 baseline fields', () => {
    const md = exportProjectToMarkdown(sampleProject, [], []);
    expect(md).toContain('# 結帳重構專案');
    expect(md).toContain('## Background');
    expect(md).toContain('## Objective');
    expect(md).toContain('## Scope & Plan');
    expect(md).toContain('## Progress');
  });
});
