import { datumVreme as dv } from '../../core/pomocno';
import { podesavanja } from './pismo.svelte';
export { datum } from '../../core/pomocno';

/** 3.12.2026. у 14:05 (veznik po izabranom pismu). */
export const datumVreme = (iso: string | null | undefined) => dv(iso, podesavanja.pismo === 'lat' ? 'u' : 'у');

export const TIP: Record<string, string> = {
  zapisnik: 'Записник',
  odluka: 'Одлука',
  prilog: 'Прилог',
  saopstenje: 'Саопштење',
};

export const STATUS_ODLUKE: Record<string, string> = {
  vazeca: 'Важећа',
  izmenjena: 'Измењена',
  van_snage: 'Ван снаге',
};

export const STATUS_OBJAVE: Record<string, string> = {
  nacrt: 'Нацрт',
  ceka_potvrdu: 'Чека потврду',
  objavljena: 'Објављено',
  vracena: 'Враћено на дораду',
};

export const VRSTA_TACKE: Record<string, string> = {
  informativna: 'информативна',
  diskusija: 'дискусија',
  odlucivanje: 'одлучивање',
};

export const GLAS: Record<string, string> = {
  za: 'за',
  protiv: 'против',
  uzdrzan: 'уздржан/а',
  nije_glasao: 'није гласао/ла',
};

/** "1 гласање", "2 гласања", "5 гласања" */
export function mnozina(n: number, jedan: string, dva: string, pet: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} ${jedan}`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} ${dva}`;
  return `${n} ${pet}`;
}

/** Danas u formatu YYYY-MM-DD (za <input type=date>). */
export function danasIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Nazivi akcija u logu. */
export const AKCIJA: Record<string, string> = {
  prijava: 'Пријава', prijava_neuspesna: 'Неуспешна пријава', odjava: 'Одјава', odjava_uredjaja: 'Одјава уређаја',
  otvaranje: 'Отварање', preuzimanje: 'Преузимање', preuzimanje_izvornog: 'Преузимање изворног фајла', izjasnjenje_citanja: 'Изјашњење о читању',
  kacenje: 'Качење', potvrda_objave: 'Потврда објаве', vracanje_na_doradu: 'Враћање на дораду', ponovno_slanje: 'Поновно слање', nacrt_sacuvan: 'Нацрт сачуван',
  nova_verzija: 'Нова верзија', promena_statusa_odluke: 'Статус одлуке', povlacenje_dokumenta: 'Повлачење документа',
  promena_roka_cenzure: 'Промена рока цензуре', cenzura_istekla: 'Цензура истекла',
  ispravka_zapisa: 'Исправка записа',
  prijava_neslaganja: 'Пријава неслагања', neslaganje_reseno: 'Неслагање решено',
  clanstvo_dodat: 'Члан додат', clanstvo_uklonjen: 'Члан уклоњен', nalog_deaktiviran: 'Налог деактивиран',
  nalog_napravljen: 'Налог направљен', telo_napravljeno: 'Тело направљено', telo_ugaseno: 'Тело угашено',
  kontakt_dodat: 'Контакт додат', kontakt_izmenjen: 'Контакт измењен', kontakt_uklonjen: 'Контакт уклоњен', kontakt_vracen: 'Контакт враћен',
  nalog_zakljucan: 'Налог закључан', nalog_otkljucan: 'Налог откључан',
  utvrdjivanje_izvora: 'Утврђивање извора', provera_dokumenta: 'Провера документа', pretraga_loga: 'Претрага лога',
  sidrenje: 'Сидрење', upozorenje: 'Упозорење', upozorenje_reseno: 'Упозорење решено', demo_reset: 'Демо ресет',
};
export const akcija = (a: string) => AKCIJA[a] ?? a.replace(/_/g, ' ');

/** CSV (UTF-8 sa BOM, da ga Excel otvori sa ćirilicom). */
export function preuzmiCsv(ime: string, zaglavlje: string[], redovi: (string | number | null | undefined)[][]) {
  const polje = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const tekst = '﻿' + [zaglavlje, ...redovi].map((r) => r.map(polje).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([tekst], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = ime; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
