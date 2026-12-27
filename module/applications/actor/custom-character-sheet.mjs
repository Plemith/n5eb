import CharacterActorSheet from "./character-sheet.mjs";
import CompendiumBrowser from "../compendium-browser.mjs";
import LatentBloodlineManager from "../latent-bloodline-manager.mjs";
import SpecialTraitsConfig from "./config/special-traits-config.mjs";
import ContextMenu5e from "../context-menu.mjs";
import { HARDCORE_BODY_REGIONS, hardcoreEnabled } from "./hardcore-tab.mjs";
import {
  NINJA_INFO_DATA, NINJA_MISSION_RANKS, NINJA_TEAM_SLOTS, ninjaInfoCardData, ninjaInfoCardEnabled,
  prepareNinjaInfoCard, ninjaTeamSlots, ninjaTeamSlotCanRemove
} from "./ninja-info-card.mjs";

/** Default compact character layout. All rolls and resource edits use the existing sheet actions. */
export default class N5eCustomCharacterSheet extends CharacterActorSheet {
  static SEPARATE_SUBCLASS_FEATURES = true;
  static GROUP_N5E_FEATURE_TYPES = true;
  static TABS = [
    ...CharacterActorSheet.TABS.filter(tab => tab.tab !== "specialTraits"),
    { tab: "ninjaInfoCard", label: "N5EB.InfoCard.Tab", icon: "fas fa-id-card", condition: ninjaInfoCardEnabled },
    { tab: "hardcore", label: "N5EB.Hardcore.Tab", icon: "fas fa-person", condition: hardcoreEnabled }
  ];

  static PARTS = {
    ...CharacterActorSheet.PARTS,
    ninjaInfoCard: {
      container: { classes: ["tab-body"], id: "tabs" },
      template: "systems/n5eb/templates/actors/tabs/ninja-info-card.hbs",
      scrollable: [""]
    },
    hardcore: {
      container: { classes: ["tab-body"], id: "tabs" },
      template: "systems/n5eb/templates/actors/tabs/hardcore.hbs",
      scrollable: [""]
    }
  };

  static DEFAULT_OPTIONS = {
    classes: ["n5eb-custom-character"],
    actions: {
      findLatentBloodline: N5eCustomCharacterSheet.#findLatentBloodline,
      manageLatentBloodline: N5eCustomCharacterSheet.#manageLatentBloodline,
      openSpecialTraits: N5eCustomCharacterSheet.#openSpecialTraits,
      chooseNinjaTeammate: N5eCustomCharacterSheet.#chooseNinjaTeammate,
      addNinjaTeamSlot: N5eCustomCharacterSheet.#addNinjaTeamSlot
    }
  };

  #hardcorePart;
  #hardcoreSelection;

  /** @override */
  _configureRenderOptions(options) {
    if ( options.tab === "specialTraits" ) options.tab = "details";
    if ( this.tabGroups.primary === "specialTraits" ) this.tabGroups.primary = "details";
    const enabled = ninjaInfoCardEnabled(this.actor);
    if ( !enabled ) {
      if ( options.tab === "ninjaInfoCard" ) options.tab = "details";
      if ( this.tabGroups.primary === "ninjaInfoCard" ) this.tabGroups.primary = "details";
    }
    // A flag change may add or remove the tab while the sheet is already open.
    if ( this.rendered && enabled !== !!this.element.querySelector('[data-application-part="ninjaInfoCard"]') ) {
      options.parts = undefined;
    }
    if ( !hardcoreEnabled(this.actor) ) {
      if ( options.tab === "hardcore" ) options.tab = "details";
      if ( this.tabGroups.primary === "hardcore" ) this.tabGroups.primary = "details";
    }
    // Open at the existing minimum size, even if a larger size was previously saved.
    if ( options.isFirstRender && !this.actor.limited ) {
      options.position = { width: 800, height: 700, ...options.position };
    }
    return super._configureRenderOptions(options);
  }

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if ( this.actor.limited ) return parts;
    if ( parts.header ) parts.header = { ...parts.header, template: "systems/n5eb/templates/actors/custom-character-header.hbs" };
    if ( parts.tabs ) parts.tabs = { ...parts.tabs, classes: [], template: "systems/n5eb/templates/shared/custom-header-tabs.hbs" };
    delete parts.sidebar;
    delete parts.specialTraits;
    // Ability inputs live in the header. Never submit a second set of inputs.
    delete parts.abilityScores;
    return parts;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if ( partId === "ninjaInfoCard" ) {
      context.infoCard = prepareNinjaInfoCard(this.actor, { editable: this.isEditable, editMode: this.isEditMode });
    }
    if ( partId === "hardcore" ) {
      context.hardcoreRegions = HARDCORE_BODY_REGIONS.map(region => ({
        ...region, selected: region === this.#hardcoreSelection
      }));
      context.hardcoreSelectionLabel = this.#hardcoreSelection?.label ?? "N5EB.Hardcore.SelectBodyPart";
    }
    return context;
  }

  /** @override */
  async _onChangeForm(formConfig, event) {
    const input = event.target;
    const rank = input.dataset?.ninjaMission;
    const field = input.dataset?.ninjaCardField;
    if ( !rank && !field ) return super._onChangeForm(formConfig, event);
    if ( !this.isEditable || !ninjaInfoCardEnabled(this.actor) ) return;
    const prefix = `flags.n5eb.${NINJA_INFO_DATA}`;
    if ( rank ) {
      if ( !game.user.isGM || !NINJA_MISSION_RANKS.includes(rank) ) return;
      const count = Number(input.value);
      if ( !Number.isSafeInteger(count) || count < 0 ) {
        input.value = ninjaInfoCardData(this.actor).missions?.[rank] ?? 0;
        return;
      }
      return this.actor.update({ [`${prefix}.missions.${rank}`]: count });
    }
    if ( ["speciality", "notes"].includes(field) ) return this.actor.update({ [`${prefix}.${field}`]: input.value });
  }

  static async #chooseNinjaTeammate(event, target) {
    if ( !game.user.isGM || !this.isEditable || !ninjaInfoCardEnabled(this.actor) ) return;
    const slot = target.dataset.slot;
    if ( !ninjaTeamSlots(this.actor).includes(slot) ) return;
    const actors = game.actors.filter(actor => actor.type === "character")
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
    const current = ninjaInfoCardData(this.actor).team?.[slot]?.id ?? "";
    const select = foundry.applications.fields.createSelectInput({
      name: "actorId",
      value: current,
      options: [
        { value: "", label: game.i18n.localize("N5EB.InfoCard.Unassigned") },
        ...actors.map(actor => ({ value: actor.id, label: actor.name }))
      ]
    });
    const result = await foundry.applications.api.DialogV2.input({
      window: { title: game.i18n.localize("N5EB.InfoCard.ChooseTeammate"), icon: "fas fa-user" },
      classes: ["dnd5e2", "standard-form"],
      content: `<div class="form-group"><label>${game.i18n.localize("TYPES.Actor.character")}</label>
        <div class="form-fields">${select.outerHTML}</div></div>`,
      rejectClose: false,
      renderOptions: this._detachOptions()
    });
    if ( !result || !game.user.isGM || !this.isEditable || !ninjaInfoCardEnabled(this.actor) ) return;
    if ( !ninjaTeamSlots(this.actor).includes(slot) ) return;
    const chosen = result.actorId ? game.actors.get(result.actorId) : null;
    if ( result.actorId && chosen?.type !== "character" ) return;
    const member = chosen ? { id: chosen.id, name: chosen.name, img: chosen.img } : null;
    return this.actor.update({ [`flags.n5eb.${NINJA_INFO_DATA}.team.${slot}`]: member });
  }

  /** @override */
  _attachFrameListeners() {
    super._attachFrameListeners();
    new ContextMenu5e(this.element, ".ninja-info-teammate[data-removable-slot]", [{
      name: "N5EB.InfoCard.RemoveTeamSlot",
      icon: '<i class="fas fa-trash"></i>',
      condition: target => this._canManageNinjaTeamSlots() && ninjaTeamSlotCanRemove(this.actor, target.dataset.slot),
      callback: target => this._updateNinjaTeamSlots(target.dataset.slot)
    }], { jQuery: false });
  }

  _canManageNinjaTeamSlots() {
    return game.user.isGM && this.isEditable && ninjaInfoCardEnabled(this.actor);
  }

  static #addNinjaTeamSlot() {
    return this._updateNinjaTeamSlots();
  }

  /** Expand or remove empty extra team slots without altering saved member assignments. */
  async _updateNinjaTeamSlots(removeSlot) {
    if ( !this._canManageNinjaTeamSlots() || (!removeSlot && !this.isEditMode) || this._changingNinjaTeamSlots ) return;
    const slots = ninjaTeamSlots(this.actor);
    let extras = slots.slice(3);
    if ( removeSlot ) {
      if ( !ninjaTeamSlotCanRemove(this.actor, removeSlot) ) return;
      extras = extras.filter(slot => slot !== removeSlot);
    } else {
      const next = NINJA_TEAM_SLOTS.find(slot => !slots.includes(slot));
      if ( !next ) return;
      extras.push(next);
    }
    this._changingNinjaTeamSlots = true;
    try {
      return await this.actor.update({ [`flags.n5eb.${NINJA_INFO_DATA}.extraTeamSlots`]: extras });
    } finally {
      this._changingNinjaTeamSlots = false;
    }
  }

  /** @override */
  async _prepareDetailsContext(context, options) {
    context = await super._prepareDetailsContext(context, options);
    context.showLatentBloodlineSlot = !this.actor.limited;
    if ( context.showLatentBloodlineSlot ) context.latentBloodline = this._latentBloodline;
    return context;
  }

  /** The bloodline overview is an owned Feature, identified separately from its purchasable abilities. */
  get _latentBloodline() {
    return this.actor.itemTypes.feat.find(N5eCustomCharacterSheet.#isLatentBloodline);
  }

  static #isLatentBloodline(item) {
    return item?.type === "feat" && item.flags?.n5eb?.latentBloodline === true
      && (item.system?.bloodlinePointCost == null);
  }

  static async #findLatentBloodline(event) {
    if ( !this.isEditable || this.actor.limited || this._latentBloodline ) return;
    const filters = { locked: { types: new Set(["feat"]), arbitrary: [
      { k: "flags.n5eb.latentBloodline", v: true },
      { k: "system.bloodlinePointCost", o: "in", v: [null, undefined] }
    ] } };
    const result = await CompendiumBrowser.selectOne({ filters }, this._detachOptions());
    if ( result ) await this.#addLatentBloodline(event, await fromUuid(result));
  }

  static #manageLatentBloodline(event) {
    if ( !this.actor.isOwner || this.actor.limited || !this._latentBloodline ) return;
    this._renderChild(new LatentBloodlineManager({ actor: this.actor, bloodlineId: this._latentBloodline.id }));
  }

  async #addLatentBloodline(event, item) {
    if ( !this.isEditable || this.actor.limited || this._latentBloodline || this._addingLatentBloodline ) return;
    if ( !N5eCustomCharacterSheet.#isLatentBloodline(item) ) {
      ui.notifications.warn("N5EB.LatentBloodline.Invalid", { localize: true });
      return;
    }
    this._addingLatentBloodline = true;
    try {
      const source = item.pack ? game.items.fromCompendium(item, { keepId: true }) : item;
      if ( item.pack ) foundry.utils.setProperty(source, "flags.n5eb.latentBloodlineSource", item.uuid);
      return await this._onDropCreateItems(event, [source], "copy");
    } finally {
      this._addingLatentBloodline = false;
    }
  }

  /** @override */
  async _onDrop(event) {
    if ( event.target.closest(".latent-bloodline") ) {
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
      if ( data.type !== "Item" ) {
        event.preventDefault();
        ui.notifications.warn("N5EB.LatentBloodline.Invalid", { localize: true });
        return;
      }
    }
    return super._onDrop(event);
  }

  /** @override */
  async _onDropItem(event, item) {
    if ( event.target.closest(".latent-bloodline") ) {
      if ( event._behavior === "none" ) return;
      return this.#addLatentBloodline(event, item);
    }
    return super._onDropItem(event, item);
  }

  static #openSpecialTraits(event) {
    if ( !this.isEditable || !this.isEditMode || this.actor.limited ) return;
    this._specialTraitsConfig ??= new SpecialTraitsConfig({ document: this.actor });
    return this._renderChild(this._specialTraitsConfig);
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
    return context;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if ( !this.isEditMode || !this.isEditable || this.actor.limited ) {
      await this._specialTraitsConfig?.close();
      this._specialTraitsConfig = null;
    }
    if ( this.actor.limited ) {
      this._disconnectNinjaTeamUpdates();
      this._disconnectHeaderTabArtwork();
      return;
    }
    // Reparent newly enabled parts into the tab body and discard old markup when disabled.
    const card = this.element.querySelector('[data-application-part="ninjaInfoCard"]');
    if ( ninjaInfoCardEnabled(this.actor) ) {
      const body = this.element.querySelector('[data-container-id="tabs"]');
      if ( card && body && card.parentElement !== body ) body.append(card);
      this._ninjaTeamUpdateHook ??= Hooks.on("updateActor", actor => {
        if ( actor.id === this.actor.id ) return;
        const team = ninjaInfoCardData(this.actor).team ?? {};
        if ( Object.values(team).some(member => member?.id === actor.id) ) this.render({ parts: ["ninjaInfoCard"] });
      });
    } else {
      this._disconnectNinjaTeamUpdates();
      card?.remove();
      if ( this.element.classList.contains("tab-ninjaInfoCard") ) {
        this.element.classList.remove("tab-ninjaInfoCard");
        this.element.classList.add("tab-details");
      }
    }
    this.element.classList.remove("sidebar-collapsed");
    this._layoutHeaderTabs();
    this._layoutInventory();
    this._layoutItemSections();
    this._syncDeathOverlay();
    this.#bindHardcorePart();
  }

  #bindHardcorePart() {
    const part = this.element.querySelector('[data-application-part="hardcore"]');
    if ( part === this.#hardcorePart ) return;
    this.#hardcorePart = part;
    if ( !part ) return;
    const activate = event => {
      const control = event.target.closest?.(".hardcore-region");
      if ( !control || (event.type === "keydown" && !["Enter", " "].includes(event.key)) ) return;
      event.preventDefault();
      if ( event.repeat ) return;
      const region = HARDCORE_BODY_REGIONS.find(entry => entry.id === control.dataset.region);
      if ( !region ) return;
      this.#hardcoreSelection = this.#hardcoreSelection === region ? undefined : region;
      for ( const path of part.querySelectorAll(".hardcore-region") ) {
        path.setAttribute("aria-pressed", String(path.dataset.region === this.#hardcoreSelection?.id));
      }
      part.querySelector(".hardcore-selection").value = game.i18n.localize(
        this.#hardcoreSelection?.label ?? "N5EB.Hardcore.SelectBodyPart"
      );
    };
    part.addEventListener("click", activate);
    part.addEventListener("keydown", activate);
  }

  _disconnectNinjaTeamUpdates() {
    if ( this._ninjaTeamUpdateHook == null ) return;
    Hooks.off("updateActor", this._ninjaTeamUpdateHook);
    this._ninjaTeamUpdateHook = null;
  }

  /** The compact inventory omits the counter. Item attunement actions remain available. */
  _renderAttunement() {}

  _layoutHeaderTabs() {
    const tabs = this.element.querySelector("nav.n5eb-header-tabs");
    const body = this.element.querySelector(".sheet-body");
    if ( !tabs || !body ) {
      this._disconnectHeaderTabArtwork();
      return;
    }
    if ( body.previousElementSibling !== tabs ) body.before(tabs);
    if ( this._headerTabArtworkNav !== tabs ) {
      this._disconnectHeaderTabArtwork();
      this._headerTabArtworkNav = tabs;
      const update = () => this._drawHeaderTabArtwork(tabs);
      this._headerTabResize = new ResizeObserver(update);
      this._headerTabResize.observe(tabs);
      for ( const tab of tabs.querySelectorAll(":scope > .item") ) this._headerTabResize.observe(tab);
      this._headerTabChanges = new MutationObserver(update);
      this._headerTabChanges.observe(tabs, {
        subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"]
      });
    }
    this._drawHeaderTabArtwork(tabs);
  }

  _disconnectHeaderTabArtwork() {
    this._headerTabResize?.disconnect();
    this._headerTabChanges?.disconnect();
    this._headerTabArtworkNav = null;
  }

  /** Render the smoke gradient only once in each visible area, including where the curves overlap. */
  _drawHeaderTabArtwork(nav) {
    if ( nav !== this._headerTabArtworkNav || !nav.isConnected ) return;
    const width = nav.clientWidth;
    const height = nav.clientHeight;
    const tabs = Array.from(nav.querySelectorAll(":scope > .item:not([hidden])"))
      .filter(tab => tab.offsetWidth > 0);
    let artwork = nav.querySelector(":scope > .header-tab-artwork");
    if ( !tabs.length || !width || !height ) {
      artwork?.replaceChildren();
      return;
    }
    if ( !artwork ) {
      artwork = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      artwork.classList.add("header-tab-artwork");
      artwork.setAttribute("aria-hidden", "true");
      nav.prepend(artwork);
    }

    const prefix = "n5eb-tab-" + String(this.id).replace(/[^a-z0-9_-]/gi, "");
    const bottom = height - 1;
    const curve = (left, right) => `M ${left - 34} ${bottom} C ${left - 10} ${bottom} ${left - 18} .5 ${left} .5 H ${right} C ${right + 18} .5 ${right + 10} ${bottom} ${right + 34} ${bottom}`;
    const shapes = tabs.map((tab, index) => ({
      index, active: tab.classList.contains("active"),
      left: tab.offsetLeft, right: tab.offsetLeft + tab.offsetWidth
    }));
    const outer = curve(shapes[0].left, shapes.at(-1).right);
    const activeIndex = shapes.findIndex(tab => tab.active);
    const layers = shapes.slice().sort((a, b) => Math.abs(b.index - activeIndex) - Math.abs(a.index - activeIndex));

    let defs = `<linearGradient id="${prefix}-smoke" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#211c24" stop-opacity=".30"/><stop offset="1" stop-color="#120f15" stop-opacity=".58"/></linearGradient>`;
    let paths = `<path d="${outer} Z" fill="#17151b" fill-opacity=".18"/>`;
    for ( const [index, layer] of layers.entries() ) {
      const mask = `${prefix}-${index}`;
      const occluded = layers.slice(index + 1).map(tab =>
        `<path d="${curve(tab.left, tab.right)} Z" fill="black" stroke="black" stroke-width=".5"/>`
      ).join("");
      defs += `<mask id="${mask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="white"/>${occluded}</mask>`;

      // Clip the HTML label with the same foreground silhouettes that mask the tab artwork.
      // SVG mask coordinates for the label are local to its span, not the navigation bar.
      const tab = tabs[layer.index];
      const label = tab.querySelector(":scope > span");
      if ( label ) {
        const labelMask = `${prefix}-label-${layer.index}`;
        const maskImage = occluded ? `url("#${labelMask}")` : "";
        if ( label.style.maskImage !== maskImage ) label.style.maskImage = maskImage;
        if ( occluded ) {
          const x = layer.left + label.offsetLeft;
          const y = tab.offsetTop + label.offsetTop;
          const w = label.offsetWidth;
          const h = label.offsetHeight;
          defs += `<mask id="${labelMask}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="white"/><g transform="translate(${-x} ${-y})">${occluded}</g></mask>`;
        }
      }

      const fill = layer.active ? "#bfa27b" : `url(#${prefix}-smoke)`;
      const stroke = layer.active ? "#e3ca9c" : "#bfa27b";
      paths += `<path d="${curve(layer.left, layer.right)} Z" mask="url(#${mask})" fill="${fill}" stroke="${stroke}" stroke-width="1" stroke-opacity="${layer.active ? 1 : .72}"/>`;
    }
    paths += `<path d="${outer}" fill="none" stroke="#bfa27b" stroke-width="1" stroke-linecap="round"/><rect x="0" y="${height - 2}" width="${width}" height="2" fill="#bfa27b"/>`;
    artwork.setAttribute("viewBox", `0 0 ${width} ${height}`);
    artwork.innerHTML = `<defs>${defs}</defs>${paths}`;
  }

  /** @override */
  async _onClose(options) {
    this._disconnectNinjaTeamUpdates();
    await this._specialTraitsConfig?.close();
    this._specialTraitsConfig = null;
    this._disconnectHeaderTabArtwork();
    await super._onClose(options);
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

  /** Restore independent Jutsu and Feature section states from the saved sheet preferences. */
  _layoutItemSections() {
    const sections = this.element.querySelectorAll(
      '.tab[data-tab="spells"] .items-section[data-rank], .tab[data-tab="features"] .items-section'
    );
    for ( const section of sections ) {
      const heading = section.querySelector(":scope > .items-header > h3.item-name");
      const list = section.querySelector(":scope > .item-list");
      if ( !heading || !list || heading.querySelector(".item-section-toggle") ) continue;

      const { rank, jutsuCategory, groupOrigin, groupActivation } = section.dataset;
      const key = rank ? `jutsu:${jutsuCategory ?? rank}`
        : groupOrigin !== undefined ? `feature:origin:${groupOrigin}` : `feature:activation:${groupActivation}`;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "unbutton item-section-toggle always-interactive";
      const icon = document.createElement("i");
      icon.className = "fa-solid";
      icon.setAttribute("aria-hidden", "true");
      button.append(icon, ...heading.childNodes);
      heading.append(button);

      const update = () => {
        const collapsed = this.expandedSections.get(key) === false;
        list.hidden = collapsed;
        button.setAttribute("aria-expanded", String(!collapsed));
        icon.classList.toggle("fa-caret-right", collapsed);
        icon.classList.toggle("fa-caret-down", !collapsed);
      };
      button.addEventListener("click", event => {
        event.stopPropagation();
        this._setExpandedSection(key, this.expandedSections.get(key) === false);
        update();
      });
      update();
    }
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
