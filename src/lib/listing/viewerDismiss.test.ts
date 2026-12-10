import { describe, expect, it } from 'vitest';
import {
  CLOSE_DISTANCE, CLOSE_VELOCITY, SPRING_BACK_DURATION, SPRING_BACK_EASING, dismissProgress, dismissScale, pushSample,
  releaseVelocity, shouldDismiss, springBackPosition, type DragSample,
} from './viewerDismiss';

describe('glissement de fermeture de la visionneuse', () => {
  it('avance de 0 à 1 sur 300 px, sans dépasser', () => {
    expect(dismissProgress(-40)).toBe(0);
    expect(dismissProgress(0)).toBe(0);
    expect(dismissProgress(150)).toBe(0.5);
    expect(dismissProgress(300)).toBe(1);
    expect(dismissProgress(900)).toBe(1);
  });

  it('rétrécit la photo jusqu’à 85 %', () => {
    expect(dismissScale(0)).toBe(1);
    expect(dismissScale(150)).toBeCloseTo(0.925, 10);
    expect(dismissScale(300)).toBeCloseTo(0.85, 10);
    expect(dismissScale(1200)).toBeCloseTo(0.85, 10);
  });

  it('ferme au-delà de 120 px ou au-dessus de 800 px par seconde', () => {
    expect(shouldDismiss(CLOSE_DISTANCE, 0)).toBe(false);
    expect(shouldDismiss(CLOSE_DISTANCE + 1, 0)).toBe(true);
    expect(shouldDismiss(30, CLOSE_VELOCITY)).toBe(false);
    expect(shouldDismiss(30, CLOSE_VELOCITY + 1)).toBe(true);
    expect(shouldDismiss(30, -2000)).toBe(false);
  });
});

describe('vitesse au lâcher', () => {
  it('se mesure sur les 100 dernières millisecondes', () => {
    const samples: DragSample[] = [
      { time: 0, y: 0 }, { time: 400, y: 10 }, { time: 440, y: 50 }, { time: 480, y: 90 },
    ];
    // De 400 à 480 ms : 80 px en 80 ms.
    expect(releaseVelocity(samples, 490)).toBeCloseTo(1000, 10);
  });

  it('vaut 0 quand le doigt s’est arrêté avant de se lever, ou sans relevé', () => {
    expect(releaseVelocity([{ time: 0, y: 0 }, { time: 50, y: 200 }], 400)).toBe(0);
    expect(releaseVelocity([{ time: 390, y: 200 }], 400)).toBe(0);
    expect(releaseVelocity([], 400)).toBe(0);
  });

  it('est négative quand le doigt remonte', () => {
    expect(releaseVelocity([{ time: 0, y: 200 }, { time: 50, y: 150 }], 60)).toBeCloseTo(-1000, 10);
  });

  it('ne garde que les relevés récents', () => {
    const samples: DragSample[] = [];
    for (let time = 0; time <= 400; time += 20) pushSample(samples, { time, y: time });
    expect(samples[0].time).toBe(300);
    expect(samples).toHaveLength(6);
    expect(releaseVelocity(samples, 400)).toBeCloseTo(1000, 10);
  });
});

describe('retour en ressort', () => {
  it('part de 0, dépasse à peine 1 et finit en place', () => {
    expect(springBackPosition(0)).toBe(0);
    expect(springBackPosition(0.35)).toBeGreaterThan(1);
    expect(springBackPosition(0.35)).toBeLessThan(1.01);
    expect(springBackPosition(SPRING_BACK_DURATION)).toBeCloseTo(1, 3);
  });

  it('la courbe CSS est celle du ressort, relevée 25 fois', () => {
    const stops = SPRING_BACK_EASING.slice('linear('.length, -1).split(', ').map(Number);
    expect(stops).toHaveLength(25);
    stops.forEach((stop, i) => {
      const expected = i === 24 ? 1 : springBackPosition((SPRING_BACK_DURATION * i) / 24);
      expect(stop).toBeCloseTo(expected, 4);
    });
  });
});
