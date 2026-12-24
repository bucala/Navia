# Navia

**Taktická kartová hra s líniami, mytologickými šampiónmi a hodmi D6.**

[![CI](https://github.com/bucala/Navia/actions/workflows/ci.yml/badge.svg)](https://github.com/bucala/Navia/actions/workflows/ci.yml)
[![Android Build](https://github.com/bucala/Navia/actions/workflows/android.yml/badge.svg)](https://github.com/bucala/Navia/actions/workflows/android.yml)
[![Version](https://img.shields.io/badge/version-0.14.0-orange.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Aktuálna verzia: **0.14.0**. Web funguje ako responzívna PWA (aj offline),
> rovnaký frontend sa balí aj do natívnej Android aplikácie cez Capacitor.
> Čo je nové, nájdeš v [CHANGELOG.md](CHANGELOG.md).

## O hre

Každý hráč bráni **Nexus s 30 HP**. Kto prvý zničí Nexus súpera, vyhráva.

* **Línie:** jednotky sa vykladajú do predného **Vanguardu** alebo zadného
  **Sancta** (po štyri sloty). Kým súper drží Vanguard, jeho Sanctum aj Nexus
  sú chránené. Letci a kúzla zasiahnu aj Sanctum, no ani letca v Sanctum
  predný voj neukryje.
* **Mana:** na začiatku ťahu dostaneš +1 maximálnu manu (až do 10) a doplníš
  ju naplno. Za manu vykladáš karty z ruky.
* **Fázy:** v Hlavnej fáze vykladáš karty, v Bojovej útočíš pripravenými
  jednotkami. Novo vyvolaná jednotka útočí až v ďalšom ťahu.
* **Božský hod kockou:** základný útok kocku nepotrebuje. Za manu navyše
  môžeš hodiť D6 a pri požadovanom čísle spustiť silný efekt karty.
* **Kľúčové slová:** Láva, Kyselina, Vyhubenie, Agilita, Berserker, Letec
  a Výhoda.

Pravidlá v skratke sú priamo v hre (menu **Ako hrať**), kompletný pôvodný
návrh je v [Game Design Documente](docs/GDD.md) pod pracovným názvom
*Pantheon: Dice of Destiny*.

## Hrateľné funkcie

| Oblasť | Stav vo verzii 0.14.0 |
| --- | --- |
| Herné režimy | Proti AI (Duch Arény), dvaja hráči na jednom zariadení (oba s pokračovaním rozohranej hry), súkromná online miestnosť s pozvánkou a rýchle online párovanie. |
| Balíčky | Editor balíčkov (15–25 kariet, každá najviac 2×), náhľad obsahu s krivkou many a výber balíčka pred zápasom vo všetkých režimoch. |
| Herný engine | Čistý TypeScript reducer: dve línie po štyroch slotoch, fázy Main/Combat, mana, brnenie, horenie, Nexus a D6 schopnosti. |
| Férový začiatok | Náhodný prvý hráč a automatický mulligan nehrateľnej ruky; začínajúci hráč v 1. ťahu neťahá, druhý má kartu navyše a v prvých dvoch ťahoch +1 manu. |
| Ukončenie zápasu | Zničenie Nexusu, rastúca únava po vyčerpaní balíčka alebo bezpečnostný limit 80 hráčskych ťahov. |
| Spätná väzba | 3D karty hrubé 1 mm so zhodným lícom a rubom, stuha „Tvoj ťah“, nápoveda ďalšieho kroku, náhľad karty podržaním, efekty kúziel a zásahov, procedurálne zvuky a obrazovka konca zápasu so štatistikami. |
| Online | Server (`GameRoom`) drží stav a generuje náhodu, každý hráč dostáva iba svoju ruku. Po výpadku siete sa hra sama pripojí späť, súper vidí stav spojenia, zápas možno vzdať; 90-sekundový limit ťahu a prehra po druhom zmeškanom ťahu. |
| Profily | Meno, ELO, výhry/prehry, vlastné balíčky a rebríček v Cloudflare D1. |
| Bezpečnosť | Tajné kľúče len ako SHA-256 hash, limit zakladania účtov na IP, najviac 20 balíčkov na hráča, bezpečnostné hlavičky (CSP) a ELO medzi tou istou dvojicou len pre 3 zápasy za 24 h. |
| Karty | 19 kariet z troch frakcií s artom, výrezom hlavy a príbehom v Sieni Božstiev. |
| Vizuál | Jednotný orechovo-bronzový štýl s textúrou dreva a tieňmi na kamenno-pergamenovom pozadí, ilustrovaná aréna; rozloženie pre počítač, telefón na výšku aj na šírku. |
| Výkon a offline | Každá obrazovka je samostatný chunk (úvodný JS 69 kB gzip), WebP grafika a service worker, ktorý po prvej návšteve sprístupní celú hru offline. |
| Jazyk a prístupnosť | Slovenčina/angličtina, ovládanie klávesnicou, sémantické dialógy, live regions a rešpektovanie `prefers-reduced-motion`. |
| PWA a Android | Inštalovateľná PWA s výzvou na aktualizáciu a Android aplikácia s haptikou a šifrovaným úložiskom prihlasovacích údajov. |
| Testovanie | 137 testov v 15 Vitest súboroch (engine, kocky, AI, balíčky, uložené hry, protokol, API a Durable Objects) a 9 testov v skutočnom prehliadači vrátane online zápasu s výpadkom. |

## Galéria

| Hlavné menu | Herná plocha | Sieň Božstiev |
| --- | --- | --- |
| ![Hlavné menu Navia](docs/screenshots/menu.jpg) | ![Rozohraný zápas proti Duchovi Arény](docs/screenshots/board.jpg) | ![Sieň Božstiev s kartou Wukong](docs/screenshots/codex.jpg) |

| Výber balíčka | Online hra | Webová stránka |
| --- | --- | --- |
| ![Výber balíčka s náhľadom obsahu](docs/screenshots/decks.jpg) | ![Online lobby](docs/screenshots/online.jpg) | ![Webová stránka](docs/screenshots/web.jpg) |

| Telefón na šírku |
| --- |
| ![Zápas na telefóne na šírku, aréna vľavo a ruka vpravo](docs/screenshots/phone.jpg) |

## Frakcie a karty

| Frakcia | Štýl | Karty |
| --- | --- | --- |
| Lávový dvor | tlak, oheň a rozklad brnenia | Megadrak, Pekelné zaklínadlo, Lávový škriatok, Salamandra, Vták Ohnivák, Meša |
| Prírodný a Zemský pakt | obrana, liečenie a stabilita | Mahákapi, Kamenný strážca, Zlatý Gryf, Medvebor, Mahiša, Chepri, Khadga |
| Nebeský zbor | mobilita a taktické podfuky | Papagáj, Bojový Kohút, Wukong, Cuauhtli, Rysoslav, Nebeský vrabec |

Každá karta má v **Sieni Božstiev** príbeh a kultúrny odkaz na mytológiu, z
ktorej pochádza (slovanskú, hinduistickú, čínsku, aztécku, egyptskú a ďalšie).

## Balíčky

* **Zostavenie:** v menu **Balíčky** si poskladáš balíček s 15–25 kartami,
  každá karta v ňom môže byť najviac dvakrát. Neplatný balíček nejde uložiť
  a server pravidlá overuje znova.
* **Uloženie:** balíčky sú na serveri pod profilom (najviac 20) a hra si ich
  pamätá aj lokálne, takže výber funguje aj offline.
* **Použitie:** aktívny balíček sa hrá online. Pred zápasom proti Duchovi
  Arény a pri hre na jednom zariadení si každý hráč vyberie balíček;
  predvolený je aktívny. Duch Arény hrá vždy so štartovacím balíčkom.
* **Náhľad:** kliknutím na balíček sa zobrazia jeho karty s cenou a počtom
  kópií, krivka many a pomer jednotiek a kúziel.

## Technológie a architektúra

| Vrstva | Technológie |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS 4, Framer Motion |
| Backend | Cloudflare Workers a Durable Objects (`GameRoom`, `Matchmaker`, `RatingCoordinator`) |
| Dáta | Cloudflare D1, SQL migrácie v `migrations/` |
| PWA | Web App Manifest a vlastný service worker s precache všetkých chunkov |
| Android | Capacitor 8, Java, AndroidX, AES/GCM cez Android Keystore |
| Grafické nástroje | sharp (generovanie ikon, portrétov a rubu kariet) |
| Testovanie a CI | Vitest, Playwright, GitHub Actions, web build a Android test/lint/build |

```mermaid
flowchart LR
  A[Web PWA alebo Android] --> W[Cloudflare Worker]
  W --> API[Profil, balíčky, rebríček]
  W --> G[GameRoom]
  W --> M[Matchmaker]
  G --> R[RatingCoordinator]
  API --> D[(D1)]
  R --> D
```

Worker obsluhuje frontend aj API z jedného originu. Durable Objects
serializujú online zápasy, matchmaking a idempotentný zápis výsledkov.
Hra proti AI a na jednom zariadení beží celá v prehliadači nad tým istým
enginom (`src/game`), ktorý online používa server.

Vzhľad je postavený na spoločných triedach v `src/styles.css`
(`menu-panel`, `navia-btn` s variantmi `--fire`, `--blood` a `--sm`,
`navia-input`, `navia-chip`, `navia-surface`, `navia-toast`). Nové
obrazovky by ich mali používať namiesto vlastných farieb.

## Rýchly štart

Požiadavky: **Node.js 22+** a npm.

```bash
git clone https://github.com/bucala/Navia.git
cd Navia
npm ci
npm run dev
```

Kontroly pred odoslaním zmeny:

```bash
npm test
npm run build
npm run test:e2e   # raz predtým: npx playwright install chromium
```

Lokálny Cloudflare Worker s lokálnou D1 databázou:

```bash
npx wrangler d1 migrations apply pantheon-db --local
npm run dev:worker
```

### npm skripty

| Skript | Čo robí |
| --- | --- |
| `npm run dev` | Vite dev server s frontendom. |
| `npm run dev:worker` | Lokálny Worker (port 8787) s API a online hrou. |
| `npm test` | Všetky Vitest testy. |
| `npm run test:e2e` | Testy v prehliadači proti lokálnemu Workeru (najprv `npm run build`). |
| `npm run build` | Typová kontrola appky aj Workera, produkčný build a označenie service workera (build ID + zoznam chunkov). |
| `npm run deploy` | Build, kontrola deploy konfigurácie, D1 migrácie a nasadenie Workera. |
| `npm run icons` | Favicony, PWA a Android ikony z `public/icons/icon-512.png`. |
| `npm run portraits` | Výrezy hláv pre Sieň Božstiev z artov kariet. |
| `npm run card-back` | Rub kariet z loga aplikácie. |

## Nasadenie na Cloudflare

Web a online server sa nasadzujú oddelene, oba automaticky z vetvy `main`:

* **Web** zostavuje Cloudflare Pages.
* **Server** (Worker, Durable Objects a migrácie D1) nasadzuje GitHub Actions
  workflow [`deploy-worker.yml`](.github/workflows/deploy-worker.yml).

Jednorazové nastavenie:

| Kde | Názov | Hodnota |
| --- | --- | --- |
| GitHub → Settings → Secrets and variables → Actions | `CLOUDFLARE_API_TOKEN` | API token zo šablóny *Edit Cloudflare Workers* doplnený o oprávnenie *D1 → Edit* |
| tamtiež | `CLOUDFLARE_ACCOUNT_ID` | ID účtu (32 znakov z adresy v Cloudflare) |
| Cloudflare Pages → Settings → Variables and secrets | `VITE_API_BASE` | adresa Workera, napríklad `https://pantheon-dice-of-destiny.<ucet>.workers.dev` |

Bez tokenu workflow nasadenie preskočí a upozorní na to; bez `VITE_API_BASE`
web nenájde server a online hra ani profily nefungujú. Doména webu musí byť v
`CORS_ALLOWED_ORIGINS` vo `wrangler.toml`. Ak dostane Worker vlastnú doménu,
pridaj ju aj do `connect-src` v `public/_headers`.

Ručne sa server nasadí cez `npx wrangler login` a `npm run deploy`: zostaví
web, overí nastavenie D1, aplikuje migrácie a až potom nasadí Worker. Pre
nový účet najprv vytvor databázu (`npx wrangler d1 create pantheon-db`) a jej
`database_id` vlož do `wrangler.toml`.

Cloudflare build inštaluje závislosti cez `bun install --frozen-lockfile`.
Pri zmene závislostí preto aktualizuj okrem `package-lock.json` aj `bun.lock`
(`bun install`), inak build zlyhá.

## Android APK

Najnovší debug APK je v
[Actions → Android Build](https://github.com/bucala/Navia/actions/workflows/android.yml)
v artefakte `navia-v<versionName>-build<runNumber>`, napríklad
`navia-v0.14.0-build42` (verzia sa berie z `package.json`). Tag `v*` vytvorí
GitHub Release iba vtedy, keď CI úspešne zostaví podpísaný release APK.

Pre lokálny Android build nastav URL nasadeného Workera a synchronizuj web:

```powershell
$env:VITE_API_BASE="https://pantheon-dice-of-destiny.<ucet>.workers.dev"
$env:VITE_PUBLIC_APP_URL=$env:VITE_API_BASE
npm run build
npx cap sync android
cd android
.\gradlew.bat testDebugUnitTest lintDebug assembleDebug
```

Na iných shelloch nastav rovnaké premenné prostredia ich natívnou syntaxou.
`VITE_PUBLIC_APP_URL` určuje verejnú URL v zdieľaných pozvánkach; ak chýba,
použije sa `VITE_API_BASE`.

## Grafika a značka

* **Ikony:** kanonickým zdrojom favicon, PWA a Android ikon je erb
  `public/icons/icon-512.png`. Po jeho zmene spusti `npm run icons` — vznikne
  aj maskable ikona, okrúhle a adaptívne Android ikony a splash. Postup je v
  [`public/art/branding/README.md`](public/art/branding/README.md).
* **Rub kariet:** `npm run card-back` ho vykreslí z toho istého erbu, takže
  po zmene ikony stačí skript spustiť znova.
* **Arty kariet:** WebP so šírkou 640 px v `public/art/`. Pri novom arte
  doplň stred hlavy do `scripts/generate-portraits.mjs` a spusti
  `npm run portraits`. Podrobnosti sú v
  [`public/art/README.md`](public/art/README.md).
* **Rámy a ornamenty:** editovateľné SVG v
  [`public/art/frames/`](public/art/frames/README.md).

## Štruktúra projektu

```text
src/
  game/              čistý engine, karty, príbehy, AI, balíčky, nápoveda ťahu, ELO a validácia akcií
  i18n/              slovenské a anglické texty
  net/               klient API, profil, lokálna kópia balíčkov, protokol a WebSocket hook
  ui/                obrazovky (menu, plocha, režimy hry, Sieň Božstiev, balíčky, rebríček, nastavenia) a efekty
  worker/            Worker API a GameRoom/Matchmaker/RatingCoordinator
public/
  art/               značka, arty kariet, portréty, ikony a rámy
  icons/             generované PWA/favikony
  manifest.webmanifest
  sw.js
android/              natívny Capacitor projekt
docs/                 GDD, zadanie webu a galéria
e2e/                  testy v prehliadači (Playwright)
migrations/           verzované D1 SQL migrácie
scripts/              generovanie ikon, portrétov a rubu kariet, označenie service workera a kontrola deploy konfigurácie
```

## Ďalší vývoj

Základ hry, online infraštruktúra, PWA, Android build, editor balíčkov a
bezpečnostné kontroly sú hotové. Ďalšie verzie sa môžu sústrediť na:

* dlhšie verejné playtesty a ladenie balansu podľa skutočných hráčov,
* výber obtiažnosti a balíčka pre Ducha Arény,
* ďalšie karty, ilustrácie a animácie,
* sezóny, turnaje a rozšírené sociálne funkcie,
* produkčný signing a publikovanie Android aplikácie.

História zmien je v [CHANGELOG.md](CHANGELOG.md).

## Licencia

Projekt je uvoľnený pod licenciou [MIT](LICENSE).
