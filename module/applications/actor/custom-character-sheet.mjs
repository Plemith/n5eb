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
    const exhaustion = this.element.querySelector(".portrait-exhaustion");
    if ( exhaustion ) exhaustion.ontoggle = () => { this._portraitExhaustionOpen = exhaustion.open; };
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
