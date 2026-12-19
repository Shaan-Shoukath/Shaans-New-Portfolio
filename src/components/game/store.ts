/** The game's sound switch, in localStorage. Shared by the 3D sim (and any game that wants it). */
export const SOUND_KEY = "kochi-drone-sound";

/** Sound is on unless the visitor switched it off. */
export function readSound() {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* private mode: it lasts for this visit only */
  }
}
