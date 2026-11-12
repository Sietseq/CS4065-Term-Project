/**
 * The local vector index.
 *
 * Primary implementation is SQLite with the `sqlite-vec` extension: a single file on disk, no
 * server, no Docker, and prebuilt binaries for Linux, Windows, and both Intel and Apple-silicon
 * macOS. Vectors live in a `vec0` virtual table partitioned by `kind`, so the onboarding corpus
 * (`kind = "doc"`) and future conversation memory (`kind = "conversation"`) share one index while
 * remaining independently queryable and independently rebuildable.
 *
 * If the extension cannot load on a machine, `openVectorStore` falls back to an equivalent
 * brute-force JSON-file store rather than failing. At corpus scale the two are indistinguishable in
 * speed; the fallback simply does not scale to large conversation histories.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Where a vector came from. Partitioning on this keeps docs and memory separable. */
export type RecordKind = "doc" | "conversation";

export interface VectorRecord {
  id: string;
  kind: RecordKind;
  source: string;
  heading: string;
  text: string;
  embedding: number[];
}

export interface SearchHit {
  id: string;
  kind: RecordKind;
  source: string;
  heading: string;
  text: string;
  /** Cosine similarity in [-1, 1]; 1 is identical. */
  score: number;
}

export interface VectorStore {
  /** Identifies the embedding model, so a model change can invalidate the index. */
  readonly spaceId: string;
  readonly backend: "sqlite-vec" | "json";
  /** Replaces every record of one kind, leaving the other kinds untouched. */
  replaceKind(kind: RecordKind, records: VectorRecord[]): Promise<void>;
  add(records: VectorRecord[]): Promise<void>;
  search(embedding: number[], options?: { kind?: RecordKind; k?: number }): Promise<SearchHit[]>;
  count(kind?: RecordKind): Promise<number>;
  close(): Promise<void>;
}

export interface OpenStoreOptions {
  indexPath: string;
  dimensions: number;
  spaceId: string;
}

const dot = (a: number[], b: number[]): number => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
};

const norm = (a: number[]): number => Math.sqrt(dot(a, a)) || 1;

/** Cosine similarity that does not assume the inputs are unit length. */
export const cosineSimilarity = (a: number[], b: number[]): number => dot(a, b) / (norm(a) * norm(b));

// --- SQLite + sqlite-vec -------------------------------------------------------------------------

type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): Record<string, unknown> | undefined;
    all(...params: unknown[]): Record<string, unknown>[];
  };
  enableLoadExtension(enable: boolean): void;
  close(): void;
};

class SqliteVectorStore implements VectorStore {
  readonly backend = "sqlite-vec" as const;
  readonly spaceId: string;
  #db: SqliteDatabase;

  constructor(db: SqliteDatabase, spaceId: string) {
    this.#db = db;
    this.spaceId = spaceId;
  }

  static async open(options: OpenStoreOptions): Promise<SqliteVectorStore> {
    const { DatabaseSync } = await import("node:sqlite");
    const sqliteVec = await import("sqlite-vec");
    await mkdir(path.dirname(path.resolve(options.indexPath)), { recursive: true });
    const db = new DatabaseSync(options.indexPath, { allowExtension: true }) as unknown as SqliteDatabase;
    db.enableLoadExtension(true);
    sqliteVec.load(db as never);
    db.enableLoadExtension(false);

    db.exec("create table if not exists index_meta (key text primary key, value text not null)");
    const stored = db.prepare("select value from index_meta where key = 'space'").get()?.value as
      | string
      | undefined;
    const space = `${options.spaceId}#${options.dimensions}`;
    if (stored !== undefined && stored !== space) {
      // A different embedding model wrote this index. Its vectors are meaningless here.
      db.exec("drop table if exists chunks");
      db.prepare("delete from index_meta where key = 'space'").run();
    }
    db.exec(`create virtual table if not exists chunks using vec0(
      embedding float[${options.dimensions}] distance_metric=cosine,
      kind text partition key,
      chunk_id text,
      +source text,
      +heading text,
      +text text
    )`);
    db.prepare("insert or replace into index_meta(key, value) values ('space', ?)").run(space);
    return new SqliteVectorStore(db, options.spaceId);
  }

  async replaceKind(kind: RecordKind, records: VectorRecord[]): Promise<void> {
    this.#db.exec("begin");
    try {
      this.#db.prepare("delete from chunks where kind = ?").run(kind);
      this.#insert(records.filter(record => record.kind === kind));
      this.#db.exec("commit");
    } catch (error) {
      this.#db.exec("rollback");
      throw error;
    }
  }

  async add(records: VectorRecord[]): Promise<void> {
    this.#insert(records);
  }

  #insert(records: VectorRecord[]): void {
    const statement = this.#db.prepare(
      "insert into chunks(embedding, kind, chunk_id, source, heading, text) values (?, ?, ?, ?, ?, ?)",
    );
    for (const record of records) {
      statement.run(
        new Float32Array(record.embedding),
        record.kind,
        record.id,
        record.source,
        record.heading,
        record.text,
      );
    }
  }

  async search(embedding: number[], options: { kind?: RecordKind; k?: number } = {}): Promise<SearchHit[]> {
    const k = options.k ?? 4;
    const sql = options.kind
      ? "select chunk_id, kind, source, heading, text, distance from chunks where embedding match ? and k = ? and kind = ? order by distance"
      : "select chunk_id, kind, source, heading, text, distance from chunks where embedding match ? and k = ? order by distance";
    const params: unknown[] = options.kind
      ? [new Float32Array(embedding), k, options.kind]
      : [new Float32Array(embedding), k];
    return this.#db
      .prepare(sql)
      .all(...params)
      .map(row => ({
        id: String(row.chunk_id),
        kind: String(row.kind) as RecordKind,
        source: String(row.source),
        heading: String(row.heading),
        text: String(row.text),
        // vec0 reports cosine *distance*; similarity is its complement.
        score: 1 - Number(row.distance),
      }));
  }

  async count(kind?: RecordKind): Promise<number> {
    const row = kind
      ? this.#db.prepare("select count(*) as total from chunks where kind = ?").get(kind)
      : this.#db.prepare("select count(*) as total from chunks").get();
    return Number(row?.total ?? 0);
  }

  async close(): Promise<void> {
    this.#db.close();
  }
}

// --- JSON fallback -------------------------------------------------------------------------------

interface JsonIndexFile {
  space: string;
  records: VectorRecord[];
}

class JsonVectorStore implements VectorStore {
  readonly backend = "json" as const;
  readonly spaceId: string;
  #filePath: string;
  #records: VectorRecord[];
  #space: string;

  private constructor(filePath: string, space: string, spaceId: string, records: VectorRecord[]) {
    this.#filePath = filePath;
    this.#space = space;
    this.spaceId = spaceId;
    this.#records = records;
  }

  static async open(options: OpenStoreOptions): Promise<JsonVectorStore> {
    const filePath = `${options.indexPath}.json`;
    const space = `${options.spaceId}#${options.dimensions}`;
    await mkdir(path.dirname(path.resolve(filePath)), { recursive: true });
    let records: VectorRecord[] = [];
    try {
      const parsed = JSON.parse(await readFile(filePath, "utf8")) as JsonIndexFile;
      if (parsed.space === space) records = parsed.records;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return new JsonVectorStore(filePath, space, options.spaceId, records);
  }

  async #flush(): Promise<void> {
    const payload: JsonIndexFile = { space: this.#space, records: this.#records };
    await writeFile(this.#filePath, JSON.stringify(payload));
  }

  async replaceKind(kind: RecordKind, records: VectorRecord[]): Promise<void> {
    this.#records = [
      ...this.#records.filter(record => record.kind !== kind),
      ...records.filter(record => record.kind === kind),
    ];
    await this.#flush();
  }

  async add(records: VectorRecord[]): Promise<void> {
    this.#records.push(...records);
    await this.#flush();
  }

  async search(embedding: number[], options: { kind?: RecordKind; k?: number } = {}): Promise<SearchHit[]> {
    return this.#records
      .filter(record => !options.kind || record.kind === options.kind)
      .map(record => ({
        id: record.id,
        kind: record.kind,
        source: record.source,
        heading: record.heading,
        text: record.text,
        score: cosineSimilarity(embedding, record.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, options.k ?? 4);
  }

  async count(kind?: RecordKind): Promise<number> {
    return this.#records.filter(record => !kind || record.kind === kind).length;
  }

  async close(): Promise<void> {
    // Nothing to release; every write is already flushed.
  }
}

/**
 * Opens the index, preferring `sqlite-vec` and falling back to the JSON store when the extension is
 * unavailable. The fallback is reported through `backend` so callers can surface which one is live.
 */
export async function openVectorStore(options: OpenStoreOptions): Promise<VectorStore> {
  try {
    return await SqliteVectorStore.open(options);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[agent] sqlite-vec unavailable (${reason}); using the JSON vector index instead.`);
    return await JsonVectorStore.open(options);
  }
}
