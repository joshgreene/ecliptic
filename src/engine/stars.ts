/** Fixed stars that astrologers use, with the name the Swiss Ephemeris knows each by. */
export const STARS = {
  algol: "Algol", alcyone: "Alcyone", aldebaran: "Aldebaran", rigel: "Rigel", bellatrix: "Bellatrix", capella: "Capella", betelgeuse: "Betelgeuse", sirius: "Sirius", canopus: "Canopus", castor: "Castor", pollux: "Pollux", procyon: "Procyon",
  alphard: "Alphard", regulus: "Regulus", zosma: "Zosma", denebola: "Denebola", vindemiatrix: "Vindemiatrix", spica: "Spica", arcturus: "Arcturus", acrux: "Acrux", alphecca: "Alphecca", zubenelgenubi: "Zubenelgenubi", zubeneschamali: "Zuben Eschamali", unukalhai: "Unukalhai",
  agena: "Agena", toliman: "Toliman", antares: "Antares", rasalhague: "Rasalhague", shaula: "Shaula", facies: "Facies", nunki: "Nunki", vega: "Vega", altair: "Altair", denebalgedi: "Deneb Algedi", fomalhaut: "Fomalhaut", deneb: "Deneb", achernar: "Achernar",
  markab: "Markab", scheat: "Scheat", alpheratz: "Alpheratz", mirach: "Mirach", sheratan: "Sheratan", hamal: "Hamal", menkar: "Menkar", polaris: "Polaris",
} as const;
export type StarId = keyof typeof STARS;
export const STAR_IDS = Object.keys(STARS) as StarId[];
export const isStar = (id: string): id is StarId => id in STARS;
