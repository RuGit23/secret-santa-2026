import fs from 'node:fs/promises';
import path from 'node:path';

export type CollectionName =
  | 'admin'
  | 'event'
  | 'participants'
  | 'assignments'
  | 'audit-logs';

const ALLOWED_COLLECTIONS: ReadonlySet<CollectionName> = new Set([
  'admin',
  'event',
  'participants',
  'assignments',
  'audit-logs',
]);

export interface StorageAdapter {
  read<T>(collection: CollectionName, defaultValue: T): Promise<T>;
  write<T>(collection: CollectionName, data: T): Promise<void>;
  createBackup(label: string): Promise<string>;
}

export class LocalJsonStorageAdapter implements StorageAdapter {
  private readonly dataDir: string;
  private readonly backupDir: string;
  private readonly writeQueues = new Map<CollectionName, Promise<void>>();

  constructor(dataDir: string) {
    this.dataDir = path.resolve(dataDir);
    this.backupDir = path.join(this.dataDir, 'backups');
  }

  private getFilePath(collection: CollectionName): string {
    if (!ALLOWED_COLLECTIONS.has(collection)) {
      throw new Error(`Invalid collection name: ${collection}`);
    }
    const resolved = path.resolve(this.dataDir, `${collection}.json`);
    if (!resolved.startsWith(this.dataDir + path.sep)) {
      throw new Error('Path traversal detected');
    }
    return resolved;
  }

  private async ensureDirs(): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.mkdir(this.backupDir, { recursive: true });
  }

  async read<T>(collection: CollectionName, defaultValue: T): Promise<T> {
    await this.ensureDirs();
    const filePath = this.getFilePath(collection);
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        await this.write(collection, defaultValue);
        return structuredClone(defaultValue);
      }
      // Attempt recovery from latest backup if JSON is corrupted
      const recovered = await this.tryRecoverFromBackup<T>(collection);
      if (recovered !== null) {
        await this.write(collection, recovered);
        return recovered;
      }
      return structuredClone(defaultValue);
    }
  }

  async write<T>(collection: CollectionName, data: T): Promise<void> {
    const prev = this.writeQueues.get(collection) ?? Promise.resolve();
    const next = prev.then(async () => {
      await this.ensureDirs();
      const filePath = this.getFilePath(collection);
      const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      const serialized = JSON.stringify(data, null, 2);
      await fs.writeFile(tmpPath, serialized, 'utf-8');
      await fs.rename(tmpPath, filePath);
    });
    // Keep queue alive even if a write fails
    this.writeQueues.set(
      collection,
      next.catch(() => undefined)
    );
    return next;
  }

  async createBackup(label: string): Promise<string> {
    await this.ensureDirs();
    const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '_');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const targetDir = path.join(this.backupDir, `${stamp}_${safeLabel}`);
    await fs.mkdir(targetDir, { recursive: true });

    for (const col of ALLOWED_COLLECTIONS) {
      const src = this.getFilePath(col);
      try {
        await fs.access(src);
        await fs.copyFile(src, path.join(targetDir, `${col}.json`));
      } catch {
        // Skip missing files
      }
    }
    return targetDir;
  }

  private async tryRecoverFromBackup<T>(collection: CollectionName): Promise<T | null> {
    try {
      const entries = await fs.readdir(this.backupDir, { withFileTypes: true });
      const dirs = entries
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
        .reverse();

      for (const dir of dirs) {
        const candidate = path.join(this.backupDir, dir, `${collection}.json`);
        try {
          const raw = await fs.readFile(candidate, 'utf-8');
          return JSON.parse(raw) as T;
        } catch {
          continue;
        }
      }
    } catch {
      // No backups available
    }
    return null;
  }
}
