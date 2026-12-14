import type { TrainingWords } from '../training.types';

/** The Shop app, module 1, in Dutch: a translation of shop-take-in.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Een geboekt pakket aannemen',
  summary: 'Een afzender heeft een pakket geboekt in de Send-app en brengt het naar je balie. Lees de boeking, ontvang wat er te betalen is, fotografeer het pakket, neem het aan, en weet wat je doet als er iets niet klopt.',
  scenes: {
    price: {
      situation: 'De boeking vult zichzelf in en toont een bedrag om contant te ontvangen. De afzender zegt dat een vriend vorige week minder betaalde en biedt je het lagere bedrag aan.',
      options: {
        screen: {
          say: 'Ontvang het bedrag op het scherm, of neem het pakket niet aan.',
          then: 'De afzender betaalt wat de boeking zegt, of neemt het pakket weer mee naar huis. De prijs lag vast bij het boeken, dus aan de balie valt er niets te onderhandelen.',
        },
        offer: {
          say: 'Ontvang wat de afzender biedt en neem het pakket aan.',
          then: 'Het bedrag op het scherm gaat van je tegoed af, wat je ook hebt ontvangen. Het verschil betaal je uit eigen zak.',
        },
        weight: {
          say: 'Typ een lager gewicht in totdat de prijs past.',
          then: 'Een gewicht dat niet is wat je weegschaal aangeeft, is een valse opgave, die bij het pakket wordt bewaard onder de naam van je winkel.',
        },
      },
      rule: 'De prijs die vastlag toen de afzender boekte, is de prijs. Ontvang dat bedrag, of neem het pakket niet aan.',
    },
    signal: {
      situation: 'Er is geen signaal. Een afzender geeft je een pakket af dat hij heeft geboekt. Onder het nummer zegt de app “Geboekt om hier af te geven: zet het apart”.',
      options: {
        aside: {
          say: 'Zet het apart, zeg de afzender dat het nog niet is aangenomen, en neem het aan zodra het signaal terug is.',
          then: 'Is het signaal terug, dan vult de boeking zichzelf in, met wat er te betalen is. Tot dan is het pakket niet onderweg, en de afzender weet dat.',
        },
        walkup: {
          say: 'Neem het aan als een nieuw pakket met een nieuwe sticker.',
          then: 'Er wordt een tweede pakket gemaakt, tegen een andere prijs. De boeking van de afzender blijft open en komt nooit in beweging, en de code die de afzender volgt, laat niets zien.',
        },
        away: {
          say: 'Stuur de afzender naar een andere winkel die wel signaal heeft.',
          then: 'Het pakket is geboekt om bij jouw winkel te worden afgegeven. Bij een andere winkel wordt het geweigerd.',
        },
      },
      rule: 'Geen signaal en een geboekt pakket: zet het apart. Een geboekt pakket neem je nooit aan als pakket zonder boeking.',
    },
    forbidden: {
      situation: 'De boeking laat zien dat de afzender zei dat er niets in het pakket zit van de lijst van goederen die we nooit vervoeren. Door een scheur in de verpakking zie je een fles sterkedrank.',
      options: {
        refuse: {
          say: 'Tik op “Weiger het”, kies “Iets wat niet verstuurd mag worden”, fotografeer het pakket en geef het terug.',
          then: 'De afzender hoort waarom. De boeking blijft open: is de fles eruit gehaald, dan kan het pakket opnieuw worden afgegeven. Er wordt niets terugbetaald of gerekend.',
        },
        trust: {
          say: 'Neem het aan: de afzender heeft het vakje aangevinkt, dus het is zijn probleem.',
          then: 'Het reist nu in het voertuig van een chauffeur, naast de pakketten van anderen. Jij hebt het gezien, en het dossier laat zien dat jouw balie het heeft aangenomen.',
        },
        remove: {
          say: 'Haal de fles er zelf uit en neem de rest aan.',
          then: 'Je hebt het pakket van een ander opengemaakt. Wat er aan de andere kant ook ontbreekt, daar moet jouw winkel zich nu voor verantwoorden.',
        },
      },
      rule: 'Wat je ziet, telt zwaarder dan een vinkje. Weiger het, zeg waarom, fotografeer het en geef het terug. Maak nooit een pakket open.',
    },
    papers: {
      situation: 'Een pakket van een webwinkel gaat een grens over. De app toont “Douanepapieren” en vraagt je aan te vinken dat de exemplaren van zijn handelsfactuur in de documentenhoes aan de buitenkant zitten. De hoes is leeg.',
      options: {
        store: {
          say: 'Neem het niet aan. Vraag de webwinkel eerst de papieren af te drukken.',
          then: 'De webwinkel drukt de papieren af en het pakket wordt opnieuw afgegeven, compleet. Er gaat niets verloren behalve een beetje tijd.',
        },
        tick: {
          say: 'Vink het vakje aan en neem het aan. De webwinkel kan de factuur later sturen.',
          then: 'Het pakket wordt zonder zijn papieren aan de grens vastgehouden, en het vinkje zegt dat jouw balie ze heeft gezien.',
        },
        other: {
          say: 'Weiger het en kies “Iets anders”.',
          then: 'Weigeren is goed, maar de reden is “De papieren ontbreken”: dan hoort de webwinkel precies wat er rechtgezet moet worden.',
        },
      },
      rule: 'Een pakket dat een grens over gaat, reist met zijn papieren in de documentenhoes. Vink nooit aan wat je niet hebt gezien.',
    },
    two: {
      situation: 'Een afzender boekte één pakket en brengt twee dozen. De afzender vraagt je ze met tape aan elkaar te plakken en aan te nemen als dat ene geboekte pakket.',
      options: {
        each: {
          say: 'Neem de geboekte doos aan. De tweede doos is een eigen pakket, met een eigen sticker en een eigen prijs.',
          then: 'Elke doos heeft een eigen label en kan apart worden gevolgd en meegegeven. De afzender betaalt voor wat er wordt verstuurd.',
        },
        tape: {
          say: 'Plak ze met tape aan elkaar en neem ze aan als één pakket.',
          then: 'Het formaat en het gewicht kloppen niet meer met de boeking. Laat de tape onderweg los, dan reist één doos helemaal zonder label.',
        },
        refuse: {
          say: 'Weiger beide dozen.',
          then: 'De geboekte doos was in orde. De afzender vertrekt met een pakket dat al onderweg had kunnen zijn.',
        },
      },
      rule: 'Eén pakket, één label. Elk pakket heeft een eigen sticker en een eigen prijs.',
    },
  },
  questions: {
    first: {
      ask: 'Een afzender brengt een pakket dat in de Send-app is geboekt. Wat doe je eerst?',
      options: {
        scan: 'Open “Aannemen” en scan het label of de sticker van het pakket, of typ het nummer.',
        ask: 'Vraag de afzender hoeveel er is betaald, en typ dat bedrag in als de prijs die je moet ontvangen.',
        weigh: 'Weeg het en reken zelf een prijs uit.',
      },
      why: 'Het label of de sticker komt eerst: de boeking vult zichzelf in, met waar het pakket naartoe gaat, zijn formaat en wat er te betalen is.',
    },
    locked: {
      ask: 'De boeking toont “Contant ontvangen” en een bedrag. De afzender zegt dat de prijs sindsdien is veranderd. Welke prijs telt?',
      options: {
        screen: 'Het bedrag op het scherm: dat lag vast toen de afzender boekte.',
        today: 'De prijs die je winkel vandaag vraagt, omdat prijzen sinds de boeking veranderd kunnen zijn.',
        agree: 'Wat jij en de afzender samen afspreken.',
      },
      why: 'Een boeking houdt de prijs van toen er werd geboekt. De app zegt dat onder het bedrag: aan de balie wordt niet onderhandeld.',
    },
    online: {
      ask: 'De boeking zegt dat er online is betaald bij het boeken. Wat ontvang je van de afzender?',
      options: {
        nothing: 'Niets: het is al betaald.',
        cash: 'De prijs contant; die wordt later terugbetaald.',
        fee: 'Alleen je eigen vergoeding, contant.',
      },
      why: '“Online betaald bij het boeken” betekent dat er aan de balie niets te ontvangen is. Op de knop staat dan alleen “Aannemen”.',
    },
    photo: {
      ask: 'Waarom maak je de bewijsfoto voordat je een geboekt pakket aanneemt?',
      options: {
        proof: 'Die laat het pakket zien zoals het aan je balie is afgegeven, als er later iets wordt betwist.',
        face: 'Die laat de ontvanger zien wie het pakket heeft gestuurd en het gezicht van de afzender controleren voordat het wordt opgehaald.',
        label: 'Die komt in de plaats van het label.',
      },
      why: 'Eén foto van het pakket op je balie beschermt je: die laat zien in welke staat het pakket was toen je het aannam.',
    },
    signal: {
      ask: 'Er is geen signaal, en de app zegt “Geboekt om hier af te geven: zet het apart”. Wat doe je?',
      options: {
        aside: 'Zet het pakket apart en neem het aan zodra het signaal terug is.',
        walkup: 'Neem het aan als pakket zonder boeking, met een nieuwe sticker.',
        driver: 'Schrijf het nummer op papier en geef het mee aan de volgende chauffeur.',
      },
      why: 'Zonder signaal zijn de boeking, en wat erop te betalen is, niet te lezen. Aangenomen als pakket zonder boeking wordt het een tweede pakket, en de boeking komt nooit in beweging.',
    },
    leaking: {
      ask: 'Een geboekt pakket lekt aan één hoek. Wat doe je?',
      options: {
        refuse: 'Tik op “Weiger het”, kies “Beschadigd of lekt”, fotografeer het en geef het terug.',
        bag: 'Neem het aan en doe het in een plastic zak.',
        low: 'Neem het aan, leg het onderaan op het schap en waarschuw de chauffeur die het komt ophalen.',
      },
      why: 'Een lekkend pakket beschadigt de pakketten ernaast. Is het geweigerd, dan hoort de afzender waarom en kan die het opnieuw afgeven zodra het is rechtgezet.',
    },
    open: {
      ask: 'Je hebt een geboekt pakket geweigerd. Wat gebeurt er met de boeking?',
      options: {
        stays: 'Die blijft open: rechtgezet kan het pakket opnieuw worden afgegeven. Er wordt niets terugbetaald of gerekend.',
        ends: 'Die wordt geannuleerd, en de afzender betaalt kosten.',
        moves: 'Die gaat naar de dichtstbijzijnde andere winkel.',
      },
      why: 'Een weigering zegt waarom en geeft het pakket terug. De boeking wacht totdat het pakket in orde terugkomt.',
    },
    papers: {
      ask: 'Een pakket van een webwinkel gaat een grens over, en in de documentenhoes aan de buitenkant zitten geen papieren. Wat doe je?',
      options: {
        store: 'Neem het niet aan: vraag de webwinkel eerst de papieren af te drukken.',
        tick: 'Vink aan dat de papieren er zijn; ze kunnen per e-mail volgen.',
        leave: 'Neem het aan en laat een briefje achter voor de chauffeur.',
      },
      why: 'Zonder zijn handelsfactuur wordt het pakket aan de grens vastgehouden. Het vinkje is jouw woord dat je de papieren in de hoes hebt gezien.',
    },
    sticker: {
      ask: 'Je scant een sticker en de app zegt “Deze sticker is al in gebruik”. Wat betekent dat?',
      options: {
        fresh: 'De sticker hoort bij een ander pakket: dit pakket heeft een nieuwe sticker nodig.',
        again: 'Scan hem opnieuw totdat de app hem accepteert.',
        same: 'Neem dit pakket aan onder de gegevens van het andere pakket, want ze gaan allebei dezelfde kant op.',
      },
      why: 'Een sticker is van één pakket, voorgoed. Twee pakketten onder één sticker zijn aan de andere kant niet uit elkaar te houden.',
    },
    unpaid: {
      ask: 'Een bestelling van een webwinkel toont “Wachten op de betaling van de webwinkel”. Wat doe je?',
      options: {
        wait: 'Neem het nog niet aan: de webwinkel betaalt eerst de zending.',
        cash: 'Neem het aan en ontvang de prijs contant van wie het bracht.',
        later: 'Neem het aan; de webwinkel betaalt als het is afgeleverd.',
      },
      why: 'Een bestelling van een webwinkel wordt vooraf door de webwinkel betaald. Zolang er niet is betaald, valt er aan de balie niets aan te nemen.',
    },
    heavier: {
      ask: 'Je weegschaal telt mee voor de prijs. Een geboekt pakket weegt op je weegschaal meer dan de afzender boekte. Wat typ je?',
      options: {
        scale: 'Het gewicht dat je weegschaal aangeeft: de prijs volgt het, en je ontvangt het bedrag dat dan wordt getoond.',
        booked: 'Het gewicht dat is geboekt, zodat de prijs dezelfde blijft als de prijs die de afzender bij het boeken te horen kreeg.',
        round: 'Het gewicht, naar beneden afgerond op een hele kilo.',
      },
      why: 'Waar je weegschaal telt, volgt de prijs het gewicht op je weegschaal. De app toont beide: het geboekte gewicht en het gewogen gewicht.',
    },
    place: {
      ask: 'Het pakket is aangenomen. Waar leg je het?',
      options: {
        said: 'Waar de app zegt: het vak op het schap of de zak die hij noemt.',
        any: 'Waar er maar plek is; het wordt later wel gevonden.',
        back: 'Terug bij de afzender totdat de chauffeur komt.',
      },
      why: 'Het genoemde vak of de genoemde zak is waar de volgende het zoekt. Een pakket dat ergens anders ligt, kost zoekwerk terwijl een chauffeur wacht.',
    },
    seen: {
      ask: 'De boeking laat zien dat de afzender zei dat er niets verbodens in zit. Door de verpakking heen zie je een slof sigaretten. Wat doe je?',
      options: {
        refuse: 'Weiger het en kies “Iets wat niet verstuurd mag worden”.',
        trust: 'Neem het aan: de afzender heeft zijn woord gegeven.',
        take: 'Haal de slof eruit en neem de rest aan.',
      },
      why: 'Wat je ziet, telt zwaarder dan het vinkje van de afzender. Een pakket wordt aan de balie nooit opengemaakt: het wordt geweigerd en teruggegeven.',
    },
    cash: {
      ask: 'Op de knop staat “Ontvang” met een bedrag “en neem het aan”. Wanneer tik je erop?',
      options: {
        after: 'Zodra je het geld in je hand hebt.',
        before: 'Voordat de afzender betaalt, om de prijs vast te houden.',
        either: 'Dat maakt geen verschil.',
      },
      why: 'Dat bedrag gaat van je tegoed af op het moment dat je het pakket aanneemt. Eerst het geld, dan de knop.',
    },
  },
};
