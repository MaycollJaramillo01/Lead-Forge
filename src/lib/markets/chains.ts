import { normalizeName } from "@/lib/normalize";

/**
 * Lead-Forge vende a PyMEs: las cadenas nacionales y franquicias corporativas
 * nunca son leads válidos. Este módulo las detecta con tres señales:
 *  1. Etiqueta `brand` / `brand:wikidata` de OSM/Geoapify (solo la llevan marcas
 *     del name-suggestion-index, es decir, cadenas reconocibles).
 *  2. Lista curada de cadenas de EE. UU. y Reino Unido (nombre normalizado).
 *  3. Dominio corporativo del sitio web (label exacto del hostname).
 */

const CHAIN_NAMES: string[] = [
  // Home improvement / hardware
  "home depot", "lowes", "lowe s", "menards", "ace hardware", "true value",
  "harbor freight", "tractor supply", "sherwin williams", "ppg paints",
  "floor decor", "84 lumber", "builders firstsource",
  // Big box / retail
  "walmart", "target", "costco", "sam s club", "bj s wholesale", "best buy",
  "ikea", "big lots", "dollar general", "dollar tree", "family dollar",
  "five below", "kohl s", "macy s", "jcpenney", "nordstrom", "marshalls",
  "tj maxx", "ross dress for less", "burlington", "old navy", "dick s sporting goods",
  "academy sports", "bass pro shops", "cabela s", "petsmart", "petco",
  "staples", "office depot", "officemax", "michaels", "hobby lobby", "joann",
  // Pharmacy / grocery
  "walgreens", "cvs", "cvs pharmacy", "rite aid", "kroger", "albertsons",
  "safeway", "aldi", "lidl", "trader joe s", "whole foods market", "publix",
  "h e b", "wegmans", "meijer", "food lion", "giant eagle", "winn dixie",
  "piggly wiggly", "save a lot", "sprouts farmers market", "stop shop",
  // Fast food / restaurant chains
  "mcdonald s", "burger king", "wendy s", "taco bell", "subway", "starbucks",
  "dunkin", "dunkin donuts", "domino s", "domino s pizza", "pizza hut",
  "papa john s", "little caesars", "kfc", "chick fil a", "chipotle",
  "panera bread", "five guys", "popeyes", "arby s", "sonic drive in",
  "dairy queen", "jimmy john s", "jersey mike s", "panda express", "wingstop",
  "whataburger", "in n out burger", "jack in box", "culver s", "zaxby s",
  "bojangles", "checkers", "del taco", "el pollo loco", "qdoba", "moe s southwest grill",
  "applebee s", "olive garden", "ihop", "denny s", "chili s", "outback steakhouse",
  "red lobster", "texas roadhouse", "buffalo wild wings", "cracker barrel",
  "waffle house", "golden corral", "red robin", "tgi fridays", "hooters",
  "raising cane s", "shake shack", "firehouse subs", "papa murphy s",
  "marco s pizza", "church s chicken", "carl s jr", "hardee s", "white castle",
  "krispy kreme", "baskin robbins", "cold stone creamery", "smoothie king",
  "jamba juice", "tropical smoothie cafe", "auntie anne s", "cinnabon",
  // Convenience / gas
  "7 eleven", "circle k", "wawa", "quiktrip", "sheetz", "casey s", "speedway",
  "racetrac", "pilot travel center", "loves travel stop", "buc ee s",
  "shell", "exxon", "exxonmobil", "chevron", "bp", "mobil", "texaco",
  "sunoco", "marathon gas", "phillips 66", "conoco", "valero", "citgo",
  // Auto
  "autozone", "o reilly auto parts", "advance auto parts", "napa auto parts",
  "pep boys", "firestone complete auto care", "goodyear auto service",
  "jiffy lube", "midas", "valvoline instant oil change", "meineke",
  "maaco", "caliber collision", "safelite", "discount tire", "les schwab",
  "mavis discount tire", "monro auto service", "take 5 oil change",
  "christian brothers automotive", "grease monkey", "big o tires",
  "carmax", "autonation", "enterprise rent a car", "hertz", "avis", "budget",
  // Services / personal care franchises
  "great clips", "supercuts", "sport clips", "fantastic sams", "cost cutters",
  "massage envy", "european wax center", "hand stone", "planet fitness",
  "anytime fitness", "la fitness", "24 hour fitness", "gold s gym",
  "orangetheory fitness", "crunch fitness", "snap fitness", "ymca",
  "aspen dental", "western dental", "affordable dentures", "comfort dental",
  "banfield pet hospital", "vca animal hospital",
  "h r block", "jackson hewitt", "liberty tax",
  "the ups store", "fedex office", "usps", "united states postal service",
  "servpro", "servicemaster", "stanley steemer", "roto rooter",
  "mr rooter", "mr electric", "mr handyman", "one hour heating",
  "benjamin franklin plumbing", "aire serv", "molly maid", "merry maids",
  "two men and a truck", "college hunks hauling junk", "1 800 got junk",
  "terminix", "orkin", "trugreen", "lawn doctor",
  // Franquicias de oficios. Se colaron 84 en el barrido de framing/painting/
  // landscaping del 2026-08-23 (solo CertaPro puso 17): Google Places las
  // devuelve una vez por territorio de franquicia, así que una sola marca
  // ausente de esta lista ensucia decenas de plazas. Sin `brand` en Places,
  // el nombre es la única señal. "paul davis" va con "restoration" a
  // propósito: a secas se comería a cualquier PyME que lleve el nombre de su
  // dueño.
  "certapro", "certapro painters", "five star painting", "360 painting",
  "fresh coat painters", "wow 1 day painting", "college pro",
  "brightview", "brightview landscapes", "siteone", "siteone landscape supply",
  "weed man", "the grounds guys", "u s lawns", "mosquito joe",
  "paul davis restoration", "handyman connection", "ace handyman services",
  // Hotels
  "holiday inn", "hampton inn", "marriott", "hilton", "hyatt", "sheraton",
  "best western", "comfort inn", "quality inn", "days inn", "super 8",
  "motel 6", "la quinta", "econo lodge", "red roof inn", "fairfield inn",
  "courtyard by marriott", "residence inn", "embassy suites", "doubletree",
  // Banks / finance (aparecen en búsquedas de servicios)
  "bank of america", "wells fargo", "chase bank", "jpmorgan chase", "citibank",
  "us bank", "pnc bank", "td bank", "regions bank", "fifth third bank",
  "truist", "keybank", "santander", "western union", "moneygram",
  // UK chains
  "b q", "screwfix", "wickes", "homebase", "toolstation", "travis perkins",
  "jewson", "selco", "howdens", "magnet kitchens", "wren kitchens",
  "tesco", "sainsbury s", "asda", "morrisons", "waitrose", "co op food",
  "marks spencer", "boots", "superdrug", "argos", "currys", "halfords",
  "b m", "home bargains", "poundland", "wilko", "dunelm", "the range",
  "greggs", "costa coffee", "pret a manger", "nando s", "wetherspoon",
  "pizza express", "caffe nero", "wimpy", "timpson", "kwik fit",
  "national tyres", "formula one autocentres", "barclays", "natwest",
  "lloyds bank", "hsbc", "nationwide building society",
  // ── Cadenas hoteleras en España ────────────────────────────────────
  // Regla al agregar: la marca debe ser inconfundible como cadena. Cuando el
  // nombre es una palabra corriente ("sol", "riu", "nh", "occidental"), va
  // acompañada ("hotel riu", "nh collection") porque el matcher busca la marca
  // como palabra suelta y si no arrastraría PyMEs legítimas — "NH Roofing" en
  // New Hampshire o "Camping El Riu" en Cataluña. Para esas marcas el respaldo
  // real es el tag `brand` de OSM, que las propiedades de cadena sí llevan.
  "melia", "melia hotels", "sol by melia", "innside", "tryp", "paradores",
  "parador de", "nh hotels", "nh hoteles", "nh hotel", "nh collection",
  "barcelo", "occidental hotels", "occidental hotel",
  "iberostar", "hotel riu", "riu hotels", "riu palace", "riu plaza",
  "eurostars", "hotusa", "exe hotels", "vincci", "vincci hoteles",
  "sercotel", "hotel silken", "hesperia", "catalonia hotels", "abba hotel",
  "abba hoteles", "ilunion", "room mate", "petit palace", "high tech hotels",
  "h10", "h10 hotels", "senator hotel", "senator hotels", "playa senator",
  // En España el nombre va "Hotel <Marca> <sitio>", no "<Marca> Hotels": sin
  // estas variantes se colaba "Hotel Senator Marbella Spa" (Playa Senator).
  "hotel senator", "hotel occidental", "hotel nh", "hotel cordial",
  "hotel palladium", "hotel barcelo", "hotel melia",
  "globales", "ohtels", "medplaya", "blue sea hotels", "be live hotels",
  "bahia principe", "grupo pinero", "palladium hotel", "palladium hotels",
  "hard rock hotel", "lopesan", "servatur", "dreamplace", "spring hotels",
  "hoteles cordial", "seaside hotels", "princess hotels", "marina d or",
  "magic costa blanca", "medplaya hotels", "best hotels", "artiem",
  "only you hotel", "vp hotels", "pierre vacances", "marriott", "ac hotels",
  "hotel ibis", "ibis budget", "ibis styles", "novotel", "mercure", "accor",
  "sofitel", "intercontinental", "crowne plaza", "wyndham",
  "ramada", "four seasons hotel", "radisson", "b b hotels", "premier inn",
  "travelodge", "eurostars hotel company",
  // Hostels y campings de cadena
  "generator hostels", "safestay", "a o hostels", "st christopher s inns",
  "yelloh village", "kampaoh", "vacanceselect", "roan camping",
];

/**
 * Marcas cuyo nombre es una palabra genérica o un apellido común: solo cuentan
 * como cadena si el nombre coincide EXACTO. "Target Pest Control", "Shell's
 * Diner" o "Casey's Plumbing" son PyMEs legítimas y no deben filtrarse.
 */
const EXACT_ONLY = new Set([
  "target", "shell", "subway", "budget", "boots", "checkers", "speedway",
  "mobil", "bp", "range", "midas", "casey s", "wendy s", "denny s",
  "mcdonald s", "hardee s", "chili s", "hooters", "wimpy", "avis", "hertz",
].map((name) => normalizeName(name)));

const NORMALIZED_CHAINS = new Set(CHAIN_NAMES.map((name) => normalizeName(name)).filter(Boolean));

/** Labels de hostname corporativos derivados de la lista (ej. "homedepot", "lowes"). */
const CHAIN_DOMAIN_LABELS = new Set(
  [...NORMALIZED_CHAINS].map((name) => name.replace(/\s+/g, "")).filter((label) => label.length >= 4),
);

function nameMatchesChain(normalized: string): boolean {
  if (!normalized) return false;
  if (NORMALIZED_CHAINS.has(normalized)) return true;
  // "walmart supercenter" / "lowe s home improvement" empiezan con la marca
  for (const chain of NORMALIZED_CHAINS) {
    if (EXACT_ONLY.has(chain)) continue;
    if (normalized.startsWith(`${chain} `) || normalized.endsWith(` ${chain}`) || normalized.includes(` ${chain} `)) {
      return true;
    }
  }
  return false;
}

function websiteMatchesChain(website: string | null | undefined): boolean {
  if (!website) return false;
  try {
    const host = new URL(website.startsWith("http") ? website : `https://${website}`).hostname.toLowerCase();
    return host.split(".").some((label) => CHAIN_DOMAIN_LABELS.has(label));
  } catch {
    return false;
  }
}

export interface ChainCheck {
  isChain: boolean;
  reason: "brand_tag" | "chain_name" | "corporate_domain" | "store_number" | null;
}

export function detectNationalChain(input: {
  businessName: string;
  website?: string | null;
  rawTags?: Record<string, unknown> | null;
}): ChainCheck {
  const tags = input.rawTags ?? {};
  if (typeof tags["brand:wikidata"] === "string" || typeof tags.brand === "string") {
    return { isChain: true, reason: "brand_tag" };
  }
  if (nameMatchesChain(normalizeName(input.businessName))) {
    return { isChain: true, reason: "chain_name" };
  }
  if (websiteMatchesChain(input.website)) {
    return { isChain: true, reason: "corporate_domain" };
  }
  // "Store #1234" en el nombre delata sucursales corporativas
  if (/#\s*\d{2,}/.test(input.businessName)) {
    return { isChain: true, reason: "store_number" };
  }
  return { isChain: false, reason: null };
}

/** Filtro para el pipeline: deja pasar solo negocios independientes (PyMEs). */
export function isSmallBusinessLead(lead: {
  business_name: string;
  website?: string;
  raw_tags?: Record<string, unknown>;
}): boolean {
  return !detectNationalChain({
    businessName: lead.business_name,
    website: lead.website,
    rawTags: lead.raw_tags,
  }).isChain;
}
