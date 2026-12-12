// src/data/places.js

/**
 * Główna baza danych obiektów historycznych i turystycznych w Kożuchowie.
 * Każdy obiekt posiada kanoniczny identyfikator kategorii (categoryId), co zapewnia
 * bezbłędne filtrowanie i dobór ikon na mapie niezależnie od języka interfejsu (PL / EN / DE).
 */
export const PLACES = [
  {
    id: 'place_01',
    qrCode: 'KZ-01-PLACE',
    categoryId: 'monuments',
    title: 'Zamek Kożuchów',
    category: 'Zabytki',
    shortDescription:
      'Zabytkowy zamek wybudowany w XIII–XIV w. przez Piastów głogowsko-żagańskich.',
    fullDescription:
      'Zamek w Kożuchowie – zabytkowa warownia wzniesiona w XIII–XIV w. w miejscu dawnego drewniano-ziemnego grodu przez Piastów głogowsko-żagańskich. Obiekt wybudowano na podwyższeniu i palach w podmokłym terenie, a wewnątrz jego skrzydeł ukryty jest XIV-wieczny cylindryczny stołp z lochami głodowymi. Rezydował tu książę Zygmunt Jagiellończyk (późniejszy król Zygmunt I Stary). Zamek przetrwał wielki pożar miasta w 1488 r. i do dziś stanowi serce militarnej historii regionu.',
    funFact:
      'Cylindryczna wieża obronna (stołp) o murach grubości 2,6 m jest całkowicie schowana wewnątrz nowożytnego skrzydła zamkowego – z zewnątrz jest niewidoczna!',
    location: {
      latitude: 51.747178839175255,
      longitude: 15.594875300472978,
      address: 'ul. Klasztorna',
    },
    openingHours: 'Całodobowo / Wnętrza: 09:00 - 17:00',
    visitDurationMin: 45,
    imageUri: require('../../assets/places/zamek_main.webp'),
    galleryImages: [
      require('../../assets/places/zamek1.webp'),
      require('../../assets/places/zamek2.webp'),
      require('../../assets/places/zamek3.webp'),
      require('../../assets/places/zamek4.webp'),
    ],
    isWheelchairAccessible: true,
    rooms: [
      {
        id: 'room_01',
        qrCode: 'KZ-01-ROOM',
        categoryId: 'monuments',
        title: 'Sala Rycerska',
        shortDescription: 'Główna sala reprezentacyjna z wystawą oręża i herbów rycerskich.',
        fullDescription:
          'Sala Rycerska w Zamku Kożuchowskim to reprezentacyjna przestrzeń przywołująca czasy militarnej potęgi dawnego Księstwa Głogowskiego oraz piastowskich tradycji obronnych. To właśnie tutaj koncentrowała się pamięć o garnizonie księcia Zygmunta Jagiellończyka, który z ramienia korony twardą ręką zwalczał grasujące w regionie bandy rycerzy-rozbójników. Ekspozycja łączy tradycje orężne, repliki dawnego uzbrojenia, pancerze, tarcze herbowe oraz historię niezłomnej obrony murów zamkowych podczas krwawego oblężenia przez wojska księcia Jana II Szalonego w 1488 roku.',
        funFact:
          'Podczas oblężenia w 1488 roku obrońcy zamku odpierali szturmy wojsk zaciężnych przez wiele tygodni mimo pożaru całego miasta.',
        imageUri: require('../../assets/places/zamek1.webp'),
        galleryImages: [],
        openingHours: '09:00 - 17:00 (Centrum Kultury „Zamek”)',
        visitDurationMin: 20,
        isWheelchairAccessible: false,
        location: {
          address: 'Zamek – I piętro',
        },
      },
      {
        id: 'room_02',
        qrCode: 'KZ-02-ROOM',
        categoryId: 'monuments',
        title: 'Izba Regionalna',
        shortDescription: 'Zbiory muzealne i pamiątki dawnych mieszkańców miasta.',
        fullDescription:
          'Izba Regionalna gromadzi zabytki kultury materialnej Kożuchowa i okolic: dawne dokumenty miejskie, unikalne narzędzia rzemieślnicze, relikty mennicy bijącej kożuchowskie halerze oraz przedwojenne kroniki.',
        funFact:
          'W średniowiecznym Kożuchowie działała własna mennica książęca i miejska wybijająca srebrne halerze!',
        imageUri: require('../../assets/places/zamek2.webp'),
        galleryImages: [],
        openingHours: '09:00 - 17:00 (Centrum Kultury „Zamek”)',
        visitDurationMin: 20,
        isWheelchairAccessible: true,
        location: {
          address: 'Zamek – Skrzydło wschodnie',
        },
      },
    ],
  },
  {
    id: 'place_02',
    qrCode: 'KZ-02-PLACE',
    categoryId: 'architecture',
    title: 'Kościół pw. Matki Boskiej Gromnicznej',
    category: 'Architektura',
    shortDescription: 'Monumentalna XIII-wieczna świątynia z kamienną głową i żaglowcami na suficie.',
    fullDescription:
      'Kościół pw. Matki Boskiej Gromnicznej (dawniej św. Jana Chrzciciela) to najstarsza budowla sakralna w Kożuchowie, wzniesiona w XIII wieku z romańskich ciosów kamiennych, a następnie rozbudowywana w stylach gotyckim i barokowym. W zewnętrzną ścianę prezbiterium wmurowana jest tajemnicza, wczesnośredniowieczna kamienna rzeźba – „Głowa w murze”, według podań przedstawiająca zmarłego murarza bądź dawnego pogańskiego idola. Po pożarze w połowie XVII stulecia świątynia otrzymała wspaniałe barokowe sklepienie kolebkowe z lunetami, na którym umieszczono niezwykłe jak na obiekt śródlądowy sztukaterie przedstawiające morskie okręty żaglowe i sceny żeglarskie. W zewnętrzne mury wtopiono również liczne renesansowe oraz barokowe płyty nagrobne dawnej szlachty i patrycjatu.',
    funFact:
      'Śródlądowy kościół na Środkowym Nadodrzu posiada na suficie barokową flotę morskich żaglowców – niezwykły motyw marynistyczny daleko od morza!',
    location: {
      latitude: 51.74578702547194,
      longitude: 15.593527151481563,
      address: 'Plac Matejki',
    },
    openingHours: 'Dni powszednie: 08:00 – 18:00\nNiedziele: 07:30 – 19:00',
    visitDurationMin: 35,
    imageUri: require('../../assets/places/church.webp'),
    galleryImages: [],
    isWheelchairAccessible: false,
  },
  {
    id: 'place_03',
    qrCode: 'KZ-03-PLACE',
    categoryId: 'monuments',
    title: 'Baszta Krośnieńska',
    category: 'Zabytki',
    shortDescription: 'Średniowieczna baszta bramna z XIV wieku o wysokości ponad 20 metrów.',
    fullDescription:
      'Baszta Krośnieńska to jedyna ocalała część z dawnych trzech potężnych zespołów bramnych Kożuchowa – rozebranych bram Żagańskiej oraz Głogowskiej. Wzniesiona w XIV wieku w ciągu kamiennych murów obronnych, osiąga ponad 20 metrów wysokości i zachowała oryginalne strzelnice kluczowe oraz szczelinowe. Przed całkowitą rozbiórką w XIX stuleciu uchroniło ją przekształcenie wnętrz na cele mieszkalne. Obiekt stanowił kluczowy element obrony północno-zachodniego odcinka fortyfikacji, a współcześnie służy celom wystawienniczym i mieści zbiory Izby Regionalnej.',
    funFact:
      'Baszta ocalała przed rozbiórką tylko dlatego, że w XIX wieku urządzono w niej mieszkania dla ubogich mieszczan!',
    location: {
      latitude: 51.746859,
      longitude: 15.593184,
      address: 'ul. Zielonogórska 8',
    },
    openingHours: 'Dostępna z zewnątrz całodobowo',
    visitDurationMin: 20,
    imageUri: require('../../assets/places/Baszta.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_04',
    qrCode: 'KZ-04-PLACE',
    categoryId: 'monuments',
    title: 'Mury obronne i fosa',
    category: 'Zabytki',
    shortDescription: 'Jeden z najlepiej zachowanych pełnych pierścieni fortyfikacji w Europie.',
    fullDescription:
      'Średniowieczne mury miejskie w Kożuchowie z końca XIII wieku to jeden z najpełniej zachowanych zespołów obwarowań w Polsce. Wzniesione z głazów narzutowych i łupku na zaprawie wapiennej. Obwód pierścienia wynosił ok. 1050 m (z kompleksem zamkowym aż 1300 m), a mury osiągały pierwotnie 8 m wysokości i niemal 2 m grubości. Miasto otaczała fosa o szerokości od 10 do 20 metrów, która po osuszeniu w XIX w. nie została zabetonowana i stanowi dziś malowniczy park spacerowy wzdłuż wałów. Na przełomie XV i XVI w. dodano drugi pas murów z bastejami przystosowanymi do broni palnej.',
    funFact:
      'Kożuchowski pierścień murów jest zachowany w ponad 90% – to jeden z najkompletniejszych zespołów obronnych w całej Europie Środkowej!',
    location: {
      latitude: 51.74598252356093,
      longitude: 15.593171537301748,
      address: 'ul. Bolesława Krzywoustego',
    },
    openingHours: 'Dostępne całodobowo (park miejski)',
    visitDurationMin: 40,
    imageUri: require('../../assets/places/Mury.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_05',
    qrCode: 'KZ-05-PLACE',
    categoryId: 'monuments',
    title: 'Domek kata',
    category: 'Zabytki',
    shortDescription: 'Średniowieczna baszta czatownicza wkomponowana w ciąg murów.',
    fullDescription:
      '„Domek kata” to dawna baszta wykuszowa w południowo-zachodniej linii murów miejskich (rejon ul. Szprotawskiej). Pierwotnie była to prostokątna, trzykondygnacyjna czatownia z kamienia polnego z otwartą ścianą od strony miasta, którą później zabudowano i przystosowano do celów mieszkalnych. Tradycja miejska łączy obiekt z mieszkaniem lub pracownią miejskiego kata, który ze względu na swój zawód musiał mieszkać w odosobnieniu na skraju grodu. Obiekt został poddany pracom rewitalizacyjnym, posiada m.in. makietę i ścieżkę dojściową.',
    funFact:
      'Miejski kat w dawnych wiekach zajmował się nie tylko egzekucjami i torturami, lecz także oczyszczaniem miasta i leczeniem złamań!',
    location: {
      latitude: 51.7443,
      longitude: 15.5966,
      address: 'ul. Szprotawska',
    },
    openingHours: 'Widoczny z zewnątrz całodobowo',
    visitDurationMin: 15,
    imageUri: require('../../assets/places/DomekKata.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_06',
    qrCode: 'KZ-06-PLACE',
    categoryId: 'architecture',
    title: 'Rynek i Ratusz',
    category: 'Architektura',
    shortDescription: 'Średniowieczny rynek szachownicowy i ratusz łączący 4 epoki stylu.',
    fullDescription:
      'Kożuchowski Rynek zachował nienaruszony XIII-wieczny szachownicowy układ urbanistyczny z czasów lokacji miejskiej. W centrum wznosi się Ratusz wzniesiony pierwotnie w 1489 roku po wielkim pożarze miasta. Po kolejnych zniszczeniach został przebudowany w XIX w. w stylu nawiązującym do szkoły Karla Friedricha Schinkla, a po wojnie odbudowany z wyeksponowaniem gotyckich partii: smukłej wieży, ostrołukowych portali oraz gotyckich piwnic. Otaczające rynek kamienice kryją w sobie wielopoziomowe renesansowe i gotyckie piwnice, w których niegdyś leżakowało słynne piwo kożuchowskie.',
    funFact:
      'Kożuchowskie piwo było w XV wieku tak cenione, że eksportowano je na dwory książęce do Głogowa i Wrocławia!',
    location: {
      latitude: 51.745283,
      longitude: 15.594627,
      address: 'Rynek',
    },
    openingHours: 'Rynek: całodobowo / Ratusz: w dni robocze 07:30 - 15:30',
    visitDurationMin: 30,
    imageUri: require('../../assets/places/R.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_07',
    qrCode: 'KZ-07-PLACE',
    categoryId: 'memorials',
    title: 'Lapidarium rzeźby nagrobnej',
    category: 'Miejsca pamięci',
    shortDescription: 'Unikatowa w skali Polski nekropolia z prawie 200 renesansowymi i barokowymi płytami.',
    fullDescription:
      'Lapidarium w Kożuchowie – dawny cmentarz ewangelicki założony w XVII w. przy ul. 1 Maja. Należy do najwspanialszych i najlepiej zachowanych tego typu zabytków w Polsce. W mur obwodowy oraz ściany kaplic wmurowano niemal 200 zabytkowych płyt nagrobnych i epitafiów z XVI, XVII, XVIII i XIX stulecia. Miejsce zachwyca niezwykłym bogactwem ornamentyki, detali kamieniarskich i symboliki wanitatywnej, m.in. klepsydr, czaszek oraz personifikacji śmierci. Zwiedzanie możliwe jest po wcześniejszym umówieniu z przewodnikiem Centrum Kultury „Zamek”.',
    funFact:
      'To jedno z najlepiej zachowanych i najbogatszych lapidariów protestanckich w Europie Środkowej!',
    location: {
      latitude: 51.743668,
      longitude: 15.589487,
      address: 'ul. 1 Maja (przy Cmentarzu Komunalnym)',
    },
    openingHours: 'Otwarte w ciągu dnia (08:00 - zmierzch)',
    visitDurationMin: 35,
    imageUri: require('../../assets/places/Lapidarium.webp'),
    galleryImages: [require('../../assets/places/Lapidarium_gal1.webp')],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_08',
    qrCode: 'KZ-08-PLACE',
    categoryId: 'nature',
    title: 'Barokowy portyk i Park Miejski',
    category: 'Parki i Przyroda',
    shortDescription: 'Zabytkowy portyk pałacowy z 1780 r. z rzeźbami herm oraz pomnik filozofa S. Maimona.',
    fullDescription:
      'Barokowy portyk filarowy w Parku Miejskim to jedyna ocalała część klasycystyczno-barokowego pałacu wzniesionego w 1780 roku przez arystokratyczną rodzinę von Kalckreuth. Cztery masywne filary wieńczy profilowany gzyms podtrzymywany przez kunsztownie wykute kamienne rzeźby czterech herm. W otaczającym malowniczym parku dworskim znajduje się pomnik Salomona Maimona – wybitnego filozofa, komentatora Immanuela Kanta, który spędził tu ostatnie lata życia – a także liczne wiekowe pomniki przyrody: platany, dęby, buki czerwonolistne i cisy.',
    funFact:
      'Pochowany w Kożuchowie Salomon Maimon był jednym z najwnikliwszych krytyków i komentatorów filozofii Immanuela Kanta!',
    location: {
      latitude: 51.747194,
      longitude: 15.598859,
      address: 'Park Miejski (od ul. Spacerowej)',
    },
    openingHours: 'Dostępny całodobowo (park miejski)',
    visitDurationMin: 30,
    imageUri: require('../../assets/places/BarokowyPortal.webp'),
    galleryImages: [
      require('../../assets/places/ParkPortyk.webp'),
      require('../../assets/places/PomnikFilozofa.webp'),
    ],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_09',
    qrCode: 'KZ-09-PLACE',
    categoryId: 'architecture',
    title: 'Zabytkowa fasada kamienicy',
    category: 'Architektura',
    shortDescription: 'Ocalała rokokowo-barokowa fasada z XVIII w. z płaskorzeźbami św. Piotra i Pawła.',
    fullDescription:
      'Unikalna, wolnostojąca fasada mieszczańskiej kamienicy z XVIII wieku, zlokalizowana przy ulicy Klasztornej wiodącej z Rynku pod bramę Zamku. Sam budynek uległ zniszczeniu po II wojnie światowej i został rozebrany w 1959 roku, pozostawiając jedynie kunsztowną ścianę frontową. Elewację zdobią stiukowe płaskorzeźby przedstawiające św. Piotra z kluczami oraz św. Pawła z mieczem, których aureole uformowano w kształt wielkich muszli. Fryz dekorują subtelne motywy fal nawiązujące do chrztu. Fasada została poddana gruntownej renowacji w 2006 roku.',
    funFact:
      'Fasada stoi samotnie niczym teatralna kurtyna – za nią znajduje się zielony skwer!',
    location: {
      latitude: 51.74665,
      longitude: 15.59542,
      address: 'ul. Klasztorna',
    },
    openingHours: 'Widoczna z zewnątrz całodobowo',
    visitDurationMin: 15,
    imageUri: require('../../assets/places/KlasztornaFasada.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_10',
    qrCode: 'KZ-10-PLACE',
    categoryId: 'architecture',
    title: 'Kościół pw. Św. Ducha',
    category: 'Architektura',
    shortDescription: 'Gotycka świątynia szpitalna z XIV w. ze sklepieniem sieciowym.',
    fullDescription:
      'Kościół filialny pw. Świętego Ducha to cenna gotycka świątynia ufundowana na przełomie XIII i XIV wieku (pierwsza wzmianka z 1320 r.) jako kościół szpitalny przy ówczesnym przytułku dla chorych i ubogich na przedmieściu żagańskim. Jest to jedyny zachowany w całym regionie obiekt ściśle powiązany ze średniowiecznym szpitalnictwem. Wzniesiony z kamienia polnego i cegły, w XVI wieku otrzymał w prezbiterium wspaniałe późnogotyckie sklepienie sieciowe oraz ozdobny szczyt wschodni z blendami.',
    funFact:
      'Średniowieczne szpitale nie leczyły tak jak dziś, lecz służyły jako schroniska i przytułki dla pielgrzymów, chorych i ubogich!',
    location: {
      latitude: 51.74452,
      longitude: 15.59158,
      address: 'ul. 1 Maja 34',
    },
    openingHours: 'Dostępny z zewnątrz całodobowo / Wnętrza podczas nabożeństw',
    visitDurationMin: 20,
    imageUri: require('../../assets/places/KosciolSwDucha.webp'),
    galleryImages: [],
    isWheelchairAccessible: false,
  },
  {
    id: 'place_11',
    qrCode: 'KZ-11-PLACE',
    categoryId: 'monuments',
    title: 'Wieża kościoła ewangelickiego',
    category: 'Zabytki',
    shortDescription: 'Historyczna wieża z 1826 r. – relikt ewangelickiego Kościoła Łaski z XVIII w.',
    fullDescription:
      'Wieża na Placu Ewangelickim to jedyna ocalała pozostałość jednego z sześciu śląskich Kościołów Łaski, na których budowę zezwolił cesarz Józef I Habsburg w 1709 roku na mocy ugody altransztadzkiej. Sama świątynia była szachulcową budowlą wzniesioną w latach 1709–1710, a wysoką wieżę dobudowano w 1826 roku. Po II wojnie światowej świątynia popadła w ruinę i została rozebrana w latach 60./70. XX wieku, a ocalałą wieżę zabezpieczono jako trwałą pamiątkę protestanckiej przeszłości Kożuchowa.',
    funFact:
      'Kościół Łaski w Kożuchowie był jednym z zaledwie 6 takich protestanckich kościołów dozwolonych przez cesarza na całym Śląsku!',
    location: {
      latitude: 51.743083,
      longitude: 15.59325,
      address: 'Plac Ewangelicki',
    },
    openingHours: 'Widoczna z zewnątrz całodobowo',
    visitDurationMin: 20,
    imageUri: require('../../assets/places/WiezaEwangelicka.webp'),
    galleryImages: [],
    isWheelchairAccessible: true,
  },
  {
    id: 'place_12',
    qrCode: 'KZ-12-PLACE',
    categoryId: 'architecture',
    title: 'Wieża ciśnień',
    category: 'Architektura',
    shortDescription: 'Zabytkowa wieża wodociągowa z 1908 r. na najwyższym wzniesieniu miasta.',
    fullDescription:
      'Kożuchowska wieża ciśnień to monumentalny zabytek techniki wzniesiony w 1908 roku w najwyższym punkcie topograficznym miasta (ok. 112 m n.p.m.). Mierząca blisko 39 metrów budowla z czerwonej cegły klinkierowej łączy formy neogotyckie z motywami wczesnej secesji. Posiada stalowy zbiornik wodny typu Intze oraz stożkowy dach kryty ceramiczną dachówką. W ozdobnym tympanonie wejściowym umieszczono płaskorzeźbę herbu Kożuchowa oraz datę wzniesienia. Wieża do dziś stanowi charakterystyczną dominantę w sylwecie miasta.',
    funFact:
      'Dzięki usytuowaniu na wzgórzu ciśnienie w miejskich wodociągach wytwarzano czysto grawitacyjnie bez użycia pomp elektrycznych!',
    location: {
      latitude: 51.74175,
      longitude: 15.596444,
      address: 'ul. Szprotawska',
    },
    openingHours: 'Widoczna z zewnątrz całodobowo',
    visitDurationMin: 15,
    imageUri: require('../../assets/places/WiezaCisnien.webp'),
    galleryImages: [
      require('../../assets/places/231.webp'),
    ],
    isWheelchairAccessible: true,
  },
];
