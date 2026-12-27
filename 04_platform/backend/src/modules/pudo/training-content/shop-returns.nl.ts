import type { TrainingWords } from '../training.types';

/** The Shop app, module 2, in Dutch: a translation of shop-returns.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Een pakket dat niemand ophaalt, en een pakket dat teruggaat',
  summary: 'Wat er gebeurt met een pakket dat langer dan de gratis tijd op je schap ligt, wat de ontvanger kan antwoorden, wat je ontvangt en houdt, en hoe je omgaat met goederen die teruggaan naar hun afzender of aan een deur worden geweigerd.',
  pages: {
    free: {
      title: 'Drie gratis dagen op je schap',
      body: 'Een pakket om op te halen ligt drie dagen gratis op je schap, vanaf het moment dat het daar wordt neergelegd. De ontvanger hoort het in de SeeBuyGet-app, en krijgt na een dag nog één herinnering. Niemand krijgt ooit een sms over een pakket. Na drie dagen is de gratis tijd voorbij, en het pakket blijft van de ontvanger.',
      steps: [
        'Open “Meegeven”. “Wacht om te worden opgehaald” toont elk pakket op je schap, met zijn plek en sinds wanneer.',
        'Bij een pakket dat er langer dan drie dagen ligt, staat “voorbij de gratis termijn”.',
        'Bovenaan de app worden ze ook geteld, bijvoorbeeld “2 wachten te lang”.',
      ],
      remember: 'Drie dagen zijn gratis; daarna wacht het pakket verder, en het blijft van de ontvanger.',
    },
    late: {
      title: 'Laat opgehaald: eerst de extra dagen',
      body: 'Na de gratis termijn wordt er niets afgenomen: het pakket blijft op zijn plek, en de code van de ontvanger opent het nog steeds. Vanaf dan kost elke dag dat het wacht een klein bedrag dat SeeBuyGet vaststelt, voor hoogstens 14 dagen en nooit meer dan wat de reis van het pakket kostte. De app van de ontvanger toont hetzelfde bedrag. De ontvanger betaalt het jou contant, en je winkel houdt het: het gaat niet van je tegoed af. Vraagt het scherm “Hoe wordt het betaald?”, dan kan het ook per telefoon of QR-code, en komt het op je tegoed.',
      steps: [
        'Vraag om de code, scan of typ hem, en tik op “Zoek het pakket”, zoals altijd.',
        'Boven de knop om mee te geven staat “Ontvang … voor de extra dagen”.',
        'Ontvang dat bedrag eerst contant. Je winkel mag het houden.',
        'Geef het pakket daarna mee: “Meegeven — alles goed”, of “Bevestig de overdracht” bij een code van vier cijfers.',
      ],
      remember: 'Een late ontvanger haalt nog steeds op met de eigen code; het geld voor de extra dagen komt eerst.',
    },
    word: {
      title: 'Een berichtje van jou',
      body: 'Het netwerk herinnert een ontvanger één keer in de gratis dagen, zegt het wanneer de gratis tijd voorbij is, en zegt het nog eens voordat het pakket naar medewerkers van SeeBuyGet gaat. Daartussen ben jij het. Naast elk pakket onder “Wacht om te worden opgehaald” staat “Bericht”: daarmee schrijf je de klant binnen SeeBuyGet. Het bereikt alleen een klant die met het opgegeven telefoonnummer is ingelogd in de SeeBuyGet-app; is er niemand te bereiken, dan zegt de app dat.',
      steps: [
        'Zoek het pakket onder “Wacht om te worden opgehaald”: wat het langst wacht, staat bovenaan.',
        'Tik ernaast op “Bericht”, en zeg wanneer je open bent, of dat het hier al een tijdje ligt.',
        'Schrijf nooit een code in een bericht: de ontvanger heeft de code in de eigen app.',
      ],
      remember: 'SeeBuyGet stuurt nooit een sms over een pakket: jij schrijft via de app.',
    },
    answers: {
      title: 'Wat de ontvanger kan antwoorden',
      body: 'Is de gratis tijd voorbij, dan krijgt de ontvanger een melding in de SeeBuyGet-app: “Je afhaaltijd is verlopen”. Daarin staat dat het pakket nog van de ontvanger is, wat het bewaren tot nu toe kost, en vier antwoorden.',
      steps: [
        '“Ik kom eraan — bewaar het voor mij”: drie dagen erbij, de eerste keer gratis. Een tweede keer worden die dagen aan je balie betaald. Hoe dan ook krijgt je winkel betaald voor de extra dagen die tot dan zijn geteld.',
        '“Iemand anders haalt het op”: de ontvanger noemt iemand en geeft die een code die begint met COL-. Die code opent het pakket, en de eigen code van de ontvanger ook.',
        '“Ik wil het niet”: de ontvanger doet afstand van het pakket. Het blijft op zijn plek tot medewerkers van SeeBuyGet het afsluiten, en je bel zegt het je.',
        '“Dit heb ik nooit besteld”: medewerkers van SeeBuyGet horen het, en zoeken het uit. Er is geen afstand gedaan, en het pakket blijft op zijn plek.',
      ],
      remember: 'Wat de ontvanger ook antwoordt, het pakket blijft op zijn plek tot het is opgehaald of de medewerkers het afsluiten.',
    },
    giveup: {
      title: 'Niemand anders kan er afstand van doen',
      body: 'De goederen zijn van degene voor wie ze bedoeld zijn. Alleen die persoon kan er afstand van doen, in de eigen app: niet de afzender, niet de webwinkel, en niet jij. Een pakket waarvan afstand is gedaan, komt op een lijst die medewerkers van SeeBuyGet afwerken, en een pakket waarvan de ontvanger 14 dagen na de gratis tijd niet heeft geantwoord ook. Zij sluiten het af volgens de regels van je land, en je winkel wordt betaald voor de dagen dat het pakket er lag. Hun melding zegt dan wat je met de doos doet: staat de regel van je land voor zulke goederen nog niet in SeeBuyGet, laat hem dan op zijn plek liggen, nog altijd van de eigenaar; staat hij er wel, geef hem dan aan de volgende chauffeur die een zak naar de hub brengt, aan hem uitgescand op “Overdragen aan de bus”, of zet hem apart tot medewerkers hem ophalen. Je bel zegt het bij elke stap, en elke melding opent waar je het doet.',
      steps: [
        'Laat het pakket op zijn plek tot het uit “Wacht om te worden opgehaald” verdwijnt.',
        'Verkoop het nooit, open het nooit, gooi het nooit weg en geef het aan niemand zonder code.',
        'Zegt iemand aan je balie het eigen pakket niet te willen? Is de gratis tijd voorbij, dan beantwoordt die persoon de melding in de eigen SeeBuyGet-app, onder Mijn pakketten.',
        'Sluiten medewerkers het af, doe dan met de doos wat hun melding zegt, en niets anders.',
      ],
      remember: 'Alleen de eigenaar kan afstand doen van een pakket, en alleen medewerkers van SeeBuyGet sluiten het af.',
    },
    closed: {
      title: 'Tijdelijk sluiten zet de klok stil',
      body: 'Is je winkel gesloten met “Tijdelijk sluiten”, dan kan niemand iets ophalen. De gratis dagen van de pakketten op je schap lopen dan niet door, en er worden geen extra dagen geteld. Er worden geen klanten en bussen meer naar je gestuurd, en de ontvangers van de pakketten op je schap krijgen bericht. Open je weer, dan komt de tijd dat je dicht was er weer bij.',
      steps: [
        'Tik in “Mijn winkel” op “Tijdelijk sluiten”, en dan op “Ja, tijdelijk sluiten”.',
        'Houd de pakketten op je schap veilig zolang je dicht bent: je blijft er zelf voor zorgen.',
        'Weer aan het werk? Tik op “Winkel heropenen”: de gratis dagen lopen verder waar ze stopten.',
      ],
      remember: 'Sluit in de app, niet alleen de deur: dan staat de klok stil voor je klanten.',
    },
    wayback: {
      title: 'Goederen die teruggaan naar hun afzender',
      body: 'Trekken medewerkers van SeeBuyGet het pakket van een persoon in bij een hub, dan komt het terug naar de winkel waar het is afgegeven, onder een nieuw nummer op een nieuw label. Het is gericht aan de afzender, die het ophaalt met een code van vier cijfers uit de SeeBuyGet-app en de weg terug contant aan je balie betaalt. Het pakket van een webwinkel dat bij een hub is teruggeroepen, kan op dezelfde manier terugkomen: de webwinkel betaalt ervoor, en haalt het op met zijn eigen code. Vraagt het scherm “Hoe wordt het betaald?”, bied dan eerst per telefoon of QR-code aan: dat geld gaat naar SeeBuyGet zelf, en je neemt geen contant geld aan.',
      steps: [
        'Typ de code van vier cijfers van de afzender in “Meegeven” en tik op “Zoek het pakket”; scan dan het label van het pakket en tik nog eens op “Zoek het pakket”.',
        'Op het scherm staat “Ontvang … contant: de weg terug”. Ontvang dat geld eerst.',
        'Het bedrag gaat van je tegoed af zodra je het pakket meegeeft. Is je tegoed te laag, dan vraagt de app je eerst op te waarderen.',
        'Controleer de code en tik op “Bevestig de overdracht”.',
      ],
      remember: 'Goederen die terugkomen, geef je mee zoals elk pakket: de code, en eerst het geld.',
    },
    refused: {
      title: 'Vracht geweigerd aan de deur: de afzender beslist',
      body: 'Een lading die je vanaf je balie hebt geplaatst, kan aan de deur van de ontvanger worden geweigerd, helemaal of gedeeltelijk. De goederen zijn van de afzender, dus de afzender beslist waar ze naartoe gaan en betaalt het vervoer; bij een lading die jij hebt geplaatst, is dat je winkel. De chauffeur houdt de goederen tot jij het zegt. Komt er binnen 48 uur geen antwoord, dan gaan ze terug naar waar ze zijn opgehaald, op jouw kosten.',
      steps: [
        'Open “Vracht”. Bij de lading staat “Geweigerd aan de deur: zeg vóór … waar de goederen naartoe gaan.”',
        'Heb je de lading voor een klant geboekt, vraag die dan waar de goederen heen moeten.',
        'Kies “Terug naar …”, “Naar een andere plek” of “Afstand doen”. Terug of ergens anders heen: de chauffeur brengt ze als een nieuwe lading, tegen de prijs van het eigen voertuig.',
        'Bevestig in het venster: “Terugbrengen”, “Stuur ze daarheen” of “Afstand doen”. Bij afstand mag de ontvanger ze houden, of de vervoerder voert ze af op jouw kosten.',
      ],
      remember: 'Geweigerde goederen: de afzender beslist waar ze naartoe gaan, en betaalt het vervoer.',
    },
  },
  scenes: {
    late: {
      situation: 'Amina komt vijf dagen nadat haar pakket op je schap is gelegd, met haar code. Op het scherm staat “Ontvang … voor de extra dagen”, met een bedrag. Ze zegt dat niemand haar iets heeft verteld, en vraagt of je het wilt laten zitten.',
      options: {
        waive: {
          say: 'Geef het pakket mee en laat de extra dagen zitten.',
          then: 'In het dossier staat dat de extra dagen aan je balie zijn betaald, dus niemand betaalt je winkel er later nog voor. Dat geld ben je gewoon kwijt.',
        },
        cash: {
          say: 'Ontvang het bedrag op het scherm contant, en geef het pakket daarna mee.',
          then: 'Amina betaalt wat haar eigen app haar liet zien, en je winkel houdt het. Haar pakket lag al die tijd veilig op zijn plek.',
        },
        gone: {
          say: 'Zeg dat het pakket niet meer van haar is, omdat de gratis tijd voorbij is.',
          then: 'Dat klopt niet: de goederen zijn nog van haar, en haar code opent het pakket nog steeds. Ze vertrekt zonder wat van haar was.',
        },
      },
      rule: 'Na de gratis termijn is het pakket nog steeds van de ontvanger. Ontvang eerst het geld voor de extra dagen, en geef het dan mee.',
    },
    throw: {
      situation: 'Een pakket ligt al drie weken op zijn plek, voorbij de gratis termijn. Je schap is bijna vol. Een buurman zegt dat winkels zulke pakketten gewoon verkopen, of weggooien.',
      options: {
        keep: {
          say: 'Laat het op zijn plek. Het gaat alleen weg met zijn code, of als medewerkers van SeeBuyGet het afsluiten.',
          then: 'De goederen blijven veilig voor hun eigenaar. Doet de ontvanger er afstand van, of antwoordt hij nooit, dan gaat het naar medewerkers van SeeBuyGet. Zij sluiten het af volgens de regels van je land, en betalen je winkel voor de dagen dat het er lag.',
        },
        sell: {
          say: 'Verkoop het, en houd het geld voor de plek.',
          then: 'De goederen waren nooit van jou. Het dossier toont dat het pakket op jouw plek lag, en je winkel moet ervoor instaan.',
        },
        open: {
          say: 'Open het om te zien of het de moeite waard is om te bewaren.',
          then: 'Je hebt het pakket van iemand anders geopend. Wat er later ontbreekt, komt voor rekening van je winkel.',
        },
      },
      rule: 'Een pakket dat niemand ophaalt, is nog steeds van iemand. Het blijft op zijn plek tot het is opgehaald of medewerkers van SeeBuyGet het afsluiten.',
    },
    proxy: {
      situation: 'Een buur komt voor het pakket van Amina. De buur zegt door Amina in haar app te zijn genoemd, en laat een code zien die begint met COL-.',
      options: {
        refuse: {
          say: 'Weiger: alleen Amina mag haar eigen pakket ophalen.',
          then: 'Amina heeft deze persoon in haar app genoemd, en de code is voor die persoon gemaakt. De buur vertrekt zonder het pakket, en het wacht langer op je schap.',
        },
        phone: {
          say: 'Geef het mee zonder de code, omdat de buur de naam van Amina en het nummer van het pakket kent.',
          then: 'Iedereen kan een naam en een nummer kennen. Zonder de code kan niemand laten zien wie het pakket heeft meegenomen.',
        },
        code: {
          say: 'Typ de code, tik op “Zoek het pakket” en geef het mee zoals altijd.',
          then: 'De code opent het pakket, en het dossier toont dat het is opgehaald door de persoon die Amina noemde. Geld voor extra dagen ontvang je eerst, zoals altijd.',
        },
      },
      rule: 'Een code van de ontvanger opent het pakket voor de persoon die de ontvanger noemde. Geef nooit iets mee zonder code.',
    },
    wayback: {
      situation: 'Het pakket van Peter is bij een hub ingetrokken en teruggekomen naar je winkel. Peter komt met de code van vier cijfers uit zijn app. Op het scherm staat “Ontvang … contant: de weg terug”. Peter zegt dat hij al heeft betaald toen hij het verstuurde.',
      options: {
        cash: {
          say: 'Ontvang het bedrag op het scherm contant, en bevestig daarna de overdracht.',
          then: 'De weg terug is een eigen reis, en de afzender betaalt die. Het bedrag gaat van je tegoed af zodra je het meegeeft, en het geld in je hand dekt dat.',
        },
        free: {
          say: 'Geef het mee zonder geld: hij heeft al een keer betaald.',
          then: 'Je tegoed wordt voor de weg terug belast zodra je het meegeeft, wat je ook hebt ontvangen. Je betaalt het uit eigen zak.',
        },
        later: {
          say: 'Geef het mee, en laat hem de volgende keer betalen.',
          then: 'Je tegoed wordt nu belast. Komt hij niet terug, dan ben jij het geld kwijt.',
        },
      },
      rule: 'Goederen die teruggaan naar hun afzender: eerst het geld voor de weg terug, dan de code en de overdracht.',
    },
    refused: {
      situation: 'Je hebt aan je balie vracht geboekt voor een klant. Onder “Vracht die je hebt geplaatst” staat bij de lading nu “Geweigerd aan de deur: zeg vóór … waar de goederen naartoe gaan.” De klant die het boekte, staat aan je balie.',
      options: {
        nothing: {
          say: 'Doe niets: de chauffeur probeert het morgen opnieuw aan de deur.',
          then: 'De chauffeur houdt de goederen en wacht op een antwoord. Komt dat niet op tijd, dan gaan ze terug naar waar ze zijn opgehaald, op jouw kosten.',
        },
        giveup: {
          say: 'Tik op “Afstand doen”, zodat niemand ergens voor hoeft te betalen.',
          then: 'Er wordt niets vervoerd, maar de afzender is de goederen kwijt: de ontvanger mag ze houden, of de vervoerder voert ze af, en de kosten daarvan zijn voor jou.',
        },
        ask: {
          say: 'Vraag de klant waar de goederen heen moeten, en kies dat vóór de getoonde tijd.',
          then: 'De chauffeur brengt ze waarheen de afzender zegt, als een nieuwe lading tegen de prijs van het eigen voertuig. De afzender heeft beslist, en betaalt het vervoer.',
        },
      },
      rule: 'Geweigerde goederen zijn van de afzender: de afzender beslist waar ze naartoe gaan, en betaalt het vervoer.',
    },
    closed: {
      situation: 'Er is een begrafenis in je familie en je moet drie dagen dicht. Er liggen vijf pakketten op je schap om op te halen.',
      options: {
        away: {
          say: 'Doe de deur op slot en hang er een briefje op.',
          then: 'Voor de app is je winkel nog open. De gratis dagen van de pakketten lopen af, de extra dagen gaan tellen, en ontvangers staan voor een dichte deur.',
        },
        close: {
          say: 'Tik in “Mijn winkel” op “Tijdelijk sluiten”, en dan op “Ja, tijdelijk sluiten”.',
          then: 'Er worden geen klanten en bussen meer naar je gestuurd, en de gratis dagen staan stil. Open je weer, dan komt de gesloten tijd erbij, en de ontvangers krijgen bericht.',
        },
        move: {
          say: 'Breng de pakketten voor die drie dagen naar de winkel van een vriend in de buurt.',
          then: 'Een pakket wordt alleen meegegeven in de winkel waarheen het is gestuurd: de app van de andere winkel kan het niet meegeven, en de goederen zijn uit jouw zorg.',
        },
      },
      rule: 'Sluit in de app, niet alleen de deur: dan staan de gratis dagen van je pakketten stil tot je weer opent.',
    },
  },
  questions: {
    free: {
      ask: 'Hoe lang ligt een pakket om op te halen gratis op je schap?',
      options: {
        three: 'Drie dagen vanaf het moment dat het op het schap ligt.',
        seven: 'Zeven dagen, of langer als de ontvanger om meer tijd vraagt.',
        one: 'Eén dag, daarna gaat het terug naar de afzender.',
      },
      why: 'De gratis tijd is drie dagen vanaf het moment dat het pakket op je schap ligt. Daarna is het nog steeds van de ontvanger, en kost elke extra dag een klein bedrag.',
    },
    remind: {
      ask: 'Hoe wordt een ontvanger herinnerd aan een pakket dat op je schap wacht?',
      options: {
        app: 'Eén keer, in de SeeBuyGet-app, na een dag.',
        text: 'Met een sms naar de telefoon, elke dag tot de ontvanger komt.',
        shop: 'Alleen door jou, door de ontvanger te bellen.',
      },
      why: 'Het netwerk herinnert een ontvanger één keer, in de app. Niemand krijgt ooit een sms over een pakket; na de herinnering kun jij schrijven met “Bericht”.',
    },
    still: {
      ask: 'Een pakket is voorbij de gratis termijn, en de ontvanger komt met de juiste code. Wat doe je?',
      options: {
        hand: 'Geef het mee zoals altijd, zodra het geld voor de extra dagen betaald is.',
        refuse: 'Weiger het: de gratis termijn is voorbij.',
        staff: 'Vraag medewerkers van SeeBuyGet om toestemming voordat je het meegeeft.',
      },
      why: 'Het einde van de gratis termijn verandert wat er betaald moet worden, nooit van wie het pakket is. De code opent het nog steeds.',
    },
    extra: {
      ask: 'Op het scherm staat “Ontvang … voor de extra dagen”. Wanneer ontvang je dat geld?',
      options: {
        before: 'Voordat je het pakket meegeeft.',
        after: 'Na de overdracht, als de klant ermee instemt om te betalen.',
        never: 'Nooit: het wordt later van het account van de ontvanger afgeschreven.',
      },
      why: 'Het bedrag staat met opzet boven de knop om mee te geven: om geld vragen als het pakket al in hun handen is, is een gesprek dat niemand wint.',
    },
    keeps: {
      ask: 'Een late ontvanger betaalt je contant voor de extra dagen. Van wie is dat geld?',
      options: {
        shop: 'Van je winkel: het gaat niet van je tegoed af.',
        float: 'Van SeeBuyGet: leg het apart voor je volgende opwaardering.',
        sender: 'Van de afzender: die krijgt het terug als het pakket is opgehaald.',
      },
      why: 'Je winkel hield de plek vrij, dus het geld voor de extra dagen mag je houden. Er gaat niets voor van je tegoed af.',
    },
    cap: {
      ask: 'Hoeveel kunnen de extra dagen een ontvanger hoogstens kosten?',
      options: {
        cap: 'Hoogstens 14 dagen, en nooit meer dan wat de reis van het pakket kostte.',
        nolimit: 'Er is geen grens: elke dag komt hetzelfde bedrag erbij.',
        value: 'Zoveel als de goederen waard zijn.',
      },
      why: 'Een rekening hoger dan de goederen zou mensen hun pakket laten opgeven. Daarom stopt het na 14 dagen, en komt het nooit boven wat de reis kostte.',
    },
    giveup: {
      ask: 'Een pakket wacht al drie weken op je schap. Wie kan er afstand van doen?',
      options: {
        receiver: 'Alleen degene voor wie het is, in de eigen app.',
        store: 'De webwinkel of de afzender, omdat die voor de reis hebben betaald.',
        shop: 'Je winkel, omdat die de plek bezet houdt.',
      },
      why: 'De goederen zijn van degene voor wie ze bedoeld zijn. Je kunt geen afstand doen van wat niet van jou is.',
    },
    queue: {
      ask: 'De ontvanger antwoordde “Ik wil het niet”. Wat gebeurt er met het pakket?',
      options: {
        staff: 'Het blijft op zijn plek tot medewerkers van SeeBuyGet het afsluiten.',
        bin: 'Het is nu van jou: verkoop het of gooi het weg.',
        sender: 'Je stuurt het zelf terug naar de afzender, als nieuw pakket op je eigen kosten.',
      },
      why: 'Een pakket waarvan afstand is gedaan, komt op een lijst voor medewerkers van SeeBuyGet. Zij sluiten het af volgens de regels van je land, en betalen je winkel voor de dagen dat het er lag. Je bel zegt het wanneer er afstand van is gedaan, en wanneer de medewerkers het afsluiten. Hun melding zegt wat je met de doos doet.',
    },
    notmine: {
      ask: 'De ontvanger antwoordde “Dit heb ik nooit besteld”. Wat doe je met het pakket?',
      options: {
        stays: 'Laat het op zijn plek: er is geen afstand van gedaan.',
        throw: 'Gooi het weg: niemand wil het.',
        give: 'Geef het aan wie het eerst komt en erom vraagt, want niemand eist het op.',
      },
      why: '“Dit heb ik nooit besteld” wordt in het dossier van het pakket gezet, en medewerkers van SeeBuyGet horen het. Dat is iets anders dan afstand doen: het pakket blijft waar het is.',
    },
    silence: {
      ask: 'Een ontvanger antwoordt nooit over een pakket waarvan de gratis tijd voorbij is. Wat gebeurt er na 14 dagen?',
      options: {
        staff: 'Het gaat naar medewerkers van SeeBuyGet om te beslissen, en blijft op zijn plek tot zij het afsluiten.',
        shop: 'Het wordt van je winkel, om te verkopen of te houden.',
        wait: 'Helemaal niets: het wacht op je schap zo lang als het duurt, hoeveel weken of maanden dat ook zijn.',
      },
      why: 'Stilte heeft een einde: 14 dagen na de gratis tijd komt het op de lijst van de medewerkers, en het blijft van de ontvanger. Je bel zegt het je, en je winkel krijgt betaald voor de dagen dat hij het bewaarde.',
    },
    closed: {
      ask: 'Je sluit twee dagen met “Tijdelijk sluiten”. Wat gebeurt er met de gratis dagen van de pakketten op je schap?',
      options: {
        stop: 'Ze staan stil, en de tijd dat je dicht was, komt erbij als je weer opent.',
        run: 'Ze lopen gewoon door.',
        end: 'Ze stoppen meteen, en de pakketten gaan terug.',
      },
      why: 'Bij een gesloten winkel kan niemand iets ophalen, dus loopt niemands gratis tijd af zolang hij dicht is, en worden er geen extra dagen geteld.',
    },
    proxycode: {
      ask: 'Iemand die de ontvanger noemde, komt het pakket ophalen. Wat laat die je zien?',
      options: {
        col: 'Een code die begint met COL-, gekregen van de ontvanger.',
        id: 'Alleen een identiteitsbewijs; er is geen code nodig.',
        nothing: 'Niets: de ontvanger heeft je gebeld, en je kent die stem goed.',
      },
      why: 'De ontvanger krijgt een code voor de persoon die de ontvanger noemt. Die code opent het pakket zoals de eigen code van de ontvanger, en het dossier toont wie het meenam.',
    },
    wayback: {
      ask: 'Op het scherm staat “Ontvang … contant: de weg terug”. Wat klopt er?',
      options: {
        cash: 'Ontvang eerst het geld: het bedrag gaat van je tegoed af zodra je het pakket meegeeft.',
        free: 'Er hoeft niets betaald te worden: de afzender betaalde bij het versturen.',
        float: 'Geef het mee: SeeBuyGet haalt het van het account van de afzender.',
      },
      why: 'De weg terug is een eigen reis, die de afzender contant aan je balie betaalt. Je tegoed wordt belast zodra je meegeeft, dus het geld komt eerst.',
    },
    refused: {
      ask: 'Een lading die je plaatste, is aan de deur geweigerd, en binnen 48 uur antwoordde niemand. Wat gebeurt er?',
      options: {
        back: 'Ze gaat terug naar waar ze is opgehaald, op jouw kosten.',
        kept: 'De chauffeur houdt de goederen, en mag ze nu zelf verkopen.',
        free: 'Ze wordt voor niets bij de deur van de ontvanger achtergelaten.',
      },
      why: 'Komt er niet op tijd een antwoord van de afzender, dan brengt de chauffeur die de goederen heeft, ze terug naar waar ze zijn opgehaald, en betaalt de afzender.',
    },
    whopays: {
      ask: 'Goederen die je als vracht plaatste, worden aan de deur geweigerd. Wie beslist waar ze heen gaan, en betaalt het vervoer?',
      options: {
        sender: 'De afzender: bij een lading die jij plaatste, je winkel.',
        receiver: 'De ontvanger die ze weigerde, omdat de goederen voor die deur bestemd waren.',
        driver: 'De chauffeur die ze heeft, van de prijs die de chauffeur kreeg.',
      },
      why: 'Geweigerde goederen zijn nog steeds van de afzender. De afzender zegt waar ze heen gaan, en betaalt het vervoer.',
    },
  },
};
