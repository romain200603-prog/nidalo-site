import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { sentenceCase, type HeaderFact } from '../../lib/listing/rows';
import {
  REQUEST_STATUS_LABELS, requestDisplayStatus, VISIT_STATUS_LABELS, visitDateLong, visitDisplayStatus, type AgendaVisit, type VisitRequestRow,
} from '../../lib/listing/visits';
import { accountPath, visitRequestPath } from '../../lib/paths';
import { useFitTexts } from './fitText';
import { ExtraIcon } from './icons';

// Cartes du haut de la fiche, sous la galerie (ListingTopCards.swift) : Résumé et Visite.

/** Espaces fines comme la maquette (le prix et le prix au m² de l'app). */
const narrow = (text: string) => text.replace(/[  ]/g, ' ');

/**
 * Prix et prix au m² (ou « /mois hors charges ») du résumé ; `extra` : ce que l'ordinateur ajoute sur la même ligne
 * (le rendement brut de la carte « Rentabilité »).
 */
export function PriceLine({ price, priceSecondary, extra = null }: { price: string; priceSecondary: string | null; extra?: ReactNode }) {
  return (
    <p className="hc-price">
      <span className="hc-price-value">{narrow(price)}</span>
      {priceSecondary && <span className="hc-price-secondary">{priceSecondary.replace(/ /g, ' ')}</span>}
      {extra}
    </p>
  );
}

/** « Faire une offre », ou l'état d'une offre en attente ou acceptée, qui ouvre sa conversation. */
export function OfferAction({ onOffer, offerState = null, offerBusy = false, icon = true }: {
  onOffer: (() => void) | null;
  offerState?: { label: string; href: string } | null;
  offerBusy?: boolean;
  /** Faux sur téléphone : l'en-tête « version B » de l'app n'a plus aucune icône. */
  icon?: boolean;
}) {
  if (!onOffer) return null;
  return offerState ? (
    <a className="hc-offer" href={offerState.href}>
      {icon && <Icon name="handshake" />}
      {offerState.label}
    </a>
  ) : (
    <button type="button" className="hc-offer" onClick={onOffer} disabled={offerBusy}>
      {icon && <Icon name="handshake" />}
      Faire une offre
    </button>
  );
}

/** Chiffres clés de l'en-tête (surface, pièces, étage…) ; sans chiffre, la marge du bas de la carte. */
export function HeaderFacts({ facts }: { facts: HeaderFact[] }) {
  return facts.length > 0 ? (
    <dl className="hc-facts">
      {facts.map((fact) => (
        <div key={fact.caption} className="hc-fact">
          <dt>{fact.caption}</dt>
          <dd data-fit="0.8">{fact.value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <div className="hc-end" />
  );
}

/** Largeur d'encre d'un texte écrit sur une ligne. */
function inkWidth(element: Element): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
}

/**
 * Comme `ViewThatFits` dans l'app : les chiffres clés restent en colonnes égales tant que la plus large (son texte et
 * ses 6 de marge de chaque côté) tient dans sa part de la carte ; sinon ils passent l'un sous l'autre.
 */
function layoutFacts(list: HTMLElement) {
  list.classList.remove('is-stacked');
  const columns = [...list.querySelectorAll<HTMLElement>('.hc-fact')];
  if (columns.length === 0) return;
  const widest = Math.max(...columns.map((column) => Math.max(...[...column.children].map(inkWidth)) + 12));
  list.classList.toggle('is-stacked', widest * columns.length > list.getBoundingClientRect().width + 0.01);
}

/** Chiffres clés de l'en-tête « version B » : la valeur puis sa légende, en colonnes séparées d'un trait. */
function CenteredFacts({ facts }: { facts: HeaderFact[] }) {
  const ref = useRef<HTMLDListElement>(null);
  useLayoutEffect(() => {
    if (ref.current) layoutFacts(ref.current);
  });
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    let active = true;
    const again = () => { if (active) layoutFacts(list); };
    void document.fonts?.ready.then(again);
    if (typeof ResizeObserver === 'undefined') return () => { active = false; };
    let width = list.clientWidth;
    const observer = new ResizeObserver(() => {
      if (list.clientWidth === width) return;
      width = list.clientWidth;
      again();
    });
    observer.observe(list);
    return () => { active = false; observer.disconnect(); };
  }, [facts.length > 0]);
  if (facts.length === 0) return null;
  return (
    <dl ref={ref} className="hc-facts">
      {facts.map((fact) => (
        <div key={fact.caption} className="hc-fact">
          <dt>{fact.caption}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * En-tête de la fiche sur téléphone, « version B » de l'app (ListingSummaryCard) : tout est centré, sans icône ni
 * capitales. La catégorie est une pastille à la teinte de sa rubrique, le prix au m² passe sous le prix, le lieu n'a
 * plus d'épingle. L'ordinateur garde ses propres pièces (DesktopLayout.tsx).
 */
export function HeaderCard({ category, tone, price, priceSecondary, priceNote, condition, title, location, facts, onOffer, offerState = null, offerBusy = false }: {
  category: string;
  /** Rubrique dont la pastille prend la teinte (mêmes couleurs que l'accueil). */
  tone: 'buy' | 'rent' | 'invest' | 'hotel';
  price: string;
  priceSecondary: string | null;
  /** Vente dont l'acquéreur paie les honoraires : « Honoraires inclus · 285 714 € hors honoraires ». */
  priceNote: string | null;
  condition: string | null;
  title: string;
  location: string;
  facts: HeaderFact[];
  /** « Faire une offre » : vente d'un autre compte (demande un compte). */
  onOffer: (() => void) | null;
  /** Offre en attente ou acceptée (offerStateLabel de l'app) : son état à la place du bouton, qui ouvre la conversation. */
  offerState?: { label: string; href: string } | null;
  /** La conversation de l'annonce s'ouvre : le bouton attend. */
  offerBusy?: boolean;
}) {
  const ref = useFitTexts<HTMLElement>();
  return (
    <section ref={ref} className="top-card header-card header-b" aria-labelledby="annonce-titre">
      <p className={`hc-category is-${tone}`}>{sentenceCase(category)}</p>
      <p className="hc-price">
        <span className="hc-price-value" data-fit="0.7">{narrow(price)}</span>
        {priceSecondary && <span className="hc-price-secondary">{priceSecondary.replace(/\u00A0/g, '\u202F')}</span>}
      </p>
      {priceNote && <p className="hc-price-note">{priceNote.replace(/\u00A0/g, '\u202F')}</p>}
      <OfferAction onOffer={onOffer} offerState={offerState} offerBusy={offerBusy} icon={false} />
      {condition && <p className="hc-condition">{condition}</p>}
      <h1 id="annonce-titre" className="hc-title">{title}</h1>
      <p className="hc-location">{location}</p>
      <CenteredFacts facts={facts} />
    </section>
  );
}

/**
 * Carte Visite (agendaCard de l'app) : le prochain rendez-vous du bien, avec « Agenda » qui ouvre Mon agenda ; sinon la
 * demande envoyée, dont toute la carte ouvre la demande ; sinon « Aucune visite prévue » avec la pastille « Demander »
 * (la visite se demande ici depuis que la barre du bas n'a plus « Visiter »), qui demande un compte comme avant.
 */
export function VisitCard({ upcoming = null, request = null, now, isRental, onRequest, requestLabel = 'Demander' }: {
  upcoming?: AgendaVisit | null;
  request?: VisitRequestRow | null;
  now: Date;
  /** Location : « au propriétaire » (n° 74). */
  isRental: boolean;
  /** « Demander » : le formulaire de demande de visite (connexion d'abord si besoin). */
  onRequest: () => void;
  /** Texte de la pastille ; sur ordinateur, « Demander une visite » (son nom pour les lecteurs d'écran). */
  requestLabel?: string;
}) {
  const icon = <span className="visit-icon" aria-hidden="true"><ExtraIcon name="calendar" /></span>;
  const text = (title: string, subtitle: string) => (
    <span className="visit-text">
      <span className="visit-title">{title}</span>
      <span className="visit-subtitle">{subtitle}</span>
    </span>
  );
  if (upcoming) {
    return (
      <section className="top-card visit-card" aria-label="Visites">
        {icon}
        {text(visitDateLong(upcoming.start), `Visite prévue · ${VISIT_STATUS_LABELS[visitDisplayStatus(upcoming, now)]}`)}
        <a className="visit-agenda" href={accountPath('agenda')} aria-label="Ouvrir l'agenda des visites">Agenda</a>
      </section>
    );
  }
  if (request) {
    const status = REQUEST_STATUS_LABELS[requestDisplayStatus(request, now)];
    return (
      <a className="top-card visit-card is-link" href={visitRequestPath(request.id)} aria-label={`Demande de visite envoyée, ${status}. Ouvre votre demande`}>
        {icon}
        {text('Demande de visite envoyée', `${status} · ${request.recipient.name}`)}
        <Icon name="chevronRight" className="icon visit-chevron" />
      </a>
    );
  }
  return (
    <section className="top-card visit-card" aria-label="Visites">
      {icon}
      {text('Aucune visite prévue', `Demandez une visite au ${isRental ? 'propriétaire' : 'vendeur'} ou à l’agence.`)}
      <button type="button" className="visit-agenda visit-request" onClick={onRequest} aria-label="Demander une visite">{requestLabel}</button>
    </section>
  );
}
