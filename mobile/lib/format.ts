import { lang, locale } from './i18n';

// N° d'inscription lisible, dérivé de l'identifiant : CRT 7F3A 21C9.
export function registryNumber(id: string): string {
    const hex = id.replace(/-/g, '').toUpperCase();
    return `CRT ${hex.slice(0, 4)} ${hex.slice(4, 8)}`;
}

const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleDateString(locale, options);

/** 12.03.2026 */
export const shortDate = (iso: string) =>
    date(iso, { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');

/** 12 mars 2026 */
export const longDate = (iso: string) => date(iso, { day: 'numeric', month: 'long', year: 'numeric' });

/** mars 2031 */
export const monthYear = (iso: string) => date(iso, { month: 'long', year: 'numeric' });

/** Une date saisie à la main, 14.03.2021 ou 2021-03-14, telle que l'API l'attend. null : illisible. */
export function isoDay(text: string): string | null {
    const [, day, month, year] = /^(\d{1,2})[./ -](\d{1,2})[./ -](\d{4})$/.exec(text) ?? [];
    const iso = year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : text;
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) ? iso : null;
}

/** 10 h 42, ou 10:42 en anglais */
export function clock(iso: string): string {
    const d = new Date(iso);
    const mm = String(d.getMinutes()).padStart(2, '0');
    return lang === 'en' ? `${d.getHours()}:${mm}` : `${d.getHours()} h ${mm}`;
}
