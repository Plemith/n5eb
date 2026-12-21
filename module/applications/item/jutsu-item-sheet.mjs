import SidebarItemSheet from "./sidebar-item-sheet.mjs";
import { formatNumber } from "../../utils.mjs";

/**
 * Compact Jutsu sheet with a persistent, item-specific casting and properties summary.
 */
export default class JutsuItemSheet extends SidebarItemSheet {
  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.subtitles = [
      { label: context.labels.rank },
      { label: context.labels.jutsuType }
    ];
    return context;
  }

  /** @override */
  _prepareSidebarData(context) {
    const { labels, system } = context;
    const sidebar = {
      title: game.i18n.localize(CONFIG.Item.typeLabels.spell),
      rows: [],
      combat: [],
      properties: []
    };
    if ( context.concealDetails ) return sidebar;

    const cost = labels.chakra ?? "";
    const chakraCost = cost || game.i18n.format("N5EB.JUTSU.ChakraCostLabel", {
      cost: formatNumber(labels.chakraCost ?? 0)
    });
    sidebar.rows = [
      { label: "DND5E.SpellCastTime", value: labels.ritualActivation || labels.activation },
      { label: "DND5E.Range", value: labels.range },
      { label: "DND5E.Target", value: labels.target },
      { label: "DND5E.Components", value: labels.jutsuComponents?.full || "—" },
      { label: "DND5E.Duration", value: labels.concentrationDuration || labels.duration },
      { label: "N5EB.JUTSU.ChakraCost", value: chakraCost },
      { label: "DND5E.Trigger", value: system.activation?.condition },
      { label: "DND5E.Materials", value: labels.materials }
    ].filter(row => row.value);

    const combat = [];
    for ( const activity of system.activities ?? [] ) {
      const activityLabels = activity.labels ?? {};
      if ( activityLabels.toHit ) {
        combat.push(`${activityLabels.toHit} ${game.i18n.localize("DND5E.ToHit")}`);
      }
      if ( activityLabels.save ) combat.push(activityLabels.save);
      for ( const damage of activityLabels.damages ?? [] ) {
        if ( damage.label ) combat.push(damage.label);
      }
    }
    sidebar.combat = [...new Set(combat)];

    // Include every selected keyword and compatibility property from Details.
    const config = CONFIG.DND5E;
    const keywords = Array.from(system.jutsu?.keywords ?? [], key => config.jutsuKeywords[key]?.label ?? key);
    const properties = Array.from(system.properties ?? [], key => config.itemProperties[key]?.label ?? key);
    sidebar.properties = [...new Set([...keywords, ...properties].filter(Boolean))];
    return sidebar;
  }
}
