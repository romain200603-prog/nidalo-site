import { describe, expect, it } from 'vitest';
import { D } from '../investment/decimal';
import { formatPercent } from '../investment';
import { testRow } from '../testRows';
import { profitabilityFor, profitabilityView, STANDARD_CHOICE } from './profitability';

// Bloc « Rentabilité », nouvelle version (02/12) : les puces de financement et la case des loyers. Les autres chiffres
// de la carte ne changent pas (comparison.test.ts, offers.test.ts).

const view = (overrides: Parameters<typeof testRow>[0]) => profitabilityView(profitabilityFor(testRow(overrides))!, STANDARD_CHOICE)!;
/** Espaces insécables du format français ramenées à des espaces simples, pour comparer. */
const plain = (text: string) => text.replace(/\s/gu, ' ');

describe('Bloc « Rentabilité » : puces de financement et loyers', () => {
  const leased = view({ price: 185000, rental_info: { isLeased: true, currentMonthlyRent: 850 } });

  it('les trois puces reprennent exactement le texte du financement', () => {
    expect(leased.financingParts).toEqual([`Financement ${formatPercent(D(1), 0)}`, '20 ans', formatPercent(D('0.035'))]);
    expect(leased.financing).toBe(leased.financingParts.join(' · '));
    expect(plain(leased.financing)).toBe('Financement 100 % · 20 ans · 3,5 %');
  });

  it('un bien loué : loyers annuels du calcul (12 mois) et loyer mensuel, sans « HT »', () => {
    expect(leased.rents).not.toBeNull();
    expect(leased.rents!.annualLabel).toBe('Loyers annuels');
    expect(leased.rents!.monthlyLabel).toBe('Loyers mensuels');
    expect(plain(leased.rents!.annual)).toBe('10 200 €');
    expect(plain(leased.rents!.monthly)).toBe('850 €');
  });

  it('un local commercial ou des bureaux : loyers « HT »', () => {
    for (const type of ['commercial', 'office'] as const) {
      const rents = view({ property_type: type, price: 230000, rental_info: { isLeased: true, currentMonthlyRent: 1850 } }).rents!;
      expect(rents.annualLabel).toBe('Loyers annuels HT');
      expect(rents.monthlyLabel).toBe('Loyers mensuels HT');
      expect(plain(rents.annual)).toBe('22 200 €');
    }
  });

  it('le cash-flow de l’encadré : signé, à l’euro, avec des espaces fines', () => {
    const fine = '\u202F';
    expect(leased.cashFlowText).toMatch(/^[+−]\d/u);
    expect(leased.cashFlowText.endsWith(`${fine}€`)).toBe(true);
    expect(leased.cashFlowText).not.toMatch(/[,\u00A0 ]/u);
    // Le même montant que le moteur, arrondi à l'euro.
    const digits = leased.cashFlowText.replace(/[^\d]/gu, '');
    expect(Number(digits)).toBe(leased.cashFlow.abs().rounded(0).toNumber());
    expect(leased.cashFlowText.startsWith(leased.cashFlow.lt(0) ? '−' : '+')).toBe(true);
  });

  it('un loyer potentiel (bien non loué) : loyers « estimés »', () => {
    const rents = view({ price: 150000, rental_info: { isLeased: false, potentialMonthlyRent: 900 } }).rents!;
    expect(rents.annualLabel).toBe('Loyers estimés annuels');
    expect(rents.monthlyLabel).toBe('Loyers estimés mensuels');
    expect(plain(rents.monthly)).toBe('900 €');
  });
});
