import { Icon } from '../../components/Icon';
import type { ProfitabilityView } from '../../lib/listing/profitability';
import '../../styles/rentabilite.css';

// Haut de la carte « Rentabilité » (maquettes « bloc Rentabilité, nouvelle version ») : les deux rendements dans le
// panneau bleu, les loyers entre deux filets, puis l'encadré du cash-flow, rouge pour un effort d'épargne, vert quand le
// bien s'autofinance, avec ses trois hypothèses de financement en puces. Tout est centré. Mêmes chiffres, mêmes textes
// et mêmes conditions qu'avant : seul le dessin change. Mesures et couleurs : rentabilite.css.

/** « 7,2 % » : le nombre, puis l'espace et le signe « % » dans un texte plus petit. */
function YieldValue({ text }: { text: string }) {
  const match = /^(.*?)(\s*%)$/u.exec(text);
  if (!match) return <>{text}</>;
  return <>{match[1]}<span className="renta-percent">{match[2]}</span></>;
}

export function ProfitabilityFigures({ view }: { view: ProfitabilityView }) {
  const positive = view.cashFlow.gte(0);
  return (
    <div className="renta-figures">
      <dl className="renta-pair renta-yields">
        <div className="renta-cell">
          <dt className="renta-yield-label">Rendement brut</dt>
          <dd className="renta-yield-value" data-fit="0.7"><YieldValue text={view.grossYield} /></dd>
        </div>
        <div className="renta-cell">
          <dt className="renta-yield-label">Rendement net</dt>
          <dd className="renta-yield-value" data-fit="0.7"><YieldValue text={view.netYield} /></dd>
        </div>
      </dl>
      {view.rents && (
        <dl className="renta-pair renta-rents">
          <div className="renta-cell">
            <dt className="renta-rent-label">{view.rents.annualLabel}</dt>
            <dd className="renta-rent-value" data-fit="0.7">{view.rents.annual}</dd>
          </div>
          <div className="renta-cell">
            <dt className="renta-rent-label">{view.rents.monthlyLabel}</dt>
            <dd className="renta-rent-value" data-fit="0.7">{view.rents.monthly}</dd>
          </div>
        </dl>
      )}
      <div className={`renta-cash ${positive ? 'is-positive' : 'is-negative'}`}>
        <dl>
          <dt className="renta-cash-label">Cash-flow mensuel</dt>
          <dd className="renta-cash-value" data-fit="0.7">{view.cashFlowText}</dd>
        </dl>
        <span className="renta-pill">
          <Icon name={positive ? 'trendingUp' : 'trendingDown'} />
          {positive ? 'Autofinancé' : 'Effort d’épargne'}
        </span>
        <ul className="renta-chips" aria-label="Hypothèses de financement">
          {view.financingParts.map((part) => <li key={part}>{part}</li>)}
        </ul>
      </div>
    </div>
  );
}
