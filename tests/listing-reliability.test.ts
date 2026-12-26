import { randomUUID } from 'node:crypto';
import { expect, it, describe } from 'vitest';
import { db } from '@/lib/db';
import { listingCriteria } from '@/lib/audit-tools';
import { buildAudit, listingAuditSchema, marketContext, quickAnswersSchema, splitComments, requestComments, type ModelOutput } from '@/lib/listing-audit';
import { commonScores, followUpDate, originalProperty } from '@/lib/listing-follow-up';
import { gallerySample, parseListingPage } from '@/server/listing-reader';
import { evidenceKey, observedGrades, stableOutput } from '@/server/listing-evaluation';
import { accessKey, eligibleAudit, saveAudit, saveContact, saveFollowUp, saveQuickAnswers, storeListingAudit } from '@/server/listing-audit-service';

const data = listingAuditSchema.parse({
  listingUrl: 'https://www.airbnb.fr/rooms/12345678', city: 'Casablanca', areaId: 'gauthier', type: 'apartment',
  bedrooms: 1, fullName: 'Test interne', phone: '00000000', consent: true, honeypot:'', locale: 'fr', submissionKey: randomUUID(),
});
const output: ModelOutput = {
  summary: '', strengths: [], titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [],
  pricingAdvice: '', visibilityActions: [],
  criteria: listingCriteria.map(({id}) => ({id, level: 'ok', fix: '', observation: ''})),
};
const snapshot = parseListingPage('<script id="data-deferred-state-0">{"pdpPresentation":{"title":{"content":{"localizedString":"Gauthier"}}}}</script>')!;
const gallery = [{ mediaType: 'image/jpeg' as const, data: 'test', number: 1 }];
const paid = {action: 'Paiement reçu · 490 MAD', createdAt: new Date('2026-01-01T12:00:00Z')};

it('uses market occupancy and the same reference with or without an inflated price', () => {
  const base = marketContext(data);
  expect(base.comparison).toMatchObject({ name: 'Gauthier', count: 20, base: 570, low: 510, high: 650, photos: 19 });
  expect(base.rates).toEqual({low:35, typical:47, high:47});
  expect(marketContext({...data, nightlyPrice: 850}).scenarios).toEqual(base.scenarios);
  expect(marketContext({...data, type:'villa'}).scenarios).toBeNull();
  expect(marketContext({...data, type:'riad'}).pricing).toBeNull();
  expect(marketContext({...data, bedrooms: 5}).scenarios).toBeNull();
  expect(marketContext({...data, bedrooms:2}).comparison).toMatchObject({adjusted:true,base:780,sizeRate:37});
  expect(listingAuditSchema.safeParse({...data, nightlyPrice:0}).success).toBe(false);
});
it('uses measured evidence, leaves missing settings unknown and never guesses the cover', () => {
  const seen = {...snapshot,photos:14,rating:4.94,reviews:16,categories:[{label:'Arrivée',value:4.61}], amenities:['Arrivée autonome']};
  const facts = observedGrades(data,seen,[]);
  expect(['photos','cover','reviews','selfcheckin','instant','price','calendar','cancellation'].map(k=>facts.get(k)?.level))
    .toEqual(['ko','unknown','mid','ok','unknown','unknown','unknown','unknown']);
  const full = observedGrades({...data,nightlyPrice:1000,instantBook:'no',cancellation:'flexible',minNights:'2',calendarMonths:'6'},seen,gallery);
  expect(['price','instant','cancellation','calendar'].map(k=>full.get(k)?.level)).toEqual(['ko','ko','ok','ok']);
  const larger = (nightlyPrice: number) => observedGrades({...data,bedrooms:2,nightlyPrice},seen,gallery).get('price');
  expect(larger(770)).toMatchObject({level:'ok'});
  expect(larger(2000)).toMatchObject({level:'mid'});
  expect(larger(2000)?.observation).toContain('Repère indicatif');
});
it('accepts a launch price for a new listing, but not a price far below the area', () => {
  const at = (nightlyPrice: number, reviews: number) => observedGrades({...data,nightlyPrice,reviews},null,[]).get('price')?.level;
  expect(at(450,0)).toBe('ok');
  expect(at(450,30)).toBe('mid');
  expect(at(300,0)).toBe('ko');
});
it('treats a new listing without reviews as a start, not a failure', () => {
  const fresh = observedGrades(data, {...snapshot, reviews: 0, rating: null, newListing: true}, gallery).get('reviews');
  expect(fresh).toMatchObject({level: 'mid', observation: 'Nouvelle annonce, encore sans avis.'});
  expect(fresh?.fix).toContain('3 à 5 premiers avis');
  expect(observedGrades(data, {...snapshot, reviews: 0, rating: null, newListing: false}, gallery).get('reviews')?.level).toBe('ko');
  expect(observedGrades(data, {...snapshot, reviews: 0, rating: null, newListing: true, highlights: ['Fait partie des 10 % les moins appréciés']}, gallery).get('reviews')?.level).toBe('ko');
});
it('keeps the new-listing advice in the final report', async () => {
  const fresh = {...snapshot, reviews: 0, rating: null, newListing: true};
  const graded = await stableOutput(data, fresh, gallery, {...output, criteria: output.criteria.map(c => c.id === 'reviews' ? {...c, level: 'ko' as const, fix: 'Autre conseil'} : c)});
  expect(graded.criteria.find(c => c.id === 'reviews')).toMatchObject({level: 'mid', observation: 'Nouvelle annonce, encore sans avis.'});
  expect(graded.criteria.find(c => c.id === 'reviews')?.fix).toContain('3 à 5 premiers avis');
});
it('samples a late room, preserves the cover and ignores duplicate URLs', () => {
  const images = Array.from({length:80},(_,i)=>({url:'image-'+i,room:i===73?'Kitchen':'Bedroom'}));
  images[2].url = 'image-0?width=500';
  const indices = gallerySample(images);
  expect(indices).toHaveLength(10);
  expect(indices[0]).toBe(0);
  expect(indices).toContain(73);
  expect(indices).not.toContain(2);
});
it('keeps private contact data out of the grade key and notices changed photos', () => {
  const key = evidenceKey(data,snapshot,gallery);
  expect(evidenceKey({...data,fullName:'Autre',phone:'11111111',submissionKey:randomUUID()},snapshot,gallery)).toBe(key);
  expect(evidenceKey(data,snapshot,[{...gallery[0],data:'changed'}])).not.toBe(key);
});
it('compares the same criteria and opens 30 days after payment', () => {
  expect(followUpDate([])).toBeNull();
  expect(followUpDate([paid])?.toISOString()).toBe('2026-01-31T12:00:00.000Z');
  const first = buildAudit(data,output,'test');
  const after = buildAudit({...data,instantBook:'no'}, {...output,criteria:output.criteria.filter(c=>c.id!=='title')}, 'test');
  expect(commonScores(first,after)).toEqual({count:11,before:100,after:91});
  expect(originalProperty(first)).toMatchObject({bedrooms:'1',areaId:'gauthier',listingUrl:data.listingUrl});
});

describe.skipIf(process.env.RUN_DATABASE_TESTS !== '1')('real PostgreSQL follow-up and grades', () => {
  it('keeps the first assessment across model changes and concurrent requests',async()=>{
    const sample = {...data,title:randomUUID()};
    const key = evidenceKey(sample,snapshot,gallery);
    try {
      const variant: ModelOutput = {...output, criteria: output.criteria.map(c=>({...c,level:'mid'}))};
      const [a,b] = await Promise.all([output,variant].map(v=>stableOutput(sample,snapshot,gallery,v)));
      expect(a.criteria.map(c=>c.level)).toEqual(b.criteria.map(c=>c.level));
      expect(buildAudit(sample,a,'test').score).toBe(buildAudit(sample,b,'test').score);
    } finally {await db.listingGrade.deleteMany({where:{fingerprint:key}});}
  });
  it('preserves the original and accepts just one paid, eligible follow-up',async()=>{
    const first = buildAudit(data,output,'test');
    const comments = requestComments(data,{type:'Type',bedrooms:'Bedrooms',city:'City',address:'Address'},first);
    const user = await db.user.create({data:{email:randomUUID()+'@example.invalid',passwordHash:'not-a-login'}});
    const {id} = await db.auditRequest.create({data:{submissionKey:randomUUID(),payloadHash:'test',fullName:data.fullName,phone:data.phone,email:'',country:'Morocco',plan:'AUDIT',locale:'fr',source:'listing-audit',authorization:'unknown',objective:'listing-audit',availability:'unspecified',comments,consent:true}});
    try {
      const key = accessKey(id);
      expect(await eligibleAudit(id,key)).toBeNull();
      const payment = await db.activityLog.create({data:{requestId:id,userId:user.id,action:paid.action}});
      expect(await eligibleAudit(id,key)).toBeNull();
      await db.activityLog.update({where:{id:payment.id},data:{createdAt:new Date(Date.now()-31*86400000)}});
      expect(await eligibleAudit(id,'')).toBeNull();
      const parent = (await eligibleAudit(id,key))!;
      const next = buildAudit({...data,instantBook:'no'},output,'test');
      const results = await Promise.all([saveFollowUp(parent,next),saveFollowUp(parent,next)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await eligibleAudit(id,key)).toBeNull();
      const stored = splitComments((await db.auditRequest.findUniqueOrThrow({where:{id}})).comments).audit!;
      expect(stored.score).toBe(first.score);
      expect(stored.followUp?.score).toBe(next.score);
    } finally {
      await db.auditRequest.delete({where:{id}});
      await db.user.delete({where:{id:user.id}});
    }
  });
  it('scores without contact details, then saves the number once and completes the score',async()=>{
    const visitor = listingAuditSchema.parse({...data,nightlyPrice:undefined,fullName:'',phone:'',email:'visiteur@example.invalid',consent:false,submissionKey:randomUUID(),origin:'facebook / score / video-1'});
    const {request,created} = await storeListingAudit(visitor);
    const {id} = request, key = accessKey(id);
    try {
      expect(created).toBe(true);
      expect(request).toMatchObject({fullName:'Sans contact',phone:'',email:'',consent:false});
      await expect(db.auditRequest.update({where:{id},data:{phone:'+212 600 000 000'}})).rejects.toThrow();
      expect(await db.emailOutbox.count({where:{requestId:id}})).toBe(0);
      const hidden = {...output,criteria:output.criteria.map(c=>c.id==='instant'?{...c,level:'unknown' as const}:c)};
      await saveAudit(id,visitor,buildAudit(visitor,hidden,'test'));
      const answers = quickAnswersSchema.parse({instantBook:'no'});
      expect(await saveQuickAnswers(id,'x'.repeat(32),answers)).toBeNull();
      expect(await saveQuickAnswers(id,key,answers)).toMatchObject({unlocked:false,audit:{score:92}});
      const contact = {fullName:'Samir',phone:'+212 600 000 000',consent:true};
      expect(await saveContact(id,'x'.repeat(32),contact)).toBeNull();
      expect(await saveContact(id,key,contact)).toMatchObject({created:true,audit:{score:92}});
      expect(await saveContact(id,key,{...contact,phone:'+212 611 111 111'})).toMatchObject({created:false});
      expect(await db.auditRequest.findUniqueOrThrow({where:{id}})).toMatchObject({fullName:'Samir',phone:'+212 600 000 000',consent:true});
      expect(await db.emailOutbox.count({where:{requestId:id}})).toBe(1);
      const user = await db.user.create({data:{email:randomUUID()+'@example.invalid',passwordHash:'not-a-login'}});
      try {
        await db.activityLog.create({data:{requestId:id,userId:user.id,action:paid.action}});
        expect(await saveQuickAnswers(id,key,answers)).toBeNull();
      } finally {
        await db.activityLog.deleteMany({where:{requestId:id}});
        await db.user.delete({where:{id:user.id}});
      }
    } finally {await db.auditRequest.delete({where:{id}});}
  });
});
