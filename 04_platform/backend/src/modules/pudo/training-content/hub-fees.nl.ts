import type { TrainingWords } from '../training.types';

/** The Hub app, module 2, in Dutch: a translation of hub-fees.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'De vergoedingen van de hub: wat hij rekent en wat hij krijgt',
  summary: 'Je hub krijgt de vergoedingen die hij zelf vaststelt: een voor elk pakket dat hij sorteert, een voor elke hele zak die hij doorgeeft en, als hij pakketten van webwinkels in bulk aanneemt, een voor elke eenheid die hij meetelt. Je leert wie ze vaststelt, wat afzenders erbovenop betalen, wat er gebeurt als een vergoeding verandert of boven het plafond komt, en wanneer je elke vergoeding verdient.',
  pages: {
    own: {
      title: 'De vergoedingen van je hub zijn van hemzelf',
      body: 'Een hub krijgt de vergoedingen die hij vaststelt: een sorteervergoeding voor elk pakket dat hij sorteert, en een vergoeding voor elke hele zak die hij ongeopend doorgeeft. Een hub die pakketten van webwinkels in bulk aanneemt, kan rekenen voor elke eenheid die hij aanneemt, en een hub met een balie heeft een eigen balievergoeding. Alleen de eigenaar van de hub stelt ze vast. Een hub die nooit een sorteervergoeding vaststelde, begint bij het lijstbedrag van zijn bedrijf. Medewerkers van SeeBuyGet stellen nooit de vergoeding van een hub vast.',
      steps: [
        'Open “Instellingen van de hub”: tik op je foto.',
        'De kaart “Je sorteervergoeding” toont je vergoeding voor één pakket en daaronder je vergoeding voor een ongeopend doorgegeven zak.',
        'De mensen die op je vloer werken, zien deze kaart niet: de vergoeding en het geld van de hub blijven bij de eigenaar.',
      ],
      remember: 'Alleen de eigenaar van de hub stelt de vergoedingen vast, en de hub krijgt de vergoedingen die hij vaststelt.',
    },
    paid: {
      title: 'Wat de afzender betaalt, en wat jij krijgt',
      body: 'Afzenders betalen je sorteervergoeding voor elk pakket dat je hub sorteert. Ze betalen meer dan jouw vergoeding: de eigen vergoeding van SeeBuyGet komt erbovenop, en de belasting. Met je ontvangstvergoeding gaat het net zo: de webwinkel betaalt hem met de vergoeding van SeeBuyGet en de belasting erbovenop. Jij krijgt je vergoeding helemaal, in je eigen geld. Er gaat niets van af.',
      remember: 'Je vergoeding komt heel bij je aan: wat SeeBuyGet erbovenop rekent, gaat er nooit van af.',
    },
    near: {
      title: 'Je vergoeding is openbaar, en hubs in de buurt concurreren erop',
      body: 'Hubs in de buurt zien je sorteervergoeding, zoals jij die van hen ziet. Een winkel stuurt zijn pakketten naar de dichtstbijzijnde hub die zijn zone bedient en ruimte op zijn vloer heeft. Een goedkopere hub met ruimte wordt gekozen als hij niet meer dan een tiende verder ligt.',
      steps: [
        'Tik in “Instellingen van de hub”, op de kaart “Je sorteervergoeding”, op “Vergoedingen bij jou in de buurt”.',
        'Lees wat de meeste hubs in de buurt rekenen, en hun vergoedingen “Hub voor hub”, elk met hoe ver hij is.',
        'Wijkt je vergoeding af van die van hen, dan biedt een knop aan om de jouwe gelijk te zetten aan de middelste van de hunne. Of je erop tikt, kies je zelf.',
      ],
      remember: 'Een goedkopere hub met ruimte krijgt de pakketten van een winkel als hij niet meer dan een tiende verder ligt dan de dichtstbijzijnde.',
    },
    change: {
      title: 'Je vergoeding wijzigen',
      body: 'De eigenaar wijzigt de vergoeding voor een pakket en die voor een doorgegeven zak samen, op één blad. Het blad noemt het plafond voor je land: tot dat plafond is de nieuwe vergoeding meteen de jouwe.',
      steps: [
        'Tik in “Instellingen van de hub”, op de kaart “Je sorteervergoeding”, op “Wijzig mijn vergoeding”.',
        'Geef de vergoeding voor één pakket onder “Vergoeding per pakket”, en de vergoeding onder “Je tarief voor een ongeopend doorgegeven zak”.',
        'Tik op “Sla de nieuwe vergoeding op”. Toch niet? Tik op “Laat het zoals het is”.',
        'Tot het plafond zegt de app “Sorteervergoeding bijgewerkt”. Daarboven zegt de app “Ter goedkeuring verstuurd”.',
      ],
      remember: 'Tot het plafond dat het blad noemt, is je nieuwe vergoeding meteen de jouwe.',
    },
    ceiling: {
      title: 'Boven het plafond keurt SeeBuyGet eerst goed',
      body: 'Een vergoeding boven het plafond van je land wacht op medewerkers van SeeBuyGet. Tot zij besluiten, zegt de kaart welke vergoeding wacht, en krijg je je vergoeding zoals hij was. Je bel meldt het als zij hebben besloten. Keuren ze hem niet goed, dan zegt de kaart waarom, en blijft je vergoeding zoals hij was.',
      steps: [
        'Lees de regel op de kaart “Je sorteervergoeding”: die zegt welke vergoeding op goedkeuring wacht.',
        'Werk door zoals op elke dag: niets op de vloer wacht op het antwoord.',
        'Niet goedgekeurd: lees op de kaart waarom. Je kunt het opnieuw vragen, of een vergoeding tot het plafond kiezen.',
      ],
      remember: 'Zolang een vergoeding op goedkeuring wacht, krijg je je vergoeding zoals hij was.',
    },
    sold: {
      title: 'Een pakket dat al is verkocht, houdt zijn vergoeding',
      body: 'Een pakket krijgt zijn prijs als het wordt verkocht, met je vergoeding zoals die toen was. Wijzig je je vergoeding, dan houden de pakketten die al verkocht zijn de vergoeding waarvoor ze verkocht zijn, of je hem nu verhoogde of verlaagde. Alleen pakketten die na de wijziging worden verkocht, krijgen de nieuwe vergoeding. Een boeking van een webwinkel voor pakketten in bulk houdt op dezelfde manier de ontvangstvergoeding waarvoor hij geboekt is.',
      remember: 'Wijzig je vergoeding wanneer je wilt: wat eerder is verkocht, houdt de vergoeding waarvoor het is verkocht.',
    },
    receiving: {
      title: 'Je vergoeding voor pakketten van webwinkels in bulk',
      body: 'Een hub die pakketten van webwinkels in bulk aanneemt, kan rekenen voor elke pallet, doos, rolcontainer of zak die hij aanneemt. De webwinkel betaalt bij het boeken, per eenheid. Jij krijgt betaald voor elke eenheid die je aan je deur meetelt. Een soort die je leeg laat, neem je gratis aan.',
      steps: [
        'In “Binnenkomend” tikt de eigenaar op “Neem pakketten in bulk aan”, of op “Wijzig dagen, uren of deuren” als de hub ze al aanneemt.',
        'Geef onder “Wat je rekent om elke eenheid aan te nemen (optioneel)” een vergoeding voor elke soort, of laat hem leeg. Tik op “Opslaan”.',
        'Tel aan de deur wat er kwam en tik op “Aangenomen aan de deur”. De aankomst zegt dan wat je voor het ontvangen betaald kreeg.',
        'Minder dan geboekt: de webwinkel krijgt de rest terug. Meer: de webwinkel betaalt nu voor de rest, tegen de vergoeding waarvoor hij boekte; kan dat niet, neem dan alleen aan wat hij boekte.',
      ],
      remember: 'Je krijgt betaald voor wat je aan je deur meetelt, tegen de vergoeding waarvoor de webwinkel boekte.',
    },
    earned: {
      title: 'Wanneer je je vergoeding verdient, en waar je dat ziet',
      body: 'Je verdient je vergoeding op het moment dat het werk gedaan is: een pakket als het gesorteerd is, in zijn zak of op het schap van je eigen balie; een hele zak als hij op zijn zegel is ontvangen en doorgegeven; eenheden als ze aan je deur zijn meegeteld. Het wacht nergens anders op, ook niet tot de ontvanger het pakket ophaalt.',
      steps: [
        'In “Instellingen van de hub” toont de kaart “Wat je verdiende en betaald kreeg” deze week en vorige week, van zondag tot zaterdag: sorteren, doorgegeven zakken en ontvangen, hoeveel en hoeveel geld. Tik op een regel om ze een voor een te zien. In “Binnenkomend” zegt een aankomst die je hebt aangenomen ook “Aan jou betaald voor het ontvangen”, met het bedrag.',
        'Waar in je land een partnerbedrijf het netwerk contracteert en betaalt, staat die kaart er niet: het startscherm van de eigenaar toont dan “Wat de partner je schuldig is”, stap voor stap.',
        'Waar je land uitbetaalt naar een nummer of een bankrekening, zeg je welk in je instellingen, op de regel “Uitbetalingsnummer” of “Bankrekening voor uitbetalingen”.',
      ],
      remember: 'Je verdient je vergoeding als het werk gedaan is: het sorteren, de doorgegeven zak, het tellen aan je deur.',
    },
  },
  scenes: {
    lower: {
      situation: 'Amina heeft een hub in Kibera. Ze wil haar sorteervergoeding verlagen van 50 naar 40 per pakket. Op haar vloer liggen tweehonderd pakketten die vorige week zijn verkocht en nog gesorteerd moeten worden.',
      options: {
        wait: {
          say: 'Wachten tot die pakketten gesorteerd zijn, zodat ze niet tegen de lagere vergoeding worden betaald.',
          then: 'Het levert niets op: ze houden de vergoeding waarvoor ze zijn verkocht, wanneer ze ook wijzigt. Ondertussen worden nieuwe pakketten nog dagen tegen haar oude vergoeding verkocht.',
        },
        now: {
          say: 'Hem nu wijzigen, met “Wijzig mijn vergoeding” in “Instellingen van de hub”.',
          then: 'De tweehonderd pakketten worden betaald tegen 50 per stuk, de vergoeding waarvoor ze zijn verkocht. Pakketten die vanaf nu worden verkocht, krijgen 40.',
        },
        ask: {
          say: 'Medewerkers van SeeBuyGet vragen hem alleen voor nieuwe pakketten te wijzigen.',
          then: 'Medewerkers stellen nooit de vergoeding van een hub vast: die is van de eigenaar. En er valt niets te vragen: een nieuwe vergoeding geldt al alleen voor pakketten die erna worden verkocht.',
        },
      },
      rule: 'Een pakket dat al is verkocht, houdt de vergoeding waarvoor het is verkocht. Een nieuwe vergoeding geldt voor pakketten die erna worden verkocht.',
    },
    ceiling: {
      situation: 'Amina slaat een vergoeding van 80 per pakket op. Het blad zei dat tot 60 meteen de hare is. De kaart zegt nu dat de vergoeding wacht op goedkeuring van SeeBuyGet. De vloer ligt vol pakketten.',
      options: {
        sort: {
          say: 'Doorgaan met sorteren zoals op elke dag, en wachten op de bel.',
          then: 'Elk pakket wordt betaald tegen haar vergoeding zoals hij was, tot de medewerkers besluiten. De bel meldt wat ze besloten; keuren ze hem niet goed, dan zegt de kaart waarom.',
        },
        stop: {
          say: 'Stoppen met sorteren tot de nieuwe vergoeding is goedgekeurd, zodat geen pakket tegen de oude vergoeding wordt gesorteerd.',
          then: 'Pakketten staan stil en zakken vertrekken te laat, en het levert niets op: die pakketten zijn tegen de oude vergoeding verkocht en houden die, wat de medewerkers ook besluiten.',
        },
        again: {
          say: '80 steeds opnieuw opslaan tot het erdoor komt.',
          then: 'Elke keer opslaan is een nieuwe vraag boven het plafond, en medewerkers nemen de oudste vragen eerst: ze schuift alleen achteraan. Haar vergoeding blijft zoals hij was.',
        },
      },
      rule: 'Boven het plafond wacht een vergoeding op medewerkers van SeeBuyGet. Tot zij besluiten, krijgt de hub zijn vergoeding zoals hij was.',
    },
    clerk: {
      situation: 'Peter werkt op de vloer van een hub. De chauffeur van een webwinkel vraagt hem hun winkel minder per pakket te rekenen, omdat ze er zoveel brengen.',
      options: {
        staff: {
          say: 'Medewerkers van SeeBuyGet vragen een lagere vergoeding voor die winkel vast te stellen.',
          then: 'Medewerkers stellen nooit de vergoeding van een hub vast, niet voor één winkel en niet voor allemaal. Het blijft aan de eigenaar om te beslissen.',
        },
        promise: {
          say: 'Een lagere vergoeding beloven, en het later aan de eigenaar vertellen.',
          then: 'Peter kan de vergoeding niet wijzigen, en de winkel betaalt de vergoeding die de hub toont, zoals elke afzender. De belofte kan niet worden nagekomen.',
        },
        owner: {
          say: 'Zeggen dat de eigenaar de vergoeding vaststelt, één vergoeding voor elke afzender, en hun vraag doorgeven aan de eigenaar.',
          then: 'De winkel hoort hoe het zit, en de eigenaar beslist. Wat de eigenaar ook vaststelt, het staat op de kaart “Je sorteervergoeding”, en hubs in de buurt zien het.',
        },
      },
      rule: 'De vergoeding van de hub stelt de eigenaar vast, één vergoeding voor elke afzender. De mensen op de vloer geven een vraag door en beloven niets.',
    },
    near: {
      situation: 'Amina rekent 60 per pakket. “Vergoedingen bij jou in de buurt” zegt dat de meeste hubs in de buurt tussen 35 en 45 rekenen. Haar hub bedient drie zones, maar er komen weinig pakketten.',
      options: {
        zones: {
          say: 'Meer zones bedienen: de vergoeding heeft niets te maken met waar pakketten heen gaan.',
          then: 'Meer zones kunnen meer pakketten brengen, maar de vergoeding telt wel: waar een goedkopere hub met ruimte niet meer dan een tiende verder ligt dan de hare, gaan de pakketten van de winkel daarheen.',
        },
        fee: {
          say: 'De vergoedingen “Hub voor hub” bekijken en haar vergoeding kiezen, wetend dat een goedkopere hub met ruimte wordt gekozen als hij niet meer dan een tiende verder ligt.',
          then: 'Ze beslist met de regel voor ogen. Wat ze ook vaststelt, dat krijgt ze betaald, en hubs in de buurt zien het.',
        },
        wait: {
          say: 'Afwachten: winkels kiezen zelf hun hub, en komen vanzelf naar haar toe.',
          then: 'Winkels kiezen geen hub met de hand. Hun pakketten gaan naar de dichtstbijzijnde hub die hun zone bedient en ruimte heeft, of naar een goedkopere die niet meer dan een tiende verder ligt.',
        },
      },
      rule: 'De vergoeding van een hub is openbaar. Een goedkopere hub met ruimte wordt gekozen als hij niet meer dan een tiende verder ligt dan de dichtstbijzijnde.',
    },
    bulk: {
      situation: 'Een webwinkel boekte 10 pallets bij de hub van Amina toen ze 200 per pallet rekende. Sindsdien heeft ze het verhoogd naar 250. Op de dag zelf komen er 12 pallets.',
      options: {
        new: {
          say: 'De chauffeur van de webwinkel contant 50 extra per pallet vragen, omdat de vergoeding nu 250 is.',
          then: 'De boeking houdt de vergoeding waarvoor hij geboekt is. Contant geld aan de deur valt buiten de app, en er staat niets van op papier.',
        },
        short: {
          say: '10 tellen, zodat er niets meer wordt gerekend, en de andere 2 toch aannemen.',
          then: 'Wat is vastgelegd klopt nu niet: er staan twee pallets op haar vloer die niemand heeft meegeteld, en ze krijgt betaald voor 10.',
        },
        count: {
          say: '12 tellen en op “Aangenomen aan de deur” tikken.',
          then: 'De webwinkel betaalt nu voor de andere 2, tegen de 200 waarvoor hij boekte. Kan zijn saldo dat niet dragen, dan zegt de app dat, en neemt ze alleen de 10 aan. Ze krijgt 200 voor elke meegetelde pallet.',
        },
      },
      rule: 'Tel wat er echt kwam. Een boeking houdt de ontvangstvergoeding waarvoor hij geboekt is, ook voor de extra eenheden.',
    },
    passon: {
      situation: 'Een hele zak voor een hub verderop wordt bij je hub afgeleverd. Peter zegt dat de hub meer verdient door elk pakket te sorteren dan door één zak door te geven, dus hij wil hem openen.',
      options: {
        pass: {
          say: 'Hem op zijn zegel ontvangen en ongeopend laten doorgaan, zoals de app zegt.',
          then: 'De hub krijgt zijn vergoeding voor een doorgegeven zak, en de zak bereikt de volgende hub zoals hij gesloten is.',
        },
        open: {
          say: 'Hem openen en de pakketten een voor een sorteren.',
          then: 'Een hele zak voor verderop wordt hier niet gesorteerd. Geopend is zijn zegel verbroken, en de volgende hub vindt hem niet zoals hij gesloten is.',
        },
        hold: {
          say: 'Hem op de vloer houden tot de hub waarvoor hij is erom vraagt.',
          then: 'Een hele zak voor verderop wordt zoals hij is aan chauffeurs aangeboden. Tegengehouden komen zijn pakketten te laat aan, en er wordt niets meer mee verdiend.',
        },
      },
      rule: 'Een hele zak voor een hub verderop wordt ongeopend doorgegeven, voor je vergoeding voor een doorgegeven zak.',
    },
  },
  questions: {
    who: {
      ask: 'Wie stelt de sorteervergoeding van je hub vast?',
      options: {
        owner: 'De eigenaar van de hub.',
        staff: 'Medewerkers van SeeBuyGet, één vergoeding voor elke hub in het land.',
        people: 'Wie die dag de vloer leidt.',
      },
      why: 'Alleen de eigenaar ziet de kaart “Je sorteervergoeding” en wijzigt hem. Medewerkers van SeeBuyGet stellen hem nooit vast; ze keuren alleen een vergoeding boven het plafond goed.',
    },
    start: {
      ask: 'Een hub heeft nooit een sorteervergoeding vastgesteld. Wat krijgt hij voor elk pakket dat hij sorteert?',
      options: {
        list: 'Het lijstbedrag van zijn bedrijf.',
        nothing: 'Niets, tot de eigenaar een eigen vergoeding voor de hub vaststelt.',
        median: 'Wat de hubs in de buurt rekenen.',
      },
      why: 'Een hub zonder eigen vergoeding begint bij het lijstbedrag van zijn bedrijf, tot de eigenaar er zelf een vaststelt.',
    },
    ontop: {
      ask: 'Een afzender betaalt voor een pakket dat je hub sorteert. Hoeveel van je sorteervergoeding komt bij jou aan?',
      options: {
        all: 'Alles.',
        less: 'Je vergoeding, min een deel dat SeeBuyGet houdt om het netwerk te laten draaien.',
        half: 'De helft: de andere helft gaat naar de winkel.',
      },
      why: 'De eigen vergoeding van SeeBuyGet en de belasting komen voor de afzender bovenop de jouwe. Er gaat niets van je vergoeding af.',
    },
    sold: {
      ask: 'Je verhoogt je sorteervergoeding van 40 naar 50. Een pakket dat gisteren is verkocht, wordt vandaag gesorteerd. Wat krijg je ervoor?',
      options: {
        old: '40: de vergoeding waarvoor het is verkocht.',
        new: '50, omdat de vergoeding die geldt op de dag van het sorteren de vergoeding is die telt.',
        both: '45, precies ertussenin.',
      },
      why: 'Een pakket dat al is verkocht, houdt de vergoeding waarvoor het is verkocht. De nieuwe vergoeding geldt voor pakketten die na de wijziging worden verkocht.',
    },
    ceiling: {
      ask: 'Je vroeg een vergoeding boven het plafond van je land. Wat krijg je tot medewerkers van SeeBuyGet besluiten?',
      options: {
        was: 'Je vergoeding zoals hij was.',
        asked: 'De vergoeding die je vroeg, vanaf het moment dat je hem op het blad opsloeg.',
        none: 'Niets voor het sorteren.',
      },
      why: 'Een vergoeding boven het plafond wacht op medewerkers. Tot zij besluiten, krijg je je vergoeding zoals hij was.',
    },
    refused: {
      ask: 'Medewerkers van SeeBuyGet keurden de vergoeding die je vroeg niet goed. Waar lees je waarom?',
      options: {
        card: 'Op de kaart “Je sorteervergoeding”.',
        email: 'In een brief die een paar dagen later naar het e-mailadres van de hub wordt gestuurd.',
        never: 'Nergens: medewerkers zeggen niet waarom.',
      },
      why: 'De kaart zegt waarom, en je bel meldt dat ze hebben besloten. Je vergoeding blijft zoals hij was.',
    },
    near: {
      ask: 'Wat toont “Vergoedingen bij jou in de buurt”?',
      options: {
        hubs: 'Wat hubs in de buurt rekenen om één pakket te sorteren, als bereik en hub voor hub.',
        shops: 'Wat winkels bij jou in de buurt afzenders rekenen.',
        paid: 'Wat elke hub in de buurt vorige maand betaald kreeg.',
      },
      why: 'Je sorteervergoeding is openbaar: hubs in de buurt zien de jouwe zoals jij die van hen ziet, en concurreren erop.',
    },
    cheaper: {
      ask: 'Twee hubs bedienen de zone van een winkel, en beide hebben ruimte. Die van jou ligt iets verder, en is goedkoper. Waar gaan de pakketten van de winkel heen?',
      options: {
        yours: 'Naar de jouwe, als die niet meer dan een tiende verder ligt.',
        nearest: 'Altijd naar de dichtstbijzijnde, wat de twee ook rekenen voor het sorteren.',
        shop: 'Waar de winkel ook kiest.',
      },
      why: 'Een goedkopere hub met ruimte wordt gekozen als hij niet meer dan een tiende verder ligt dan de dichtstbijzijnde.',
    },
    passon: {
      ask: 'Wanneer krijg je je vergoeding voor een doorgegeven zak?',
      options: {
        passed: 'Als een hele zak voor een hub verderop hier op zijn zegel wordt ontvangen en doorgegeven.',
        opened: 'Als je een zak opent en sorteert wat erin zit.',
        loaded: 'Als een chauffeur een zak aan je deur laadt.',
      },
      why: 'Een hele zak voor verderop wordt hier niet geopend: hij wordt op zijn zegel ontvangen en doorgestuurd, en je krijgt er je vergoeding voor.',
    },
    counter: {
      ask: 'Je hub geeft ook pakketten mee aan een balie. Wat rekent de balie voor een pakket?',
      options: {
        own: 'Een eigen vergoeding, gezegd als je de balie opent.',
        same: 'Je sorteervergoeding, omdat de balie bij dezelfde hub en dezelfde eigenaar hoort.',
        list: 'Het lijstbedrag van het bedrijf.',
      },
      why: 'De vergoeding van de balie is een eigen vergoeding, naast je sorteervergoeding: afzenders en kopers zien hem zoals ze die van een winkel zien.',
    },
    bulkfee: {
      ask: 'Onder “Wat je rekent om elke eenheid aan te nemen (optioneel)” laat je zakken leeg. Wat gebeurt er?',
      options: {
        free: 'Je neemt zakken gratis aan.',
        list: 'De webwinkel betaalt het lijstbedrag van het bedrijf voor elke zak.',
        refused: 'Webwinkels kunnen geen zakken boeken.',
      },
      why: 'Een soort die je leeg laat, neem je gratis aan. Webwinkels kunnen hem nog steeds boeken.',
    },
    booked: {
      ask: 'Een webwinkel boekte pallets tegen je oude ontvangstvergoeding. Je hebt hem sindsdien verhoogd. Welke vergoeding telt als ze komen?',
      options: {
        booked: 'De vergoeding waarvoor hij boekte.',
        new: 'Je nieuwe vergoeding: de webwinkel betaalt het verschil aan de deur.',
        choose: 'Welke jij kiest.',
      },
      why: 'Een boeking houdt de ontvangstvergoeding waarvoor hij geboekt is, ook voor extra eenheden.',
    },
    fewer: {
      ask: 'Een webwinkel boekte 8 pallets en er komen er 6. Je telt 6 en tikt op “Aangenomen aan de deur”. Wat gebeurt er?',
      options: {
        six: 'Je krijgt betaald voor 6, en de webwinkel krijgt de andere 2 terug.',
        eight: 'Je krijgt betaald voor 8: de webwinkel boekte ze.',
        none: 'Er wordt niets betaald tot alle 8 er zijn.',
      },
      why: 'Je krijgt betaald voor elke eenheid die je meetelt. Wat geboekt is en niet meegeteld, gaat terug naar de webwinkel.',
    },
    when: {
      ask: 'Wanneer verdien je je sorteervergoeding voor een pakket?',
      options: {
        sorted: 'Als het in je hub gesorteerd is: in zijn zak, of op het schap van je balie.',
        collected: 'Als de ontvanger het ophaalt.',
        month: 'Aan het eind van de maand.',
      },
      why: 'Je verdient je vergoeding op het moment dat het werk in je hub gedaan is.',
    },
  },
};
