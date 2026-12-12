import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { tableExists } from "#src/project-storage/schema.js";

/**
 * 本仓 26.5.x 的项目实体（projects/project_roots + tasks 三列）迁移到上游 v4 虚拟项目栈。
 *
 * 上游 v4 的 projects/project_roots 是超集：缺 position/deleted 等列，直接复用旧表会让
 * project-storage 的 0005_projects 在旧形状上执行失败。这里先把旧表改名，让上游按自己的
 * schema 建表并从 settings 重建项目；随后 0011 迁移把旧项目的用户命名、置顶、额外 root
 * 与 tasks.project_id 归属补回去，最后删除旧表。
 */

const LEGACY_PROJECTS_TABLE = "legacy_yazcode_projects_v4";
const LEGACY_ROOTS_TABLE = "legacy_yazcode_project_roots_v4";

interface LegacyProjectRow {
  project_id: string;
  host_id: string;
  name: string;
  default_name: string | null;
  pinned: number;
  created_at: number;
  updated_at: number;
}

interface LegacyRootRow {
  project_id: string;
  root_path: string;
  position: number;
  is_primary: number;
}

interface ProjectRow {
  project_id: string;
  host_id: string;
  name: string;
  position: number;
  pinned: number;
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some(
    (entry) => entry.name === column,
  );
}

/** 在任何上游 project-storage 迁移之前调用；幂等，重复启动不会二次改名。 */
export function renameLegacyYazcodeProjectTables(db: DatabaseSync): void {
  if (!tableExists(db, "projects") || tableExists(db, LEGACY_PROJECTS_TABLE)) return;
  // 已经是上游形状（含 position）时无需迁移。
  if (hasColumn(db, "projects", "position")) return;
  if (tableExists(db, "project_roots")) {
    db.exec(`ALTER TABLE project_roots RENAME TO ${LEGACY_ROOTS_TABLE}`);
  }
  db.exec(`ALTER TABLE projects RENAME TO ${LEGACY_PROJECTS_TABLE}`);
}

function projectKey(hostId: string, roots: readonly string[]): string {
  return `${hostId}\0${[...roots].sort().join("\0")}`;
}

function ensureHost(db: DatabaseSync, hostId: string): void {
  db.prepare(
    "INSERT OR IGNORE INTO hosts(host_id,kind,position) VALUES(?,?,(SELECT count(*) FROM hosts))",
  ).run(hostId, hostId === "local" ? "local" : "server");
}

/** 上游 project-storage 迁移完成后调用；把旧项目实体并入虚拟项目栈并删除旧表。 */
export function importLegacyYazcodeProjects(db: DatabaseSync): void {
  if (!tableExists(db, LEGACY_PROJECTS_TABLE)) return;

  const legacyProjects = db
    .prepare(
      `SELECT project_id, host_id, name, default_name, pinned, created_at, updated_at
       FROM ${LEGACY_PROJECTS_TABLE} ORDER BY created_at, project_id`,
    )
    .all() as unknown as LegacyProjectRow[];
  const legacyRoots = (
    tableExists(db, LEGACY_ROOTS_TABLE)
      ? (db
          .prepare(
            `SELECT project_id, root_path, position, is_primary
             FROM ${LEGACY_ROOTS_TABLE} ORDER BY position, root_path`,
          )
          .all() as unknown as LegacyRootRow[])
      : []
  ).reduce((map, row) => {
    const roots = map.get(row.project_id) ?? [];
    roots.push(row);
    map.set(row.project_id, roots);
    return map;
  }, new Map<string, LegacyRootRow[]>());

  const existing = db
    .prepare(
      "SELECT project_id, host_id, name, position, pinned FROM projects WHERE deleted=0",
    )
    .all() as unknown as ProjectRow[];
  const existingRoots = new Map<string, string[]>();
  for (const row of db
    .prepare("SELECT project_id, root_path FROM project_roots ORDER BY position")
    .all() as { project_id: string; root_path: string }[]) {
    const roots = existingRoots.get(row.project_id) ?? [];
    roots.push(row.root_path);
    existingRoots.set(row.project_id, roots);
  }
  const byRoots = new Map<string, ProjectRow>();
  for (const project of existing) {
    byRoots.set(projectKey(project.host_id, existingRoots.get(project.project_id) ?? []), project);
  }
  let nextPosition = existing.reduce((max, project) => Math.max(max, project.position + 1), 0);

  for (const legacy of legacyProjects) {
    const roots = legacyRoots.get(legacy.project_id) ?? [];
    const hostId = legacy.host_id?.trim() || "local";
    ensureHost(db, hostId);
    const key = projectKey(
      hostId,
      roots.map((root) => root.root_path),
    );
    const matched = byRoots.get(key);
    if (matched) {
      // 只补用户可见事实：显式改名/置顶；目录集合与顺序沿用旧项目。
      const overridden = legacy.name.trim() !== (legacy.default_name ?? "").trim();
      db.prepare(
        `UPDATE projects SET name=?, name_overridden=?, pinned=?, updated_at=?
         WHERE project_id=?`,
      ).run(
        overridden ? legacy.name : matched.name,
        overridden ? 1 : 0,
        legacy.pinned ? 1 : 0,
        legacy.updated_at,
        matched.project_id,
      );
      db.prepare("UPDATE tasks SET project_id=? WHERE project_id=?").run(
        matched.project_id,
        legacy.project_id,
      );
      continue;
    }

    const projectId = randomUUID();
    db.prepare(
      `INSERT INTO projects(project_id,host_id,name,name_overridden,position,pinned,deleted,created_at,updated_at)
       VALUES(?,?,?,?,?,?,0,?,?)`,
    ).run(
      projectId,
      hostId,
      legacy.name,
      legacy.name.trim() !== (legacy.default_name ?? "").trim() ? 1 : 0,
      nextPosition++,
      legacy.pinned ? 1 : 0,
      legacy.created_at,
      legacy.updated_at,
    );
    roots.forEach((root, index) => {
      db.prepare(
        "INSERT OR IGNORE INTO project_roots(project_id,root_path,position,is_primary) VALUES(?,?,?,?)",
      ).run(projectId, root.root_path, index, index === 0 ? 1 : 0);
    });
    db.prepare("UPDATE tasks SET project_id=? WHERE project_id=?").run(
      projectId,
      legacy.project_id,
    );
  }

  db.exec(`DROP TABLE IF EXISTS ${LEGACY_ROOTS_TABLE}`);
  db.exec(`DROP TABLE IF EXISTS ${LEGACY_PROJECTS_TABLE}`);
}
