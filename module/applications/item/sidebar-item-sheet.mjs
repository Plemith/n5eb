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
