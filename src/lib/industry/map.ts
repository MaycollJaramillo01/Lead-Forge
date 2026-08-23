/**
 * Single source of truth: industry → OSM tags → NAICS.
 * Used by prisma/seed.ts (to populate Category) and by the Overpass adapter
 * (to build Overpass QL). Each `osm` entry is a list of {k,v} tag filters; a
 * lead matches if it carries ANY of them. `v: "*"` means "key present, any value".
 */
import { normalizeName } from "@/lib/normalize";

export interface OsmTagFilter {
  k: string;
  v?: string; // omit or "*" => any value
}

export interface IndustryDef {
  /** stable slug used throughout the app (Campaign.industry, Lead.industry) */
  slug: string;
  name: string;
  naics: string;
  osm: OsmTagFilter[];
  /**
   * Generic tags (e.g. office=company) that by themselves don't prove the
   * category — they just mean "a company's office". A lead that matches ONLY a
   * broad tag is kept only when its name contains a `nameHints` term; otherwise
   * the query drags in every corporate HQ and conglomerate. A specific `osm`
   * match always wins and skips the name check.
   */
  broadOsm?: OsmTagFilter[];
  nameHints?: string[];
  /** OSM tags that map to {cms} or builder hints are handled in audit, not here */
}

export const INDUSTRIES: IndustryDef[] = [
  {
    slug: "roofing",
    name: "Roofing",
    naics: "238160",
    osm: [{ k: "craft", v: "roofer" }, { k: "shop", v: "roofer" }],
    // Medido 2026-08-18 contra producción: 84 de 130 tareas de roofing
    // cerraron en 0. craft=roofer tiene 5.944 objetos en TODO el planeta
    // (casi todos en Europa), así que en EE. UU. la etiqueta específica no
    // existe. Los oficios reales quedan como office=company o craft=* con
    // otro valor, y solo el nombre los identifica: mismo mecanismo
    // broadOsm + nameHints que ya usan cleaning y contractors.
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "roof", "roofer", "roofing", "techo", "techos", "techado",
      "shingle", "gutter", "siding", "waterproofing", "impermeabiliza",
    ],
  },
  {
    slug: "hvac",
    name: "HVAC",
    naics: "238220",
    osm: [{ k: "craft", v: "hvac" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }],
    nameHints: [
      "hvac", "heating", "cooling", "air conditioning", "furnace",
      "refrigeration", "aire acondicionado", "climatiza", "calefaccion",
    ],
  },
  {
    slug: "plumbing",
    name: "Plumbing",
    naics: "238220",
    osm: [{ k: "craft", v: "plumber" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "plumb", "plumber", "plumbing", "plomer", "fontaner",
      "drain", "sewer", "rooter", "pipe", "water heater",
    ],
  },
  {
    slug: "painting",
    name: "Painting",
    naics: "238320",
    osm: [{ k: "craft", v: "painter" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }],
    nameHints: [
      "paint", "painter", "painting", "pintor", "pintura",
      "drywall", "stucco", "coating", "finishes",
    ],
  },
  {
    slug: "framing",
    name: "Framing",
    naics: "238130",
    // Sin etiqueta específica a propósito: `craft=carpenter` ya es de
    // remodeling y cubre al carpintero de muebles igual que al de obra, así
    // que tomarla como específica saltaría el chequeo de nombre y marcaría
    // como framing a cualquier carpintería. Acá TODO pasa por nameHints.
    osm: [],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "framing", "framer", "framers", "truss", "rough carpentry",
      "wood frame", "estructuras", "armazon",
    ],
  },
  {
    slug: "landscaping",
    name: "Landscaping",
    naics: "561730",
    osm: [{ k: "craft", v: "gardener" }, { k: "shop", v: "garden_centre" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }],
    nameHints: [
      "landscap", "lawn", "garden", "jardin", "paisaj",
      "tree service", "irrigation", "sprinkler", "yard",
    ],
  },
  {
    slug: "cleaning",
    name: "Cleaning",
    naics: "561720",
    osm: [
      { k: "craft", v: "cleaning" },
      { k: "shop", v: "dry_cleaning" },
      { k: "shop", v: "laundry" },
    ],
    // office=company is generic: keep it only for names that read as a cleaning
    // business, otherwise it pulls in Accenture, conglomerate HQs, etc.
    broadOsm: [{ k: "office", v: "company" }],
    nameHints: [
      "clean", "cleaner", "cleaning", "valet", "janitor",
      "laundr", "hygiene", "maid", "housekeep",
    ],
  },
  {
    slug: "flooring",
    name: "Flooring",
    naics: "238330",
    osm: [{ k: "craft", v: "floorer" }, { k: "shop", v: "flooring" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "floor", "flooring", "piso", "pisos", "carpet",
      "tile", "hardwood", "laminate", "azulejo",
    ],
  },
  {
    slug: "remodeling",
    name: "Remodeling",
    naics: "236118",
    osm: [{ k: "craft", v: "carpenter" }, { k: "shop", v: "doityourself" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "remodel", "renovation", "renovat", "restoration", "remodela",
      "kitchen", "bath", "cabinet", "carpentry", "carpinter", "handyman",
    ],
  },
  {
    slug: "restaurants",
    name: "Restaurants",
    naics: "722511",
    osm: [
      { k: "amenity", v: "restaurant" },
      { k: "amenity", v: "fast_food" },
      { k: "amenity", v: "cafe" },
    ],
    // Los padrones municipales no dicen "restaurant": Toronto usa "EATING OR
    // DRINKING ESTABLISHMENT" y "TAKE-OUT OR RETAIL FOOD ESTABLISHMENT".
    nameHints: [
      "restaurant", "eating", "drinking establishment", "take out", "take-out",
      "food establishment", "cafe", "caterer", "bakery", "pizzeria", "taqueria",
    ],
  },
  {
    slug: "beauty",
    name: "Beauty salons",
    naics: "812112",
    osm: [{ k: "shop", v: "hairdresser" }, { k: "shop", v: "beauty" }],
    // Cosmetology license-board extracts categorize by specialty (Nail
    // Specialist, Face Specialist, ...), none of which literally say
    // "beauty" — needed for bulk CSV / directory sources to match at all.
    nameHints: ["salon", "hair", "nail", "spa", "barber", "cosmetolog", "esthetic", "beauty"],
  },
  {
    slug: "dental",
    name: "Dental",
    naics: "621210",
    osm: [{ k: "amenity", v: "dentist" }, { k: "healthcare", v: "dentist" }],
  },
  {
    slug: "auto_repair",
    name: "Auto repair",
    naics: "811111",
    osm: [{ k: "shop", v: "car_repair" }],
    // Toronto clasifica los talleres como "PUBLIC GARAGE".
    nameHints: ["auto repair", "public garage", "garage", "mechanic", "automotive", "collision", "muffler", "transmission"],
  },
  {
    slug: "junk_car_removal",
    name: "Junk car removal",
    naics: "423930",
    osm: [{ k: "shop", v: "scrap_yard" }, { k: "amenity", v: "recycling" }],
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }],
    nameHints: [
      "junk", "salvage", "scrap", "wrecking", "wrecker",
      "auto parts", "towing", "chatarra", "yonke", "desguace",
    ],
  },
  {
    slug: "contractors",
    name: "General contractors",
    naics: "236118",
    osm: [{ k: "office", v: "construction_company" }, { k: "craft", v: "builder" }],
    // office=construction_company is rare in OSM tagging practice; most general
    // contractors end up mapped generically as office=company. Same fix as
    // cleaning: keep the broad tag only when the name reads as a contractor.
    broadOsm: [{ k: "office", v: "company" }, { k: "craft" }, { k: "shop", v: "trade" }],
    nameHints: [
      "construction", "contractor", "contracting", "builder", "building",
      "remodel", "renovation", "masonry", "concrete", "excavat", "demolition",
    ],
  },
  // Iconic Latino-owned/Latino-serving storefront categories, added to widen
  // the addressable market beyond the original trade list — see
  // src/lib/markets/latinoConstruction.ts for the public-signal detector that
  // flags Spanish-language/Latino-audience evidence across all of these.
  {
    slug: "tire_shops",
    name: "Tire shops",
    naics: "441320",
    osm: [{ k: "shop", v: "tyres" }],
  },
  {
    slug: "bakeries",
    name: "Bakeries",
    naics: "311811",
    osm: [{ k: "shop", v: "bakery" }],
  },
  {
    slug: "latin_grocery",
    name: "Latin grocery & butcher shops",
    naics: "445110",
    osm: [
      { k: "shop", v: "grocery" },
      { k: "shop", v: "butcher" },
      { k: "shop", v: "greengrocer" },
    ],
  },
  {
    slug: "furniture",
    name: "Furniture stores",
    naics: "442110",
    osm: [{ k: "shop", v: "furniture" }],
  },
  {
    slug: "jewelry",
    name: "Jewelry stores",
    naics: "448310",
    osm: [{ k: "shop", v: "jewelry" }],
  },
  {
    slug: "clothing_boutiques",
    name: "Clothing boutiques",
    naics: "448140",
    osm: [{ k: "shop", v: "clothes" }],
  },
  {
    slug: "money_services",
    name: "Money transfer & notary services",
    naics: "522390",
    osm: [{ k: "shop", v: "money_transfer" }],
    // Many remittance/notary storefronts are only tagged as a generic office;
    // require a name that reads as the category, same guard as cleaning/contractors.
    broadOsm: [{ k: "office", v: "company" }],
    nameHints: ["envio", "envios", "remesa", "remesas", "notario", "notary", "giros", "money transfer"],
  },
  {
    slug: "tax_prep",
    name: "Tax preparation services",
    naics: "541213",
    osm: [{ k: "office", v: "tax_advisor" }],
    broadOsm: [{ k: "office", v: "company" }],
    nameHints: ["tax", "taxes", "income tax", "impuesto", "impuestos"],
  },
  {
    slug: "childcare",
    name: "Childcare & daycare",
    naics: "624410",
    osm: [{ k: "amenity", v: "childcare" }],
  },
  {
    slug: "event_venues",
    name: "Event & banquet venues",
    naics: "812990",
    osm: [{ k: "amenity", v: "events_venue" }],
  },
  {
    slug: "florists",
    name: "Florists",
    naics: "453110",
    osm: [{ k: "shop", v: "florist" }],
  },
  {
    slug: "photography",
    name: "Photography services",
    naics: "541921",
    osm: [{ k: "craft", v: "photographer" }, { k: "shop", v: "photo" }],
  },
  {
    slug: "moving_hauling",
    name: "Moving & hauling services",
    naics: "484210",
    osm: [{ k: "office", v: "moving_company" }],
    broadOsm: [{ k: "office", v: "company" }],
    nameHints: ["moving", "movers", "mudanza", "mudanzas", "relocation", "hauling"],
  },
  {
    slug: "used_car_sales",
    name: "Used car sales",
    naics: "441120",
    osm: [{ k: "shop", v: "car" }],
  },
  // ── Hospitalidad ────────────────────────────────────────────────────
  // OSM no distingue hotel / hostal / resort: casi todo el alojamiento con
  // recepción cae en tourism=hotel. La separación real la hace el nombre, que
  // en España es explícito ("Hostal Rosa", "Camping Playa", "… Resort & Spa"),
  // así que cada nicho usa tourism=hotel como tag amplio + sus propios
  // nameHints. Un tag específico (guest_house, camp_site…) salta ese chequeo.
  {
    slug: "hotels",
    name: "Hoteles",
    naics: "721110",
    osm: [{ k: "tourism", v: "hotel" }],
  },
  {
    slug: "hostales",
    name: "Hostales y pensiones",
    naics: "721191",
    osm: [
      { k: "tourism", v: "guest_house" },
      { k: "tourism", v: "hostel" },
      { k: "tourism", v: "motel" },
    ],
    broadOsm: [{ k: "tourism", v: "hotel" }],
    nameHints: [
      "hostal", "hostel", "pension", "pensio", "fonda", "posada", "hospederia",
      "casa rural", "casa de huespedes", "albergue", "guest house", "bed and breakfast",
    ],
  },
  {
    slug: "campings",
    name: "Campings",
    naics: "721211",
    osm: [
      { k: "tourism", v: "camp_site" },
      { k: "tourism", v: "caravan_site" },
      { k: "tourism", v: "camp_pitch" },
    ],
  },
  {
    slug: "resorts",
    name: "Resorts",
    naics: "721110",
    osm: [{ k: "leisure", v: "resort" }, { k: "tourism", v: "resort" }],
    broadOsm: [{ k: "tourism", v: "hotel" }],
    nameHints: [
      "resort", "balneario", "spa", "thalasso", "complejo turistico",
      "aparthotel", "apartahotel", "club de vacaciones", "villas",
    ],
  },
];

export function getIndustry(slug: string): IndustryDef | undefined {
  return INDUSTRIES.find((i) => i.slug === slug);
}

/**
 * Loose text match for the no-API scrapers (structured data, directory
 * pages, feeds), which only have free-text category/name/description —
 * no OSM-style tags to match on. Used to keep a scraped business tagged
 * with a task's industry only when its own text plausibly supports it,
 * the same guard broadOsm/nameHints gives Overpass.
 */
export function industryMatchesText(slug: string, ...texts: Array<string | null | undefined>): boolean {
  const industry = getIndustry(slug);
  if (!industry) return false;
  // Mismo plegado de acentos que usa el adaptador de Overpass: sin él,
  // "Pensión"/"Cámping" no casan con sus propios hints.
  const haystack = normalizeName(texts.filter(Boolean).join(" "));
  if (!haystack) return false;
  const needles = [industry.name, industry.slug, ...(industry.nameHints ?? [])]
    .map(normalizeName)
    .filter(Boolean);
  return needles.some((needle) => haystack.includes(needle));
}
