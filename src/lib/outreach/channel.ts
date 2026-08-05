import { isValidPhoneNumber, parsePhoneNumberFromString } from "libphonenumber-js";
import tzLookup from "tz-lookup";
import type { EmailVerificationStatus } from "@/lib/contact/email-verification";

export type ChannelSegment = "email" | "call" | "both" | "none";
export type OutreachChannel = "email" | "call";

export interface ChannelLead {
  email?: string | null;
  ownerEmail?: string | null;
  ownerPosition?: string | null;
  emailVerificationStatus?: EmailVerificationStatus | string | null;
  phone?: string | null;
  phoneE164?: string | null;
  country?: string | null;
}

export interface ChannelClassification {
  segment: ChannelSegment;
  preferredChannel: OutreachChannel | null;
  emailReady: boolean;
  callContactable: boolean;
  email: string | null;
  phoneE164: string | null;
}

export function toE164(
  value: string | null | undefined,
  country: string | null | undefined = "US",
): string | null {
  if (!value) return null;
  // ES tiene su propio prefijo (+34) y longitud: sin esto un fijo de 9 dígitos
  // se intentaba parsear como número de EE. UU. y se descartaba por inválido.
  const fallbackCountry = country === "GB" || country === "ES" ? country : "US";
  const parsed = parsePhoneNumberFromString(value, fallbackCountry);
  return parsed && parsed.isValid() ? parsed.number : null;
}

export function isE164(value: string | null | undefined): boolean {
  return Boolean(value && /^\+[1-9]\d{7,14}$/.test(value) && isValidPhoneNumber(value));
}

export function classifyChannel(lead: ChannelLead): ChannelClassification {
  const email = (lead.ownerEmail || lead.email)?.trim().toLowerCase() || null;
  const emailReady = Boolean(email && lead.emailVerificationStatus === "verified");
  const phoneE164 = isE164(lead.phoneE164)
    ? lead.phoneE164!
    : toE164(lead.phone, lead.country);
  const callContactable = Boolean(phoneE164);

  let segment: ChannelSegment = "none";
  if (emailReady && callContactable) segment = "both";
  else if (emailReady) segment = "email";
  else if (callContactable) segment = "call";

  // A verified decision-maker address wins for dual-channel records. Otherwise
  // keep the prospect in the call lane so generic addresses are not blasted.
  const preferredChannel =
    segment === "both"
      ? lead.ownerEmail && lead.ownerPosition
        ? "email"
        : "call"
      : segment === "email"
        ? "email"
        : segment === "call"
          ? "call"
          : null;

  return { segment, preferredChannel, emailReady, callContactable, email, phoneE164 };
}

const SINGLE_ZONE_BY_REGION: Record<string, string> = {
  AL: "America/Chicago",
  AZ: "America/Phoenix",
  AR: "America/Chicago",
  CA: "America/Los_Angeles",
  CO: "America/Denver",
  CT: "America/New_York",
  DE: "America/New_York",
  GA: "America/New_York",
  HI: "Pacific/Honolulu",
  IA: "America/Chicago",
  IL: "America/Chicago",
  IN: "America/Indiana/Indianapolis",
  LA: "America/Chicago",
  MA: "America/New_York",
  MD: "America/New_York",
  ME: "America/New_York",
  MN: "America/Chicago",
  MO: "America/Chicago",
  MS: "America/Chicago",
  MT: "America/Denver",
  NC: "America/New_York",
  NH: "America/New_York",
  NJ: "America/New_York",
  NM: "America/Denver",
  NV: "America/Los_Angeles",
  NY: "America/New_York",
  OH: "America/New_York",
  OK: "America/Chicago",
  PA: "America/New_York",
  RI: "America/New_York",
  SC: "America/New_York",
  UT: "America/Denver",
  VA: "America/New_York",
  VT: "America/New_York",
  WA: "America/Los_Angeles",
  WI: "America/Chicago",
  WV: "America/New_York",
  WY: "America/Denver",
  DC: "America/New_York",
};

/**
 * Provincias de zona única. Se omiten a propósito las que cruzan husos y no
 * se resuelven con confianza por el código de provincia solo: ON y QC (ambas
 * tienen franjas occidentales/orientales distintas), BC (tiene zona Mountain
 * en el este), NU (tres husos) y NL (media hora, con su propia zona). Para
 * esas, la resolución por coordenadas manda; si no hay, queda sin resolver.
 */
const CANADA_SINGLE_ZONE_BY_PROVINCE: Record<string, string> = {
  AB: "America/Edmonton",
  MB: "America/Winnipeg",
  NB: "America/Moncton",
  NS: "America/Halifax",
  PE: "America/Halifax",
  SK: "America/Regina", // sin horario de verano
  YT: "America/Whitehorse",
  NT: "America/Yellowknife",
};

/**
 * Provincias españolas en horario canario (UTC+0/+1), una hora menos que la
 * península. Se comparan en mayúsculas, tal como llega `region` normalizada.
 */
const CANARY_REGIONS = new Set([
  "CANARIAS", "ISLAS CANARIAS", "LAS PALMAS", "SANTA CRUZ DE TENERIFE",
]);

/** Ciudades canadienses grandes en provincias multi-huso, resueltas explícitamente. */
const CANADA_CITY_ZONES: Record<string, Record<string, string>> = {
  ON: {
    toronto: "America/Toronto",
    ottawa: "America/Toronto",
    mississauga: "America/Toronto",
    brampton: "America/Toronto",
    hamilton: "America/Toronto",
    london: "America/Toronto",
    markham: "America/Toronto",
    vaughan: "America/Toronto",
    kitchener: "America/Toronto",
    windsor: "America/Toronto",
    oshawa: "America/Toronto",
    ajax: "America/Toronto",
    thunder_bay: "America/Thunder_Bay",
  },
  QC: {
    montreal: "America/Toronto",
    quebec: "America/Toronto",
    laval: "America/Toronto",
    gatineau: "America/Toronto",
    longueuil: "America/Toronto",
    sherbrooke: "America/Toronto",
    saguenay: "America/Toronto",
    "trois rivieres": "America/Toronto",
  },
  BC: {
    vancouver: "America/Vancouver",
    surrey: "America/Vancouver",
    burnaby: "America/Vancouver",
    richmond: "America/Vancouver",
    victoria: "America/Vancouver",
    kelowna: "America/Vancouver",
    abbotsford: "America/Vancouver",
    coquitlam: "America/Vancouver",
  },
  NL: { "st john s": "America/St_Johns" },
};

const MULTI_ZONE_CITY_OVERRIDES: Record<string, Record<string, string>> = {
  FL: {
    "altamonte springs": "America/New_York",
    apopka: "America/New_York",
    boca: "America/New_York",
    "boca raton": "America/New_York",
    brandon: "America/New_York",
    callaway: "America/Chicago",
    casselberry: "America/New_York",
    chipley: "America/Chicago",
    clearwater: "America/New_York",
    crestview: "America/Chicago",
    davie: "America/New_York",
    destin: "America/Chicago",
    "fort lauderdale": "America/New_York",
    "fort myers": "America/New_York",
    "fort walton beach": "America/Chicago",
    gainesville: "America/New_York",
    hialeah: "America/New_York",
    hollywood: "America/New_York",
    homestead: "America/New_York",
    jacksonville: "America/New_York",
    kissimmee: "America/New_York",
    lakeland: "America/New_York",
    "lynn haven": "America/Chicago",
    marianna: "America/Chicago",
    melbourne: "America/New_York",
    miami: "America/New_York",
    milton: "America/Chicago",
    miramar: "America/New_York",
    naples: "America/New_York",
    navarre: "America/Chicago",
    niceville: "America/Chicago",
    ocala: "America/New_York",
    orlando: "America/New_York",
    "palm bay": "America/New_York",
    "panama city": "America/Chicago",
    pensacola: "America/Chicago",
    "pompano beach": "America/New_York",
    riverview: "America/New_York",
    sanford: "America/New_York",
    sarasota: "America/New_York",
    "st petersburg": "America/New_York",
    sunrise: "America/New_York",
    tallahassee: "America/New_York",
    tampa: "America/New_York",
    "west palm beach": "America/New_York",
    "winter park": "America/New_York",
  },
  TN: {
    brentwood: "America/Chicago",
    chattanooga: "America/New_York",
    clarksville: "America/Chicago",
    cleveland: "America/New_York",
    franklin: "America/Chicago",
    jackson: "America/Chicago",
    "johnson city": "America/New_York",
    kingsport: "America/New_York",
    knoxville: "America/New_York",
    memphis: "America/Chicago",
    murfreesboro: "America/Chicago",
    nashville: "America/Chicago",
  },
};

const MOUNTAIN_ZONE_CITIES: Record<string, Set<string>> = {
  KS: new Set([
    "goodland",
    "kanorado",
    "sharon springs",
    "syracuse",
    "tribune",
    "weskan",
  ]),
  NE: new Set([
    "alliance",
    "chadron",
    "gering",
    "gordon",
    "harrison",
    "hay springs",
    "kimball",
    "scottsbluff",
    "sidney",
  ]),
  TX: new Set([
    "agua dulce",
    "anthony",
    "butterfield",
    "canutillo",
    "clint",
    "dell city",
    "el paso",
    "fabens",
    "fort hancock",
    "homestead meadows",
    "horizon city",
    "prado verde",
    "salt flat",
    "san elizario",
    "sierra blanca",
    "socorro",
    "sparks",
    "tornillo",
    "vinton",
    "westway",
  ]),
};

function cityKey(city: string | null | undefined): string {
  return city
    ?.normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim() ?? "";
}

function resolveMultiZoneCity(
  region: string,
  city: string | null | undefined,
): string | null {
  const normalizedCity = cityKey(city);
  if (!normalizedCity) return null;
  const explicit = MULTI_ZONE_CITY_OVERRIDES[region]?.[normalizedCity];
  if (explicit) return explicit;
  if (region === "KS" || region === "NE" || region === "TX") {
    return MOUNTAIN_ZONE_CITIES[region].has(normalizedCity)
      ? "America/Denver"
      : "America/Chicago";
  }
  return null;
}

/**
 * Returns only high-confidence zones. Coordinates win; multi-zone states use
 * a deliberately narrow city map and remain unresolved when still ambiguous.
 */
export function resolveLeadTimeZone(
  country: string | null | undefined,
  region: string | null | undefined,
  latitude?: number | null,
  longitude?: number | null,
  city?: string | null,
): string | null {
  if (
    latitude != null &&
    longitude != null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  ) {
    try {
      return tzLookup(latitude, longitude);
    } catch {
      // Fall through to high-confidence country/region mapping.
    }
  }
  if (country === "GB") return "Europe/London";
  const normalizedRegion = region?.trim().toUpperCase() ?? "";
  if (country === "ES") {
    // ponytail: España tiene dos husos. Las coordenadas (que OSM casi siempre
    // trae) ya ganaron arriba; esto solo cubre el lead sin coordenadas, y ahí
    // Canarias se reconoce por provincia. El resto es peninsular/Baleares.
    return CANARY_REGIONS.has(normalizedRegion) ? "Atlantic/Canary" : "Europe/Madrid";
  }
  if (country === "CA") {
    return CANADA_SINGLE_ZONE_BY_PROVINCE[normalizedRegion]
      ?? CANADA_CITY_ZONES[normalizedRegion]?.[cityKey(city)]
      ?? null;
  }
  if (country !== "US" && country) return null;
  return SINGLE_ZONE_BY_REGION[normalizedRegion]
    ?? resolveMultiZoneCity(normalizedRegion, city);
}

export function localHour(timeZone: string, at = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    hour12: false,
  }).format(at);
  return Number(hour) % 24;
}

export function isWithinCallingWindow(
  timeZone: string | null | undefined,
  at = new Date(),
  startHour = 8,
  endHour = 21,
): boolean {
  if (!timeZone) return false;
  const hour = localHour(timeZone, at);
  return hour >= startHour && hour < endHour;
}
