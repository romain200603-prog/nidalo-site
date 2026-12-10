import { describe, expect, it } from 'vitest';
import { criteriaLabelsOf, draftFromQuery, queryFromDraft } from './account/savedSearches';
import {
  areaLabel, bedroomsLabel, boundsLabel, CASH_FLOWS, cashFlowLabel, cashFlowRange, categoryFields, shortEuros, shortEurosRange,
  type CriterionTileSpec,
} from './homeCriteria';
import { defaultDraft, draftFromParams, filterChips, matches, paramsFromDraft, type Highlights, type SearchDraft } from './search';
import { testRow } from './testRows';

// Champs de l'accueil comme dans l'app (HomeCategoryCard.swift, SearchCriterionOptions.swift) : libellés courts, deux
// bornes par champ, valeurs courtes, et les maximums de rendement et de cash-flow dans la recherche.

/** Espaces insécables et fines remplacées par des espaces simples, pour lire les attentes. */
const plain = (text: string) => text.replace(/[  ]/g, ' ');
const field = (draft: SearchDraft, id: string): CriterionTileSpec => {
  const found = categoryFields(draft).find((spec) => spec.id === id);
  if (!found) throw new Error(`champ « ${id} » absent`);
  return found;
};
const value = (draft: SearchDraft, id: string) => {
  const spec = field(draft, id);
  return plain(spec.kind === 'single' ? (spec.fieldFormat ?? spec.format)(spec.value) : spec.valueLabel);
};
const buy = defaultDraft('buy');
const rent = defaultDraft('rent');
const invest = defaultDraft('invest');
const hotel = defaultDraft('hotel');

describe('accueil : libellés des champs', () => {
  it('titres courts, dans l’ordre de l’app', () => {
    const labels = (draft: SearchDraft) => categoryFields(draft).map((spec) => spec.label);
    expect(labels(buy)).toEqual(['Budget', 'Type de bien', 'Surface', 'Pièces']);
    expect(labels(rent)).toEqual(['Loyer / mois', 'Type de bien', 'Surface', 'Location']);
    expect(labels(invest)).toEqual(['Budget', 'Rentabilité', 'Cash-flow / mois', 'Travaux acceptés', 'Type d’investissement']);
    expect(labels(hotel)).toEqual(['Budget', 'Type de vente', 'Surface', 'Chambres']);
  });

  it('titres des menus', () => {
    const titles = (draft: SearchDraft) => categoryFields(draft).map((spec) => spec.sheetTitle ?? spec.label);
    expect(titles(buy)).toEqual(['Budget', 'Type de bien', 'Surface', 'Nombre de pièces']);
    expect(titles(rent)).toEqual(['Loyer', 'Type de bien', 'Surface', 'Type de location']);
    expect(titles(invest)).toEqual(['Budget', 'Rentabilité', 'Cash-flow', 'Travaux acceptés', 'Type d’investissement']);
    expect(titles(hotel)).toEqual(['Budget', 'Type de vente', 'Surface', 'Nombre de chambres']);
  });

  it('une valeur seule : maximum pour le budget et le loyer, minimum ailleurs', () => {
    const bounds = (draft: SearchDraft) => categoryFields(draft).filter((spec) => spec.kind === 'range')
      .map((spec) => (spec.kind === 'range' ? `${spec.id}:${spec.singleBound}` : ''));
    expect(bounds(buy)).toEqual(['budget:maximum', 'area:minimum', 'rooms:minimum']);
    expect(bounds(rent)).toEqual(['budget:maximum', 'area:minimum']);
    expect(bounds(invest)).toEqual(['budget:maximum', 'yield:minimum', 'cashflow:minimum']);
    expect(bounds(hotel)).toEqual(['budget:maximum', 'area:minimum', 'rooms:minimum']);
  });
});

describe('accueil : écriture des valeurs', () => {
  it('rien de choisi : « Indifférent », « Tous types »', () => {
    expect(['budget', 'types', 'area', 'rooms'].map((id) => value(buy, id))).toEqual(['Indifférent', 'Tous types', 'Indifférent', 'Indifférent']);
    expect(value(hotel, 'scope')).toBe('Indifférent');
  });

  it('budget : montants courts', () => {
    expect(value({ ...buy, priceMax: 250_000 }, 'budget')).toBe("Jusqu'à 250 k€");
    expect(value({ ...buy, priceMin: 150_000 }, 'budget')).toBe('Dès 150 k€');
    expect(value({ ...buy, priceMin: 150_000, priceMax: 250_000 }, 'budget')).toBe('150 – 250 k€');
    expect(value({ ...buy, priceMin: 250_000, priceMax: 250_000 }, 'budget')).toBe('250 k€');
    expect(value({ ...invest, priceMax: 1_500_000 }, 'budget')).toBe("Jusqu'à 1,5 M€");
    expect(value({ ...invest, priceMin: 750_000, priceMax: 1_500_000 }, 'budget')).toBe('0,75 – 1,5 M€');
    expect([shortEuros(900), shortEuros(1_250), shortEuros(999_999), shortEuros(1_005)].map(plain)).toEqual(['900 €', '1,25 k€', '1 M€', '1,01 k€']);
    // Un petit minimum qui s'arrondirait à 0 dans l'unité du maximum garde la sienne.
    expect(plain(shortEurosRange(100, 2_500_000))).toBe('100 € – 2,5 M€');
    expect(plain(shortEurosRange(100, 250_000))).toBe('0,1 – 250 k€');
    expect(plain(shortEurosRange(0, 250_000))).toBe('0 – 250 k€');
    // Le tiret est entre deux espaces fines.
    expect(shortEurosRange(150_000, 250_000)).toBe('150 – 250 k€');
  });

  it('loyer : montant entier, « /mois » dans le titre', () => {
    expect(value({ ...rent, priceMax: 1_200 }, 'budget')).toBe("Jusqu'à 1 200 €");
    expect(value({ ...rent, priceMin: 800, priceMax: 1_200 }, 'budget')).toBe('800 – 1 200 €');
    const spec = field({ ...rent, priceMax: 1_200 }, 'budget');
    expect(spec.kind === 'range' && plain(spec.spokenLabel)).toBe("Jusqu'à 1 200 €/mois");
    expect(spec.kind === 'range' && spec.options.slice(0, 2).map((option) => plain(option.title))).toEqual(['Indifférent', '500 €/mois']);
  });

  it('surface, pièces et chambres', () => {
    expect(value({ ...buy, livingAreaMin: 50 }, 'area')).toBe('Dès 50 m²');
    expect(value({ ...buy, livingAreaMin: 50, livingAreaMax: 120 }, 'area')).toBe('50 – 120 m²');
    expect(value({ ...hotel, livingAreaMin: 1_000, livingAreaMax: 1_500 }, 'area')).toBe('1 000 – 1 500 m²');
    expect(value({ ...buy, roomsMin: 3 }, 'rooms')).toBe('Dès 3');
    expect(value({ ...buy, roomsMin: 2, roomsMax: 4 }, 'rooms')).toBe('2 – 4');
    expect(value({ ...hotel, roomsMin: 20, roomsMax: 40 }, 'rooms')).toBe('20 – 40');
    // Menus : espace insécable entre les milliers ; champ : espace fine.
    expect([areaLabel(1_500), areaLabel(1_500, true), bedroomsLabel(2_000), bedroomsLabel(1)]).toEqual(['1 500 m²', '1 500 m²', '2 000 chambres', '1 chambre']);
  });

  it('rentabilité et cash-flow', () => {
    expect(value({ ...invest, minGrossYieldPercent: 5 }, 'yield')).toBe('Dès 5 %');
    expect(value({ ...invest, maxGrossYieldPercent: 8 }, 'yield')).toBe("Jusqu'à 8 %");
    expect(value({ ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 7 }, 'yield')).toBe('5 – 7 %');
    expect(value({ ...invest, minGrossYieldPercent: 6.5, maxGrossYieldPercent: 8 }, 'yield')).toBe('6,5 – 8 %');
    expect(value({ ...invest, minMonthlyCashFlow: 100 }, 'cashflow')).toBe('Dès +100 €');
    expect(value({ ...invest, minMonthlyCashFlow: 0 }, 'cashflow')).toBe('Dès 0 €');
    expect(value({ ...invest, maxMonthlyCashFlow: -200 }, 'cashflow')).toBe("Jusqu'à −200 €");
    expect(value({ ...invest, minMonthlyCashFlow: -200, maxMonthlyCashFlow: 2_000 }, 'cashflow')).toBe('−200 à 2 000 €');
    expect(plain(cashFlowRange(100, 300))).toBe('100 à 300 €');
  });

  it('cash-flow : choix jusqu’à + 2 000 €/mois, « 0 €/mois » sans signe', () => {
    expect(CASH_FLOWS).toEqual([-200, -100, 0, 50, 100, 200, 300, 400, 500, 750, 1_000, 1_500, 2_000]);
    expect([-200, 0, 100, 1_500].map((amount) => plain(cashFlowLabel(amount)))).toEqual(['− 200 €/mois', '0 €/mois', '+ 100 €/mois', '+ 1 500 €/mois']);
    expect(cashFlowLabel(null)).toBe('Indifférent');
  });

  it('type de vente et type de bien : libellés courts dans le champ, entiers dans le menu', () => {
    expect(value({ ...hotel, hotelScope: 'businessOnly' }, 'scope')).toBe('Fonds seul');
    expect(value({ ...hotel, hotelScope: 'wallsOnly' }, 'scope')).toBe('Murs seuls');
    const scope = field(hotel, 'scope');
    expect(scope.kind === 'single' && scope.options.map((option) => option.title)).toEqual(['Indifférent', 'Murs et fonds', 'Murs seuls', 'Fonds de commerce seul']);
    expect(value({ ...buy, types: ['apartment', 'house'] }, 'types')).toBe('2 types');
    expect(value({ ...buy, types: ['apartment'] }, 'types')).toBe('Appartement');
    const types = field({ ...buy, types: ['apartment', 'house'] }, 'types');
    expect(types.kind === 'multiple' && [types.spokenLabel, types.anyTitle]).toEqual(['2 types de bien', 'Tous les biens']);
  });

  it('valeur d’un champ à deux bornes', () => {
    const format = (n: number) => `${n} u`;
    expect([boundsLabel(null, null, format), boundsLabel(1, null, format), boundsLabel(null, 2, format), boundsLabel(1, 2, format), boundsLabel(2, 2, format)])
      .toEqual(['Indifférent', 'Dès 1 u', "Jusqu'à 2 u", '1 u – 2 u', '2 u']);
  });
});

describe('recherche : maximum de rendement et de cash-flow', () => {
  const row = testRow({ transaction: 'sale', property_type: 'apartment' });
  const highlights = (grossYield: number, monthlyCashFlow = 0): Highlights => ({ grossYield, netYield: grossYield, monthlyCashFlow, isRentEstimated: false } as Highlights);

  it('bornes incluses ; une plage incohérente n’est pas appliquée', () => {
    expect(matches(row, { ...invest, maxGrossYieldPercent: 6 }, highlights(0.07))).toBe(false);
    expect(matches(row, { ...invest, maxGrossYieldPercent: 7 }, highlights(0.07))).toBe(true);
    expect(matches(row, { ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 8 }, highlights(0.04))).toBe(false);
    expect(matches(row, { ...invest, minGrossYieldPercent: 8, maxGrossYieldPercent: 5 }, highlights(0.04))).toBe(true);
    expect(matches(row, { ...invest, maxMonthlyCashFlow: 300 }, highlights(0.06, 301))).toBe(false);
    expect(matches(row, { ...invest, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 }, highlights(0.06, 300))).toBe(true);
    expect(matches(row, { ...invest, minMonthlyCashFlow: 300, maxMonthlyCashFlow: -100 }, highlights(0.06, 1_000))).toBe(true);
  });

  it('pastilles : « 7 % », « 8 % max », « 5 – 8 % » ; retirer la pastille efface les deux bornes', () => {
    const labels = (draft: SearchDraft) => filterChips(draft).map((chip) => plain(chip.label));
    expect(labels({ ...invest, minGrossYieldPercent: 7 })).toEqual(['Rendement : 7 %']);
    expect(labels({ ...invest, maxGrossYieldPercent: 8 })).toEqual(['Rendement : 8 % max']);
    expect(labels({ ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 8 })).toEqual(['Rendement : 5 – 8 %']);
    expect(labels({ ...invest, minGrossYieldPercent: 6.5, maxGrossYieldPercent: 6.5 })).toEqual(['Rendement : 6,5 %']);
    expect(labels({ ...invest, minGrossYieldPercent: 8, maxGrossYieldPercent: 5 })).toEqual([]);
    expect(labels({ ...invest, minMonthlyCashFlow: 100 })).toEqual(['Cash-flow : +100 €']);
    expect(labels({ ...invest, maxMonthlyCashFlow: 300 })).toEqual(['Cash-flow : +300 € max']);
    expect(labels({ ...invest, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 })).toEqual(['Cash-flow : −100 € à +300 €']);
    const draft: SearchDraft = { ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 8, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 };
    const cleared = filterChips(draft).reduce<SearchDraft>((current, chip) => chip.remove(current), draft);
    expect([cleared.minGrossYieldPercent, cleared.maxGrossYieldPercent, cleared.minMonthlyCashFlow, cleared.maxMonthlyCashFlow]).toEqual([null, null, null, null]);
  });

  it('adresse de la page : brutMax et cashflowMax, relus à l’identique', () => {
    const draft = { ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 8, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 };
    const params = paramsFromDraft(draft);
    expect([params.get('brutMin'), params.get('brutMax'), params.get('cashflowMin'), params.get('cashflowMax')]).toEqual(['5', '8', '-100', '300']);
    expect(draftFromParams(params)).toEqual(draft);
    // Hors Investir, ces bornes ne sont pas lues.
    expect(draftFromParams(new URLSearchParams('mode=buy&brutMax=8&cashflowMax=300'))).toEqual(buy);
  });

  it('recherches enregistrées : les maximums sont écrits, relus et affichés', () => {
    const draft = { ...invest, minGrossYieldPercent: 5, maxGrossYieldPercent: 8, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 };
    const query = queryFromDraft(draft);
    expect(query.investment).toMatchObject({ minGrossYield: 0.05, maxGrossYield: 0.08, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 });
    expect(draftFromQuery(query)).toMatchObject({ minGrossYieldPercent: 5, maxGrossYieldPercent: 8, minMonthlyCashFlow: -100, maxMonthlyCashFlow: 300 });
    expect(criteriaLabelsOf(query).map(plain)).toEqual(expect.arrayContaining(['Rentabilité 5 – 8 %', 'Cash-flow −100 € à +300 €']));
    expect(criteriaLabelsOf(queryFromDraft({ ...invest, minGrossYieldPercent: 7 })).map(plain)).toContain('Rentabilité ≥ 7 %');
    expect(criteriaLabelsOf(queryFromDraft({ ...invest, maxGrossYieldPercent: 8 })).map(plain)).toContain('Rentabilité ≤ 8 %');
    expect(criteriaLabelsOf(queryFromDraft({ ...invest, maxMonthlyCashFlow: 300 })).map(plain)).toContain('Cash-flow +300 € max');
    // Le minimum seul n'y figure pas, comme avant.
    expect(criteriaLabelsOf(queryFromDraft({ ...invest, minMonthlyCashFlow: 100 })).some((label) => label.startsWith('Cash-flow'))).toBe(false);
    // Une plage incohérente n'est pas enregistrée.
    const incoherent = queryFromDraft({ ...invest, minGrossYieldPercent: 8, maxGrossYieldPercent: 5 }).investment;
    expect([incoherent?.minGrossYield, incoherent?.maxGrossYield]).toEqual([undefined, undefined]);
  });
});
