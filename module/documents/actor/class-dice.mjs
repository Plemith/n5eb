/**
 * Actor preparation can read dice before ClassData.prepareFinalData has
 * evaluated bonus formulas. Use the base pool until derived values exist,
 * then read the live totals, including formula bonuses and spent dice.
 */
export function classDiceCount(system, key, field) {
  const dice = system[key];
  if ( Number.isFinite(dice[field]) ) return dice[field];
  const levels = Number.isFinite(system.levels) ? system.levels : 0;
  const bonus = Number.isFinite(dice.additional) ? dice.additional : 0;
  const max = Number.isFinite(dice.max) ? dice.max : Math.max(levels + bonus, 0);
  if ( field === "max" ) return max;
  return Math.max(max - (Number.isFinite(dice.spent) ? dice.spent : 0), 0);
}
