import { CLASSMOD_ARTS_MECHANICAL_RANK, isClassmodArtItem } from "../../classmod-arts.mjs";

/** Migrations also run on partial updates. Leave absent fields to the schema. */
export function migrateJutsuRank(source, SpellData) {
  if ( isClassmodArtItem(source) ) {
    source.rank = CLASSMOD_ARTS_MECHANICAL_RANK;
    source.level = SpellData.levelForRank(source.rank);
    return;
  }
  if ( !Object.hasOwn(source, "rank") && !Object.hasOwn(source, "level") ) return;
  source.rank = SpellData.resolveRank(source.rank, source.level) ?? "d";
}

/** Read the original item before converting it into an embedded document. */
export function droppedRank(item, SpellData) {
  if ( isClassmodArtItem(item) ) return CLASSMOD_ARTS_MECHANICAL_RANK;
  return SpellData.resolveRank(item.system?.rank, item.system?.level);
}

/** Match only new copies by their assigned IDs, even when a creation is skipped. */
export function snapshotJutsuDrops(items, SpellData) {
  const copies = new Map();
  for ( const item of items ) {
    if ( (item.type !== "spell") || !item._id ) continue;
    copies.set(item._id, { rank: droppedRank(item, SpellData), jutsu: item.system.jutsu });
  }
  return copies;
}

/** Repair the pair together if creation changed the rank or compatibility level. */
export function droppedRankChanges(item, rank, SpellData) {
  if ( !rank ) return {};
  const level = SpellData.levelForRank(rank);
  if ( (item.system.rank === rank) && (item.system.level === level) ) return {};
  return { "system.rank": rank, "system.level": level };
}
