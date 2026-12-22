# Changelog

Kronika vývoja **Navia**. Formát vychádza z
[Keep a Changelog](https://keepachangelog.com/) a projekt sa drží
[sémantického verzovania](https://semver.org/).

Odkazy pod jednotlivými fázami vedú na commit, ktorý danú prácu priniesol —
pridávajú sa spätne v momente, keď je commit už na vetve (najnovšia položka
teda dočasne odkaz mať nemusí).

## [Unreleased]

## [0.14.0] — Stabilný online zápas, vyvážené frakcie a karty s hrúbkou 1 mm

Zapracovanie komplexného auditu hry: online zápas prežije výpadok spojenia,
frakcie majú podobnú šancu na výhru, hra sa dá hrať aj na telefóne na šírku a
karty majú rovnaký líc a rub s viditeľnou hranou.

### Pridané
- **Automatický návrat do zápasu:** po výpadku siete sa hra sama pripája
  znova, plocha ostáva zobrazená a hráč vidí, že sa čaká na spojenie. Aj
  tiché prerušenie (prepnutie z Wi-Fi na dáta) odhalí kontrola spojenia.
- **Stav súpera:** keď súper stratí spojenie, objaví sa to pri hodinách ťahu.
- **Vzdanie zápasu:** tlačidlo MENU sa počas online zápasu najprv spýta:
  zostať, vzdať zápas alebo odísť a vrátiť sa neskôr kódom miestnosti.
- **Pokračovanie rozohranej hry:** zápas proti Duchovi Arény aj hra pri
  jednom stole sa priebežne ukladajú v zariadení.
- **Rozloženie pre telefón na šírku:** aréna vľavo, ruka vpravo. PWA už
  nevynucuje otočenie na šírku.
- **Automatické nasadenie servera** z vetvy `main` (`deploy-worker.yml`).
- **Testy v skutočnom prehliadači** (Playwright) proti lokálnemu Workeru:
  menu, karta, uložená hra, päť veľkostí obrazovky a online zápas s výpadkom.

### Zmenené
- **Karty:** líc a rub majú rovnaký obrys, oblé rohy, bronzový lem aj hranu.
  Karta je hrubá 1 mm a hranu vidno aj pri pohľade spredu, rovnako na
  jednotkách na ploche a na ťahacích kôpkach.
- **Jednotky na ploche:** útok, brnenie a životy sú veľké odznaky v rohoch,
  čitateľné aj na telefóne so šírkou 360 px.
- **Letci:** predný voj ich už neukryje, letca v Sanctum smie napadnúť každá
  jednotka.
- **Vyhubenie** (Megadrak) okamžite zabije jednotku s 3 a menej HP, aj cez
  brnenie; predtým fungovalo len na jedinú kartu v hre.
- **Vyváženie** podľa tisícok simulovaných zápasov — frakčné balíčky vyhrávali
  38 až 86 % zápasov, teraz sa líšia len o niekoľko percent:
  - silnejšie: Megadrak 4/7, Mahákapi 3/8 a 2 brnenie, Mahiša za 4 many (3/6),
    Chepri sa presunul do Sancta (5 HP, 1 brnenie),
  - slabšie: Meša 3/4, Vták Ohnivák 2/2, Salamandra 2/2, Cuauhtli 3/3.
- **Duch Arény** využíva odkrytých letcov, skrýva zraneného Wukonga za predný
  voj a neriskuje zaklínadlo, ktoré by ho mohlo pripraviť o posledné životy.
- **Zmenšený text karty** sa na veľkom náhľade zobrazí celý a panel vybranej
  jednotky už nezakrýva vlastné Sanctum.

### Opravené
- Hostiteľ, ktorý čakal na priateľa dlhšie než 5 minút, prišiel o miestnosť.
- Rýchla hra mohla spárovať hráča s niekým, kto už odišiel.
- ELO v hlavičke sa po zápase neobnovilo a pri výpadku profilu zmizlo.
- Štýly dizajnu prebíjali pomocné triedy, takže sa neprejavili niektoré
  veľkosti, odsadenia a skrytie prvkov na počítači.
- Zvýraznenie cieľov útoku zoslabovalo čísla na jednotkách.
- Zlatému Gryfovi chýbalo v texte, že je letec.
- Server odpovedal na nesprávne typy údajov chybou 500 namiesto 400.
- Niektoré sivé texty mali slabý kontrast.

### Bezpečnosť
- Hlavičky Content-Security-Policy, `nosniff`, Referrer-Policy a
  Permissions-Policy (`public/_headers`).
- Aktualizované vývojárske závislosti: z 27 hlásených zraniteľností zostalo 7,
  všetky v nástrojoch Capacitoru bez dostupnej opravy. Hra samotná nemá žiadnu.

## [0.13.0] — Jednotný vzhľad, balíčky v každom režime a férový štart

Najväčšia aktualizácia od redizajnu: hra dostala jednotný orechovo-bronzový
vzhľad, karty s fyzickým objemom, bohatšiu spätnú väzbu v zápase, tri nové
lávové karty a vlastné balíčky použiteľné aj proti AI a pri jednom stole.

### Pridané
- **Výber balíčka pred zápasom:** pred hrou proti Duchovi Arény a pri hre na
  jednom zariadení si každý hráč vyberie balíček (predvolený je aktívny,
  druhému hráčovi štartovací). Výber ukazuje počet kariet a pomer frakcií.
  Balíčky sa po prihlásení a pri každej úprave ukladajú aj lokálne, takže
  výber funguje offline. Bez uložených balíčkov hra začne hneď so
  štartovacím. Duch Arény hrá stále so štartovacím balíčkom.
- **Náhľad balíčka:** kliknutím na balíček (pri výbere pred zápasom aj v
  zozname v menu Balíčky) sa zobrazí jeho obsah — dlaždice kariet s artom,
  cenou a počtom kópií, krivka many, počet jednotiek a kúziel a priemerná
  cena. Ťuknutím na dlaždicu sa zobrazí celá karta.
- **Tri nové karty Lávového dvora:** Salamandra, Duch Výhne (2 many),
  Vták Ohnivák (letec, 3 many) a Meša, Agniho Baran (4 many, úder do susedov
  na kocke) — s artom, výrezom hlavy a príbehom. Štartovací balíček sa
  nezmenil.
- **Karty s objemom:** pri otáčaní a naklápaní je vidieť pozlátenú hranu.
  Nové karty v ruke sa rozdajú rubom nahor a otočia sa, myšou sa karty
  nakláňajú, vyvolaná jednotka sa na plochu „preklopí“ a súperova ruka je
  vejár rubov.
- **Nový rub kariet** v štýle loga: kamenná doska s vyrytými runami, lávovými
  žilami a logom Navia (`public/art/frames/card-back.webp`, generuje ho
  `npm run card-back` z ikony aplikácie).
- **Sieň Božstiev:** veľkú kartu možno ťahaním otáčať, ťuknutím alebo
  tlačidlom prevrátiť a na desktope sa nakláňa za myšou. Zoznam má výrezy
  hláv v bronzových medailónoch (na mobile pás nad kartou, generuje ich
  `npm run portraits`) a obsahuje všetkých 19 kariet.
- **Príbehy a kultúrne odkazy pre všetkých 19 kariet** (pribudlo 8:
  Megadrak, Pekelné zaklínadlo, Lávový škriatok, Kamenný strážca, Zlatý
  Gryf, Papagáj, Bojový Kohút, Nebeský vrabec, plus tri nové lávové karty).
- **Efekty v zápase:** Pekelné zaklínadlo vyšle ohnivú strelu, ktorá pri
  cieli vybuchne, zásah zbraňou zableskne a prekríži sa sekom, zranený Nexus
  sa otrasie.
- **Ťahacie kôpky** oboch hráčov ukazujú počet zostávajúcich kariet; ťahaná
  karta priletí z kôpky do ruky.
- **Náhľad karty:** podržaním prsta (alebo prejdením myšou cez jednotku)
  sa zobrazí veľká karta s plným textom a aktuálnym HP, brnením a horením.
- **Stuha ťahu:** pri striedaní ťahov preletí cez arénu „Tvoj ťah“ /
  „Ťah súpera“ s číslom ťahu, tvoj ťah ohlási zvuk rohu.
- **Nápoveda ďalšieho kroku:** keď už nemáš čo vyložiť, rozsvieti sa Bojová
  fáza (ak máš pripravené jednotky) alebo Ukončiť ťah.
- **Varovanie Nexusu:** pri 10 a menej HP pulzuje na červeno.
- **Obrazovka konca zápasu:** Víťazstvo alebo Porážka z pohľadu hráča, dôvod
  konca (padnutý Nexus, limit ťahov, vzdanie) a štatistiky oboch hráčov —
  poškodenie Nexusu, vyvolané a zničené jednotky, zoslané kúzla a počet
  ťahov. Víťazstvo sprevádza fanfára a iskry, porážku pochmúrny tón.
- **Zvuky** otočenia a rozdania karty, vyvolania jednotky, kúzla, začiatku
  ťahu, víťazstva a porážky (procedurálne cez WebAudio, bez zvukových
  súborov).
- **Hlavné menu:** logo pomaly pláva a z ohnivého nápisu stúpajú iskry.

### Zmenené
- **Férový štart:** začínajúci hráč v prvom ťahu neťahá kartu a hráč, ktorý
  ide druhý, má v prvých dvoch ťahoch +1 manu navyše. V 4 000 simulovaných
  AI-vs-AI hrách klesol podiel výhier začínajúceho hráča zo ~73 % na ~52 %.
- **Letec má reálny účinok:** smie útočiť na jednotky v Sanctum aj cez
  stojaci Vanguard (Nexus zostáva chránený). Predtým kľúčové slovo nerobilo
  nič.
- **Jednotný vizuálny štýl:** lišty hráčov, ruka, ovládanie ťahu, priebeh
  zápasu, online lobby, Nastavenia, Balíčky, Rebríček, okno hodu kockou,
  obrazovka odovzdania aj upozornenia majú rovnaký orechovo-bronzový vzhľad
  ako menu namiesto sivomodrých prvkov. Spoločné triedy v `src/styles.css`
  (`navia-btn` s variantmi `--fire`, `--blood`, `--sm`, `navia-input`,
  `navia-chip`, `navia-surface`, `navia-toast`) nahrádzajú jednorazové farby.
- **Textúry a tiene:** jemné zrno dreva na paneloch a tlačidlách
  (procedurálne, bez sťahovania), lišty vrhajú tiene do arény, jednotky majú
  kontaktný tieň, ruka leží v drevenej priehlbine, Nexus je zasadený ako
  drahokam. Posuvníky majú bronzový vzhľad namiesto sivých systémových.
- **Rýchlejšie načítanie:** každá obrazovka je samostatný chunk, menu
  načíta len to, čo potrebuje (úvodný JavaScript 441 kB → 205 kB, gzip
  146 kB → 69 kB), a ostatné sa prednačítajú, keď je prehliadač nečinný.
  Service worker si pri inštalácii uloží všetky chunky, takže každá
  obrazovka funguje offline hneď po prvej návšteve. Pulzujúce zvýraznenia
  animujú len priehľadnosť a zmizli rozmazania pozadia, ktoré sú na
  mobiloch drahé.
- **Ľahšie obrázky:** arty kariet a pozadia arény sú WebP v primeranom
  rozlíšení (18,6 MB → 1,8 MB), logo v menu má 1024 px (297 kB → 177 kB)
  a prednačíta sa, arty kariet sa načítavajú lenivo a dekorácie arény
  (zástava, kryštály, oltár, monolit) sú detailné transparentné obrázky
  dekódované asynchrónne.
- **Mobilné rozhranie:** priebeh zápasu sa otvára tlačidlom v lište hráča
  namiesto plávajúceho tlačidla, ktoré prekrývalo karty v ruke; popisky
  línií sú čitateľné aj nad dekoráciami arény; Sieň Božstiev už nemá dve
  tlačidlá MENU; Pravidlá, Nastavenia, Rebríček a Balíčky sa posúvajú po
  celej šírke obrazovky.
- **Značka a ikony:** logo a všetky webové, PWA a Android ikony používajú
  maľovaný 512 px erb (generátor z neho robí aj maskable, okrúhle a
  adaptívne ikony), Android splash používa launcher ikonu na tmavom kamennom
  pozadí a farby PWA sú zladené s kamenno-pergamenovou identitou.
- **README** zodpovedá verzii 0.13.0 a galéria ukazuje aktuálny vzhľad.

### Bezpečnosť
- `@capacitor/android`, `core` a `cli` aktualizované na 8.5.3 (kritická
  zraniteľnosť GHSA-rvm3-566m-v7fv v 8.4.1).
- Tajné kľúče hráčov sa v D1 ukladajú len ako SHA-256 hash a porovnávajú sa
  v konštantnom čase (migrácia `0004`; staré účty sa prevedú pri
  najbližšom prihlásení).
- Zakladanie účtov je limitované na IP (5 za minútu), hráč má najviac 20
  balíčkov a medzi tou istou dvojicou hráčov sa ELO počíta len pre 3 zápasy
  za 24 hodín.

### Opravené
- Produkčný build vždy použije produkčný React, aj keď má shell nastavené
  `NODE_ENV=development` (inak bol bundle o ~60 % väčší).
- Cloudflare build zlyhával, lebo `bun.lock` zaostal za `package.json`;
  Android build zlyhával na balíku `tools`, ktorý Android SDK už neponúka.
- Editor balíčkov zobrazuje karty v plnej veľkosti (zmenšovali sa na
  64 px a prekrývali počítadlá) a panel s názvom zostáva pri posúvaní hore.
  Na mobile sa v zozname balíčkov už nestráca názov balíčka za tlačidlami.
- Ozdobná deliaca čiara pod logom a v paneloch bola neviditeľná — teraz je
  vidieť celá.
- Pozadie a aréna sa načítavajú z platných súborov namiesto poškodených PNG
  duplikátov, ktoré niektoré dekódery nedokázali načítať.
- Ruka kariet už nerozširuje herný kontajner a jej vodorovný posuvník je
  skrytý; posúvanie dotykom, myšou a kolieskom zostáva.
- Stav AI a online ťahu je prekryvná lišta nad arénou, takže nemení výšku
  hernej plochy ani veľkosť kariet.
- Riadky arény prispôsobujú výšku kariet dostupnému priestoru, takže prvý
  ani posledný rad herné pole neoreže.
- Herné rozhranie sa už nedá nechtiac označiť myšou a obrázky sa nedajú
  potiahnuť; výber textu zostáva v poliach a pri kopírovateľnom obsahu.

### Poznámka k nasadeniu
Pred novým Workerom treba na D1 aplikovať migráciu `0004`
(`npm run deploy` to robí automaticky), inak nové účty nevzniknú.

([680ab8e](https://github.com/bucala/Navia/commit/680ab8e), [f8e4aa2](https://github.com/bucala/Navia/commit/f8e4aa2), [7810f9c](https://github.com/bucala/Navia/commit/7810f9c), [b5b103d](https://github.com/bucala/Navia/commit/b5b103d), [48925e5](https://github.com/bucala/Navia/commit/48925e5), [90edda2](https://github.com/bucala/Navia/commit/90edda2), [b214fb5](https://github.com/bucala/Navia/commit/b214fb5), [258a083](https://github.com/bucala/Navia/commit/258a083), [ea0d10a](https://github.com/bucala/Navia/commit/ea0d10a), [afa5e2b](https://github.com/bucala/Navia/commit/afa5e2b))

## [0.12.1] — Oprava poškodených assetov a čitateľnosti UI

### Opravené
- **62 binárnych súborov bolo poškodených** commitom `68d67e8` (16 artov
  kariet, 15 favicon/PWA ikon, 15 Android launcher/adaptívnych ikon, 11
  Capacitor splash obrazoviek a 5 screenshotov v README) — každý súbor, cez
  ktorý táto zmena prešla, mal svoje bajty (vrátane hlavičky JPG/PNG)
  nahradené UTF-8 náhradným znakom, čo poukazuje na to, že prešli cez
  textový/UTF-8 kanál namiesto binárneho čítania/zápisu. Výsledkom boli
  nefunkčné (nerenderovateľné) obrázky ~1,7–1,8× väčšie než originál. Art
  kariet, splash obrazovky a screenshoty obnovené z posledného čistého
  commitu (`1cc79b4`); favicon/PWA a Android ikony prerenderované nanovo
  cez `npm run icons` priamo z loga.
- **Nečitateľný text na obrazovkách Rebríček, Ako hrať, Nastavenia a
  Balíčky** — tieto štyri obrazovky vykresľovali svetlosivý text (navrhnutý
  pre pôvodnú tmavú astrálnu tému) priamo na svetlom kamenno-pergamenovom
  pozadí bez tmavého podkladu, takže boli miestami až úplne nečitateľné.
  Obsah je teraz zabalený do existujúceho `.menu-panel` (rovnaký zlatý
  rámovaný panel ako hlavné menu).
- Screenshoty v README galérii preosnímané proti aktuálnemu (opravenému)
  vzhľadu appky.
- Faktické nezrovnalosti v README (neúplná tabuľka frakcií/kariet, README
  odkaz na GDD tváriaci sa ako aktuálny stav) a v CHANGELOG (chýbajúce
  položky pre vizuálnu identitu aj kamenno-pergamenový redizajn nižšie).

([ad0e249](https://github.com/bucala/Navia/commit/ad0e249), [854b83d](https://github.com/bucala/Navia/commit/854b83d), [53b28a4](https://github.com/bucala/Navia/commit/53b28a4))

## [0.12.0] — Kamenno-pergamenový redizajn a responzivita

### Pridané
- **Svetlá kamenná/pergamenová téma** nahrádza pôvodnú tmavú astrálnu —
  vysokorozlíšené ilustrované pozadie arény (ľadová polovica súpera,
  džungľová polovica hráča), prekreslené App ikony a Android splash
  obrazovky v novej palete.
- **Responzívne rozloženie**: odstránené vodorovné aj zvislé pretekanie
  stránky, vycentrované línie na ploche, karty v ruke sa už neorezávajú,
  zbaliteľný panel s priebehom zápasu, priblíženie portrétu v Sieni
  Božstiev na mobile.
- **Android**: haptická odozva pri hraní kariet/kockách, oprava buildu pod
  Java 21.

### Poznámka
Táto práca pristála priamo na `main` mimo bežného PR flow tejto vetvy;
záznam je doplnený spätne, keďže v čase commitov CHANGELOG nebol
aktualizovaný.

([6809685](https://github.com/bucala/Navia/commit/6809685), [cd98edb](https://github.com/bucala/Navia/commit/cd98edb), [00f3f67](https://github.com/bucala/Navia/commit/00f3f67), [68d67e8](https://github.com/bucala/Navia/commit/68d67e8))

## [0.11.0] — Vizuálna identita: logo, ikony a rámy kariet

### Pridané
- **Logo a značka Navia** (`public/art/branding/`) — kamenná tabuľka s
  ohnivým nápisom „NAVIA" a piatimi zvieracími medailónmi (byvol, opica,
  slon, orol, medveď), zjednodušená štvorcová značka pre malé rozmery a
  samostatná priehľadná verzia pre Android adaptívne ikony. Priamy upload
  obrázka z chatu do repozitára nie je možný, takže ide o vektorovú
  rekonštrukciu podľa referenčného obrázka, nie pixel kópiu.
- **Generátor ikon** (`npm run icons` → `scripts/generate-icons.mjs`,
  balík `sharp`) — z loga vyrenderuje celú sadu favicon/PWA manifest ikon
  (16–512 px vrátane maskable) aj Android launcher/adaptívne ikony vo
  všetkých hustotách (`mipmap-*`), adaptívne pozadie zladené s farbou loga.
- **Editovateľné SVG rámy kariet** (`public/art/frames/`) — ornamentálne
  9-slice rámy podľa vzácnosti (`frame-common/rare/legendary.svg`) cez CSS
  `border-image`, aplikované na kartu v ruke, jednotku na ploche aj veľký
  art panel v Sieni Božstiev. Priehľadný stred necháva presvitať existujúci
  frakčný gradient/art — nič nie je zapečené v kóde, súbory sa dajú
  nahradiť/upraviť priamo.
- Dlaždicovateľná kamenná textúra hernej plochy, vyhĺbený rám slotov
  jednotiek (`slot-alcove.svg`), kruhové medailóny portrétov v zozname
  postáv Siene Božstiev a rohové/deliace ornamenty hlavného menu.
- Dokumentácia šablón: `public/art/frames/README.md`,
  `public/art/branding/README.md`.
- **docs/website-brief.md** — hotový prompt na vygenerovanie
  marketingovej/landing stránky pre Naviu (značka, paleta, štruktúra
  sekcií, texty čerpané priamo z herných dát, dostupné assety).

([8e2305f](https://github.com/bucala/Navia/commit/8e2305f))

## [0.10.1] — Bezpečnosť CI workflowov a drobné opravy dokumentácie

### Opravené
- **`persist-credentials: false`** na `actions/checkout` v oboch workflowoch
  (`ci.yml`, `android.yml`) — job iba builduje/testuje, nepotrebuje ponechaný
  GitHub token v git configu pre ďalšie kroky (`npm ci`, `npm run build`),
  ktoré spúšťajú kód tretích strán.
- **Android Release sa už nepublikuje s nepodpísaným debug APK.** Ak nie sú
  nastavené signing secrets, push tagu `v*` teraz release jednoducho
  nevytvorí (debug APK ostáva dostupný ako artefakt behu); predtým by sa
  aj bez podpisu vytvoril verejný GitHub Release s debug buildom.
- Názov Android artefaktu zjednotený na `navia-v*` (bol `pantheon-dice-of-destiny-v*`).
- README: opravené kotvy v obsahu (GitHub z ID nadpisu odstráni emoji aj
  medzeru za ním, takže napr. `#-galéria` bolo nefunkčné — správne je
  `#galéria`), spresnený názov Android artefaktu a pridaný jazyk `text` do
  bloku so štruktúrou projektu.
- CHANGELOG: doplnené odkazy na commit pre 0.9.0 a 0.10.0.

## [0.10.0] — Oprava značky Navia, hrateľnosti a pravidlá v menu

### Opravené
- **Hlavné menu, hlavička, `<title>`, PWA manifest, Android app label aj
  Capacitor appName** doteraz natvrdo zobrazovali anglický text „Pantheon:
  Dice of Destiny" bez ohľadu na zvolený jazyk. Hra sa teraz všade
  jednotne volá **Navia** (GDD názov „Pantheon: Dice of Destiny" ostáva ako
  pracovný podtitul dokumentu).
- **Hlavná herná slučka bola prakticky nehrateľná pre nového hráča**: karta
  v ruke, ktorú si hráč nemohol dovoliť (napr. 6-manová karta na 1. ťahu s
  1 manou), sa aj tak dala „vybrať" a všetky prázdne sloty sa ukázali ako
  platný cieľ; kliknutie potom tvrdo zlyhalo na „Nedostatok many" bez
  ďalšieho vysvetlenia — pri hociktorej drahšej karte to pôsobilo, akoby hra
  vôbec nereagovala na klikanie. Výber karty aj cieľové kúzlo teraz
  kontrolujú manu už pri highlighte slotov a namiesto tichého zlyhania sa
  zobrazí jasná hláška („Nedostatok many — táto karta stojí X, máš Y.").

### Pridané
- **📜 Ako hrať** — nová položka v hlavnom menu s pravidlami hry (cieľ,
  mana a fázy ťahu, pravidlo predného voja, kockový systém vrátane Výhody
  a Push-your-luck reťazí, prehľad kľúčových slov, víťazná podmienka),
  plne dvojjazyčná.

([11c6c5f](https://github.com/bucala/Navia/commit/11c6c5f))

---

## [0.9.0] — Dokumentácia a CI/CD

### Pridané
- **CHANGELOG.md** — táto kronika, prelinkovaná z README.
- **README.md** — kompletný redesign: odznaky so živým stavom CI, galéria
  screenshotov, tabuľka technológií, obsah, rýchly štart.
- **CI: testy a build** (`.github/workflows/ci.yml`) — pri každom pushi a
  pull requeste spustí unit testy a typovú kontrolu (app + worker).
- **CI: automatický Android build** (`.github/workflows/android.yml`) — pri
  každom pushi do `main` sa automaticky zostaví APK s verziou odvodenou z
  `package.json` (`versionName`) a čísla behu (`versionCode`), priloží sa
  ako stiahnuteľný artefakt behu; k tagom `v*` navyše vytvorí GitHub Release
  s priloženým APK.

([0b506ba](https://github.com/bucala/Navia/commit/0b506ba))

---

## [0.8.0] — Originálne arty a formfactor kariet

### Pridané
- Nahradenie vygenerovaných „astrálnych erbov" originálnymi AI portrétmi
  postáv pre všetkých 16 kariet.
- Nový formfactor karty v ruke: art vypĺňa hornú polovicu karty od okraja po
  okraj, kryštál many prekrýva art, pod ním banner s menom, text schopností a
  lišta štatistík — rovnaký jazyk ako karty na ploche a v Sieni Božstiev.

([b016b15](https://github.com/bucala/Navia/commit/b016b15), [17c0023](https://github.com/bucala/Navia/commit/17c0023))

## [0.7.0] — Tematické menu, Duch Arény a lokalizácia SK/EN

### Pridané
- **Autentické tematické hlavné menu**: ozdobný panel so zlatým dvojitým
  rámom, hviezdna obloha s hmlovinami a vinetou namiesto pôvodného
  jednoduchého pozadia. Položky: Hra jedného hráča · Hra viacerých hráčov
  (online / Pass & Play) · Balíčky · Sieň Božstiev · Rebríček · Nastavenia.
- **Hra jedného hráča** proti **Duchovi Arény** — jednoduchá, no funkčná AI
  (`src/game/ai.ts`): vykladá jednotky, útočí podľa pravidla predného voja,
  platí za kockové schopnosti; hrá po jednom kroku, aby boli jej ťahy
  sledovateľné. Krytá testom AI vs AI dohraným do víťaza.
- **Traja noví hrdinovia** v Sieni Božstiev (spolu 8): **Khadga, Štít
  Chrámu** (sanskrit *khaḍga*, strážcovia Angkoru), **Cuauhtli, Orlí
  Rytier** (aztécki *cuāuhpipiltin*) a plná identita pôvodnej karty Gorila —
  **Mahákapi, Obrnený Titan** (budhistická džátaka o Veľkej opici).
- **Kompletná dvojjazyčnosť SK/EN** (`src/i18n/`): slovenčina predvolená,
  angličtina typovo vynútená ako paralelný preklad každého reťazca — UI,
  názvy a texty kariet, príbehy kódexu a **samotný priebeh hry**. Engine
  loguje štruktúrované kľúče správ a chybové kódy namiesto pevných textov,
  takže si ich každý klient (aj server) vykreslí vo vlastnom jazyku.
  Prepínanie jazyka, zvuku a mena hráča v Nastaveniach.
- Označovanie textov a objektov je v celej hre vypnuté (vstupné polia
  ostávajú editovateľné).

([6358fae](https://github.com/bucala/Navia/commit/6358fae))

## [0.6.0] — Fáza 5: D1 účty, ELO rating a Deckbuilder

### Pridané
- **Anonymné účty** — `POST /api/profile` vydá playerId + tajný kľúč
  uložený v prehliadači; prihlásenie umožňuje aj premenovanie.
- **ELO rating** (K=32), zapisovaný priamo `GameRoom` Durable Objectom po
  skončení hodnoteného zápasu medzi dvomi prihlásenými hráčmi — presne raz,
  spolu s históriou zápasov a riadkom v hernom logu.
- **🏆 Rebríček** — top 10 hráčov podľa ELO.
- **🃏 Deckbuilder** — balíčky 15–25 kariet, max 2 kópie od karty; pravidlá
  zdieľané medzi klientom a serverom (`src/game/deck.ts`), server balíček pri
  vstupe do zápasu opäť validuje a overuje vlastníctvo. Aktívny balíček
  nahradí štartovací v online zápase.
- D1 schéma (`migrations/`): `players`, `decks`, `matches`.

([aece273](https://github.com/bucala/Navia/commit/aece273))

## [0.5.0] — Fáza 4: Matchmaking a Android

### Pridané
- **„Rýchla hra"** — globálny `Matchmaker` Durable Object páruje hľadajúcich
  hráčov: prvý čaká vo fronte, druhý sa okamžite spáruje do spoločnej
  miestnosti. Opustené fronty rieši heartbeat + TTL.
- **PWA** — web manifest s ikonou, inštalovateľná z prehliadača.
- **Capacitor Android projekt** (`android/`) — export do APK; adresa
  nasadeného backendu sa do mobilného buildu zapeká cez `VITE_API_BASE`.

([d349089](https://github.com/bucala/Navia/commit/d349089))

## [0.4.0] — Fáza 3: Vizuálna vrstva

### Pridané
- **Art pipeline** pre všetky karty (`src/ui/CardArt.tsx`) — obrázky z
  `public/art/` s emoji fallbackom, kým súbor chýba.
- **Plnohodnotná 3D animácia kocky** (CSS transform, žiadne canvas/WebGL) s
  dopadom a odskokom; otrasenie obrazovky pri padnutej šestke.
- **Animácie súboja** cez Framer Motion — výpad útočníka, záblesk zásahu,
  lietajúce čísla poškodenia/liečenia, úmrtia jednotiek.
- **Kamenná/astrálna aréna** a **procedurálne zvuky** cez WebAudio (rachot
  kocky, úspech/neúspech, zásah) s prepínačom stlmenia — bez jediného
  zvukového súboru.

([e6404dd](https://github.com/bucala/Navia/commit/e6404dd))

## [0.3.0] — Fáza 2: Online multiplayer

### Pridané
- **Cloudflare Worker** router + **`GameRoom` Durable Object**: jedna
  inštancia na zápas, jediná autorita nad stavom hry aj hodmi kociek
  (klient si nikdy nehádže sám).
- Prísne typovaný **WebSocket protokol** (`src/net/protocol.ts`) a klientsky
  hook `useMultiplayerGame`.
- **Lobby** s kódom miestnosti / pozvánkovou linkou (`?room=KÓD`); reconnect
  cez hráčsky token vráti hráča na jeho miesto.

([c2150cc](https://github.com/bucala/Navia/commit/c2150cc))

## [0.2.0] — Päť postáv a Sieň Božstiev

### Pridané
- Prvých päť postáv integrovaných ako hrateľné karty s vlastnými menami,
  príbehmi a kultúrnymi odkazmi.
- **Sieň Božstiev** (`src/ui/Codex.tsx`) — listovateľný kódex postáv.

([b539a94](https://github.com/bucala/Navia/commit/b539a94))

## [0.1.0] — Fáza 1: Core Engine

### Pridané
- **Game Design Document** (`docs/GDD.md`).
- **TypeScript dátové modely kariet** (`src/game/types.ts`,
  `src/game/cards.ts`) — jednotky, kúzla, frakcie, kľúčové slová.
- **Kockový engine D6** (`src/game/dice.ts`) — základný hod, Výhoda (2× D6,
  lepší výsledok), Push-your-luck reťaz s Overloadom na 6.
- **Herný engine** (`src/game/engine.ts`) — čistý reducer nad stavom hry:
  mana ramp, línie Vanguard/Sanctum, ochranný múr predného voja, statusy
  Láva (∞) a Kyselina (∞), Vyhubenie tokenov, plošné útoky do kríža, presuny
  agilných jednotiek a víťazná podmienka (Nexus 30 HP).
- **Lokálna Pass & Play hra** pre dvoch hráčov na jednom zariadení.

([be9fb16](https://github.com/bucala/Navia/commit/be9fb16))

