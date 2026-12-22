import ItemSheet5e from "./item-sheet.mjs";
import ContainerSheet from "./container-sheet.mjs";
import { updateQuadroneTabCounts } from "./sidebar-item-sheet.mjs";
import { formatNumber } from "../../utils.mjs";

/**
 * Tidy Quadrone item layout adapted to native N5e item data and actions.
 * The two base classes retain their built-in document and container management.
 */
function QuadroneItemLayout(Base) {
  return class extends Base {
    static DEFAULT_OPTIONS = {
      classes: ["sidebar-item-layout", "quadrone-jutsu", "quadrone-item"],
      position: { width: 684, height: 554 },
      window: { resizable: true }
    };

    static PARTS = {
      sidebar: { template: "systems/n5eb/templates/items/quadrone/sidebar.hbs", scrollable: [""] },
      ...Base.PARTS,
      header: { template: "systems/n5eb/templates/items/quadrone/header.hbs" },
      tabs: { template: "systems/n5eb/templates/items/sidebar-tabs.hbs", templates: ["templates/generic/tab-navigation.hbs"] },
      description: { ...Base.PARTS.description, template: "systems/n5eb/templates/items/jutsu/description.hbs" }
    };

    async _preparePartContext(partId, context, options) {
      context = await super._preparePartContext(partId, context, options);
      if ( partId === "sidebar" ) context = await this._prepareHeaderContext(context, options);
      return context;
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      const header = this.element.querySelector(".window-header");
      if ( header ) header.dataset.itemType = context.sidebar?.type ?? "";
      updateQuadroneTabCounts(this, context);
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      context.sidebarLayout = true;
      context.sidebar = await prepareQuadroneSidebar(context);
      return context;
    }
  };
}

export class QuadroneItemSheet extends QuadroneItemLayout(ItemSheet5e) {}
export class QuadroneContainerSheet extends QuadroneItemLayout(ContainerSheet) {}

const present = value => value !== null && value !== undefined && value !== "";
const localize = key => game.i18n.localize(key);

/**
 * Build sidebar groups from N5e's existing item context, labels, and calculated values.
 * Group placement follows Tidy's item-specific sidebars.
 */
export async function prepareQuadroneSidebar(context) {
  const { item, system, labels } = context;
  const config = CONFIG.DND5E;
  const groups = [];
  const toggles = [];
  const sidebar = { groups, toggles, type: localize(CONFIG.Item.typeLabels[item.type]), rarity: null };
  const add = (title, values) => {
    const entries = values.filter(present).map(value => typeof value === "object" ? value : { value: String(value) });
    const unique = new Map(entries.map(entry => [JSON.stringify(entry), entry]));
    if ( unique.size ) groups.push({ title, values: Array.from(unique.values()) });
  };
  const entry = (label, value) => present(value) ? { label: localize(label), value: String(value) } : null;
  const ability = key => config.abilities[key]?.label ?? key;
  // Native state toggle uses the same action and property currently used in the title bar.
  if ( !context.locked ) {
    if ( "equipped" in system ) toggles.push({ property: "system.equipped", active: system.equipped,
      label: system.equipped ? "DND5E.Equipped" : "DND5E.Unequipped", icon: "fa-shield-halved" });
    if ( system.attunement && item.actor ) toggles.push({ property: "system.attuned", active: system.attuned,
      label: "DND5E.Attuned", icon: "fa-link" });
    if ( "identified" in system ) toggles.push({ property: "system.identified", active: system.identified,
      label: system.identified ? "DND5E.Identified" : "DND5E.Unidentified.Title", icon: "fa-wand-sparkles" });
    if ( item.type === "facility" ) toggles.push({ property: "system.disabled", active: system.disabled,
      label: "DND5E.FACILITY.FIELDS.disabled.label", icon: "fa-ban" });
  }
  if ( context.concealDetails ) return sidebar;

  // Reuse the native rarity field, including its edit-mode selection.
  sidebar.rarity = context.subtitles?.find(subtitle => subtitle.classes === "item-rarity");
  context.subtitles = context.subtitles?.filter(subtitle => subtitle !== sidebar.rarity);
  if ( item.type === "weapon" ) {
    const toHit = labels.toHit || Array.from(system.activities ?? []).find(activity => activity.labels?.toHit)?.labels.toHit;
    if ( toHit ) {
      context.subtitles ??= [];
      context.subtitles.push({ label: `${toHit} ${localize("DND5E.ToHit")}` });
    }
  }
  if ( item.type === "equipment" && labels.armor ) {
    context.subtitles ??= [];
    context.subtitles.unshift({ label: labels.armor });
  }

  switch ( item.type ) {
    case "equipment":
      if ( system.isArmor || system.type?.value === "shield" ) {
        add("DND5E.Armor", [
          labels.armor,
          entry("N5EB.ARMOR.DexCap", system.isArmor ? system.armor?.dexCap ?? "∞" : null),
          entry("N5EB.ARMOR.DR", system.armor?.dr || null),
          entry("DND5E.AbilityStr", system.strength || null)
        ]);
        context.info = [];
      }
      break;
    case "tool":
      add("TYPES.Item.tool", [entry("DND5E.Ability", system.ability ? ability(system.ability) : localize("DND5E.Default"))]);
      break;
    case "class":
      add("TYPES.Item.class", [
        entry("DND5E.CLASS.FIELDS.hd.label", system.hd?.denomination),
        entry("N5EB.ChakraDice", system.cd?.denomination),
        entry("DND5E.CLASS.FIELDS.primaryAbility.value.label", Array.from(system.primaryAbility?.value ?? [], ability).join(", ")),
        entry("N5EB.JUTSU.Known", context.jutsuProgression?.known),
        entry("N5EB.JUTSU.HighestRankKnown", context.jutsuProgression?.maxRank)
      ]);
      break;
    case "subclass":
      add("TYPES.Item.subclass", [
        entry("DND5E.SpellProgression", system.spellcasting?.progression && system.spellcasting.progression !== "none"
          ? config.spellProgression?.[system.spellcasting.progression]?.label ?? system.spellcasting.progression : null)
      ]);
      break;
    case "classmod":
      add("TYPES.Item.classmod", [
        entry("DND5E.Level", system.levels),
        entry("DND5E.ToHit", system.attackBonus?.effective),
        entry("DND5E.SpellDC", system.save?.effective)
      ]);
      break;
    case "race":
      // Native contextual markup includes the creature, movement and senses configuration actions.
      for ( const info of context.info ?? [] ) groups.push({ title: info.label, info: [info] });
      context.info = [];
      break;
    case "container": {
      const capacity = await system.computeCapacity();
      add("TYPES.Item.container", [`${formatNumber(capacity.value)} / ${Number.isFinite(capacity.max) ? formatNumber(capacity.max) : "∞"} ${capacity.units ?? ""}`.trim()]);
      add("DND5E.Currency", Object.entries(system.currency ?? {}).map(([key, value]) =>
        ({ label: config.currencies[key]?.abbreviation ?? key, value: formatNumber(value) })));
      break;
    }
    case "facility":
      add("TYPES.Item.facility", [entry("DND5E.Level", system.level),
        labels.order, system.progress?.max ? `${system.progress.value} / ${system.progress.max}` : null]);
      add("DND5E.FACILITY.FIELDS.hirelings.max.label", [system.hirelings ? `${system.hirelings.value?.length ?? 0} / ${system.hirelings.max}` : null]);
      add("DND5E.FACILITY.FIELDS.defenders.max.label", [system.defenders ? `${system.defenders.value?.length ?? 0} / ${system.defenders.max}` : null]);
      add("DND5E.CreatureType", [system.trade?.creatures ? `${system.trade.creatures.value?.length ?? 0} / ${system.trade.creatures.max}` : null]);
      break;
    case "downtime":
      add("TYPES.Item.downtime", [system.categoryLabel, system.weeks?.max ? game.i18n.format("N5EB.DOWNTIME.Weeks.Count", { value: system.weeks.max }) : null, system.costLabel]);
      break;
  }

  // Tidy places activation and damage summaries together on equipment, features, tools and consumables.
  const activation = Object.values(labels.activations?.[0] ?? {}).filter(value => typeof value === "string");
  add("DND5E.ACTIVITY.SECTIONS.Activation", activation);
  const combat = [];
  if ( labels.toHit ) combat.push(entry("DND5E.ToHit", labels.toHit));
  for ( const damage of labels.damages ?? [] ) if ( damage.label ) combat.push(damage.label);
  for ( const activity of system.activities ?? [] ) {
    const value = activity.labels ?? {};
    if ( value.toHit ) combat.push(entry("DND5E.ToHit", value.toHit));
    if ( value.save ) combat.push(value.save);
    for ( const damage of value.damages ?? [] ) if ( damage.label ) combat.push(damage.label);
  }
  if ( item.type === "weapon" && combat.length ) context.info = [];
  add(`${localize("DND5E.Attack")}/${localize("DND5E.Damage")}`, combat);
  const selected = Array.from(system.properties ?? [], key => config.itemProperties[key]?.label ?? key);
  const native = (context.properties?.active ?? []).filter(value => typeof value === "string" && !activation.includes(value));
  const proficient = item.actor && Number.isFinite(system.proficiencyMultiplier)
    ? (system.proficiencyMultiplier ? localize("DND5E.Proficient") : localize("DND5E.NotProficient")) : null;
  const mastery = system.mastery && config.weaponMasteries?.[system.mastery]?.label;
  const scaleValues = item.advancement?.byType?.ScaleValue ?? [];
  const actorData = scaleValues.length ? item.actor?.getRollData?.() : undefined;
  add("DND5E.ADVANCEMENT.ScaleValue.Title", Array.from(scaleValues, scale => {
    const path = `scale.${item.identifier}.${scale.identifier}`;
    const value = actorData ? foundry.utils.getProperty(actorData, path) : undefined;
    return typeof value === "number" || typeof value === "string"
      ? { label: scale.name, value: String(value) } : scale.name;
  }));
  add("DND5E.Properties", [proficient, mastery, ...selected, ...native]);
  if ( item.type === "feat" ) add("Sections", [entry("DND5E.Features", localize("DND5E.Default"))]);
  else if ( context.isPhysical ) add("Sections", [entry("DND5E.Inventory", system.constructor.inventorySection?.label
    ? localize(system.constructor.inventorySection.label) : localize("DND5E.Default"))]);
  return sidebar;
}
