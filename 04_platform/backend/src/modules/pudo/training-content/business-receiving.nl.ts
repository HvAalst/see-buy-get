import type { TrainingWords } from '../training.types';

/** The Business app, module on receiving goods, in Dutch: a translation of business-receiving.en.ts, key for key. */
export const nl: TrainingWords = {
  title: 'Goederen ontvangen: je plaatsen, wat eraan komt en je kopie van de vrachtbrief',
  summary: 'Voor een bedrijf dat goederen van zijn leveranciers ontvangt. Je leert hoe een plaats van jou een code krijgt, hoe je leest wat onderweg is, wat er bij de deur wordt vastgelegd, wat verwacht blijft als niet alles kwam, en waar je kopie van de vrachtbrief voor dient. SeeBuyGet houdt het dossier bij en beoordeelt geen claim.',
  pages: {
    places: {
      title: 'Waar je ontvangt: een code voor elke plaats',
      body: 'Een bedrijf dat goederen ontvangt, werkt in één onderdeel, “Binnenkomend”. Elke plaats van jou die ontvangt, heeft een code. Je geeft de code aan je leveranciers. Als zij een lading op SeeBuyGet plaatsen, schrijven zij de code op. Zo komt de lading naar die plaats en staat zij in je lijst. De code zegt de leverancier de plaats, met de ontvangsttijden die je ervoor geeft, en niets anders van jou. Een eigenaar, een boeker en iemand van financiën kunnen dit doen. Een kijker ziet alles en verandert niets.',
      steps: [
        'Voeg eerst de plaats toe, onder “Bedrijfsgegevens”, “Je plaatsen”: een terrein, een winkel, een fabriekspoort.',
        'Open “Binnenkomend”, onder “Plaatsen”. Tik onder “Waar je ontvangt” bij de plaats op “Ontvang hier goederen”: nu heeft ze een code.',
        'Tik op “Ontvangsttijden instellen” om te zeggen wanneer daar goederen worden ontvangen, dag voor dag. Je leverancier leest de tijden als hij de code typt, de chauffeur leest ze op de lading, en voor een dag dat de plaats gesloten is, kan geen order worden geplaatst.',
        'Tik op “Stuur de code” om hem aan een leverancier te geven, met uitleg hoe hij werkt. De leverancier vinkt “Bezorg bij een ander bedrijf, met de code die het je gaf” aan en typt de code, met je ordernummer als je er een gaf.',
        'Met “Nieuwe code” noemt de oude code niets meer. Met “Stop met hier ontvangen” sluit je de plaats, en wat er al heen was gestuurd, blijft in beeld.',
      ],
      remember: 'Eén code voor elke plaats. Hij noemt de plaats en haar ontvangsttijden, en niets anders van jou.',
    },
    coming: {
      title: 'Naar jou onderweg: een regel lezen',
      body: 'Onder “Naar jou onderweg” staat elke lading die je leveranciers naar je plaatsen hebben geplaatst, terwijl ze beweegt. Een regel begint met je eigen ordernummer als je leverancier dat gaf, en anders met wat de goederen zijn. Hij zegt van wie het komt, hoeveel pakketten en hoe zwaar, naar welke plaats het komt, wanneer het wordt verwacht en wie het brengt: de vervoerder, de chauffeur en het kenteken. Hij zegt nooit de vervoersprijs. Die is tussen je leverancier en zijn vervoerder, tenzij je handelsterm het vervoer voor jouw rekening maakt. Een lading uit het buitenland zegt ook of ze door de douane is, en van wie het is om in te klaren volgens de afgesproken handelsterm.',
      steps: [
        'Lees het label op de regel: “Wacht op een vervoerder”, “Vervoerder komt het ophalen” of “Onderweg”. Is een lading te laat, dan zegt haar regel dat, met wanneer ze werd verwacht.',
        'Tik op “Volg het” om de volgpagina van de lading te openen.',
        'Een lading die je leverancier introk, gaat omlaag naar “Aangekomen of ingetrokken, de afgelopen twee weken” en zegt dat ze niet komt.',
        'Een televisie bij je laadplaats kan dezelfde lijst tonen: open “Schermen” en tik op “Een scherm koppelen”.',
      ],
      remember: 'Je ziet wat er komt, van wie, wanneer en met wie. Nooit de prijs.',
    },
    door: {
      title: 'Bij de deur: de chauffeur legt vast, en jij zegt wat je vindt',
      body: 'Je bevestigt niets in de app als goederen aankomen. Bij de deur legt de chauffeur vast: de naam van wie ontvangt, een foto van de goederen zoals bezorgd, en alles wat niet is zoals de vrachtbrief zegt: pakketten te weinig, meer dan de vrachtbrief zegt, beschadigd, niet de goederen van de vrachtbrief, of geweigerd. Voor een beschadigd pakket is een foto nodig. Het wordt naast je naam geschreven en bevroren in een nieuwe kopie van de vrachtbrief, en je leverancier hoort wat er is gevonden. Zeg het dus bij de deur, voordat de chauffeur weggaat. Je mag een lading weigeren, of een deel van de pakketten. Waar geweigerde goederen heen gaan, beslist je leverancier, en hij betaalt het ook: terug, naar een andere plaats, of opgegeven. Komt er binnen 48 uur geen antwoord, dan gaan ze terug.',
      steps: [
        'Tel de pakketten aan de hand van de vrachtbrief terwijl de chauffeur er is, en kijk naar elk pakket.',
        'Zeg de chauffeur wat er ontbreekt, beschadigd is of niet de goederen zijn, en zie dat het wordt vastgelegd voordat je je naam geeft.',
        'Wil je weigeren, zeg dat dan tegen de chauffeur. De lading staat dan als “Geweigerd bij je deur” in “Binnenkomend”.',
      ],
      remember: 'Wat je vindt, zeg je bij de deur. Geweigerde goederen beslist en betaalt je leverancier.',
    },
    still: {
      title: 'Bezorgd, maar niet alles: “Nog verwacht”',
      body: 'Is een lading bezorgd met te weinig pakketten, of met pakketten die niet de goederen zijn, dan blijft wat ontbreekt onder “Nog verwacht” staan tot jij het sluit. De regel zegt hoeveel pakketten nog worden verwacht en wat er bij de overdracht werd gevonden. Sluiten is je eigen vastlegging. Het komt niet op de vrachtbrief en je leverancier hoort het niet, want wat er werd gevonden staat al op zijn vrachtbrief, net als op de jouwe. Een regel sluit je één keer, en dan zegt hij wie hem sloot en wanneer.',
      steps: [
        'Komen de ontbrekende pakketten toch nog, tik dan op “Het kwam”, en dan op “Sluiten: het kwam”.',
        'Wacht je er niet meer op, tik dan op “Komt niet”, en dan op “Sluiten: komt niet”.',
        'In beide gevallen kun je eerst een regel voor je eigen administratie toevoegen.',
      ],
      remember: 'Wat niet kwam, blijft in beeld tot je het zelf sluit.',
    },
    note: {
      title: 'Je kopie van de vrachtbrief, en een probleem met de goederen',
      body: 'Een bezorgde lading blijft twee weken onder “Aangekomen of ingetrokken, de afgelopen twee weken” staan. Open haar voor je kopie van de vrachtbrief, voor je bewaard zoals hij werd getekend. Een probleem met de goederen claim je alleen zelf als de afgesproken handelsterm het risico bij de herkomst aan jou gaf, en alleen binnen zeven dagen na de bezorging. Anders claimt je leverancier, en de lading zegt dat. SeeBuyGet beoordeelt geen claim. Tenzij een bedrijf van SeeBuyGet dekking voor de lading noemde, beslist niemand van het netwerk erover en betaalt niemand: de vrachtbrief, bevroren met je claim erop, is je melding voor de vervoerder of je verzekeraar.',
      steps: [
        'Tik bij de bezorgde lading op “Openen”, en dan op “Je kopie van de vrachtbrief”.',
        'Voor je boekhouder of je verzekeraar tik je onder “Links naar deze vrachtbrief” op “Maak een link om door te geven”. Een link opent de vrachtbrief zonder inloggen, en stopt vanzelf.',
        'Is de claim van jou, tik dan op “Meld een probleem met de goederen”. Zeg wat er mis is, voeg een foto toe als je er een hebt, en tik op “Verstuur de claim”.',
      ],
      remember: 'Je kopie wordt bewaard zoals getekend. Een claim wordt op de vrachtbrief gemeld, en SeeBuyGet beoordeelt hem niet.',
    },
  },
  scenes: {
    code: {
      situation: 'Achieng beheert het terrein van Jenga Hardware in Kisumu. Een nieuwe leverancier, Mabati Mills, vraagt waar ze veertig bundels dakplaten heen moeten sturen.',
      options: {
        address: {
          say: 'Hun het adres van het terrein sturen, met haar eigen telefoonnummer.',
          then: 'De lading zou naar een adres worden geplaatst, niet naar de code van het terrein. Ze zou niet onder “Binnenkomend” staan, en Achieng zou haar niet zien bewegen.',
        },
        send: {
          say: 'Op “Stuur de code” tikken bij het terrein, en hem aan Mabati Mills geven.',
          then: 'Mabati Mills schrijft de code op als het de lading plaatst. De lading komt naar het terrein en staat in de lijst van Achieng terwijl ze beweegt.',
        },
        signin: {
          say: 'De medewerker van de leverancier toevoegen onder “Mensen”, zodat hij het terrein kan zien.',
          then: 'Dat zou een leverancier in het hele bedrijf laten. De code toont een leverancier één plaats, met haar ontvangsttijden, en niets anders.',
        },
      },
      rule: 'Een leverancier krijgt de code van een plaats, nooit een login.',
    },
    short: {
      situation: 'De chauffeur laadt cement uit op het terrein. De vrachtbrief zegt 40 zakken. Achieng telt er 36, en twee ervan zijn opengescheurd.',
      options: {
        sign: {
          say: 'Haar naam geven en de chauffeur laten gaan. Ze belt de leverancier later wel.',
          then: 'De vrachtbrief zou zeggen dat alle 40 in goede staat aankwamen. Er werd niets gevonden bij de overdracht, dus staat er op niemands vrachtbrief iets.',
        },
        refuse: {
          say: 'De hele lading weigeren en de chauffeur wegsturen.',
          then: 'Dat mag. Maar de 36 zakken die ze nodig heeft, gaan ook weg, en haar leverancier beslist waar ze heen gaan. Wat er mis is, kan worden vastgelegd zonder de rest te weigeren.',
        },
        tell: {
          say: 'De chauffeur vertellen voordat ze haar naam geeft: vier zakken te weinig en twee beschadigd, met een foto.',
          then: 'De chauffeur legt het naast haar naam vast. Het wordt bevroren op de vrachtbrief, haar leverancier hoort het, en de vier zakken blijven onder “Nog verwacht”.',
        },
      },
      rule: 'Wat niet is zoals de vrachtbrief zegt, wordt bij de deur vastgelegd, naast de naam van de ontvanger.',
    },
    damaged: {
      situation: 'Twee dagen na een levering pakt Achieng een pallet tegels uit en ziet dat een derde gebarsten is. Voor de lading was geen handelsterm afgesproken.',
      options: {
        supplier: {
          say: 'De lading openen, lezen wie claimt, en haar leverancier de foto’s sturen met een link naar de vrachtbrief.',
          then: 'Zonder handelsterm bleef het risico bij haar leverancier, dus claimt de leverancier. De lading zegt dat, en de link geeft hem de vrachtbrief.',
        },
        staff: {
          say: 'Medewerkers van SeeBuyGet schrijven en vragen te beslissen wie betaalt.',
          then: 'SeeBuyGet beoordeelt geen claim. Tenzij een bedrijf van SeeBuyGet dekking voor de lading noemde, beslist niemand van het netwerk erover en betaalt niemand.',
        },
        wait: {
          say: 'Wachten op de volgende levering van de leverancier en het dan zeggen.',
          then: 'Een claim doe je binnen zeven dagen na de bezorging. Daarna zegt de lading dat de tijd om te claimen voorbij is.',
        },
      },
      rule: 'De handelsterm zegt wie claimt, en een claim doe je binnen zeven dagen.',
    },
    wrong: {
      situation: 'Een vrachtwagen brengt twaalf pallets vloerverf. Achieng bestelde muurverf, en de vrachtbrief zegt ook muurverf.',
      options: {
        keep: {
          say: 'De pallets aannemen en het volgende week met de leverancier regelen.',
          then: 'De vrachtbrief zou zeggen dat de goederen zijn bezorgd zoals geschreven. Op het terrein staan goederen die niemand bestelde, en er is niets vastgelegd.',
        },
        refuse: {
          say: 'Ze bij de deur weigeren, en de chauffeur laten vastleggen waarom.',
          then: 'De lading staat als “Geweigerd bij je deur”. Haar leverancier zegt waar de goederen heen gaan en betaalt de reis. Komt er binnen 48 uur geen antwoord, dan gaan ze terug.',
        },
        pay: {
          say: 'De chauffeur betalen om ze meteen terug naar de leverancier te brengen.',
          then: 'Waar geweigerde goederen heen gaan, zegt haar leverancier, en hij betaalt het ook. De chauffeur houdt ze tot de leverancier antwoordt.',
        },
      },
      rule: 'Goederen die bij de deur zijn geweigerd, beslist en betaalt de afzender.',
    },
  },
  questions: {
    code: {
      ask: 'Wat zegt de code van een plaats je leverancier?',
      options: {
        place: 'De plaats en haar ontvangsttijden, en niets anders van jou.',
        all: 'Elke plaats van je bedrijf, met de openingstijden en de mensen.',
        price: 'De plaats, en de prijs die je met je leverancier voor de goederen afsprak.',
      },
      why: 'Een code noemt één plaats. Je leverancier schrijft hem op als hij een lading plaatst, en ziet die plaats en haar ontvangsttijden — niets anders van je bedrijf.',
    },
    price: {
      ask: 'Waarom toont “Binnenkomend” geen vervoersprijs?',
      options: {
        between: 'Die is tussen je leverancier en zijn vervoerder, tenzij je handelsterm het vervoer voor jouw rekening maakt.',
        owners: 'Hij wordt alleen aan eigenaren getoond.',
        later: 'Hij verschijnt als de lading is bezorgd.',
      },
      why: 'Wat je leverancier zijn vervoerder betaalt, is tussen hen. Het staat alleen op je kopie van de vrachtbrief als de handelsterm het vervoer voor jouw rekening maakt.',
    },
    door: {
      ask: 'Wie legt vast dat de goederen zijn bezorgd, en wat er werd gevonden?',
      options: {
        driver: 'De chauffeur, bij de deur, met je naam en een foto.',
        you: 'Jij, in “Binnenkomend”, door op de lading te tikken nadat de chauffeur van je plaats is weggegaan.',
        supplier: 'Je leverancier, nadat jij hebt gebeld dat alles er is.',
      },
      why: 'De chauffeur legt de naam van de ontvanger vast, een foto en alles wat niet is zoals de vrachtbrief zegt. Jij bevestigt niets in de app.',
    },
    refused: {
      ask: 'Je weigert een lading bij de deur. Wie beslist waar de goederen heen gaan, en wie betaalt de reis?',
      options: {
        you: 'Jij beslist, en je betaalt de chauffeur voor de terugreis.',
        sender: 'Je leverancier beslist, en betaalt.',
        staff: 'Medewerkers van SeeBuyGet beslissen, en de vervoerder betaalt de reis.',
      },
      why: 'De afzender beslist: terug, naar een andere plaats, of opgegeven, en betaalt de reis. Komt er binnen 48 uur geen antwoord, dan gaan de goederen terug.',
    },
    still: {
      ask: 'Vier zakken kwamen niet mee met een bezorgde lading. Waar blijven ze staan tot jij ze sluit?',
      options: {
        claim: 'Bij medewerkers van SeeBuyGet, als claim tegen de vervoerder.',
        gone: 'Nergens: een bezorgde lading is afgerond.',
        still: 'Onder “Nog verwacht”.',
      },
      why: 'Wat ontbreekt, of niet de goederen is, blijft onder “Nog verwacht” staan tot je op “Het kwam” of “Komt niet” tikt.',
    },
    closed: {
      ask: 'Je tikt op “Komt niet” en sluit wat nog verwacht werd. Wie hoort het?',
      options: {
        both: 'De vervoerder en je leverancier, elk met een bericht en een e-mail op dezelfde dag.',
        nobody: 'Niemand: het is je eigen vastlegging, niet op de vrachtbrief.',
        supplier: 'Je leverancier, die de ontbrekende goederen dan opnieuw moet sturen.',
      },
      why: 'Sluiten is je eigen vastlegging. Wat bij de overdracht werd gevonden, staat al op de vrachtbrief van je leverancier, net als op de jouwe.',
    },
    claim: {
      ask: 'Wanneer is een probleem met bezorgde goederen van jou om te claimen?',
      options: {
        always: 'Altijd: wie de goederen ontvangt, claimt.',
        term: 'Als de afgesproken handelsterm het risico bij de herkomst aan jou gaf, binnen zeven dagen na de bezorging.',
        never: 'Nooit: alleen de vervoerder kan claimen.',
      },
      why: 'De handelsterm beslist wie claimt. Zonder term, of met een term die het risico bij de afzender houdt, claimt je leverancier.',
    },
    judge: {
      ask: 'Je stuurde een claim, en geen bedrijf van SeeBuyGet noemde dekking voor de lading. Wat gebeurt ermee?',
      options: {
        pays: 'Medewerkers van SeeBuyGet bekijken de foto’s, bepalen wie schuld heeft en betalen je binnen een maand.',
        report: 'Hij staat bevroren op de vrachtbrief: je melding voor de vervoerder of je verzekeraar.',
        charged: 'De vervoerder krijgt meteen de rekening.',
      },
      why: 'SeeBuyGet beoordeelt geen claim. Zonder genoemde dekking beslist niemand van het netwerk erover en betaalt niemand: de bevroren vrachtbrief is de melding.',
    },
    viewer: {
      ask: 'Wie in het bedrijf kan een plaats geen code geven, of sluiten wat nog verwacht werd?',
      options: {
        booker: 'Een boeker, die voor elke handeling een eigenaar naast zich nodig heeft.',
        finance: 'Iemand van financiën, die de vrachtbrieven alleen leest.',
        viewer: 'Een kijker.',
      },
      why: 'Een eigenaar, een boeker en iemand van financiën doen het werk. Een kijker ziet alles en verandert niets.',
    },
  },
};
