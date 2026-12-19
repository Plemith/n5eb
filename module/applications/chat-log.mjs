import ChatMessage5e from "../documents/chat-message.mjs";

/**
 * Custom implementation of the chat log to support tray states and linked combat rolls.
 */
export default class ChatLog5e extends foundry.applications.sidebar.tabs.ChatLog {
  /**
   * The active intersection observer.
   * @type {IntersectionObserver}
   */
  #intersections;

  #visibleCards = new WeakSet();

  // Keep the original message elements in the log for Foundry's update and deletion workflows.
  #linkedRolls = new Map();

  #rollGroups = new Map();

  // Track animation readiness per rendered source element, including replacement renders.
  #rollAnimationStates = new WeakMap();

  /* -------------------------------------------- */

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    const scroll = this.element.querySelector(".chat-scroll");
    const log = this.element.querySelector(".chat-log");
    this.#intersections = new IntersectionObserver(this.#onCardIntersects.bind(this), { root: scroll });
    new MutationObserver(this.#onLogMutated.bind(this)).observe(log, { childList: true });
    await super._onFirstRender(context, options);
    for ( const card of log.children ) this.#intersections.observe(card);
    this.#syncLinkedRolls(log);
  }

  /* -------------------------------------------- */

  /** @inheritDoc */
  async updateMessage(message, notify=false) {
    const log = this.element.querySelector(".chat-log");
    const card = log?.querySelector(`:scope > .message[data-message-id="${message.id}"]`);
    const linked = this.#linkedRolls.get(card);
    if ( card ) this.#rollAnimationStates.delete(card);
    const containers = linked ? [linked.content, linked.footer].filter(Boolean) : [card].filter(Boolean);
    const trays = selector => containers.flatMap(container => Array.from(container.querySelectorAll(selector)))
      .filter(t => !t.closest(".n5eb-combat-rolls") || linked);
    if ( containers.length ) message._trayStates = new Map([
      ...trays(".card-tray").map(t => [t.className.replace(" collapsed", ""), t.classList.contains("collapsed")]),
      ...trays(ChatMessage5e.TRAY_TYPES.join(", ")).map(t => [t.tagName, t.open])
    ]);
    if ( linked ) this.#restoreRoll(card);
    try {
      await super.updateMessage(message, notify);
    } finally {
      if ( log?.isConnected ) this.#syncLinkedRolls(log);
    }
  }

  /* -------------------------------------------- */

  /**
   * Record visibility of cards as they intersect the viewport.
   * @param {IntersectionObserverEntry[]} entries  The observed elements that have entered or left the viewport.
   */
  #onCardIntersects(entries) {
    const selector = ChatMessage5e.TRAY_TYPES.join(", ");
    for ( const { isIntersecting, target } of entries ) {
      if ( isIntersecting ) this.#visibleCards.add(target);
      else this.#visibleCards.delete(target);
      target.querySelectorAll(selector).forEach(t => t.visible = isIntersecting);
    }
  }

  /* -------------------------------------------- */

  /**
   * React to changes in the chat log.
   * @param {MutationRecord[]} records  The change list.
   */
  #onLogMutated(records) {
    for ( const { addedNodes, removedNodes } of records ) {
      for ( const node of addedNodes ) {
        if ( node instanceof HTMLElement ) this.#intersections.observe(node);
      }
      for ( const node of removedNodes ) {
        if ( node instanceof HTMLElement ) this.#intersections.unobserve(node);
      }
    }
    this.#syncLinkedRolls(records[0].target);
  }

  /* -------------------------------------------- */

  /**
   * Leave the normal message in place while Dice So Nice animates its roll.
   * The module's public API also resolves immediately for non-animated messages.
   * @param {HTMLElement} source  The native roll message.
   * @param {HTMLElement} log     The chat log.
   * @returns {boolean}
   */
  #isRollAnimationReady(source, log) {
    const dice3d = game.dice3d;
    if ( typeof dice3d?.waitFor3DAnimationByMessageID !== "function" ) return true;
    const previous = this.#rollAnimationStates.get(source);
    if ( previous ) return previous.ready;

    const state = { ready: false };
    this.#rollAnimationStates.set(source, state);
    // Give the native create/render hooks a chance to register the animation before asking to wait.
    setTimeout(async () => {
      try {
        await dice3d.waitFor3DAnimationByMessageID(source.dataset.messageId);
      } catch ( error ) {
        console.warn("N5e chat roll animation wait failed", error);
      }
      if ( this.#rollAnimationStates.get(source) !== state ) return;
      state.ready = true;
      if ( log.isConnected && source.isConnected ) this.#syncLinkedRolls(log);
    }, 0);
    return false;
  }

  /* -------------------------------------------- */

  /**
   * Return the still-live native roll content to its original message.
   * @param {HTMLElement} source  The native roll message.
   */
  #restoreRoll(source) {
    const linked = this.#linkedRolls.get(source);
    if ( !linked ) return;
    linked.label?.remove();
    for ( const { element, index } of linked.details ?? [] ) {
      linked.content.insertBefore(element, linked.content.children[index] ?? null);
    }
    linked.footer?.remove();
    if ( !source.querySelector(":scope > .message-content") ) source.append(linked.content);
    source.classList.remove("n5eb-linked-roll-source");
    linked.cell.remove();
    this.#linkedRolls.delete(source);
  }

  /* -------------------------------------------- */

  /**
   * Group visible native attack, save and damage results by the activity message that originated them.
   * Each column is filled in chronological log order. Native documents and roll handlers are retained.
   * @param {HTMLElement} log  The chat log.
   */
  #syncLinkedRolls(log) {
    const cards = Array.from(log.children).filter(card => card.matches(".message[data-message-id]"));
    const byId = new Map(cards.map(card => [card.dataset.messageId, card]));
    const groups = new Map();
    const eligible = new Map();

    for ( const source of cards ) {
      const message = game.messages.get(source.dataset.messageId);
      const type = message?.getFlag("n5eb", "roll.type");
      if ( !["attack", "save", "damage"].includes(type) || !message.isContentVisible ) continue;
      const origin = message.getFlag("n5eb", "originatingMessage");
      if ( !origin ) continue;
      const parent = byId.get(origin);
      const original = game.messages.get(origin);
      if ( !parent || parent === source || !original?.isContentVisible ) continue;
      // Preserve the visibility and styling of rolls with a different whisper or blind mode.
      if ( message.blind !== original.blind
        || [...message.whisper].sort().join() !== [...original.whisper].sort().join() ) continue;
      const buttons = parent.querySelector(".activation-card > .card-buttons");
      if ( !buttons?.querySelector('[data-action="rollAttack"], [data-action="rollSave"]') ) continue;
      const action = { attack: "rollAttack", save: "rollSave", damage: "rollDamage" }[type];
      if ( !buttons.querySelector(`[data-action="${action}"]`) ) continue;
      if ( !source.querySelector(":scope > .message-content") && !this.#linkedRolls.has(source) ) continue;
      if ( !this.#linkedRolls.has(source) && !this.#isRollAnimationReady(source, log) ) continue;

      if ( !groups.has(parent) ) groups.set(parent, { buttons, primary: [], damage: [] });
      const column = type === "damage" ? "damage" : "primary";
      groups.get(parent)[column].push({ type, source });
      eligible.set(source, parent);
    }

    // Restore a source whenever its originating card is deleted, replaced or unavailable.
    for ( const [source, linked] of this.#linkedRolls ) {
      if ( eligible.get(source) !== linked.parent || source.querySelector(":scope > .message-content") ) {
        this.#restoreRoll(source);
      }
    }
    for ( const [parent, group] of this.#rollGroups ) {
      if ( !groups.has(parent) || !group.isConnected ) {
        group.remove();
        this.#rollGroups.delete(parent);
      }
    }

    for ( const [parent, { buttons, primary, damage }] of groups ) {
      const stacked = buttons.querySelector('[data-action="rollSave"]')
        && !buttons.querySelector('[data-action="rollAttack"]');
      let group = this.#rollGroups.get(parent);
      if ( !group ) {
        group = document.createElement("div");
        group.className = "n5eb-combat-rolls";
        if ( stacked ) {
          group.classList.add("n5eb-save-rolls");
          for ( const name of ["n5eb-save-column", "n5eb-save-damage-column", "n5eb-save-roll-footer"] ) {
            const column = document.createElement("div");
            column.className = name;
            group.append(column);
          }
        }
        buttons.after(group);
        this.#rollGroups.set(parent, group);
      }

      const count = Math.max(primary.length, damage.length);
      for ( let index = 0; index < count; index++ ) {
        let row;
        if ( !stacked ) {
          row = group.children[index];
          if ( !row ) {
            row = document.createElement("div");
            row.className = "n5eb-combat-roll-row";
            group.append(row);
          }
        }
        for ( const result of [primary[index], damage[index]] ) {
          if ( !result ) continue;
          const { type, source } = result;
          const destination = stacked ? group.children[type === "damage" ? 1 : 0] : row;
          const footer = stacked && type === "damage" ? group.children[2] : null;
          let linked = this.#linkedRolls.get(source);
          if ( !linked ) {
            linked = this.#createLinkedRoll(result, parent, destination, footer);
            if ( !linked ) continue;
          }
          if ( stacked ) {
            if ( destination.children[index] !== linked.cell ) {
              destination.insertBefore(linked.cell, destination.children[index] ?? null);
            }
            if ( linked.footer && footer.children[index] !== linked.footer ) {
              footer.insertBefore(linked.footer, footer.children[index] ?? null);
            }
          } else if ( linked.cell.parentElement !== destination ) destination.append(linked.cell);
        }
      }
      if ( !stacked ) {
        while ( group.children.length > count ) group.lastElementChild.remove();
      }
    }
  }

  /* -------------------------------------------- */

  /**
   * Move native roll content into its display cell. Save damage controls occupy the shared footer.
   */
  #createLinkedRoll({ type, source }, parent, destination, footerContainer) {
    const content = source.querySelector(":scope > .message-content");
    if ( !content ) return;
    const cell = this.#createRollContainer(source, `n5eb-combat-roll-cell ${type}`);
    let label;
    if ( type === "save" ) {
      const message = game.messages.get(source.dataset.messageId);
      const name = source.querySelector(".message-header .title")?.textContent ?? message.alias;
      const ability = message.getFlag("n5eb", "roll.ability");
      const abbreviation = CONFIG.DND5E.abilities[ability]?.abbreviation;
      label = document.createElement("div");
      label.className = "n5eb-save-target";
      label.textContent = [name, abbreviation && game.i18n.localize(abbreviation).toUpperCase()].filter(Boolean).join(" · ");
      const result = content.querySelector(".dice-result");
      result?.append(label);

      // The natural d20 badge already shows the only die on an ordinary save.
      // Retain breakdowns when extra dice or rerolled/discarded results carry additional information.
      const dice = message.rolls[0]?.dice;
      if ( message.rolls.length === 1 && dice?.length === 1 && dice[0].faces === 20
        && dice[0].results.length === 1 && result?.querySelector(".n5eb-natural-d20") ) {
        cell.classList.add("n5eb-save-single-d20");
      }
    }

    destination.append(cell);
    cell.append(content);

    let footer;
    const details = [];
    if ( footerContainer ) {
      for ( const [index, element] of Array.from(content.children).entries() ) {
        if ( !element.matches(".dice-roll") ) details.push({ element, index });
      }
      if ( details.length ) {
        footer = this.#createRollContainer(source, "n5eb-save-damage-details");
        footerContainer.append(footer);
        footer.append(...details.map(detail => detail.element));
      }
    }

    source.classList.add("n5eb-linked-roll-source");
    const linked = { cell, content, parent, label, details, footer };
    this.#linkedRolls.set(source, linked);
    for ( const container of [cell, footer].filter(Boolean) ) {
      container.querySelectorAll(ChatMessage5e.TRAY_TYPES.join(", "))
        .forEach(t => t.visible = this.#visibleCards.has(parent));
    }
    return linked;
  }

  /* -------------------------------------------- */

  /**
   * Keep actions and the native context menu associated with the actual roll message.
   */
  #createRollContainer(source, className) {
    const container = document.createElement("div");
    container.className = className;
    container.dataset.n5ebLinkedMessageId = source.dataset.messageId;
    container.addEventListener("click", event => {
      if ( event.target.closest("[data-action]") ) event.stopPropagation();
    });
    container.addEventListener("contextmenu", event => {
      event.stopPropagation();
      const forwarded = new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true, button: event.button,
        clientX: event.clientX, clientY: event.clientY
      });
      if ( !source.dispatchEvent(forwarded) ) event.preventDefault();
    });
    return container;
  }
}
