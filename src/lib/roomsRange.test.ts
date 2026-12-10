import { describe, expect, it } from 'vitest';
import { criteriaLabelsOf, draftFromQuery, queryFromDraft, type SearchQueryJson } from './account/savedSearches';
import { bedroomsLabel, categoryFields, roomsLabel } from './homeCriteria';
import {
  BEDROOM_NOUNS, countRangeIncludes, countRangeLabel, countRangeText, defaultDraft, draftFromParams, filterChips, matches, paramsFromDraft,
  ROOM_NOUNS, tapCountRange, type SearchDraft,
} from './search';
import { testRow } from './testRows';

// Pièces et chambres : minimum et maximum (« 2 à 4 pièces »), et plus de « et + » dans les libellés (demande du
// 7 novembre 2026, faite aussi dans l'app). Données inventées.

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const labels = (draft: SearchDraft) => filterChips(draft).map((chip) => plain(chip.label));
const buy = defaultDraft('buy');

describe('pièces et chambres : minimum et maximum', () => {
  it('garde les biens dans la fourchette, bornes incluses', () => {
    const range = { ...buy, roomsMin: 2, roomsMax: 4 };
    expect([1, 2, 3, 4, 5].map((rooms) => matches(testRow({ rooms }), range, null))).toEqual([false, true, true, true, false]);
    expect(matches(testRow({ rooms: null }), range, null)).toBe(false);
    expect(matches(testRow({ rooms: 6 }), { ...buy, roomsMax: 5 }, null)).toBe(false);
    expect(matches(testRow({ rooms: 2 }), { ...buy, roomsMax: 2 }, null)).toBe(true);
    // Chambres : 1 à 2.
    const bedrooms = { ...buy, bedroomsMin: 1, bedroomsMax: 2 };
    expect([0, 1, 2, 3].map((count) => matches(testRow({ bedrooms: count }), bedrooms, null))).toEqual([false, true, true, false]);
  });

  it('un minimum au-dessus du maximum n’est pas appliqué, et ne donne pas de pastille', () => {
    expect(matches(testRow({ rooms: 5 }), { ...buy, roomsMin: 4, roomsMax: 2 }, null)).toBe(true);
    expect(matches(testRow({ bedrooms: 5 }), { ...buy, bedroomsMin: 3, bedroomsMax: 1 }, null)).toBe(true);
    expect(labels({ ...buy, roomsMin: 4, roomsMax: 2, bedroomsMin: 3, bedroomsMax: 1 })).toEqual([]);
  });

  it('libellés : fourchette, nombre exact, minimum seul, maximum seul', () => {
    expect(countRangeLabel(2, 4, ROOM_NOUNS)).toBe('2 à 4 pièces');
    expect(countRangeLabel(3, 3, ROOM_NOUNS)).toBe('3 pièces');
    expect(countRangeLabel(1, 1, ROOM_NOUNS)).toBe('1 pièce');
    expect(countRangeLabel(2, null, ROOM_NOUNS)).toBe('2 pièces min');
    expect(countRangeLabel(null, 4, ROOM_NOUNS)).toBe('4 pièces max');
    expect(countRangeLabel(undefined, 1, BEDROOM_NOUNS)).toBe('1 chambre max');
    expect(countRangeLabel(4, 2, ROOM_NOUNS)).toBeNull();
    expect(countRangeLabel(null, undefined, ROOM_NOUNS)).toBeNull();
  });

  it('pastilles : une par critère, qui retire le minimum et le maximum', () => {
    const draft = { ...buy, roomsMin: 2, roomsMax: 4, bedroomsMin: 1, bedroomsMax: 2 };
    expect(labels(draft)).toEqual(['2 à 4 pièces', '1 à 2 chambres']);
    const chips = filterChips(draft);
    const withoutRooms = chips.find((chip) => chip.id === 'rooms')!.remove(draft);
    expect([withoutRooms.roomsMin, withoutRooms.roomsMax, withoutRooms.bedroomsMin]).toEqual([null, null, 1]);
    const withoutBedrooms = chips.find((chip) => chip.id === 'bedrooms')!.remove(draft);
    expect([withoutBedrooms.bedroomsMin, withoutBedrooms.bedroomsMax, withoutBedrooms.roomsMax]).toEqual([null, null, 4]);
    expect(labels({ ...buy, roomsMax: 3 })).toEqual(['3 pièces max']);
  });

  it('hôtels : un minimum et un maximum de chambres (réglés depuis l’accueil)', () => {
    const hotel = { ...defaultDraft('hotel'), roomsMin: 10, roomsMax: 12 };
    expect(labels(hotel)).toEqual(['10 à 12 chambres']);
    expect(labels({ ...hotel, roomsMax: null })).toEqual(['10 chambres min']);
    expect(labels({ ...hotel, roomsMin: null })).toEqual(['12 chambres max']);
    expect(matches(testRow({ property_type: 'hotel', rooms: 30 }), hotel, null)).toBe(false);
    expect(matches(testRow({ property_type: 'hotel', rooms: 12 }), hotel, null)).toBe(true);
    expect(matches(testRow({ property_type: 'hotel', rooms: 30 }), { ...hotel, roomsMax: null }, null)).toBe(true);
    // Une plage incohérente n'est pas appliquée.
    expect(matches(testRow({ property_type: 'hotel', rooms: 30 }), { ...hotel, roomsMin: 20, roomsMax: 10 }, null)).toBe(true);
  });

  it('adresse de la page : piecesMax partout, chambresMax jamais pour un hôtel', () => {
    const draft = { ...buy, roomsMin: 2, roomsMax: 4, bedroomsMax: 3 };
    const params = paramsFromDraft(draft);
    expect([params.get('piecesMin'), params.get('piecesMax'), params.get('chambresMax')]).toEqual(['2', '4', '3']);
    expect(draftFromParams(params)).toEqual(draft);
    expect(draftFromParams(new URLSearchParams('mode=hotel&piecesMin=10&piecesMax=20&chambresMax=3')))
      .toEqual({ ...defaultDraft('hotel'), roomsMin: 10, roomsMax: 20 });
    const hotel = { ...defaultDraft('hotel'), roomsMin: 10, roomsMax: 20 };
    expect(draftFromParams(paramsFromDraft(hotel))).toEqual(hotel);
  });

  it('recherches enregistrées : minimum et maximum, relus à l’identique', () => {
    const draft = { ...buy, roomsMin: 2, roomsMax: 4, bedroomsMax: 3 };
    const query = queryFromDraft(draft);
    expect([query.rooms, query.bedrooms]).toEqual([{ min: 2, max: 4 }, { max: 3 }]);
    expect(draftFromQuery(query)).toMatchObject({ roomsMin: 2, roomsMax: 4, bedroomsMin: null, bedroomsMax: 3 });
    expect(criteriaLabelsOf(query)).toContain('2 à 4 pièces');
    // Une fourchette incohérente n'est pas enregistrée (comme le prix).
    expect(queryFromDraft({ ...buy, roomsMin: 4, roomsMax: 2 }).rooms).toEqual({});
    // Hôtel : des chambres, avec un maximum comme dans l'app.
    const hotel = queryFromDraft({ ...defaultDraft('hotel'), roomsMin: 15 });
    expect(hotel.rooms).toEqual({ min: 15 });
    expect(criteriaLabelsOf(hotel)).toEqual(['15 chambres min']);
    expect(draftFromQuery({ ...hotel, rooms: { min: 15, max: 30 } } as SearchQueryJson).roomsMax).toBe(30);
    expect(queryFromDraft({ ...defaultDraft('hotel'), roomsMin: 15, roomsMax: 30 }).rooms).toEqual({ min: 15, max: 30 });
  });
});

describe('accueil : nombre de pièces sans « et + »', () => {
  it('libellés du menu', () => {
    expect([roomsLabel(null), roomsLabel(1), roomsLabel(2), roomsLabel(5)]).toEqual(['Indifférent', '1 pièce', '2 pièces', '5 pièces']);
    expect([bedroomsLabel(null), bedroomsLabel(10)]).toEqual(['Indifférent', '10 chambres']);
  });

  it('le champ « Pièces » montre la plage, et le menu règle les deux bornes', () => {
    const fieldOf = (draft: SearchDraft) => {
      const field = categoryFields(draft).find((spec) => spec.id === 'rooms');
      if (!field || field.kind !== 'range') throw new Error('champ « Pièces » absent');
      return field;
    };
    const draft = { ...buy, roomsMin: 2, roomsMax: 3 };
    const field = fieldOf(draft);
    expect([field.label, field.sheetTitle, field.singleBound]).toEqual(['Pièces', 'Nombre de pièces', 'minimum']);
    expect(field.options.map((option) => option.title)).toEqual(['Indifférent', '1 pièce', '2 pièces', '3 pièces', '4 pièces', '5 pièces']);
    expect(field.valueLabel).toBe('2\u202F–\u202F3');
    expect(field.spokenLabel).toBe('de 2 pièces à 3 pièces');
    expect(fieldOf({ ...buy, roomsMin: 2 }).valueLabel).toBe('Dès 2');
    expect(fieldOf({ ...buy, roomsMax: 4 }).valueLabel).toBe("Jusqu'à 4");
    expect(fieldOf({ ...buy, roomsMin: 3, roomsMax: 3 }).valueLabel).toBe('3');
    expect(fieldOf(buy).valueLabel).toBe('Indifférent');
    // « Valider » applique les deux bornes telles quelles.
    expect([field.apply(draft, 4, null).roomsMin, field.apply(draft, 4, null).roomsMax]).toEqual([4, null]);
    expect([field.apply(draft, 1, 3).roomsMin, field.apply(draft, 1, 3).roomsMax]).toEqual([1, 3]);
    expect([field.apply(draft, null, null).roomsMin, field.apply(draft, null, null).roomsMax]).toEqual([null, null]);
  });
});

describe('une seule ligne : 2 puis 4 (comme l’app)', () => {
  /** Appuis successifs depuis une ligne vide ; renvoie [minimum, maximum]. */
  const taps = (...values: number[]) => {
    let range = { min: null as number | null, max: null as number | null };
    for (const value of values) range = tapCountRange(range.min, range.max, value);
    return [range.min, range.max];
  };
  const lit = (min: number | null, max: number | null) => [1, 2, 3, 4, 5].filter((value) => countRangeIncludes(min, max, value));

  it('un appui : ce nombre exactement ; un second : la fourchette, dans un sens ou dans l’autre', () => {
    expect(taps(3)).toEqual([3, 3]);
    expect(taps(2, 4)).toEqual([2, 4]);
    expect(taps(4, 2)).toEqual([2, 4]);
    expect(lit(2, 4)).toEqual([2, 3, 4]);
    expect(lit(3, 3)).toEqual([3]);
  });

  it('« 5+ » : sans maximum, seul ou en fin de fourchette', () => {
    expect(taps(5)).toEqual([5, null]);
    expect(taps(2, 5)).toEqual([2, null]);
    expect(taps(5, 2)).toEqual([2, null]);
    expect(lit(2, null)).toEqual([2, 3, 4, 5]);
    expect(lit(5, null)).toEqual([5]);
  });

  it('retoucher le seul nombre choisi l’efface ; un troisième appui recommence', () => {
    expect(taps(3, 3)).toEqual([null, null]);
    expect(taps(5, 5)).toEqual([null, null]);
    expect(taps(2, 4, 3)).toEqual([3, 3]);
    expect(taps(2, 4, 3, 1)).toEqual([1, 3]);
    expect(lit(null, null)).toEqual([]);
  });

  it('critères venus d’ailleurs : minimum seul (accueil), maximum seul, fourchette incohérente', () => {
    // « 2 pièces » choisi sur l'accueil (minimum) : 2 à 5+ allumés ; un appui recommence la ligne.
    expect(lit(2, null)).toEqual([2, 3, 4, 5]);
    expect(tapCountRange(2, null, 4)).toEqual({ min: 4, max: 4 });
    expect(lit(null, 3)).toEqual([1, 2, 3]);
    expect(lit(4, 2)).toEqual([]);
    expect(tapCountRange(4, 2, 1)).toEqual({ min: 1, max: 1 });
  });

  it('texte à droite de la ligne', () => {
    expect([countRangeText(2, 4), countRangeText(3, 3), countRangeText(5, null), countRangeText(null, 3), countRangeText(null, null), countRangeText(4, 2)])
      .toEqual(['De 2 à 4', 'Exactement 3', '5 ou plus', 'Jusqu\'à 3', 'Indifférent', 'Indifférent']);
  });

  it('la recherche suit la ligne : 2 puis 4 garde 2, 3 et 4 pièces ; la pastille dit « 2 à 4 pièces »', () => {
    const [roomsMin, roomsMax] = taps(2, 4);
    const draft = { ...buy, roomsMin, roomsMax };
    expect([1, 2, 3, 4, 5].map((rooms) => matches(testRow({ rooms }), draft, null))).toEqual([false, true, true, true, false]);
    expect(labels(draft)).toEqual(['2 à 4 pièces']);
    const [bedroomsMin, bedroomsMax] = taps(3);
    expect(labels({ ...buy, bedroomsMin, bedroomsMax })).toEqual(['3 chambres']);
  });
});
