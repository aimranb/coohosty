'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, CircleCheck, LoaderCircle } from 'lucide-react';
import type { AuditStage } from '@/lib/listing-progress';
import ui from './audit-landing.module.css';

export const choices = {
  instantBook: ['yes', 'no'], selfCheckin: ['yes', 'no'],
  calendarMonths: ['1', '3', '6', '12'], minNights: ['1', '2', '3'], cancellation: ['flexible', 'moderate', 'strict'],
} as const;
export type ChoiceName = keyof typeof choices;
export type AnswerName = ChoiceName | 'nightlyPrice' | 'bookedNights';
export type Answers = Partial<Record<AnswerName, string>>;

/** Questions encore utiles : ce que le site a déjà lu ou reçu n'est pas redemandé. */
export function waitingQuestions(known: { arrival: boolean; nightlyPrice: string; bookedNights: string; priced: boolean }): AnswerName[] {
  return ['instantBook', ...(known.arrival ? [] : ['selfCheckin' as const]), 'minNights', 'calendarMonths', 'cancellation',
    ...(known.nightlyPrice || !known.priced ? [] : ['nightlyPrice' as const]), ...(known.bookedNights || !known.priced ? [] : ['bookedNights' as const])];
}
export function useChoiceLabel() {
  const t = useTranslations('listingAudit');
  return (name: ChoiceName, value: string) => name === 'instantBook' || name === 'selfCheckin' ? t(`flow.${value}`) : t(`fields.${name}_${value}`);
}

/**
 * Une question à la fois pendant l'analyse. Les réponses entrent dans la note avant son affichage : le propriétaire voit une seule note.
 * Si l'analyse finit avant lui, il peut voir sa note tout de suite, sans finir.
 */
export function WaitingQuestions({ questions, stage, ready, busy, onDone }: { questions: AnswerName[]; stage: AuditStage; ready: boolean; busy: boolean; onDone: (answers: Answers, seen: AnswerName[]) => void }) {
  const t = useTranslations('listingAudit'), label = useTranslations('listingAudit.landing');
  const choiceLabel = useChoiceLabel();
  const [index, setIndex] = useState(0), [answers, setAnswers] = useState<Answers>({}), [draft, setDraft] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (index) title.current?.focus({ preventScroll: true }); }, [index]);
  const name = questions[index];
  const progress = { reading: 12, photos: 28, analysis: 62, report: 88 }[stage];
  if (!name) return null;
  const isNumber = name === 'nightlyPrice' || name === 'bookedNights';
  const valid = /^\d{1,6}$/.test(draft) && (name === 'bookedNights' ? Number(draft) <= 30 : Number(draft) >= 1 && Number(draft) <= 100000);
  const answer = (value: string) => {
    const next = { ...answers, [name]: value || undefined };
    setAnswers(next); setDraft('');
    if (index + 1 < questions.length) setIndex(index + 1); else { setIndex(index + 1); onDone(next, questions); }
  };
  const back = () => { const previous = questions[index - 1]; setDraft(previous === 'nightlyPrice' || previous === 'bookedNights' ? answers[previous] ?? '' : ''); setIndex(index - 1); };
  return <section className={ui.waiting}>
    <div className={ui.waitingState} role="status">{ready ? <CircleCheck size={20} aria-hidden="true"/> : <LoaderCircle size={20} className="spinner" aria-hidden="true"/>}
      <span>{ready ? t('flow.waitReady') : `${label('processing')} · ${label(stage === 'report' ? 'report' : stage)}`}</span></div>
    <div className={ui.waitingBar} aria-hidden="true"><i style={{ width: `${ready ? 100 : progress}%` }}/></div>
    <p className={ui.waitingCount}>{t('flow.waitCount', { index: index + 1, total: questions.length })}</p>
    <h2 tabIndex={-1} ref={title}>{isNumber ? t(`fields.${name}`) : t(`flow.ask_${name}`)}</h2>
    {isNumber
      // Pas de <form> ici : ces questions sont déjà dans le formulaire de l'analyse.
      ? <div>
          <input onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (valid) answer(draft); } }} type="text" inputMode="numeric" autoComplete="off" aria-label={t(`fields.${name}`)} value={draft} onChange={event => setDraft(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}/>
          <button type="button" className={ui.primary} disabled={!valid} onClick={() => answer(draft)}>{t('flow.waitNext')}<ArrowRight size={18}/></button>
        </div>
      : <div className={ui.waitingChoices}>{choices[name].map(value => <button type="button" key={value} data-chosen={answers[name] === value || undefined} onClick={() => answer(value)}>{choiceLabel(name, value)}</button>)}</div>}
    <div className={ui.waitingFoot}>
      {index > 0 ? <button type="button" onClick={back}><ArrowLeft size={16}/>{t('flow.waitBack')}</button> : <span/>}
      <button type="button" onClick={() => answer('')}>{t('fields.notSure')}</button>
    </div>
    {ready && <button type="button" className={ui.waitingSkip} disabled={busy} onClick={() => onDone(answers, questions.slice(0, index))}>{t('flow.waitSkip')}</button>}
    <p className={ui.waitingWhy}>{t('flow.waitWhy')}</p>
  </section>;
}
