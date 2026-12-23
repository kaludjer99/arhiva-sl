// Adresar: funkcije i kontakti ljudi. Sva imena, brojevi telefona i adrese su izmišljeni.
// Funkcije i broj članova su prema Jedinstvenom poslovniku (članovi su navedeni uz tela), a tim Centra prema nacrtu Pravilnika o radu Centra.
// Demo nema naloge za sve članove, pa se tela dopunjuju ljudima bez naloga do propisanog broja.
// Nazivi programskih grupa, plenuma i raspored ljudi su primeri.
import { normalizuj } from '../../src/core/pismo';
import { KORISNICI, TELA } from './podaci';

export interface KontaktDef {
  id: number;
  odeljak: 'telo' | 'okrug' | 'opstina' | 'programska_grupa' | 'tim' | 'centar';
  /** Samo za odeljak 'telo': telo u kome funkcija važi. */
  telo_id: number | null;
  korisnik_id: number | null;
  funkcija: string;
  /** Opština, programska grupa, tim, plenum ili univerzitet. */
  jedinica: string | null;
  okrug: string | null;
  ime: string | null; prezime: string | null; email: string | null;
  telefon: string;
}

/** Jedinice lokalne samouprave po okruzima; za Beograd 17 gradskih opština. Bez opština na Kosovu i Metohiji. */
export const OKRUZI: Record<string, string> = {
  'Београд': 'Барајево, Вождовац, Врачар, Гроцка, Звездара, Земун, Лазаревац, Младеновац, Нови Београд, Обреновац, Палилула, Раковица, Савски венац, Сопот, Стари град, Сурчин, Чукарица',
  'Борски': 'Бор, Кладово, Мајданпек, Неготин',
  'Браничевски': 'Велико Градиште, Голубац, Жабари, Жагубица, Кучево, Мало Црниће, Петровац на Млави, Пожаревац',
  'Зајечарски': 'Бољевац, Зајечар, Књажевац, Сокобања',
  'Западнобачки': 'Апатин, Кула, Оџаци, Сомбор',
  'Златиборски': 'Ариље, Бајина Башта, Косјерић, Нова Варош, Пожега, Прибој, Пријепоље, Сјеница, Ужице, Чајетина',
  'Јабланички': 'Бојник, Власотинце, Лебане, Лесковац, Медвеђа, Црна Трава',
  'Јужнобанатски': 'Алибунар, Бела Црква, Вршац, Ковачица, Ковин, Опово, Панчево, Пландиште',
  'Јужнобачки': 'Бач, Бачка Паланка, Бачки Петровац, Беочин, Бечеј, Врбас, Жабаљ, Нови Сад, Србобран, Сремски Карловци, Темерин, Тител',
  'Колубарски': 'Ваљево, Лајковац, Љиг, Мионица, Осечина, Уб',
  'Мачвански': 'Богатић, Владимирци, Коцељева, Крупањ, Лозница, Љубовија, Мали Зворник, Шабац',
  'Моравички': 'Горњи Милановац, Ивањица, Лучани, Чачак',
  'Нишавски': 'Алексинац, Гаџин Хан, Дољевац, Мерошина, Ниш, Ражањ, Сврљиг',
  'Пиротски': 'Бабушница, Бела Паланка, Димитровград, Пирот',
  'Подунавски': 'Велика Плана, Смедерево, Смедеревска Паланка',
  'Поморавски': 'Деспотовац, Јагодина, Параћин, Рековац, Свилајнац, Ћуприја',
  'Пчињски': 'Босилеград, Бујановац, Владичин Хан, Врање, Прешево, Сурдулица, Трговиште',
  'Расински': 'Александровац, Брус, Варварин, Крушевац, Трстеник, Ћићевац',
  'Рашки': 'Врњачка Бања, Краљево, Нови Пазар, Рашка, Тутин',
  'Севернобанатски': 'Ада, Кањижа, Кикинда, Нови Кнежевац, Сента, Чока',
  'Севернобачки': 'Бачка Топола, Мали Иђош, Суботица',
  'Средњобанатски': 'Житиште, Зрењанин, Нова Црња, Нови Бечеј, Сечањ',
  'Сремски': 'Инђија, Ириг, Пећинци, Рума, Сремска Митровица, Стара Пазова, Шид',
  'Топлички': 'Блаце, Житорађа, Куршумлија, Прокупље',
  'Шумадијски': 'Аранђеловац, Баточина, Кнић, Крагујевац, Лапово, Рача, Топола',
};

const PROGRAMSKE_GRUPE = [
  'Здравство', 'Просвета и наука', 'Правосуђе', 'Економија и јавне финансије', 'Пољопривреда',
  'Заштита животне средине', 'Култура', 'Социјална политика', 'Инфраструктура и енергетика', 'Локална самоуправа',
];

// Stalni tim Centra: rukovodilac i šest radnih mesta.
const CENTAR = [
  'Руководилац Центра', 'Секретар Центра', 'Програмски координатор', 'Координатор за правна питања',
  'Координатор пројеката и догађаја', 'Координатор маркетинга и дизајна', 'Администратор ИТ система и платформе за учење',
];

interface Mesto { funkcija: string; jedinica?: string; nalog?: number }

const clan = (funkcija: string, nalog?: number, jedinica?: string): Mesto => ({ funkcija, nalog, jedinica });

// Čl. 8 i 10: petnaest članova, među njima koordinator i zamenik. Čl. 25: jedan član je veza sa Sekretarijatom.
const STALNI: Mesto[] = [
  clan('Координатор Извршног одбора', 12), clan('Заменик координатора', 1), clan('Члан, веза са Секретаријатом', 5), clan('Члан задужен за финансије', 8),
  clan('Члан', 6), clan('Члан', 19), ...Array.from({ length: 9 }, () => clan('Члан')),
];

// Čl. 12: funkcionalni deo (stručni timovi). Strukturalni deo čine okružni koordinatori, koji su navedeni po okruzima.
const PROSIRENI: Mesto[] = [
  clan('Руководилац правног тима', 18), clan('Руководилац финансијског тима', 21), clan('Руководилац медијског тима', 23), clan('Руководилац тима за логистику', 25),
  clan('Члан правног тима', 17), clan('Члан медијског тима', 29), clan('Члан тима за логистику', 30),
];

// Čl. 30 i 31: iz svakog plenuma član i zamenik člana; sekretar i zamenik sekretara su iz njihovih redova.
const PLENUMI = ['Правни факултет, Београд', 'Филозофски факултет, Београд', 'Електротехнички факултет, Београд', 'Природно-математички факултет, Нови Сад', 'Медицински факултет, Ниш', 'Економски факултет, Крагујевац'];
const NADZORNI: Mesto[] = [
  clan('Секретар Надзорног одбора, члан', 13, PLENUMI[0]), clan('Заменик члана', undefined, PLENUMI[0]),
  clan('Заменик секретара, члан', 7, PLENUMI[1]), clan('Заменик члана', undefined, PLENUMI[1]),
  clan('Члан', 2, PLENUMI[2]), clan('Заменик члана', undefined, PLENUMI[2]),
  clan('Члан', 20, PLENUMI[3]), clan('Заменик члана', undefined, PLENUMI[3]),
  ...PLENUMI.slice(4).flatMap((x) => [clan('Члан', undefined, x), clan('Заменик члана', undefined, x)]),
];

// Čl. 22: jedanaest članova po univerzitetima (5, 3, 2, 1). Čl. 23: za svaku programsku grupu je zadužen po jedan član. Čl. 25: jedan je veza sa Izvršnim odborom.
const UNIVERZITETI = [...Array(5).fill('Универзитет у Београду'), ...Array(3).fill('Универзитет у Новом Саду'), ...Array(2).fill('Универзитет у Нишу'), 'Универзитет у Крагујевцу'] as string[];
const NALOZI_SEK: Record<number, number> = { 0: 3, 1: 11, 5: 16, 8: 26 };
const SEKRETARIJAT: Mesto[] = UNIVERZITETI.map((u, i) =>
  clan(i === 0 ? 'Члан, веза са Извршним одбором' : `Члан задужен за групу „${PROGRAMSKE_GRUPE[i - 1]}“`, NALOZI_SEK[i], u));

const PROGRAMSKA: Mesto[] = [clan('Секретар групе', 22), ...[4, 9, 10, 14, 15, 24].map((n) => clan('Члан', n))];

const CLANOVI: Record<string, Mesto[]> = { IOP: PROSIRENI, IOS: STALNI, NO: NADZORNI, PG: PROGRAMSKA, SEK: SEKRETARIJAT };

const IMENA = [
  'Марија', 'Владимир', 'Јасмина', 'Дејан', 'Снежана', 'Горан', 'Биљана', 'Иван', 'Наташа', 'Саша', 'Драгана', 'Зоран', 'Весна',
  'Милан', 'Гордана', 'Предраг', 'Светлана', 'Игор', 'Оливера', 'Бојан', 'Верица', 'Слободан', 'Радмила', 'Жарко', 'Соња', 'Мирослав', 'Анђела', 'Вељко', 'Ксенија',
];
const PREZIMENA = [
  'Антић', 'Благојевић', 'Васић', 'Грујић', 'Дамњановић', 'Ђокић', 'Ерић', 'Живановић', 'Зечевић', 'Ивковић', 'Јовић', 'Крстић', 'Лукић',
  'Љубојевић', 'Матић', 'Недељковић', 'Његић', 'Остојић', 'Радић', 'Спасић', 'Трифуновић', 'Ћосић', 'Урошевић', 'Филипов', 'Хаџић', 'Цвејић', 'Чолић', 'Шарић', 'Видић', 'Мијатовић', 'Симоновић',
];

export function napraviKontakte(): KontaktDef[] {
  const izlaz: KontaktDef[] = [];
  let osoba = 0;
  // 060 000 xxxx: namerno nepostojeći brojevi.
  const telefon = (n: number) => `+381 60 000 ${String(1000 + n)}`;
  const nov = (odeljak: KontaktDef['odeljak'], funkcija: string, jedinica: string | null, okrug: string | null, telo_id: number | null = null) => {
    // 29 imena i 31 prezime su uzajamno prosti, pa se isti par ne ponavlja u prvih 899 osoba.
    const ime = IMENA[osoba % IMENA.length];
    const prezime = PREZIMENA[osoba % PREZIMENA.length];
    osoba++;
    const id = izlaz.length + 1;
    izlaz.push({ id, odeljak, telo_id, korisnik_id: null, funkcija, jedinica, okrug, ime, prezime, email: normalizuj(`${ime}.${prezime}`) + '@arhiva-sl.test', telefon: telefon(id) });
  };
  for (const t of TELA) {
    for (const m of CLANOVI[t.oznaka]) {
      if (!m.nalog) { nov('telo', m.funkcija, m.jedinica ?? null, null, t.id); continue; }
      const k = KORISNICI.find((x) => x.id === m.nalog);
      if (!k?.tela.some((c) => c.oznaka === t.oznaka && !c.do)) throw new Error(`Korisnik ${m.nalog} nije član tela ${t.oznaka}.`);
      const id = izlaz.length + 1;
      izlaz.push({ id, odeljak: 'telo', telo_id: t.id, korisnik_id: k.id, funkcija: m.funkcija, jedinica: m.jedinica ?? null, okrug: null, ime: null, prezime: null, email: null, telefon: telefon(id) });
    }
  }
  for (const g of PROGRAMSKE_GRUPE) nov('programska_grupa', 'Секретар програмске групе', g, null);
  // Čl. 24: timovi pri Sekretarijatu, svaki sa svojim sekretarom.
  for (const x of ['Тим за комуникацију са кандидатима (ТКК)', 'Спољнополитички тим']) nov('tim', 'Секретар тима', x, null);
  for (const f of CENTAR) nov('centar', f, null, null);
  for (const [okrug, opstine] of Object.entries(OKRUZI)) {
    nov('okrug', 'Окружни координатор', null, okrug);
    for (const o of opstine.split(', ')) nov('opstina', 'Општински координатор', o, okrug);
  }
  return izlaz;
}
