const TooltipManager = foundry.helpers.interaction.TooltipManager.implementation;

/**
 * A skill row button whose hover tooltip dismisses on press.
 */
export default class SkillActionsElement extends HTMLElement {
  static tagName = "n5eb-skill-actions";

  #hoverTimer;

  constructor() {
    super();
    this.addEventListener("pointerenter", event => this.#scheduleTooltip(event));
    for ( const type of ["pointerleave", "pointerdown", "pointercancel", "click"] ) {
      this.addEventListener(type, () => this.#dismissTooltip());
    }
  }

  disconnectedCallback() {
    this.#dismissTooltip();
  }

  #scheduleTooltip(event) {
    if ( event.buttons || (event.pointerType === "touch") ) return;
    const button = this.querySelector("button");
    if ( !button ) return;
    this.#hoverTimer = setTimeout(() => {
      game.tooltip.activate(button, { text: button.ariaLabel, direction: "RIGHT" });
    }, TooltipManager.TOOLTIP_ACTIVATION_MS);
  }

  #dismissTooltip() {
    clearTimeout(this.#hoverTimer);
    if ( game.tooltip?.element && this.contains(game.tooltip.element) ) game.tooltip.deactivate();
  }
}
