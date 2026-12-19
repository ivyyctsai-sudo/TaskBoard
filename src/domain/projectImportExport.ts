import type { Priority, Project, ProjectStatus, StatusLog, Task } from '../types/models';
import { formatStatusNoteWithTag, sortStatusLogsDesc } from './statusLogs';

const CSV_COLUMNS = [
  'id',
  'name',
  'status',
  'priority',
  'systems',
  'people',
  'departments',
  'background',
  'objective',
  'scope_and_plan',
  'progress',
  'description',
  'latest_status',
  'latest_status_at',
  'created_at',
  'updated_at',
] as const;

const HEADER_ALIASES: Record<string, keyof Project> = {
  id: 'id',
  name: 'name',
  專案名稱: 'name',
  status: 'status',
  狀態: 'status',
  priority: 'priority',
  優先級: 'priority',
  systems: 'systems',
  系統: 'systems',
  people: 'people',
  人員: 'people',
  departments: 'departments',
  部門: 'departments',
  background: 'background',
  專案背景: 'background',
  objective: 'objective',
  專案目標: 'objective',
  scope_and_plan: 'scope_and_plan',
  'scope & plan': 'scope_and_plan',
  範圍與計畫: 'scope_and_plan',
  progress: 'progress',
  整體進度: 'progress',
  description: 'description',
  備註: 'description',
  latest_status: 'latest_status',
  latest_status_at: 'latest_status_at',
};

function escapeCsvCell(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function splitCsvTags(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  if (typeof val !== 'string') return [];
  return val
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Export projects list to formatted JSON string. */
export function exportProjectsToJson(projects: Project[]): string {
  return JSON.stringify(projects, null, 2);
}

/** Export projects list to RFC-4180 CSV with UTF-8 BOM for clean Excel opening. */
export function exportProjectsToCsv(projects: Project[]): string {
  const headerLine = CSV_COLUMNS.join(',');
  const rows = projects.map((prj) =>
    CSV_COLUMNS.map((col) => {
      const raw = prj[col];
      const strVal = Array.isArray(raw) ? raw.join(',') : String(raw ?? '');
      return escapeCsvCell(strVal);
    }).join(','),
  );
  return `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
}

/** Export a single project with its 4 baseline fields, status timeline, and open issues to Markdown. */
export function exportProjectToMarkdown(
  project: Project,
  openIssues: Task[],
  logs: StatusLog[],
): string {
  const lines: string[] = [
    `# ${project.name}`,
    '',
    `- **狀態**：${project.status}｜**優先級**：${project.priority}`,
  ];
  if (project.systems.length > 0) lines.push(`- **關聯系統**：${project.systems.join('、')}`);
  if (project.people.length > 0) lines.push(`- **相關人員**：${project.people.join('、')}`);
  if (project.departments.length > 0) lines.push(`- **相關部門**：${project.departments.join('、')}`);

  if (project.background?.trim()) lines.push('', '## Background', project.background.trim());
  if (project.objective?.trim()) lines.push('', '## Objective', project.objective.trim());
  if (project.scope_and_plan?.trim()) lines.push('', '## Scope & Plan', project.scope_and_plan.trim());
  if (project.progress?.trim()) lines.push('', '## Progress', project.progress.trim());
  if (project.description?.trim()) lines.push('', '## 備註', project.description.trim());

  const sortedLogs = sortStatusLogsDesc(logs);
  if (sortedLogs.length > 0) {
    lines.push('', '## 狀態更新歷史');
    for (const log of sortedLogs) {
      lines.push(`- \`${log.log_date}\` ${formatStatusNoteWithTag(log.note, log.tag)}`);
    }
  }

  lines.push('', `## 待決議 Issues (${openIssues.length})`);
  if (openIssues.length === 0) {
    lines.push('- 目前無待決議 Issues');
  } else {
    for (const issue of openIssues) {
      const latest = issue.latest_status ? ` — ${issue.latest_status}` : '';
      lines.push(`- **[${issue.priority}] ${issue.title}**${latest}`);
    }
  }

  return lines.join('\n');
}

/** Parse RFC-4180 CSV text (supporting quoted commas, doubled quotes, and multiline fields). */
export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function normalizePriority(val: unknown): Priority {
  return val === 'high' || val === 'low' ? val : 'medium';
}

function normalizeProjectStatus(val: unknown): ProjectStatus {
  return val === 'on_hold' || val === 'completed' ? val : 'active';
}

function normalizeProjectRecord(raw: Record<string, unknown>, rowIndex: number): {
  item?: Partial<Project>;
  error?: string;
} {
  const name = String(raw.name ?? '').trim();
  if (!name) {
    return { error: `第 ${rowIndex + 1} 筆資料缺少專案名稱 (name)` };
  }
  return {
    item: {
      id: raw.id ? String(raw.id).trim() : '',
      name,
      status: normalizeProjectStatus(raw.status),
      priority: normalizePriority(raw.priority),
      systems: splitCsvTags(raw.systems),
      people: splitCsvTags(raw.people),
      departments: splitCsvTags(raw.departments),
      background: String(raw.background ?? ''),
      objective: String(raw.objective ?? ''),
      scope_and_plan: String(raw.scope_and_plan ?? ''),
      progress: String(raw.progress ?? ''),
      description: String(raw.description ?? ''),
      latest_status: String(raw.latest_status ?? ''),
      latest_status_at: String(raw.latest_status_at ?? ''),
    },
  };
}

/** Parse uploaded JSON or CSV text into validated Partial<Project> items for import preview. */
export function parseProjectsImport(rawText: string): {
  format: 'json' | 'csv';
  items: Partial<Project>[];
  errors: string[];
} {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { format: 'json', items: [], errors: ['匯入內容為空'] };
  }

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { projects?: unknown[] }).projects)
          ? (parsed as { projects: unknown[] }).projects
          : [parsed];

      const items: Partial<Project>[] = [];
      const errors: string[] = [];
      list.forEach((entry, idx) => {
        if (!entry || typeof entry !== 'object') {
          errors.push(`第 ${idx + 1} 筆 JSON 格式無效`);
          return;
        }
        const res = normalizeProjectRecord(entry as Record<string, unknown>, idx);
        if (res.error) errors.push(res.error);
        else if (res.item) items.push(res.item);
      });
      return { format: 'json', items, errors };
    } catch (err) {
      return { format: 'json', items: [], errors: [`JSON 解析失敗：${String(err)}`] };
    }
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    return { format: 'csv', items: [], errors: ['CSV 至少須包含標題列與一筆資料列'] };
  }

  const headers = rows[0].map((h) => HEADER_ALIASES[h.trim().toLowerCase()] || HEADER_ALIASES[h.trim()]);
  const items: Partial<Project>[] = [];
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const obj: Record<string, unknown> = {};
    headers.forEach((key, colIdx) => {
      if (key) obj[key] = rows[r][colIdx] ?? '';
    });
    const res = normalizeProjectRecord(obj, r - 1);
    if (res.error) errors.push(res.error);
    else if (res.item) items.push(res.item);
  }

  return { format: 'csv', items, errors };
}

/** Merge imported projects into existing projects via append or upsert_by_id mode. */
export function mergeImportedProjects(
  existing: Project[],
  incoming: Partial<Project>[],
  mode: 'append' | 'upsert_by_id',
  nowIso: string,
  idGen: () => string = () => `prj_${crypto.randomUUID()}`,
): { merged: Project[]; addedCount: number; updatedCount: number } {
  const result = existing.map((p) => ({ ...p }));
  const byIdIndex = new Map<string, number>();
  result.forEach((p, idx) => byIdIndex.set(p.id, idx));

  let addedCount = 0;
  let updatedCount = 0;

  for (const inc of incoming) {
    const incId = (inc.id || '').trim();
    if (mode === 'upsert_by_id' && incId && byIdIndex.has(incId)) {
      const idx = byIdIndex.get(incId)!;
      const cur = result[idx];
      result[idx] = {
        ...cur,
        ...inc,
        id: cur.id,
        systems: inc.systems ?? cur.systems,
        people: inc.people ?? cur.people,
        departments: inc.departments ?? cur.departments,
        updated_at: nowIso,
      };
      updatedCount += 1;
      continue;
    }

    const assignedId = mode === 'upsert_by_id' && incId ? incId : idGen();
    const created: Project = {
      id: assignedId,
      name: inc.name || '未命名專案',
      status: inc.status || 'active',
      priority: inc.priority || 'medium',
      systems: inc.systems || [],
      people: inc.people || [],
      departments: inc.departments || [],
      background: inc.background || '',
      objective: inc.objective || '',
      scope_and_plan: inc.scope_and_plan || '',
      progress: inc.progress || '',
      description: inc.description || '',
      latest_status: inc.latest_status || '',
      latest_status_at: inc.latest_status_at || '',
      created_at: inc.created_at || nowIso,
      updated_at: nowIso,
    };
    byIdIndex.set(assignedId, result.length);
    result.push(created);
    addedCount += 1;
  }

  return { merged: result, addedCount, updatedCount };
}
