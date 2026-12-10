import { Icon } from '../../components/Icon';
import { cardEuros, cardPercent, euros, narrow } from '../../lib/listing/money';
import type { HotelPerformance } from '../../lib/investment';
import type { ProfitabilityView } from '../../lib/listing/profitability';
import '../../styles/rentabilite.css';

// Haut de la carte « Rentabilité » (ProfitabilitySummary de l'app, tailles validées par Romain le 03/12) : entre des
// filets, les deux rendements puis les loyers, au même dessin (le libellé gris, la valeur dessous) ; puis l'encadré du
// cash-flow, rouge pour un effort d'épargne, vert quand le bien s'autofinance, avec ses trois hypothèses de financement
// en puces. Tout est centré ; les montants ont des espaces fines. « Rentabilité hôtelière » a le même bloc : une ligne
// de deux colonnes et l'encadré de l'EBITDA mensuel, sans puces. Mesures et couleurs : rentabilite.css.

type Column = { label: string; value: string };

/** Les lignes de deux colonnes entre leurs filets, puis l'encadré (ProfitabilityCashFlowBox de l'app). */
function SummaryFigures({ pairs, cash }: {
  pairs: [Column, Column][];
  cash: { title: string; amount: string; positive: boolean; pill: string; chips: string[] };
}) {
  return (
    <div className="renta-figures">
      {pairs.map((pair) => (
        <dl key={pair[0].label} className="renta-pair">
          {pair.map((column) => (
            <div key={column.label} className="renta-cell">
              <dt className="renta-label">{column.label}</dt>
              <dd className="renta-value" data-fit="0.7">{narrow(column.value)}</dd>
            </div>
          ))}
        </dl>
      ))}
      <div className={`renta-cash ${cash.positive ? 'is-positive' : 'is-negative'}`}>
        <dl>
          <dt className="renta-cash-label">{cash.title}</dt>
          <dd className="renta-cash-value" data-fit="0.7">{cash.amount}</dd>
        </dl>
        <span className="renta-pill">
          <Icon name={cash.positive ? 'trendingUp' : 'trendingDown'} />
          {cash.pill}
        </span>
        {cash.chips.length > 0 && (
          <ul className="renta-chips" aria-label="Hypothèses de financement">
            {cash.chips.map((chip) => <li key={chip}>{narrow(chip)}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ProfitabilityFigures({ view }: { view: ProfitabilityView }) {
  const positive = view.cashFlow.gte(0);
  const pairs: [Column, Column][] = [[{ label: 'Rendement brut', value: view.grossYield }, { label: 'Rendement net', value: view.netYield }]];
  if (view.rents) {
    pairs.push([{ label: view.rents.annualLabel, value: view.rents.annual }, { label: view.rents.monthlyLabel, value: view.rents.monthly }]);
  }
  return (
    <SummaryFigures pairs={pairs}
      cash={{ title: 'Cash-flow mensuel', amount: view.cashFlowText, positive, pill: positive ? 'Autofinancé' : 'Effort d’épargne', chips: view.financingParts }} />
  );
}

/**
 * Haut de « Rentabilité hôtelière » (HotelProfitabilitySection.summary de l'app) : le chiffre d'affaires annuel et
 * l'EBITDA, puis l'encadré de l'EBITDA mensuel avec la pastille de la marge (« EBITDA » sans chiffre d'affaires).
 */
export function HotelFigures({ figures }: { figures: HotelPerformance }) {
  const margin = figures.margin;
  return (
    <SummaryFigures
      pairs={[[{ label: 'Chiffre d’affaires annuel', value: cardEuros(figures.annualRevenue) }, { label: 'EBITDA', value: cardEuros(figures.ebitda) }]]}
      cash={{
        title: 'EBITDA mensuel (moy.)', amount: narrow(euros(figures.monthlyEbitda, true)), positive: figures.monthlyEbitda.gte(0),
        pill: margin !== null ? `Marge EBITDA ${cardPercent(margin, 1)}` : 'EBITDA', chips: [],
      }} />
  );
}
