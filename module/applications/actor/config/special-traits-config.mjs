import BaseConfigSheet from "../api/base-config-sheet.mjs";
import { createCheckboxInput } from "../../fields.mjs";

const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

/** Prepare the original Special Traits fields for either an actor tab or the config window. */
export function prepareSpecialTraitsContext(actor, context, { disabled = false } = {}) {
  const sections = [];
  const source = context.editable ? actor._source : actor;
  const flags = context.flags = {
    classes: Object.values(actor.classes)
      .map(cls => ({ value: cls.id, label: cls.name }))
      .sort((lhs, rhs) => lhs.label.localeCompare(rhs.label, game.i18n.lang)),
    data: source.flags?.n5eb ?? {},
    disabled
  };

  // Character Flags
  for ( const [key, config] of Object.entries(CONFIG.DND5E.characterFlags) ) {
    const flag = { ...config, name: `flags.n5eb.${key}`, value: foundry.utils.getProperty(flags.data, key) };
    const fieldOptions = { label: config.name, hint: config.hint };
    if ( config.type === Boolean ) {
      flag.field = new BooleanField(fieldOptions);
      flag.input = createCheckboxInput;
    }
    else if ( config.type === Number ) flag.field = new NumberField(fieldOptions);
    else flag.field = new StringField(fieldOptions);

    if ( !config.deprecated || flag.value ) {
      sections[config.section] ??= [];
      sections[config.section].push(flag);
    }
  }

  // Global Bonuses
  const globals = [];
  const addBonus = field => {
    if ( field instanceof SchemaField ) Object.values(field.fields).forEach(f => addBonus(f));
    else globals.push({ field, name: field.fieldPath, value: foundry.utils.getProperty(source, field.fieldPath) });
  };
  addBonus(actor.system.schema.fields.bonuses);
  if ( globals.length ) sections[game.i18n.localize("DND5E.BONUSES.FIELDS.bonuses.label")] = globals;

  flags.sections = Object.entries(sections).map(([label, fields]) => ({ label, fields }));

  return context;
}

/** Preserve the actor sheet's existing handling of cleared flags and synthetic actor overrides. */
export function cleanActorFlagUpdates(actor, submitData) {
  // Remove any flags that are false-ish
  for ( const [key, value] of Object.entries(submitData.flags?.n5eb ?? {}) ) {
    if ( value ) continue;

    // Keep the flag for synthetic actor overrides
    if ( actor.isToken && actor.parent.baseActor.getFlag("n5eb", key) ) continue;

    delete submitData.flags.n5eb[key];
    if ( foundry.utils.hasProperty(actor._source, `flags.n5eb.${key}`) ) {
      submitData.flags.n5eb[`-=${key}`] = null;
    }
  }
}

/** Configure an actor's original class, special traits and global bonuses in a separate window. */
export default class SpecialTraitsConfig extends BaseConfigSheet {
  static DEFAULT_OPTIONS = {
    classes: ["special-traits"],
    position: { width: 520, height: 650 },
    window: { resizable: true }
  };

  static PARTS = {
    config: {
      template: "systems/n5eb/templates/actors/tabs/creature-special-traits.hbs",
      scrollable: [""]
    }
  };

  /** @override */
  get title() {
    return game.i18n.localize("DND5E.SpecialTraits");
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.editable = this.isEditable;
    context.system = this.document.system;
    context.tab = null;
    return prepareSpecialTraitsContext(this.document, context, { disabled: !this.isEditable });
  }

  /** @override */
  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);
    cleanActorFlagUpdates(this.document, submitData);
    return submitData;
  }
}
