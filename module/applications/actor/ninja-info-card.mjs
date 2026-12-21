/** Ninja Info Card presentation and persistent actor flag paths. */
export const NINJA_INFO_DATA = "ninjaInfoCardData";
export const NINJA_MISSION_RANKS = ["a", "b", "c", "d"];
export const NINJA_TEAM_SLOTS = ["slot1", "slot2", "slot3"];

const VILLAGE_EMBLEMS = {
  "hidden-leaf": "konohagakure",
  "hidden-sand": "sunagakure",
  "hidden-mist": "kirigakure",
  "hidden-stone": "iwagakure",
  "hidden-cloud": "kumogakure"
};

export function ninjaInfoCardEnabled(actor) {
  return !actor.limited && (actor.getFlag("n5eb", "ninjaInfoCard") === true);
}

export function ninjaInfoCardData(actor) {
  return actor.getFlag("n5eb", NINJA_INFO_DATA) ?? {};
}

function portraitData(actor) {
  const img = actor.img || "icons/svg/mystery-man.svg";
  return { name: actor.name, img, isVideo: foundry.helpers.media.VideoHelper.hasVideoExtension(img) };
}

/** Resolve an owned clan's actual Village of Origin and the GM-selected team. */
export function prepareNinjaInfoCard(actor, { editable=false }={}) {
  const data = ninjaInfoCardData(actor);
  const origin = actor.system.details.race?.system?.origin?.village;
  const villageName = CONFIG.DND5E.clanOriginVillages[origin]?.label;
  const emblem = VILLAGE_EMBLEMS[origin];
  return {
    portrait: portraitData(actor),
    village: villageName ? {
      name: game.i18n.localize(villageName),
      icon: emblem ? `systems/n5eb/ui/villages/${emblem}.svg` : null
    } : null,
    canManage: editable && game.user.isGM,
    canEdit: editable,
    speciality: typeof data.speciality === "string" ? data.speciality : "",
    notes: typeof data.notes === "string" ? data.notes : "",
    missions: NINJA_MISSION_RANKS.map(key => {
      const count = data.missions?.[key];
      return { key, rank: key.toUpperCase(), count: Number.isSafeInteger(count) && (count >= 0) ? count : 0 };
    }),
    team: NINJA_TEAM_SLOTS.map(slot => {
      const saved = data.team?.[slot];
      const member = saved?.id ? game.actors.get(saved.id) : null;
      // The GM-selected name and art are available to the card's viewers even if the actor itself is hidden.
      const portrait = member?.type === "character" ? portraitData(member)
        : saved?.id && saved.name ? portraitData(saved) : null;
      return { slot, portrait };
    })
  };
}
