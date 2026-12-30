import type { TrainingWords } from '../training.types';

/** The Store app's lesson for somebody who sells in a chat, in Dutch: a translation of store-selling.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Verkopen in een chat: van je link tot je geld',
  summary: 'Je verkoopt op Telegram, TikTok, Instagram of WhatsApp. Leer hoe je een bestellink maakt, het pakket inlevert, eerst je geld ziet, en spullen terugkrijgt die een koper niet wilde.',
  pages: {
    ready: {
      title: 'Voor je eerste bestelling',
      body: 'Twee dingen zijn één keer nodig. Kopers moeten weten waar ze je betalen: ze betalen je rechtstreeks, en SeeBuyGet houdt dit geld nooit vast. En onze medewerkers kijken één keer naar een foto van je ID, omdat je kopers hun geld aan je toevertrouwen.',
      steps: [
        'Open “Mijn webwinkel” en tik op “Waar kopers je kunnen betalen”.',
        'Typ het nummer waarop je betaald wordt of je IBAN, of voeg je QR-code toe: “Zo werkt betaald worden met een QR-code” laat zien hoe. Tik op “Opslaan”. Betaal er één keer een klein bedrag naartoe, zodat je weet dat het klopt.',
        'Tik op “Je ID”. Maak een foto van een identiteitskaart, een paspoort of een rijbewijs. Je mag de nummers afdekken. Tik op “Verstuur het”.',
      ],
      remember: 'Niemand van SeeBuyGet vraagt ooit naar de PIN of het wachtwoord van je bank of portemonnee.',
    },
    link: {
      title: 'Maak een bestellink',
      body: 'Een bestellink is een kleine pagina voor één product dat je verkoopt: een foto, je prijs en de winkels waar de koper het kan ophalen. De koper heeft geen app nodig. Je kunt een link maken terwijl we nog naar je ID kijken; daarna neemt hij bestellingen aan.',
      steps: [
        'Tik op “Nieuwe link”. Voeg een foto van het product zelf toe, zeg wat het is, en typ je prijs.',
        'Kies de kleinste maat waar het ingepakt in past. Tik op “Volgende: hoe het gaat”.',
        'Kies de winkel waar je het inlevert, wie de bezorging betaalt, of de koper eerst mag kijken, en wie het mag zien: iedereen op je pagina, of alleen wie de link krijgt.',
        'Tik op “Maak mijn link”, en daarna op “Kopieer het bericht”. Plak het in je chat of onder je video. Voor een status tik je op “Maak een foto voor mijn status”.',
      ],
      remember: 'Meer mensen bestellen als ze eerst mogen kijken en daarna betalen.',
    },
    handin: {
      title: 'Iemand heeft besteld: lever het in',
      body: 'Je telefoon vertelt je over elke bestelling. Pak de spullen in en breng ze binnen 7 dagen naar de winkel die je koos. Daarna wordt de bestelling vanzelf geannuleerd. Je betaalt de bezorging bij de balie, ook als de koper de bezorging betaalt: dan betaalt de koper die aan jou, samen met je prijs.',
      steps: [
        'Open de bestelling onder “Bestellingen”. Er staat een code bij.',
        'Laat die code zien bij de balie en betaal daar de bezorging.',
        'Je kunt het toch niet versturen? Tik op “Ik kan dit niet versturen”, en zeg je koper in de chat waarom.',
      ],
      remember: 'Lever het binnen 7 dagen in, met de code van die bestelling.',
    },
    tell: {
      title: 'Het staat in de winkel: vertel je koper het',
      body: 'We laten je weten wanneer het pakket bij de winkel van de koper staat. We sturen je koper geen sms. Dat doe jij, in de chat waar je al praat.',
      steps: [
        'Open de bestelling en tik op “Kopieer het bericht”.',
        'Plak het in je chat. Er staat in welke winkel het ligt, en de link naar de eigen pagina van de koper.',
        'De koper gaat naar de winkel, kijkt naar de spullen als je dat hebt toegestaan, en betaalt jou daar.',
      ],
      remember: 'Je koper hoort het van jou, in je eigen chat.',
    },
    money: {
      title: 'Kijk eerst op je eigen rekening',
      body: 'De koper staat bij de balie en zegt dat er betaald is. De winkel houdt het pakket vast tot jij zegt dat het geld er is. Kijk dus nu, en kijk op de juiste plek: je eigen bank of portemonnee. Een foto van een betaling is zo gemaakt, en een bericht kan onwaar zijn.',
      steps: [
        'Open de bestelling. Lees hoeveel de koper je moet betalen.',
        'Open je eigen bank of portemonnee en zoek naar dat bedrag.',
        'Staat het er? Tik op “Het geld is er”. De koper krijgt het pakket, en dat kun je niet terugdraaien.',
        'Staat het er niet? Tik op “Ik zie het nog niet”. De koper ziet dat, en kan zelf nog eens kijken.',
      ],
      remember: 'Zeg alleen dat het er is als je het op je eigen rekening ziet, nooit door een foto.',
    },
    back: {
      title: 'De koper wilde het niet',
      body: 'Een koper kan bij de balie nee zeggen, en betaalt dan niets. Of niemand komt op tijd. De spullen zijn nog steeds van jou, en ze wachten in die winkel tot jij kiest hoe je ze terugkrijgt.',
      steps: [
        'Open de bestelling. Er staat waarom de koper het niet wilde.',
        'Kies “Stuur het terug naar …”, met de prijs ernaast, of “Ik haal het op bij …”.',
        'Je krijgt een code. Laat die zien bij de balie waar je de spullen ophaalt.',
      ],
      remember: 'Kies snel: een winkel bewaart spullen niet voor altijd.',
    },
  },
  scenes: {
    picture: {
      situation: 'Marta heeft een jurk verkocht. Haar koper staat bij de winkel en stuurt een foto in de chat: een betaling van het juiste bedrag. De app vraagt Marta of het geld er is. Er staan mensen te wachten achter de koper.',
      options: {
        here: {
          say: 'Tik op “Het geld is er”: de foto laat het juiste bedrag zien.',
          then: 'De koper vertrekt met de jurk. De foto was nep, er komt geen geld, en je kunt het niet terugdraaien.',
        },
        look: {
          say: 'Open haar eigen bank of portemonnee, zoek het bedrag, en antwoord daarna.',
          then: 'Het kost een minuut. Zij ziet of het geld er echt is, en zegt dat in de app. Een eerlijke koper heeft het pakket meteen.',
        },
        leave: {
          say: 'Doe niets. De winkel weet wat er moet gebeuren.',
          then: 'De winkel kan haar rekening niet zien. De koper blijft wachten, en na een half uur moeten onze medewerkers ernaar kijken.',
        },
      },
      rule: 'Alleen jij kunt je rekening zien. Kijk daar eerst, en antwoord meteen: er wacht iemand.',
    },
    quiet: {
      situation: 'De schoenen voor Yonas staan sinds gisteren bij de winkel. Yonas is nog niet gekomen.',
      options: {
        tell: {
          say: 'Open de bestelling, kopieer het bericht en plak het in de chat met Yonas.',
          then: 'Yonas wist niet dat de schoenen er stonden. Het bericht zegt welke winkel, en Yonas komt dezelfde dag.',
        },
        wait: {
          say: 'Wacht. SeeBuyGet heeft Yonas per sms gewaarschuwd.',
          then: 'Wij sturen kopers geen sms. Yonas kijkt pas naar zijn pagina als hij eraan denkt, en er gaan dagen voorbij.',
        },
        fetch: {
          say: 'Ga vandaag naar de winkel en haal de schoenen terug.',
          then: 'De winkel kan ze nog niet teruggeven: ze worden voor Yonas bewaard tot de tijd om ze op te halen voorbij is.',
        },
      },
      rule: 'Vertel je koper het zelf, in de chat. Vraag nog één keer als die niet komt.',
    },
    caller: {
      situation: 'Iemand belt Marta: “Ik ben van SeeBuyGet. Er zit een betaling voor jou vast. Geef me de PIN van je portemonnee, dan maak ik die vrij.”',
      options: {
        pin: {
          say: 'Geef de PIN, zodat het geld komt.',
          then: 'De beller leegt haar portemonnee. Er zat geen betaling vast: haar kopers betalen haar rechtstreeks.',
        },
        ask: {
          say: 'Geef alleen de eerste twee cijfers, om te zien of de beller eerlijk is.',
          then: 'Elk cijfer helpt een dief. Een eerlijke beller vraagt er nooit om, ook niet om één.',
        },
        end: {
          say: 'Hang op, en schrijf SeeBuyGet via Hulp in de app.',
          then: 'Haar geld is veilig, en wij kunnen anderen waarschuwen. Wij houden het geld van een verkoper nooit vast, dus het kan bij ons nooit vastzitten.',
        },
      },
      rule: 'SeeBuyGet vraagt nooit om een PIN, een wachtwoord of een code. Wie erom vraagt, is een ander.',
    },
    unwanted: {
      situation: 'Een koper keek bij de balie naar een tas en zei dat het niet is zoals op de foto. Marta is het er niet mee eens. De tas staat nog bij de winkel.',
      options: {
        force: {
          say: 'Vraag de winkel om de tas pas te geven nadat de koper heeft betaald.',
          then: 'De koper mag bij de balie nee zeggen, omdat Marta eerst kijken toestond. De winkel kan niemand laten betalen.',
        },
        choose: {
          say: 'Open de bestelling, lees waarom, en kies hoe de tas terugkomt.',
          then: 'De tas komt terug naar de winkel waar ze hem inleverde, of ze haalt hem op waar hij ligt. Ze maakt een betere foto voor de volgende link, en verkoopt hem opnieuw.',
        },
        leave: {
          say: 'Laat de tas in de winkel staan tot een andere koper hem komt halen.',
          then: 'Een winkel verkoopt niet voor haar, en bewaart spullen niet voor altijd. Hoe langer ze wacht, hoe moeilijker het wordt om de tas terug te krijgen.',
        },
      },
      rule: 'Spullen die een koper niet heeft meegenomen, zijn nog steeds van jou. Open de bestelling en kies hoe ze terugkomen.',
    },
  },
  questions: {
    who: {
      ask: 'Een koper betaalt voor de spullen. Wie krijgt dat geld?',
      options: {
        sbg: 'SeeBuyGet houdt het voor je vast tot het pakket is opgehaald.',
        you: 'Jij, rechtstreeks, op je eigen nummer.',
        shop: 'De winkel, die je later betaalt.',
      },
      why: 'Kopers betalen je rechtstreeks. SeeBuyGet en de winkel houden het geld voor de spullen nooit vast.',
    },
    delivery: {
      ask: 'Je levert een pakket in. Wie betaalt de bezorging bij de balie?',
      options: {
        buyer: 'De koper, voordat jij het inlevert.',
        nobody: 'Niemand: het wordt betaald als het pakket wordt opgehaald.',
        you: 'Jij. Als de koper de bezorging betaalt, betaalt die het aan jou, samen met je prijs.',
      },
      why: 'De bezorging wordt altijd betaald als je het pakket inlevert. Je link zegt of de koper die aan jou terugbetaalt.',
    },
    proof: {
      ask: 'Waar kijk je naar voordat je op “Het geld is er” tikt?',
      options: {
        account: 'Je eigen bank of portemonnee.',
        picture: 'De foto van de betaling die je koper je in de chat stuurt.',
        word: 'Wat de winkel zegt.',
      },
      why: 'Een foto kan iedereen maken, en de winkel kan je rekening niet zien. Alleen je eigen rekening vertelt het je.',
    },
    days: {
      ask: 'Iemand heeft besteld via je link. Hoe lang heb je om het pakket in te leveren?',
      options: {
        month: 'Een maand.',
        seven: '7 dagen.',
        open: 'Zolang je wilt: de bestelling blijft open tot je hem inlevert.',
      },
      why: 'Na 7 dagen wordt de bestelling vanzelf geannuleerd, en je koper leest dat op de eigen pagina.',
    },
    told: {
      ask: 'Het pakket staat bij de winkel van je koper. Wie vertelt het de koper?',
      options: {
        you: 'Jij, in je chat.',
        text: 'SeeBuyGet, met een sms naar het telefoonnummer van de koper.',
        call: 'De winkel belt de koper.',
      },
      why: 'Wij laten het jou weten. Jij stuurt het bericht uit de bestelling naar je koper, in de chat waar je praat.',
    },
    look: {
      ask: 'Je koos “Ja, eerst kijken, dan betalen”. Wanneer betaalt je koper?',
      options: {
        order: 'Als ze bestellen.',
        counter: 'Bij de balie, nadat ze ernaar hebben gekeken.',
        home: 'Thuis, een paar dagen nadat ze het hebben meegenomen.',
      },
      why: 'Ze kijken bij de balie en betalen jou daar. Het pakket verlaat de winkel pas nadat jij zegt dat het geld er is.',
    },
    change: {
      ask: 'Je verandert het nummer waarop kopers je betalen. Wanneer zien kopers het nieuwe?',
      options: {
        once: 'Meteen.',
        never: 'Nooit: het nummer dat je eerst typte, blijft zolang je verkoopt.',
        day: 'Een dag later.',
      },
      why: 'De dag is er om jou te beschermen. Als iemand anders het heeft veranderd, heb je tijd om het te zien en het recht te zetten.',
    },
    id: {
      ask: 'Wat gebeurt er met de foto van je ID?',
      options: {
        deleted: 'Onze medewerkers kijken er één keer naar, en daarna wordt hij verwijderd.',
        shown: 'Je kopers zien hem op de pagina van elke link die je maakt.',
        kept: 'We bewaren hem zolang je verkoopt.',
      },
      why: 'We kijken één keer, beslissen, en verwijderen de foto. Kopers zien hem nooit.',
    },
    five: {
      ask: 'Je bent nieuw, en je mag 5 open bestellingen tegelijk hebben. Wanneer gaat die grens eraf?',
      options: {
        pay: 'Als je ervoor betaalt.',
        three: 'Vanzelf, na 3 bestellingen die goed zijn verlopen.',
        always: 'Nooit: elke verkoper heeft die grens, hoe lang die ook bij ons verkoopt.',
      },
      why: 'Een nieuwe verkoper begint klein. Na 3 bestellingen die goed zijn verlopen, mag je zoveel open bestellingen hebben als je wilt.',
    },
  },
};
