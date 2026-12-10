// Fermeture de la visionneuse en glissant vers le bas (MediaPager.swift de l'app) : la photo suit le doigt et
// rétrécit jusqu'à 85 % au bout de 300 px ; au lâcher, elle se ferme au-delà de 120 px ou au-dessus de 800 px par
// seconde, sinon elle revient en ressort (response 0,35, amortissement 0,85).

/** Distance de glissement à laquelle la photo atteint 85 %. */
export const SHRINK_DISTANCE = 300;
/** Taille de la photo au bout du glissement. */
export const SHRUNK_SCALE = 0.85;
/** Au lâcher, la visionneuse se ferme au-delà de cette distance… */
export const CLOSE_DISTANCE = 120;
/** … ou au-dessus de cette vitesse vers le bas, en px par seconde. */
export const CLOSE_VELOCITY = 800;
/** La vitesse du lâcher se mesure sur les derniers instants du geste, en millisecondes. */
export const VELOCITY_WINDOW = 100;

/** Avancement du glissement, de 0 (photo en place) à 1 (photo à 85 %). */
export function dismissProgress(offset: number): number {
  return Math.min(Math.max(offset, 0) / SHRINK_DISTANCE, 1);
}

/** Taille de la photo pendant le glissement : de 1 à 0,85. */
export function dismissScale(offset: number): number {
  return 1 - (1 - SHRUNK_SCALE) * dismissProgress(offset);
}

/** Position du doigt à un instant du geste (`time` en millisecondes). */
export interface DragSample { time: number; y: number }

/** Ajoute un relevé au geste et oublie ceux qui sont trop anciens pour compter dans la vitesse. */
export function pushSample(samples: DragSample[], sample: DragSample): void {
  samples.push(sample);
  while (samples.length > 1 && sample.time - samples[0].time > VELOCITY_WINDOW) samples.shift();
}

/**
 * Vitesse verticale du doigt au lâcher, en px par seconde (positive vers le bas), sur les 100 dernières millisecondes.
 * Un doigt arrêté avant de se lever donne 0.
 */
export function releaseVelocity(samples: DragSample[], now: number): number {
  const recent = samples.filter((sample) => now - sample.time <= VELOCITY_WINDOW);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || last.time <= first.time) return 0;
  return ((last.y - first.y) / (last.time - first.time)) * 1000;
}

/** Au lâcher : fermer (vrai) ou ramener la photo (faux). */
export function shouldDismiss(translation: number, velocity: number): boolean {
  return translation > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY;
}

/**
 * Retour en ressort de l'app (response 0,35, amortissement 0,85) : la courbe du ressort relevée 25 fois sur 0,6 s,
 * pour une transition CSS.
 */
export const SPRING_BACK_DURATION = 0.6;
export const SPRING_BACK_EASING =
  'linear(0, 0.0781, 0.2422, 0.4238, 0.5883, 0.722, 0.8229, 0.8945, 0.9425, 0.9729, 0.9908, 1.0004, 1.0048, 1.0062, 1.006, 1.0051, 1.0039, 1.0029, 1.002, 1.0013, 1.0008, 1.0004, 1.0002, 1.0001, 1)';

/** Position du ressort de l'app à l'instant `seconds` : de 0 (lâcher) à 1 (photo en place). */
export function springBackPosition(seconds: number): number {
  const frequency = (2 * Math.PI) / 0.35;
  const damping = 0.85;
  const damped = frequency * Math.sqrt(1 - damping * damping);
  const decay = Math.exp(-damping * frequency * seconds);
  return 1 - decay * (Math.cos(damped * seconds) + ((damping * frequency) / damped) * Math.sin(damped * seconds));
}
