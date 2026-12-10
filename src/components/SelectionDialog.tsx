import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { useSheetDrag } from './useSheetDrag';
import type { IconName } from './iconPaths';
import {
  clearRange, isInsideRange, isPickedInRange, rangeBounds, rangeSelection, tapRange, typeRange, type RangeSelection,
} from '../lib/rangeSelection';

// Menu de sélection, comme DomiaSelectionSheet dans l'app : en-tête (icône, titre, précision, croix), liste
// d'options et bouton « Valider ». Le choix reste en attente jusqu'à « Valider » ; la croix, Échap ou un clic à
// l'extérieur ferment sans rien appliquer. Choix unique, ou multiple avec une ligne « tous » qui vide la sélection.
// En choix unique, un champ facultatif permet de saisir soi-même un montant.
// Plage (`range`) : deux touchers choisissent le minimum et le maximum (lib/rangeSelection) ; une valeur seule est lue
// avec le sens par défaut du champ, et un montant saisi compte comme un toucher.

export type SelectionOption<T> = { value: T; title: string; subtitle?: string; isAny?: boolean };

export type CustomAmount<T> = {
  placeholder: string;
  unit: string;
  /** Une décimale acceptée (« 6,5 » pour un rendement). */
  allowsDecimal?: boolean;
  /** Bouton +/− dans le champ (cash-flow) ; 0 est alors une valeur valable. */
  allowsNegative?: boolean;
  /** Valeur strictement inférieure à cette borne (100 pour un rendement en %). */
  upperBound?: number;
  makeValue: (amount: number) => T;
};

type Common = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** `false` : menu épuré (accueil), sans précision sous le titre ni sous les choix (« Valeur actuelle » comprise). */
  details?: boolean;
};

type Single<T> = Common & {
  multiple?: false;
  range?: false;
  options: SelectionOption<T>[];
  selection: T;
  /** Titre d'une valeur actuelle absente de la liste (ajoutée en tête, « Valeur actuelle »). */
  currentTitle: (value: T) => string;
  customAmount?: CustomAmount<T>;
  onValidate: (value: T) => void;
};

type Multiple<T> = Common & {
  multiple: true;
  range?: false;
  options: SelectionOption<T>[];
  selection: T[];
  anyTitle: string;
  anySubtitle?: string;
  onValidate: (values: T[]) => void;
};

/** Plage de nombres : `null` est « Indifférent ». */
type Range = Common & {
  multiple?: false;
  range: true;
  options: SelectionOption<number | null>[];
  minimum: number | null;
  maximum: number | null;
  /** Sens d'une valeur choisie seule. */
  singleBound: 'minimum' | 'maximum';
  /** Titre d'une valeur choisie hors des paliers (saisie, ou recherche existante), ajoutée à sa place dans la liste. */
  currentTitle: (value: number | null) => string;
  customAmount?: CustomAmount<number | null>;
  onValidate: (minimum: number | null, maximum: number | null) => void;
};

/** Chiffres seulement, groupés par milliers, une décimale si permis : texte affiché et nombre lu. */
export function parseCustomAmount(text: string, allowsDecimal: boolean): { text: string; value: number | null } {
  const normalized = text.replace(/\./g, ',');
  const [integerPart = '', ...rest] = normalized.split(',');
  const integerDigits = integerPart.replace(/\D/g, '').slice(0, 10);
  const hasComma = allowsDecimal && rest.length > 0;
  const decimalDigits = hasComma ? rest.join('').replace(/\D/g, '').slice(0, 1) : '';
  if (!integerDigits && !hasComma) return { text: '', value: null };
  const integer = Number(integerDigits || '0');
  let formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(integer);
  if (hasComma) formatted += `,${decimalDigits}`;
  return { text: formatted, value: integer + (decimalDigits ? Number(decimalDigits) / 10 : 0) };
}

function same<T>(a: T, b: T): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

type Row<T> = {
  key: string;
  /** `null` : la ligne « tous » d'un choix multiple. */
  option: SelectionOption<T> | null;
  title: string;
  subtitle?: string;
  selected: boolean;
  isAny: boolean;
  /** Entre les deux bouts d'une plage : fond bleu très léger. */
  inRange?: boolean;
  /** « minimum » ou « maximum » : borne donnée par cette valeur choisie, pour les lecteurs d'écran. */
  bound?: string;
};

export function SelectionDialog<T>(props: Single<T> | Multiple<T> | Range) {
  const { open, onClose, title, subtitle, icon } = props;
  const details = props.details ?? true;
  const range = props.range ? props : null;
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [pending, setPending] = useState<T[]>([]);
  const [customText, setCustomText] = useState('');
  const [negative, setNegative] = useState(false);
  // Plage : valeurs choisies, et le choix d'avant la saisie (le montant saisi compte comme un toucher). L'état part
  // de la valeur du champ : un montant saisi avant le rendu de la remise à zéro de l'ouverture garde ainsi le bon sens
  // (un loyer seul reste un maximum).
  const [picked, setPicked] = useState<RangeSelection>(() => (range
    ? rangeSelection(range.minimum, range.maximum, range.singleBound === 'maximum')
    : rangeSelection(null, null, false)));
  const beforeTyping = useRef<RangeSelection | null>(null);
  // Nombre d'ouvertures : la liste se place sur la valeur choisie une fois la feuille affichée avec son choix.
  const [openings, setOpenings] = useState(0);
  // Sous 1024 px, la feuille se referme aussi en la tirant vers le bas par son en-tête (sans rien appliquer).
  useSheetDrag(dialog, onClose, open);

  // À chaque ouverture, on repart de la valeur actuelle.
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      if (range) {
        setPicked(rangeSelection(range.minimum, range.maximum, range.singleBound === 'maximum'));
        setPending([]);
      } else if (props.multiple) {
        setPending(props.selection.filter((v) => props.options.some((o) => same(o.value, v))));
      } else {
        setPending([(props as Single<T>).selection]);
      }
      beforeTyping.current = null;
      setCustomText('');
      setNegative(false);
      node.showModal();
      setOpenings((count) => count + 1);
    } else if (!open && node.open) {
      node.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Liste plus longue que l'écran : à l'ouverture, la première valeur choisie est en vue, au milieu de la liste.
  useLayoutEffect(() => {
    const box = list.current;
    if (!openings || !box) return;
    const row = box.querySelector<HTMLElement>('.selection-row.is-selected:not(.is-any)');
    if (!row || box.scrollHeight <= box.clientHeight) {
      if (box.scrollTop) box.scrollTop = 0;
      return;
    }
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - (box.clientHeight - row.offsetHeight) / 2);
  }, [openings]);

  const custom = range ? range.customAmount : props.multiple ? undefined : (props as Single<T>).customAmount;

  function applyCustom(text: string, isNegative: boolean) {
    if (!custom) return;
    const parsed = parseCustomAmount(text, custom.allowsDecimal ?? false);
    setCustomText(parsed.text);
    let amount = parsed.value;
    const valid = amount !== null && parsed.text !== ''
      && (custom.allowsNegative ? true : amount > 0)
      && (custom.upperBound === undefined || amount < custom.upperBound);
    if (range) {
      // La saisie part du choix d'avant ; saisie vidée ou hors bornes : ce choix revient.
      const base = beforeTyping.current ?? picked;
      beforeTyping.current = base;
      if (!valid || amount === null) return setPicked(base);
      const value = range.customAmount?.makeValue(isNegative ? -amount : amount) ?? null;
      return setPicked(value === null ? base : typeRange(base, value));
    }
    if (!valid || amount === null) {
      setPending([]);
      return;
    }
    if (isNegative) amount = -amount;
    setPending([(custom as CustomAmount<T>).makeValue(amount)]);
  }

  function select(option: SelectionOption<T> | null) {
    setCustomText('');
    setNegative(false);
    beforeTyping.current = null;
    if (range) {
      const value = (option as SelectionOption<number | null> | null)?.value ?? null;
      setPicked((current) => (value === null ? clearRange(current) : tapRange(current, value)));
    } else if (props.multiple) {
      if (!option) return setPending([]);
      setPending((current) => current.some((v) => same(v, option.value))
        ? current.filter((v) => !same(v, option.value))
        : [...current, option.value]);
    } else if (option) {
      setPending([option.value]);
    }
  }

  function validate() {
    if (range) {
      const { minimum, maximum } = rangeBounds(picked);
      range.onValidate(minimum, maximum);
    } else if (props.multiple) {
      props.onValidate(pending);
    } else if (pending.length) {
      (props as Single<T>).onValidate(pending[0]);
    }
    onClose();
  }

  const isSelected = (value: T) => pending.some((v) => same(v, value));
  // Choix simple sans valeur (saisie vidée) : rien à valider ; toujours actif pour une plage.
  const canValidate = range !== null || props.multiple === true || pending.length > 0;
  const rows: Row<T>[] = [];
  if (range) {
    // Une valeur choisie hors des paliers (saisie, ou recherche existante) est ajoutée à sa place.
    const shown = [...range.options];
    for (const value of picked.picked) {
      if (shown.some((option) => option.value === value)) continue;
      const index = shown.findIndex((option) => option.value !== null && value < option.value);
      shown.splice(index === -1 ? shown.length : index, 0, { value, title: range.currentTitle(value) });
    }
    const { minimum, maximum } = rangeBounds(picked);
    for (const option of shown) {
      const isAny = option.value === null;
      const isPicked = option.value !== null && isPickedInRange(picked, option.value);
      // La borne que donne une valeur choisie (une valeur seule n'a pas de sens visible).
      const bound = !isPicked || minimum === maximum ? undefined
        : option.value === minimum ? 'minimum' : option.value === maximum ? 'maximum' : undefined;
      rows.push({
        key: String(option.value), option: option as SelectionOption<T>, title: option.title,
        selected: isAny ? picked.picked.length === 0 : isPicked, isAny,
        inRange: option.value !== null && isInsideRange(picked, option.value), bound,
      });
    }
  } else if (props.multiple) {
    rows.push({ key: 'tous', option: null, title: props.anyTitle, subtitle: details ? props.anySubtitle : undefined, selected: pending.length === 0, isAny: true });
    props.options.forEach((option, index) => rows.push({
      key: String(index), option, title: option.title, subtitle: details ? option.subtitle : undefined,
      selected: isSelected(option.value), isAny: option.isAny ?? false,
    }));
  } else {
    // Une valeur actuelle absente de la liste est ajoutée en tête pour ne pas être perdue.
    const single = props as Single<T>;
    const options: SelectionOption<T>[] = single.options.some((o) => same(o.value, single.selection))
      ? single.options
      : [{ value: single.selection, title: single.currentTitle(single.selection), subtitle: 'Valeur actuelle' }, ...single.options];
    options.forEach((option, index) => rows.push({
      key: String(index), option, title: option.title, subtitle: details ? option.subtitle : undefined,
      selected: isSelected(option.value), isAny: option.isAny ?? false,
    }));
  }

  return (
    <dialog
      ref={dialog}
      className="selection-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Un clic sur le fond (hors de la feuille) ferme sans rien appliquer.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="selection-sheet">
        <span className="selection-grabber" aria-hidden="true" />
        <div className="selection-head" data-sheet-grab="">
          {icon && <span className="selection-icon"><Icon name={icon} /></span>}
          <div className="selection-titles">
            <h2 id={titleId}>{title}</h2>
            {subtitle && details && <p>{subtitle}</p>}
          </div>
          <button type="button" className="selection-close" aria-label="Fermer" onClick={onClose}><Icon name="x" /></button>
        </div>
        {custom && (
          <div className={`selection-custom${customText ? ' has-value' : ''}`}>
            <Icon name="pen" className="icon selection-custom-icon" />
            {custom.allowsNegative && (
              <button
                type="button"
                className="selection-sign"
                aria-label={negative ? 'Montant négatif, passer en positif' : 'Montant positif, passer en négatif'}
                onClick={() => {
                  setNegative(!negative);
                  applyCustom(customText, !negative);
                }}
              >
                {negative ? '−' : '+'}
              </button>
            )}
            <input
              type="text"
              inputMode={custom.allowsDecimal ? 'decimal' : 'numeric'}
              aria-label={custom.placeholder}
              placeholder={custom.placeholder}
              value={customText}
              onFocus={() => {
                // Plage : la saisie part du choix d'avant.
                if (range && !customText) beforeTyping.current = picked;
              }}
              onChange={(event) => applyCustom(event.target.value, negative)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canValidate) {
                  event.preventDefault();
                  validate();
                }
              }}
            />
            <span className="selection-unit">{custom.unit}</span>
          </div>
        )}
        <div ref={list} className="selection-list" role={props.multiple || range ? 'group' : 'radiogroup'} aria-labelledby={titleId}>
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              role={props.multiple || range ? 'checkbox' : 'radio'}
              aria-checked={row.selected}
              aria-description={row.inRange ? 'Dans la plage' : row.bound}
              className={`selection-row${row.selected ? ' is-selected' : ''}${row.inRange ? ' is-in-range' : ''}${row.isAny ? ' is-any' : ''}`}
              onClick={() => select(row.option)}
            >
              {row.isAny && <span className="selection-any"><Icon name="ban" /></span>}
              <span className="selection-text">
                <span className="selection-title">{row.title}</span>
                {row.subtitle && <span className="selection-subtitle">{row.subtitle}</span>}
              </span>
              <span className={`selection-mark${props.multiple ? ' is-square' : ''}`} aria-hidden="true">
                {row.selected && <Icon name="check" />}
              </span>
            </button>
          ))}
        </div>
        <div className="selection-foot">
          <button type="button" className="btn btn-primary" disabled={!canValidate} onClick={validate}>
            {props.multiple && pending.length ? `Valider (${pending.length})` : 'Valider'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
