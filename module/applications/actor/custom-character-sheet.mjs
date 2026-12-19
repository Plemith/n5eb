import CharacterActorSheet from "./character-sheet.mjs";

/** Opt-in compact layout. All rolls and resource edits use the existing sheet actions. */
export default class N5eCustomCharacterSheet extends CharacterActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["n5eb-custom-character"]
  };

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if ( this.actor.limited ) return parts;
    if ( parts.header ) parts.header = { ...parts.header, template: "systems/n5eb/templates/actors/custom-character-header.hbs" };
    if ( parts.tabs ) parts.tabs = { ...parts.tabs, classes: [], template: "systems/n5eb/templates/shared/custom-header-tabs.hbs" };
    delete parts.sidebar;
    // Ability inputs live in the header. Never submit a second set of inputs.
    delete parts.abilityScores;
    return parts;
  }

  /** @override */
  async _prepareHeaderContext(context, options) {
    context = await super._prepareHeaderContext(context, options);
    if ( this.actor.limited ) return context;
    context = await super._prepareSidebarContext(context, options);
    context.showDeathSaves = this.actor.system.attributes.hp.value === 0;
    // Both vertical columns fill from the top.
    context.death.success.reverse();
    context.compactAbilities = this._prepareAbilities(context);
    context.exhaustionOpen = this._portraitExhaustionOpen ?? false;
    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if ( this.actor.limited ) return;
    this.element.classList.remove("sidebar-collapsed");
    this._layoutHeaderTabs();
    this._layoutInventory();
    this._syncDeathOverlay();
    const exhaustion = this.element.querySelector(".portrait-exhaustion");
    if ( exhaustion ) exhaustion.ontoggle = () => { this._portraitExhaustionOpen = exhaustion.open; };
  }

  /** The compact inventory omits the counter. Item attunement actions remain available. */
  _renderAttunement() {}

  _layoutHeaderTabs() {
    const tabs = this.element.querySelector("nav.n5eb-header-tabs");
    const body = this.element.querySelector(".sheet-body");
    if ( tabs && body && body.previousElementSibling !== tabs ) body.before(tabs);
  }

  _layoutInventory() {
    const tab = this.element.querySelector('[data-application-part="inventory"]');
    const inventory = tab?.querySelector(":scope > .inventory-element");
    if ( !inventory ) return;
    inventory.querySelector(':scope > .currency > [data-action="currency"]')?.remove();
    // Leave list controls in their native component so filtering and width detection still work.
    const top = tab.querySelector(":scope > .top");
    if ( top ) inventory.prepend(top);
  }

  // Foundry replaces the header on render. Keep the outgoing overlay only for its fade.
  _syncDeathOverlay() {
    const emblem = this.element.querySelector(".portrait-emblem");
    if ( !emblem ) return;
    const previous = this._deathOverlay;
    const current = emblem.querySelector(".portrait-death-saves:not([inert])");
    this._deathOverlay = current;
    if ( !!previous === !!current || matchMedia("(prefers-reduced-motion: reduce)").matches ) return;

    const timing = { duration: 180, easing: "ease-in-out" };
    if ( current ) current.animate({ opacity: [0, 1] }, timing);
    else {
      previous.inert = true;
      emblem.append(previous);
      const fade = previous.animate({ opacity: [1, 0] }, timing);
      fade.onfinish = fade.oncancel = () => previous.remove();
    }
  }

  // The full sheet derives visibility from HP and has no manual sidebar tray.
  _toggleDeathTray(open) {
    if ( this.actor.limited ) return super._toggleDeathTray(open);
  }

  /** @override */
  _toggleSidebar(collapsed) {
    return super._toggleSidebar(this.actor.limited ? collapsed : false);
  }
}
