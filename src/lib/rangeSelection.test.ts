import { describe, expect, it } from 'vitest';
import { clearRange, isInsideRange, rangeBounds, rangeSelection, tapRange, typeRange, type RangeSelection } from './rangeSelection';

// Mêmes cas que RangeSelectionTests.swift de l'app.

const bounds = (selection: RangeSelection) => [rangeBounds(selection).minimum, rangeBounds(selection).maximum];
const taps = (selection: RangeSelection, ...values: number[]) => values.reduce(tapRange, selection);

describe('plage choisie en deux touchers', () => {
  it('un toucher : la borne par défaut du champ', () => {
    expect(bounds(taps(rangeSelection(null, null, true), 250))).toEqual([null, 250]);
    expect(bounds(taps(rangeSelection(null, null, false), 40))).toEqual([40, null]);
  });

  it('un second toucher fait la plage, dans un sens ou dans l’autre', () => {
    const selection = taps(rangeSelection(null, null, true), 250, 150);
    expect(selection.picked).toEqual([150, 250]);
    expect(bounds(selection)).toEqual([150, 250]);
    expect(isInsideRange(selection, 200)).toBe(true);
    expect([isInsideRange(selection, 150), isInsideRange(selection, 300)]).toEqual([false, false]);
  });

  it('retoucher la valeur seule la retire ; un toucher sur une plage recommence', () => {
    let selection = taps(rangeSelection(null, null, false), 3, 3);
    expect(selection.picked).toEqual([]);
    expect(bounds(selection)).toEqual([null, null]);
    selection = taps(selection, 2, 4, 4);
    expect(selection.picked).toEqual([4]);
    expect(bounds(selection)).toEqual([4, null]);
    expect(clearRange(selection).picked).toEqual([]);
  });

  it('une recherche existante garde son sens', () => {
    // « Dès 150 000 € » sur le budget (un maximum par défaut) reste un minimum tant qu'on n'y touche pas.
    const selection = rangeSelection(150, null, true);
    expect(bounds(selection)).toEqual([150, null]);
    expect(bounds(taps(selection, 150, 300))).toEqual([null, 300]);
    const range = rangeSelection(2, 4, false);
    expect([range.picked, bounds(range)]).toEqual([[2, 4], [2, 4]]);
    expect(bounds(rangeSelection(-100, 200, false))).toEqual([-100, 200]);
    // Bornes dans le désordre (adresse écrite à la main) : remises dans l'ordre.
    expect(rangeSelection(4, 2, false).picked).toEqual([2, 4]);
  });

  it('saisir la valeur déjà choisie la garde', () => {
    let selection = typeRange(rangeSelection(null, 300, true), 300);
    expect(bounds(selection)).toEqual([null, 300]);
    selection = typeRange(selection, 150);
    expect(bounds(selection)).toEqual([150, 300]);
  });

  it('une plage d’une seule valeur se comporte comme cette valeur', () => {
    const rooms = typeRange(rangeSelection(3, 3, false), 3);
    expect(rooms.picked).toEqual([3, 3]);
    expect(bounds(tapRange(rooms, 5))).toEqual([3, 5]);
    expect(tapRange(rangeSelection(3, 3, false), 3).picked).toEqual([]);
  });
});
