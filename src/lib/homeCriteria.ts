import type { CustomAmount, SelectionOption } from '../components/SelectionDialog';
import type { IconName } from '../components/iconPaths';
import { scopeLabel, type HotelScope } from './listingJson';
import { formatPrice } from './format';
import { Decimal } from './investment/decimal';
import { PROPERTY_TYPE_LABELS, type PropertyType, type SearchMode } from './labels';
import { investmentKind, LIGHT_WORKS_LIMIT, MODE_PROPERTY_TYPES, withInvestmentKind, type InvestmentKind, type SearchDraft } from './search';

// Champs de la carte des catégories de l'accueil, comme l'app : Features/Home/HomeCategoryCard.swift (les champs) et
// Features/Home/SearchCriterionOptions.swift (valeurs proposées et libellés). Ce sont exactement les seuils que la
// recherche applique.

export const SALE_PRICES = [150_000, 200_000, 250_000, 300_000, 350_000, 400_000, 500_000, 750_000, 1_000_000];
export const INVESTMENT_PRICES = [...SALE_PRICES, 1_500_000, 2_000_000];
/** Paliers de 250 000 € jusqu'à 5 M€. */
export const HOTEL_PRICES = Array.from({ length: 20 }, (_, i) => (i + 1) * 250_000);
export const RENTS = [500, 700, 900, 1_000, 1_200, 1_500, 2_000];
export const SALE_AREAS = [20, 30, 40, 50, 60, 80, 100, 150];
export const RENT_AREAS = [15, 20, 30, 40, 50, 60, 80, 100];
export const HOTEL_AREAS = [200, 400, 600, 800, 1_000, 1_500];
export const ROOMS = [1, 2, 3, 4, 5];
export const HOTEL_ROOMS = [5, 10, 15, 20, 30, 50];
/** Rendements en % (l'app les garde en fractions). */
export const YIELDS = [3, 4, 5, 6, 7, 8, 10];
export const CASH_FLOWS = [-200, -100, 0, 50, 100, 200, 300, 400, 500, 750, 1_000, 1_500, 2_000];

// MARK: - Nombres

/** Espace insécable (menus) et espace fine insécable (champ de l'accueil), comme l'app. */
const NBSP = ' ';
const NARROW = ' ';
/** Tiret d'une plage sur le champ de l'accueil, entre deux espaces fines : « 1 000 – 1 500 m² » tient à 15 px. */
export const RANGE_DASH = `${NARROW}–${NARROW}`;

/**
 * Espace entre les milliers dès 4 chiffres, virgule décimale, arrondi au plus proche (la moitié s'éloigne de zéro), sans
 * zéro final ni « −0 » (SearchCriterionOptions.grouped).
 */
function grouped(value: number | Decimal, maximumFractionDigits: number, separator = NBSP): string {
  const exact = Decimal.from(value);
  if (exact.isNaN) return '';
  const plain = exact.abs().rounded(maximumFractionDigits).toString();
  const [whole, decimals = ''] = plain.split('.');
  const integer = whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  const fraction = decimals.replace(/0+$/, '');
  // Pas de « −0 » : le signe suit la valeur arrondie.
  const sign = exact.lt(0) && /[1-9]/.test(plain) ? '−' : '';
  return fraction ? `${sign}${integer},${fraction}` : `${sign}${integer}`;
}

/** Entier groupé dès 4 chiffres : « 2 000 ». `narrow` : champ de l'accueil (espace fine). */
const integer = (value: number, narrow = false): string => grouped(value, 0, narrow ? NARROW : NBSP);

/** Nombre avec deux décimales au plus, sans zéro final : « 1,5 », « 0,75 », « 1 200 » (champ de l'accueil). */
const number = (value: number | Decimal): string => grouped(value, 2, NARROW);

// MARK: - Libellés des menus

export function priceLabel(value: number | null, perMonth: boolean): string {
  if (value === null) return 'Indifférent';
  return perMonth ? `${formatPrice(value)}/mois` : formatPrice(value);
}

/** Surface des menus et du champ de l'accueil : « 1 500 m² », groupée dès 4 chiffres comme les montants. */
export const areaLabel = (value: number | null, narrow = false): string => (
  value === null ? 'Indifférent' : `${grouped(value, 1, narrow ? NARROW : NBSP)} m²`
);

/** « 1 pièce », « 3 pièces » : sans « et + » (demande du 7 novembre 2026). */
export function roomsLabel(value: number | null): string {
  if (value === null) return 'Indifférent';
  return value > 1 ? `${value} pièces` : '1 pièce';
}

/** Hôtels : « 10 chambres ». */
export const bedroomsLabel = (value: number | null): string => (
  value === null ? 'Indifférent' : value > 1 ? `${integer(value)} chambres` : '1 chambre'
);

export function furnishedLabel(value: boolean | null): string {
  return value === null ? 'Indifférent' : value ? 'Meublée' : 'Non meublée';
}

/** « 7 % », ou « 6,5 % » pour un rendement saisi avec une décimale. */
export function yieldLabel(percent: number | null): string {
  if (percent === null) return 'Indifférent';
  const digits = Number.isInteger(percent) ? 0 : 1;
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(percent)} %`;
}

/** Montant entier du menu Cash-flow : « 1 500 € », espace bien visible entre les milliers comme pour les surfaces. */
const menuEuros = (value: number): string => `${grouped(Decimal.from(value).rounded(0), 0)}${NBSP}€`;

/** « + 100 €/mois », « − 200 €/mois », comme sur la maquette ; pas de signe pour 0 (« 0 €/mois », jamais « + 0 »). */
export function cashFlowLabel(value: number | null): string {
  if (value === null) return 'Indifférent';
  const sign = value < 0 ? '− ' : value > 0 ? '+ ' : '';
  return `${sign}${menuEuros(Math.abs(value))}/mois`;
}

/** Rien de choisi : « Indifférent », comme la ligne des autres menus et le champ de l'accueil. */
export const hotelScopeLabel = (value: HotelScope | null): string => (value === null ? 'Indifférent' : scopeLabel(value));

/** Type de vente sur l'accueil : « Indifférent » comme les autres champs, « Fonds seul ». */
export function hotelScopeFieldLabel(value: HotelScope | null): string {
  if (value === null) return 'Indifférent';
  return value === 'businessOnly' ? 'Fonds seul' : scopeLabel(value);
}

/** `short` : champ de l'accueil (« 3 types », « Commerce »), pour tenir à 15 px. */
export function propertyTypesLabel(types: PropertyType[], allowed: PropertyType[], short = false): string {
  const chosen = allowed.filter((type) => types.includes(type));
  if (chosen.length === 0) return short ? 'Tous types' : 'Tous les biens';
  if (chosen.length === 1) return short && chosen[0] === 'commercial' ? 'Commerce' : PROPERTY_TYPE_LABELS[chosen[0]];
  return short ? `${chosen.length} types` : `${chosen.length} types de bien`;
}

/** Libellé d'un type dans Investir : « Maison locative », « Immeuble de rapport ». */
export function investmentTypeLabel(type: PropertyType): string {
  if (type === 'house') return 'Maison locative';
  if (type === 'building') return 'Immeuble de rapport';
  return PROPERTY_TYPE_LABELS[type];
}

export const INVESTMENT_KIND_LABELS: Record<InvestmentKind, string> = {
  classic: 'Locatif classique',
  building: 'Immeuble de rapport',
  mixedBuilding: 'Immeuble mixte',
  commercial: 'Local commercial',
  office: 'Bureaux',
};

/** Travaux acceptés, avec les mots de l'app ; « Uniquement avec travaux » n'est pas repris (le site ne sait pas le chercher). */
export function worksPreferenceLabel(value: number | null): string {
  if (value === null) return 'Indifférent';
  // « Sans travaux », comme la pastille (n° 163).
  if (value === 0) return 'Sans travaux';
  if (value === LIGHT_WORKS_LIMIT) return 'Travaux légers';
  return `Jusqu'à ${formatPrice(value)}`;
}

// MARK: - Valeurs courtes des champs de l'accueil (les menus et l'écran Filtres gardent les montants entiers)

/**
 * Valeur d'un champ à deux bornes : « Indifférent », « Dès 40 m² », « Jusqu'à 350 000 € », « 40 – 80 m² »
 * (SearchDraft.boundsLabel). `rangeFormat` écrit les deux bornes ensemble (par défaut « X – Y »).
 */
export function boundsLabel(
  min: number | null, max: number | null, format: (value: number) => string, rangeFormat?: (min: number, max: number) => string,
): string {
  if (min !== null && max !== null) {
    if (min === max) return format(min);
    return rangeFormat ? rangeFormat(min, max) : `${format(min)} – ${format(max)}`;
  }
  if (min !== null) return `Dès ${format(min)}`;
  if (max !== null) return `Jusqu'à ${format(max)}`;
  return 'Indifférent';
}

/**
 * Unité d'un montant court, d'après le plus grand en valeur absolue : M€ dès 1 million, k€ dès 1 000, sinon €.
 * Choisie après l'arrondi à 2 décimales : 999 999 € donne « 1 M€ », jamais « 1 000 k€ ».
 */
function shortUnit(...values: number[]): { divisor: number; unit: string } {
  const largest = Math.max(0, ...values.map(Math.abs));
  if (largest >= 999_995) return { divisor: 1_000_000, unit: 'M€' };
  if (largest >= 999.995) return { divisor: 1_000, unit: 'k€' };
  return { divisor: 1, unit: '€' };
}

const divided = (value: number, divisor: number): Decimal => Decimal.from(value).dividedBy(divisor);

/** « 250 k€ », « 1,5 M€ », « 900 € ». */
export function shortEuros(value: number): string {
  const { divisor, unit } = shortUnit(value);
  return `${number(divided(value, divisor))} ${unit}`;
}

/**
 * Plage dans une seule unité : « 150 – 250 k€ », « 0,75 – 1,5 M€ ». Un petit minimum qui s'arrondirait à 0 dans l'unité
 * du maximum garde la sienne : « 100 € – 2,5 M€ ».
 */
export function shortEurosRange(min: number, max: number): string {
  const { divisor, unit } = shortUnit(min, max);
  const low = number(divided(min, divisor));
  if (min !== 0 && low === number(0)) return `${shortEuros(min)}${RANGE_DASH}${number(divided(max, divisor))} ${unit}`;
  return `${low}${RANGE_DASH}${number(divided(max, divisor))} ${unit}`;
}

/** Loyer : montant entier, l'unité « /mois » est dans le titre du champ (« 800 – 1 200 € »). */
export const rentRange = (min: number, max: number): string => `${number(min)}${RANGE_DASH}${formatPrice(max)}`;

/** « +100 € », « −200 € », « 0 € » : l'unité « /mois » est dans le titre du champ. */
export const signedEuros = (value: number): string => `${value < 0 ? '−' : value > 0 ? '+' : ''}${formatPrice(Math.abs(value))}`;

/**
 * Règle du champ Cash-flow : une valeur seule porte toujours son signe (« Dès +100 € ») ; dans une plage, seul le moins
 * est écrit (« −200 à 2 000 € », « 100 à 300 € ») : elle tient à 15 px. Vraies espaces autour de « à » : avec des
 * espaces fines, le mot se colle aux nombres.
 */
export function cashFlowRange(min: number, max: number): string {
  const signed = (value: number) => `${value < 0 ? '−' : ''}${number(Math.abs(value))}`;
  return `${signed(min)} à ${signed(max)}${NBSP}€`;
}

/** « 50 – 120 m² ». */
export const areaRange = (min: number, max: number): string => `${number(min)}${RANGE_DASH}${number(max)} m²`;

/** Rentabilité sur le champ de l'accueil : « 5 – 7 % », comme les autres plages. */
export const yieldRange = (min: number, max: number): string => `${grouped(min, 1, NARROW)}${RANGE_DASH}${yieldLabel(max)}`;

// MARK: - Options

const ANY = 'Indifférent';

const FURNISHED_OPTIONS: SelectionOption<boolean | null>[] = [
  { value: null, title: ANY, subtitle: 'Meublée ou non meublée', isAny: true },
  { value: false, title: 'Non meublée' },
  { value: true, title: 'Meublée' },
];

const INVESTMENT_KIND_OPTIONS: SelectionOption<InvestmentKind>[] = [
  { value: 'classic', title: INVESTMENT_KIND_LABELS.classic, subtitle: 'Location nue ou meublée' },
  { value: 'building', title: INVESTMENT_KIND_LABELS.building, subtitle: 'Immeuble entier à plusieurs lots' },
  { value: 'mixedBuilding', title: INVESTMENT_KIND_LABELS.mixedBuilding, subtitle: 'Logements et commerces' },
  { value: 'commercial', title: INVESTMENT_KIND_LABELS.commercial, subtitle: "Murs d'un commerce" },
  { value: 'office', title: INVESTMENT_KIND_LABELS.office, subtitle: 'Locaux professionnels' },
];

const HOTEL_SCOPE_OPTIONS: SelectionOption<HotelScope | null>[] = [
  { value: null, title: hotelScopeLabel(null), subtitle: 'Murs et fonds, murs seuls ou fonds seul', isAny: true },
  ...(['wallsAndBusiness', 'wallsOnly', 'businessOnly'] as HotelScope[]).map((scope) => ({ value: scope, title: scopeLabel(scope) })),
];

const WORKS_PREFERENCE_OPTIONS: SelectionOption<number | null>[] = [
  { value: null, title: worksPreferenceLabel(null), subtitle: 'Avec ou sans travaux', isAny: true },
  { value: 0, title: worksPreferenceLabel(0), subtitle: 'Bien prêt à louer' },
  { value: LIGHT_WORKS_LIMIT, title: worksPreferenceLabel(LIGHT_WORKS_LIMIT), subtitle: `Rafraîchissement, jusqu'à ${formatPrice(LIGHT_WORKS_LIMIT)}` },
];

// MARK: - Champs

type Field = {
  id: string;
  icon: IconName;
  /** Icône du menu, si elle diffère de celle du champ. */
  sheetIcon?: IconName;
  label: string;
  /** Titre du menu, s'il diffère du libellé du champ. */
  sheetTitle?: string;
};

/** Champ à choix unique : la valeur choisie n'est appliquée qu'après « Valider ». */
type SingleTile<T> = Field & {
  kind: 'single';
  /** Sur toute la largeur, avec un chevron (« Type d'investissement »). */
  fullWidth?: boolean;
  options: SelectionOption<T>[];
  value: T;
  /** Libellé d'une valeur dans le menu, lu aussi par les lecteurs d'écran. */
  format: (value: T) => string;
  /** Libellé court écrit dans le champ, s'il diffère (« Fonds seul »). */
  fieldFormat?: (value: T) => string;
  apply: (draft: SearchDraft, value: T) => SearchDraft;
};

/**
 * Champ à deux bornes : la valeur « Dès X », « Jusqu'à Y » ou « X – Y » ; le menu règle le minimum et le maximum en
 * deux touchers (une valeur seule garde le sens par défaut du champ), appliqués après « Valider ».
 */
type RangeTile = Field & {
  kind: 'range';
  /** « Indifférent » (`null`) en tête, puis les paliers avec leurs libellés du menu. */
  options: SelectionOption<number | null>[];
  minimum: number | null;
  maximum: number | null;
  /** Sens d'une valeur choisie seule : maximum (budget, loyer) ou minimum. */
  singleBound: 'minimum' | 'maximum';
  /** Libellé d'une valeur dans le menu (« 250 000 € »). */
  format: (value: number | null) => string;
  /** Valeur écrite dans le champ (« Jusqu'à 250 k€ », « 150 – 250 k€ ») et celle lue par un lecteur d'écran. */
  valueLabel: string;
  spokenLabel: string;
  custom?: CustomAmount<number | null>;
  apply: (draft: SearchDraft, minimum: number | null, maximum: number | null) => SearchDraft;
};

/** Types de la catégorie, en choix multiple : aucun coché = tous les biens de la catégorie. */
type MultipleTile = Field & {
  kind: 'multiple';
  sheetTitle: string;
  options: SelectionOption<PropertyType>[];
  values: PropertyType[];
  /** « Tous types », « 3 types » dans le champ ; « Tous les biens », « 3 types de bien » pour un lecteur d'écran. */
  valueLabel: string;
  spokenLabel: string;
  anyTitle: string;
  apply: (draft: SearchDraft, values: PropertyType[]) => SearchDraft;
};

// Chaque champ garde son type de valeur ; la liste les mélange.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CriterionTileSpec = SingleTile<any> | RangeTile | MultipleTile;

function single<T>(tile: Omit<SingleTile<T>, 'kind'>): SingleTile<T> {
  return { kind: 'single', ...tile };
}

function rangeTile(spec: Field & {
  values: number[];
  minimum: number | null;
  maximum: number | null;
  singleBound: 'minimum' | 'maximum';
  format: (value: number) => string;
  /** Valeur courte du champ, plage du champ et valeur lue, si elles diffèrent du libellé du menu. */
  fieldFormat?: (value: number) => string;
  rangeFormat?: (min: number, max: number) => string;
  spokenFormat?: (value: number) => string;
  custom?: CustomAmount<number | null>;
  apply: (draft: SearchDraft, minimum: number | null, maximum: number | null) => SearchDraft;
}): RangeTile {
  const { values, fieldFormat, rangeFormat, spokenFormat, format, ...field } = spec;
  const title = (value: number | null) => (value === null ? ANY : format(value));
  const say = spokenFormat ?? format;
  return {
    kind: 'range',
    ...field,
    format: title,
    options: [{ value: null, title: ANY, isAny: true }, ...values.map((value) => ({ value, title: format(value) }))],
    valueLabel: boundsLabel(spec.minimum, spec.maximum, fieldFormat ?? format, rangeFormat),
    // « de 150 000 € à 250 000 € ».
    spokenLabel: boundsLabel(spec.minimum, spec.maximum, say, (min, max) => `de ${say(min)} à ${say(max)}`),
  };
}

/** Budget ou loyer : paliers proposés, ou montant saisi dans le champ en haut du menu ; une valeur seule est un maximum. */
function budgetField(draft: SearchDraft, label: string, values: number[], perMonth = false): RangeTile {
  return rangeTile({
    id: 'budget', icon: 'wallet', label, sheetTitle: perMonth ? 'Loyer' : undefined,
    values, minimum: draft.priceMin, maximum: draft.priceMax, singleBound: 'maximum',
    format: (value) => priceLabel(value, perMonth),
    // Sur l'accueil : « Jusqu'à 250 k€ », « 150 – 250 k€ » ; loyer « Jusqu'à 1 200 € », « 800 – 1 200 € » (« /mois » dans
    // le titre du champ).
    fieldFormat: perMonth ? formatPrice : shortEuros,
    rangeFormat: perMonth ? rentRange : shortEurosRange,
    custom: { placeholder: 'Saisir un montant', unit: perMonth ? '€/mois' : '€', makeValue: (amount) => amount },
    apply: (d, priceMin, priceMax) => ({ ...d, priceMin, priceMax }),
  });
}

function propertyTypeField(draft: SearchDraft): MultipleTile {
  const allowed = MODE_PROPERTY_TYPES[draft.mode];
  return {
    kind: 'multiple', id: 'types', icon: 'house', label: 'Type de bien', sheetTitle: 'Type de bien',
    options: allowed.map((type) => ({ value: type, title: draft.mode === 'invest' ? investmentTypeLabel(type) : PROPERTY_TYPE_LABELS[type] })),
    values: draft.types.filter((type) => allowed.includes(type)),
    valueLabel: propertyTypesLabel(draft.types, allowed, true),
    spokenLabel: propertyTypesLabel(draft.types, allowed),
    anyTitle: 'Tous les biens',
    apply: (d, values) => ({ ...d, types: values }),
  };
}

function areaField(draft: SearchDraft, values: number[]): RangeTile {
  return rangeTile({
    id: 'area', icon: 'building2', label: 'Surface',
    values, minimum: draft.livingAreaMin, maximum: draft.livingAreaMax, singleBound: 'minimum',
    format: (value) => areaLabel(value), fieldFormat: (value) => areaLabel(value, true), rangeFormat: areaRange,
    custom: { placeholder: 'Saisir une surface', unit: 'm²', makeValue: (amount) => amount },
    apply: (d, livingAreaMin, livingAreaMax) => ({ ...d, livingAreaMin, livingAreaMax }),
  });
}

/** Nombre de pièces (ou de chambres d'hôtel) : « Dès 3 », « 2 – 4 » sur l'accueil. */
function roomsField(
  draft: SearchDraft, label: string, sheetTitle: string, values: number[], format: (value: number) => string,
  custom?: CustomAmount<number | null>,
): RangeTile {
  return rangeTile({
    id: 'rooms', icon: 'layers', label, sheetTitle,
    values, minimum: draft.roomsMin, maximum: draft.roomsMax, singleBound: 'minimum',
    format, fieldFormat: (value) => integer(value, true),
    rangeFormat: (min, max) => `${integer(min, true)}${RANGE_DASH}${integer(max, true)}`,
    custom,
    apply: (d, roomsMin, roomsMax) => ({ ...d, roomsMin, roomsMax }),
  });
}

/** Nombre de chambres saisi : de 1 à 2 000 (SearchCriterionOptions.maxHotelRooms). */
const MAX_HOTEL_ROOMS = 2_000;

/** Champs de la catégorie, dans l'ordre de l'app (deux par ligne ; « Type d'investissement » sur toute la largeur). */
export function categoryFields(draft: SearchDraft): CriterionTileSpec[] {
  switch (draft.mode) {
    case 'buy':
      return [
        budgetField(draft, 'Budget', SALE_PRICES),
        propertyTypeField(draft),
        areaField(draft, SALE_AREAS),
        // « Pièces » : « Dès 3 », « 2 – 4 » tiennent à 15 px.
        roomsField(draft, 'Pièces', 'Nombre de pièces', ROOMS, roomsLabel),
      ];
    case 'rent':
      return [
        budgetField(draft, 'Loyer / mois', RENTS, true),
        propertyTypeField(draft),
        areaField(draft, RENT_AREAS),
        single<boolean | null>({
          id: 'furnished', icon: 'layers', label: 'Location', sheetTitle: 'Type de location',
          value: draft.furnished, format: furnishedLabel, options: FURNISHED_OPTIONS,
          apply: (d, value) => ({ ...d, furnished: value }),
        }),
      ];
    case 'invest':
      return [
        budgetField(draft, 'Budget', INVESTMENT_PRICES),
        rangeTile({
          id: 'yield', icon: 'percent', sheetIcon: 'building2', label: 'Rentabilité',
          values: YIELDS, minimum: draft.minGrossYieldPercent, maximum: draft.maxGrossYieldPercent, singleBound: 'minimum',
          format: (value) => yieldLabel(value), rangeFormat: yieldRange,
          custom: { placeholder: 'Saisir un rendement', unit: '%', allowsDecimal: true, upperBound: 100, makeValue: (amount) => amount },
          apply: (d, minGrossYieldPercent, maxGrossYieldPercent) => ({ ...d, minGrossYieldPercent, maxGrossYieldPercent }),
        }),
        // « /mois » dans le titre : la valeur tient à 15 px (« Dès +100 € »).
        rangeTile({
          id: 'cashflow', icon: 'banknote', sheetIcon: 'wallet', label: 'Cash-flow / mois', sheetTitle: 'Cash-flow',
          values: CASH_FLOWS, minimum: draft.minMonthlyCashFlow, maximum: draft.maxMonthlyCashFlow, singleBound: 'minimum',
          format: (value) => cashFlowLabel(value), fieldFormat: signedEuros, rangeFormat: cashFlowRange,
          // « /mois » est déjà dans le titre lu par les lecteurs d'écran.
          spokenFormat: signedEuros,
          custom: { placeholder: 'Saisir un montant', unit: '€/mois', allowsNegative: true, makeValue: (amount) => amount },
          apply: (d, minMonthlyCashFlow, maxMonthlyCashFlow) => ({ ...d, minMonthlyCashFlow, maxMonthlyCashFlow }),
        }),
        single<number | null>({
          id: 'works', icon: 'wrench', label: 'Travaux acceptés',
          value: draft.maxWorksAmount, format: worksPreferenceLabel, options: WORKS_PREFERENCE_OPTIONS,
          apply: (d, value) => ({ ...d, maxWorksAmount: value }),
        }),
        // Sur toute la largeur, sous la grille, avec un chevron (maquette).
        single<InvestmentKind>({
          id: 'investmentKind', icon: 'briefcase', sheetIcon: 'house', fullWidth: true, label: 'Type d’investissement',
          value: investmentKind(draft), format: (kind) => INVESTMENT_KIND_LABELS[kind], options: INVESTMENT_KIND_OPTIONS,
          apply: (d, kind) => withInvestmentKind(d, kind),
        }),
      ];
    case 'hotel':
      return [
        budgetField(draft, 'Budget', HOTEL_PRICES),
        single<HotelScope | null>({
          id: 'scope', icon: 'house', label: 'Type de vente',
          value: draft.hotelScope, format: hotelScopeLabel, fieldFormat: hotelScopeFieldLabel, options: HOTEL_SCOPE_OPTIONS,
          apply: (d, value) => ({ ...d, hotelScope: value }),
        }),
        areaField(draft, HOTEL_AREAS),
        // Comme le budget : nombre de chambres saisi (entier, de 1 à 2 000) ou palier, pour chaque borne.
        // « Chambres » : « Dès 20 », « 20 – 40 » tiennent à 15 px.
        roomsField(draft, 'Chambres', 'Nombre de chambres', HOTEL_ROOMS, bedroomsLabel, {
          placeholder: 'Saisir un nombre', unit: 'chambres', upperBound: MAX_HOTEL_ROOMS + 1, makeValue: (amount) => Math.trunc(amount),
        }),
      ];
  }
}

/** Indice de « Plus de critères », propre au mode. */
function moreCriteriaHint(mode: SearchMode): string {
  switch (mode) {
    case 'buy': return 'Étage, extérieur, parking, DPE, charges...';
    case 'rent': return 'Étage, extérieur, parking, DPE...';
    case 'invest': return 'Fiscalité, vacance, charges...';
    case 'hotel': return 'Étage, DPE, charges, travaux...';
  }
}

/** Autres critères de l'écran complet des filtres ; pour Investir, « Type d'actif » y est passé. */
export function categoryMoreHint(mode: SearchMode): string {
  return mode === 'invest' ? "Type d'actif, lots, fiscalité, vacance, charges..." : moreCriteriaHint(mode);
}

/** Bouton de recherche de la carte des catégories. */
export function categorySearchTitle(mode: SearchMode): string {
  switch (mode) {
    case 'buy': return 'Rechercher des biens';
    case 'rent': return 'Rechercher une location';
    case 'invest': return 'Rechercher des opportunités';
    case 'hotel': return 'Rechercher un hôtel';
  }
}
