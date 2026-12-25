import type { TrainingWords } from '../training.types';

/** The Business app, module 1, in Dutch: a translation of business-loads.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Een lading versturen: van plaatsen tot de getekende vrachtbrief',
  summary: 'Voor een bedrijf dat goederen verstuurt, of het versturen regelt voor zijn klanten. Je leert hoe je een lading plaatst, wat er op de vrachtbrief staat, wat je vóór het ophalen doet, wat je onderweg en bij de deur ziet, en wat je doet als goederen worden geweigerd of beschadigd zijn, of als de lading terug moet.',
  pages: {
    post: {
      title: 'Een lading plaatsen, stap voor stap',
      body: 'Bij het plaatsen van een lading vraagt de app steeds één onderdeel, en er gaat niets weg vóór het laatste. Heb je een contract met een vervoerder, dan kies je tussen het open bord en die vervoerder. Een expediteur zegt ook van wie de goederen zijn. Je betaalt de vervoerder zelf, direct of via je eigen betaalsysteem: SeeBuyGet neemt, bewaart of verstuurt geen geld voor je ladingen. De app houdt wel de gegevens bij: de prijs, de factuur van de vervoerder en of die betaald is. Voor een wagen die toch al vertrekt, toont “Ruimte op ritten” ritten met plek over: de prijs is die van de vervoerder zelf, en je betaalt hem direct.',
      steps: [
        'Open “Binnenland”, dan “Ladingen”, en tik op “Een lading plaatsen”. De balk bovenaan noemt elk onderdeel: “Wie vervoert het”, “Van en naar”, “Wat het is”, “Wanneer”, “Waarde en prijs”, “Op de dag zelf” en “Controleren en plaatsen”. Met “Terug” ga je naar het vorige onderdeel. Een lading die je bent begonnen, blijft drie dagen op de telefoon staan, en met “Verder met de lading die je bent begonnen” pak je hem weer op.',
        'Kies op het open bord hoe de prijs wordt bepaald: “Vervoerders noemen hun prijs, en ik kies”, of “De eerste vervoerder tegen de bordprijs neemt het aan”. Onder een contract kies je geen prijs: die staat in je eigen contract, en jij geeft de dag waarop de lading er moet zijn.',
        'Lees bij “Controleren en plaatsen” elk onderdeel na. Met “Wijzigen” ga je terug naar één ervan. Lees onder “Wie het ziet” wie de lading kan zien zodra hij weg is.',
        'Tik op “De lading plaatsen”, of onder een contract op “De bestelling naar … sturen”. De code van de lading verschijnt, met “De lading openen” en “Nog een plaatsen”.',
      ],
      remember: 'Er is niets openbaar vóór “De lading plaatsen”, en je betaalt de vervoerder zelf.',
    },
    note: {
      title: 'De vrachtbrief: gemaakt bij het plaatsen, bewaard zoals getekend',
      body: 'De vrachtbrief (CMR) wordt gemaakt uit wat je bij het plaatsen opgaf: niemand typt hem over van papier. Met het plaatsen bevestig je hem, en de vervoerder bevestigt hem als hij de goederen overneemt. Vanaf dat moment wordt een kopie bewaard. Elke latere handtekening of opmerking maakt een nieuwe kopie, en een eerdere kopie wordt nooit veranderd. Het bedrijf waar de goederen naartoe gaan, leest zijn eigen kopie. Daarop staat geen vervoersprijs, tenzij de ontvanger het vervoer moet betalen.',
      steps: [
        'Open de lading en tik bij het “Overzicht” op “Vrachtbrief”. Hij opent pagina voor pagina, zoals hij gedrukt wordt.',
        'Heeft de vervoerder de goederen overgenomen, tik dan op “Deze vrachtbrief en de foto’s downloaden” voor één bestand met elke kopie zoals ze getekend is.',
        'Voor iemand zonder account open je “Papieren” en tik je onder “Links naar deze vrachtbrief” op “Maak een link om door te geven”. De link wordt maar één keer getoond: tik nu op “Versturen” of “Kopiëren”.',
        'Wil je een link stoppen, tik dan op zijn rij op “Annuleren” en daarna op “Ja, annuleren”. Een geannuleerde link kan niet weer worden aangezet.',
      ],
      remember: 'De brief wordt gemaakt uit wat je plaatste en bewaard zoals hij getekend is.',
    },
    packages: {
      title: 'Meerdere pakketten onder één vrachtbrief',
      body: 'Drie pallets en tien dozen voor één ontvanger zijn één lading met één vrachtbrief. Eén lading is voor één ontvanger, want een vrachtbrief noemt er één: pakketten voor iemand anders zijn een eigen lading. Noem elke soort één keer, op een eigen regel, en de app telt ze op. Een lading bevat hooguit 500 pakketten. Zand of graan, gestort of gekipt, is de uitzondering: dat heeft geen pakketten, alleen een gewicht.',
      steps: [
        'Vul bij “Wat het is” een regel in onder “De pakketten”: “Hoeveel”, “Soort pakket” en “Gewicht per stuk, in kg”. Met “Andere pakketten toevoegen” krijg je nog een regel. Voor zand of graan vink je in plaats daarvan “Het is los gestort: geen colli” aan.',
        'Open de lading. Kies onder “Hoe de pakketten te herkennen zijn” voor “Ons label op elk pakket”, met de naam van de ontvanger groot op elk pakket, of voor “Mijn eigen labels”.',
        'Tik bij ons label op “Labels printen” en plak er één op elk pakket, genummerd 1 van 3, 2 van 3. “Paklijst” opent een lijst om te printen en bij de goederen te doen. Er staat geen prijs op.',
        'Doe dit voordat de chauffeur komt: alleen jij verandert hoe de pakketten zijn gemarkeerd, en alleen tot de chauffeur de goederen overneemt.',
      ],
      remember: 'Eén ontvanger, één vrachtbrief: noem elke soort pakket één keer en markeer ze vóór het ophalen.',
    },
    pickup: {
      title: 'Vóór het ophalen: zegels, instructies en wat de chauffeur noteert',
      body: 'Vóór het ophalen bepaal je wat de chauffeur bij de deur leest. Je schrijft elk zegel zelf op, en de chauffeur leest het van de deur af: bij een nummer dat niet het jouwe is, vertrekt de lading niet. De chauffeur krijgt het nummer van een zegel vóór het ophalen nooit te zien. Eist het bedrijf van het land een zegel voor jouw soort lading, dan worden de goederen niet overgenomen zolang er geen is opgeschreven. Wat de chauffeur over de goederen noteert bij het overnemen, staat bij de lading. Het bindt jou alleen als je ermee akkoord gaat.',
      steps: [
        'Open de lading, dan “Papieren”, en zoek “Zegels”. Tik op “Een zegel opschrijven”: het nummer zoals erop gedrukt, de klasse, wie het sloot en drie foto’s. Tik dan op “Schrijf het zegel op”. Met “Haal het eraf” haal je er vóór het ophalen een weg.',
        'Onder “Onderweg” zegt “Voor de chauffeur” wat de chauffeur te horen krijgt. Met “Wijzig de instructies” schrijf je het opnieuw tot de goederen zijn overgenomen. Daarna gebruik je “Voeg een notitie voor de chauffeur toe”: de chauffeur hoort het meteen, en wat je eerder zei blijft staan.',
        'Heeft de chauffeur iets genoteerd, dan toont “Papieren” “Wat de chauffeur bij het ophalen noteerde”. Tik op “Akkoord”, of tik op “Betwisten” en zeg waarom. Je antwoordt één keer, en je woorden komen op de brief naast die van de chauffeur.',
      ],
      remember: 'Zegels, labels en instructies zijn van jou tot de goederen zijn overgenomen, en een notitie van de chauffeur bindt je alleen als je akkoord gaat.',
    },
    road: {
      title: 'Onderweg: waar de lading is, en wie je moet inlichten',
      body: 'Open de lading en tik op “Onderweg”. Je ziet wat de chauffeur onderweg meldde, op volgorde, en wanneer de lading wordt verwacht. Een lading die door de politie of de douane wordt tegengehouden, zegt “Vastgehouden door een autoriteit”, door wie en sinds wanneer, tot hij wordt vrijgelaten. Beide keren krijg je bericht onder de bel. Jij en de chauffeur kunnen elkaar berichten sturen vanaf het moment dat de chauffeur de lading neemt tot zeven dagen na de aflevering. Had een lading er al moeten zijn, dan vraagt de app het aan de chauffeur. Komt er twee uur later geen antwoord, dan krijgen jij en het wagenpark van de chauffeur bericht.',
      steps: [
        'Tik op “Stuur de chauffeur een bericht” en schrijf iets, of tik op een kant-en-klare vraag zoals “Waar ben je nu?”. De chauffeur krijgt het meteen. Een kijker kan de chauffeur geen bericht sturen.',
        'Onder “Foto’s van deze lading” zie je de foto’s die bij het laden en bij de aflevering zijn gemaakt.',
        'Tik op de bel. Een melding opent de lading bij het onderdeel waar ze over gaat. Met “Markeer als gelezen” en “Alles als gelezen markeren” verdwijnt het getal. De inbox is van het hele bedrijf: een kijker kan hem lezen, maar geen melding als gelezen markeren.',
        'Deel “Tracking” bij het “Overzicht” met wie de goederen ontvangt. Het laat zien dat een lading onderweg is vastgehouden, maar nooit door wie of waar.',
      ],
      remember: 'Alles wat er onderweg gebeurt, komt bij het onderdeel “Onderweg” van de lading en bij de bel.',
    },
    door: {
      title: 'Aflevering: de code, de deur en een weigering',
      body: 'Een lading die zegt wie hem ontvangt, krijgt een afleveringscode, en als een chauffeur de lading heeft, komt hij zonder jou bij de ontvanger. De chauffeur kan de lading alleen als afgeleverd markeren met die code, of nadat jij zegt dat hij is aangekomen. Bij de deur noteert de chauffeur de naam van de ontvanger en alles wat de ontvanger anders vond dan de brief zegt: dat wordt gemeld, nooit beoordeeld. Weigert de ontvanger de goederen, dan houdt de chauffeur ze, en jij zegt binnen 48 uur waar ze heen gaan, en je betaalt het vervoer. Komt er geen antwoord op tijd, dan gaan ze terug naar de plek waar ze zijn opgehaald, op jouw kosten.',
      steps: [
        'Geef bij “Op de dag zelf” “Naam van de ontvanger, zoals op het ID”, “Telefoon van de ontvanger” en “E-mailadres van de ontvanger”. De code staat als “Afleveringscode” bij het “Overzicht”. Is de e-mail teruggekomen, geef de code dan zelf door, of typ “Een ander e-mailadres” en tik op “Stuur de code daarheen”.',
        'Heeft de ontvanger de goederen maar geen code, en heb je zelf met hem gesproken, tik dan op “Het is aangekomen”, vink “Ik heb zelf met de ontvanger gesproken, en die heeft het” aan en tik op “Ja, het is aangekomen”.',
        'Geweigerd bij de deur: kies bij het “Overzicht” “Terug naar …” de plek waar de goederen zijn opgehaald, “Naar een andere plek”, of “Afstand doen”. Terug of elders vervoert de chauffeur die ze heeft ze als nieuwe lading tegen de prijs van zijn voertuig, en jij betaalt die. Bij afstand gaat er niets op reis.',
        'Gedeeltelijk geweigerd: de rest is afgeleverd en zoals gewoonlijk getekend. Alleen het geweigerde deel wacht op jouw antwoord.',
      ],
      remember: 'De afzender beslist binnen 48 uur waar geweigerde goederen heen gaan, en betaalt.',
    },
    wrong: {
      title: 'Als er achteraf iets misgaat',
      body: 'Een probleem met de goederen wordt gemeld, niet beoordeeld. Je meldt het binnen zeven dagen na de aflevering, en SeeBuyGet beslist niets: tenzij een bedrijf van SeeBuyGet dekking voor de lading heeft toegezegd, beslist niemand van het netwerk erover en betaalt niemand. De vrachtbrief, bevroren met jouw woorden erop, is het schadeclaimrapport, dat je met een link aan de vervoerder of je verzekeraar geeft. Waar de afgesproken handelsterm het risico bij de ontvanger legde, claimt de ontvanger, niet jij. Alleen iemand die mag handelen, geen kijker, trekt een lading in, beoordeelt de vervoerder of meldt een probleem.',
      steps: [
        'Open de lading, dan “Claim”, en tik op “Meld een probleem met de goederen”. Kies “Beschadigd”, “Te weinig: een deel ontbreekt” of “Helemaal niet ontvangen”, zeg wat je vond, voeg een foto toe als je er een hebt en tik op “Verstuur de claim”.',
        'Wil je een lading terugnemen, open hem dan, vul “Waarom (de vervoerder krijgt bericht)” in en tik op “Trek hem in”. Dat kan alleen tot de goederen zijn overgenomen.',
        'Is de lading afgeleverd, dan vraagt “Hoe deed de vervoerder het?” om een cijfer van 1 tot 5. Je score komt in het dossier van de vervoerder.',
        'Een chauffeur die zegt dat je niet hebt betaald, staat bij de lading als “Niet betaald, zegt de chauffeur”. Heb je wel betaald, tik dan op “Wij hebben betaald — geef de referentie”: een mobiele-geldcode, een bankreferentie, of wanneer en aan wie je contant geld gaf. Eén antwoord wordt bewaard.',
      ],
      remember: 'Meld binnen zeven dagen: de bevroren brief is het rapport, en niemand van SeeBuyGet oordeelt erover.',
    },
    after: {
      title: 'Na de lading: papieren, oudere gegevens en wie wat mag',
      body: 'Een lading die een douanegrens over gaat, wordt niet overgenomen voordat je de handelsfactuur ondertekent, of zegt dat je eigen factuur met de goederen meereist. Tussen EU-landen is geen factuur nodig. Tussen Kenia en Ethiopië draagt de lading ook een grensmanifest voor de post Moyale. Ladingen die meer dan 60 dagen geleden klaar waren, staan pas in de lijst als je erom vraagt. Elke persoon van het bedrijf heeft een rol, en wat hij doet, wordt onder zijn naam vastgelegd.',
      steps: [
        'Open de lading, dan “Papieren”. Tik onder “Papieren voor de goederen” op “De handelsfactuur schrijven”, geef elke regel met waarde en code, en tik op “De factuur ondertekenen”. Of tik op “Onze eigen factuur reist met de goederen mee”.',
        'Tik onder de lijst met ladingen op “Toon die ook” om ladingen te zien die meer dan 60 dagen geleden klaar waren.',
        'Een eigenaar tikt onder “Mensen” op “Voeg iemand toe”. Eigenaar: alles, ook de mensen. Boeker: het dagelijkse werk. Financiën: hetzelfde werk als een boeker. Kijker: ziet alles, verandert niets.',
        'Alleen een eigenaar koppelt onder “Vervoerders” een contract met een vervoerder, of beëindigt er een. Ladingen die al besteld zijn, worden nog steeds afgeleverd.',
      ],
      remember: 'Een kijker ziet alles en verandert niets; alleen een eigenaar beheert mensen en vervoerders.',
    },
  },
  scenes: {
    refused: {
      situation: 'Daniel stuurt zakken bonen vanuit Mombasa voor Kilima Traders. De ontvanger in Nairobi weigert 4 van de 10 zakken en zegt dat ze vochtig zijn. De chauffeur heeft de andere 6 getekend als afgeleverd, en houdt de 4 geweigerde.',
      options: {
        wait: {
          say: 'Niets doen, en de chauffeur het met de ontvanger laten regelen.',
          then: 'Niemand beslist. Na 48 uur gaan de 4 zakken terug naar de plek waar ze zijn opgehaald, op zijn kosten, want dat gebeurt er als er geen antwoord komt.',
        },
        decide: {
          say: 'De lading openen en binnen 48 uur kiezen: “Terug naar …” de ophaalplek, “Naar een andere plek”, of “Afstand doen”.',
          then: 'De goederen gaan zoals hij zei. Terug of elders vervoert de chauffeur ze als nieuwe lading tegen de prijs van zijn voertuig, en hij betaalt die. De 6 afgeleverde blijven afgeleverd.',
        },
        receiver: {
          say: 'De chauffeur zeggen de 4 zakken bij de ontvanger te laten, die ze weigerde.',
          then: 'De chauffeur houdt geweigerde goederen tot de afzender zegt waar ze heen gaan. Ze laten staan is alleen “Afstand doen”, wat Daniel bij de lading moet kiezen, en de kosten daarvan zijn voor hem.',
        },
      },
      rule: 'Geweigerde goederen wachten op de afzender, die binnen 48 uur beslist waar ze heen gaan, en betaalt.',
    },
    seal: {
      situation: 'Pieter verscheept een container bloemen van Rotterdam naar Sofia voor Noord Fruit. Bij “Zegels” staat dat een zegel verplicht is, en er is er geen opgeschreven. De chauffeur komt over een uur.',
      options: {
        write: {
          say: 'Open “Papieren”, tik op “Een zegel opschrijven”, geef het nummer, de klasse en wie het sloot, voeg de drie foto’s toe en tik op “Schrijf het zegel op”.',
          then: 'Het zegel staat in het dossier, bij de container en de pakketten van de lading. De chauffeur leest het bij het ophalen van de deur af, en de lading kan worden overgenomen.',
        },
        phone: {
          say: 'De chauffeur het zegelnummer telefonisch doorgeven en hem de lading laten overnemen.',
          then: 'De chauffeur krijgt het nummer van een zegel vóór het ophalen nooit te zien, en waar een zegel verplicht is, worden de goederen pas overgenomen als er een in de app is opgeschreven.',
        },
        skip: {
          say: 'Het overslaan: de lading is maar één dag onderweg.',
          then: 'Waar het bedrijf van het land een zegel eist, worden de goederen zonder zegel niet overgenomen, en de lading vertrekt niet.',
        },
      },
      rule: 'Schrijf elk zegel vóór het ophalen in de app op: de chauffeur leest het van de deur af.',
    },
    nocode: {
      situation: 'Amina stuurde een lading tegels vanuit Plovdiv. De ontvanger in Varna heeft de goederen, maar is de afleveringscode kwijt. Amina heeft net zelf met de ontvanger gesproken.',
      options: {
        driver: {
          say: 'De chauffeur via de chat zeggen toch af te leveren.',
          then: 'De chauffeur kan de lading niet als afgeleverd markeren zonder de code, of zonder het eigen woord van Amina bij de lading. Een chatbericht is dat woord niet.',
        },
        post: {
          say: 'De lading opnieuw plaatsen, zodat hij een nieuwe code krijgt.',
          then: 'Dat zou een tweede lading voor dezelfde goederen zijn. De eerste blijft open, en er wordt niets afgeleverd.',
        },
        arrived: {
          say: 'De lading openen, op “Het is aangekomen” tikken, “Ik heb zelf met de ontvanger gesproken, en die heeft het” aanvinken en op “Ja, het is aangekomen” tikken.',
          then: 'Bij de lading staat dat zij zei dat hij is aangekomen. De chauffeur kan nu zonder de code afleveren.',
        },
      },
      rule: 'Tik alleen op “Het is aangekomen” als je zelf met de ontvanger hebt gesproken: de chauffeur kan dan zonder de code afleveren.',
    },
    reserve: {
      situation: 'Wanjiru verscheept maismeel vanuit Eldoret. Bij het ophalen schreef de chauffeur dat één zak gescheurd was. Zij zag het laden, en elke zak was heel. Bij “Wat de chauffeur bij het ophalen noteerde” staat “Niet beantwoord”.',
      options: {
        dispute: {
          say: 'Tik op “Betwisten”, zeg waarom de zak heel was, en verstuur het.',
          then: 'Haar woorden komen op de vrachtbrief naast die van de chauffeur. Zij antwoordt één keer.',
        },
        agree: {
          say: 'Tik op “Akkoord”, zodat er niets openstaat.',
          then: 'Een voorbehoud bindt de afzender alleen als hij akkoord gaat. Akkoord gaan zegt op de brief dat zij een gescheurde zak aanvaardt, en dat doet ze niet.',
        },
        ignore: {
          say: 'Het laten rusten: het verdwijnt vanzelf.',
          then: 'De notitie van de chauffeur blijft op de brief en bij de lading staan als “Niet beantwoord”. Ze bindt haar niet, maar haar kant ervan wordt nooit verteld.',
        },
      },
      rule: 'Een voorbehoud van de chauffeur bindt je alleen als je akkoord gaat. Antwoord één keer, en zeg waarom als je het betwist.',
    },
    viewer: {
      situation: 'Hannah is kijker in een bedrijf dat vanuit Rotterdam verscheept. Een lading staat nog op het open bord, en ze ziet dat het adres niet klopt. Ze wil hem intrekken.',
      options: {
        try: {
          say: 'Zoeken naar “Trek hem in” bij het “Overzicht” van de lading en erop tikken.',
          then: 'Een kijker ziet alles en verandert niets, dus de knop wordt haar niet getoond.',
        },
        owner: {
          say: 'Het zeggen tegen iemand die mag handelen, een boeker of een eigenaar, en vragen de lading in te trekken.',
          then: 'Die opent de lading, vult “Waarom (de vervoerder krijgt bericht)” in en tikt op “Trek hem in”. Daarna kan een nieuwe lading met het juiste adres worden geplaatst.',
        },
        again: {
          say: 'Een tweede lading met het juiste adres plaatsen en de eerste laten staan.',
          then: 'Een kijker kan ook geen lading plaatsen, en de eerste lading zou met het verkeerde adres op het open bord blijven.',
        },
      },
      rule: 'Een kijker ziet alles en verandert niets: vraag het iemand die mag handelen.',
    },
    paid: {
      situation: 'Pieter gaf afgelopen dinsdag contant geld aan het kantoor van het wagenpark van de chauffeur in Sofia. Nu staat bij zijn lading “Niet betaald, zegt de chauffeur”.',
      options: {
        pay: {
          say: 'Nog een keer betalen, zodat de chauffeur tevreden is.',
          then: 'Dat is niet nodig: SeeBuyGet oordeelt over geen van beide kanten, en hij kan antwoorden met wat hij al deed.',
        },
        wait: {
          say: 'Afwachten: SeeBuyGet lost het wel op tussen hen.',
          then: 'SeeBuyGet houdt geen geld voor de lading vast en lost niets op. Komt er een week later nog geen antwoord, dan krijgen chauffeurs het te zien voordat ze zijn ladingen aannemen.',
        },
        reference: {
          say: 'Tik op “Wij hebben betaald — geef de referentie”, en schrijf wanneer en aan wie hij het contante geld gaf.',
          then: 'De chauffeur krijgt bericht, en chauffeurs zien zijn antwoord naast wat er gezegd is, als betwist in plaats van onbetaald. Eén antwoord wordt bewaard.',
        },
      },
      rule: 'Heb je wel betaald, antwoord dan met een referentie die de chauffeur kan nagaan. SeeBuyGet oordeelt over geen van beide kanten.',
    },
  },
  questions: {
    board: {
      ask: 'Je plaatst een lading op het open bord zonder ophaaldag. Wie kan hem lezen nadat je op “De lading plaatsen” tikt?',
      options: {
        all: 'Elke vervoerder op SeeBuyGet, meteen.',
        contract: 'Alleen de vervoerders met wie je een contract hebt, die hem als eerste ophalen.',
        accept: 'Niemand, tot je de prijs van een vervoerder aanvaardt.',
      },
      why: 'Op het open bord kan elke vervoerder op SeeBuyGet de lading lezen. Alleen een bestelling onder een contract gaat naar die ene vervoerder.',
    },
    money: {
      ask: 'Wie betaalt de vervoerder voor een lading die je plaatst?',
      options: {
        seebuyget: 'SeeBuyGet int de prijs bij jou en betaalt de vervoerder.',
        receiver: 'De ontvanger betaalt de vervoerder altijd bij de deur.',
        you: 'Jij, direct of via je eigen betaalsysteem.',
      },
      why: 'SeeBuyGet neemt, bewaart of verstuurt geen geld voor je ladingen. De app houdt de gegevens bij: de prijs, de factuur van de vervoerder en of die betaald is.',
    },
    collectday: {
      ask: 'Je geeft volgende week een ophaaldag op bij “Ophalen op (optioneel)”, en plaatst de lading. Wat gebeurt er?',
      options: {
        now: 'Hij komt meteen op het open bord, met die dag erbij.',
        waits: 'Hij wacht, door geen enkele vervoerder gezien, tot 08:00 op die dag. Dan komt hij op het bord.',
        refused: 'Hij wordt geweigerd: een lading wordt alleen voor vandaag geplaatst.',
      },
      why: 'Een lading met een latere ophaaldag wacht buiten het bord tot 08:00 op die dag. “Controleren en plaatsen” zegt dat voordat je plaatst.',
    },
    contractprice: {
      ask: 'Je bestelt een lading onder een contract met een vervoerder. Waar staat de prijs?',
      options: {
        contract: 'In je eigen contract met de vervoerder. SeeBuyGet houdt de bestelling, de brief en de tracking bij.',
        board: 'De bordprijs voor deze afstand.',
        step: 'Je noemt hem zelf bij “Waarde en prijs”.',
      },
      why: 'Onder een contract zijn de prijs en de manier van betalen een zaak tussen jou en de vervoerder. In de app valt er geen prijs te kiezen.',
    },
    noteprice: {
      ask: 'Toont de kopie van de vrachtbrief voor de ontvanger de vervoersprijs?',
      options: {
        always: 'Altijd, zodat de ontvanger hem kan controleren.',
        never: 'Nooit, wie het vervoer ook betaalt.',
        unless: 'Nee, tenzij de ontvanger het vervoer moet betalen.',
      },
      why: 'De prijs is een zaak tussen de afzender en de vervoerder. De kopie voor de ontvanger toont hem alleen waar de afgesproken term het vervoer voor rekening van de ontvanger maakt.',
    },
    link: {
      ask: 'Je verzekeraar heeft geen account en heeft de vrachtbrief nodig. Wat doe je?',
      options: {
        login: 'Je eigen inloggegevens geven.',
        once: 'Een link maken om door te geven en die meteen versturen: hij wordt maar één keer getoond.',
        mail: 'SeeBuyGet vragen het bestand te mailen.',
      },
      why: 'Onder “Links naar deze vrachtbrief” toont “Maak een link om door te geven” de link maar één keer, omdat SeeBuyGet er geen kopie van bewaart. Een kwijtgeraakte link wordt geannuleerd en er komt een andere.',
    },
    packages: {
      ask: 'Drie pallets en tien dozen gaan naar één ontvanger. Hoe plaats je ze?',
      options: {
        one: 'Als één lading, met een regel voor elke soort.',
        many: 'Als dertien ladingen, een per pakket, elk met een eigen brief.',
        single: 'Op één regel, als dertien pakketten van dezelfde soort.',
      },
      why: 'Eén lading is voor één ontvanger, want een vrachtbrief noemt er één. Elke soort of elk gewicht is een eigen regel, en de app telt ze op.',
    },
    labelsuntil: {
      ask: 'Tot wanneer kun je veranderen hoe de pakketten van een lading zijn gemarkeerd?',
      options: {
        delivered: 'Tot de lading bij de ontvanger is afgeleverd.',
        taken: 'Tot de chauffeur de goederen overneemt.',
        price: 'Tot een prijs is afgesproken.',
      },
      why: 'Alleen de afzender verandert hoe pakketten zijn gemarkeerd, en alleen tot de chauffeur de goederen overneemt. De vrachtbrief zegt hoe ze zijn gemarkeerd.',
    },
    sealnum: {
      ask: 'Je schreef een zegel op bij een lading. Wie ziet het nummer vóór het ophalen?',
      options: {
        shown: 'De chauffeur, op de ladingkaart, zodat hij het kan controleren.',
        staff: 'Medewerkers van SeeBuyGet, die het de chauffeur dan vertellen.',
        read: 'Niemand: de chauffeur leest het van de deur af.',
      },
      why: 'Een opgezocht nummer kan een afgelezen nummer niet vervangen. Bij een nummer dat niet het jouwe is, vertrekt de lading niet.',
    },
    reserve: {
      ask: 'Bij het ophalen schreef de chauffeur een notitie over de goederen bij de lading. Wanneer bindt die jou?',
      options: {
        written: 'Zodra de chauffeur hem schrijft.',
        hours: 'Na 48 uur zonder antwoord.',
        agree: 'Alleen als je ermee akkoord gaat.',
      },
      why: 'Een voorbehoud bindt de afzender alleen als die akkoord gaat. Betwist je het, dan komen je woorden op de brief naast die van de chauffeur. Je antwoordt één keer.',
    },
    code: {
      ask: 'Wanneer kan de chauffeur een lading als afgeleverd markeren zonder de afleveringscode?',
      options: {
        arrived: 'Nadat jij op “Het is aangekomen” tikt, na met de ontvanger te hebben gesproken.',
        driver: 'Als de chauffeur zegt dat de ontvanger de goederen heeft en zijn naam geeft.',
        staff: 'Als medewerkers van SeeBuyGet het zeggen.',
      },
      why: 'Zonder de code, of het “Het is aangekomen” van de afzender, kan de chauffeur de lading niet als afgeleverd markeren. Je vinkt aan dat je zelf met de ontvanger hebt gesproken.',
    },
    refuse48: {
      ask: 'Een ontvanger weigerde een deel van een lading, en je antwoordt 48 uur lang niet. Wat gebeurt er met de geweigerde goederen?',
      options: {
        kept: 'De chauffeur houdt ze zo lang als nodig is, en niemand betaalt.',
        back: 'Ze gaan terug naar de ophaalplek, op jouw kosten.',
        receiver: 'De ontvanger houdt ze en betaalt ervoor.',
      },
      why: 'De afzender beslist en betaalt. Komt er binnen 48 uur geen antwoord, dan gaan de goederen terug naar de ophaalplek, op kosten van de afzender.',
    },
    claim7: {
      ask: 'Je goederen zijn beschadigd afgeleverd. Hoe lang heb je om het te melden met “Meld een probleem met de goederen”?',
      options: {
        day: 'Een dag.',
        month: 'Een maand.',
        seven: 'Zeven dagen vanaf de aflevering.',
      },
      why: 'Een probleem wordt gemeld binnen zeven dagen na de aflevering. Daarna zegt het claimdeel dat de tijd voorbij is.',
    },
    viewer: {
      ask: 'Wat kan een kijker van het bedrijf doen bij een lading?',
      options: {
        see: 'Alles zien en niets veranderen.',
        post: 'Ladingen plaatsen, maar ze niet intrekken.',
        rate: 'De vervoerder beoordelen, maar geen ladingen plaatsen.',
      },
      why: 'Een kijker ziet alles en verandert niets: niet plaatsen, intrekken, beoordelen of een probleem melden. Een boeker, financiën of een eigenaar mag dat wel.',
    },
  },
};
