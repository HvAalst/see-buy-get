import type { TrainingWords } from '../training.types';

/** The Fleet app, module 1, in Dutch: a translation of fleet-manager.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Het kantoor van de vervoerder: chauffeurs, voertuigen en papieren',
  summary: 'Je chauffeurs en voertuigen werken op de datums en de stickers die jij vastlegt. Leg een papier alleen vast op basis van wat je leest, houd het werk gaande als medewerkers nieuw werk stilzetten, zet iemand anders op een rit voordat een chauffeur vertrekt, laat een vermoeide chauffeur rusten, en bel voordat je gaat gissen.',
  scenes: {
    licence: {
      situation: 'Het rijbewijs van een chauffeur is gisteren verlopen. De chauffeur zegt dat de vernieuwde kaart thuis ligt, en vraagt je een datum een jaar vooruit te typen om vandaag te kunnen werken.',
      options: {
        type: {
          say: 'Typ de datum die de chauffeur noemt, zodat er vandaag gereden kan worden.',
          then: 'De datum is de schakelaar: eenmaal opgeslagen rijdt de chauffeur weer, op een kaart die niemand heeft gelezen. De datum is er om het woord van de chauffeur te vervangen, niet om het te herhalen.',
        },
        read: {
          say: 'Vraag om een foto van de vernieuwde kaart vanuit de Driver-app, en leg de datum vast die je erop leest.',
          then: 'Die komt binnen onder Chauffeurs met “Lees de kaart”. Je typt de datum die je zelf leest, en de chauffeur neemt weer nieuw werk aan zodra die is vastgelegd.',
        },
        vehicle: {
          say: 'Zet de chauffeur voor vandaag op een ander voertuig.',
          then: 'Wat verlopen is, is het rijbewijs van de chauffeur, niet een papier van het voertuig. In geen enkel voertuig krijgt de chauffeur iets nieuws aangeboden, en elke nieuwe lading wordt geweigerd.',
        },
      },
      rule: 'Leg de datum van een papier alleen vast vanaf het papier dat je zelf hebt gelezen.',
    },
    stopped: {
      situation: 'Medewerkers van SeeBuyGet hebben je vervoerder stilgezet voor nieuw werk. Een chauffeur belt met twee ladingen aan boord, en vraagt of die terug naar je depot moeten.',
      options: {
        return: {
          say: 'Breng alles terug naar het depot totdat medewerkers de vervoerder weer laten werken.',
          then: 'Goederen staan stil in je depot terwijl hun afzenders en ontvangers wachten. Een stop weigert alleen nieuw werk: wat onderweg is, maak je nog steeds af.',
        },
        hide: {
          say: 'Zeg alle chauffeurs hun telefoon uit te zetten totdat het voorbij is.',
          then: 'Diensten gaan door terwijl de vervoerder is stilgezet. Met de telefoons uit staan de ladingen aan boord stil en kan niemand de chauffeurs bereiken.',
        },
        deliver: {
          say: 'Lever af wat aan boord is, en haal elke lading of zak op die al was genomen.',
          then: 'Wat onderweg is, wordt afgemaakt. Er wordt niets nieuws aangenomen totdat medewerkers de vervoerder weer laten werken. Om medewerkers te antwoorden, schrijf je SeeBuyGet vanuit de help.',
        },
      },
      rule: 'Een stop weigert alleen nieuw werk. Wat je vervoerder al vervoert of al heeft genomen, wordt gewoon afgemaakt.',
    },
    leave: {
      situation: 'Een chauffeur zegt je vrijdag je vervoerder te verlaten. Die chauffeur staat op een van je ritten die volgende maandag vertrekt.',
      options: {
        replace: {
          say: 'Zet nu een andere chauffeur op de rit, onder “Deze rit afgelasten”, zodat elke boeking blijft.',
          then: 'De rit vertrekt met zijn boekingen en een chauffeur. Als de chauffeur weggaat, wacht er niets van jou meer op die chauffeur.',
        },
        hold: {
          say: 'Zeg dat weggaan niet kan zolang de chauffeur op je rit staat.',
          then: 'Een rit die nog niet is vertrokken, houdt niemand vast. De chauffeur vertrekt vanuit de eigen app, er is van niemand toestemming nodig, en gaat van de rit af.',
        },
        wait: {
          say: 'Wacht op de bel als de chauffeur vertrekt, en regel de rit dan.',
          then: 'De bel meldt je de rit die nu geen chauffeur heeft, misschien vlak voor vertrek, en de verladers die ruimte hebben geboekt, wachten.',
        },
      },
      rule: 'Een chauffeur mag vertrekken zodra er niets van jou meer in diens handen is. Zet iemand anders op de ritten voordat die weggaat.',
    },
    dispatch: {
      situation: 'Een chauffeur is al meer dan 13 uur in dienst en heeft alles aan boord afgeleverd. Er komt een lading binnen in de buurt, en de verlader heeft haast.',
      options: {
        put: {
          say: 'Zet de lading vanuit Dispatch op deze chauffeur: die is het dichtstbij.',
          then: 'Dispatch zet geen lading op een chauffeur die over de grens is. De lading wacht nog steeds, en de verlader ook.',
        },
        start: {
          say: 'Vraag de chauffeur de dienst te beëindigen en meteen een nieuwe te beginnen.',
          then: 'Na een werkdag van vier uur of meer wacht de volgende dienst op 9 uur rust. Het begin wordt geweigerd, met hoelang er gewacht moet worden.',
        },
        rest: {
          say: 'Vraag de chauffeur de dienst te beëindigen en te rusten. Zet de lading vanuit Dispatch op een andere chauffeur in dienst.',
          then: 'De lading gaat naar een chauffeur die hem mag nemen. De vermoeide chauffeur kan 9 uur na het einde van de dienst opnieuw beginnen.',
        },
      },
      rule: 'Voorbij de grens van de dienst neemt een chauffeur niets nieuws aan. Beëindig de dienst en laat de chauffeur rusten.',
    },
    sticker: {
      situation: 'Je bel zegt dat een van je chauffeurs een dienst is begonnen in een voertuig via de sticker, hoewel het voertuig niet op diens lijst stond. Je had het niet verwacht.',
      options: {
        nothing: {
          say: 'Doe niets: de sticker werkte, dus het zal wel goed zijn.',
          then: 'De sticker kan zijn gefotografeerd. Wie de foto heeft, kan opnieuw een dienst in dat voertuig beginnen.',
        },
        renew: {
          say: 'Bel de chauffeur. Nog steeds niet verwacht: tik onder “QR” op “Nieuwe sticker maken” en plak de nieuwe over de oude.',
          then: 'De oude sticker werkt meteen niet meer, en het voertuig gaat van de lijst van een chauffeur die het alleen via de sticker bereikte.',
        },
        scrap: {
          say: 'Tik op “Verkocht of gesloopt”, zodat niemand het voertuig kan gebruiken.',
          then: 'Een voertuig kan niet worden weggehaald zolang er een dienst op loopt, en het voertuig is niet verkocht. De oude sticker werkt nog steeds.',
        },
      },
      rule: 'Een begin dat je niet verwachtte: eerst bellen. Nog steeds niet verwacht, maak dan een nieuwe sticker.',
    },
    still: {
      situation: '“Stilstaand of stil” noemt een van je voertuigen in een dienst. De telefoon ervan heeft langer niets laten horen dan je hebt ingesteld.',
      options: {
        call: {
          say: 'Bel de chauffeur, en zeg daarna hoe het was: “Alles goed”, “Geen antwoord” of “Er is iets mis”.',
          then: 'Je weet wat er is gebeurd, en de melding zegt het. Is er iets mis, dan hoor je het vroeg.',
        },
        assume: {
          say: 'Meld het voertuig meteen als gestolen.',
          then: 'Een telefoon zonder signaal of met een lege batterij zegt ook niets. Stilte is een reden om te bellen, geen bewijs dat er iets mis is.',
        },
        ignore: {
          say: 'Wacht: de melding sluit vanzelf.',
          then: 'Die sluit als de telefoon weer iets laat horen. Is er iets mis, dan heeft intussen niemand de chauffeur gebeld.',
        },
      },
      rule: 'Een voertuig dat stilstaat of stil is, is een reden om de chauffeur te bellen, niet om te gissen.',
    },
  },
  questions: {
    nodate: {
      ask: 'Bij de verzekering van een voertuig is geen vervaldatum vastgelegd. Wat betekent dat?',
      options: {
        off: 'Het voertuig is van de weg totdat er een datum is vastgelegd.',
        staff: 'Medewerkers van SeeBuyGet houden het voor je in de gaten, en zeggen het je een maand voordat die verloopt.',
        nothing: 'Er wordt niets uitgeschakeld, en er houdt ook niets het voor je in de gaten.',
      },
      why: 'Alleen een vastgelegde datum wordt bewaakt. Zonder datum telt de kaart Papieren hem mee bij de papieren zonder enige datum.',
    },
    lapse: {
      ask: 'De keuring van een voertuig verloopt terwijl een chauffeur er een dienst in rijdt. Wat gebeurt er?',
      options: {
        goes: 'De dienst loopt door tot de chauffeur hem beëindigt, en daarna gaat het voertuig van de weg.',
        ended: 'De dienst wordt beëindigd, en de chauffeur hoort waarom.',
        warn: 'De chauffeur krijgt een waarschuwing en mag de week afmaken.',
      },
      why: 'Het netwerk controleert elke vervoerder elke zes uur. Je contactadres krijgt een e-mail met wat van de weg is en wat binnenkort verloopt.',
    },
    card: {
      ask: 'Een chauffeur stuurde een foto van het vernieuwde rijbewijs. De datum die je erop leest, is niet de datum die de chauffeur typte. Wat doe je?',
      options: {
        yours: 'Typ de datum die je zelf leest.',
        theirs: 'Sla de getypte datum op: het is de kaart van de chauffeur.',
        silent: 'Kies “Niet geaccepteerd”, en geef geen reden.',
      },
      why: 'Een datum die afwijkt van die van de chauffeur, wordt aangewezen voordat hij wordt opgeslagen. “Niet geaccepteerd” vraagt een reden, in een zin die de chauffeur te zien krijgt.',
    },
    stopnew: {
      ask: 'Medewerkers van SeeBuyGet hebben je vervoerder stilgezet. Wat wordt geweigerd?',
      options: {
        all: 'Al het werk, ook de ladingen die al aan boord zijn.',
        new: 'Nieuw werk: nieuwe ritten, nieuwe orders en nieuwe ladingen.',
        nothing: 'Er wordt niets geweigerd: de bel meldt het alleen, en de vervoerder werkt door zoals eerst.',
      },
      why: 'Ladingen aan boord worden afgeleverd, ritten die al zijn verkocht vertrekken met wat er is geboekt, en orders die al zijn geplaatst, lever je nog steeds af.',
    },
    who: {
      ask: 'Je vervoerder is stilgezet. Kun je zien welke medewerker van SeeBuyGet dat deed?',
      options: {
        bell: 'Ja: de bel noemt de naam.',
        yes: 'Ja, op het startscherm naast de reden, met de dag waarop er werd stilgezet.',
        no: 'Nee: je leest de woorden, niet de naam.',
      },
      why: 'Wie heeft stilgezet, wordt bewaard waar alleen medewerkers van SeeBuyGet het lezen. Om te antwoorden, schrijf je SeeBuyGet vanuit de help.',
    },
    orders: {
      ask: 'Orders die een partner je aanbood, werden teruggenomen terwijl je vervoerder was stilgezet. Wat gebeurt ermee als je weer mag werken?',
      options: {
        gone: 'Ze komen niet vanzelf terug.',
        back: 'Ze komen vanzelf bij je terug, in de volgorde waarin ze eerst werden aangeboden.',
        kept: 'Ze hebben al die tijd op je gewacht.',
      },
      why: 'De vervoerder die ze aanbood, kan ze opnieuw aanbieden.',
    },
    shift: {
      ask: 'Wie begint de dienst van een chauffeur?',
      options: {
        office: 'Het kantoor, vanuit Diensten, zodra er een voertuig is gekozen.',
        driver: 'De chauffeur, met de eigen pincode.',
        either: 'Een van beiden: wie het eerst is.',
      },
      why: 'Jij kiest het voertuig onder Diensten en de chauffeur krijgt bericht. Niemand begint een dienst voor iemand anders.',
    },
    takeoff: {
      ask: 'Je wilt een chauffeur van je vervoerder halen. De chauffeur vervoert een van je ladingen. Wanneer kan dat?',
      options: {
        now: 'Meteen: de lading gaat met de chauffeur mee.',
        after: 'Zodra de lading is afgeleverd of teruggegeven.',
        office: 'Meteen: de lading komt vanzelf terug bij het kantoor, en jij zet hem op een andere chauffeur.',
      },
      why: 'Een chauffeur die een van je ladingen vervoert, of op een van je ritten staat, gaat er pas af zodra de lading is afgeleverd of teruggegeven en iemand anders op de rit staat.',
    },
    badgephoto: {
      ask: 'Je stuurde een nieuwe pasfoto voor een chauffeur. Wanneer tonen balies hem?',
      options: {
        sent: 'Zodra je hem stuurt.',
        driver: 'Zodra de chauffeur er in de eigen app ja op zegt.',
        checked: 'Zodra SeeBuyGet hem met het ID van de chauffeur heeft vergeleken.',
      },
      why: 'Tot dan tonen balies de vorige foto, of geen. Een foto die niemand heeft vergeleken, kan ieders gezicht zijn.',
    },
    wrongcodes: {
      ask: 'Je bel zegt dat er vijf verkeerde codes zijn geprobeerd met de badge van een van je chauffeurs. Wat doe je?',
      options: {
        call: 'Had je het niet verwacht, bel dan de chauffeur.',
        new: 'Maak onder Chauffeurs een nieuwe badge, en druk die af zodat de chauffeur hem bij zich heeft.',
        stop: 'Haal de chauffeur van je vervoerder.',
      },
      why: 'De badge heeft al een nieuwe code: de bel zegt van wie, en waar de vijfde werd getypt. De chauffeur opent “Mijn badge tonen” opnieuw.',
    },
    partner: {
      ask: 'Je biedt een order aan je partners aan. Wie vervoert hem?',
      options: {
        cheapest: 'De partner die de laagste prijs vraagt.',
        first: 'De eerste partner die hem neemt.',
        you: 'De partner die jij kiest uit wie er antwoordde.',
      },
      why: 'Al je partners worden tegelijk gevraagd; wie een order het eerst neemt, vervoert hem. Jij blijft de vervoerder bij wie je verlader bestelde.',
    },
    price: {
      ask: 'Wie regelt het geld tussen je vervoerder en een partner die een van je orders vervoert?',
      options: {
        sbg: 'SeeBuyGet, uit wat de verlader betaalde.',
        shipper: 'De verlader betaalt de partner rechtstreeks.',
        you: 'Jij en de partner, samen.',
      },
      why: 'De prijs tussen jou en een partner, of een vervoerder van het bord, spreek je zelf af en betaal je zelf. SeeBuyGet regelt die niet.',
    },
    assign: {
      ask: 'Een lading staat aangeboden zodat de afzender een prijs kan afspreken. Kun je hem vanuit Dispatch op een chauffeur zetten?',
      options: {
        yes: 'Ja, tegen de prijs die de lading op de markt toont.',
        no: 'Nee: de chauffeur kan de verlader vanaf het eigen bord een prijs sturen.',
        office: 'Ja, tegen een prijs die het kantoor intypt.',
      },
      why: 'Het kantoor kan nooit op een chauffeur zetten wat die chauffeur zelf niet had kunnen nemen. Op een lading waarvoor een prijs moet worden afgesproken, antwoord je met een prijs.',
    },
    booked: {
      ask: 'Wat is onder Inkomsten het verschil tussen “geboekt” en “uitbetaald”?',
      options: {
        same: 'Er is geen verschil: het zijn twee woorden voor het geld dat je heeft bereikt.',
        bank: 'Geboekt betekent dat het al op je bank staat.',
        differ: 'Geboekt is opgeschreven als verschuldigd; uitbetaald betekent dat het geld is vertrokken.',
      },
      why: 'Geboekt betekent dat het netwerk heeft opgeschreven wat het je verschuldigd is. Uitbetaald betekent dat een betaalrail heeft bevestigd dat het geld is vertrokken.',
    },
  },
};
