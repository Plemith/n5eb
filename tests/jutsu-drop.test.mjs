import assert from "node:assert/strict";
import test from "node:test";
import {
  droppedRank, droppedRankChanges, migrateJutsuRank, snapshotJutsuDrops
} from "../module/data/item/jutsu-rank.mjs";

// Stand in for Foundry's configured spell model and its compatibility levels.
const levels = { e: 0, d: 1, c: 3, b: 5, a: 7, s: 9, art: 9 };
const model = {
  levelForRank: rank => levels[rank],
  resolveRank: (rank, level) => rank ?? Object.keys(levels).find(key => levels[key] === level)
};

for ( const [rank, level] of Object.entries(levels) ) {
  test(`first and repeat ${rank} drops survive a defaulted copy`, () => {
    const source = { type: "spell", system: { rank, level } };
    for ( const id of ["first", "second"] ) {
      const data = { ...structuredClone(source), _id: id };
      const saved = snapshotJutsuDrops([data], model);
      // Simulate creation changing the input as well as the owned document.
      Object.assign(data.system, { rank: "d", level: 1 });
      const changes = droppedRankChanges(data, saved.get(id).rank, model);
      if ( rank === "d" ) assert.deepEqual(changes, {});
      else assert.deepEqual(changes, { "system.rank": rank, "system.level": level });
      assert.deepEqual(droppedRankChanges(source, rank, model), {});
    }
    assert.deepEqual(source.system, { rank, level });
  });
}

test("unrelated updates never introduce a rank", () => {
  for ( const patch of [{}, { prepared: 1 }, { sourceItem: "class:test" }, { jutsu: { keywords: [] } }] ) {
    const before = structuredClone(patch);
    migrateJutsuRank(patch, model);
    assert.deepEqual(patch, before);
  }
  const legacy = { level: 7 };
  migrateJutsuRank(legacy, model);
  assert.equal(legacy.rank, "a");
  assert.equal(droppedRank({ type: "spell", system: { classmodIdentifier: "test", level: 9 } }, model), "art");
});

test("skipped items and reordered results cannot mix ranks", () => {
  const saved = snapshotJutsuDrops([
    { _id: "one", type: "spell", system: { rank: "c" } },
    { _id: "gear", type: "equipment" },
    { _id: "two", type: "spell", system: { rank: "s" } }
  ], model);
  assert.equal(saved.get("two").rank, "s");
  assert.equal(saved.get("one").rank, "c");
  assert.equal(saved.has("gear"), false);
});
