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
    const content = linked?.content ?? card;
    if ( content ) message._trayStates = new Map([
      ...Array.from(content.querySelectorAll(".card-tray"))
        .filter(t => !t.closest(".n5eb-combat-rolls") || linked)
        .map(t => [t.className.replace(" collapsed", ""), t.classList.contains("collapsed")]),
      ...Array.from(content.querySelectorAll(ChatMessage5e.TRAY_TYPES.join(", ")))
        .filter(t => !t.closest(".n5eb-combat-rolls") || linked)
        .map(t => [t.tagName, t.open])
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
   * Return the still-live native roll content to its original message.
   * @param {HTMLElement} source  The native roll message.
   */
  #restoreRoll(source) {
    const linked = this.#linkedRolls.get(source);
    if ( !linked ) return;
    linked.label?.remove();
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
      let group = this.#rollGroups.get(parent);
      if ( !group ) {
        group = document.createElement("div");
        group.className = "n5eb-combat-rolls";
        buttons.after(group);
        this.#rollGroups.set(parent, group);
      }

      const count = Math.max(primary.length, damage.length);
      for ( let index = 0; index < count; index++ ) {
        let row = group.children[index];
        if ( !row ) {
          row = document.createElement("div");
          row.className = "n5eb-combat-roll-row";
          group.append(row);
        }
        for ( const result of [primary[index], damage[index]] ) {
          if ( !result ) continue;
          const { type, source } = result;
          let linked = this.#linkedRolls.get(source);
          if ( !linked ) {
            const content = source.querySelector(":scope > .message-content");
            if ( !content ) continue;
            const cell = document.createElement("div");
            cell.className = `n5eb-combat-roll-cell ${type}`;
            cell.dataset.n5ebLinkedMessageId = source.dataset.messageId;
            // Native roll and tray handlers remain bound to their original message content.
            cell.addEventListener("click", event => {
              if ( event.target.closest("[data-action]") ) event.stopPropagation();
            });
            cell.addEventListener("contextmenu", event => {
              // Forward the normal message menu to the actual roll, rather than the activity.
              event.stopPropagation();
              const forwarded = new MouseEvent("contextmenu", {
                bubbles: true, cancelable: true, button: event.button,
                clientX: event.clientX, clientY: event.clientY
              });
              if ( !source.dispatchEvent(forwarded) ) event.preventDefault();
            });
            let label;
            if ( type === "save" ) {
              const message = game.messages.get(source.dataset.messageId);
              const name = source.querySelector(".message-header .title")?.textContent ?? message.alias;
              const ability = message.getFlag("n5eb", "roll.ability");
              const abbreviation = CONFIG.DND5E.abilities[ability]?.abbreviation;
              label = document.createElement("div");
              label.className = "n5eb-save-target";
              label.textContent = [name, abbreviation && game.i18n.localize(abbreviation)].filter(Boolean).join(" · ");
              content.querySelector(".dice-result")?.append(label);
            }
            row.append(cell);
            cell.append(content);
            source.classList.add("n5eb-linked-roll-source");
            linked = { cell, content, parent, label };
            this.#linkedRolls.set(source, linked);
            cell.querySelectorAll(ChatMessage5e.TRAY_TYPES.join(", "))
              .forEach(t => t.visible = this.#visibleCards.has(parent));
          } else if ( linked.cell.parentElement !== row ) {
            row.append(linked.cell);
          }
        }
      }
      while ( group.children.length > count ) group.lastElementChild.remove();
    }
  }
}
