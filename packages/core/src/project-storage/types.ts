import type { OdProject } from '@orizont3d/core/project/model';
import type { ProjectIssue } from '../project/validate';

export type StorageKind = 'file' | 'idb' | 'server';

/** What the list of saved projects shows (a name, a date, a size) without opening the projects. */
export interface SavedProjectInfo {
  id: string;
  title: string;
  place: string;
  /** The schema version the project was written with (older than PROJECT_VERSION: the next save keeps the old one as a version). */
  version: number;
  /** ISO date of the last save. */
  updatedAt: string;
  /** Size in bytes: the project text plus the layer files kept apart. */
  bytes: number;
  layers: number;
}

export interface VersionInfo { at: string; bytes: number; reason: 'manual' | 'before-migration' }

export interface SaveOptions {
  /** Update this saved project; without it a new one is made (the id comes back in the result). */
  id?: string;
  /** Keep this save as a version too (the last few are kept). */
  snapshot?: boolean;
  /** Keep the features of the layers (default). Off: names, styles and counts only. */
  includeData?: boolean;
}

export interface LoadResult {
  project: OdProject;
  warnings: ProjectIssue[];
  /** The migrations that ran on the way in (empty: the project was current). */
  migrated: string[];
}

export interface QuotaInfo { used: number | null; available: number | null; persisted: boolean | null }

export type StorageErrorCode = 'unavailable' | 'quota' | 'not-found' | 'invalid' | 'newer-version' | 'unsupported' | 'failed'
  // A newer copy is there (412), or the session ended (401)
  | 'conflict' | 'signed-out';

/** Every failure of a store is one of these: private window and blocked storage ('unavailable'), full disk or quota
 *  ('quota'), a file that is not a project ('invalid'), a project from a newer app ('newer-version'). */
export class ProjectStorageError extends Error {
  readonly code: StorageErrorCode;
  readonly issues: ProjectIssue[];
  constructor(code: StorageErrorCode, message: string, issues: ProjectIssue[] = []) { super(message); this.name = 'ProjectStorageError'; this.code = code; this.issues = issues; }
}

export interface ProjectStorage {
  readonly kind: StorageKind;
  /** False when the adapter cannot work here (private window, blocked storage, no server yet). Never throws. */
  available(): Promise<boolean>;
  list(): Promise<SavedProjectInfo[]>;
  /** Passes through `migrate()` and the project's own checks. */
  load(id: string): Promise<LoadResult>;
  save(p: OdProject, opts?: SaveOptions): Promise<SavedProjectInfo>;
  remove(id: string): Promise<void>;
  versions(id: string): Promise<VersionInfo[]>;
  loadVersion(id: string, at: string): Promise<LoadResult>;
  quota(): Promise<QuotaInfo>;
}

/** One step of a schema upgrade, `from` to `from + 1`, a pure function over the parsed JSON. */
export interface Migration { from: number; to: number; describe: string; run(doc: Record<string, unknown>): Record<string, unknown> }

export interface MigrationResult {
  ok: boolean;
  /** The migrated copy (the input is never changed); on failure the untouched copy. */
  doc: unknown;
  from: number | null;
  to: number | null;
  applied: string[];
  issues: string[];
}
