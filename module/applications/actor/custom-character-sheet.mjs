import CharacterActorSheet from "./character-sheet.mjs";

/** Opt-in character layout. Keep shared mechanics and templates on the base sheet. */
export default class N5eCustomCharacterSheet extends CharacterActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["n5eb-custom-character"]
  };
}
