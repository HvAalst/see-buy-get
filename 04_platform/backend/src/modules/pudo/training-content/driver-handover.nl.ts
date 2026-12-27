import type { TrainingWords } from '../training.types';

/** The Driver app, module 1, in Dutch: a translation of driver-handover.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Pakketten, zakken en ladingen aannemen en overdragen',
  summary: 'Wat een winkel of hub je meegeeft, gaat op je badge en wordt geteld. Wat jij overdraagt, gaat op de code van de ontvanger. Weet wat je doet als er te weinig is, een zak is opengesneden, een ontvanger geen code heeft, goederen beschadigd zijn of er geen signaal is.',
  pages: {
    badge: {
      title: 'Je badge is van jou alleen',
      body: 'Een winkel of hub geeft je pakketten en zakken mee op je badge: ze scannen hem, of typen de code eronder. Die code is elke dienst nieuw, dus met alleen je badgenummer wordt niets meegegeven. Wat ze op je badge meegeven, staat op jouw naam, wie het ook vervoert.',
      steps: [
        'Tik aan de balie op “Mijn badge tonen” en houd hem zelf omhoog.',
        'Stuur nooit een foto van je badge, of de code, naar iemand, ook niet naar een collega.',
        'Open “Pasfoto” in het menu en kijk of jij het bent. Ben jij het niet: tik meteen op “Dit ben ik niet”, en dan op “Ja, haal hem weg”.',
      ],
      remember: 'De balie vergelijkt jou met de foto naast je badge, en geeft niets mee aan iemand anders.',
    },
    count: {
      title: 'Tel voordat je bevestigt',
      body: 'Een hub die zakken op je laadt, stuurt een laadlijst, en een winkel die je losse pakketten meegeeft, stuurt een melding. Beide komen in je bel. Wat je bevestigt, zegt dat alles bij je is, en eenmaal bevestigd blijft het bevestigd.',
      steps: [
        'Tel wat in je voertuig ligt tegen de lijst of de melding.',
        'De lijst van een hub, alles is er: tik op “Bevestigen: dit heb ik meegenomen”. Klopt het niet: zeg het bij de hub voordat je wegrijdt, en bevestig niet.',
        'Losse pakketten, alles is er: tik op “Ze zijn er allemaal”.',
        'Er ontbreken er een paar: tik op “Sommige zijn er niet”, vink elk pakket aan dat niet bij je is, en tik op “Stuur de ontbrekende”. De winkel hoort het, en antwoordt wat er is gevonden.',
      ],
      remember: 'Bevestig alleen wat in je voertuig ligt, en zeg wat er ontbreekt voordat je vertrekt.',
    },
    bags: {
      title: 'Zakken: lees het zegel, meld wat niet klopt',
      body: 'Een zak die een winkel of hub op je badge heeft geladen, is nergens ontvangen totdat je het zegel leest en hem fotografeert. Jouw lezing laat de zak zien zoals je hem nam. Een zak die is opengesneden, of niet is zoals hij werd gesloten, wordt nooit geopend en nooit dichtgeplakt: hij wordt gemeld waar hij is.',
      steps: [
        'Tik onder “Mijn ladingen” op de zak, en dan op “Zegel lezen”, lees het nummer van het zegel af en fotografeer de zak.',
        'Opengesneden of niet in orde: tik op “Er klopt iets niet met deze zak”, fotografeer hem zoals hij is, en stuur de melding. De zak wordt vastgehouden en SeeBuyGet operations wordt ingelicht.',
        'De winkel was dicht toen je kwam: tik op “Winkel dicht toen je kwam?”, kies tot drie winkels onder “Winkels in de buurt met ruimte”, en tik op “Vraag het de kopers”.',
        'Heeft geen winkel in de buurt ruimte: houd de zak bij je en bel operations.',
      ],
      remember: 'Wie een zak ontvangt, leest het zegel opnieuw voordat die hem openmaakt, dus wat jij vond, moet vastliggen voordat hij uit je handen gaat.',
    },
    pickup: {
      title: 'Een lading nemen, en onderweg',
      body: 'Wat er bij het ophalen al mis is met de goederen, komt op de vrachtbrief als jouw voorbehoud: de vrachtbrief laat dan zien dat ze al zo waren voordat je ze nam. Zolang de goederen niet in je voertuig zijn, kun je een lading teruggeven. Onderweg meld je een lading die politie of douane vasthoudt meteen in de app.',
      steps: [
        'Een gescheurde zak of te weinig stuks: schrijf het onder “Is er iets mis met de goederen zoals ze zijn overgedragen? (optioneel)” voordat je op “Ophalen bevestigen” tikt.',
        'Kun je de lading niet nemen: open de lading, tik op “Ik kan deze lading niet aannemen”, en zeg waarom. Ze gaat terug naar de markt, met je reden in het dossier.',
        'Vastgehouden: tik op “Vastgehouden door politie of douane?”, zeg wie de lading vasthoudt, en dan “Melden — operations wordt ingelicht”. Operations, de verlader en je kantoor worden ingelicht.',
        'Rij je verder, tik dan op “Vrijgelaten — we rijden door”.',
      ],
      remember: 'Meld het in de app terwijl het gebeurt: een voorbehoud bij het ophalen, een teruggave met de reden, een aanhouding onderweg.',
    },
    door: {
      title: 'Aan de deur: de code, niemand thuis, geweigerd',
      body: 'Een lading die de afzender vooraf heeft betaald, geef je alleen af tegen de afleveringscode. Zonder de code, of zonder dat de afzender zegt dat het is aangekomen, is het niet afgeleverd en word je er niet voor betaald. Kun je niet afleveren, dan blijven de goederen bij jou en hoort de afzender het in de eigen app. SeeBuyGet stuurt een ontvanger nooit een sms.',
      steps: [
        'Vraag om de code en typ die onder “Afleveringscode”. Toont de app een naam, kijk dan of dat de persoon voor je is.',
        'Geen code: tik op “Ik kon niet afleveren”, kies “Ze hebben de afleveringscode niet”, wacht even, en probeer het opnieuw.',
        'Niemand thuis: tik op “Ik kon niet afleveren”, zeg wat er gebeurde, en tik op “De mislukte poging vastleggen”.',
        'Geweigerd: houd de goederen bij je. Binnen 48 uur zegt de afzender waar ze heen gaan: terug, een andere plek, of opgegeven. Je vervoert ze verder als een nieuwe lading die de afzender betaalt; komt er geen antwoord, dan gaan ze terug naar waar ze werden opgehaald.',
      ],
      remember: 'Geef af tegen de code, en houd wat je niet kon afleveren bij je totdat de afzender zegt waar het heen gaat.',
    },
    damage: {
      title: 'Schade wordt gemeld, niet beoordeeld',
      body: 'Aan de deur beslist niemand wiens schuld schade is, en niemand betaalt: jij niet, de ontvanger niet, SeeBuyGet niet. Je schrijft alleen op wat de ontvanger vond, met een foto. Het komt op de vrachtbrief naast de naam van de ontvanger, de aflevering blijft staan, en de afzender wordt ingelicht.',
      steps: [
        'Tel de colli samen met de ontvanger tegen de vrachtbrief.',
        'Vink “De ontvanger vond iets dat niet is zoals de vrachtbrief zegt” aan, schrijf alleen op wat er werd gevonden, en voeg een foto toe van wat beschadigd is.',
        'Een probleem dat later wordt gemeld, staat onder “Mijn ladingen”, in “Gemelde problemen”. Antwoord één keer: wat je zag bij het ophalen en aan de deur, met een eigen foto als je die hebt. Je antwoord wordt naast de melding getoond.',
      ],
      remember: 'Schrijf op wat er werd gevonden, nooit wie de schuld heeft, en geef geen contant geld.',
    },
    paid: {
      title: 'Een lading waarvoor de verlader je rechtstreeks betaalt',
      body: 'Bij sommige ladingen staat dat de verlader je rechtstreeks betaalt, tegen de afgesproken prijs. Daarvoor betaalt SeeBuyGet je niets: de verlader betaalt je. Een betaalbericht op de telefoon van iemand anders kan vals zijn.',
      steps: [
        'Kijk op je eigen telefoon of het geld is binnengekomen.',
        'Heeft de verlader je betaald, vink dan “De verlader heeft me … betaald” aan als je de goederen overdraagt.',
        'Niet betaald aan de deur: jij beslist of je ze overdraagt. Zeg later onder Inkomsten “Ik ben betaald” of “Nog niet betaald”.',
      ],
      remember: 'Geloof je eigen telefoon, nooit het scherm van de verlader.',
    },
    signal: {
      title: 'Geen signaal',
      body: 'Een winkel of hub geeft je niets mee zolang er geen signaal is: je badge moet op dat moment worden gecontroleerd. Je kunt nog wel zelf een zak meenemen door bij de zak de QR-code te scannen: die wacht op je telefoon, nog niet bevestigd, en gaat zodra er signaal is. Een getypt nummer met controlecode heeft signaal nodig.',
      steps: [
        'Zet de locatie van je telefoon aan, en ga bij de zak staan.',
        'Scan de QR-code, lees het zegel en fotografeer de zak.',
      ],
      remember: 'Begin je dienst waar signaal is: het einde ervan, en een zegellezing, kunnen op je telefoon wachten.',
    },
  },
  scenes: {
    badge: {
      situation: 'Een collega met een ander voertuig biedt aan je zakken op te halen bij een winkel aan de andere kant van de stad. Je collega vraagt je een foto van je badgescherm te sturen.',
      options: {
        photo: {
          say: 'Stuur de foto: de winkel kan hem van de telefoon scannen.',
          then: 'De winkel ziet jouw foto en jouw naam naast de badge, niet die van je collega, en hoort niets mee te geven. Doet de winkel dat toch, dan staan de zakken op jouw naam terwijl iemand anders ze vervoert.',
        },
        no: {
          say: 'Zeg nee, en haal ze zelf op.',
          then: 'De zakken gaan naar de persoon van wie de badge wordt gescand, en het dossier zegt wie ze heeft. Er staat niets op jouw naam wat niet in jouw handen is.',
        },
        code: {
          say: 'Stuur in plaats van de foto de code onder je badge.',
          then: 'De code werkt de hele dienst. Wat ertegen wordt meegegeven, staat op jouw naam, vervoerd door iemand die de balie nooit heeft gecontroleerd.',
        },
      },
      rule: 'Je badge is van jou alleen. Een balie geeft alleen iets mee aan de persoon op de pasfoto, en wat ze meegeeft, staat op naam van die persoon.',
    },
    loose: {
      situation: 'Een winkel gaf je losse pakketten mee. De melding in je bel noemt er zeven. In je voertuig tel je er zes.',
      options: {
        all: {
          say: 'Tik op “Ze zijn er allemaal”. De winkel vindt de laatste wel.',
          then: 'Je hebt een pakket bevestigd dat niet bij je is. Ontbreekt het later, dan zegt je eigen antwoord dat jij het had.',
        },
        ignore: {
          say: 'Laat de melding liggen. Het is maar één pakket.',
          then: 'De winkel hoort niet dat er een ontbreekt, dus niemand zoekt ernaar terwijl het misschien nog op de vloer van de winkel ligt.',
        },
        some: {
          say: 'Tik op “Sommige zijn er niet”, vink het pakket aan dat niet bij je is, en tik op “Stuur de ontbrekende”.',
          then: 'De winkel hoort welk pakket het is en antwoordt wat er is gevonden. Je antwoord verplaatst geen pakket en brengt niemand iets in rekening.',
        },
      },
      rule: 'Tel voordat je bevestigt. Bevestig alleen wat in je voertuig ligt.',
    },
    cut: {
      situation: 'Bij een stop zie je dat een zak die je vervoert, aan één kant is opengesneden.',
      options: {
        report: {
          say: 'Tik op “Er klopt iets niet met deze zak”, fotografeer hem zoals hij is, en stuur de melding.',
          then: 'De zak wordt vastgehouden waar hij is en SeeBuyGet operations wordt ingelicht. Hij gaat naar niemand over totdat operations heeft gekeken en hem heeft vrijgegeven.',
        },
        tape: {
          say: 'Plak hem dicht met tape en lever hem af zoals altijd.',
          then: 'Wie hem ontvangt, bekijkt de zak voordat die hem openmaakt. Daar wordt de tape gevonden, en de zak was het laatst in jouw handen.',
        },
        check: {
          say: 'Maak hem open om te zien wat er ontbreekt, en meld het daarna.',
          then: 'Zodra je hem hebt geopend, kan niemand meer zeggen wat er werd weggenomen voordat hij bij jou kwam en wat daarna.',
        },
      },
      rule: 'Een zak die niet is zoals hij werd gesloten, wordt met een foto gemeld en vastgehouden. Maak hem nooit open.',
    },
    door: {
      situation: 'Je levert een lading af die de afzender vooraf heeft betaald. De app vraagt om de “Afleveringscode”. De persoon aan de deur zegt de ontvanger te zijn en toont een ID-kaart, maar heeft de code niet.',
      options: {
        hand: {
          say: 'Geef het af: de ID-kaart laat zien wie het is.',
          then: 'Zonder de code, of zonder dat de afzender zegt dat het is aangekomen, is het niet afgeleverd: de vrachtprijs gaat terug naar wie betaalde, en jij wordt niet betaald voor de lading.',
        },
        nocode: {
          say: 'Tik op “Ik kon niet afleveren”, kies “Ze hebben de afleveringscode niet”, en wacht even.',
          then: 'De code wordt opnieuw naar de ontvanger gestuurd en de afzender wordt gevraagd te zeggen dat het is aangekomen. Probeer het dan opnieuw, en geef het af met de code.',
        },
        later: {
          say: 'Laat de goederen daar achter, en typ de code in zodra die is gevonden.',
          then: 'De goederen zijn uit je handen zonder dat je iets kunt laten zien. Komt de code nooit, dan is het niet afgeleverd, en word je niet betaald.',
        },
      },
      rule: 'Een lading die de afzender vooraf heeft betaald, geef je af tegen de afleveringscode.',
    },
    damage: {
      situation: 'Aan de deur maakt de ontvanger een doos open en vindt een kapot onderdeel. De ontvanger vraagt je er nu voor te betalen.',
      options: {
        pay: {
          say: 'Geef wat contant geld, zodat iedereen verder kan.',
          then: 'SeeBuyGet beoordeelt de claim niet en betaalt hem niet, en niemand aan de deur doet dat. Contant geld dat je geeft, wordt nergens vastgelegd, en er kan nog steeds een claim komen.',
        },
        judge: {
          say: 'Schrijf op de vrachtbrief dat het aan de verpakking van de afzender ligt, niet aan jou.',
          then: 'Schuld wordt niet aan de deur bepaald, niet door jou en door niemand anders. De vrachtbrief bewaart wat er werd gevonden, en jouw woorden over schuld worden erbij bewaard.',
        },
        note: {
          say: 'Vink “De ontvanger vond iets dat niet is zoals de vrachtbrief zegt” aan, schrijf alleen op wat er werd gevonden, en voeg een foto toe.',
          then: 'Het komt op de vrachtbrief naast de naam van de ontvanger, de aflevering blijft staan, en de afzender wordt ingelicht.',
        },
      },
      rule: 'Schade wordt gemeld, niet beoordeeld. Schrijf op wat er werd gevonden, voeg een foto toe, en aan de deur betaalt niemand.',
    },
    signal: {
      situation: 'Er is geen signaal bij een winkel. Je komt een gesloten zak halen die op je ladingen staat. De winkelier biedt aan je badge te scannen zodat je kunt gaan.',
      options: {
        scan: {
          say: 'Zet de locatie van je telefoon aan, ga bij de zak staan, scan de QR-code, lees het zegel en fotografeer hem.',
          then: 'De zak wordt op je telefoon bewaard, nog niet bevestigd, en gaat zodra er signaal is.',
        },
        badge: {
          say: 'Laat de winkelier je badge scannen: het gaat door als het signaal terug is.',
          then: 'Een winkel of hub geeft een chauffeur alleen een zak mee met signaal: de badge wordt op dat moment gecontroleerd. Er wordt niets op hun telefoon bewaard.',
        },
        typed: {
          say: 'Typ het nummer van de zak en de controlecode onder de QR-code.',
          then: 'Een getypt nummer met controlecode heeft ook signaal nodig. De app zegt dat, en de zak blijft bij de winkel.',
        },
      },
      rule: 'Geen signaal: neem een zak zelf mee door bij de zak de QR-code te scannen. Een winkel of hub geeft je niets mee totdat er signaal is.',
    },
  },
  questions: {
    badgecode: {
      ask: 'Wat heeft een winkel of hub van je nodig om je hun pakketten mee te geven?',
      options: {
        number: 'Je badgenummer, hardop voorgelezen.',
        badge: 'Je badge uit “Mijn badge tonen”, gescand of met de code getypt.',
        plate: 'Het kenteken van je voertuig en de naam waarmee je je hebt aangemeld.',
      },
      why: 'De code aan het eind is elke dienst nieuw: met alleen je badgenummer wordt niets meegegeven.',
    },
    photo: {
      ask: 'De pasfoto die balies tonen, ben jij niet. Wat doe je?',
      options: {
        wait: 'Zeg het aan het eind van de maand tegen je kantoor.',
        id: 'Zeg niets, en laat balies in plaats daarvan je ID-kaart zien.',
        notme: 'Tik er meteen onder op “Dit ben ik niet”.',
      },
      why: 'Balies tonen hem meteen niet meer, en SeeBuyGet bekijkt hem. Een balie geeft niets mee aan iemand die niet de persoon op de foto is.',
    },
    loadout: {
      ask: 'De laadlijst van een hub zegt vijf zakken. Er liggen er vier in je voertuig. Wat doe je?',
      options: {
        say: 'Zeg het bij de hub voordat je wegrijdt, en bevestig de lijst niet.',
        confirm: 'Bevestig de lijst, en stuur de hub later op de dag een bericht erover.',
        drive: 'Rij weg: de volgende hub telt ze wel.',
      },
      why: 'Eenmaal bevestigd, blijft het bevestigd. Een lijst die je bevestigt, zegt dat alles bij je is.',
    },
    carried: {
      ask: 'Een hub laadde een zak op je badge. Onder “Mijn ladingen” staat “Zegel lezen”. Waarom?',
      options: {
        records: 'Het is alleen voor je eigen administratie.',
        pay: 'Zo word je betaald voor het vervoeren van de zak.',
        received: 'De zak is nergens ontvangen totdat je het zegel leest en hem fotografeert.',
      },
      why: 'Jouw lezing laat de zak zien zoals je hem nam. Wie hem ontvangt, leest het zegel opnieuw voordat die hem openmaakt.',
    },
    closed: {
      ask: 'Je komt aan met een zak en de winkel is dicht. Wat doe je?',
      options: {
        leave: 'Laat de zak achter bij een buur van de winkel en maak een foto als bewijs.',
        find: 'Tik op “Winkel dicht toen je kwam?”, kies tot drie winkels in de buurt, en tik op “Vraag het de kopers”.',
        home: 'Houd hem bij je totdat de winkel weer open is, en zeg het niemand.',
      },
      why: 'De winkel en operations horen dat hij dicht was, en de kopers kiezen uit wat jij koos. Heeft geen winkel in de buurt ruimte, houd de zak dan bij je en bel operations.',
    },
    text: {
      ask: 'Er is niemand aan de deur om een lading aan te nemen. Wat doe je?',
      options: {
        sms: 'Zoek het telefoonnummer van de ontvanger op en stuur een sms dat je er was.',
        leave: 'Laat de goederen bij de deur achter en maak een foto.',
        app: 'Tik op “Ik kon niet afleveren”, zeg wat er gebeurde, en tik op “De mislukte poging vastleggen”.',
      },
      why: 'De goederen blijven bij jou en de afzender hoort het in de eigen app, zodat die de ontvanger kan bellen of je kan zeggen waar je ze heen brengt. SeeBuyGet stuurt een ontvanger nooit een sms.',
    },
    refused: {
      ask: 'De ontvanger weigert de goederen aan de deur. Wat gebeurt ermee?',
      options: {
        keep: 'Je houdt ze bij je totdat de afzender zegt waar ze heen gaan.',
        leave: 'Je laat ze bij de deur achter: geweigerd of niet, ze zijn er gebracht en het werk is gedaan.',
        hub: 'Je brengt ze naar de dichtstbijzijnde hub.',
      },
      why: 'De afzender heeft 48 uur om het te zeggen: terug, een andere plek, of opgegeven. Je vervoert ze verder als een nieuwe lading die de afzender betaalt. Komt er geen antwoord, dan gaan ze terug naar waar ze werden opgehaald.',
    },
    reservation: {
      ask: 'Bij het ophalen is één zak gescheurd. Wat doe je?',
      options: {
        later: 'Zeg het aan de deur als je aflevert.',
        note: 'Schrijf het in het vak voor wat niet klopt, voordat je op “Ophalen bevestigen” tikt.',
        fix: 'Plak het met tape en zeg niets; het is maar een kleine scheur.',
      },
      why: 'Het komt op de vrachtbrief als jouw voorbehoud: de vrachtbrief laat dan zien dat de goederen al zo waren voordat je ze overnam.',
    },
    held: {
      ask: 'De politie houdt je onderweg aan en houdt een lading vast. Wat doe je in de app?',
      options: {
        office: 'Niets in de app: bel je kantoor, en laat dat de verlader en SeeBuyGet inlichten als het dat wil.',
        drive: 'Markeer de lading als afgeleverd, want die is uit je handen.',
        say: 'Tik op “Vastgehouden door politie of douane?”, zeg wie de lading vasthoudt, dan “Melden — operations wordt ingelicht”.',
      },
      why: 'Operations, de verlader en je kantoor worden meteen ingelicht. Rij je verder, tik dan op “Vrijgelaten — we rijden door”.',
    },
    nosignal: {
      ask: 'Welke hiervan heeft signaal nodig?',
      options: {
        end: 'Je dienst beëindigen.',
        start: 'Een dienst beginnen.',
        seal: 'Het zegel lezen van een zak die een hub op je heeft geladen.',
      },
      why: 'Een dienst beëindigen en een zegel lezen wachten op je telefoon en gaan zodra er signaal is. Een dienst beginnen en een aanbod aannemen hebben verbinding nodig.',
    },
    shipper: {
      ask: 'Bij een lading staat “De verlader betaalt je rechtstreeks, tegen de hier afgesproken prijs.” Wie betaalt je ervoor?',
      options: {
        sbg: 'SeeBuyGet, een dag na de aflevering.',
        receiver: 'De ontvanger, contant aan de deur.',
        shipper: 'De verlader, tegen de afgesproken prijs.',
      },
      why: 'SeeBuyGet betaalt niets voor zo’n lading. Heeft de verlader betaald, vink dan aan dat je bent betaald; zo niet, dan kun je dat later zeggen onder Inkomsten.',
    },
    payphone: {
      ask: 'De verlader laat je een betaalbericht op de eigen telefoon zien. Wat doe je?',
      options: {
        theirs: 'Dat scherm is genoeg: vink aan dat je bent betaald.',
        own: 'Kijk op je eigen telefoon of het geld is binnengekomen.',
        photo: 'Fotografeer dat scherm als bewijs, en vink aan dat je bent betaald.',
      },
      why: 'Een betaalbericht kan vals zijn. Je eigen telefoon laat zien of je bent betaald.',
    },
    handback: {
      ask: 'Je hebt een lading genomen. Voor het ophalen heeft je voertuig een probleem. Wat doe je?',
      options: {
        handback: 'Open de lading, tik op “Ik kan deze lading niet aannemen”, en zeg waarom.',
        silent: 'Ga niet; de lading vervalt na een tijdje vanzelf.',
        friend: 'Geef de lading aan een andere chauffeur die je kent, zonder het iemand te zeggen.',
      },
      why: 'Zolang de goederen niet in het voertuig zijn, kan een lading worden teruggegeven. Ze gaat terug naar de markt, en je reden staat in het dossier.',
    },
    answer: {
      ask: 'Er is een probleem gemeld bij een lading die je hebt afgeleverd, onder “Mijn ladingen › Gemelde problemen”. Wat doe je?',
      options: {
        call: 'Bel de persoon die het meldde en spreek samen af wat aan die persoon moet worden terugbetaald.',
        once: 'Antwoord één keer: wat je zag bij het ophalen en aan de deur, met een eigen foto als je die hebt.',
        nothing: 'Niets: medewerkers beslissen zonder jou.',
      },
      why: 'Je antwoord wordt naast de melding getoond. De uitkomst wordt afgelezen uit wat is vastgelegd, voor iedereen gelijk.',
    },
  },
};
