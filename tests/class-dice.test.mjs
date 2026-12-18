import assert from "node:assert/strict";
import test from "node:test";
import HitDice from "../module/documents/actor/hit-dice.mjs";
import ChakraDice from "../module/documents/actor/chakra-dice.mjs";

for ( const [key, Pool] of [["hd", HitDice], ["cd", ChakraDice]] ) {
  test(key + " stays live across early actor reads and class finalization", () => {
    const dice = { denomination: "d8", spent: 2, additional: "@prof" };
    const other = { denomination: "d8", max: 3, value: 1 };
    const actor = { classes: {
      first: { system: { levels: 7, [key]: dice } },
      second: { system: { levels: 3, [key]: other } }
    } };
    const pool = new Pool(actor);
    assert.deepEqual([pool.value, pool.max, pool.bySize.d8], [6, 10, 6]);
    Object.assign(dice, { additional: 4, max: 11, value: 9 });
    assert.deepEqual([pool.value, pool.max, pool.bySize.d8], [10, 14, 10]);
    Object.assign(dice, { max: NaN, value: NaN, spent: 12 });
    assert.deepEqual([pool.value, pool.max, pool.bySize.d8], [1, 14, 1]);
    Object.assign(dice, { max: 11, value: 0 });
    assert.equal(pool.value, 1);
    assert.equal(new Pool({ classes: {} }).max, 0);
  });
}
