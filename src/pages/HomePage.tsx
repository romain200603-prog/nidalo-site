import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { BrandMark } from '../components/BrandMark';
import { HomeListingCard } from '../components/HomeListingCard';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/iconPaths';
import { Page } from '../components/Layout';
import { ModeTabs } from '../components/ModeTabs';
import { OfflineState } from '../components/OfflineState';
import { PlaceField } from '../components/PlaceField';
import { SelectionDialog } from '../components/SelectionDialog';
import { useRailScroll } from '../components/useRailScroll';
import { FiltersDialog } from './FiltersDialog';
import { countFor, runPath } from './account/SavedSearchesList';
import { loadSavedSearches, markViewed, resumeSummaryOf, savedSearchesStore, type SavedSearch } from '../lib/account/savedSearches';
import { useSession, useStore } from '../lib/account/session';
import { notificationsLabel } from '../lib/badges';
import { highlightsFor } from '../lib/highlights';
import { categoryFields, categoryMoreHint, categorySearchTitle, type CriterionTileSpec } from '../lib/homeCriteria';
import { loadHomeFeed, type HomeFeed } from '../lib/homeFeed';
import { isOfflineFailure } from '../lib/loadFailure';
import type { SearchMode } from '../lib/labels';
import type { ListingRow } from '../lib/listings';
import { loadNotifications, notificationsStore, unreadNotificationCount } from '../lib/notifications';
import { accountPath, listingPath, PATHS } from '../lib/paths';
import type { PlaceSuggestion } from '../lib/places';
import { chosenFromSuggestion, defaultDraft, paramsFromDraft, search, switchMode, type Result, type SearchDraft } from '../lib/search';
import { loadProjectSearch, loadViewedListings, SIMILAR_LIMIT } from '../lib/homeDesktop';
import { recentlyViewedIds } from '../lib/recentlyViewed';
import { useDesktop } from '../lib/desktop';
import { HomeComputerBlocks, HomeHero } from './home/ComputerBlocks';
import '../styles/accueil-app.css';
import '../styles/accueil-ordinateur.css';

// Accueil de l'app (Features/Home : HomeView.swift, HomeCategoryCard.swift, HomeSections.swift), à toutes les
// largeurs : barre du haut sans fond (logo, nom, cloche), carte des catégories dont les filtres s'ouvrent dans la carte,
// « Reprendre ma recherche », puis les sections de biens réels, toutes avec la grande carte de l'app (HomeListingCard,
// version 1.0.1) et la pastille de leur section. À partir de 1024 px (maquettes 01 et 03 de la version ordinateur,
// accueil-ordinateur.css) : l'en-tête du site remplace la barre du haut ; au-dessus de la carte des catégories, le haut
// de page (pages/home/ComputerBlocks.tsx) ; les mêmes sections, puis les trois blocs du bas. Mêmes données, mêmes
// actions ; sous 1024 px, rien ne change.

const MODES: SearchMode[] = ['buy', 'rent', 'invest', 'hotel'];

/** Villes de « Explorer par ville » (HomeView.exploredCities, liste de Romain du 16/11/2026). */
const EXPLORED_CITIES = ['Lyon', 'Annecy', 'Annemasse', 'Thonon-les-Bains'];

function searchHref(draft: SearchDraft, mapOpen = false): string {
  const params = paramsFromDraft(draft);
  if (mapOpen) params.set('vue', 'carte');
  return `${PATHS.search}?${params.toString()}`;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Valeur écrite dans le champ : libellé court (« Fonds seul », « Jusqu'à 250 k€ », « 3 types »). */
const fieldValue = (tile: CriterionTileSpec): string => (tile.kind === 'single' ? (tile.fieldFormat ?? tile.format)(tile.value) : tile.valueLabel);

/**
 * Champ de la carte des catégories (HomeFilterField) : icône, petit libellé, valeur en gras, chevron seulement sur toute
 * la largeur ; ouvre le menu de sélection, épuré comme dans l'app (aucun sous-titre).
 */
function CriterionTile({ tile, onApply }: {
  tile: CriterionTileSpec;
  onApply: (apply: (draft: SearchDraft) => SearchDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const value = fieldValue(tile);
  // Valeur lue par un lecteur d'écran, si elle diffère de celle affichée (« de 150 000 € à 250 000 € »).
  const spoken = tile.kind === 'single' ? tile.format(tile.value) : tile.spokenLabel;
  const full = tile.kind === 'single' && tile.fullWidth === true;
  const sheet = { open, onClose: close, title: tile.sheetTitle ?? tile.label, icon: tile.sheetIcon ?? tile.icon, details: false };
  return (
    <>
      <button type="button" className={`criterion-tile${full ? ' is-full' : ''}`} onClick={() => setOpen(true)} aria-haspopup="dialog"
        aria-label={`${tile.label} : ${spoken}`}>
        <Icon name={tile.icon} className="icon criterion-icon" />
        <span className="criterion-text">
          <span className="criterion-label">{tile.label}</span>
          <span className="criterion-value">{value}</span>
        </span>
        {full && <Icon name="chevronRight" className="icon criterion-chevron" />}
      </button>
      {tile.kind === 'single' ? (
        <SelectionDialog
          {...sheet}
          options={tile.options}
          selection={tile.value}
          currentTitle={tile.format}
          onValidate={(next) => onApply((draft) => tile.apply(draft, next))}
        />
      ) : tile.kind === 'range' ? (
        <SelectionDialog
          range
          {...sheet}
          options={tile.options}
          minimum={tile.minimum}
          maximum={tile.maximum}
          singleBound={tile.singleBound}
          currentTitle={tile.format}
          customAmount={tile.custom}
          onValidate={(minimum, maximum) => onApply((draft) => tile.apply(draft, minimum, maximum))}
        />
      ) : (
        <SelectionDialog
          multiple
          {...sheet}
          options={tile.options}
          selection={tile.values}
          anyTitle={tile.anyTitle}
          onValidate={(next) => onApply((draft) => tile.apply(draft, next))}
        />
      )}
    </>
  );
}

/** Largeur exacte du texte entier d'un élément coupé par « … », mesurée sur un double invisible (scrollWidth est arrondi). */
function fullTextWidth(element: HTMLElement): number {
  const probe = document.createElement('span');
  probe.textContent = element.textContent;
  probe.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;white-space:nowrap';
  element.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}

/**
 * Écriture des champs de la grille (deux par ligne), comme l'app (HomeFieldValuesKey.scale) : les valeurs ont toutes la
 * même taille, la plus petite qu'il faut pour que chacune tienne dans son champ (0,5 au moins) ; chaque titre se resserre
 * pour lui seul, jusqu'à 0,7 (minimumScaleFactor). `signature` : les textes affichés, pour recalculer quand ils changent.
 */
function useFieldTextFit(signature: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const fit = () => {
      const values = [...grid.querySelectorAll<HTMLElement>('.criterion-tile:not(.is-full) .criterion-value')];
      const overflow = () => Math.max(0, ...values.map((value) => fullTextWidth(value) / Math.max(1, value.getBoundingClientRect().width - 1)));
      grid.style.removeProperty('--criterion-value-scale');
      // 1 px de marge pour l'arrondi du rendu.
      let scale = Math.min(1, 1 / Math.max(overflow(), 0.0001));
      if (scale < 1) {
        grid.style.setProperty('--criterion-value-scale', String(scale));
        // L'espacement des lettres ne suit pas exactement la taille : on resserre encore tant qu'une valeur dépasse.
        while (scale > 0.5 && overflow() > 1) {
          scale -= 0.01;
          grid.style.setProperty('--criterion-value-scale', String(scale));
        }
        // Plancher très bas : rien n'est coupé dans les cas réels.
        if (scale < 0.5) grid.style.setProperty('--criterion-value-scale', '0.5');
      }
      for (const label of grid.querySelectorAll<HTMLElement>('.criterion-label')) {
        label.style.fontSize = '';
        const room = label.getBoundingClientRect().width;
        const width = fullTextWidth(label);
        if (width <= room) continue;
        const size = parseFloat(getComputedStyle(label).fontSize);
        label.style.fontSize = `${size * Math.max(0.7, (room - 0.5) / width)}px`;
      }
    };
    fit();
    // Police chargée après le premier rendu (ordinateur) : les largeurs changent.
    let cancelled = false;
    document.fonts?.ready.then(() => { if (!cancelled) fit(); }).catch(() => {});
    if (typeof ResizeObserver === 'undefined') return () => { cancelled = true; };
    const observer = new ResizeObserver(fit);
    observer.observe(grid);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [signature]);
  return ref;
}

/**
 * Titre trop long pour sa ligne (petit téléphone, pictogramme) : il se resserre jusqu'à 80 % de sa taille au lieu
 * d'être coupé par « … », comme les titres de l'accueil de l'app (minimumScaleFactor 0,8).
 */
function useShrinkToFit() {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = ref.current;
    if (!title) return;
    // Largeur exacte du texte entier, mesurée sur un double invisible du titre : scrollWidth est arrondi au pixel, et un
    // titre qui dépasse d'une fraction de pixel serait coupé sans que cela se voie à la mesure.
    const textWidth = () => {
      const probe = document.createElement('span');
      probe.textContent = title.textContent;
      probe.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;white-space:nowrap';
      title.append(probe);
      const width = probe.getBoundingClientRect().width;
      probe.remove();
      return width;
    };
    const fit = () => {
      title.style.fontSize = '';
      const room = title.getBoundingClientRect().width;
      const full = parseFloat(getComputedStyle(title).fontSize);
      let size = full;
      let width = textWidth();
      while (width > room - 0.5 && size > full * 0.8) {
        size = Math.max(full * 0.8, Math.min(size - 0.25, (size * (room - 1)) / width));
        title.style.fontSize = `${size}px`;
        width = textWidth();
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(title.parentElement ?? title);
    return () => observer.disconnect();
  }, []);
  return ref;
}

// ——— L'accueil de l'app ———

/**
 * Rubrique de l'accueil (HomeSection de l'app) : elle donne la couleur du pavé et de son pictogramme (inkHex,
 * softHex), qui suit la rubrique, jamais sa place.
 */
type SectionTint = 'opportunities' | 'cities' | 'viewed' | 'similar' | 'newest' | 'drops';

/**
 * En-tête d'une rubrique (HomeSectionHeader) : pavé de 36 (coins 10, fond clair) au pictogramme de 22 dans la couleur
 * de la rubrique (les flèches de tendance, plus plates, à 112 %), titre 18 gras, « Voir tout » à droite, sous-titre
 * aligné sur le titre.
 */
function AppSectionHeader({ id, title, subtitle, href, icon, tint }: {
  id: string; title: string; subtitle?: string; href?: string; icon: IconName; tint: SectionTint;
}) {
  const titleRef = useShrinkToFit();
  return (
    <div className="home-section-header">
      <span className={`home-section-tile tint-${tint}`} aria-hidden="true"><Icon name={icon} /></span>
      <div className="home-section-text">
        <div className="home-section-row">
          <h2 id={id} ref={titleRef}>{title}</h2>
          {href && (
            <a className="home-section-see-all" href={href} aria-label={`Voir tout : ${title}`}>
              Voir tout<Icon name="chevronRight" />
            </a>
          )}
        </div>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}

/**
 * Barre du haut sans fond (HomeTopBar) : logo maison et « NIDΛLO » en texte (DomiaWordmark : police système très
 * grasse de 19, lettres espacées de 26 %, Λ grec), cloche dans un rond blanc avec son point rouge.
 */
function HomeTopBar({ unread }: { unread: number }) {
  return (
    <div className="home-app-top">
      <h1 className="home-app-brand">
        <BrandMark prefix="home-app" />
        <span className="visually-hidden">Nidalo</span>
      </h1>
      <a className="home-app-bell" href={accountPath('notifications')} aria-label={notificationsLabel(unread)}>
        <span className="home-app-bell-circle">
          <Icon name="bell" />
          {unread > 0 && <span className="home-app-dot" aria-hidden="true" />}
        </span>
      </a>
    </div>
  );
}

type CategoryCardProps = {
  mode: SearchMode;
  draft: SearchDraft;
  changeMode: (next: SearchMode) => void;
  update: (change: (current: SearchDraft) => SearchDraft) => void;
  choosePlace: (place: PlaceSuggestion) => void;
  startSearch: (event?: FormEvent) => void;
  openFilters: () => void;
};

/**
 * Carte des catégories (HomeCategoryCard) : quatre pavés ; toucher une catégorie ouvre ses filtres dans la carte, en
 * accordéon (lieu, champs de la catégorie, « Plus de critères », recherche, « Réduire »). Une autre catégorie bascule
 * sur ses filtres ; la même ne change rien, « Réduire » referme. Résidentiel est ouverte au départ, à la grande taille
 * de la carte (demande du 10 décembre 2026 : la carte ne grandit plus au premier toucher). La carte change de hauteur
 * avec la courbe de l'app ; avec « Réduire les animations », sans mouvement.
 */
function HomeCategoryCard({ mode, draft, changeMode, update, choosePlace, startSearch, openFilters }: CategoryCardProps) {
  const desktop = useDesktop();
  const filtersId = useId();
  const [open, setOpen] = useState(true);
  const [entering, setEntering] = useState(false);
  /** Filtres en train de se refermer : sortis du flux, à leur place, le temps que la carte rapetisse. */
  const [leavingTop, setLeavingTop] = useState<number | null>(null);
  const card = useRef<HTMLFormElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const startHeight = useRef<number | null>(null);
  const motion = useRef<Animation | null>(null);

  function rememberHeight() {
    startHeight.current = card.current?.getBoundingClientRect().height ?? null;
  }

  function collapse(fromButton: boolean) {
    rememberHeight();
    const top = filters.current?.offsetTop ?? null;
    setOpen(false);
    setEntering(false);
    setLeavingTop(prefersReducedMotion() ? null : top);
    // « Réduire » disparaît avec les filtres : le pavé de la catégorie reprend le focus.
    if (fromButton) card.current?.querySelector<HTMLButtonElement>(`.mode-tab-${mode}`)?.focus();
  }

  function toggle(next: SearchMode) {
    // La catégorie ouverte le reste : la carte garde sa taille ; seul « Réduire » la referme.
    if (open && next === mode) return;
    rememberHeight();
    if (next !== mode) changeMode(next);
    if (!open) setEntering(true);
    setLeavingTop(null);
    setOpen(true);
  }

  // Hauteur de la carte : de l'ancienne à la nouvelle, avec la courbe de l'app (0,45 s).
  useLayoutEffect(() => {
    const element = card.current;
    const from = startHeight.current;
    startHeight.current = null;
    if (!element || from === null) return;
    motion.current?.cancel();
    motion.current = null;
    const to = element.getBoundingClientRect().height;
    if (prefersReducedMotion() || Math.abs(to - from) < 1 || typeof element.animate !== 'function') {
      element.classList.remove('is-moving');
      if (!open) setLeavingTop(null);
      return;
    }
    element.classList.add('is-moving');
    const animation = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
      duration: 450,
      easing: 'cubic-bezier(0.24, 0.15, 0.2, 1.13)',
    });
    motion.current = animation;
    animation.onfinish = () => {
      if (motion.current !== animation) return;
      motion.current = null;
      element.classList.remove('is-moving');
      if (!open) setLeavingTop(null);
    };
  }, [open, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => motion.current?.cancel(), []);

  const shown = open || leavingTop !== null;
  const fields = categoryFields(draft);
  const fieldsGrid = useFieldTextFit(`${shown ? mode : ''}|${fields.map((tile) => `${tile.label}=${fieldValue(tile)}`).join('|')}`);
  const hint = categoryMoreHint(mode);
  const more = (
    <button type="button" className="home-more" onClick={openFilters} aria-label={`Plus de critères : ${hint}`}>
      <Icon name="sliders" />
      <span className="home-more-title">Plus de critères</span>
      <span className="home-more-hint">{hint}</span>
      <Icon name="chevronRight" className="icon home-more-chevron" />
    </button>
  );
  const submit = (
    <button type="submit" className="home-search-button">
      <Icon name="search" />
      <span className="home-search-title">{categorySearchTitle(mode)}</span>
      <Icon name="arrowRight" />
    </button>
  );
  const reduce = (
    <button type="button" className="home-collapse" onClick={() => collapse(true)} aria-label="Réduire les filtres">
      <Icon name="chevronUp" />
      Réduire
    </button>
  );
  return (
    <form ref={card} className="home-category" role="search" aria-label="Rechercher un bien" onSubmit={startSearch}>
      <ModeTabs mode={mode} onChange={changeMode} accordion={{ open, controls: filtersId, onToggle: toggle }} />
      {shown && (
        <div
          ref={filters}
          id={filtersId}
          className={`home-category-filters${entering && open ? ' is-entering' : ''}${!open ? ' is-leaving' : ''}`}
          style={!open && leavingTop !== null ? { position: 'absolute', top: leavingTop, left: 10, right: 10 } : undefined}
          inert={!open ? true : undefined}
        >
          <div className="home-category-rule" aria-hidden="true" />
          <PlaceField
            variant="home"
            className="home-category-place"
            label={mode === 'invest' ? 'Où investir ?' : 'Où cherchez-vous ?'}
            placeholder="Ville, quartier, code postal..."
            value={draft.place}
            onChange={(text) => update((d) => ({ ...d, place: text }))}
            onChoose={choosePlace}
            onSubmit={() => startSearch()}
            shortcuts
          />
          <div ref={fieldsGrid} className="home-category-fields">
            {fields.map((tile) => (
              <CriterionTile key={`${mode}-${tile.id}`} tile={tile} onApply={update} />
            ))}
          </div>
          {/* Ordinateur : « Plus de critères », « Réduire » et la recherche sur une ligne, dans cet ordre (maquette 03) ;
              téléphone : les mêmes boutons, « Réduire » en dernier, comme l'app. */}
          {desktop ? (
            <div className="home-category-actions">
              {more}
              {reduce}
              {submit}
            </div>
          ) : (
            <>
              {more}
              {submit}
              {reduce}
            </>
          )}
        </div>
      )}
    </form>
  );
}

/** La recherche enregistrée consultée (ou créée) le plus récemment : celle que « Reprendre ma recherche » relance. */
function lastSavedSearch(items: SavedSearch[]): SavedSearch | null {
  const lastUse = (item: SavedSearch) => new Date(item.last_viewed_at ?? item.created_at).getTime();
  return items.reduce<SavedSearch | null>((best, item) => (best === null || lastUse(item) > lastUse(best) ? item : best), null);
}

/**
 * « Reprendre ma recherche » (HomeResumeSearchCard) : pavé bleu clair à l'icône d'historique, résumé de la recherche,
 * nombre de nouvelles annonces s'il y en a, chevron. La toucher relance la recherche, comme « Mes recherches ».
 */
function ResumeSearchCard({ item }: { item: SavedSearch }) {
  const [news, setNews] = useState(0);
  const key = `${item.id}:${item.last_viewed_at ?? ''}:${JSON.stringify(item.query)}`;
  useEffect(() => {
    let cancelled = false;
    setNews(0);
    countFor(item).then((count) => { if (!cancelled) setNews(count.news); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = resumeSummaryOf(item.query);
  const label = news > 0
    ? `Reprendre ma recherche : ${summary}, ${news === 1 ? '1 nouvelle annonce' : `${news} nouvelles annonces`}`
    : `Reprendre ma recherche : ${summary}`;
  async function resume() {
    await markViewed(item.id).catch(() => undefined);
    window.location.assign(runPath(item));
  }
  return (
    <button type="button" className="home-resume" onClick={() => void resume()} aria-label={label}>
      <span className="home-resume-icon" aria-hidden="true"><Icon name="history" /></span>
      <span className="home-resume-text">
        <span className="home-resume-title">Reprendre ma recherche</span>
        <span className="home-resume-summary">{summary}</span>
      </span>
      {news > 0 && <span className="home-resume-new" aria-hidden="true">+{news}</span>}
      <Icon name="chevronRight" className="icon home-resume-chevron" />
    </button>
  );
}

type Extras = { viewed: ListingRow[]; similar: Result[] };

/**
 * Sections sous la carte de recherche (HomeView.feedContent de l'app, ScreenLoadState) : les sections ; sans réseau et
 * sans rien à montrer, « Pas de connexion Internet » à leur place (les villes restent) ; pendant « Réessayer », la roue.
 */
type FeedStatus = 'content' | 'offline' | 'loading';

type PhoneHomeProps = CategoryCardProps & {
  drafts: Record<SearchMode, SearchDraft>;
  feed: HomeFeed | null;
  feedStatus: FeedStatus;
  onRetryFeed: () => void;
  extras: Extras;
};

function PhoneHome({ mode, draft, drafts, feed, feedStatus, onRetryFeed, extras, changeMode, update, choosePlace, startSearch, openFilters }: PhoneHomeProps) {
  const desktop = useDesktop();
  const session = useSession();
  const userId = session.status === 'signedIn' ? session.userId : null;
  const saved = useStore(savedSearchesStore);
  const notifications = useStore(notificationsStore);

  // « Reprendre ma recherche » : les recherches enregistrées du compte (aucune sans compte).
  useEffect(() => {
    if (session.status === 'loading') return;
    void loadSavedSearches();
  }, [session.status, userId]);

  // Cloche : les notifications non lues font le point rouge, à toutes les largeurs. Lues une fois, sans temps réel, et
  // relues au retour sur la page par « Précédent ».
  useEffect(() => {
    if (userId === null) return;
    void loadNotifications();
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) void loadNotifications(); };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [userId]);

  const unread = userId !== null && notifications.status === 'ready' ? unreadNotificationCount(notifications.items) : 0;
  const resume = saved.status === 'ready' && userId !== null ? lastSavedSearch(saved.items) : null;
  const sectionHref = searchHref(draft);
  const sections = feedStatus === 'content';
  const opportunities = sections ? feed?.opportunities ?? [] : [];
  const highlightsOf = (row: ListingRow) => highlightsFor(row, null);
  return (
    <div className="home-app">
      {/* Ordinateur : l'en-tête du site porte le logo et la cloche ; le haut de page (et son titre h1) les remplace. */}
      {desktop ? <HomeHero /> : <HomeTopBar unread={unread} />}
      <HomeCategoryCard mode={mode} draft={draft} changeMode={changeMode} update={update} choosePlace={choosePlace}
        startSearch={startSearch} openFilters={openFilters} />
      {resume && <ResumeSearchCard item={resume} />}

      <div className="home-app-sections" aria-busy={feed === null || feedStatus === 'loading'}>
        {feedStatus === 'offline' && <OfflineState onRetry={onRetryFeed} className="home-feed-state" />}
        {feedStatus === 'loading' && <div className="home-feed-state home-feed-loading"><span className="spinner" role="status" aria-label="Chargement" /></div>}
        {opportunities.length > 0 && (
          <section className="home-app-section is-first" aria-labelledby="opportunites">
            <AppSectionHeader id="opportunites" title="Opportunités du moment"
              href={searchHref(switchMode(draft, 'invest', drafts.invest))} icon="trend" tint="opportunities" />
            <ul className="home-app-carousel">
              {opportunities.map(({ row, highlights }) => (
                <li key={row.id}>
                  <HomeListingCard row={row} highlights={highlights} badge="yield" heart href={listingPath(row.id, 'invest')} className="opportunity-card" />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={`home-cities${opportunities.length > 0 ? '' : ' is-first'}`} aria-labelledby="villes">
          <AppSectionHeader id="villes" title="Explorer par ville" icon="map" tint="cities" />
          <ul className="home-app-carousel">
            {EXPLORED_CITIES.map((city) => (
              <li key={city}>
                {/* La ville dans la catégorie choisie, ses autres critères gardés : comme la ville saisie, puis « Rechercher ». */}
                <a className="home-city" href={searchHref({ ...draft, place: city, chosen: null, area: null })} aria-label={`Rechercher à ${city}`}>
                  <Icon name="pin" />
                  {city}
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* Toutes les rangées ont la carte des « Opportunités du moment » (HomeView.sections) : rien sur les biens vus,
            le rendement et le cœur sur ceux de la recherche, « Nouveau » et le cœur sur les nouvelles annonces, la baisse
            et l'ancien prix barré, sans cœur, sur les baisses de prix. */}
        {sections && extras.viewed.length > 0 && (
          <section className="home-app-section" aria-labelledby="consultes">
            <AppSectionHeader id="consultes" title="Vus récemment" href={sectionHref} icon="history" tint="viewed" />
            <ul className="home-app-carousel">
              {extras.viewed.map((row) => (
                <li key={row.id}>
                  <HomeListingCard row={row} highlights={highlightsOf(row)} badge="none" heart={false} href={listingPath(row.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {sections && extras.similar.length > 0 && (
          <section className="home-app-section" aria-labelledby="similaires">
            <AppSectionHeader id="similaires" title="Selon votre recherche" href={sectionHref} icon="search" tint="similar" />
            <ul className="home-app-carousel">
              {extras.similar.map(({ row, highlights }) => (
                <li key={row.id}>
                  <HomeListingCard row={row} highlights={highlights} badge="yield" heart href={listingPath(row.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {sections && feed && feed.newest.length > 0 && (
          <section className="home-app-section" aria-labelledby="nouveautes">
            <AppSectionHeader id="nouveautes" title="Nouvelles annonces" href={sectionHref}
              icon="sparkles" tint="newest" />
            <ul className="home-app-carousel">
              {feed.newest.map((row) => (
                <li key={row.id}>
                  <HomeListingCard row={row} highlights={highlightsOf(row)} badge="new" heart href={listingPath(row.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {sections && feed && feed.priceDrops.length > 0 && (
          <section className="home-app-section" aria-labelledby="baisses">
            <AppSectionHeader id="baisses" title="Baisses de prix" href={sectionHref}
              icon="trendingDown" tint="drops" />
            <ul className="home-app-carousel">
              {feed.priceDrops.map((row) => (
                <li key={row.id}>
                  <HomeListingCard row={row} highlights={highlightsOf(row)} badge="priceDrop" heart={false} href={listingPath(row.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {desktop && <HomeComputerBlocks hotel={sections ? feed?.hotel ?? null : null} />}
    </div>
  );
}

/** Attente avant de recharger « Biens similaires à vos recherches » après un changement de recherche (n° 61). */
const FEED_RELOAD_DELAY = 600;

/**
 * « Consultés récemment » et « Biens similaires à vos recherches » (HomeView.swift). Le projet du compte règle d'abord
 * la recherche de sa catégorie (AppRouter.applyProject).
 */
function useHomeExtras(mode: SearchMode, draft: SearchDraft, drafts: Record<SearchMode, SearchDraft>,
  applyProject: (mode: SearchMode, next: SearchDraft, untouched: SearchDraft) => void): Extras {
  const session = useSession();
  const userId = session.status === 'signedIn' ? session.userId : null;
  const [projectSettled, setProjectSettled] = useState(false);
  const [viewed, setViewed] = useState<ListingRow[]>([]);
  const [similar, setSimilar] = useState<Result[]>([]);
  const firstDrafts = useRef(drafts);
  const currentDraft = useRef(draft);
  currentDraft.current = draft;

  // Projet du compte : il règle la recherche de sa catégorie dès qu'il a des critères (AppRouter.applyProject).
  useEffect(() => {
    if (session.status === 'loading') return;
    if (userId === null) {
      setProjectSettled(true);
      return;
    }
    let cancelled = false;
    loadProjectSearch(userId)
      .then((project) => { if (!cancelled && project) applyProject(project.mode, project.draft, firstDrafts.current[project.mode]); })
      // Projet illisible : la recherche reste celle de la catégorie, comme sans projet.
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setProjectSettled(true); });
    return () => { cancelled = true; };
  }, [session.status, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  // « Biens similaires à vos recherches » : la recherche de la catégorie choisie, 10 biens (HomeView.loadFeed),
  // relancée quand la catégorie ou la recherche change (HomeFeedKey, n° 61). Après le premier chargement, elle attend
  // 0,6 s sans autre changement : un lieu tapé dans la carte de recherche ne la relance qu'une fois la saisie posée.
  const feedKey = `${mode}?${paramsFromDraft(draft).toString()}`;
  const didLoadFeed = useRef(false);
  useEffect(() => {
    if (!projectSettled) return;
    let cancelled = false;
    const current = currentDraft.current;
    const load = () => {
      didLoadFeed.current = true;
      search(current, (row) => highlightsFor(row, current.mode === 'invest' ? current.downPayment : null))
        .then((results) => { if (!cancelled) setSimilar(results.slice(0, SIMILAR_LIMIT)); })
        .catch(() => { if (!cancelled) setSimilar([]); });
    };
    const timer = didLoadFeed.current ? window.setTimeout(load, FEED_RELOAD_DELAY) : undefined;
    if (timer === undefined) load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [projectSettled, feedKey]);

  // « Consultés récemment » : fiches ouvertes dans cet onglet, relues au retour par « Précédent ».
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      loadViewedListings(recentlyViewedIds())
        .then((rows) => { if (!cancelled) setViewed(rows); })
        .catch(() => undefined);
    };
    load();
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) load(); };
    window.addEventListener('pageshow', onShow);
    return () => {
      cancelled = true;
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  return { viewed, similar };
}

export function HomePage() {
  useRailScroll();
  const [mode, setMode] = useState<SearchMode>('buy');
  const [drafts, setDrafts] = useState<Record<SearchMode, SearchDraft>>(
    () => Object.fromEntries(MODES.map((m) => [m, defaultDraft(m)])) as Record<SearchMode, SearchDraft>,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [feed, setFeed] = useState<HomeFeed | null>(null);
  // Coupure de connexion à la dernière lecture des sections (LoadFailure.offline(among:) de l'app), lecture en cours.
  const [feedOffline, setFeedOffline] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedAttempt, setFeedAttempt] = useState(0);
  const draft = drafts[mode];

  useEffect(() => {
    let cancelled = false;
    setFeedLoading(true);
    loadHomeFeed((row) => highlightsFor(row, null))
      .then((loaded) => {
        if (cancelled) return;
        setFeed(loaded);
        setFeedOffline(false);
      })
      // Sections en plus de la recherche : une autre erreur les laisse vides, l'accueil reste utilisable sans elles ;
      // une coupure de connexion le dit, comme l'app.
      .catch((error: unknown) => {
        if (cancelled) return;
        setFeed({ opportunities: [], newest: [], priceDrops: [], hotel: null });
        setFeedOffline(isOfflineFailure(error));
      })
      .finally(() => { if (!cancelled) setFeedLoading(false); });
    return () => { cancelled = true; };
  }, [feedAttempt]);

  // Le projet du compte règle la recherche de sa catégorie (AppRouter.applyProject), sauf si elle a déjà été
  // modifiée sur la page.
  const applyProject = (kind: SearchMode, next: SearchDraft, untouched: SearchDraft) =>
    setDrafts((all) => (all[kind] === untouched ? { ...all, [kind]: next } : all));
  const extras = useHomeExtras(mode, draft, drafts, applyProject);
  // ScreenLoadState.resolve de l'app : ce qui est déjà là reste ; sinon la coupure, ou la roue pendant « Réessayer ».
  const hasContent = feed !== null
    && feed.opportunities.length + feed.newest.length + feed.priceDrops.length + extras.viewed.length + extras.similar.length > 0;
  const feedStatus: FeedStatus = hasContent || !feedOffline ? 'content' : feedLoading ? 'loading' : 'offline';
  const retryFeed = () => setFeedAttempt((n) => n + 1);

  const update = (change: (current: SearchDraft) => SearchDraft) =>
    setDrafts((all) => ({ ...all, [mode]: change(all[mode]) }));

  function changeMode(next: SearchMode) {
    if (next === mode) return;
    // Chaque mode garde ses critères ; le lieu suit (voir switchMode).
    setDrafts((all) => ({ ...all, [next]: switchMode(all[mode], next, all[next]) }));
    setMode(next);
  }

  function choosePlace(place: PlaceSuggestion) {
    const chosen = chosenFromSuggestion(place);
    update((d) => ({ ...d, place: chosen.name, area: null, drawnZone: null, chosen }));
  }

  function startSearch(event?: FormEvent) {
    event?.preventDefault();
    window.location.assign(searchHref(draft));
  }

  const openFilters = () => setFiltersOpen(true);

  return (
    <Page section="home" wide>
      <PhoneHome mode={mode} draft={draft} drafts={drafts} feed={feed} feedStatus={feedStatus} onRetryFeed={retryFeed} extras={extras}
        changeMode={changeMode} update={update}
        choosePlace={choosePlace} startSearch={startSearch} openFilters={openFilters} />
      <FiltersDialog
        open={filtersOpen}
        draft={draft}
        remembered={drafts}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          // Depuis l'accueil, « Afficher N annonces » ouvre la liste des résultats de la catégorie.
          setFiltersOpen(false);
          window.location.assign(searchHref(next));
        }}
        onShowMap={(next) => {
          setFiltersOpen(false);
          window.location.assign(searchHref(next, true));
        }}
      />
    </Page>
  );
}
