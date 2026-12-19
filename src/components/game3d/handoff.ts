/**
 * The hero's live screen hands its camera to the game when Play is pressed, so the
 * game can swoop from the same view. Tiny and three-free on purpose: the hero's
 * launcher code imports it in the first bundle.
 */
export type CameraPose = { px: number; py: number; pz: number; qx: number; qy: number; qz: number; qw: number; fov: number };

let pose: CameraPose | null = null;

export const setHandoff = (p: CameraPose | null) => {
  pose = p;
};

/** Read once: the next game start gets the pose, later ones don't. */
export function takeHandoff() {
  const p = pose;
  pose = null;
  return p;
}
