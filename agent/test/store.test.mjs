import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cosineSimilarity, openVectorStore } from "../src/store.ts";

const record = (id, kind, embedding) => ({
  id, kind, source: "Handbook", heading: id, text: `text for ${id}`, embedding,
});

async function withStore(run, options = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "contoso-index-"));
  const store = await openVectorStore({
    indexPath: path.join(dir, "corpus.db"),
    dimensions: 3,
    spaceId: "test:fake",
    ...options,
  });
  try {
    return await run(store, dir);
  } finally {
    await store.close();
    await rm(dir, { recursive: true, force: true });
  }
}

test("cosine similarity is scale invariant", () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [5, 0, 0]) - 1) < 1e-9);
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [0, 2, 0])) < 1e-9);
});

test("search ranks by similarity and reports scores, not distances", async () => {
  await withStore(async store => {
    await store.replaceKind("doc", [
      record("notice", "doc", [1, 0, 0]),
      record("balance", "doc", [0, 1, 0]),
      record("coverage", "doc", [0, 0, 1]),
    ]);
    const hits = await store.search([0.9, 0.1, 0], { kind: "doc", k: 2 });
    assert.deepEqual(hits.map(hit => hit.id), ["notice", "balance"]);
    assert.ok(hits[0].score > hits[1].score, "hits must be ordered by descending similarity");
    assert.ok(hits[0].score > 0.9 && hits[0].score <= 1, `unexpected similarity ${hits[0].score}`);
    assert.equal(hits[0].text, "text for notice");
  });
});

test("rebuilding the documents leaves conversation memory intact", async () => {
  await withStore(async store => {
    await store.replaceKind("doc", [record("notice", "doc", [1, 0, 0])]);
    await store.add([record("turn-1", "conversation", [1, 0, 0])]);
    assert.equal(await store.count("doc"), 1);
    assert.equal(await store.count("conversation"), 1);

    await store.replaceKind("doc", [record("notice", "doc", [1, 0, 0]), record("overlap", "doc", [0, 1, 0])]);
    assert.equal(await store.count("doc"), 2, "documents should be replaced");
    assert.equal(await store.count("conversation"), 1, "conversation memory must survive a re-ingest");

    const docOnly = await store.search([1, 0, 0], { kind: "doc", k: 5 });
    assert.ok(docOnly.every(hit => hit.kind === "doc"), "kind filter leaked other partitions");
  });
});

test("an index written by a different embedding model is discarded, not reused", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "contoso-index-"));
  const indexPath = path.join(dir, "corpus.db");
  try {
    const first = await openVectorStore({ indexPath, dimensions: 3, spaceId: "model-a" });
    await first.replaceKind("doc", [record("notice", "doc", [1, 0, 0])]);
    assert.equal(await first.count("doc"), 1);
    await first.close();

    const second = await openVectorStore({ indexPath, dimensions: 3, spaceId: "model-b" });
    assert.equal(await second.count("doc"), 0, "vectors from another embedding space must not be reused");
    await second.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
