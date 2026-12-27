import type { TrainingWords } from '../training.types';

/** The Shop app, module 2, in Dutch: a translation of shop-float.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Het geld van je winkel bij SeeBuyGet',
  summary: 'Je tegoed is het depot van je winkel bij SeeBuyGet. Leer hoe je het opwaardeert, wat elk pakket ervan afhaalt en erop stort, wat het geld in je kassa is, wat er onder nul gebeurt, en hoe je elke regel in je dossier leest.',
  pages: {
    balance: {
      title: 'Je tegoed: het depot van je winkel',
      body: 'Het geld dat je stort, is het depot van je winkel bij SeeBuyGet, in het geld van je land. Een pakket dat je contant aanneemt, wordt eruit betaald, en wat je verdient met elke stap die je doet, komt erin. SeeBuyGet rekent niets voor het bewaren ervan: het verdient pas als een pakket beweegt. Een borg die je misschien voor apparatuur betaalde toen je winkel begon, hoort niet bij dit tegoed, en pakketten worden er nooit uit betaald.',
      steps: [
        'Open “Mijn winkel”. “Geld in je portemonnee” is je tegoed van dit moment.',
        'Daaronder laat “Je rekent … per pakket” je eigen prijs per pakket zien.',
        'Alleen de eigen login van de winkel ziet het tegoed. De mensen aan de balie zien het niet.',
      ],
      remember: 'Pakketten halen van je tegoed af, en je werk vult het aan.',
    },
    topup: {
      title: 'Opwaarderen: vragen, betalen, dan wachten op het bericht',
      body: 'Opwaarderen is vragen om te betalen. Je tegoed verandert niet als je op de knop tikt: het verandert zodra de betaling is bevestigd, met het bevestigde bedrag. Je kiest nooit hoe het geld reist: de app gebruikt de manier van betalen die bij je land hoort. Opwaarderen heeft signaal nodig. Een nieuwe winkel stort eerst: na goedkeuring zegt “Mijn winkel” “Je winkel is goedgekeurd”, en het eerste pakket kan worden aangenomen na de eerste opwaardering.',
      steps: [
        'Tik op “Mijn winkel” op “Opwaarderen”.',
        'Typ het bedrag bij “Bedrag, in KES”. Kost opwaarderen iets, dan toont het scherm de “Opwaarderingskosten” en hoeveel je tegoed stijgt, voordat je betaalt.',
        'Typ de telefoon die betaalt bij “Telefoon om het betaalverzoek naartoe te sturen”, tik op “Stuur een verzoek voor …” en keur het verzoek goed op die telefoon.',
        'Geen verzoek op de telefoon? Betaal met de referentie onder “Vermeld deze referentie”, precies zoals die er staat.',
        'Tik op “Opnieuw controleren”. Tot de betaling is bevestigd, laat “Mijn winkel” de betaling zien waarop je wacht.',
      ],
      remember: 'Geld telt zodra het is bevestigd, nooit als er alleen om is gevraagd.',
    },
    takein: {
      title: 'Wat een pakket kost, en wat het oplevert',
      body: 'Neem je een pakket aan dat contant wordt betaald, dan gaat de hele prijs van je tegoed af op het moment dat je op de knop tikt. Het geld dat de afzender je gaf, blijft in je kassa: het komt in de plaats van wat van je tegoed afging. Daarna komt je vergoeding voor het aannemen op je tegoed. Een pakket dat online is betaald, aan je balie per telefoon of QR-code, of vooruitbetaald door een webwinkel, haalt niets van je tegoed af, en je krijgt toch betaald voor het aannemen.',
      steps: [
        '“Hoe wordt het betaald?”: bied eerst “Per telefoon” of “Met een QR-code” aan, en wacht tot het scherm zegt dat er is betaald. “Contant” is de tweede keus, en gaat zo:',
        '“Contant ontvangen” toont 350 KES: ontvang eerst de 350 KES en tik dan op “Ontvang … en neem het aan”.',
        'Je tegoed gaat 350 KES omlaag, en je vergoeding voor het aannemen komt erop.',
        'Per ongeluk aangenomen? Gebruik binnen vijf minuten “Een inlevering ongedaan maken”: de 350 KES komt terug op je tegoed, en de vergoeding voor het aannemen gaat terug. Geef de afzender daarna zijn geld terug.',
      ],
      remember: 'Het geld in je kassa en het geld dat van je tegoed afging, zijn hetzelfde geld.',
    },
    cash: {
      title: 'Contant geld aan de balie, in twee richtingen',
      body: 'Ontvang precies het bedrag dat het scherm toont. Je tegoed betaalt dat bedrag, wat je ook ontving: ontvang je minder, dan komt het verschil uit je eigen zak. Ook bij het meegeven kan er geld te ontvangen zijn. Goederen die teruggaan naar hun afzender, en een pakket uit het buitenland, worden betaald bij het ophalen: eerst per telefoon of QR-code, daarna contant. Contant gaat dat bedrag van je tegoed af als je ze meegeeft. De extra dagen dat een pakket na zijn gratis tijd wachtte, worden contant aan je winkel betaald, en daarvoor gaat niets van je tegoed af. Vraagt het scherm “Hoe wordt het betaald?”, dan kan het ook per telefoon of QR-code, en komt het op je tegoed.',
      steps: [
        '“Ontvang … contant: de weg terug”: ontvang eerst het geld. Het gaat van je tegoed af als je de goederen meegeeft.',
        '“Ontvang … voor de extra dagen”: ontvang eerst het geld. Het is van je winkel.',
        'Geef het pakket daarna zoals altijd mee, met de code die de klant je laat zien.',
        'Aan het eind van de dag: “Kassa opmaken” op “Mijn winkel” zegt wat er voor de contante pakketten van je tegoed afging. “Waardeer … op” zet precies dat terug.',
      ],
      remember: 'Eerst het geld, en altijd het bedrag op het scherm.',
    },
    pay: {
      title: 'Wat je betaald krijgt, en wanneer',
      body: 'Je winkel wordt betaald voor elke stap die hij doet, op je tegoed, zodra de stap is gedaan. Je prijs per pakket is het minste dat je krijgt voor een pakket dat je aanneemt, en voor een pakket dat je op je schap legt om te worden opgehaald: meer waar het bedrag van je bedrijf voor die stap hoger is. Een pakket dat al is verkocht, houdt de vergoeding waarvoor het is verkocht.',
      steps: [
        'Een pakket aannemen: je vergoeding voor het aannemen.',
        'Een pakket op je schap leggen om te worden opgehaald: je vergoeding voor het schap, meteen betaald, of er nu iemand voor komt of niet.',
        'Een pakket meegeven aan wie het is: de vergoeding van je bedrijf voor het meegeven, min het deel dat je eigen prijs daarvan al betaalde bij het schap.',
        'Pakketten overdragen aan de buschauffeur: een vergoeding voor de overdracht, één keer per keer dat je overdraagt, waar je bedrijf er een betaalt.',
        'Je prijs wijzigen: tik op “Mijn winkel” op “Mijn prijs wijzigen”, typ de nieuwe prijs en tik op “Nieuwe prijs opslaan”. Je prijs is openbaar: winkels in de buurt zien hem.',
        'Waar je land winkels geld laat opnemen: tik onder het tegoed op “Geld opnemen”. Wat boven nul staat, gaat één keer per dag naar je eigen uitbetalingsnummer, nadat medewerkers van SeeBuyGet het goedkeuren. Je krediet wordt nooit opgenomen.',
      ],
      remember: 'Elke stap betaalt zodra hij is gedaan, en aannemen en op het schap leggen betalen minstens je eigen prijs.',
    },
    credit: {
      title: 'Onder nul, en een vergrendelde balie',
      body: 'Een leeg tegoed stuurt een betalende klant niet meteen weg. Je winkel kan contante pakketten blijven aannemen op krediet, tot een grens die SeeBuyGet stelt. Je tegoed staat dan onder nul: dat is wat je winkel verschuldigd is. De volgende opwaardering betaalt dat eerst terug, en alleen wat overblijft, komt op je tegoed. “Mijn winkel” toont de grens onder je tegoed, met wat er nu nog van over is: “Krediet over: … van …”.',
      steps: [
        'Is het krediet op, dan zegt “Mijn winkel” “Account vergrendeld” en “Waardeer je portemonnee op om weer pakketten aan te nemen.”',
        'Bij “Neem een pakket aan” staat dan “Waardeer eerst je portemonnee op”, en er kan geen pakket contant worden aangenomen. Waar betalen per telefoon of QR-code werkt, kun je een pakket dat zo wordt betaald nog wel aannemen.',
        'Meegeven gaat door: de pakketten op je schap gaan nog steeds naar hun mensen. Geld dat bij het meegeven te ontvangen is, heeft nog steeds ruimte nodig in je tegoed en je krediet.',
        'Waardeer op. Zodra de betaling is bevestigd en je tegoed hoog genoeg is, gaat de balie vanzelf weer open.',
      ],
      remember: 'Krediet is een lening voor een drukke dag: de volgende opwaardering betaalt het eerst terug.',
    },
    records: {
      title: 'Elke beweging, regel voor regel, in je dossier',
      body: 'Elke beweging van je tegoed is een eigen regel onder “Dossier”, bij “Verdiensten”, met het pakketnummer of de betaalreferentie en de datum. Geld erin heeft een plus, geld eruit een min. Alleen de eigen login van de winkel ziet het dossier.',
      steps: [
        'Tik op “Dossier” en dan op “Verdiensten”. Bovenaan: “Tegoed”.',
        '“Opwaardering”: geld dat je stortte. “Opwaardeerkosten”: wat het overmaken kostte, op een eigen regel.',
        '“Verzendvergoeding”: geld dat een pakket van je tegoed afhaalde, bij het aannemen of bij het meegeven. “Afhandelingsvergoeding”: je vergoeding voor een stap.',
        '“Betaald per telefoon of QR-code”: wat een klant aan je balie aan SeeBuyGet zelf betaalde, met een plus. De “Verzendvergoeding” van het pakket haalt er ernaast hetzelfde bedrag af.',
        '“Terugbetaling”: een prijs die terugkwam op je tegoed, bijvoorbeeld na “Een inlevering ongedaan maken”.',
        'Met “Filters” kies je het soort, geld erin of eruit, en de data. De lijst kan worden bewaard als CSV-bestand.',
        '“Opgenomen”: geld dat je naar je uitbetalingsnummer opnam, met een min. Een opname die terugkwam staat op een eigen regel, met een plus.',
      ],
      remember: 'Controleer de regels, niet alleen het totaal.',
    },
    nofloat: {
      title: 'Waar SeeBuyGet geen geld beheert',
      body: 'In sommige landen beheert SeeBuyGet nog geen geld voor winkels. Daar heeft je winkel helemaal geen tegoed, en dat is iets anders dan een leeg tegoed: er valt niets op te waarderen en niets te vergrendelen. Voordat je goederen aanneemt, zegt het scherm wie ervoor instaat. Waar een partnerbedrijf het netwerk contracteert en betaalt, betaalt dat bedrijf je winkel zelf.',
      steps: [
        '“Mijn winkel” zegt “Hier geen tegoed”: er valt niets op te waarderen.',
        'Waar een partnerbedrijf betaalt: “Dossier” en dan “Verdiensten” toont de kaart “Wat de partner je schuldig is”, met elke stap die je deed en wat is betaald.',
        'De partner betaalt één keer per dag, naar het “Uitbetalingsnummer” of de “Bankrekening voor uitbetalingen” die je instelt bij “Instellingen”. Is er niets ingesteld, dan wacht je betaling daarop.',
      ],
      remember: 'Geen tegoed is niet hetzelfde als een leeg tegoed: er valt niets op te waarderen.',
    },
  },
  scenes: {
    pending: {
      situation: 'Tien minuten geleden stortte je 2.000 KES met de referentie. “Mijn winkel” zegt “Je betaling van 2.000 KES is aangekomen”, en dat ze wordt gecontroleerd. Je tegoed is nog niet veranderd, de balie is vergrendeld, en er wacht een klant met een contant pakket.',
      options: {
        again: {
          say: 'Betaal de 2.000 KES nog eens met dezelfde referentie, zodat het sneller gaat.',
          then: 'Een tweede betaling wordt gecontroleerd zoals de eerste, niet sneller. Je winkel heeft nu 4.000 KES betaald, en de eerste betaling zat nooit vast.',
        },
        wait: {
          say: 'Zeg de klant dat het een paar minuten duurt, en tik op “Opnieuw controleren”.',
          then: 'De controle is klaar, de 2.000 KES komt op je tegoed, en de balie gaat vanzelf open. De klant wordt een paar minuten later geholpen.',
        },
        staff: {
          say: 'Bel SeeBuyGet en vraag of ze de 2.000 KES nu toevoegen.',
          then: 'Niemand voegt geld toe omdat iemand zegt dat er is betaald. De betaling wordt al gecontroleerd, en er hoeft niets meer te gebeuren.',
        },
      },
      rule: 'Een betaling telt zodra ze is bevestigd. Nog eens betalen is alleen twee keer betalen.',
    },
    undo: {
      situation: 'Drie minuten geleden nam je een pakket aan voor 350 KES contant. De afzender komt terug: hij gaf de verkeerde plaats op, en wil zijn pakket en zijn geld terug.',
      options: {
        undo: {
          say: 'Open “Een inlevering ongedaan maken”, fotografeer het gescheurde label, tik op “Maak ongedaan en betaal me terug”, en geef de 350 KES terug.',
          then: 'De 350 KES komt terug op je tegoed, en de vergoeding voor het aannemen gaat terug. De afzender heeft zijn pakket en zijn geld, en kan opnieuw boeken met de juiste plaats.',
        },
        keep: {
          say: 'Geef de afzender 350 KES uit je kassa, en laat het pakket gaan zoals het is.',
          then: 'Je tegoed betaalde 350 KES voor een pakket naar de verkeerde plaats, en je kassa komt 350 KES tekort. Je winkel heeft betaald voor de fout van een ander.',
        },
        later: {
          say: 'Vraag hem morgen terug te komen, als het rustiger is.',
          then: 'Na vijf minuten kan een inlevering aan de balie niet meer ongedaan worden gemaakt. Dan kan alleen de controletoren nog helpen.',
        },
      },
      rule: 'Een fout bij het aannemen wordt binnen vijf minuten ongedaan gemaakt: de prijs komt terug, en de vergoeding voor het aannemen gaat terug.',
    },
    credit: {
      situation: 'Na een drukke marktdag staat je tegoed onder nul. Een buurman zegt: “Dat is gratis geld. Blijf pakketten aannemen tot het vergrendelt.”',
      options: {
        wait: {
          say: 'Blijf pakketten aannemen, en waardeer pas op als de balie vergrendelt.',
          then: 'De balie vergrendelt midden in een druk uur, met een klant voor je. En de opwaardering die je dan nodig hebt, is groter, omdat die eerst alles terugbetaalt wat je verschuldigd bent.',
        },
        cash: {
          say: 'Besteed het geld van de pakketten van vandaag aan voorraad voor de winkel.',
          then: 'Dat geld is het geld dat van je tegoed afging. Is het uitgegeven, dan is er niets meer om terug te betalen wat je winkel verschuldigd is.',
        },
        topup: {
          say: 'Waardeer zo snel je kunt op, met het geld dat de pakketten opbrachten.',
          then: 'De opwaardering betaalt eerst terug wat je winkel verschuldigd is, en de rest is weer je tegoed. De balie blijft open.',
        },
      },
      rule: 'Onder nul is een lening, geen geld: de volgende opwaardering betaalt het eerst terug.',
    },
    caller: {
      situation: 'Iemand belt en zegt van SeeBuyGet te zijn. Je account wordt vandaag vergrendeld, zegt hij, tenzij je meteen 5.000 KES naar zijn telefoonnummer stuurt.',
      options: {
        send: {
          say: 'Stuur de 5.000 KES, zodat de balie open blijft.',
          then: 'Het geld gaat naar de telefoon van een vreemde. Het komt nooit op je tegoed: geld voor je tegoed gaat alleen via “Opwaarderen”.',
        },
        app: {
          say: 'Hang op. Kijk op “Mijn winkel”, en waardeer alleen op via “Opwaarderen”.',
          then: '“Mijn winkel” laat je tegoed zien en alles wat er niet goed mee is. Geld dat via “Opwaarderen” wordt betaald, komt op je tegoed, en niets anders.',
        },
        password: {
          say: 'Geef hem je wachtwoord, zodat hij je tegoed voor je kan bekijken.',
          then: 'Medewerkers van SeeBuyGet vragen nooit om je wachtwoord. Met dat wachtwoord kan de beller de app van je winkel openen alsof hij jou is.',
        },
      },
      rule: 'Geld voor je tegoed gaat alleen via “Opwaarderen”. Medewerkers van SeeBuyGet vragen nooit om je wachtwoord.',
    },
    holding: {
      situation: 'Een klant komt voor een pakket dat vier dagen langer wachtte dan de gratis tijd. Het scherm zegt “Ontvang 40 KES voor de extra dagen”. De klant zegt dat hij SeeBuyGet later online betaalt.',
      options: {
        free: {
          say: 'Geef het pakket mee en laat het zitten: het is maar 40 KES.',
          then: 'Je winkel bewaarde het pakket vier dagen extra en krijgt daar niets voor.',
        },
        later: {
          say: 'Geef het mee, en vertrouw erop dat hij later betaalt.',
          then: 'Het meegeven legt de extra dagen vast als betaald. Niets vraagt er nog om, dus de 40 KES is je winkel kwijt.',
        },
        cash: {
          say: 'Ontvang eerst de 40 KES contant, en geef het pakket dan mee.',
          then: 'Het geld is van je winkel, voor de dagen dat hij het pakket bewaarde. Er gaat niets van je tegoed af.',
        },
      },
      rule: 'Geld dat bij het meegeven te ontvangen is, wordt betaald voordat je het pakket meegeeft.',
    },
    less: {
      situation: 'Een boeking toont “Contant ontvangen” en 350 KES. De afzender heeft maar 300 KES, en belooft de rest morgen te brengen.',
      options: {
        full: {
          say: 'Vraag om de 350 KES. Zonder dat blijft het pakket bij de afzender tot hij het heeft.',
          then: 'De afzender komt terug met het volle bedrag, dezelfde dag of een andere. Je tegoed en je kassa blijven gelijk.',
        },
        short: {
          say: 'Ontvang de 300 KES en neem het pakket aan.',
          then: 'Je tegoed betaalt 350 KES, wat je ook ontving. De 50 KES komt uit je eigen zak, en komt misschien nooit terug.',
        },
        price: {
          say: 'Verlaag je prijs per pakket met “Mijn prijs wijzigen”, zodat het pakket 300 KES kost.',
          then: 'Je prijs is je vergoeding op pakketten die na de wijziging worden verkocht. Deze boeking houdt de prijs waarvoor ze is gemaakt, en elk pakket daarna wordt voor minder verkocht.',
        },
      },
      rule: 'Je tegoed betaalt het bedrag op het scherm, dus dat is het bedrag dat je ontvangt.',
    },
  },
  questions: {
    what: {
      ask: 'Wat is het tegoed van je winkel in de Shop-app?',
      options: {
        deposit: 'Het depot van je winkel bij SeeBuyGet: pakketten halen ervan af, en je vergoeding komt erop.',
        fee: 'Een maandelijks bedrag dat je winkel aan SeeBuyGet betaalt.',
        sales: 'Wat je winkel vandaag ontving voor alles wat hij verkoopt.',
      },
      why: 'Het geld dat je stort, wordt voor je winkel bewaard. Een contant pakket wordt eruit betaald, en je vergoeding voor elke stap komt erop.',
    },
    confirmed: {
      ask: 'Je vroeg om een opwaardering van 2.000 KES. Wanneer stijgt je tegoed?',
      options: {
        asked: 'Op het moment dat je op de knop met het bedrag tikt, voordat er iets is betaald.',
        confirmed: 'Zodra de betaling is bevestigd.',
        staff: 'Als medewerkers van SeeBuyGet je bericht lezen.',
      },
      why: 'Opwaarderen is vragen om te betalen. Het tegoed stijgt met het bevestigde bedrag, zodra het is bevestigd.',
    },
    cashleaves: {
      ask: 'Een boeking toont “Contant ontvangen” en 350 KES. Je ontvangt het geld en tikt op de knop. Wat gebeurt er met je tegoed?',
      options: {
        nothing: 'Niets: het geld in je kassa is de betaling, dus je tegoed blijft precies zoals het was.',
        full: 'Er gaat 350 KES af, en je vergoeding voor het aannemen komt erop.',
        fee: 'Alleen je prijs per pakket gaat eraf.',
      },
      why: 'Je tegoed betaalt de hele prijs op het moment dat het pakket wordt aangenomen. Het geld in je kassa komt in de plaats daarvan.',
    },
    till: {
      ask: 'Van wie is de 350 KES in je kassa na een contante aanname?',
      options: {
        sbg: 'Van SeeBuyGet: houd het apart tot iemand van SeeBuyGet het komt ophalen.',
        sender: 'Van de afzender, tot zijn pakket is aangekomen.',
        shop: 'Van je winkel: hetzelfde bedrag ging al van je tegoed af.',
      },
      why: 'Je tegoed betaalde de prijs toen je het pakket aannam. Het geld komt in de plaats van dat geld.',
    },
    password: {
      ask: 'Iemand belt, zegt van SeeBuyGet te zijn, en vraagt het wachtwoord van je winkel om je tegoed te controleren. Wat doe je?',
      options: {
        give: 'Geven, zodat hij het tegoed voor je kan bekijken terwijl jij je klanten helpt.',
        never: 'Niet geven.',
        change: 'Geven, en het daarna veranderen.',
      },
      why: 'Medewerkers van SeeBuyGet vragen nooit om je wachtwoord. Met dat wachtwoord kan iedereen de app van je winkel openen alsof hij jou is.',
    },
    least: {
      ask: 'Je prijs per pakket is 35 KES. Wat is het minste dat je krijgt voor het aannemen van een pakket?',
      options: {
        own: '35 KES, of meer waar het bedrag van je bedrijf hoger is.',
        company: 'Het bedrag van je bedrijf voor die stap, ook als dat lager is dan je eigen prijs.',
        delivered: 'Niets tot het pakket is bezorgd.',
      },
      why: 'Je eigen prijs is het minste dat je krijgt voor een pakket dat je aanneemt of op je schap legt.',
    },
    shelf: {
      ask: 'Een pakket gaat op je schap om te worden opgehaald, en er komt nooit iemand voor. Wanneer werd je vergoeding voor het schap betaald?',
      options: {
        collected: 'Nooit: die vergoeding wordt alleen betaald als iemand het pakket bij je ophaalt.',
        month: 'Aan het eind van de maand, met de rest van je vergoedingen.',
        shelved: 'Toen het op het schap ging.',
      },
      why: 'Het werk is gedaan als het pakket op het schap ligt, dus de vergoeding voor het schap wordt dan betaald.',
    },
    below: {
      ask: 'Je tegoed staat onder nul. Wat betekent dat?',
      options: {
        owe: 'Je winkel nam pakketten aan op krediet, en is dat bedrag verschuldigd.',
        error: 'De app heeft een fout gemaakt: vraag SeeBuyGet je tegoed terug te zetten op nul.',
        owed: 'SeeBuyGet is je winkel dat bedrag verschuldigd.',
      },
      why: 'Onder nul is krediet dat je winkel heeft gebruikt. De volgende opwaardering betaalt het eerst terug.',
    },
    repay: {
      ask: 'Je tegoed staat 500 KES onder nul. Je waardeert 2.000 KES op zonder opwaarderingskosten, en het wordt bevestigd. Wat staat er dan op je tegoed?',
      options: {
        whole: '2.000 KES: wat je winkel verschuldigd is, wordt later terugbetaald, een beetje van elke vergoeding.',
        rest: '1.500 KES.',
        more: '2.500 KES.',
      },
      why: 'Een opwaardering betaalt eerst terug wat je winkel verschuldigd is. Alleen wat overblijft, komt erbij.',
    },
    locked: {
      ask: '“Mijn winkel” zegt “Account vergrendeld”. Wat opent de balie weer?',
      options: {
        call: 'Een telefoontje naar medewerkers van SeeBuyGet, met de vraag hem nog één dag te ontgrendelen.',
        wait: 'Een nacht: de volgende ochtend gaat hij vanzelf weer open.',
        topup: 'Een opwaardering, zodra die is bevestigd.',
      },
      why: 'De balie vergrendelde omdat het krediet op was. Een bevestigde opwaardering brengt het tegoed weer omhoog, en de balie gaat vanzelf open.',
    },
    extra: {
      ask: 'Bij het meegeven zegt het scherm “Ontvang … voor de extra dagen”. Van wie is dat geld?',
      options: {
        shop: 'Van je winkel: er gaat niets van je tegoed af.',
        sbg: 'Van SeeBuyGet: het gaat van je tegoed af als je het pakket meegeeft, net als het geld voor een weg terug.',
        sender: 'Van de afzender: geef het hem de volgende keer dat hij langskomt.',
      },
      why: 'De extra dagen betalen je winkel voor het bewaren van het pakket. Daarvoor gaat niets van je tegoed af.',
    },
    wayback: {
      ask: 'Het scherm zegt “Ontvang … contant: de weg terug”. Wat gebeurt er met je tegoed als je de goederen meegeeft?',
      options: {
        nothing: 'Niets: het geld mag je winkel houden.',
        leaves: 'Dat bedrag gaat eraf; het geld in je hand komt in de plaats daarvan.',
        adds: 'Het stijgt met dat bedrag.',
      },
      why: 'De weg terug wordt betaald zoals een aanname: van je tegoed, en het geld komt daarvoor in de plaats in je kassa.',
    },
    undo: {
      ask: 'Je nam twee minuten geleden per ongeluk een contant pakket aan, en maakt het ongedaan met “Een inlevering ongedaan maken”. Wat gebeurt er met je tegoed?',
      options: {
        keep: 'De prijs komt terug, en je houdt de vergoeding voor het aannemen, voor het werk dat je deed.',
        back: 'De prijs komt terug, en de vergoeding voor het aannemen gaat terug.',
        none: 'Niets: alleen het pakket wordt geannuleerd.',
      },
      why: 'Een ongedaan gemaakt pakket heeft niets opgeleverd: de prijs komt terug, en de vergoeding voor het aannemen ook.',
    },
    nofloat: {
      ask: '“Mijn winkel” zegt “Hier geen tegoed”. Wat betekent dat?',
      options: {
        empty: 'Je tegoed is leeg: waardeer op voor je volgende pakket, zoals elke winkel.',
        closed: 'Je winkel is voorlopig gesloten.',
        none: 'SeeBuyGet beheert in je land nog geen geld voor winkels, dus er valt niets op te waarderen.',
      },
      why: 'Geen tegoed is niet hetzelfde als een leeg tegoed. Waar SeeBuyGet geen geld voor winkels beheert, valt er niets op te waarderen.',
    },
  },
};
