/**
 * Every sound in the drone games, synthesised with Web Audio: no audio files.
 * One AudioContext, made on the first user gesture (unlock), feeding
 * master gain 0.5 -> compressor -> speakers. One shared second of white noise
 * is the raw material for wind, rain, splashes and crashes.
 *
 * Standalone on purpose (no imports): the 2D arcade game and the 3D game both use it.
 * Every method is safe to call before unlock(), while muted, or with no Web Audio at all.
 */

export type Sfx = ReturnType<typeof createSfx>;

const MASTER = 0.5;
const HUM_BASE = 92; // Hz: a small quad at idle
const SEMITONE = 2 ** (1 / 12);

export function createSfx(opts: { reducedMotion?: boolean } = {}) {
  let ac: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let muted = false;

  let humOscA: OscillatorNode | null = null;
  let humOscB: OscillatorNode | null = null;
  let humGain: GainNode | null = null;
  let humAt = 0;
  let rainGain: GainNode | null = null;
  let rainLevel = -1;

  /** Call inside a click / key / touch handler: browsers only start audio from a gesture. */
  function unlock() {
    if (!ac) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        ac = new Ctor();
      } catch {
        return;
      }
      const comp = ac.createDynamicsCompressor();
      master = ac.createGain();
      master.gain.value = muted ? 0 : MASTER;
      master.connect(comp);
      comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ac.state === "suspended") void ac.resume().catch(() => {});
  }

  const live = () => !!ac && !!master && !muted && ac.state !== "closed";

  // ── building blocks ──
  function envelope(g: GainNode, t0: number, peak: number, dur: number, attack = 0.006) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  /** One oscillator note, f0 gliding to f1. Returns the oscillator (for FM / vibrato). */
  function tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    at: number,
    dur: number,
    peak: number,
    through?: AudioNode,
  ): OscillatorNode {
    const o = ac!.createOscillator();
    const g = ac!.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    envelope(g, at, peak, dur);
    o.connect(g);
    g.connect(through ?? master!);
    o.start(at);
    o.stop(at + dur + 0.03);
    return o;
  }

  /** A burst of filtered noise, the filter sweeping f0 -> f1. Returns its gain node (for tremolo). */
  function noise(
    type: BiquadFilterType,
    f0: number,
    f1: number,
    q: number,
    at: number,
    dur: number,
    peak: number,
    attack = 0.006,
  ): GainNode {
    const src = ac!.createBufferSource();
    const filter = ac!.createBiquadFilter();
    const g = ac!.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(f1, at + dur);
    envelope(g, at, peak, dur, attack);
    src.connect(filter);
    filter.connect(g);
    g.connect(master!);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.03);
    return g;
  }

  /** A low-frequency oscillator wobbling `param` by +-depth for `dur` seconds. */
  function lfo(param: AudioParam, hz: number, depth: number, at: number, dur: number, type: OscillatorType = "sine") {
    const o = ac!.createOscillator();
    const g = ac!.createGain();
    o.type = type;
    o.frequency.value = hz;
    g.gain.value = depth;
    o.connect(g);
    g.connect(param);
    o.start(at);
    o.stop(at + dur + 0.03);
  }

  function filterNode(type: BiquadFilterType, hz: number, q = 1): BiquadFilterNode {
    const f = ac!.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(master!);
    return f;
  }

  // ── continuous beds ──
  /** Rotor hum on/off. Two detuned saws through a lowpass, chopped at 18 Hz like blades. */
  function humOn(on: boolean) {
    if (!ac || !master || opts.reducedMotion) return;
    const now = ac.currentTime;
    if (on && !humGain) {
      const lp = filterNode("lowpass", 600, 0.7);
      humGain = ac.createGain();
      humGain.gain.value = 0;
      humGain.connect(lp);
      humOscA = ac.createOscillator();
      humOscB = ac.createOscillator();
      humOscA.type = humOscB.type = "sawtooth";
      humOscA.frequency.value = HUM_BASE;
      humOscB.frequency.value = HUM_BASE * 1.5;
      humOscB.detune.value = 9;
      humOscA.connect(humGain);
      humOscB.connect(humGain);
      const chop = ac.createOscillator();
      const chopDepth = ac.createGain();
      chop.type = "square";
      chop.frequency.value = 18;
      chopDepth.gain.value = 0.018;
      chop.connect(chopDepth);
      chopDepth.connect(humGain.gain);
      humOscA.start();
      humOscB.start();
      chop.start();
    }
    humGain?.gain.setTargetAtTime(on ? 0.06 : 0, now, on ? 0.08 : 0.05);
  }

  /** Per frame is fine (throttled inside). level 0..1 = altitude / throttle, holding = climbing now. */
  function hum(level: number, holding: boolean) {
    if (!ac || !humOscA || !humOscB) return;
    const now = ac.currentTime;
    if (now - humAt < 0.05) return;
    humAt = now;
    const f = HUM_BASE * (1 + 0.35 * Math.max(0, Math.min(1, level)) + (holding ? 0.16 : 0));
    humOscA.frequency.setTargetAtTime(f, now, 0.08);
    humOscB.frequency.setTargetAtTime(f * 1.5, now, 0.08);
  }

  /** Rain bed: true / false, or a level 0..1. */
  function rain(level: boolean | number) {
    if (!ac || !master) return;
    const v = typeof level === "number" ? Math.max(0, Math.min(1, level)) : level ? 1 : 0;
    if (v === rainLevel) return;
    rainLevel = v;
    if (!rainGain) {
      if (v === 0) return;
      const src = ac.createBufferSource();
      const hp = ac.createBiquadFilter();
      src.buffer = noiseBuf;
      src.loop = true;
      hp.type = "bandpass";
      hp.frequency.value = 2600;
      hp.Q.value = 0.4;
      rainGain = ac.createGain();
      rainGain.gain.value = 0;
      src.connect(hp);
      hp.connect(rainGain);
      rainGain.connect(master);
      src.start();
    }
    rainGain.gain.setTargetAtTime(v * 0.09, ac.currentTime, 0.4);
  }

  // ── one-shots ──
  function click() {
    if (!live()) return;
    tone("square", 880, 620, ac!.currentTime, 0.05, 0.07);
  }

  /** Parcel pickup arpeggio; each combo step is a semitone higher. */
  function pickup(step = 0) {
    if (!live()) return;
    const now = ac!.currentTime;
    const k = SEMITONE ** Math.min(step, 12);
    tone("triangle", 659 * k, 659 * k, now, 0.13, 0.2);
    tone("triangle", 988 * k, 988 * k, now + 0.045, 0.13, 0.2);
    tone("triangle", 1319 * k, 1319 * k, now + 0.09, 0.2, 0.2);
  }

  function combo() {
    if (!live()) return;
    const now = ac!.currentTime;
    const lp = filterNode("lowpass", 2600);
    tone("square", 784, 784, now + 0.12, 0.08, 0.1, lp);
    tone("square", 1175, 1175, now + 0.2, 0.08, 0.1, lp);
    tone("square", 1568, 1568, now + 0.28, 0.22, 0.1, lp);
  }

  function caw() {
    if (!live()) return;
    const now = ac!.currentTime;
    const bp = filterNode("bandpass", 1200, 4);
    for (let i = 0; i < 2; i++) {
      const at = now + i * 0.23;
      const o = tone("sawtooth", 520, 330, at, 0.18, 0.5, bp);
      lfo(o.frequency, 70, 60, at, 0.18);
    }
  }

  function kite() {
    if (!live()) return;
    const now = ac!.currentTime;
    const g = noise("bandpass", 1800, 1400, 2, now, 0.45, 0.22, 0.03);
    lfo(g.gain, 22, 0.12, now, 0.45);
  }

  function crash() {
    if (!live()) return;
    const now = ac!.currentTime;
    noise("lowpass", 3000, 200, 0.7, now, 0.5, 0.7);
    tone("sine", 160, 40, now, 0.45, 0.6);
  }

  function splash() {
    if (!live()) return;
    const now = ac!.currentTime;
    noise("bandpass", 500, 2600, 0.8, now, 0.4, 0.5, 0.02);
    tone("sine", 900, 500, now + 0.1, 0.07, 0.16);
    tone("sine", 1250, 700, now + 0.17, 0.07, 0.13);
    tone("sine", 1600, 900, now + 0.25, 0.08, 0.1);
  }

  function shieldOn() {
    if (!live()) return;
    const now = ac!.currentTime;
    tone("triangle", 523, 523, now, 0.14, 0.2);
    tone("triangle", 784, 784, now + 0.1, 0.28, 0.2);
  }

  function shieldBreak() {
    if (!live()) return;
    const now = ac!.currentTime;
    tone("sine", 2637, 2637, now, 0.22, 0.16);
    tone("sine", 3520, 3520, now + 0.02, 0.18, 0.12);
    tone("sine", 4186, 4186, now + 0.05, 0.25, 0.09);
    noise("highpass", 5000, 5000, 0.7, now, 0.06, 0.2);
  }

  /** C5 E5 G5 C6, the last one held with vibrato. */
  function newBest() {
    if (!live()) return;
    const now = ac!.currentTime + 0.25;
    const lp = filterNode("lowpass", 2400);
    tone("square", 523.25, 523.25, now, 0.12, 0.13, lp);
    tone("square", 659.25, 659.25, now + 0.12, 0.12, 0.13, lp);
    tone("square", 783.99, 783.99, now + 0.24, 0.12, 0.13, lp);
    const last = tone("square", 1046.5, 1046.5, now + 0.36, 0.6, 0.13, lp);
    lfo(last.frequency, 6, 14, now + 0.46, 0.5);
  }

  function thunder() {
    if (!live()) return;
    const now = ac!.currentTime;
    noise("lowpass", 420, 60, 0.6, now, 1.9, 0.9, 0.06);
    tone("sine", 62, 34, now, 1.3, 0.45);
  }

  /** The Kochi metro's two-note door chime, more or less. */
  function chime() {
    if (!live()) return;
    const now = ac!.currentTime;
    tone("sine", 784, 784, now, 0.45, 0.12);
    tone("triangle", 784, 784, now, 0.3, 0.04);
    tone("sine", 587, 587, now + 0.3, 0.6, 0.12);
    tone("triangle", 587, 587, now + 0.3, 0.4, 0.04);
  }

  /** Bamboo and rope under load: the fishing net coming down. */
  function creak() {
    if (!live()) return;
    const now = ac!.currentTime;
    const bp = filterNode("bandpass", 900, 9);
    for (let i = 0; i < 2; i++) {
      const at = now + i * 0.55;
      const o = tone("sawtooth", 130 + i * 20, 190 - i * 50, at, 0.42, 0.55, bp);
      lfo(o.frequency, 9, 14, at, 0.42);
    }
  }

  function setMuted(next: boolean) {
    muted = next;
    if (ac && master) master.gain.setTargetAtTime(next ? 0 : MASTER, ac.currentTime, 0.02);
  }

  function suspend() {
    if (ac && ac.state === "running") void ac.suspend().catch(() => {});
  }
  function resume() {
    if (ac && ac.state === "suspended") void ac.resume().catch(() => {});
  }

  function dispose() {
    const closing = ac;
    ac = master = noiseBuf = humOscA = humOscB = humGain = rainGain = null;
    if (closing && closing.state !== "closed") void closing.close().catch(() => {});
  }

  return {
    unlock,
    setMuted,
    suspend,
    resume,
    dispose,
    humOn,
    hum,
    rain,
    click,
    pickup,
    combo,
    caw,
    kite,
    crash,
    splash,
    shieldOn,
    shieldBreak,
    newBest,
    thunder,
    chime,
    creak,
  };
}
