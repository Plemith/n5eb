/** Ninja Info Card presentation and persistent actor flag paths. */
export const NINJA_INFO_DATA = "ninjaInfoCardData";
export const NINJA_MISSION_RANKS = ["s", "a", "b", "c", "d"];
export const NINJA_TEAM_SLOTS = ["slot1", "slot2", "slot3", "slot4", "slot5", "slot6"];
const BASE_TEAM_SIZE = 3;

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

/** Keep the original three slots and append only explicitly added or assigned extras. */
export function ninjaTeamSlots(actor) {
  const data = ninjaInfoCardData(actor);
  const extras = NINJA_TEAM_SLOTS.slice(BASE_TEAM_SIZE);
  const stored = Array.isArray(data.extraTeamSlots) ? data.extraTeamSlots : [];
  const added = stored.filter(slot => extras.includes(slot));
  const assigned = extras.filter(slot => data.team?.[slot]?.id);
  return [...NINJA_TEAM_SLOTS.slice(0, BASE_TEAM_SIZE), ...new Set([...added, ...assigned])];
}

export function ninjaTeamSlotCanRemove(actor, slot) {
  return NINJA_TEAM_SLOTS.slice(BASE_TEAM_SIZE).includes(slot)
    && ninjaTeamSlots(actor).includes(slot) && !ninjaInfoCardData(actor).team?.[slot]?.id;
}

function portraitData(actor) {
  const img = actor.img || "icons/svg/mystery-man.svg";
  return { name: actor.name, img, isVideo: foundry.helpers.media.VideoHelper.hasVideoExtension(img) };
}

/** Resolve an owned clan's actual Village of Origin and the GM-selected team. */
export function prepareNinjaInfoCard(actor, { editable=false, editMode=false }={}) {
  const data = ninjaInfoCardData(actor);
  const slots = ninjaTeamSlots(actor);
  const canManage = editable && game.user.isGM;
  const canEditTeam = canManage && editMode;
  const origin = actor.system.details.race?.system?.origin?.village;
  const villageName = CONFIG.DND5E.clanOriginVillages[origin]?.label;
  const emblem = VILLAGE_EMBLEMS[origin];
  return {
    portrait: portraitData(actor),
    village: villageName ? {
      name: game.i18n.localize(villageName),
      icon: emblem ? `systems/n5eb/ui/villages/${emblem}.svg` : null
    } : null,
    canManage,
    canAddTeamSlot: canEditTeam && slots.length < NINJA_TEAM_SLOTS.length,
    canEdit: editable,
    speciality: typeof data.speciality === "string" ? data.speciality : "",
    notes: typeof data.notes === "string" ? data.notes : "",
    missions: NINJA_MISSION_RANKS.map(key => {
      const count = data.missions?.[key];
      return { key, rank: key.toUpperCase(), count: Number.isSafeInteger(count) && (count >= 0) ? count : 0 };
    }),
    team: slots.map(slot => {
      const saved = data.team?.[slot];
      const member = saved?.id ? game.actors.get(saved.id) : null;
      // The GM-selected name and art are available to the card's viewers even if the actor itself is hidden.
      const portrait = member?.type === "character" ? portraitData(member)
        : saved?.id && saved.name ? portraitData(saved) : null;
      return { slot, portrait, removable: canManage && ninjaTeamSlotCanRemove(actor, slot) };
    })
  };
}
