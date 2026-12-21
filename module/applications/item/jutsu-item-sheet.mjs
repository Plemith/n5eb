import SidebarItemSheet from "./sidebar-item-sheet.mjs";
import { formatNumber } from "../../utils.mjs";

/**
 * Compact Jutsu sheet with a persistent, item-specific casting and properties summary.
 */
export default class JutsuItemSheet extends SidebarItemSheet {
  static DEFAULT_OPTIONS = {
    classes: ["quadrone-jutsu"],
    position: { width: 800, height: 740 }
  };

  static PARTS = {
    ...SidebarItemSheet.PARTS,
    header: { template: "systems/n5eb/templates/items/jutsu/header.hbs" },
    description: { ...SidebarItemSheet.PARTS.description, template: "systems/n5eb/templates/items/jutsu/description.hbs" },
    sidebar: { template: "systems/n5eb/templates/items/jutsu/sidebar.hbs", scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system } = this.item;
    context.headerSubtitle = [context.labels.rank, context.labels.jutsuType].filter(Boolean).join(", ");
    context.linkedItemName = system.linkedActivity?.item?.name;
    context.sourceItemName = this.item.actor?.identifiedItems?.get(system.sourceItem)?.first()?.name;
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
    sidebar.chakraCost = chakraCost;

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
