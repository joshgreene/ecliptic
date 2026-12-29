# Ecliptic

A web app for astrology in any zodiac, built first for sidereal work with 13 unequal signs.

- Birth charts, two-person charts, and one chart in two zodiacs side by side
- One timeline for transits, progressions, solar arcs, eclipses, Moon phases and void of course times
- Returns for any planet and place, profections, a month calendar and a table of positions
- The real sky at the chart's moment, with the zodiac's own signs laid over the constellations
- A world map of planet lines, with the chart moved to any place on it
- Fixed stars, asteroids and parans
- Import and export in AAF and CSV, and it works offline once it has been opened

The zodiac is a setting, and everything follows it. A zodiac is a zero point (a star, an ayanamsha or the equinox) and a list of where each sign starts. The wheel, houses, sign changes and transit search all use the same one. See `src/engine/zodiac.ts`.

## Run it

```
npm install
npm run dev
```

Without any keys, charts are kept in the browser. For accounts, copy `.env.example` to `.env.local` and fill it in.

## Set up accounts

1. Create a Convex project and a Clerk application.
2. In Clerk, turn on the Convex integration, and allow sign-in by email link and Google. Allow people to delete their own account.
3. In Convex, set `CLERK_JWT_ISSUER_DOMAIN` to the address the Clerk integration shows.
4. In Vercel, import this repository and set the build command to `npx convex deploy --cmd 'npm run build'`. Add `CONVEX_DEPLOY_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and `NEXT_PUBLIC_SOURCE_URL`.
5. For the assistant, which is optional: in Convex, set `ADMINS` to the sign-in id or confirmed email address of whoever runs the app (separate several with commas), and `ANTHROPIC_API_KEY` to a key from the Claude Console. Only those people can open `/admin`, where access and spending limits are set. Without a key the assistant stays hidden from everyone else. Set a spending limit in the Console as well. The assistant’s default model needs 30-day data retention.

`convex/_generated` is written by `npx convex dev`. Run it after changing anything in `convex`, and commit the result.

## Checks

```
npm test                              engine, clock times and account privacy
npm run typecheck
npm run build && npm start            then, in another window:
npm run check-app                     drives the app in a browser
node scripts/check-zodiacs.mjs        drives the zodiac library, on the preview build
node scripts/check-select.mjs         drives choosing things, and several at once
node scripts/check-ask.mjs            drives the assistant with a stand-in for the AI, on the preview build
```

Never put a real person's birth details in this repository. To test against real charts, keep them in a JSON file elsewhere and set `REFERENCE_CHARTS` to its path.

## Where things are

- `src/engine`: calculations. No screens, no storage. Runs in a web worker.
- `src/components`: the screens, the wheel and the timeline.
- `convex`: accounts and saved charts. Every read and write goes through `convex/owned.ts`, which checks who is asking.
- `convex/zodiacs.ts`: the public library of zodiacs. New zodiacs are shared unless their owner says otherwise. Three reports hide an entry; to bring one back or remove it, edit the `zodiacs` table in the Convex dashboard.
- `public/sky.json`, `public/world.json`: stars, figures and the map, made by `scripts/sky-data.mjs`.
- `public/sw.js`: keeps the app working with no connection. A new screen has to be added to its list.
- `brand/tokens.json`: colours, type and spacing. Change this file to restyle the app.

## How the timing is worked out

- Progressions: one day of sky after birth stands for one tropical year (365.24219 days). The Midheaven moves with the progressed Sun, and the Ascendant follows from it at the birth latitude.
- Solar arcs: every point moves as far as the progressed Sun has moved.
- Returns: the planet reaches its birth longitude in the chart's own zodiac. With the birthplace as the viewpoint, that is as seen from the place chosen for the return.
- Void of course: from the Moon's last conjunction, sextile, square, trine or opposition to the Sun or a planet until it leaves its sign, at that zodiac's own boundary. Seen from the Earth's center.
- Composite: midpoints the short way round. Davison: the real sky halfway between in time and place.

- The sky: apparent positions from the place itself, without refraction. Drawn stars are precessed from J2000.
- Map lines and parans: apparent positions from the Earth's center, by right ascension and declination.

`tests/space.test.ts` checks the sky against Astronomy Engine on ten dates (within 0.03°), rising and setting times (within a minute), and every map line. `tests/timing.test.ts` checks the timing against Astronomy Engine, published eclipse times and the Swiss Ephemeris's own crossing search.

## Known limits

- The app starts with the astronomical constellation borders. For other unequal signs, copy a zodiac in Settings and change where each sign starts. New charts use the first zodiac of your own.
- Time zone records come from the browser and are thin before 1970. The offset used is always shown and can be changed.

## License

GNU Affero General Public License, version 3 or later. Calculations use the Swiss Ephemeris, copyright Astrodienst AG. Place data comes from GeoNames (CC BY). The fonts are Atkinson Hyperlegible Next and Libre Caslon Text, under the SIL Open Font License; their licenses are in `public/fonts`. Constellation borders on the wheel come from Astronomy Engine (MIT). Stars, figures and borders in the sky come from d3-celestial (BSD). The world map is Natural Earth (public domain), through world-atlas (ISC). See `THIRD_PARTY.md`.
