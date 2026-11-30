import { escapeRegex } from "./trackFields.js";

/*
 * Styles proposés dans les listes déroulantes du frontend. Tout autre style
 * (saisi librement après avoir choisi « Autre ») est rangé dans la catégorie
 * « Autre » lors d'une recherche par style.
 * Cette liste doit rester identique à MUSIC_STYLES dans frontend-starter/src/app/shared/music.ts.
 */
export const MUSIC_STYLES = [
  "Blues",
  "Rock",
  "Jazz",
  "Funk",
  "Metal",
  "Pop",
  "Reggae",
  "Country",
  "Latin",
  "Soul",
];

export const OTHER_STYLE = "Autre";

/**
 * Construit la condition MongoDB d'un filtre par style (insensible à la casse).
 * « Autre » sélectionne toute piste dont le style est renseigné mais absent de
 * la liste ; un autre style est comparé exactement.
 */
export function styleCondition(style) {
  if (style.toLowerCase() === OTHER_STYLE.toLowerCase()) {
    const known = MUSIC_STYLES.map(escapeRegex).join("|");
    return {
      style: { $nin: [null, ""], $not: new RegExp(`^(?:${known})$`, "i") },
    };
  }
  return { style: new RegExp(`^${escapeRegex(style)}$`, "i") };
}
