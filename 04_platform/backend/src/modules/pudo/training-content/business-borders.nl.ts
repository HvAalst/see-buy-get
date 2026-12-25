import type { TrainingWords } from '../training.types';

/** The Business app, module on goods across a border, in Dutch: a translation of business-borders.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Goederen over de grens: import, export en inklaring bij de douane',
  summary: 'Voor een bedrijf dat importeert, exporteert, dat voor klanten regelt of goederen voor anderen inklaart. Je leert wie wat doet aan een grens, hoe een import en een export worden bijgehouden, hoe een douane-expediteur wordt aangesteld en vergund, wat het inklaarbureau toont, wat een douanehold en een vrijgave doen, en hoe een offerte wordt aanvaard. SeeBuyGet houdt de gegevens bij en nooit de betalingen.',
  pages: {
    roles: {
      title: 'Wie doet wat aan een grens',
      body: 'De importeur of exporteur is eigenaar van de goederen en van het dossier ervan. Een douane-expediteur klaart ze voor dat bedrijf in bij de douane, en handelt alleen op de schriftelijke machtiging van het bedrijf. SeeBuyGet bewaart de papieren, de stappen en de offertes op één plek, en verzorgt het vervoer over de weg. Het beslist niets voor de douane, kiest geen tariefcode en berekent geen rechten, en komt nooit aan de betalingen van een bedrijf aan zijn expediteur. Je menu toont de onderdelen die het werk van je bedrijf nodig heeft.',
      steps: [
        'Open “Import en export” in het menu, onder “Zendingen”: elke grensovergang wordt daar als dossier bewaard.',
        'Een bedrijf dat voor anderen inklaart, of voor een dossier is aangesteld, heeft in het menu ook “Inklaarbureau”.',
        'Onder “Bedrijfsgegevens” toont “Machtigingen” wie voor je mag inklaren, en “Douanevergunningen” toont je eigen vergunning als je inklaart.',
      ],
      remember: 'De douane beslist, de expediteur handelt op jouw machtiging, en SeeBuyGet houdt het dossier bij en nooit je betalingen.',
    },
    import: {
      title: 'Een import: over zee of weg, door de lucht, per spoor',
      body: 'Leg een import vast zodra hij onderweg is, niet pas als hij aankomt. De papieren die hij nodig heeft staan op een lijst, zodat je ziet wat nog ontbreekt. Over zee of weg heeft de container vrije dagen: SeeBuyGet telt dagen en nooit geld. Door de lucht wacht de lading in de loods van de afhandelaar, en vanaf daar wordt geen wagen de wegetappe aangeboden voordat elke vrijgave is vastgelegd. Per spoor wacht de wegetappe op het woord van de spoorwegen dat de container op de terminal is. De importeur mag de wagen toch sturen, en betaalt dan voor elke wachttijd.',
      steps: [
        'Tik in “Import en export” op de plus en kies “Import”. Zeg hoe het komt, geef wat erin zit, de twee landen en waar het wordt ingeklaard, en tik op “Leg de import vast”.',
        'Tik voor elk papier op “Een papier vastleggen”. “Wat deze container nodig heeft” toont wat de expediteur vraagt.',
        'Door de lucht toont “Per vliegtuig” elke vrijgave: het aankomstbericht van de afhandelaar, de vrijgave van de douane, de leveringsorder en de betaalde kosten van de afhandelaar. De wegetappe gaat open als de laatste is vastgelegd.',
        'Tik per spoor onder “Binnenland per spoor” op “De aankomst vastleggen” zodra de spoorwegen zeggen dat de container er is. Tik alleen op “Toch sturen” op je eigen woord, met een reden.',
      ],
      remember: 'Er wordt geen wagen gestuurd voor goederen die de douane, de afhandelaar of de spoorwegen nog niet hebben losgelaten, tenzij de importeur hem toch stuurt en voor het wachten betaalt.',
    },
    export: {
      title: 'Een export: de papieren, en de weg naar de terminal',
      body: 'Leg de boeking vast die je expediteur of de rederij bevestigde. SeeBuyGet verzorgt de weg naar de terminal vóór de poort sluit en houdt de papieren klaar. Het boekt geen schip en geen vlucht. Onder “De papieren” staan drie groepen: nodig bij elke export, gevraagd voor deze goederen, en bewaard bij de export. Je paklijst komt uit je eigen bestand, je handelsfactuur wordt daaruit opgemaakt, en je instructiebrief aan de expediteur is grotendeels ingevuld uit de export; elk wordt getekend en bewaard precies zoals getekend. Door de lucht vervangt de laatste aanvaardingstijd de sluitingstijd van de poort, en per spoor moet de sluitingstijd van de trein vóór het sluiten van de poort liggen.',
      steps: [
        'Tik in “Import en export” op de plus, kies “Export” en dan “Zee” of “Lucht”, en neem de boeking over van de bevestiging.',
        'Tik onder “Paklijst” op “Haal je paklijst binnen”, dan op “Upload je bestand” of “Plak uit een spreadsheet”. Controleer hem en onderteken hem.',
        'Vul “Handelsfactuur” en “Instructiebrief van de verlader” in, en onderteken beide. Verandert de export nadat je tekende, dan zegt de brief dat hij verouderd is: onderteken hem opnieuw.',
        'Tik op “Open het overdrachtsbestand” voor je expediteur: wat nog ontbreekt, staat erin aangegeven.',
      ],
      remember: 'Elk papier wordt getekend en bewaard zoals getekend. Een wijziging maakt een nieuwe versie, en wat nog ontbreekt, is aangegeven.',
    },
    agent: {
      title: 'Een douane-expediteur aanstellen, en zijn vergunning',
      body: 'Een douane-expediteur handelt voor je bedrijf alleen op zijn schriftelijke machtiging. Je tekent die één keer, als je voor het eerst in een land een expediteur aanstelt, en hij geldt voor elk dossier daar tot de laatste dag. Alleen een eigenaar van het bedrijf tekent hem, en de expediteur aanvaardt hem. Elke kant mag hem meteen beëindigen: er kan geen nieuw dossier meer onder worden aangesteld, en lopende dossiers gaan door. Waar een land alleen een vergunde expediteur laat inklaren, controleren twee verschillende medewerkers van SeeBuyGet de vergunning van de expediteur aan de eigen lijst van de autoriteit voordat handelaren hem daar kunnen aanstellen. Een vergunning die afloopt, stopt alleen nieuwe aanstellingen.',
      steps: [
        'Tik bij een import of een export op “Kies een douane-expediteur”, dan op “Aanstellen” bij een import, of op “Aanwijzen” bij een export.',
        'Dekt nog geen machtiging die expediteur in dat land, dan tikt een eigenaar op “Tekenen en aanwijzen”: directe vertegenwoordiging handelt in naam van je bedrijf, indirecte in de eigen naam van de expediteur. Een laatste dag is optioneel: leeg gelaten is het een jaar, en hooguit drie jaar.',
        'De expediteur krijgt bericht en aanvaardt het in zijn “Inklaarbureau”. Elke kant beëindigt het met “Beëindigen”, onder “Bedrijfsgegevens”, “Machtigingen”.',
        'Een expediteur opent “Bedrijfsgegevens”, “Douanevergunningen”, tikt op “Vergunning vastleggen”, typt het nummer zoals erop gedrukt en tikt op “Vastleggen”. Bij een verlenging tikt hij op “De vernieuwde vastleggen”.',
      ],
      remember: 'Een expediteur handelt alleen op een getekende machtiging, en een vergunning die medewerkers hebben gecontroleerd, laat handelaren hem aanstellen.',
    },
    desk: {
      title: 'Het inklaarbureau: elk dossier dat je inklaart',
      body: 'Het “Inklaarbureau” is de dag van een douane-expediteur in één lijst: imports en exports waarvoor hij is aangesteld, pakketten naar landen waar hij inklaart, machtigingen en wegladingen. Het verschijnt voor een bedrijf dat inklaart, voor een dossier is aangesteld, of door medewerkers van SeeBuyGet is aangewezen om pakketten naar een land in te klaren. Dossiers staan gegroepeerd naar wie aan zet is, met de langst wachtende bovenaan elke groep. Elke rij zegt sinds wanneer hij bij zijn stap wacht: dat is geen cijfer, en SeeBuyGet rangschikt geen expediteur op snelheid. Wat de douane doet, staat apart als eigen handelen van de douane, en wordt je nooit aangerekend.',
      steps: [
        'Open “Inklaarbureau” in het menu en lees van boven naar beneden: “Wacht op jou”, dan “Bij de douane”, “Wacht op de andere kant” en “Afgerond deze maand”.',
        'Tik op een rij. Een import of een export opent bij dat dossier, een pakket of een land onder “Inklaring”. Doe de handeling daar: het bureau toont alleen wat wacht.',
        'Tik bij een import onder “Douaneafhandeling” op “Een stap vastleggen” zoals het systeem van de douane hem toont, met de dag waarop hij gebeurde: aangegeven met zijn aangiftenummer, rechten vastgesteld, rechten betaald, vrijgegeven, de haven uit.',
        'Een verkeerd vastgelegde stap haal je terug met “Intrekken” en een reden. Hij blijft in het dossier staan, aangegeven als ingetrokken.',
      ],
      remember: 'Het bureau toont eerst wat op jou wacht, en de handeling doe je bij het dossier zelf.',
    },
    holds: {
      title: 'Een douanehold, een vrijgave, en een pakket uit het buitenland',
      body: 'Een hold is wat de douane deed: de container geselecteerd voor inspectie, lichamelijk onderzocht, bevraagd aan het loket, of wachtend in een rij. Elke kant mag er een vastleggen, en de andere kan zeggen dat het anders gebeurde. Beide verhalen blijven staan, SeeBuyGet beslist tussen geen van beide, en niets ervan telt voor of tegen de expediteur. De douane-expediteur legt de vrijgave vast, en de wegetappe voor de levering wacht erop. Een pakket uit het buitenland wacht in het douane-entrepot van SeeBuyGet terwijl de douane beslist: vrijgegeven gaat het door naar de winkel van de ontvanger; aangehouden vraagt de douane eerst om rechten. De rechten worden aan de douane-expediteur betaald, en geen geld van de douane loopt via SeeBuyGet.',
      steps: [
        'Tik bij een import onder “Wat de douane deed” op “Vastleggen” voor een hold. De andere kant tikt op “Zeggen dat het anders gebeurde” als het niet zo ging. “Hij is vrijgegeven” sluit de hold.',
        'Tik onder “De douane heeft hem vrijgegeven” als douane-expediteur op “De vrijgave vastleggen”. Dan kan de wegetappe worden geplaatst met “De wegetappe aanmaken”.',
        'Tik bij een pakket onder “Inklaring” en “Wacht op de douane” op “Vrijgegeven door de douane”. Of tik op “Aangehouden door de douane”, geef wat de douane vraagt en haar referentie, en tik op “Aanhouding opslaan”.',
        'Zijn de rechten betaald en laat de douane het los, tik dan op “Betaald: de douane gaf het vrij”. Niet op tijd betaald? Dan wordt de afzender gevraagd wat te doen.',
      ],
      remember: 'Een hold is het handelen van de douane, apart gehouden van dat van de expediteur. Een aangehouden pakket blijft in het entrepot tot de rechten zijn betaald.',
    },
    quotes: {
      title: 'Offertes en vergoedingsregels: akkoord gaan is niet betalen',
      body: 'Een expediteur offreert zijn vergoeding in het dossier, met een eigen offertenummer, en de importeur of exporteur gaat ermee akkoord. Akkoord gaan is niet betalen: elke kant zegt wanneer er betaald is, met zijn referentie, en SeeBuyGet verplaatst geen geld tussen hen. Bij een export vraagt een nieuw bedrag de exporteur opnieuw akkoord te gaan. De offerte staat regel voor regel: de eigen vergoeding van de expediteur apart van wat hij voor je uitlegt, zoals rechten en belastingen, heffingen, en havenkosten en opslag. Een uitgelegde kost kan zijn bon dragen, en een zonder bon zegt “Geen bon” en wordt nooit geweigerd.',
      steps: [
        'De expediteur offreert: tik bij een import onder “Wat de agent rekent” op “Deze vergoeding offreren”; bij een export onder “Zijn vergoeding” op “Verstuur de offerte”.',
        'De importeur tikt op “Akkoord met deze vergoeding”. De exporteur tikt op “Ga akkoord met de vergoeding”.',
        'Is er betaald, dan zegt elke kant dat in het dossier, met de referentie van de betaling als die er is.',
      ],
      remember: 'Een offerte is een vastlegging. Akkoord gaan is niet betalen, en het geld loopt tussen de twee bedrijven.',
    },
    eu: {
      title: 'Binnen de Europese Unie, de codes, en wie wat mag',
      body: 'Tussen landen van de Europese Unie (EU) is geen douane, dus ook geen factuur en geen aangifte. In plaats daarvan vinkt de afzender aan dat de lading of het pakket geen alcohol, tabak, medicijnen of wapens bevat, en zonder dat vinkje kan het niet worden verstuurd. Een lading die in Roemenië of Bulgarije wordt overgenomen of afgeleverd, draagt de vervoerscode van dat land, of het woord van de afzender, met waarom, dat er geen nodig is. In het bedrijf kan een eigenaar alles doen, ook de mensen en het tekenen van een machtiging. Een boeker en iemand van financiën doen het dagelijkse werk. Een kijker ziet alles en verandert niets.',
      steps: [
        'Bij een lading staat onder “Van en naar” de tekst “Naar een ander EU-land”. Bij een pakket staat die bij “Een pakket versturen”. Vink de regel aan die zegt dat het geen alcohol, tabak, medicijnen of wapens bevat.',
        'Voor Roemenië of Bulgarije vraagt “Codes voor Roemenië en Bulgarije” per land: “Ik heb de code”, met de code en zijn dag, of een reden waarom er geen nodig is.',
        'Een lading die op jouw woord wacht, kan nog niet worden overgenomen. Lees de regel eronder en tik op “Mijn woord geven”: medewerkers kunnen dat niet voor je doen.',
        'Open voor een nieuwe code de lading en tik op “Geef een nieuwe code”. Hij staat onder “Onderweg”, en de chauffeur krijgt bericht.',
      ],
      remember: 'Binnen de EU vink je de goederen aan, geen douaneformulier. Als afzender sta je in voor de codes die je geeft.',
    },
  },
  scenes: {
    sentback: {
      situation: 'Pieter verscheept een container appels voor Noord Fruit vanuit Rotterdam. Amina, de douane-expediteur, heeft de paklijst met een reden teruggestuurd: bij twee regels ontbreekt het gewicht. De poort sluit over vier dagen.',
      options: {
        wait: {
          say: 'Afwachten: de expediteur verbetert de lijst wel.',
          then: 'De expediteur kan de lijst niet veranderen, want het is het eigen bestand van Pieter. Hij staat als ontbrekend, en de export zegt wat er vóór de poort nog ontbreekt.',
        },
        forwarder: {
          say: 'De oude lijst aan de expediteur geven en niets zeggen.',
          then: 'De export telt het papier nog steeds als ontbrekend, en het overdrachtsbestand markeert het. De expediteur zou een lijst hebben die de agent niet aanvaardde.',
        },
        again: {
          say: 'De reden lezen, de lijst verbeteren in het eigen bestand van Pieter, op “Haal een nieuwe lijst binnen” tikken en hem ondertekenen.',
          then: 'De nieuwe versie wordt getekend en bewaard zoals getekend, en de expediteur kan hem aanvaarden. De ontbrekende regel verdwijnt.',
        },
      },
      rule: 'Een teruggestuurd papier staat als ontbrekend tot je het opnieuw geeft.',
    },
    hold: {
      situation: 'Daniel importeert zonnepanelen voor Kilima Traders naar Mombasa. Zijn expediteur Wanjiru legde vast dat de douane de container lichamelijk onderzocht. Aan Daniel werd verteld dat hij alleen in de rij stond.',
      options: {
        blame: {
          say: 'Wanjiru de vertraging verwijten en een andere expediteur zoeken.',
          then: 'Een hold is wat de douane deed, los van wat de expediteur deed. Hij telt nergens voor of tegen de expediteur, dus het dossier geeft geen reden om Wanjiru iets te verwijten.',
        },
        differ: {
          say: 'Tik onder “Wat de douane deed” op “Zeggen dat het anders gebeurde”, en geef wat er gebeurde.',
          then: 'Het verhaal van Daniel staat in het dossier naast dat van Wanjiru. Beide blijven staan, en SeeBuyGet beslist niet tussen hen.',
        },
        staff: {
          say: 'Medewerkers van SeeBuyGet vragen de vastlegging van Wanjiru te wissen.',
          then: 'Medewerkers beslissen niet tussen de twee verhalen. Een vastlegging beantwoord je door je eigen verhaal ernaast te zetten.',
        },
      },
      rule: 'Elke kant mag een hold vastleggen, en de andere mag zeggen dat het anders gebeurde. Beide verhalen blijven staan.',
    },
    sign: {
      situation: 'Peter is boeker bij Kilima Traders. Peter legt een import naar Oeganda vast en kiest een douane-expediteur, maar de app zegt dat aanstellen een getekende machtiging vraagt, en alleen een eigenaar tekent die. Nadia is eigenaar.',
      options: {
        owner: {
          say: 'Nadia vragen op “Tekenen en aanwijzen” te tikken, met de keuze van de soort vertegenwoordiging en, als het moet, een laatste dag.',
          then: 'De machtiging dekt elk dossier in Oeganda tot zijn laatste dag. De expediteur krijgt bericht en aanvaardt hem in zijn “Inklaarbureau”.',
        },
        again: {
          say: 'Steeds opnieuw op “Aanwijzen” tikken tot het lukt.',
          then: 'Er verandert niets. Nog geen machtiging dekt die expediteur in dat land, en een boeker kan er geen tekenen.',
        },
        borrow: {
          say: 'De inlog van Nadia gebruiken en voor Nadia tekenen.',
          then: 'Een machtiging wordt bewaard met wie hem tekende, en zijn vingerafdruk. Een valse naam erop is een fout op zich. Nadia tekent voor Nadia.',
        },
      },
      rule: 'Alleen een eigenaar tekent een machtiging. Een boeker vraagt het de eigenaar.',
    },
    licence: {
      situation: 'Zeynep klaart goederen in in Plovdiv. Haar douanevergunning voor Bulgarije loopt over drie weken af. Er lopen daar twaalf dossiers.',
      options: {
        wait: {
          say: 'Wachten tot de laatste dag, en dan de nieuwe vergunning vastleggen.',
          then: 'Op de laatste dag stopt de vergunning, en er kan geen nieuw dossier meer aan Zeynep worden toegewezen in Bulgarije tot de verlenging is gecontroleerd. Twee medewerkers moeten haar eerst vinden.',
        },
        renew: {
          say: 'Nu op “De vernieuwde vastleggen” tikken, met de nieuwe laatste dag.',
          then: 'De vergunning die Zeynep heeft, blijft lopen terwijl medewerkers de nieuwe controleren, die daarna haar plaats inneemt. Zeynep krijgt 30 en 7 dagen vóór de laatste dag bericht.',
        },
        stop: {
          say: 'De klanten zeggen dat de twaalf dossiers op de laatste dag stoppen.',
          then: 'Lopende dossiers gaan door, wat er ook met de vergunning gebeurt. Alleen nieuwe aanstellingen stoppen.',
        },
      },
      rule: 'Leg de verlenging vast vóór de laatste dag: de oude vergunning loopt door terwijl medewerkers de nieuwe controleren.',
    },
    parcel: {
      situation: 'Het bedrijf van Wanjiru is aangewezen om pakketten naar Kenia in te klaren. De douane houdt een pakket aan en vraagt om rechten. De ontvanger kan niet betalen, en de dag waarop er betaald moest zijn is voorbij.',
      options: {
        release: {
          say: 'Op “Betaald: de douane gaf het vrij” tikken, zodat de ontvanger het kan ophalen.',
          then: 'Het pakket zou als betaald en vrijgegeven staan, en het is geen van beide. Die knop is voor een pakket waarvan de rechten zijn betaald en dat de douane heeft vrijgegeven.',
        },
        dispose: {
          say: 'Het vastleggen als opgegeven, om het dossier te sluiten.',
          then: 'Alleen de afzender geeft een pakket op. Wanjiru legt vast wat de douane deed, niet de keuze van de afzender.',
        },
        leave: {
          say: 'Het aangehouden laten staan zoals vastgelegd: de afzender wordt gevraagd wat te doen.',
          then: 'De afzender kiest: een ander haalt het op, of het wordt opgegeven. De rij zegt of de afzender een ander noemde, en een opgegeven pakket staat onder “Opgegeven door de verzender”.',
        },
      },
      rule: 'Een onbetaald aangehouden pakket gaat terug naar de afzender om te beslissen. De expediteur legt vast wat de douane deed, nooit de keuze van de afzender.',
    },
    word: {
      situation: 'Pieter plaatst een lading van Rotterdam naar Plovdiv in Bulgarije. De codes voor Bulgarije zijn gegeven, en de lading wacht op het woord van de afzender: Pieter moet ze bevestigen voordat de chauffeur hem kan overnemen.',
      options: {
        staff: {
          say: 'Medewerkers van SeeBuyGet vragen het woord voor Pieter te geven.',
          then: 'Medewerkers kunnen het niet voor de afzender geven. De lading blijft wachten.',
        },
        word: {
          say: 'De regel eronder lezen en op “Mijn woord geven” tikken.',
          then: 'Als afzender staat Pieter in voor de codes, of voor de redenen die zijn gegeven dat er geen zijn. Nu kan de chauffeur de lading overnemen.',
        },
        driver: {
          say: 'De chauffeur hem laten ophalen, en het woord later geven.',
          then: 'De chauffeur neemt de lading niet over voordat de afzender het woord geeft, dus hij wacht bij de poort.',
        },
      },
      rule: 'De afzender geeft het woord over de codes, en pas daarna neemt de chauffeur de lading over.',
    },
  },
  questions: {
    decides: {
      ask: 'Goederen worden in de haven vastgehouden. Wie beslist of ze worden vastgehouden of vrijgegeven?',
      options: {
        customs: 'De douane. SeeBuyGet houdt alleen het dossier bij.',
        agent: 'De douane-expediteur, zodra hij elk papier heeft.',
        app: 'SeeBuyGet, zodra de papieren zijn vastgelegd.',
      },
      why: 'De douane beslist. SeeBuyGet oordeelt niet over dit alles, en toont het handelen van de douane apart, nooit aangerekend aan de expediteur.',
    },
    fee: {
      ask: 'Je gaat akkoord met de vergoeding van een expediteur. Wat doet SeeBuyGet met het geld?',
      options: {
        holds: 'Het houdt het vast tot de douane de goederen vrijgeeft, en betaalt dan de expediteur.',
        pays: 'Het betaalt de expediteur meteen van je saldo.',
        between: 'Niets. Jij en de expediteur regelen het onderling.',
      },
      why: 'Akkoord gaan is niet betalen. SeeBuyGet bewaart de offerte en verplaatst geen geld tussen jullie.',
    },
    written: {
      ask: 'Wat moet een douane-expediteur hebben voordat hij in een land voor je bedrijf kan handelen?',
      options: {
        licence: 'Alleen zijn eigen vergunning: je bedrijf tekent niets.',
        written: 'Je schriftelijke machtiging, één keer getekend en geldig voor elk dossier daar.',
        message: 'Een bericht van jou waarin je het dossier noemt.',
      },
      why: 'De expediteur handelt op een schriftelijke machtiging, één keer getekend als je hem in dat land voor het eerst aanstelt. Ze dekt elk dossier daar tot de laatste dag.',
    },
    codes: {
      ask: 'Een lading wordt in Roemenië afgeleverd. Wie geeft de afzender de vervoerscode van Roemenië (UIT)?',
      options: {
        buyer: 'De Roemeense koper of leverancier, die het vervoer aangeeft.',
        app: 'SeeBuyGet, uit de papieren van de lading.',
        driver: 'De chauffeur, bij de eerste controle onderweg.',
      },
      why: 'De Roemeense koper of leverancier geeft het vervoer aan en geeft jou de code. Vraag hem erom voordat de lading wordt geplaatst.',
    },
    signs: {
      ask: 'Een boeker probeert een douane-expediteur aan te stellen in een land zonder machtiging. Wie tekent die?',
      options: {
        anyone: 'Iedereen die in het bedrijf werkt, zodra die is ingelogd.',
        owner: 'Een eigenaar van het bedrijf.',
        finance: 'De persoon van financiën, die ook het dagelijkse werk doet.',
      },
      why: 'Aanstellen vraagt een getekende machtiging, en alleen een eigenaar van het bedrijf tekent die.',
    },
    check: {
      ask: 'Een expediteur legt zijn douanevergunning vast. Wanneer kunnen handelaren hem in dat land aanstellen?',
      options: {
        typed: 'Meteen: het nummer dat hij typte is genoeg.',
        one: 'Nadat één medewerker een kopie heeft gelezen die hij stuurde.',
        two: 'Zodra twee verschillende medewerkers haar op de eigen lijst van de autoriteit hebben gevonden.',
      },
      why: 'De controle gaat tegen de eigen lijst van de autoriteit, nooit tegen een kopie die je stuurt. Twee verschillende medewerkers zoeken haar elk op.',
    },
    lapse: {
      ask: 'De vergunning van een expediteur loopt af en er is nog geen verlenging gecontroleerd. Wat gebeurt er met een dossier dat hij daar al heeft?',
      options: {
        carry: 'Het gaat door; alleen nieuwe aanstellingen worden gestopt.',
        stop: 'Het stopt meteen tot de verlenging is gecontroleerd.',
        move: 'SeeBuyGet geeft het aan een andere vergunde expediteur in dat land.',
      },
      why: 'Lopende dossiers gaan door. Er kan geen nieuw dossier aan de expediteur daar worden toegewezen tot de vernieuwde vergunning is gecontroleerd.',
    },
    desk: {
      ask: 'Waar zet het “Inklaarbureau” het dossier dat het langst op jou heeft gewacht?',
      options: {
        bottom: 'Onderaan “Bij de douane”, omdat de douane traag is.',
        top: 'Bovenaan “Wacht op jou”.',
        done: 'Onder “Afgerond deze maand”, met de opmerking dat het te laat is.',
      },
      why: '“Wacht op jou” komt eerst, met de langst wachtende bovenaan. Het is geen cijfer: SeeBuyGet rangschikt geen expediteur op snelheid.',
    },
    hold: {
      ask: 'De expediteur legde vast dat de douane de container onderzocht, en de importeur zegt van niet. Wat doet de importeur?',
      options: {
        staff: 'Medewerkers vragen de vastlegging van de expediteur te wissen.',
        agree: 'Het aanvaarden, want de expediteur stond aan het loket.',
        differ: 'Tikt op “Zeggen dat het anders gebeurde”, en beide verhalen blijven staan.',
      },
      why: 'De andere kant mag zeggen dat het anders gebeurde. Beide verhalen blijven staan, en SeeBuyGet beslist tussen geen van beide.',
    },
    air: {
      ask: 'De lading is geland en het aankomstbericht van de afhandelaar is vastgelegd. Wordt de wegetappe aan een wagen aangeboden?',
      options: {
        not: 'Nee. Het bericht zegt alleen dat de lading landde; eerst moet elke vrijgave zijn vastgelegd.',
        yes: 'Ja, want de lading is geland en de vrije uren zijn begonnen.',
        after: 'Ja, maar alleen aan een chauffeur die de importeur noemt.',
      },
      why: 'Het bericht zegt dat de lading is geland, niet dat hij weg mag. De wegetappe gaat open als de laatste vrijgave is vastgelegd, tenzij de importeur hem toch stuurt en voor het wachten betaalt.',
    },
    rail: {
      ask: 'De terminal zegt telefonisch dat de container er is, maar het bericht van de spoorwegen is laat. Wie mag de wagen toch sturen?',
      options: {
        agent: 'De douane-expediteur, want die kent de douane.',
        importer: 'De importeur, die dan voor elke wachttijd betaalt.',
        driver: 'De chauffeur, bij aankomst op de terminal.',
      },
      why: 'Het is alleen de beslissing van de importeur, want de importeur betaalt voor een wagen die wacht. De reden wordt bij de wegetappe bewaard.',
    },
    stale: {
      ask: 'Je tekende de instructiebrief. Daarna veranderde het gewicht van de container in de export. Wat zegt de brief?',
      options: {
        same: 'Er verandert niets: hij blijft zoals getekend.',
        gone: 'De handtekening wordt weggehaald, en de export kan pas verder als je tekent.',
        out: 'Dat hij verouderd is: onderteken hem opnieuw voor een nieuwe versie.',
      },
      why: 'Een getekende brief wordt bewaard precies zoals getekend. Verandert de export eronder, dan word je gevraagd opnieuw te tekenen, en de eerdere versie blijft leesbaar.',
    },
    tick: {
      ask: 'Je boekt een pakket van Rotterdam naar Sofia. De app zegt dat er geen douane is. Wat doe je?',
      options: {
        tick: 'Aanvinken dat het geen alcohol, tabak, medicijnen of wapens bevat.',
        invoice: 'Een handelsfactuur en een douane-aangifte voor het pakket bijvoegen.',
        nothing: 'Verder niets: het is geboekt zoals het is.',
      },
      why: 'Tussen landen van de Europese Unie is geen douane, dus geen factuur en geen aangifte. Zonder het vinkje kan het niet worden verstuurd.',
    },
    agree: {
      ask: 'Je tikt bij een import op “Akkoord met deze vergoeding”. Wat is er gebeurd?',
      options: {
        paid: 'De expediteur is van je saldo betaald.',
        agreed: 'Je ging akkoord met het bedrag. Niemand heeft nog betaald.',
        held: 'SeeBuyGet houdt het geld vast voor de expediteur.',
      },
      why: 'Akkoord gaan is niet betalen. Elke kant zegt wanneer er betaald is, en SeeBuyGet verplaatst geen geld tussen jullie.',
    },
  },
};
