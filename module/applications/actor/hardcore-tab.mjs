const torso = "M90.6 61.6 Q100 64 109.4 61.6 C112 65 117 65.5 123 65.5 C131 65.4 138 67.6 142.5 74 C139 83 134 93 132 104 C128 115 125 124 124 135 C123 146 127 156 130 167 C118 167 107 168 100 177 C93 168 82 167 70 167 C73 156 77 146 76 135 C75 124 72 115 68 104 C66 93 61 83 57.5 74 C62 67.6 69 65.4 77 65.5 C83 65.5 88 65 90.6 61.6 Z";
const head = "M100 15 C91.5 15 85.7 21.4 85.7 30.8 L85.6 37 C82.8 34.9 82.9 40.7 84.1 44.1 C84.8 46.2 86.1 47.1 87.3 45.8 C87.7 49.4 89.9 53.4 90.2 57.4 L90.6 61.6 Q100 64 109.4 61.6 L109.8 57.4 C110.1 53.4 112.3 49.4 112.7 45.8 C113.9 47.1 115.2 46.2 115.9 44.1 C117.1 40.7 117.2 34.9 114.4 37 L114.3 30.8 C114.3 21.4 108.5 15 100 15 Z";
const eyes = "M88 34 H112 Q114 34 114 36 V40 Q114 42 112 42 H88 Q86 42 86 40 V36 Q86 34 88 34 Z";
// The ends of the wrist and ankle seams are shared by their two adjoining contours.
const arm = `M57.5 74 C51.2 81.8 51.5 91.2 49.5 101 C47.5 112 44.4 123.5 41 133
  C37.4 143.5 36.7 157 32.4 164.9 L43.9 166.9 C48 156.4 53.5 147.7 57.3 136
  C61 124.8 64.4 114.6 68 104 C66 93 61 83 57.5 74 Z`;
const hand = `M32.4 164.9 C29.9 166.6 26.7 166.5 23.8 169 L17.9 173.4
  C16.7 174.4 17.4 176.4 19.1 175.9 L26.4 172.9 C27.8 172.2 28 173.6 27.6 174.6
  L23.5 185.8 C22.6 188.2 24.9 189.5 26 187.1 L29.7 179.7 Q30.4 178.9 30.2 180
  L28.9 190.7 C28.5 193.1 31.2 193.6 31.7 191 L33.9 180.9 Q34.4 179.9 34.6 181
  L34.6 191.4 C34.5 193.8 37.3 194 37.5 191.4 L38.4 181.2 Q38.9 180.4 39.1 181.4
  L40.3 188.7 C40.6 190.9 43 190.7 43 188.5 L42.8 180.3 C43.3 175 42 171.4 43.9 166.9 Z`;
const leg = `M70 167 C82 167 93 168 100 177 C97 185 96.3 196 95 208
  C93.6 221 90.8 232.7 89.5 239 C88.1 245.6 87.5 250 88 256.8 C89.2 265 87.6 275 85.8 284
  C84.1 291.8 84.2 299.8 83 303.4 L73.3 302.8 C74.2 295 72 286 71.1 278
  C69.7 268 68.8 259.2 70.9 250 C72 244.9 72.5 238.5 71.7 231.5
  C69.9 217.4 67.5 207.8 66.5 196.7 C65.3 185.5 66.1 175.2 70 167 Z`;
const foot = `M83 303.4 C82.5 307 84.8 312 81.8 316.6 C79.9 320 77.6 321.8 74.8 320.2
  C73.4 322 71.2 321.9 69.9 320.4 C66.6 320.6 64.8 318.9 66 316
  C68.6 309.9 72.6 307.7 73.3 302.8 Z`;

export const HARDCORE_BODY_REGIONS = [
  { id: "head", label: "N5EB.Hardcore.Head", contour: head },
  { id: "eyes", label: "N5EB.Hardcore.Eyes", contour: eyes, overlay: true },
  { id: "torso", label: "N5EB.Hardcore.Torso", contour: torso },
  { id: "rightArm", label: "N5EB.Hardcore.RightArm", contour: arm },
  { id: "leftArm", label: "N5EB.Hardcore.LeftArm", contour: arm, mirror: true },
  { id: "rightHand", label: "N5EB.Hardcore.RightHand", contour: hand, extremity: true },
  { id: "leftHand", label: "N5EB.Hardcore.LeftHand", contour: hand, mirror: true, extremity: true },
  { id: "rightLeg", label: "N5EB.Hardcore.RightLeg", contour: leg },
  { id: "leftLeg", label: "N5EB.Hardcore.LeftLeg", contour: leg, mirror: true },
  { id: "rightFoot", label: "N5EB.Hardcore.RightFoot", contour: foot, extremity: true },
  { id: "leftFoot", label: "N5EB.Hardcore.LeftFoot", contour: foot, mirror: true, extremity: true }
];

/** Hardcore is a world setting and uses the full character sheet only. */
export function hardcoreEnabled(actor) {
  return !actor.limited && game.settings.get("n5eb", "hardcoreMode");
}
