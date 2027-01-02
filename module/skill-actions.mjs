/**
 * Skill actions available from character sheets.
 */
export const skillActions = new Map([
  ["MaintainBalance", { skill: "acr", ability: "dex", activation: "action", proneOnFailure: true }],
  ["CatFall", { skill: "acr", ability: "dex", activation: "reaction", proficient: true }],
  ["SqueezeThrough", { skill: "acr", ability: "dex", activation: "action", proficient: true }]
]);

/**
 * Whether an actor can use a skill action.
 */
export function canUseSkillAction(actor, action) {
  return !!actor?.isOwner && (!action.proficient || (actor.system.skills?.[action.skill]?.value >= 1));
}

/**
 * Use a temporary feature with a native Check activity, without adding it to the actor's items.
 */
export async function useSkillAction(actor, key, dc, event) {
  const action = skillActions.get(key);
  if ( !action || !canUseSkillAction(actor, action) ) return;

  const id = foundry.utils.randomID();
  const activityId = foundry.utils.randomID();
  const name = game.i18n.localize(`N5EB.SkillAction.${key}.Label`);
  const description = game.i18n.localize(`N5EB.SkillAction.${key}.Description`);
  const html = `<p>${foundry.utils.escapeHTML(description)}</p>`;
  const item = new Item.implementation({
    _id: id, name, type: "feat", img: CONFIG.DND5E.skills[action.skill].icon,
    flags: { n5eb: { skillAction: key } },
    system: {
      description: { value: html, chat: html },
      activities: {
        [activityId]: {
          _id: activityId, type: "check",
          activation: { type: action.activation, value: 1 },
          check: { ability: action.ability, associated: [action.skill], dc: { formula: dc ? String(dc) : "" } }
        }
      }
    }
  }, { parent: actor });
  item.prepareFinalAttributes();

  // Chat needs a copy of the source to resolve the temporary feature after it goes out of scope.
  return item.system.activities.get(activityId).use({ event }, {}, {
    data: { flags: { n5eb: { item: { data: item.toObject() } } } }
  });
}

/**
 * Roll a skill action for the character who used it and resolve any explicit failed-check effect.
 */
export async function rollSkillAction(actor, action, target, event, messageId) {
  if ( !canUseSkillAction(actor, action) ) return;
  const rolls = await actor.rollSkill({ event, target, ability: action.ability, skill: action.skill }, {
    options: { chooseAbility: false }
  }, { data: { flags: { n5eb: { originatingMessage: messageId } } } });
  if ( action.proneOnFailure && rolls?.[0]?.isFailure ) {
    await actor.toggleStatusEffect("prone", { active: true });
  }
}
