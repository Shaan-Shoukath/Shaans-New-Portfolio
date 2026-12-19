/**
 * Can this device run the 3D flight sim? Tiny on purpose: the launcher imports
 * this file (not the sim) to decide between "3D flight" and the 2D arcade.
 */
export function canRun3D(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData) return false;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    // Hand the test context back straight away: browsers cap live contexts.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

let cached: boolean | null = null;
/** canRun3D(), asked once per page: the test itself makes (and drops) a WebGL context. */
export function canRun3DOnce(): boolean {
  if (cached === null) cached = canRun3D();
  return cached;
}
