/**
 * Texts for telling a customer about a changed visit, in the customer's own
 * language (which may differ from the office's). The office reads, edits and
 * sends them from its own phone or email; the app never sends anything.
 */
import { formatClock, localDate } from "@/lib/datetime";

export type NoticeKind = "moved" | "cancelled" | "cleaner_changed";
export type CustomerLang = "fi" | "en" | "sv";

export interface NoticeFacts {
  kind: NoticeKind;
  oldStartsAt: Date;
  oldEndsAt: Date;
  newStartsAt: Date;
  newEndsAt: Date;
  newCleanerName: string | null;
  address: string;
}

const WEEKDAYS: Record<CustomerLang, string[]> = {
  fi: ["ma", "ti", "ke", "to", "pe", "la", "su"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  sv: ["mån", "tis", "ons", "tors", "fre", "lör", "sön"],
};
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "ti 8.12." / "Tue 8 Dec" / "tis 8/12" */
export function noticeDay(instant: Date, timeZone: string, lang: CustomerLang): string {
  const [y, m, d] = localDate(instant, timeZone).split("-").map(Number) as [number, number, number];
  const wd = WEEKDAYS[lang][(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
  if (lang === "fi") return `${wd} ${d}.${m}.`;
  if (lang === "sv") return `${wd} ${d}/${m}`;
  return `${wd} ${d} ${MONTHS_EN[m - 1]}`;
}

/** "ti 8.12. klo 9.00–11.00" / "Tue 8 Dec, 9:00–11:00" / "tis 8/12 kl. 9.00–11.00" */
export function noticeTime(start: Date, end: Date, timeZone: string, lang: CustomerLang): string {
  const clock = (d: Date) => {
    const [h, min] = formatClock(d, timeZone).split(":") as [string, string];
    return `${Number(h)}${lang === "en" ? ":" : "."}${min}`;
  };
  const span = `${clock(start)}–${clock(end)}`;
  const day = noticeDay(start, timeZone, lang);
  if (lang === "fi") return `${day} klo ${span}`;
  if (lang === "sv") return `${day} kl. ${span}`;
  return `${day}, ${span}`;
}

const TEXTS: Record<CustomerLang, Record<NoticeKind, { subject: string; body: string }>> = {
  fi: {
    moved: {
      subject: "Siivouskäyntinne aika muuttui",
      body: "Hei! Siivouskäyntinne osoitteessa {address} on siirretty. Uusi aika: {new} (aiemmin {old}). Jos aika ei sovi, vastaa tähän viestiin. Ystävällisin terveisin {company}",
    },
    cancelled: {
      subject: "Siivouskäyntinne on peruttu",
      body: "Hei! Siivouskäyntinne {old} osoitteessa {address} on valitettavasti peruttu. Otamme yhteyttä uuden ajan sopimiseksi. Pahoittelemme! Ystävällisin terveisin {company}",
    },
    cleaner_changed: {
      subject: "Siivoojanne vaihtuu yhdellä käynnillä",
      body: "Hei! Siivouskäynnillänne {new} osoitteessa {address} siivoojana on tällä kertaa {name}. Aika pysyy ennallaan. Ystävällisin terveisin {company}",
    },
  },
  en: {
    moved: {
      subject: "Your cleaning visit has a new time",
      body: "Hello! Your cleaning visit at {address} has been moved. New time: {new} (was {old}). If the time doesn't suit you, please reply to this message. Kind regards, {company}",
    },
    cancelled: {
      subject: "Your cleaning visit is cancelled",
      body: "Hello! Unfortunately your cleaning visit on {old} at {address} has been cancelled. We will contact you to agree on a new time. We apologise! Kind regards, {company}",
    },
    cleaner_changed: {
      subject: "A different cleaner for one visit",
      body: "Hello! For your cleaning visit on {new} at {address}, your cleaner this time is {name}. The time stays the same. Kind regards, {company}",
    },
  },
  sv: {
    moved: {
      subject: "Ny tid för ert städbesök",
      body: "Hej! Ert städbesök på {address} har flyttats. Ny tid: {new} (tidigare {old}). Svara på detta meddelande om tiden inte passar. Med vänliga hälsningar {company}",
    },
    cancelled: {
      subject: "Ert städbesök är inställt",
      body: "Hej! Tyvärr har ert städbesök {old} på {address} ställts in. Vi kontaktar er för att komma överens om en ny tid. Vi ber om ursäkt! Med vänliga hälsningar {company}",
    },
    cleaner_changed: {
      subject: "En annan städare vid ett besök",
      body: "Hej! Vid ert städbesök {new} på {address} är er städare den här gången {name}. Tiden är densamma. Med vänliga hälsningar {company}",
    },
  },
};

/** The template text for a notice, in the customer's language. */
export function noticeText(n: NoticeFacts, lang: CustomerLang, companyName: string, timeZone: string): { subject: string; body: string } {
  const t = TEXTS[lang][n.kind];
  const values: Record<string, string> = {
    address: n.address,
    old: noticeTime(n.oldStartsAt, n.oldEndsAt, timeZone, lang),
    new: noticeTime(n.newStartsAt, n.newEndsAt, timeZone, lang),
    name: n.newCleanerName ?? "",
    company: companyName,
  };
  return { subject: t.subject, body: t.body.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "") };
}

/**
 * A link that opens the office's own messaging app with the text filled in,
 * or null when the customer has no phone number or email for the channel.
 */
export function composeLink(channel: "sms" | "email", to: string | null, subject: string, body: string): string | null {
  if (!to?.trim()) return null;
  if (channel === "sms") return `sms:${to.replace(/[^\d+]/g, "")}?body=${encodeURIComponent(body)}`;
  return `mailto:${to.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
