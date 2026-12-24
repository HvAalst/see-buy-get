import type { TrainingWords } from '../training.types';

/** The Hub app, module 1, in Dutch: a translation of hub-receive.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Zakken ontvangen en versturen op de vloer',
  summary: 'Een zak komt binnen op zijn zegel en een zak gaat weg met een chauffeur. Lees het zegel voordat je iets openmaakt, houd vast wat niet is zoals het werd gesloten, geef een zak alleen aan de persoon van wie de badge is, en weet wat wacht op de douane, op een chauffeur of op signaal.',
  pages: {
    seal: {
      title: 'Er komt een zak binnen: lees eerst het zegel',
      body: 'Lees het nummer van het zegel af voordat je een zak openmaakt. De app toont je dat nummer nooit, dus jouw lezing telt. Een verkeerd nummer wordt geweigerd, en het scherm telt de verkeerde lezingen. Bij het derde verkeerde nummer op rij wordt de zak vastgehouden en SeeBuyGet operations ingelicht.',
      steps: [
        'Tik op “Zak afleveren”, scan of typ de code van de zak, en tik op “Bekijk deze zak”.',
        'Lees het nummer van het zegel zelf af, en fotografeer de zak zoals hij aankwam, met het zegel in beeld.',
        'Geweigerd? Lees het nog eens, langzaam. Nog steeds niet hetzelfde: tik op “Nog steeds niet hetzelfde? Meld het”, en maak de zak niet open.',
        'De zak is “Zoals hij is gesloten”: tik op “Leeg deze zak”.',
      ],
      remember: 'Lees het zegel voordat je de zak openmaakt, en probeer nooit nummers uit om te zien welk wordt geaccepteerd.',
    },
    held: {
      title: 'Niet zoals hij werd gesloten: houd hem vast en meld het',
      body: 'Niemand maakt een zak open die is doorgesneden, geopend of een verbroken zegel heeft, en niemand sorteert een pakket met een doorgesneden verpakking. Elk wordt gefotografeerd zoals het is en vastgehouden, en SeeBuyGet operations wordt meteen ingelicht. Alleen SeeBuyGet operations kan vrijgeven wat wordt vastgehouden: jij niet, en de eigenaar van de hub ook niet.',
      steps: [
        'Een zak: tik op “Doorgesneden, geopend of het zegel verbroken”, fotografeer hem voordat er iets wordt aangeraakt, en meld het.',
        'Een pakket, tijdens het sorteren: tik op “Verpakking doorgesneden of geopend? Meld het”, fotografeer het zoals het is, en tik op “Meld het — houd het pakket vast”.',
        'Houd het dicht en zet het apart. Het gaat in geen zak, op geen bus en naar niemand totdat operations het vrijgeeft.',
      ],
      remember: 'Wat jij openmaakt, dichtplakt of sorteert, is niet meer te onderscheiden van wat je vond: meld dus eerst en raak niets aan.',
    },
    through: {
      title: 'Zakken voor verderop, zakken uit het buitenland, en wat leeg teruggaat',
      body: 'Een hele zak voor een hub verderop wordt op zijn zegel ontvangen en ongeopend doorgegeven. Een zak uit een ander land wordt op naam overgenomen, door iemand van de hub zelf, ingelogd onder de eigen naam. De eigen inlog van de hub wordt daarvoor geweigerd.',
      steps: [
        'Iedereen op de vloer logt in met “Ik werk hier op de vloer”.',
        'Een zak uit een ander land: scan in “Zak afleveren” de pas op de telefoon van de chauffeur onder “De pas van de chauffeur”, en lees daarna het zegel zoals bij elke zak.',
        'Pallets, rolcontainers of zakken van een webwinkel onder “Binnenkomend”: tel ze na het uitladen bij je deur uit aan wie ze bracht, en tik op “Uitgeteld”.',
      ],
      remember: 'Een zak voor verderop blijft dicht, een zak uit het buitenland neem je over onder je eigen naam, en wat leeg is, gaat terug met wie het bracht.',
    },
    sort: {
      title: 'Pakketten sorteren, en een pakket wegen',
      body: 'Het scherm zegt waar elk pakket heen gaat: een zak, of het schap van je balie. Een melding “Niet gepland om hier te komen” vraagt verder niets van je: de pakketten worden vanaf hier verder gepland, en operations kan het zien. Op een weegschaal die meetelt, wordt een gewicht dat afwijkt van dat van de afzender bij het pakket bewaard, en de afzender wordt ingelicht.',
      steps: [
        'Tik na het leegmaken van een zak op “Begin met sorteren”, of open “Pakketten sorteren”.',
        'Scan de sticker van elk pakket, en leg het waar het scherm zegt.',
        'Om er een te wegen: tik op “Een pakket wegen”, scan het, geef het gewicht in kg, en tik op “Wegen”.',
      ],
      remember: 'Sorteer zoals het scherm zegt. Een gewicht dat je vindt, wordt bewaard en de afzender ingelicht, maar het pakket wordt niet opnieuw geprijsd en stopt niet.',
    },
    customs: {
      title: 'Pakketten uit het buitenland wachten op de douane',
      body: 'Een pakket dat uit het buitenland aankomt, gaat op het douaneschap, onder “Wacht op de douane”. Het wordt niet gesorteerd totdat de douane het laat gaan. Je zegt precies wat de douane besloot, zoals op de kennisgeving staat.',
      steps: [
        'Als het aankomt, tik je ernaast op “Ontvangen van de vervoerder”, en leg je het op het douaneschap.',
        'De douane laat het gaan: tik op “Vrijgegeven door de douane”. Daarna wordt het gesorteerd zoals elk pakket.',
        'De douane houdt het vast: tik op “Aangehouden door de douane”, vul “Wat de douane vraagt te betalen” en “Kenmerk van de douane, zoals op hun bericht” in, en tik op “Aanhouding opslaan”.',
        'Is het betaald: tik op “Betaald: de douane gaf het vrij”.',
      ],
      remember: 'Een pakket dat de douane vasthoudt, blijft op het schap totdat betaald is wat de douane vraagt.',
    },
    door: {
      title: 'Een pakket apart gezet voor een deur',
      body: 'Sommige pakketten gaan als lading naar een deur. Het scherm Sorteren toont ze onder “Gaat naar een deur: apart gezet voor zijn chauffeur”, met de code van de lading. De code van de lading kennen is niet genoeg: het pakket gaat alleen naar de chauffeur die die lading nam, en de kaart toont geen knop totdat een chauffeur de lading heeft genomen.',
      steps: [
        'Houd het pakket apart, buiten elke zak.',
        'Zegt de kaart dat een chauffeur de lading heeft genomen, scan dan diens pas onder “De pas van de chauffeur”.',
        'Tik op “Draag het over”.',
      ],
      remember: 'Zolang geen chauffeur de lading heeft genomen, blijft het pakket bij jou.',
    },
    load: {
      title: 'Een zak op een chauffeur laden: controleer de persoon',
      body: 'Een badge die scant, is niet genoeg. Eronder toont het scherm een foto, een naam en een kenteken: laad alleen voor de persoon op de foto, nooit voor een collega, wat er ook aan de telefoon werd gezegd. Zonder foto laat de ID-kaart of het paspoort zien wie het is.',
      steps: [
        'Tik in “Een zak doorsturen” op de zak, en scan dan de badge op de telefoon van de chauffeur onder “Badge van de chauffeur”.',
        'Vergelijk de foto met de persoon voor je. Is die het niet: laad niets.',
        'Geen foto: vergelijk het gezicht en de naam op de ID-kaart of het paspoort, typ het nummer en tik op “Controleer het nummer”. Je hoort alleen of het het nummer is dat SeeBuyGet heeft.',
        'Een zak die zegt dat hij wacht op ruimte bij de hub waar hij naartoe gaat, blijft op je vloer: hij wordt vanzelf aan chauffeurs aangeboden, en je bel laat het je weten.',
      ],
      remember: 'Niet de persoon op de foto, of twijfel je: geef niets mee.',
    },
    signal: {
      title: 'Geen signaal op de vloer',
      body: 'De Hub-app bewaart een sorteertabel op de telefoon. Zonder signaal ga je daarmee door met pakketten sorteren en zakken ontvangen, en wat je deed, wordt gecontroleerd als het signaal terug is. Een zak op een chauffeur laden is anders: de badge wordt gecontroleerd terwijl het gebeurt, dus dat wordt nooit op de telefoon bewaard en nooit op papier gedaan.',
      steps: [
        'Open de Hub-app minstens één keer per dag met signaal, zodat de tabel vers is.',
        'Sorteer en ontvang zoals op elke dag.',
        'Is het signaal terug, doe dan wat onder “Te verplaatsen” staat en tik op “Gedaan”.',
        'Laad daarna de wachtende zakken met “Een zak doorsturen”.',
      ],
      remember: 'Zonder signaal sorteer je door, en laat je de chauffeur op signaal wachten voordat een zak vertrekt.',
    },
    wall: {
      title: 'Een scherm aan de wand',
      body: 'Een televisie of een computer aan de wand kan de vloer aan iedereen tonen: de vakken, de zakken en de volgende vertrektijden. Niemand meldt zich erop aan, en er kan niets mee worden gedaan. De eigenaar van de hub of een teamleider koppelt het met de telefoon.',
      steps: [
        'Open op het scherm de internetbrowser en ga naar seebuyget.com/tv. Er verschijnt een vierkante code.',
        'Tik in “Instellingen van de hub”, onder “Wandschermen”, op “Een scherm koppelen” en scan de code. Kijk of het scherm dezelfde code toont, geef het een naam en tik op “Dit scherm koppelen”.',
        'Bewaar de pagina op het scherm als bladwijzer: vanaf dan opent het bord met één druk op de knop.',
      ],
      remember: 'Koppel alleen een scherm waar je voor staat, nooit een code die iemand je stuurde.',
    },
  },
  scenes: {
    seal: {
      situation: 'In “Zak afleveren” typ je het nummer dat je van het zegel van een zak afleest. De app zegt dat het niet het nummer is waarmee de zak werd gesloten.',
      options: {
        guess: {
          say: 'Typ andere nummers die erop lijken, totdat er een wordt geaccepteerd.',
          then: 'Elk verkeerd nummer wordt geteld, en het scherm zegt hoeveel tot nu toe. Bij het derde verkeerde nummer op rij wordt de zak vastgehouden en SeeBuyGet operations ingelicht.',
        },
        again: {
          say: 'Lees het nog eens, langzaam, van het zegel zelf af. Nog steeds niet hetzelfde: tik op “Nog steeds niet hetzelfde? Meld het”, en maak de zak niet open.',
          then: 'Een leesfout is meteen rechtgezet. Een zegel dat echt een ander nummer heeft, wordt gemeld met een foto, de zak wordt vastgehouden en SeeBuyGet operations wordt ingelicht.',
        },
        open: {
          say: 'Maak de zak open en tel de pakketten. Zijn ze er allemaal, dan doet het zegel er niet toe.',
          then: 'Zodra je hem openmaakt, kan niemand meer zeggen wat erin zat toen hij werd gesloten. Voor wat er later ontbreekt, moet jouw hub zich verantwoorden.',
        },
      },
      rule: 'Lees het zegel voordat je een zak openmaakt. Een nummer dat niet het nummer is waarmee hij werd gesloten, lees je opnieuw en meld je daarna, maar je maakt hem nooit open.',
    },
    cut: {
      situation: 'Bij een zak die de bus heeft gebracht, is de rits doorgesneden. Het zegel zit er nog aan.',
      options: {
        report: {
          say: 'Tik op “Doorgesneden, geopend of het zegel verbroken”, fotografeer de zak zoals hij is, meld het en laat hem dicht liggen waar hij ligt.',
          then: 'De zak wordt vastgehouden en SeeBuyGet operations wordt meteen ingelicht. Hij wordt ontvangen zodra operations heeft gekeken en hem heeft vrijgegeven.',
        },
        open: {
          say: 'Maak hem open om te zien wat er ontbreekt, en meld het daarna.',
          then: 'De foto toont nu een zak die jij hebt geopend, niet de zak zoals hij aankwam. Wat er werd gevonden, is niet meer te onderscheiden van wat jij hebt gedaan.',
        },
        sort: {
          say: 'Maak hem leeg en sorteer de pakketten zoals altijd. Zeg het de chauffeur de volgende keer.',
          then: 'Pakketten die misschien zijn geopend, reizen door naar hun ontvangers, en niemand is ingelicht. Er is niets vastgehouden, dus er valt niets te onderzoeken.',
        },
      },
      rule: 'Een zak die niet is zoals hij werd gesloten, wordt vastgehouden, gefotografeerd en gemeld. Niemand maakt hem open totdat SeeBuyGet operations heeft gekeken.',
    },
    badge: {
      situation: 'In “Een zak doorsturen” scan je de badge op de telefoon van een chauffeur. De foto en de naam onder de badge zijn van iemand anders. De chauffeur zegt dat de badge van een collega is, die heeft gezegd de zak op te halen.',
      options: {
        plate: {
          say: 'Laad hem: het getoonde kenteken is van het voertuig dat buiten staat.',
          then: 'De zak komt op naam van de collega, terwijl iemand die je niet hebt gecontroleerd ermee wegrijdt. Komt hij niet aan, dan wijst het dossier naar de verkeerde persoon, en jouw hub heeft hem geladen.',
        },
        lend: {
          say: 'Laad hem: de collega zei aan de telefoon dat het goed is.',
          then: 'Een woord aan de telefoon is geen controle. De zak vertrekt op de badge van een ander, en jouw hub heeft hem geladen.',
        },
        photo: {
          say: 'Laad niets. Vraag de collega van wie de badge is om te komen, of vraag de chauffeur voor je om de eigen badge te openen.',
          then: 'De zak wacht op je vloer totdat de juiste persoon voor je staat. Er is niets vertrokken onder de verkeerde naam.',
        },
      },
      rule: 'Laad een zak alleen voor de persoon op de pasfoto. Is het die persoon niet, dan geef je niets mee.',
    },
    abroad: {
      situation: 'Een pakket uit het buitenland ligt op het douaneschap onder “Wacht op de douane”. Volgens de kennisgeving van de douane wordt het vastgehouden totdat er een bedrag is betaald.',
      options: {
        release: {
          say: 'Tik op “Vrijgegeven door de douane”, zodat het niet op het schap blijft liggen.',
          then: 'Het pakket wordt doorgesorteerd zoals elk pakket, terwijl de douane het nog vasthoudt. Het verlaat je hub tegen het besluit van de douane in, op naam van je hub.',
        },
        hold: {
          say: 'Tik op “Aangehouden door de douane”, typ wat de douane wil laten betalen en de referentie zoals op de kennisgeving, en tik op “Aanhouding opslaan”.',
          then: 'Het blijft op het douaneschap. Het scherm zegt wat er betaald moet worden, de referentie, en wie vóór wanneer betaalt. Is het betaald, dan “Betaald: de douane gaf het vrij”.',
        },
        sort: {
          say: 'Sorteer het door: de ontvanger kan de douane betalen bij het ophalen.',
          then: 'Een pakket dat de douane vasthoudt, is niet aan jou om door te sturen. Het blijft hier totdat betaald is wat de douane vraagt.',
        },
      },
      rule: 'Een pakket uit het buitenland wacht op het douaneschap. Zeg precies wat de douane heeft besloten, zoals op de kennisgeving.',
    },
    door: {
      situation: 'Het scherm Sorteren toont een pakket onder “Gaat naar een deur: apart gezet voor zijn chauffeur”. Een chauffeur komt binnen en vraagt erom met de code van de lading. De kaart zegt dat nog geen chauffeur de lading heeft genomen.',
      options: {
        hand: {
          say: 'Geef het mee: de chauffeur kent de code van de lading.',
          then: 'De kaart toont geen knop totdat een chauffeur de lading heeft genomen. Met de hand meegegeven vertrekt het zonder dat ergens staat wie het heeft.',
        },
        bag: {
          say: 'Sorteer het in de zak voor dat gebied, zodat het niet in de weg ligt.',
          then: 'Het gaat naar een winkel in plaats van naar de deur waarvoor het bedoeld was. De lading wacht op een pakket dat hier niet meer is.',
        },
        wait: {
          say: 'Zet het apart. Heeft een chauffeur de lading genomen, scan dan diens pas onder “De pas van de chauffeur” en tik op “Draag het over”.',
          then: 'Het pakket gaat alleen naar de chauffeur die de lading nam, en het dossier zegt wie het heeft.',
        },
      },
      rule: 'Een pakket dat apart is gezet voor een deur, gaat alleen naar de chauffeur die de lading nam, gescand met diens pas.',
    },
    signal: {
      situation: 'Er is geen signaal op de vloer. Een chauffeur komt een volle zak halen en heeft haast.',
      options: {
        wait: {
          say: 'Zeg de chauffeur dat de zak wordt geladen als het signaal terug is. Ga door met sorteren en ontvangen, vanuit de tabel op de telefoon.',
          then: '“Een zak doorsturen” heeft signaal nodig: de badge van de chauffeur wordt gecontroleerd terwijl je het doet. De zak vertrekt met zijn dossier zodra er signaal is.',
        },
        kept: {
          say: 'Laad hem toch: de telefoon bewaart het en stuurt het later.',
          then: 'Een zak die een hub op de badge van een chauffeur laadt, wordt nooit op de telefoon bewaard: de badge moet op dat moment worden gecontroleerd. De app zegt dat er signaal nodig is.',
        },
        paper: {
          say: 'Schrijf de code van de zak en het badgenummer op papier en laat de chauffeur hem meenemen.',
          then: 'De zak vertrekt zonder dossier en met een badge die niemand heeft gecontroleerd. Volgens het dossier ligt hij nog op je vloer.',
        },
      },
      rule: 'Sorteren en ontvangen gaan door zonder signaal. Een zak aan een chauffeur meegeven wacht op signaal.',
    },
  },
  questions: {
    seal: {
      ask: 'Je ontvangt een zak. Waar lees je het zegelnummer af?',
      options: {
        seal: 'Van het zegel zelf.',
        screen: 'Van het scherm van de zak in de Hub-app, dat het zegelnummer toont waarmee hij werd gesloten.',
        tag: 'Van het label van de zak, onder de QR-code.',
      },
      why: 'Het nummer wordt je nooit getoond: wat jij van het zegel afleest, telt.',
    },
    third: {
      ask: 'Wat gebeurt er bij het derde verkeerde zegelnummer op rij?',
      options: {
        held: 'De zak wordt vastgehouden en SeeBuyGet operations ingelicht.',
        opened: 'De zak mag dan worden geopend, zodat de pakketten een voor een kunnen worden geteld.',
        driver: 'De chauffeur die hem bracht, neemt hem weer mee.',
      },
      why: 'Drie verkeerde lezingen op rij zijn geen vergissing meer. De zak wordt vastgehouden totdat operations heeft gekeken.',
    },
    held: {
      ask: 'Een zak bij je hub wordt na een melding vastgehouden. Wie kan hem vrijgeven?',
      options: {
        ops: 'Het team van SeeBuyGet operations.',
        owner: 'De eigenaar van de hub, vanuit “Instellingen van de hub”, zodra de zak is gefotografeerd.',
        you: 'Jij, zodra je hem hebt gefotografeerd.',
      },
      why: 'Een vastgehouden zak of pakket wordt apart gehouden en aan niemand meegegeven. Alleen SeeBuyGet operations geeft het vrij.',
    },
    cutparcel: {
      ask: 'Tijdens het sorteren vind je een pakket met een doorgesneden verpakking. Wat doe je?',
      options: {
        tape: 'Plak het dicht met tape en sorteer het in zijn zak.',
        report: 'Tik op “Verpakking doorgesneden of geopend? Meld het”, en fotografeer het zoals het is.',
        open: 'Maak het open om te zien wat er ontbreekt, en sorteer het daarna.',
      },
      why: 'Het wordt hier vastgehouden: in geen zak gesorteerd, op geen bus geladen, en SeeBuyGet operations wordt meteen ingelicht.',
    },
    badge: {
      ask: 'Je scant de badge van een chauffeur. Het scherm toont een foto, een naam en een kenteken. Wat doe je?',
      options: {
        plate: 'Controleer of het kenteken past bij het voertuig buiten, en laad hem.',
        trust: 'Laad hem: een badge die scant, is genoeg.',
        compare: 'Laad hem alleen voor de persoon op de foto.',
      },
      why: 'De foto is er zodat je de zak aan die persoon geeft en aan niemand anders.',
    },
    nophoto: {
      ask: 'Er staat geen pasfoto onder de badge van een chauffeur. Wat doe je?',
      options: {
        load: 'Laad hem: de code klopte, en een badge zonder foto is nog steeds een badge.',
        id: 'Vergelijk de ID-kaart of het paspoort met de persoon, typ het nummer en tik op “Controleer het nummer”.',
        call: 'Bel het kantoor van de vervoerder en vraag hoe de chauffeur eruitziet.',
      },
      why: 'Vergelijk het gezicht en de naam op het identiteitsbewijs, en typ dan het nummer: je hoort alleen of het het nummer is dat SeeBuyGet heeft. Bij twijfel geef je niets mee.',
    },
    weigh: {
      ask: 'Op een weegschaal die meetelt, weegt een pakket meer dan de afzender opgaf. Wat gebeurt er na “Wegen”?',
      options: {
        price: 'Het pakket wordt opnieuw geprijsd, en de afzender betaalt het verschil voordat het verder gaat.',
        told: 'Het gewicht wordt bij het pakket bewaard, en de afzender wordt ingelicht.',
        stop: 'Het pakket blijft bij de hub totdat de afzender betaalt.',
      },
      why: 'Het gewicht wordt bij het pakket bewaard en de afzender wordt ingelicht. Is het hetzelfde, dan wordt er niets bewaard.',
    },
    whole: {
      ask: 'Er komt een hele zak binnen voor een hub verderop. Wat doe je ermee?',
      options: {
        empty: 'Maak hem leeg en sorteer de pakketten in je eigen zakken.',
        hold: 'Houd hem op je vloer totdat die hub er bij naam om vraagt.',
        pass: 'Ontvang hem op zijn zegel en geef hem ongeopend door.',
      },
      why: 'Een hele zak voor een hub verderop wordt hier niet leeggemaakt: hij wordt op zijn zegel ontvangen en zoals hij is aan chauffeurs aangeboden.',
    },
    foreign: {
      ask: 'Er komt een zak uit een ander land aan. Wie neemt hem over bij je hub?',
      options: {
        person: 'Iemand van de hub zelf, ingelogd onder de eigen naam.',
        hub: 'Iedereen die is ingelogd met de eigen inlog van de hub.',
        driver: 'Niemand: de chauffeur scant hem alleen in.',
      },
      why: 'Zo’n zak wordt aan beide kanten op naam overgedragen. De eigen inlog van de hub wordt geweigerd.',
    },
    customs: {
      ask: 'Een pakket uit het buitenland staat op “Wacht op de douane”. Waar blijft het?',
      options: {
        bag: 'In de zak voor de volgende stop, zodat het klaar is om te gaan op het moment dat de douane het toelaat.',
        shelf: 'Op het douaneschap, totdat de douane het laat gaan.',
        carrier: 'Bij de vervoerder die het bracht.',
      },
      why: 'Vrijgegeven door de douane wordt het gesorteerd zoals elk pakket. Aangehouden blijft het op het schap totdat betaald is wat de douane vraagt.',
    },
    nosignal: {
      ask: 'Er is geen signaal bij de hub. Wat kun je nog doen?',
      options: {
        sort: 'Pakketten sorteren en zakken ontvangen, vanuit de tabel op de telefoon.',
        load: 'Zakken op chauffeurs laden; de telefoon stuurt het later.',
        nothing: 'Niets: alles wacht op signaal.',
      },
      why: 'Wat je hebt gedaan, wordt gecontroleerd als het signaal terug is. Een zak op een chauffeur laden heeft, zoals altijd, signaal nodig.',
    },
    notplanned: {
      ask: 'Je maakt een zak leeg en een melding zegt “Niet gepland om hier te komen”. Wat doe je?',
      options: {
        back: 'Doe de pakketten terug in de zak en geef hem aan de chauffeur.',
        report: 'Meld ze als doorgesneden of geopend, zodat ze worden vastgehouden totdat iemand het uitlegt.',
        sort: 'Sorteer ze zoals het scherm zegt.',
      },
      why: 'Vanaf hier worden ze verder gepland, en operations kan het zien. Meer hoef je niet te doen.',
    },
    empties: {
      ask: 'Een webwinkel bracht zijn pakketten op pallets. Ze zijn uitgeladen. Wat gebeurt er met de lege pallets?',
      options: {
        keep: 'Ze blijven bij de hub voor de volgende aankomst.',
        back: 'Tel ze bij je deur uit aan wie ze bracht, en tik op “Uitgeteld”.',
        driver: 'Ze gaan terug met de volgende chauffeur die richting de webwinkel gaat, zodat die ze later krijgt.',
      },
      why: 'Lege pallets gaan terug met wie ze bracht, bij hetzelfde bezoek. Verder wordt er niets van bijgehouden.',
    },
    waits: {
      ask: 'Een gesloten zak zegt dat hij hier wacht op ruimte bij de hub waar hij naartoe gaat. Wat doe je?',
      options: {
        load: 'Laad hem toch op de volgende chauffeur.',
        empty: 'Maak hem leeg en sorteer de pakketten in een andere zak.',
        keep: 'Houd hem op je vloer.',
      },
      why: 'Hij wordt vanzelf aan chauffeurs aangeboden als er ruimte is, en je bel laat het je weten. Anders zou een chauffeur aankomen bij een hub zonder ruimte.',
    },
    screen: {
      ask: 'Iemand stuurt je een foto van een vierkante code en vraagt je die als wandscherm van je hub te koppelen. Wat doe je?',
      options: {
        connect: 'Koppelen: op een wandscherm staan geen namen, dus er kan niets misgaan.',
        refuse: 'Niet koppelen: je staat niet voor dat scherm.',
        later: 'Nu koppelen, en het aan het eind van de dag er weer afhalen.',
      },
      why: 'Wie dat scherm heeft, leest jouw vloer mee, waar die ook is. Een scherm bij je hub toont zelf een code.',
    },
  },
};
