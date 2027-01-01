import type { ReactNode } from 'react';
import { ArrowRight, Check, MessageCircle, Plus } from 'lucide-react';
import { site, type Locale } from '@/config/site';
import { auditTranslator } from '@/lib/audit-i18n';
import { reportCopy, type ReportCopy } from '@/lib/report-copy';
import { levelPoints } from '@/lib/audit-tools';
import { comparisonText, marketConfidence } from '@/lib/listing-market';
import { currentRevenue, fixStage, launchPrice, prudentBasis, needsLaunchPrice, priceSteps, projectedScore, REVIEW_LIMIT, startPricing, totalMadGain, type ListingAudit } from '@/lib/listing-audit';
import { demandSignal } from '@/lib/listing-signals';
import { OPEN_MONTHS } from '@/config/casablanca-market';
import { numberLocale } from '@/lib/number-locale';
import { fromCurrentPrice, priceLabsIntro, priceLabsSettings } from '@/lib/pricelabs';
import { moroccoDay, priceStages } from '@/lib/price-calendar';
import { CopyButton } from './copy-button';
import { PricePlan } from './price-plan';
import { DoneCheck, Tabs } from './report-controls';
import styles from './report.module.css';

// Rapport complet de l'audit d'annonce, dans la langue du propriétaire, aux couleurs de COOHOSTY.
// Le même composant sert à la page du propriétaire, au PDF et à l'admin. Il relit aussi les anciens audits enregistrés.
const hundred = (value: number) => Math.round(value / 100) * 100;
const RING = 2 * Math.PI * 96;
const stages = ['today', 'week', 'month', 'steps'] as const;

type Criterion = ListingAudit['criteria'][number];
const share = (item: Criterion) => item.level === 'unknown' ? 0 : levelPoints(item.level, item.measured);

/** Met en avant les passages entre crochets, à compléter par le propriétaire. */
function Highlighted({ text }: { text: string }) {
  return <>{text.split(/(\[[^\]]+\])/).map((part, index) => part.startsWith('[') && part.endsWith(']') ? <mark key={index}>{part}</mark> : part)}</>;
}
function Heading({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return <div className={styles.head}><div><small>{label}</small><h3>{title}</h3></div>{children}</div>;
}
function Bars({ rows, number }: { number: (value: number) => string; rows: { label: string; hint?: string; value: number; main?: boolean }[] }) {
  const max = Math.max(...rows.map(row => row.value), 1);
  return <ul className={styles.bars}>{rows.map(row => <li key={row.label} data-main={row.main || undefined}>
    <span className={styles.barLabel}><strong>{row.label}</strong>{row.hint && <small>{row.hint}</small>}</span>
    <span className={styles.barTrack}><i style={{ width: `${Math.max(2, row.value / max * 100)}%` }}/></span>
    <b>{number(hundred(row.value))}</b>
  </li>)}</ul>;
}

function Prices({ c, money, values }: { c: ReportCopy; money: (value: number) => string; values: { base: number; min: number; weekend: number; max: number } }) {
  return <dl className={styles.numbers}>{([[c.base, values.base], [c.min, values.min], [c.weekend, values.weekend], [c.high, values.max]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{money(value)}</dd></div>)}</dl>;
}

export function ListingAuditReport({ audit, order, actions, locale = 'fr', now }: { audit: ListingAudit; order: string; actions?: ReactNode; locale?: Locale; now?: Date }) {
  const { listing, market, ai } = audit;
  const c = reportCopy(locale), tr = auditTranslator(audit, locale);
  const number = (value: number) => Math.round(value).toLocaleString(numberLocale(locale));
  const pts = (value: number) => value.toLocaleString(numberLocale(locale), { maximumFractionDigits: 1 });
  const money = (value: number) => c.money(number(value));
  const label = (id: string, fallback: string) => c.criteria[id] ?? fallback;
  const key = `a${Date.parse(audit.createdAt) || 0}`;
  const casablanca = market.city === 'Casablanca';
  const yearRound = ai.titles.filter(title => !title.season || title.season === 'annee');
  const french = yearRound.filter(title => title.lang === 'fr');
  const best = french[0] ?? yearRound[0];
  const otherTitles = [
    ...french.slice(1).map(title => ({ ...title, tag: c.french })), ...yearRound.filter(title => title.lang === 'en' && title !== best).map(title => ({ ...title, tag: c.english })),
    ...ai.titles.filter(title => title.season === 'ete').map(title => ({ ...title, tag: c.summer })), ...ai.titles.filter(title => title.season === 'hiver').map(title => ({ ...title, tag: c.winter })),
  ];
  const rated = audit.criteria.filter(item => item.level !== 'unknown');
  const unknown = audit.criteria.filter(item => item.level === 'unknown');
  const steps = market.pricing ? priceSteps(listing.nightlyPrice, market.pricing.base) : null;
  const launching = needsLaunchPrice(listing.reviews);
  const launch = market.pricing ? launchPrice(market.pricing.launch, listing.nightlyPrice) : null;
  const start = market.pricing ? startPricing(market.pricing, listing.nightlyPrice, listing.reviews) : null;
  const airbnb = listing.platform === 'Airbnb';
  const cleaning = audit.criteria.find(item => item.urgent);
  const totalGain = totalMadGain(audit.fixes);
  const current = currentRevenue(listing);
  const demand = demandSignal(listing.bookedNights);
  const place = `${listing.city}${listing.areaName ? `, ${listing.areaName}` : ''}`;
  const size = c.size(listing.bedrooms);
  const verdict = audit.score === null ? c.verdicts.none : c.verdicts[audit.score >= 80 ? 'good' : audit.score >= 60 ? 'fair' : 'poor'];

  const groups = stages.map(id => ({ id, title: c.stages[id][0], hint: id === 'steps' ? c.stepsHint((steps?.length ?? 1) * 2) : c.stages[id][1], fixes: audit.fixes.filter(fix => fixStage(audit, fix.id) === id) })).filter(group => group.fixes.length);
  const reached = groups.map((_, index) => projectedScore(audit, groups.slice(0, index + 1).flatMap(group => group.fixes.map(fix => fix.id))));

  const prudent = prudentBasis(market.scenarios);
  const revenue = market.scenarios ? [
    ...(current !== null ? [{ label: c.you, hint: c.youHint(listing.bookedNights!), value: current, main: true }] : []),
    { label: c.low, hint: market.rates ? prudent === 'published' ? c.areaAverage : prudent ? c.occupancyOpen(pts(market.rates.low), OPEN_MONTHS) : c.occupancy(pts(market.rates.low)) : undefined, value: market.scenarios.low },
    { label: c.mid, hint: market.rates ? prudent ? c.occupancyFull(pts(market.rates.typical)) : c.occupancy(pts(market.rates.typical)) : undefined, value: market.scenarios.mid },
    ...(market.top ? [{ label: c.top, hint: market.top.occupancy ? c.occupancyTop(market.top.occupancy) : c.cityListings, value: market.top.revenue }]
      : market.scenarios.high > market.scenarios.mid ? [{ label: c.upper, value: market.scenarios.high }] : []),
  ] : [];
  const gap = current !== null && market.scenarios ? market.scenarios.mid - current : null;
  const year = casablanca && market.pricing && market.months ? market.pricing.months.map((month, index) => ({ month: c.months[index], price: month.price, revenue: market.months![index].revenue })) : null;
  const yearMax = year ? Math.max(...year.map(month => month.revenue)) : 1;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(c.whatsapp(order, String(audit.score ?? '—')))}`;

  const nav = ['plan', 'note', ...(best ? ['titre'] : []), 'texte', 'photos', ...(market.pricing || ai.pricingAdvice ? ['prix'] : []), ...(revenue.length ? ['revenus'] : [])];

  return <article className={styles.report} lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
    <header className={styles.hero}>
      <div className={styles.heroTop}><strong>COOHOSTY SCORE</strong><span>{c.order} <bdi>{order}</bdi> · {new Date(audit.createdAt).toLocaleDateString('fr-FR')}</span></div>
      <div className={styles.heroMain}>
        <div className={styles.ring}>
          <svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="96"/><circle cx="110" cy="110" r="96" className={styles.ringValueLine} strokeDasharray={`${(RING * (audit.score ?? 0) / 100).toFixed(1)} ${RING.toFixed(1)}`}/></svg>
          <div><strong>{audit.score ?? '—'}</strong><span>{c.outOf}</span></div>
        </div>
        <div className={styles.heroText}>
          <p className={styles.verdict}>{verdict}</p>
          <h2 dir="auto">{listing.title}</h2>
          <p className={styles.heroMeta}>{c.types[listing.type] ?? listing.type} · {size} · {place} · {listing.platform}</p>
          <p className={styles.summary}>{tr(ai.summary)}</p>
          {audit.reviewLimit && <p className={styles.summary}>{c.capped(REVIEW_LIMIT)}</p>}
        </div>
      </div>
      <dl className={styles.kpis}>
        {totalGain && totalGain.high > 0 && <div data-accent><dt>{c.potential}</dt><dd>{c.range(number(totalGain.low), number(totalGain.high))}</dd><dd>{current !== null ? c.potentialOwn : c.potentialMarket}</dd></div>}
        {current !== null ? <div><dt>{c.last30}</dt><dd>{money(current)}</dd><dd>{c.nights(listing.bookedNights!)}</dd></div>
          : market.scenarios && <div><dt>{c.reference}</dt><dd>{money(hundred(market.scenarios.mid))}</dd><dd>{prudent ? c.referenceOpen : c.referenceHint}</dd></div>}
        {market.pricing && <div><dt>{c.nightPrice}</dt><dd>{listing.nightlyPrice !== null && <>{number(listing.nightlyPrice)} <ArrowRight size={17} aria-label={c.then} className={styles.arrow}/> </>}{money(market.pricing.base)}</dd><dd>{market.pricing.cut ? c.ratedRef : listing.nightlyPrice !== null ? c.nowThen : c.marketRef}</dd></div>}
        <div><dt>{c.rated}</dt><dd>{c.ratedValue(rated.length, audit.criteria.length)}</dd><dd>{audit.photosChecked ? c.photosSeen(audit.photosChecked) : rated.length < audit.criteria.length ? c.provisional : c.complete}</dd></div>
      </dl>
      <div className={styles.heroActions}>{actions}<a className={styles.ghost} href={listing.url} target="_blank" rel="noopener noreferrer">{c.viewListing}</a></div>
    </header>

    <nav className={styles.nav} aria-label={c.navLabel}>{nav.map(id => <a key={id} href={`#${key}-${id}`}>{c.nav[id]}</a>)}</nav>

    <section className={styles.wrap} id={`${key}-plan`}>
      <Heading label={c.planLabel} title={audit.fixes.length ? c.planTitle : c.planReady}/>
      {cleaning && <div className={styles.urgent}><strong>{c.cleaningTitle}</strong><p dir="auto">{tr(cleaning.observation)}</p><p>{c.cleaningText}</p></div>}
      {groups.map((group, index) => <div className={styles.stage} key={group.id}>
        <div className={styles.stageTop}><div><h4>{group.title}</h4><span>{group.hint}</span></div>
          {reached[index] !== null && <p className={styles.jump}><span>{index ? reached[index - 1] : audit.score}</span><ArrowRight size={15} aria-label={c.then} className={styles.arrow}/><strong>{reached[index]}</strong><small>/100</small></p>}</div>
        <ol className={styles.fixes}>{group.fixes.map(fix => <li className={styles.fix} key={fix.id}>
          <DoneCheck storageKey={`coohosty-${order}-${key}-${fix.id}`} label={`${c.done} ${label(fix.id, fix.label)}`}/>
          <div><strong>{label(fix.id, fix.label)}</strong><p dir="auto">{tr(fix.fix)}</p></div>
          <span className={styles.gain}><b><bdi>+{pts(fix.gain)}</bdi> {c.points}</b>{fix.mad && fix.mad.high > 0 && <small>{c.upTo(money(fix.mad.high))}</small>}</span>
        </li>)}</ol>
      </div>)}
      {totalGain && totalGain.high > 0 && <p className={styles.note}>{market.top ? current !== null ? c.gainOwn : c.gainMarket : c.gainPlain}</p>}
      {ai.strengths.length > 0 && <div className={styles.strengths}><strong>{c.keep}</strong><ul>{ai.strengths.map(item => <li key={item}><Check size={15} aria-hidden="true"/>{tr(item)}</li>)}</ul></div>}
    </section>

    <section className={styles.wrap} id={`${key}-note`}>
      <Heading label={c.noteLabel} title={c.noteTitle(audit.criteria.length)}/>
      <ul className={styles.criteria}>{[...rated].sort((a, b) => share(a) - share(b) || b.points - a.points).map(item => <li key={item.id}>
        <div className={styles.criterionTop}><strong>{label(item.id, item.label)}</strong><span className={`${styles.level} ${styles[item.level]}`}>{c.levels[item.level]}</span><b>{pts(Math.round(item.points * share(item) * 10) / 10)}<small>/{item.points}</small></b></div>
        <span className={styles.track} aria-hidden="true"><i className={styles[`fill_${item.level}`]} style={{ width: `${Math.max(3, share(item) * 100)}%` }}/></span>
        <p dir="auto">{tr(item.observation) || '—'}</p>
      </li>)}</ul>
      {unknown.length > 0 && <p className={styles.missing}><strong>{c.notSeen}</strong> {unknown.map(item => label(item.id, item.label).toLowerCase()).join(locale === 'ar' ? '، ' : ', ')}. {c.notSeenHint}</p>}
    </section>

    {best && <section className={styles.wrap} id={`${key}-titre`}>
      <Heading label={c.titleLabel} title={c.titleTitle}/>
      <div className={styles.beforeAfter}>
        <div><small>{c.before} · <bdi>{listing.title.length} / 50</bdi></small><p dir="auto">{listing.title}</p></div>
        <div data-after><small>{c.after} · <bdi>{best.text.length} / 50</bdi></small><p dir="auto">{best.text}</p><CopyButton text={best.text} label={c.copy} done={c.copied}/></div>
      </div>
      {otherTitles.length > 0 && <ul className={styles.titles}>{otherTitles.map(title => <li key={title.text}><span>{title.tag}</span><p dir="auto">{title.text}<small>{title.text.length} / 50</small></p><CopyButton text={title.text} label={c.copy} done={c.copied} className={styles.copyLight}/></li>)}</ul>}
    </section>}

    <section className={styles.wrap} id={`${key}-texte`}>
      <Heading label={c.textLabel} title={c.textTitle}/>
      {c.textNote && <p className={styles.note}>{c.textNote}</p>}
      <Tabs name={c.textTabs} items={[{ id: `${key}-fr`, lang: 'fr', label: c.french, text: ai.descriptionFr }, { id: `${key}-en`, lang: 'en', label: c.english, text: ai.descriptionEn }].map(({ id, lang, label, text }) => ({
        id, label, content: <div className={styles.desc}><p lang={lang} dir="ltr"><Highlighted text={text}/></p><div><CopyButton text={text} label={c.copyText} done={c.copied}/><small>{c.characters(text.length)}</small></div></div>,
      }))}/>
      {/\[[^\]]+\]/.test(ai.descriptionFr + ai.descriptionEn) && <p className={styles.alert}>{c.confirm}</p>}
    </section>

    <section className={styles.wrap} id={`${key}-photos`}>
      <Heading label={c.photosLabel} title={c.photosTitle}/>
      <div className={styles.columns}>
        <ol className={styles.shots}>{ai.photoPlan.map((item, index) => <li key={item}><span>{index + 1}</span><p dir="auto">{tr(item).replace(/^\s*\d+\s*[.)-]\s*/, '')}{index === 0 && <small>{c.coverTag}</small>}</p></li>)}</ol>
        {ai.amenitiesToAdd.length > 0 && <div className={styles.side}><h4>{c.toTick}</h4><ul>{ai.amenitiesToAdd.map(item => <li key={item}><Plus size={15} aria-hidden="true"/>{tr(item)}</li>)}</ul></div>}
      </div>
    </section>

    {(market.pricing || ai.pricingAdvice) && <section className={styles.wrap} id={`${key}-prix`}>
      <div className={styles.price}>
        <Heading label={c.priceLabel} title={launching && launch?.keepCurrent ? c.priceKeep : c.priceTitle}/>
        <p dir="auto">{tr(ai.pricingAdvice)}</p>
        {demand && <p className={styles.demand}><strong>{c.filled(demand.occupancy)}</strong> {tr(demand.advice)}</p>}
        {market.pricing && <>
          {market.pricing.cut && market.pricing.reference && listing.rating !== null ? <p className={styles.demand}>{c.ratingCut(pts(listing.rating), market.pricing.cut, money(market.pricing.reference))}</p>
            : market.pricing.kept && listing.rating !== null ? <p className={styles.demand}>{c.ratingKept(pts(listing.rating), money(market.pricing.base))}</p> : null}
          {steps && listing.nightlyPrice !== null && <>
            <ol className={styles.steps}>{[listing.nightlyPrice, ...steps].map((price, index) => <li key={index}><span>{index ? c.step(index) : launching ? c.until5 : c.today}</span><strong>{money(price)}</strong></li>)}</ol>
            <p className={styles.small}>{c.stepNote}</p></>}
          {launching && launch && !launch.keepCurrent && <p>{c.launch} <strong>{money(launch.price)}</strong>.</p>}
          {start && start.kind === 'steps' && <h4 className={styles.sub}>{c.setNow}</h4>}
          <Prices c={c} money={money} values={start ?? market.pricing}/>
          <p className={styles.small}>{c.guestPrices}</p>
          {start && start.kind === 'steps' && <>
            <p className={styles.small}>{c.startWarning(money(start.min))}</p>
            <p>{c.target} : <strong>{money(market.pricing.base)}</strong>.</p></>}
        </>}
        {market.comparison && <p className={styles.small}><strong>{c.confidence[marketConfidence(market.comparison)]}.</strong> {tr(comparisonText(market.comparison))}</p>}
      </div>
      {market.pricing && <details className={styles.more}><summary>{c.priceLabs}</summary>
        <p className={styles.intro}>{priceLabsIntro(listing.bookedNights, locale)}</p>
        <dl className={styles.settings}>{priceLabsSettings({ pricing: market.pricing, city: market.city, start, bookedNights: listing.bookedNights, airbnb, locale }).map(row => <div key={row.setting}><dt>{row.setting}</dt><dd>
          {row.fees ? <ul className={styles.fees}>{([[c.pl.guest, row.fees.guest], [c.pl.enter, row.fees.enter], [c.pl.enterSplit, row.fees.enterSplit], [c.pl.receive, row.fees.receive]] as const).map(([name, value], index) => value === null ? null : <li key={name} data-main={index === 1 || undefined}><small>{name}</small><b>{money(value)}</b></li>)}</ul> : <strong>{row.value}</strong>}
          <span>{row.why}</span></dd></div>)}</dl>
        {airbnb && <p className={styles.note}>{fromCurrentPrice(market.pricing, start) ? c.pl.feesCurrent : c.pl.fees}</p>}
        <p className={styles.note}>{c.priceLabsNote}</p>
      </details>}
    </section>}

    {market.pricing && <section className={styles.wrap} id={`${key}-nuits`}>
      <PricePlan locale={locale} today={moroccoDay(now ?? new Date(audit.createdAt))} casablanca={casablanca} areaId={audit.settings?.areaId ?? ''} bookedNights={listing.bookedNights ?? null}
        stages={priceStages(market.pricing, start, steps, listing.nightlyPrice)} advised={{ base: market.pricing.base, min: market.pricing.min }} fromCurrent={Boolean(start && start.kind === 'steps')}
        monthFactor={casablanca ? market.pricing.months.map(month => month.price / (market.pricing!.reference ?? market.pricing!.base)) : null}
        usualNights={market.rates ? Math.round(market.rates.typical * 0.3) : null}/>
    </section>}

    {revenue.length > 0 && <section className={styles.wrap} id={`${key}-revenus`}>
      <Heading label={c.incomeLabel} title={c.incomeTitle}><span className={styles.unit}>{c.perMonth}</span></Heading>
      <Bars rows={revenue} number={number}/>
      {gap !== null && <p className={styles.demand}>{gap > 0 ? <><strong>{c.gap(money(hundred(gap)))}</strong> {c.gapText}</> : <><strong>{c.above}</strong> {c.aboveText}</>}</p>}
      {year && <><h4 className={styles.sub}>{c.monthly}</h4>
        {market.pricing?.cut ? <p className={styles.note}>{c.monthlyCut(market.pricing.cut)}</p> : null}
        <ol className={styles.year}>
          <li aria-hidden="true"><span>{c.month}</span><span/><span>{c.nightPrice}</span><span>{c.income}</span></li>
          {year.map(month => <li key={month.month}><span>{month.month}</span><span className={styles.barTrack}><i style={{ width: `${month.revenue / yearMax * 100}%` }}/></span><span>{money(month.price)}</span><b>{money(hundred(month.revenue))}</b></li>)}
        </ol></>}
      <details className={styles.more}><summary>{c.sources}</summary>
        <p className={styles.note}>{c.gross} {tr(market.scenarios!.method)}</p>
        {year && market.top && <p className={styles.note}>{c.seasonsNote}</p>}
      </details>
    </section>}

    {(ai.visibilityActions.length > 0 || Boolean(ai.seasonalPlan?.length)) && <section className={styles.wrap}>
      <Heading label={c.nextLabel} title={c.nextTitle}/>
      <div className={styles.columns}>
        {Boolean(ai.seasonalPlan?.length) && <div><h4 className={styles.sub}>{c.bySeason}</h4><ul className={styles.list}>{ai.seasonalPlan!.map(item => <li key={item} dir="auto">{tr(item)}</li>)}</ul></div>}
        {ai.visibilityActions.length > 0 && <div><h4 className={styles.sub}>{c.inResults}</h4><ul className={styles.list}>{ai.visibilityActions.map(item => <li key={item} dir="auto">{tr(item)}</li>)}</ul><p className={styles.note}>{c.noFirstPage}</p></div>}
      </div>
    </section>}

    <section className={styles.wrap}>
      <div className={styles.next}>
        <div><h3>{c.serviceTitle}</h3>
          <p>{c.serviceText}</p></div>
        <a href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true"/>{c.serviceButton}</a>
      </div>
      <p className={styles.note}>{c.footer}</p>
    </section>
  </article>;
}
