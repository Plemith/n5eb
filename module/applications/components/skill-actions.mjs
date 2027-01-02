import {
  canUseSkillAction, getSkillActionChecks, getSkillActionKeys, skillActions, useSkillAction
} from "../../skill-actions.mjs";

const TooltipManager = foundry.helpers.interaction.TooltipManager.implementation;

/**
 * A skill row button with a hover label and an optional action picker.
 */
export default class SkillActionsElement extends HTMLElement {
  static tagName = "n5eb-skill-actions";

  #hoverTimer;
  #listeners;

  get #actor() {
    return foundry.applications.instances.get(this.closest(".application")?.id)?.actor;
  }

  connectedCallback() {
    const button = this.querySelector(":scope > .gold-button");
    if ( !button ) return;
    this.#listeners = new AbortController();
    const options = { signal: this.#listeners.signal };
    button.addEventListener("pointerenter", event => this.#scheduleTooltip(event, button), options);
    for ( const type of ["pointerleave", "pointerdown", "pointercancel", "click"] ) {
      button.addEventListener(type, () => this.#dismissTooltip(), options);
    }

    const popup = this.querySelector(":scope > .skill-actions-popover");
    const keys = getSkillActionKeys(this.dataset.skill);
    if ( !popup || !keys.length ) return;
    this.#renderCards(popup, keys);
    button.popoverTargetElement = popup;
    popup.addEventListener("toggle", event => {
      if ( event.newState === "open" ) {
        this.#positionPopup(button, popup);
        const selected = popup.querySelector('.skill-action-card[aria-pressed="true"]');
        if ( selected ) popup.querySelector(".skill-action-use").disabled
          = !canUseSkillAction(this.#actor, skillActions.get(selected.dataset.skillAction));
      }
      else delete popup.dataset.placement;
    }, options);
    popup.addEventListener("click", event => this.#selectAction(event, popup), options);
    const dcInput = popup.querySelector('input[type="number"]');
    popup.addEventListener("change", event => event.stopPropagation(), options);
    dcInput.addEventListener("keydown", event => {
      if ( event.key !== "Enter" ) return;
      event.preventDefault();
      popup.querySelector(".skill-action-use").click();
    }, options);
    popup.querySelector(".skill-action-use").addEventListener("click", event => {
      if ( !dcInput.reportValidity() ) return;
      const card = popup.querySelector('.skill-action-card[aria-pressed="true"]');
      const key = card?.dataset.skillAction;
      if ( !key || !canUseSkillAction(this.#actor, skillActions.get(key)) ) return;
      popup.hidePopover();
      useSkillAction(this.#actor, key, {
        dc: dcInput.valueAsNumber, checkIndex: popup.querySelector("select").selectedIndex, event
      }).catch(error => {
        Hooks.onError("SkillActionsElement#use", error, { log: "error", notify: "error" });
      });
    }, options);
    this.ownerDocument.addEventListener("scroll", event => {
      if ( event.target.contains?.(button) && popup.matches(":popover-open") ) popup.hidePopover();
    }, { ...options, capture: true });
    this.ownerDocument.defaultView.addEventListener("resize", () => {
      if ( popup.matches(":popover-open") ) this.#positionPopup(button, popup);
    }, options);
  }

  disconnectedCallback() {
    this.#listeners?.abort();
    this.#dismissTooltip();
  }

  #scheduleTooltip(event, button) {
    if ( event.buttons || (event.pointerType === "touch") ) return;
    if ( button.popoverTargetElement?.matches(":popover-open") ) return;
    this.#hoverTimer = setTimeout(() => {
      game.tooltip.activate(button, { text: button.ariaLabel, direction: "RIGHT" });
    }, TooltipManager.TOOLTIP_ACTIVATION_MS);
  }

  #dismissTooltip() {
    clearTimeout(this.#hoverTimer);
    if ( game.tooltip?.element && this.contains(game.tooltip.element) ) game.tooltip.deactivate();
  }

  #positionPopup(button, popup) {
    const { clientWidth, clientHeight } = this.ownerDocument.documentElement;
    const { left, width, top, bottom } = button.getBoundingClientRect();
    const center = left + width / 2;
    const margin = 8;
    const gap = 9;
    const spaceAbove = top - gap - margin;
    const spaceBelow = clientHeight - bottom - gap - margin;
    const above = (spaceAbove >= 160) || (spaceAbove >= spaceBelow);
    const popupLeft = Math.clamp(center - popup.offsetWidth / 2, margin, clientWidth - popup.offsetWidth - margin);

    popup.style.left = `${popupLeft}px`;
    popup.style.top = above ? "auto" : `${bottom + gap}px`;
    popup.style.bottom = above ? `${clientHeight - top + gap}px` : "auto";
    popup.style.setProperty("--skill-actions-tail-offset", `${center - popupLeft}px`);
    popup.style.setProperty("--skill-actions-max-height", `${above ? spaceAbove : spaceBelow}px`);
    popup.dataset.placement = above ? "above" : "below";
  }

  #renderCards(popup, keys) {
    const cards = keys.map(key => {
      const action = skillActions.get(key);
      const button = this.ownerDocument.createElement("button");
      const label = this.ownerDocument.createElement("span");
      const tier = this.ownerDocument.createElement("small");
      const requirement = action.mastery ? "RequiresMastery"
        : action.proficient ? "RequiresProficiency" : "AnyProficiency";
      button.type = "button";
      button.className = "skill-action-card";
      button.dataset.skillAction = key;
      button.setAttribute("aria-pressed", "false");
      label.textContent = game.i18n.localize(`N5EB.SkillAction.${key}.Label`);
      tier.textContent = game.i18n.localize(`N5EB.SkillAction.${requirement}`);
      button.append(label, tier);
      return button;
    });
    popup.querySelector(".skill-actions-grid").replaceChildren(...cards);
  }

  #selectAction(event, popup) {
    const card = event.target.closest(".skill-action-card");
    if ( !card ) return;
    const selected = popup.querySelector('.skill-action-card[aria-pressed="true"]');
    selected?.setAttribute("aria-pressed", "false");
    const description = popup.querySelector(".skill-action-description");
    const controls = popup.querySelector(".skill-action-controls");
    controls.hidden = selected === card;
    if ( controls.hidden ) description.textContent = "";
    else {
      card.setAttribute("aria-pressed", "true");
      const key = card.dataset.skillAction;
      const action = skillActions.get(key);
      description.textContent = game.i18n.localize(`N5EB.SkillAction.${key}.Description`);
      controls.querySelector("button").disabled = !canUseSkillAction(this.#actor, action);
      const dcLabel = controls.querySelector(".skill-action-dc");
      const input = dcLabel.querySelector("input");
      dcLabel.hidden = action.utility === true;
      dcLabel.querySelector("span").textContent = game.i18n.localize(action.dc
        ? "DND5E.AbbreviationDC" : "N5EB.SkillAction.DC");
      input.value = action.dc ?? "";
      input.readOnly = !!action.dc;
      const choices = controls.querySelector(".skill-action-check-choice");
      const checks = getSkillActionChecks(action);
      choices.hidden = checks.length < 2;
      const options = checks.map(check => {
        const option = this.ownerDocument.createElement("option");
        option.textContent = game.i18n.format("EDITOR.DND5E.Inline.SpecificCheck", {
          ability: CONFIG.DND5E.abilities[check.ability].label,
          type: CONFIG.DND5E.skills[check.skill].label
        });
        return option;
      });
      choices.querySelector("select").replaceChildren(...options);
    }
  }
}
