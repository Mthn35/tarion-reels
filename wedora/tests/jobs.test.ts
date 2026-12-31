import { describe, expect, it } from 'vitest';
import { exportBackup, parseBackup } from '../src/domain/backup';
import { addDays, weekdayOf } from '../src/domain/dates';
import { jobContractHtml } from '../src/domain/documents';
import { buildPlan, daySummary, freeSaturdays, holdsDate, jobAgenda, jobClashes, jobCommissions, jobMoney, jobTotal, moveJob, openInstallments, slot, stockLeft, taskDue } from '../src/domain/jobs';
import { jobMessages } from '../src/domain/messages';
import { fieldsFor, isStockTerms, JOBS, PANEL, stageOf, termsFor, TRAVEL } from '../src/domain/panels';
import { demoData } from '../src/domain/seed';
import { PANELS, type Entry, type Job, type JobPanel, type Resource } from '../src/domain/types';

const NOW = '2027-01-10';
const JOB_PANELS = PANELS.filter((p): p is JobPanel => p !== 'gelinlik');
const job = (over: Partial<Job> = {}): Job => ({
  id: 'j1', no: 1001, panel: 'salon', type: 'Düğün', customerId: 'c1', stage: 'confirmed', date: '2027-02-06', endDate: '2027-02-06', time: '10:00', minutes: 60, session: 'evening',
  resourceId: 'h1', staffIds: [], guests: 100, lines: [], equipment: [], tasks: [], plan: [], fields: {}, discount: 0, note: '', createdAt: NOW, ...over,
});
const line = (over: Partial<Job['lines'][number]> = {}) => ({ id: 'l', name: 'Menü', qty: 1, price: 50000, cost: 0, supplier: '', perGuest: false, ...over });
const hall: Resource = { id: 'h1', panel: 'salon', name: 'Kristal', capacity: 200, note: '' };
const staff = [{ id: 's1', name: 'Elif', role: '', commission: 40 }, { id: 's2', name: 'Can', role: '', commission: 10 }];
const clash = (j: Job, jobs: Job[], resources: Resource[] = [hall]) => jobClashes(j, { jobs, resources, staff }, NOW).map((c) => c.level);
const pay = (amount: number, over: Partial<Entry> = {}): Entry => ({ id: 'e', date: NOW, kind: 'income', amount, method: 'cash', category: '', note: '', jobId: 'j1', ...over });

describe('salon', () => {
  const other = (over: Partial<Job> = {}) => job({ id: 'j2', ...over });
  it('aynı salon ve seansa ikinci düğünü almaz', () => {
    expect(clash(job(), [other()])).toEqual(['hard']);
    expect(clash(job({ session: 'day' }), [other()])).toEqual([]);
    expect(clash(job({ session: 'full' }), [other()])).toEqual(['hard']);
    expect(clash(job({ resourceId: 'h2' }), [other()])).toEqual([]);
    expect(clash(job({ date: '2027-02-07' }), [other()])).toEqual([]);
  });
  it('opsiyonda uyarır, süresi dolan opsiyonu ve teklifi saymaz', () => {
    expect(clash(job(), [other({ stage: 'option', optionUntil: NOW })])).toEqual(['soft']);
    expect(clash(job(), [other({ stage: 'option', optionUntil: '2027-01-09' })])).toEqual([]);
    expect(clash(job(), [other({ stage: 'quote' })])).toEqual([]);
    expect(clash(job(), [other({ stage: 'cancelled' })])).toEqual([]);
    expect(clash(job({ stage: 'quote' }), [other()])).toEqual(['soft']);
  });
  it('kapasiteyi aşan davetlide uyarır', () => expect(clash(job({ guests: 201 }), [])).toEqual(['soft']));
  it('gün kutusunda kesin kayıt opsiyondan önce gelir', () => {
    const jobs = [other({ stage: 'option' }), other({ id: 'j3' })];
    expect(slot('h1', '2027-02-06', 'evening', jobs, NOW)).toMatchObject({ state: 'taken', job: { id: 'j3' } });
    expect(slot('h1', '2027-02-06', 'day', jobs, NOW).state).toBe('free');
  });
  it('boş cumartesileri bulur, dolu olanı atlar', () => {
    const first = freeSaturdays([hall], [], NOW, 3).map((x) => x.day);
    expect(first).toEqual(['2027-01-16', '2027-01-23', '2027-01-30']);
    expect(first.every((d) => weekdayOf(d) === 5)).toBe(true);
    expect(freeSaturdays([hall], [other({ date: '2027-01-16' })], NOW, 1)[0]!.day).toBe('2027-01-23');
  });
});

describe('ekip ve depo', () => {
  it('aynı kişiye aynı saatte iki iş yazılırsa uyarır', () => {
    const a = job({ panel: 'kuafor', resourceId: undefined, staffIds: ['s1'] });
    const at = (time: string, staffIds = ['s1']) => job({ id: 'j2', panel: 'kuafor', resourceId: undefined, staffIds, time });
    expect(clash(a, [at('10:30')])).toEqual(['soft']);
    expect(clash(a, [at('11:00')])).toEqual([]);
    expect(clash(a, [at('10:30', ['s2'])])).toEqual([]);
  });
  it('organizasyonda aynı gün yeter, başka panelin kaydı karışmaz', () => {
    const a = job({ panel: 'organizasyon', staffIds: ['s1'] });
    expect(clash(a, [job({ id: 'j2', panel: 'organizasyon', staffIds: ['s1'], time: '20:00' })])).toEqual(['soft']);
    expect(clash(a, [job({ id: 'j2', panel: 'foto', staffIds: ['s1'] })])).toEqual([]);
  });
  it('depodaki adedi en yoğun güne göre hesaplar', () => {
    const item: Resource = { id: 'q', panel: 'organizasyon', name: 'Şamdan', capacity: 60, note: '' };
    const use = (id: string, date: string, qty: number) => job({ id, panel: 'organizasyon', date, endDate: date, equipment: [{ resourceId: 'q', qty }] });
    const others = [use('a', '2027-02-06', 40), use('b', '2027-02-07', 40)];
    expect(stockLeft(item, '2027-02-06', '2027-02-07', others)).toBe(20);
    const need = (qty: number) => job({ panel: 'organizasyon', endDate: '2027-02-07', equipment: [{ resourceId: 'q', qty }] });
    expect(clash(need(20), others, [item])).toEqual([]);
    expect(clash(need(21), others, [item])).toEqual(['hard']);
  });
});

describe('balayı', () => {
  const trip = (over: Partial<Job> = {}) => job({ panel: 'balayi', type: TRAVEL, stage: 'booked', resourceId: undefined, endDate: '2027-02-13', ...over });
  it('pasaport 6 aydan önce bitiyorsa uyarır', () => {
    expect(clash(trip({ passportUntil: '2027-06-01' }), [])).toEqual(['soft']);
    expect(clash(trip({ passportUntil: '2028-01-01' }), [])).toEqual([]);
  });
  it('tur ile siparişin alanları ve aşama adları ayrıdır', () => {
    expect(fieldsFor(trip()).map((f) => f.key)).toEqual(['place', 'hotel', 'reservation']);
    expect(fieldsFor(trip({ type: 'Davetiye' })).map((f) => f.key)).toEqual(['reservation']);
    expect(stageOf(trip()).label).toBe('Rezervasyon yapıldı');
    expect(stageOf(trip({ type: 'Davetiye' })).label).toBe('Sipariş verildi');
  });
});

describe('hesap ve taksit', () => {
  it('kişi başı fiyatı davetliyle çarpar, maliyeti kârdan düşer', () => {
    const j = job({ lines: [line({ perGuest: true, price: 95000, cost: 40000 }), line({ price: 1000000 })], discount: 500000 });
    expect(jobTotal(j)).toBe(10000000);
    expect(jobMoney(j, [pay(3000000)])).toMatchObject({ balance: 7000000, cost: 4000000, profit: 6000000 });
    expect(jobMoney(j, [pay(4500000, { kind: 'expense' })]).profit).toBe(5500000);
  });
  it('teklif, opsiyon ve iptal borç sayılmaz', () => {
    const lines = [line()];
    expect(jobMoney(job({ stage: 'option', lines }), []).balance).toBe(0);
    expect(jobMoney(job({ stage: 'confirmed', lines }), []).balance).toBe(50000);
    expect(jobMoney(job({ stage: 'quote', lines }), []).balance).toBe(0);
    expect(jobMoney(job({ stage: 'cancelled', lines }), []).balance).toBe(0);
  });
  it('aylık böler, toplam kuruşu kuruşuna tutar, ay sonunu taşırmaz', () => {
    const plan = buildPlan(1000050, 3, '2027-01-31', '2027-06-01');
    expect(plan.map((p) => p.date)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
    expect(plan.reduce((n, p) => n + p.amount, 0)).toBe(1000050);
  });
  it('işe az kaldıysa son taksiti iş gününe sıkıştırır', () => {
    expect(buildPlan(300000, 3, '2027-01-10', '2027-01-19').map((p) => p.date)).toEqual(['2027-01-13', '2027-01-16', '2027-01-19']);
    expect(buildPlan(0, 3, NOW, NOW)).toEqual([]);
  });
  it('ödeme önce eski taksiti kapatır', () => {
    const j = job({ plan: [{ id: 'b', date: '2027-02-01', amount: 100 }, { id: 'a', date: '2027-01-01', amount: 100 }] });
    expect(openInstallments(j, 150).map((p) => [p.id, p.open])).toEqual([['a', 0], ['b', 50]]);
    expect(openInstallments(j, 500).every((p) => p.open === 0)).toBe(true);
  });
  it('prim ekip arasında bölünür, bitmemiş işten hesaplanmaz', () => {
    const j = job({ stage: 'done', date: '2027-01-05', staffIds: ['s1', 's2'], lines: [line({ price: 100000 })] });
    expect(jobCommissions({ staff, jobs: [j, { ...j, id: 'x', stage: 'confirmed' }] }, '2027-01').map((c) => c.amount)).toEqual([20000, 5000]);
  });
});

describe('günlük liste', () => {
  it('görevi vaktinde getirir, iş kayınca görev ve teslim de kayar', () => {
    const j = job({ tasks: [{ id: 't', text: 'Menü', before: 7, done: false }], date: addDays(NOW, 7), endDate: addDays(NOW, 8), deliverDue: addDays(NOW, 20) });
    expect(jobAgenda({ jobs: [j], entries: [] }, 'salon', NOW, NOW).tasks).toHaveLength(1);
    const moved = moveJob(j, addDays(NOW, 10));
    expect(jobAgenda({ jobs: [moved], entries: [] }, 'salon', NOW, NOW).tasks).toHaveLength(0);
    expect([moved.endDate, moved.deliverDue]).toEqual([addDays(NOW, 11), addDays(NOW, 23)]);
  });
  it('bugün açılan işin görevleri geçmişte görünmez', () => {
    const j = job({ createdAt: NOW, date: addDays(NOW, 3), endDate: addDays(NOW, 3), tasks: [{ id: 't', text: 'Mekân', before: 45, done: false }] });
    expect(taskDue(j, 45)).toBe(NOW);
    expect(jobAgenda({ jobs: [j], entries: [] }, 'salon', NOW, NOW).tasks[0]!.late).toBe(false);
    expect(taskDue({ createdAt: '2026-06-01', date: '2027-02-06' }, 30)).toBe('2027-01-07');
  });
  it('geciken taksit, dolan opsiyon ve unutulan iş görünür', () => {
    const jobs = [
      job({ id: 'a', plan: [{ id: 'p', date: '2027-01-05', amount: 100 }] }),
      job({ id: 'b', stage: 'option', optionUntil: '2027-01-09', date: '2027-03-06' }),
      job({ id: 'c', date: '2027-01-08', endDate: '2027-01-08' }),
    ];
    const a = jobAgenda({ jobs, entries: [] }, 'salon', NOW, NOW);
    expect(a.payments.map((x) => [x.job.id, x.late])).toEqual([['a', true]]);
    expect(a.options.map((x) => x.detail)).toEqual(['Opsiyon süresi doldu']);
    expect(a.stale.map((x) => x.job.id)).toEqual(['c']);
    expect(holdsDate(jobs[1]!, NOW)).toBe(false);
  });
  it('yoldaki çifti dönene kadar gösterir', () => {
    const trip = job({ panel: 'balayi', type: TRAVEL, stage: 'ready', date: '2027-01-08', endDate: '2027-01-12' });
    expect(jobAgenda({ jobs: [trip], entries: [] }, 'balayi', NOW, NOW).today[0]!.detail).toBe('Yolda, dönüş 12 Oca');
  });
});

describe('belge ve mesaj', () => {
  const customer = { id: 'c1', name: 'Ayşe Koç', phone: '', instagram: '', note: '', measures: {}, createdAt: NOW };
  const settings = demoData(NOW, 'organizasyon').settings;
  it('müşterinin sözleşmesine maliyet ve tedarikçi yazmaz, HTML çalıştırmaz', () => {
    const j = job({ panel: 'organizasyon', stage: 'planning', type: '<b>x', lines: [line({ name: '<img src=x>', price: 2600000, cost: 1450000, supplier: 'Gizli Çiçekçi' })], fields: { place: '<script>' } });
    const html = jobContractHtml(j, customer, undefined, jobMoney(j, []), [], settings);
    expect(html).toContain('26.000 ₺');
    for (const secret of ['14.500', 'Gizli', '<img', '<script>', '<b>x']) expect(html).not.toContain(secret);
  });
  it('her panelde her aşama için mesaj üretir', () => {
    for (const panel of JOB_PANELS)
      for (const s of JOBS[panel].stages.filter((x) => x.key !== 'cancelled')) {
        const j = job({ panel, type: JOBS[panel].types[0]!, stage: s.key, lines: [line()] });
        const list = jobMessages(j, customer, jobMoney(j, []), [], settings);
        expect([panel, s.key, list.length > 0]).toEqual([panel, s.key, true]);
        for (const m of list) expect(m.text).not.toMatch(/undefined|null|NaN/);
      }
  });
});

describe.each(PANELS)('%s paneli', (panel) => {
  const demo = demoData(NOW, panel);
  it('örnek kayıtları yedekten kayıpsız döner', () => {
    expect(demo.settings.panel).toBe(panel);
    expect(parseBackup(exportBackup(demo))).toEqual(JSON.parse(JSON.stringify(demo)));
  });
  it('adı, koşulları ve günlük özeti vardır', () => {
    expect(PANEL[panel].name.length).toBeGreaterThan(3);
    expect(isStockTerms(termsFor(panel))).toBe(true);
    expect(isStockTerms(`${termsFor(panel)}\nEk madde`)).toBe(false);
    expect(daySummary(demo, NOW, NOW)).toBeTruthy();
  });
});
describe.each(JOB_PANELS)('%s aşamaları', (panel) => {
  it('her aşama var olan bir aşamaya gider ve sonunda kapanır', () => {
    const { stages, first } = JOBS[panel];
    const keys = stages.map((s) => s.key);
    expect(keys).toContain(first);
    for (const s of stages) for (const n of s.next) expect(keys).toContain(n.to);
    let at = stages[0]!;
    for (let i = 0; i < 10 && at.next[0]; i++) at = stages.find((s) => s.key === at.next[0]!.to)!;
    expect(at.key).toBe('done');
  });
  it('örnek kayıtlarda kesin çakışma yoktur', () => {
    for (let k = 0; k < 7; k++) {
      const now = addDays(NOW, k);
      const demo = demoData(now, panel);
      for (const j of demo.jobs.filter((x) => holdsDate(x, now))) expect([j.id, ...jobClashes(j, demo, now).filter((c) => c.level === 'hard')]).toEqual([j.id]);
    }
  });
});
