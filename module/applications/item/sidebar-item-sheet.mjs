import ItemSheet5e from "./item-sheet.mjs";

/**
 * Item sheet with a persistent summary sidebar and the normal item tabs.
 * Item-specific subclasses supply the sidebar data without replacing the base item controls.
 */
export default class SidebarItemSheet extends ItemSheet5e {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["sidebar-item-layout"],
    position: { width: 780, height: 660 },
    window: { resizable: true }
  };

  /** @override */
  static PARTS = {
    sidebar: {
      template: "systems/n5eb/templates/items/sidebar.hbs",
      scrollable: [""]
    },
    ...ItemSheet5e.PARTS,
    tabs: {
      template: "systems/n5eb/templates/items/sidebar-tabs.hbs",
      templates: ["templates/generic/tab-navigation.hbs"]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.sidebarLayout = true;
    context.sidebar = this._prepareSidebarData(context);
    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    updateQuadroneTabCounts(this, context);
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if ( partId === "sidebar" ) context = await this._prepareHeaderContext(context, options);
    return context;
  }

  /**
   * Prepare the title, summary rows, combat values, and properties for the sidebar.
   * Override in the sheet for each supported item type.
   * @param {object} context  Standard item sheet context.
   * @returns {object}
   * @protected
   */
  _prepareSidebarData(context) {
    return {
      title: game.i18n.localize(CONFIG.Item.typeLabels[this.item.type]),
      rows: [],
      combat: [],
      properties: context.properties.active.filter(Boolean)
    };
  }
}


/**
 * Add the Tidy-style activity/effect counts to Foundry's existing navigation.
 */
export function updateQuadroneTabCounts(sheet, context) {
  const counts = context.concealDetails ? { activities: 0, effects: 0 }
    : { activities: sheet.item.system.activities?.size ?? 0, effects: sheet.item.effects?.size ?? 0 };
  for ( const [tab, count] of Object.entries(counts) ) {
    const link = sheet.element.querySelector(`.sidebar-item-tabs [data-tab="${tab}"]`);
    if ( !link ) continue;
    link.querySelector(".tab-option-count")?.remove();
    if ( !count ) continue;
    const badge = document.createElement("span");
    badge.classList.add("tab-option-count");
    badge.textContent = count;
    link.append(badge);
  }
}
