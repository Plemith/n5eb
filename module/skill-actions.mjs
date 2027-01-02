const ACTIONS_BY_SKILL = {
  acr: {
    MaintainBalance: { proneOnFailure: true },
    CatFall: { activation: "reaction", proficient: true },
    SqueezeThrough: { proficient: true }
  },
  ani: {
    CalmAnimal: { activation: "reaction" },
    TameAnimal: { proficient: true },
    TrainAnimal: { activation: "special", mastery: 1, dc: 25 }
  },
  ath: {
    Trip: { activation: "special" },
    Grapple: {},
    Shove: { activation: "special" },
    Disarm: { activation: "special", proficient: true }
  },
  ccl: {
    MaintainFocus: { proficient: true },
    SuppressChakra: { activation: "minute", time: 1, proficient: true },
    DrawReserves: { activation: "minute", time: 10, mastery: 1, dc: 20 }
  },
  cra: {
    BasicRepair: { activation: "minute", time: 10 },
    CraftNonChakraEnhancedItem: { activation: "special", proficient: true, utility: true },
    CraftArmorOrWeaponSeals: { activation: "special", proficient: true, utility: true },
    IdentifySeals: { activation: "reaction", proficient: true },
    SuperiorCrafting: { activation: "special", mastery: 1, utility: true },
    EnhancedValue: { activation: "special", mastery: 1, utility: true }
  },
  dec: {
    CreateDiversion: {},
    Lie: {},
    Impersonate: { activation: "special", proficient: true },
    Feint: { activation: "bonus", mastery: 1 }
  },
  ill: {
    CastGenjutsuScroll: { activation: "special", utility: true },
    ReadTheEnemyIllusions: { activation: "reaction", proficient: true, checks: [
      { skill: "ill", ability: "wis" }, { skill: "ill", ability: "int" }
    ] },
    IdentifyGenjutsu: { activation: "special", proficient: true }
  },
  ins: {
    SeeThroughLies: { activation: "reaction" },
    SenseMotive: { proficient: true }
  },
  his: {
    RecallKnowledge: { activation: "special" }
  },
  itm: {
    Coerce: { activation: "minute", time: 1 },
    Demoralize: { proficient: true }
  },
  inv: {
    Study: { activation: "minute", time: 1 },
    Research: { activation: "special", proficient: true }
  },
  med: {
    AdministerAid: { dc: 15 },
    TreatWounds: { activation: "minute", time: 10, proficient: true }
  },
  nsh: {
    CastNinjutsuScroll: { activation: "special", utility: true },
    ReadTheEnemyNinshou: { activation: "reaction", proficient: true },
    IdentifyNinjutsu: { activation: "special", proficient: true }
  },
  prc: {
    Search: {}
  },
  prf: {
    Perform: { utility: true }
  },
  per: {
    GatherInformation: { activation: "special" },
    MakeImpressionRequest: { activation: "minute", time: 1 },
    Haggle: { activation: "special", proficient: true },
    Upsell: { activation: "special", mastery: 1 }
  },
  slt: {
    PalmObject: { activation: "special" },
    Steal: { activation: "special" },
    DisableDeviceTrap: { proficient: true },
    PickLock: { activation: "special", proficient: true, utility: true }
  },
  ste: {
    Hide: {},
    Sneak: { activation: "special" }
  },
  sur: {
    SenseDirection: { activation: "special" },
    CoverTracks: { activation: "special", proficient: true, utility: true },
    Track: { activation: "special", proficient: true }
  },
  mar: {
    ReadTheEnemyMartialArts: { activation: "reaction", proficient: true, checks: [
      { skill: "ath", ability: "str" }, { skill: "mar", ability: "int" }
    ] },
    IdentifyTaijutsuBukijutsu: { activation: "special", proficient: true, checks: [
      { skill: "mar", ability: "str" }, { skill: "mar", ability: "int" }
    ] }
  }
};

/**
 * Skill action definitions keyed by the identifiers stored on temporary features.
 */
export const skillActions = new Map(Object.entries(ACTIONS_BY_SKILL).flatMap(([skill, actions]) =>
  Object.entries(actions).map(([key, action]) => [key, { skill, activation: "action", ...action }])
));

/**
 * List action identifiers for one skill in the same order as the rules.
 */
export function getSkillActionKeys(skill) {
  return Object.keys(Object.hasOwn(ACTIONS_BY_SKILL, skill) ? ACTIONS_BY_SKILL[skill] : {});
}

/**
 * List legal roll combinations, including alternative abilities or skills specified by an action.
 */
export function getSkillActionChecks(action) {
  if ( action.utility ) return [];
  return action.checks ?? [{ skill: action.skill, ability: CONFIG.DND5E.skills[action.skill].ability }];
}

/**
 * Whether an actor can use a skill action.
 */
export function canUseSkillAction(actor, action) {
  if ( !actor?.isOwner || !action ) return false;
  const training = actor.system.skills?.[action.skill];
  return (!action.proficient || (training?.value >= 1)) && (!action.mastery || (training?.mastery >= action.mastery));
}

/**
 * Use a temporary feature with a native Check or Utility activity.
 */
export async function useSkillAction(actor, key, { dc, checkIndex=0, event }={}) {
  const action = skillActions.get(key);
  if ( !action || !canUseSkillAction(actor, action) ) return;

  const id = foundry.utils.randomID();
  const activityId = foundry.utils.randomID();
  const name = game.i18n.localize(`N5EB.SkillAction.${key}.Label`);
  const description = game.i18n.localize(`N5EB.SkillAction.${key}.Description`);
  const html = description.split("\n\n").map(section => {
    return `<p>${foundry.utils.escapeHTML(section).replaceAll("\n", "<br>")}</p>`;
  }).join("");
  const checks = getSkillActionChecks(action);
  const check = checks[checkIndex] ?? checks[0];
  const target = action.dc ?? (Number.isInteger(dc) && (dc > 0) ? dc : null);
  const activity = {
    _id: activityId, type: check ? "check" : "utility",
    activation: { type: action.activation, value: action.time ?? 1 }
  };
  if ( check ) activity.check = {
    ability: check.ability, associated: [check.skill], dc: { formula: target ? String(target) : "" }
  };
  const item = new Item.implementation({
    _id: id, name, type: "feat", img: CONFIG.DND5E.skills[action.skill].icon,
    flags: { n5eb: { skillAction: key } },
    system: {
      description: { value: html, chat: html },
      activities: { [activityId]: activity }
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
export async function rollSkillAction(actor, action, { skill, ability, target, event, messageId }) {
  if ( !canUseSkillAction(actor, action) ) return;
  const checks = getSkillActionChecks(action);
  const check = checks.find(option => (option.skill === skill) && (option.ability === ability)) ?? checks[0];
  if ( !check ) return;
  const rolls = await actor.rollSkill({ event, target, ability: check.ability, skill: check.skill }, {
    options: { chooseAbility: false }
  }, { data: { flags: { n5eb: { originatingMessage: messageId } } } });
  if ( action.proneOnFailure && rolls?.[0]?.isFailure ) {
    await actor.toggleStatusEffect("prone", { active: true });
  }
}
