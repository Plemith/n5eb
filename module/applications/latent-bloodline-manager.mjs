import Application5e from "./api/application.mjs";
import CompendiumBrowser from "./compendium-browser.mjs";
import ContextMenu5e from "./context-menu.mjs";

/** Manage the owned latent abilities and points of one selected bloodline. */
export default class LatentBloodlineManager extends Application5e {
  static DEFAULT_OPTIONS = {
    classes: ["latent-bloodline-manager"],
    actor: null,
    bloodlineId: null,
    position: { width: 500, height: 440 },
    window: { title: "", icon: "", resizable: true },
    actions: {
      addBloodlineFeature: LatentBloodlineManager.#addFeature,
      showBloodlineFeature: LatentBloodlineManager.#showFeature
    }
  };

  static PARTS = {
    content: {
      template: "systems/n5eb/templates/apps/latent-bloodline-manager.hbs",
      scrollable: [".bloodline-features"]
    }
  };

  static #purchasing = new Set();
  #itemHooks = [];
  #selecting = false;

  get actor() { return this.options.actor; }

  get bloodline() { return this.actor?.items.get(this.options.bloodlineId); }

  get #state() {
    const feats = this.actor.itemTypes.feat;
    const items = feats.filter(item => item.getFlag("n5eb", "latentBloodlineOwner") === this.options.bloodlineId);
    const max = 10 * feats.filter(item => item.system.identifier === "bloodline-latent"
      || item.name.trim().toLowerCase() === "bloodline, latent").length;
    const spent = items.reduce((sum, item) => sum + (item.system.bloodlinePointCost ?? 0), 0);
    return { items, max, spent, remaining: Math.max(0, max - spent) };
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const state = this.#state;
    return { ...context, ...state, name: this.bloodline?.name, canAdd: this.actor.isOwner
      && !!this.bloodline && state.remaining > 0 };
  }

  /** @override */
  _attachFrameListeners() {
    super._attachFrameListeners();
    new ContextMenu5e(this.element, ".bloodline-feature[data-item-id]", [{
      name: "Delete",
      icon: '<i class="fas fa-trash"></i>',
      condition: target => this.actor.isOwner && !!this.#ownedPurchase(target),
      callback: target => {
        if ( !this.actor.isOwner ) return;
        return this.#ownedPurchase(target)?.deleteDialog({ sheet: this });
      }
    }], { jQuery: false });
  }

  #ownedPurchase(target) {
    return this.#state.items.find(item => item.id === target.dataset.itemId);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    if ( this.#itemHooks.length ) return;
    const refresh = item => {
      if ( item.parent?.uuid !== this.actor.uuid ) return;
      if ( !this.bloodline ) this.close();
      else this.render();
    };
    for ( const hook of ["createItem", "updateItem", "deleteItem"] ) {
      this.#itemHooks.push({ hook, id: Hooks.on(hook, refresh) });
    }
  }

  async _onClose(options) {
    for ( const { hook, id } of this.#itemHooks ) Hooks.off(hook, id);
    this.#itemHooks = [];
    await super._onClose(options);
  }

  /**
   * Resolve the exact source overview, including characters created before explicit source tracking.
   */
  async #sourceOverview() {
    const overview = this.bloodline;
    if ( !overview?.getFlag("n5eb", "latentBloodline") ) return null;
    const uuid = overview.getFlag("n5eb", "latentBloodlineSource")
      ?? overview._stats?.compendiumSource ?? overview.flags?.core?.sourceId;
    let source = uuid ? await fromUuid(uuid) : null;
    if ( !source?.pack || source.getFlag("n5eb", "latentBloodline") !== true ) {
      const legacy = overview.getFlag("n5eb", "legacyImport");
      if ( legacy?.sourcePack && legacy?.sourceId ) {
        const pack = game.packs.get(`n5eb.${legacy.sourcePack}`);
        if ( pack?.visible ) source = await pack.getDocument(legacy.sourceId);
      }
    }
    if ( source?.pack && source.getFlag("n5eb", "latentBloodline") === true && source.folder?.id ) return source;
    return null;
  }

  static #eligibleFeature(item) {
    const cost = item?.system?.bloodlinePointCost;
    return item?.type === "feat" && item.system.type?.value === "latentAbility"
      && Number.isInteger(cost) && cost >= 0;
  }

  static async #addFeature() {
    if ( this.#selecting || !this.actor.isOwner || !this.bloodline || this.#state.remaining <= 0 ) return;
    this.#selecting = true;
    try {
      const source = await this.#sourceOverview();
      if ( !source ) {
        ui.notifications.warn("N5EB.LatentBloodline.SourceMissing", { localize: true });
        return;
      }
      const pack = game.packs.get(source.pack);
      if ( !pack?.visible ) return;
      const folderId = source.folder.id;
      const index = await pack.getIndex({ fields: [
        "folder", "system.type.value", "system.bloodlinePointCost", "system.prerequisites.repeatable"
      ] });
      const entries = index.filter(entry => (entry.folder?.id ?? entry.folder?._id ?? entry.folder) === folderId
        && LatentBloodlineManager.#eligibleFeature(entry));
      const owned = new Set(this.#state.items.map(item => item.getFlag("n5eb", "latentBloodlinePurchaseSource")));
      const allowed = new Set(entries.filter(entry => entry.system.prerequisites?.repeatable
        || !owned.has(entry.uuid)).map(entry => entry.uuid));
      if ( !allowed.size ) {
        ui.notifications.info("N5EB.LatentBloodline.NoFeatures", { localize: true });
        return;
      }
      await CompendiumBrowser.selectOne({
        filters: { locked: { types: new Set(["feat"]), arbitrary: [{ k: "uuid", o: "in", v: allowed }] } },
        form: { closeOnSubmit: false },
        selection: { label: "N5EB.LatentBloodline.AddFeatureButton",
          validate: selected => this.#purchase(selected.first(), allowed, source, entries) }
      });
    } finally {
      this.#selecting = false;
    }
  }

  /**
   * Check each named prerequisite against owned features sourced from this bloodline's exact folder.
   * Ampersands require every group, while "or" allows alternative features within a group.
   */
  #missingRequirements(item, entries) {
    const text = item.system.requirements?.trim();
    if ( !text ) return [];
    const owned = new Set();
    for ( const feature of this.actor.itemTypes.feat ) {
      const legacy = feature.getFlag("n5eb", "legacyImport");
      const source = feature.getFlag("n5eb", "latentBloodlinePurchaseSource")
        ?? feature._stats?.compendiumSource ?? feature.flags?.core?.sourceId;
      if ( source ) owned.add(source);
      if ( legacy?.sourcePack && legacy?.sourceId ) {
        owned.add(`Compendium.n5eb.${legacy.sourcePack}.Item.${legacy.sourceId}`);
      }
    }
    const sourceNames = new Set(entries.map(entry => entry.name.trim().toLowerCase()));
    const ownedNames = new Set(entries.filter(entry => owned.has(entry.uuid))
      .map(entry => entry.name.trim().toLowerCase()));
    return text.split(/\s+&\s+/).filter(group => {
      const normalized = group.trim().toLowerCase();
      if ( sourceNames.has(normalized) ) return !ownedNames.has(normalized);
      return !group.split(/\s+or\s+/i).some(name => ownedNames.has(name.trim().toLowerCase()));
    });
  }

  async #purchase(uuid, allowed, source, entries) {
    const lock = this.actor.uuid;
    if ( LatentBloodlineManager.#purchasing.has(lock) ) return false;
    LatentBloodlineManager.#purchasing.add(lock);
    try {
      if ( !allowed.has(uuid) || !this.actor.isOwner || !this.bloodline ) return false;
      const item = await fromUuid(uuid);
      if ( !LatentBloodlineManager.#eligibleFeature(item) || item.pack !== source.pack
        || item.folder?.id !== source.folder.id ) return false;
      const state = this.#state;
      if ( !this.bloodline ) return false;
      if ( state.remaining <= 0 || item.system.bloodlinePointCost > state.remaining ) {
        return game.i18n.format("N5EB.LatentBloodline.InsufficientPoints", {
          total: state.spent + item.system.bloodlinePointCost, max: state.max
        });
      }
      if ( !item.system.prerequisites?.repeatable
        && state.items.some(owned => owned.getFlag("n5eb", "latentBloodlinePurchaseSource") === uuid) ) return false;
      const missing = this.#missingRequirements(item, entries);
      if ( missing.length ) {
        return game.i18n.format("N5EB.LatentBloodline.MissingRequirements", {
          name: item.name, requirements: missing.join(" & ")
        });
      }
      const data = game.items.fromCompendium(item);
      foundry.utils.setProperty(data, "flags.n5eb.latentBloodlineOwner", this.bloodline.id);
      foundry.utils.setProperty(data, "flags.n5eb.latentBloodlinePurchaseSource", uuid);
      const created = await this.actor.createEmbeddedDocuments("Item", [data]);
      return created.length === 1;
    } finally {
      LatentBloodlineManager.#purchasing.delete(lock);
    }
  }

  static #showFeature(event, target) {
    this.actor.items.get(target.dataset.itemId)?.sheet.render(true);
  }
}
