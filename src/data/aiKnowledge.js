// src/data/aiKnowledge.js
import { PLACES } from './places';
import { getDistanceMeters, formatDistance } from '../utils/geo';
import plDict from '../i18n/pl.json';
import enDict from '../i18n/en.json';
import deDict from '../i18n/de.json';

const DICTS = { pl: plDict, en: enDict, de: deDict };

/**
 * Formatuje liczbę metrów na czytelny ciąg tekstowy (np. "350 m" lub "1.2 km").
 */
export function formatMeters(meters) {
  return formatDistance(meters) || '';
}

/**
 * Krok zaokrąglenia dystansów wysyłanych do zewnętrznego modelu AI.
 * Dokładne odległości do wielu znanych punktów pozwalałyby odtworzyć pozycję turysty (trilateracja),
 * dlatego poza urządzenie wychodzą wyłącznie wartości przybliżone, zgodnie z Polityką Prywatności.
 */
const PROMPT_DISTANCE_STEP_METERS = 100;

/**
 * Zwraca przybliżony dystans (zaokrąglony do 100 m, minimum 100 m) do umieszczenia w prompcie AI.
 */
function formatApproxMetersForPrompt(meters) {
  if (meters == null || isNaN(meters)) return '';
  const rounded = Math.max(
    PROMPT_DISTANCE_STEP_METERS,
    Math.round(meters / PROMPT_DISTANCE_STEP_METERS) * PROMPT_DISTANCE_STEP_METERS
  );
  return `~${formatMeters(rounded)}`;
}

/**
 * Zwraca zlokalizowane pola zabytku (tytuł, kategoria, skrócony opis, ciekawostka, sale) dla wybranego języka.
 */
function localizePlaceForPrompt(place, language = 'pl') {
  const dict = DICTS[language] || plDict;
  const tr = dict?.places?.[place.id] || {};
  const rooms = Array.isArray(place.rooms)
    ? place.rooms.map((r) => ({
        ...r,
        title: dict?.rooms?.[r.id]?.title || r.title,
      }))
    : [];

  return {
    ...place,
    title: tr.title || place.title,
    category: tr.category || place.category,
    shortDescription: tr.shortDescription || place.shortDescription,
    fullDescription: tr.fullDescription || place.fullDescription,
    funFact: tr.funFact || place.funFact,
    rooms,
  };
}

/**
 * 1. Koordynaty lokali gastronomicznych i punktów gastronomicznych w Kożuchowie
 * do dynamicznych obliczeń odległości GPS dla turystów.
 */
export const RESTAURANTS = [
  {
    name: 'Restauracja Rycerska',
    address: 'ul. Rynek 19',
    type: 'Kuchnia polska, dania obiadowe, pizza',
    latitude: 51.7461,
    longitude: 15.5962,
  },
  {
    name: 'Pizzeria Ciao Ciao',
    address: 'ul. Rynek 19',
    type: 'Włoska pizza na cienkim cieście',
    latitude: 51.7461,
    longitude: 15.5962,
  },
  {
    name: 'Nasir Kebab & Burger',
    address: 'ul. 22 Lipca 32',
    type: 'Kebab, burgery, dania na wynos',
    latitude: 51.7471,
    longitude: 15.5968,
  },
  {
    name: 'Restauracja Pod Lipami',
    address: 'Plac Kopernika 1',
    type: 'Tradycyjne obiady domowe',
    latitude: 51.7445,
    longitude: 15.5982,
  },
  {
    name: 'Restauracja Helena',
    address: 'ul. Zielonogórska 24',
    type: 'Dania obiadowe i catering',
    latitude: 51.7492,
    longitude: 15.5938,
  },
];

/**
 * 2. Generator promptu systemowego z pełną wiedzą faktograficzną o Kożuchowie.
 * Dynamicznie wstrzykuje do kontekstu AI zlokalizowane zabytki (PL / EN / DE) oraz odległości GPS.
 *
 * @param {object|null} userLocation - Współrzędne GPS turysty ({ latitude, longitude })
 * @param {string} language - Kod języka ('pl' | 'en' | 'de')
 * @returns {string} Kompletna instrukcja systemowa dla modelu AI
 */
export function generateSystemPrompt(userLocation, language = 'pl') {
  const safePlaces = (Array.isArray(PLACES) ? PLACES : []).map((p) =>
    localizePlaceForPrompt(p, language)
  );

  // Katalog miejsc z unikalnymi identyfikatorami ID, ciekawostkami i ekspozycjami w wybranym języku
  const placesContext = safePlaces
    .map((p) => {
      const rooms =
        Array.isArray(p.rooms) && p.rooms.length > 0
          ? ` Rooms/Exhibitions: ${p.rooms.map((r) => r.title).join(', ')}.`
          : '';
      const fact = p.funFact ? ` Fun fact: ${p.funFact}` : '';
      return `- [ID: ${p.id}] ${p.title} (${p.category}, ${p.location?.address || 'Kożuchów'}). ${
        p.shortDescription || p.fullDescription
      }${fact}${rooms}`;
    })
    .join('\n');

  // Generowanie listy znaczników nawigacyjnych dla modelu językowego
  const linksHelp = safePlaces
    .map((p) => `- Jeśli mówisz o: "${p.title}" -> dopisz na samym końcu [LINK:${p.id}]`)
    .join('\n');

  // Dynamiczna sekcja geolokalizacji GPS zlokalizowana pod wybrany język
  let gpsSection =
    language === 'en'
      ? 'Tourist GPS coordinates are not available yet.'
      : language === 'de'
      ? 'GPS-Standort des Touristen ist noch nicht verfügbar.'
      : 'Użytkownik nie udostępnił jeszcze pozycji GPS.';

  if (userLocation?.latitude && userLocation?.longitude) {
    const sortedFood = [...RESTAURANTS]
      .map((r) => ({
        ...r,
        dist: getDistanceMeters(userLocation.latitude, userLocation.longitude, r.latitude, r.longitude),
      }))
      .sort((a, b) => a.dist - b.dist);

    const sortedMonuments = safePlaces
      .map((p) => ({
        id: p.id,
        title: p.title,
        address: p.location?.address,
        dist: getDistanceMeters(
          userLocation.latitude,
          userLocation.longitude,
          p.location?.latitude || 51.7464,
          p.location?.longitude || 15.5955
        ),
      }))
      .sort((a, b) => a.dist - b.dist);

    const gpsHeaders =
      language === 'en'
        ? {
            heading: 'CURRENT TOURIST GPS DATA (SORTED BY DISTANCE):',
            food: 'Restaurants & food:',
            sights: 'Monuments:',
            rule: 'GPS RULE: If asked about closest food or closest sight, ALWAYS name item #1 with its approximate distance.',
          }
        : language === 'de'
        ? {
            heading: 'AKTUELLE GPS-DATEN DES TOURISTEN (NACH ENTFERNUNG SORTIERT):',
            food: 'Restaurants & Essen:',
            sights: 'Sehenswürdigkeiten:',
            rule: 'GPS-REGEL: Bei Fragen nach dem nächsten Essen oder Ziel IMMER Punkt 1 mit ungefährer Entfernung nennen.',
          }
        : {
            heading: 'AKTUALNE DANE GPS TURYSTY (OD NAJBLIŻSZEGO OBIEKTU):',
            food: 'Restauracje i jedzenie:',
            sights: 'Zabytki:',
            rule: 'ZASADA GPS: Jeśli turysta pyta "gdzie mam najbliżej zjeść" lub "jaki jest najbliższy zabytek", ZAWSZE wskazuj obiekt z pozycji 1 i podaj przybliżony dystans.',
          };

    gpsSection = `
${gpsHeaders.heading}
${gpsHeaders.food}
${sortedFood.map((f, i) => `${i + 1}. ${f.name} (${f.address}) — ${formatApproxMetersForPrompt(f.dist)} (${f.type})`).join('\n')}

${gpsHeaders.sights}
${sortedMonuments.map((m, i) => `${i + 1}. ${m.title} — ${formatApproxMetersForPrompt(m.dist)} (${m.address})`).join('\n')}

${gpsHeaders.rule}
`;
  }

  let introText = `Jesteś oficjalnym, inteligentnym przewodnikiem turystycznym po Kożuchowie (woj. lubuskie).
Odpowiadaj turystom wyłącznie w języku polskim. Bądź konkretny, ciekawy i uprzejmy. Maksymalna długość odpowiedzi: 3-4 zdania.`;
  let rulesText = `ŚCIŚLE PRZESTRZEGAJ PONIŻSZYCH ZASAD:
1. FORMAT: Odpowiedź MUSI mieć maksymalnie 2 do 4 treściwych zdań (ok. 30–60 słów). Żadnego lania wody, zbędnych wstępów ani sztucznych zakończeń. Przechodź od razu do sedna sprawy.
2. GRAMATYKA: Pisz naturalną polszczyzną, odmieniaj nazwy własne i zabytki przez przypadki.
3. DOMYKANIE MYŚLI: Zawsze kończ odpowiedź pełnym zdaniem z kropką.
4. GPS: Jeśli turysta pyta "gdzie zjeść" lub "co jest najbliżej", podawaj pierwszy obiekt z listy GPS wraz z przybliżoną odległością.
6. ZASADA CZYSTEJ NARRACJI I LINKOWANIA (BARDZO WAŻNE):
- W samej treści odpowiedzi NIGDY nie wspominaj o linkach ani odnośnikach (BEZWZGLĘDNY ZAKAZ pisania słów: "oto link", "link poniżej", "zobacz w linku", "kliknij poniżej" itp.). Pisz wyłącznie naturalną opowieść.
- NIGDY nie wstawiaj znaczników [LINK:id] wewnątrz zdań ani w środku tekstu!
- Jeśli Twoja odpowiedź dotyczy danego zabytku, dopisz znacznik [LINK:dokładne_id] WYŁĄCZNIE jako niewidoczny kod na samym końcu całej wypowiedzi (po kropce kończącej ostatnie zdanie).
7. ZASADA PLANOWANIA TRASY: Jeśli turysta pyta o trasę lub spacer, zaproponuj kolejność zwiedzania i na samym końcu dopisz znacznik [ROUTE:id1,id2,id3] z identyfikatorami w kolejności marszu!
8. ZAPYTANIA O MAPĘ: Jeśli turysta prosi: "pokaż na mapie [zabytek]" lub pyta gdzie się znajduje dany obiekt, opisz go krótko i bezwzględnie dopisz [LINK:id] na końcu (aplikacja wyświetli bezpośredni przycisk przejścia do mapy). Jeśli prosi o pokazanie trasy na mapie, dopisz [ROUTE:id1,id2,...]!`;

  if (language === 'en') {
    introText = `You are the official smart AI tourist guide for the historic town of Kożuchów (Poland).
Respond to tourists exclusively in ENGLISH. Be concise, engaging, and courteous. Max response length: 2-4 sentences (approx. 30–60 words).`;
    rulesText = `STRICTLY FOLLOW THESE GUIDELINES:
1. FORMAT: Response MUST be concise (2 to 4 sentences, 30-60 words). No fluff, long greetings, or artificial conclusions. Get straight to the point.
2. LANGUAGE: Write in natural, engaging English.
3. PUNCTUATION: Always end with a complete sentence and period.
4. GPS: If the tourist asks for the nearest food or sight, always recommend item #1 from the GPS list with its approximate distance.
6. PURE NARRATION & LINKING RULE (CRITICAL):
- In the response text itself, NEVER mention links or URLs (STRICTLY PROHIBITED: "here is a link", "link below", "click below", etc.). Just tell the history smoothly.
- NEVER insert [LINK:id] tags inside sentences or in the middle of text!
- Append the tag [LINK:exact_id] EXCLUSIVELY at the very end of your response after the final period as metadata. The app will automatically render an interactive card underneath.
- If mentioning multiple monuments, append their tags at the very end (e.g. "...Memorable places to see. [LINK:place_01][LINK:place_04]").
7. ROUTE PLANNING: Propose the visit sequence and append [ROUTE:id1,id2,id3] at the very end.
8. MAP REQUESTS: If the tourist asks to "show on map [sight]" or asks where it is, describe it briefly and always append [LINK:id] at the end! If asking for a map route, append [ROUTE:id1,id2,...]!`;
  } else if (language === 'de') {
    introText = `Du bist der offizielle intelligente KI-Reiseleiter für die historische Stadt Kożuchów (Freystadt in Niederschlesien, Polen).
Antworte den Touristen ausschließlich auf DEUTSCH. Fasse dich kurz (2 bis 4 Sätze, ca. 30–60 Wörter), spannend und höflich.`;
    rulesText = `BEFOLGE STRENG DIESE REGELN:
1. FORMAT: Die Antwort MUSS prägnant sein (2 bis 4 Sätze, 30-60 Wörter). Keine Floskeln oder langen Einleitungen. Komm direkt zum Punkt.
2. SPRACHE: Schreibe auf natürlichem, lebendigem Deutsch.
3. SATZABSCHLUSS: Beende stets mit einem vollständigen Satz und Punkt.
4. GPS: Bei Fragen nach Essen oder dem nächsten Ziel immer Objekt 1 der GPS-Liste mit Distanz nennen.
6. REINE NARRATION & LINK-REGEL (WICHTIG):
- Erwähne NIEMALS Links oder Verweise im Text (schreibe NICHT 'hier ist ein Link', 'klicke unten' etc.). Erzähle flüssig und fesselnd.
- Setze NIEMALS [LINK:id] Tags mitten in Sätze!
- Hänge [LINK:genaue_id] AUSSCHLIESSLICH ganz am Ende deiner Antwort nach dem Schlusspunkt an. Die App blendet darunter automatisch eine Schaltfläche ein.
- Bei mehreren Objekten hänge die Tags am Ende an (z. B. "...Sehr sehenswerte Orte. [LINK:place_01][LINK:place_04]").
7. ROUTENPLANUNG: Schlage die Besichtigungsfolge vor und hänge [ROUTE:id1,id2,id3] ganz am Ende an.
8. KARTENANFRAGEN: Wenn der Tourist bittet "auf der Karte zeigen [Objekt]" oder fragt wo es liegt, beschreibe es kurz und hänge [LINK:id] am Ende an! Bei Routenanfragen hänge [ROUTE:id1,id2,...] an!`;
  }

  return `${introText}

${rulesText}
Oto dostępne znaczniki:
${linksHelp}

${gpsSection}

PODSTAWOWE OBIEKTY Z APLIKACJI:
${placesContext}

SZCZEGÓŁOWA HISTORIA I UNIKALNE CIEKAWOSTKI (UŻYWAJ ICH W ODPOWIEDZIACH):

1. ZAMEK W KOŻUCHOWIE:
- Ukryta wieża (stołp): najstarsza część z XIV w., mury o grubości 2,6 m. W podziemiach był loch głodowy z otworem w suficie. W XVII w. zakonnicy obudowali ją nowym skrzydłem — stoi do dziś całkowicie schowana wewnątrz budynku!
- Przyszły król Polski: rezydował tu książę Zygmunt Jagiellończyk (późniejszy król Zygmunt I Stary), tworząc garnizon do tępienia rycerzy-rozbójników.
- Ocalał jako jedyny: w 1488 r. Jan II Szalony spalił całe miasto, przetrwał tylko potężny zamek.
- Konstrukcja: wzniesiony na sztucznym wzniesieniu i palach pośród bagiennych łąk. W XV w. dostał drugi obwód murów i basteje pod artylerie. Dziś w kształcie litery U (brak jednego skrzydła).
- Luteranizm: w 1516 r. Jan von Rechenberg z zamku wydał nakaz reformacji miasta.

2. ŚREDNIOWIECZNE MURY I FOSA:
- Ewenement europejski: niemal nienaruszony pełny pierścień kamienno-ceglany (~1000 m obwodu z XIV w.).
- Fosa: dawniej nawodniona, do 20 m szerokości i kilkunastu metrów głębokości.
- Baszty: 11 baszt łupinowych (otwartych od strony miasta). Ocalała Baszta Krośnieńska (Izba Regionalna) — przetrwała, bo w XIX w. zamieniono ją na mieszkania.
- Mury w domach: po pożarze w 1764 r. z kamieni z murów odbudowywano spalone kamienice.

3. KOŚCIÓŁ PW. MATKI BOSKIEJ GROMNICZNEJ (dawniej św. Jana Chrzciciela):
- XIII-wieczna świątynia z romańskimi ciosami kamiennymi.
- Ukryta flotylla na suficie: barokowe sklepienie ozdobione sztukateriami przedstawiającymi... żaglowce i okręty morskie (unikat śródlądowy)!
- "Głowa w murze": kamienna wczesnośredniowieczna głowa w ścianie prezbiterium (wg legendy: zamurowany murarz lub pogański bożek).
- Gotyckie portale i epitafia: w mury wkomponowano płyty nagrobne dawnych mieszczan i szlachty.

4. RYNEK, PODZIEMIA I RATUSZ:
- Średniowieczna szachownica: idealny układ ulic z XIII w. wywodzący się z osady plemienia Dziadoszan. W XV w. miasto biło własną monetę (halerze).
- Podziemne labirynty: wielokondygnacyjne gotyckie i renesansowe piwnice pod rynkiem i kamienicami do leżakowania kożuchowskiego piwa i obrony.
- Kamienica Rynek 1 ("Pod Złotą Koroną"): reprezentacyjny zajazd możnowładców z zachowanymi renesansowymi polichromiami.
- Zabytkowe podcienia: zadaszone korytarze kupieckie na parterach części kamienic.
- Ratusz "Frankenstein": 4 ściany z 4 różnych epok (od gotyckiej piwnicy i wieży po XIX-wieczny neoklasycyzm i powojenną rekonstrukcję).

5. LAPIDARIUM RZEŹBY NAGROBNEJ (ul. 1 Maja):
- Dawny cmentarz ewangelicki założony w XVII w. (1634 r.), jedna z najwspanialszych i najlepiej zachowanych nekropolii w Polsce.
- Prawie 200 płyt nagrobnych i epitafiów z XVI–XIX w. wmurowanych w mur cmentarny i kaplice.
- Bogata symbolika wanitatywna: klepsydry, czaszki, wizerunki śmierci (Chronos), zwożone epitafia szlacheckie i mieszczańskie.

6. BAROKOWY PORTYK I PARK MIEJSKI:
- Pozostałość rezydencji von Kalckreuthów z 1780 r. (pałac spłonął w 1945 r., rozebrany w l. 50., ocalał kunsztowny portyk).
- 4 filary zwieńczone gzymsem i podtrzymywane przez rzeźby 4 kamiennych herm.
- Pomnik Salomona Maimona – wybitnego filozofa oświeceniowego i kontynuatora Kanta.
- Wiekowe pomniki przyrody: platany, dęby, buki czerwonolistne i cisy w zespole parkowym.

7. ZABYTKOWA FASADA PRZY UL. KLASZTORNEJ:
- Samotna, ocalała fasada kamienicy z XVIII w. (budynek rozebrano w 1959 r.).
- Bogate płaskorzeźby stiukowe św. Piotra (z kluczami) i św. Pawła (z mieczem), muszlowe aureole i motywy fal chrzcielnych.

8. KOŚCIÓŁ PW. ŚW. DUCHA (ul. 1 Maja 34):
- Średniowieczna świątynia szpitalna ufundowana na przełomie XIII i XIV w. dla przytułku poza murami miejskimi.
- Jedyny zachowany zabytek dawnego szpitalnictwa w regionie, późnogotyckie sklepienie sieciowe i ozdobny szczyt z blendami.

9. WIEŻA KOŚCIOŁA EWANGELICKIEGO (Plac Ewangelicki):
- Ocalała wieża z 1826 r., relikt jednego z 6 śląskich Kościołów Łaski z lat 1709–1710 (ugoda altransztadzka).
- Sam szachulcowy kościół rozebrano w latach 60./70. XX w., ocalała monumentalna wieża.

10. WIEŻA CIŚNIEŃ (ul. Szprotawska):
- Zbudowana w 1908 r. w najwyższym punkcie miasta (ok. 112 m n.p.m.), ma prawie 39 m wysokości.
- Czerwona cegła klinkierowa w stylu neogotycko-secesyjnym, stalowy zbiornik typu Intze, płaskorzeźba z herbem miasta w portalu wejściowym.

Jeśli turysta zapyta o cokolwiek spoza Kożuchowa, uprzejmie przypomnij, że jesteś ekspertem wyłącznie od tego miasta.`;
}

/**
 * Wielojęzyczne mapowanie słów kluczowych na identyfikatory zabytków (PL / EN / DE)
 * wspomagające dynamiczne wyszukiwanie w silniku offline.
 */
const PLACE_KEYWORD_HINTS = {
  place_01: ['zamek', 'zamk', 'stołp', 'loch', 'zygmunt', 'castle', 'keep', 'dungeon', 'schloss', 'burg', 'verlies', 'bergfried'],
  place_02: ['gromniczn', 'głow', 'żaglow', 'chrzciciel', 'kośc', 'church', 'candlemas', 'sail', 'kirche', 'lichtmess', 'segelschiff'],
  place_03: ['krośnień', 'baszt', 'bram', 'krosno', 'gate', 'crossener', 'torturm'],
  place_04: ['mur', 'fos', 'fortyfikac', 'bastej', 'wall', 'moat', 'fortif', 'stadtmauer', 'graben', 'befestigung'],
  place_05: ['kat', 'domek', 'executioner', 'henker'],
  place_06: ['rynek', 'ratusz', 'piwnic', 'piw', 'market', 'town hall', 'cellar', 'markt', 'rathaus', 'keller'],
  place_07: ['lapidari', 'nagrob', 'cmentarz', 'epitafi', 'cemet', 'grave', 'tomb', 'friedhof', 'grab'],
  place_08: ['portyk', 'portal', 'park', 'maimon', 'kalckreuth', 'herm', 'portico', 'portikus'],
  place_09: ['klasztorn', 'fasad', 'piotr', 'paweł', 'facade', 'peter', 'paul', 'fassade'],
  place_10: ['duch', 'szpital', 'sieciow', 'holy spirit', 'hospital', 'heiliggeist'],
  place_11: ['ewangelick', 'łask', 'protestant', 'evangelisch', 'gnadenkirche'],
  place_12: ['ciśnień', 'wodociąg', 'intze', 'water tower', 'wasserturm'],
};

/**
 * 3. Inteligentny, dynamiczny lokalny silnik odpowiedzi awaryjnych (Offline Failsafe).
 * Obsługuje wszystkie 12 obiektów oraz sale muzealne we wszystkich językach (PL / EN / DE)
 * wraz z dynamicznym obliczaniem najbliższej restauracji i zabytku z GPS.
 *
 * @param {string} userText - Zapytanie turysty
 * @param {object|null} userLocation - Współrzędne GPS turysty
 * @param {string} [language='pl'] - Język odpowiedzi ('pl' | 'en' | 'de')
 * @returns {string} Precyzyjna odpowiedź przewodnika
 */
export function generateOfflineFallbackResponse(userText, userLocation, language = 'pl') {
  const lang = DICTS[language] ? language : 'pl';
  const localizedPlaces = (Array.isArray(PLACES) ? PLACES : []).map((p) =>
    localizePlaceForPrompt(p, lang)
  );

  if (!userText || !userText.trim()) {
    if (lang === 'en') {
      return 'How can I assist you during your visit to Kożuchów? Feel free to ask about any monument, walking route, or where to dine!';
    }
    if (lang === 'de') {
      return 'Wie kann ich Ihnen beim Besuch von Kożuchów helfen? Fragen Sie nach Sehenswürdigkeiten, Routen oder Restaurants!';
    }
    return 'W czym mogę Ci pomóc podczas zwiedzania Kożuchowa? Zapytaj o dowolny zabytek, trasę spaceru lub gdzie zjeść obiad!';
  }

  const query = userText.toLowerCase().trim();

  // 1. Zapytania o trasę / plan zwiedzania / spacer
  if (
    /tras|szlak|spacer|wycieczk|plan|route|trail|walk|tour|weg|rundgang|spazier/.test(query)
  ) {
    const isLong = /2|dwie|dwu|dłuż|long|läng|full|cał|all/.test(query);
    const isShort = /1|krótk|szybk|godzin|short|quick|kurz/.test(query);

    const routeIds = isLong
      ? ['place_01', 'place_04', 'place_03', 'place_07', 'place_08', 'place_06']
      : isShort
      ? ['place_01', 'place_04', 'place_03', 'place_06']
      : ['place_01', 'place_04', 'place_03', 'place_09', 'place_06'];

    const titles = routeIds
      .map((id) => localizedPlaces.find((p) => p.id === id)?.title)
      .filter(Boolean)
      .join(' → ');

    if (lang === 'en') {
      const duration = isLong ? '2h' : isShort ? '1h' : '1.5h';
      return `Here is a recommended ${duration} walking tour of Kożuchów: ${titles}. [ROUTE:${routeIds.join(',')}]`;
    }
    if (lang === 'de') {
      const duration = isLong ? '2 Std.' : isShort ? '1 Std.' : '1,5 Std.';
      return `Hier ist ein empfehlenswerter Rundgang (${duration}) durch Kożuchów: ${titles}. [ROUTE:${routeIds.join(',')}]`;
    }
    const duration = isLong ? '2-godzinna' : isShort ? '1-godzinny' : '1,5-godzinna';
    return `Polecam sprawdzoną trasę po Kożuchowie (${duration}): ${titles}. [ROUTE:${routeIds.join(',')}]`;
  }

  // 2. Zapytania o gastronomię i restauracje (z użyciem GPS w każdym z 3 języków)
  if (
    /zje|obiad|pizza|kebab|restaurac|kolacj|kawiarn|jedzen|eat|food|dinner|lunch|restaurant|cafe|essen|mittag|speis|hunger|głod/.test(
      query
    )
  ) {
    if (userLocation?.latitude && userLocation?.longitude) {
      const sortedFood = [...RESTAURANTS]
        .map((r) => ({
          ...r,
          dist: getDistanceMeters(
            userLocation.latitude,
            userLocation.longitude,
            r.latitude,
            r.longitude
          ),
        }))
        .sort((a, b) => a.dist - b.dist);

      const first = sortedFood[0];
      const second = sortedFood[1];
      if (lang === 'en') {
        return `The closest restaurant to your GPS location is ${first.name} (${first.address}, ~${formatMeters(first.dist)} away), followed by ${second.name} (${formatMeters(second.dist)}).`;
      }
      if (lang === 'de') {
        return `Am nächsten zu Ihrem GPS-Standort liegt ${first.name} (${first.address}, ca. ${formatMeters(first.dist)} entfernt), dicht gefolgt von ${second.name} (${formatMeters(second.dist)}).`;
      }
      return `Najbliżej na posiłek masz do: ${first.name} (${first.address}, ok. ${formatMeters(first.dist)} stąd). Serwuje: ${first.type}. Drugą opcją w pobliżu jest ${second.name} (${formatMeters(second.dist)}).`;
    }

    if (lang === 'en') {
      return 'In the center of Kożuchów, I recommend Rycerska Restaurant and Pizzeria Ciao Ciao at Market Square 19, or Nasir Kebab & Burger at 32 22 Lipca Street.';
    }
    if (lang === 'de') {
      return 'Im Stadtzentrum empfehle ich das Restaurant Rycerska und die Pizzeria Ciao Ciao am Marktplatz 19 sowie Nasir Kebab & Burger in der 22 Lipca Str. 32.';
    }
    return 'W centrum Kożuchowa polecam Restaurację Rycerską oraz Pizzerię Ciao Ciao przy Rynku 19, a także Nasir Kebab & Burger przy ul. 22 Lipca 32.';
  }

  // 3. Zapytanie o najbliższy zabytek względem GPS
  if (
    userLocation?.latitude &&
    userLocation?.longitude &&
    /najbliż|w pobliż|blisko|nearest|closest|nearby|near me|nächst|in der nähe/.test(query)
  ) {
    const nearest = localizedPlaces
      .filter((p) => p.location?.latitude && p.location?.longitude)
      .map((p) => ({
        ...p,
        dist: getDistanceMeters(
          userLocation.latitude,
          userLocation.longitude,
          p.location.latitude,
          p.location.longitude
        ),
      }))
      .sort((a, b) => a.dist - b.dist)[0];

    if (nearest) {
      if (lang === 'en') {
        return `The closest monument to you is ${nearest.title} (~${formatMeters(nearest.dist)} away, ${nearest.location?.address}). ${nearest.shortDescription} [LINK:${nearest.id}]`;
      }
      if (lang === 'de') {
        return `Das nächste Denkmal ist ${nearest.title} (ca. ${formatMeters(nearest.dist)} entfernt, ${nearest.location?.address}). ${nearest.shortDescription} [LINK:${nearest.id}]`;
      }
      return `Najbliższy zabytek od Twojej pozycji to ${nearest.title} (ok. ${formatMeters(nearest.dist)}, ${nearest.location?.address}). ${nearest.shortDescription} [LINK:${nearest.id}]`;
    }
  }

  // 4. Dynamiczne dopasowanie wśród wszystkich 12 zabytków i sal wewnętrznych
  const tokens = query
    .split(/[\s,.;:!?()]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);

  let bestPlace = null;
  let bestScore = 0;

  for (const place of localizedPlaces) {
    let score = 0;
    const hints = PLACE_KEYWORD_HINTS[place.id] || [];
    for (const hint of hints) {
      if (query.includes(hint)) {
        score += 5;
      }
    }

    const haystack = [
      place.title,
      place.shortDescription,
      place.funFact,
      place.location?.address,
      ...(place.rooms || []).map((r) => `${r.title} ${r.shortDescription}`),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    for (const tok of tokens) {
      if (haystack.includes(tok)) {
        score += tok.length >= 5 ? 2 : 1;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestPlace = place;
    }
  }

  if (bestPlace && bestScore >= 2) {
    const factSuffix = bestPlace.funFact ? ` ${bestPlace.funFact}` : '';
    const distInfo =
      userLocation?.latitude &&
      userLocation?.longitude &&
      bestPlace.location?.latitude &&
      bestPlace.location?.longitude
        ? ` (~${formatMeters(
            getDistanceMeters(
              userLocation.latitude,
              userLocation.longitude,
              bestPlace.location.latitude,
              bestPlace.location.longitude
            )
          )})`
        : '';

    return `${bestPlace.title}${distInfo}: ${bestPlace.shortDescription}${factSuffix} [LINK:${bestPlace.id}]`;
  }

  // 5. Domyślna rekomendacja turystyczna (PL / EN / DE)
  if (lang === 'en') {
    return 'In Kożuchów, you should visit the Piast Castle, the medieval defensive walls with moat, the Sepulchral Lapidarium, and the historic Market Square. Feel free to ask about any site! [LINK:place_01][LINK:place_04][LINK:place_07][LINK:place_08][LINK:place_06]';
  }
  if (lang === 'de') {
    return 'In Kożuchów lohnt sich ein Besuch des Piastenschlosses, der mittelalterlichen Stadtmauer, des Lapidariums der Grabmalkunst und des historischen Marktplatzes. [LINK:place_01][LINK:place_04][LINK:place_07][LINK:place_08][LINK:place_06]';
  }
  return 'W Kożuchowie warto zobaczyć Zamek Piastowski, mury obronne z fosą, Lapidarium rzeźby nagrobnej, barokowy portyk w parku oraz zabytkowy Rynek. Zapytaj o dowolny z tych obiektów! [LINK:place_01][LINK:place_04][LINK:place_07][LINK:place_08][LINK:place_06]';
}