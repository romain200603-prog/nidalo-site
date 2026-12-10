// Plage choisie en touchant deux valeurs d'une liste (menus de l'accueil : budget, surface, rentabilité…), comme
// RangeSelection.swift de l'app.
// - Rien de choisi : un toucher choisit cette valeur seule, lue avec le sens par défaut du champ (maximum pour le
//   budget et le loyer, minimum ailleurs).
// - Une valeur choisie : la toucher la retire ; toucher une autre valeur fait la plage entre les deux, dans
//   n'importe quel ordre.
// - Une plage choisie : un nouveau toucher recommence avec cette seule valeur.
// - « Indifférent » (`clearRange`) efface tout.

export type RangeSelection = {
  /** Valeurs choisies, de la plus petite à la plus grande : aucune, une, ou les deux bouts de la plage. */
  readonly picked: readonly number[];
  /**
   * Une valeur seule est-elle un maximum ? Celle d'une recherche existante garde son sens ; après un toucher, le sens
   * par défaut du champ.
   */
  readonly singleIsMaximum: boolean;
  readonly defaultSingleIsMaximum: boolean;
};

export function rangeSelection(minimum: number | null, maximum: number | null, singleIsMaximum: boolean): RangeSelection {
  const defaultSingleIsMaximum = singleIsMaximum;
  if (minimum !== null && maximum !== null) {
    return { picked: maximum < minimum ? [maximum, minimum] : [minimum, maximum], singleIsMaximum, defaultSingleIsMaximum };
  }
  if (minimum !== null) return { picked: [minimum], singleIsMaximum: false, defaultSingleIsMaximum };
  if (maximum !== null) return { picked: [maximum], singleIsMaximum: true, defaultSingleIsMaximum };
  return { picked: [], singleIsMaximum, defaultSingleIsMaximum };
}

/** Toucher d'une valeur de la liste. */
export function tapRange(selection: RangeSelection, value: number): RangeSelection {
  // Plage d'une seule valeur (« 3 – 3 pièces » venue des filtres) : affichée comme une valeur seule, elle se comporte
  // comme telle.
  const picked = selection.picked.length === 2 && selection.picked[0] === selection.picked[1] ? [selection.picked[0]] : selection.picked;
  let next: number[];
  if (picked.length === 0) next = [value];
  else if (picked.length === 1) next = picked[0] === value ? [] : value < picked[0] ? [value, picked[0]] : [picked[0], value];
  else next = [value];
  return { picked: next, singleIsMaximum: selection.defaultSingleIsMaximum, defaultSingleIsMaximum: selection.defaultSingleIsMaximum };
}

/** Montant saisi : compte comme un toucher, mais ne retire jamais (saisir la valeur déjà choisie la garde). */
export function typeRange(selection: RangeSelection, value: number): RangeSelection {
  if (selection.picked.length > 0 && selection.picked.every((picked) => picked === value)) return selection;
  return tapRange(selection, value);
}

/** « Indifférent ». */
export function clearRange(selection: RangeSelection): RangeSelection {
  return { picked: [], singleIsMaximum: selection.defaultSingleIsMaximum, defaultSingleIsMaximum: selection.defaultSingleIsMaximum };
}

/** Ce que « Valider » applique. */
export function rangeBounds(selection: RangeSelection): { minimum: number | null; maximum: number | null } {
  const { picked } = selection;
  if (picked.length === 0) return { minimum: null, maximum: null };
  if (picked.length === 1) return selection.singleIsMaximum ? { minimum: null, maximum: picked[0] } : { minimum: picked[0], maximum: null };
  return { minimum: picked[0], maximum: picked[1] };
}

export const isPickedInRange = (selection: RangeSelection, value: number): boolean => selection.picked.includes(value);

/** Strictement entre les deux bouts d'une plage (fond bleu léger). */
export function isInsideRange(selection: RangeSelection, value: number): boolean {
  return selection.picked.length === 2 && selection.picked[0] < value && value < selection.picked[1];
}
