import type { TrainingWords } from '../training.types';

/** business-borders, in Français: a translation of business-borders.en.ts, key for key (2026-12-25). Names of buttons are the app’s own words. */
export const fr: TrainingWords = {
  title: 'Marchandises à la frontière : importations, exportations et dédouanement',
  summary: 'Pour une entreprise qui importe, exporte, organise cela pour des clients ou dédouane des marchandises pour d’autres. Apprenez qui fait quoi à la frontière, comment une importation et une exportation sont suivies, comment un commissionnaire en douane est nommé et agréé, ce que montre le bureau de dédouanement, ce que font une retenue et une mainlevée de la douane, et comment un devis est accepté. SeeBuyGet tient le registre, jamais les paiements.',
  pages: {
    roles: {
      title: 'Qui fait quoi à la frontière',
      body: 'L’importateur ou l’exportateur possède les marchandises et leur dossier. Un commissionnaire en douane les dédouane pour cette entreprise, et n’agit que sur son autorisation écrite. SeeBuyGet garde en un seul lieu les documents, les étapes et les devis, et assure la route. Il ne décide pas à la place de la douane, ne choisit aucun code tarifaire et ne calcule aucun droit, et il ne touche jamais aux paiements d’une entreprise à son commissionnaire. Votre menu montre les sections dont le travail de votre entreprise a besoin.',
      steps: [
        'Ouvrez “Importation et exportation” dans le menu, sous “Envois” : chaque passage de frontière y est gardé comme un dossier.',
        'Une entreprise qui dédouane pour d’autres, ou qui est mandatée sur un dossier, a aussi “Bureau de dédouanement” dans le menu.',
        'Sous “Détails de l’entreprise”, “Mandats” montre qui est autorisé à dédouaner pour vous, et “Agréments de dédouanement” montre votre propre agrément si vous dédouanez.',
      ],
      remember: 'La douane décide, le commissionnaire agit sur votre autorisation, et SeeBuyGet tient le registre, jamais vos paiements.',
    },
    import: {
      title: 'Une importation : par mer ou route, par avion, par rail',
      body: 'Enregistrez une importation dès qu’elle est en route, pas à son arrivée. Les documents nécessaires sont listés, et vous voyez ce qui manque encore. Par mer ou route, le conteneur a des jours gratuits : SeeBuyGet compte les jours, jamais l’argent. Par avion, la marchandise attend dans le hangar du manutentionnaire, et aucun camion ne se voit proposer le trajet routier tant que chaque mainlevée n’est pas enregistrée. Par rail, le trajet routier attend que la compagnie ferroviaire dise que le conteneur est au terminal. L’importateur peut envoyer le camion quand même, et paie alors toute attente.',
      steps: [
        'Dans “Importation et exportation”, touchez le plus et choisissez “Importation”. Dites comment elle arrive, donnez le contenu, les deux pays et le lieu du dédouanement, et touchez “Enregistrer l’importation”.',
        'Touchez “Enregistrer un document” pour chaque document. “Ce dont ce conteneur a besoin” liste ce que demande le commissionnaire.',
        'Par avion, “Par avion” liste chaque mainlevée : l’avis d’arrivée du manutentionnaire, la mainlevée de la douane, le bon de livraison, et les frais du manutentionnaire payés. Le trajet routier s’ouvre quand la dernière est enregistrée.',
        'Par rail, sous “À l’intérieur des terres par rail”, touchez “Enregistrer l’arrivée” quand la compagnie ferroviaire dit que le conteneur est là. Touchez “Envoyer quand même” seulement sur votre parole, avec une raison.',
      ],
      remember: 'Aucun camion n’est envoyé pour des marchandises que la douane, le manutentionnaire ou le rail n’a pas encore libérées, sauf si l’importateur l’envoie quand même et paie l’attente.',
    },
    export: {
      title: 'Une exportation : les documents, et la route jusqu’au terminal',
      body: 'Enregistrez la réservation que votre transitaire ou la compagnie maritime a confirmée. SeeBuyGet assure la route jusqu’au terminal avant la fermeture du portail et garde les documents prêts. Il ne réserve ni navire ni vol. Sous “Les documents” il y a trois groupes : ceux nécessaires pour toute exportation, ceux demandés pour ces marchandises, et ceux gardés avec l’exportation. Votre liste de colisage vient de votre propre fichier, votre facture commerciale en est tirée, et votre lettre d’instructions au transitaire est en grande partie remplie d’après l’exportation ; chacun est signé et gardé exactement tel que signé. Par avion, l’heure limite d’acceptation remplace la clôture du portail, et par rail, la clôture du train doit venir avant celle du portail.',
      steps: [
        'Dans “Importation et exportation”, touchez le plus, choisissez “Exportation”, puis “Mer” ou “Avion”, et recopiez la réservation depuis sa confirmation.',
        'Sous “Liste de colisage”, touchez “Importer votre liste de colisage”, puis “Téléverser votre fichier” ou “Coller depuis un tableur”. Vérifiez-la, puis signez-la.',
        'Remplissez “Facture commerciale” et “Lettre d’instructions du chargeur”, et signez chacune. Si l’exportation change après votre signature, la lettre dit qu’elle est périmée : signez-la de nouveau.',
        'Touchez “Ouvrir le dossier de remise” pour votre transitaire : ce qui manque encore y est marqué.',
      ],
      remember: 'Chaque document est signé et gardé tel que signé. Un changement crée une nouvelle version, et ce qui manque est marqué.',
    },
    agent: {
      title: 'Nommer un commissionnaire en douane, et son agrément',
      body: 'Un commissionnaire en douane n’agit pour votre entreprise que sur son autorisation écrite. Vous la signez une fois, quand vous nommez un commissionnaire pour la première fois dans un pays, et elle couvre tous les dossiers de ce pays jusqu’à son dernier jour. Seul un propriétaire de l’entreprise la signe, et le commissionnaire l’accepte. Chaque partie peut y mettre fin aussitôt : aucun nouveau dossier ne peut être confié sous ce mandat, et les dossiers en cours se poursuivent. Là où un pays ne laisse dédouaner qu’un commissionnaire agréé, deux membres différents de l’équipe SeeBuyGet vérifient son agrément sur la liste de l’autorité elle-même avant que les négociants puissent le nommer là-bas. Un agrément expiré n’arrête que les nouvelles nominations.',
      steps: [
        'Sur une importation ou une exportation, touchez “Choisir un commissionnaire en douane”, puis “Mandater” (importation) ou “Désigner” (exportation).',
        'Là où aucun mandat ne couvre encore ce commissionnaire dans ce pays, un propriétaire touche “Signer et nommer” : la représentation directe agit au nom de votre entreprise, l’indirecte au nom du commissionnaire. Un dernier jour est facultatif : laissé vide, c’est un an, et trois ans au plus.',
        'Le commissionnaire est prévenu et l’accepte sur son “Bureau de dédouanement”. Chaque partie y met fin avec “Y mettre fin”, sous “Détails de l’entreprise”, “Mandats”.',
        'Un commissionnaire ouvre “Détails de l’entreprise”, “Agréments de dédouanement”, touche “Enregistrer un agrément”, saisit le numéro tel qu’imprimé dessus, et touche “L’enregistrer”. Au renouvellement, il touche “Enregistrer l’agrément renouvelé”.',
      ],
      remember: 'Un commissionnaire n’agit que sur un mandat signé, et un agrément vérifié par l’équipe permet aux négociants de le nommer.',
    },
    desk: {
      title: 'Le bureau de dédouanement : chaque dossier que vous traitez',
      body: 'Le “Bureau de dédouanement” est la journée d’un commissionnaire en une liste : les importations et exportations sur lesquelles il est mandaté, les colis vers les pays qu’il dédouane, les mandats et les chargements routiers. Il apparaît pour une entreprise qui dédouane, qui est mandatée sur un dossier, ou que l’équipe SeeBuyGet désigne pour dédouaner les colis vers un pays. Les dossiers sont groupés selon à qui c’est le tour, celui qui attend depuis le plus longtemps en haut de chaque groupe. Chaque ligne dit depuis quand le dossier attend à son étape : ce n’est pas une note, et SeeBuyGet ne classe aucun commissionnaire selon sa vitesse. Ce que fait la douane est montré à part comme son propre fait, jamais compté contre vous.',
      steps: [
        'Ouvrez “Bureau de dédouanement” dans le menu et lisez depuis le haut : “En attente de vous”, puis “À la douane”, “En attente de l’autre partie” et “Terminés ce mois-ci”.',
        'Touchez une ligne. Une importation ou une exportation s’ouvre sur son dossier, un colis ou un pays sous “Dédouanement”. Agissez là : le bureau montre seulement ce qui attend.',
        'Sur une importation, sous “Dédouanement”, touchez “Enregistrer une étape” telle que le système de la douane la montre, avec le jour où elle a eu lieu : déclarée avec son numéro d’entrée, droits fixés, droits payés, libérée, sortie du port.',
        'Une étape mal enregistrée se retire avec “La retirer” et une raison. Elle reste sur le dossier, marquée comme retirée.',
      ],
      remember: 'Le bureau montre d’abord ce qui attend de vous, et l’acte se fait sur le dossier lui-même.',
    },
    holds: {
      title: 'Une retenue de la douane, une mainlevée, et un colis de l’étranger',
      body: 'Une retenue est ce que la douane a fait : le conteneur choisi pour inspection, examiné physiquement, interrogé au guichet, ou en file d’attente. Chaque partie peut en enregistrer une, et l’autre peut dire que cela s’est passé autrement. Les deux versions restent, SeeBuyGet ne tranche pas, et rien de cela ne joue pour ou contre le commissionnaire. Le commissionnaire enregistre la mainlevée, et le trajet routier de livraison l’attend. Un colis de l’étranger attend dans l’entrepôt douanier de SeeBuyGet pendant que la douane décide : libéré, il part vers la boutique du destinataire ; retenu, la douane demande d’abord les droits. Les droits sont payés au commissionnaire, et aucun argent de la douane ne passe par SeeBuyGet.',
      steps: [
        'Sur une importation, sous “Ce qu’a fait la douane”, touchez “Enregistrer” pour une retenue. L’autre partie touche “Dire que cela s’est passé autrement” si ce n’était pas ainsi. “Elle a été levée” clôt la retenue.',
        'Sous “Mainlevée accordée par la douane”, le commissionnaire touche “Enregistrer la mainlevée”. Le trajet routier peut alors être publié avec “Créer le trajet routier”.',
        'Pour un colis, sous “Dédouanement” et “En attente de la douane”, touchez “Mainlevée de la douane”. Ou touchez “Retenu par la douane”, donnez ce que la douane demande et sa référence, et touchez “Enregistrer la retenue”.',
        'Une fois les droits payés et le colis libéré par la douane, touchez “Payé : la douane l’a libéré”. Si le paiement n’arrive pas à temps, l’expéditeur est interrogé sur la suite.',
      ],
      remember: 'Une retenue est le fait de la douane, gardée à part de celui du commissionnaire. Un colis retenu reste à l’entrepôt jusqu’au paiement des droits.',
    },
    quotes: {
      title: 'Devis et lignes d’honoraires : accepter n’est pas payer',
      body: 'Un commissionnaire établit ses honoraires sur le dossier, avec son propre numéro de devis, et l’importateur ou l’exportateur les accepte. Accepter n’est pas payer : chaque partie dit quand c’est payé, avec sa référence, et SeeBuyGet ne fait passer aucun argent entre elles. Sur une exportation, un nouveau chiffre demande à l’exportateur d’accepter de nouveau. Le devis est ligne par ligne : les honoraires propres du commissionnaire à part de ce qu’il débourse pour vous, comme les droits et taxes, les prélèvements, et les frais de port et de stockage. Un débours peut porter son reçu, et celui qui n’en a pas dit “Pas de reçu” et n’est jamais refusé.',
      steps: [
        'Le commissionnaire établit le devis : sur une importation, sous “Ce que facture le commissionnaire”, touchez “Établir le devis” ; sur une exportation, sous “Ses honoraires”, touchez “Envoyer le devis”.',
        'L’importateur touche “Accepter ces honoraires”. L’exportateur touche “Accepter les honoraires”.',
        'Quand c’est payé, chaque partie le dit sur le dossier, avec la référence du paiement s’il y en a une.',
      ],
      remember: 'Un devis est un enregistrement. Accepter n’est pas payer, et l’argent se règle entre les deux entreprises.',
    },
    eu: {
      title: 'Dans l’Union européenne, les codes, et qui peut faire quoi',
      body: 'Entre pays de l’Union européenne (UE), il n’y a pas de douane, donc ni facture ni déclaration. À la place, l’expéditeur coche que le chargement ou le colis ne contient ni alcool, ni tabac, ni médicaments, ni armes, et sans cette case il ne peut pas être envoyé. Un chargement pris en charge ou livré en Roumanie ou en Bulgarie porte le code de transport de ce pays, ou la parole de l’expéditeur, avec la raison, qu’aucun n’est nécessaire. Dans l’entreprise, un propriétaire peut tout faire, y compris gérer les personnes et signer un mandat. Un gestionnaire et une personne des finances font le travail de tous les jours. Un lecteur voit tout et ne change rien.',
      steps: [
        'Sur un chargement, “De et vers” indique “Vers un autre pays de l’UE”. Pour un colis, c’est “Envoyer un colis”. Cochez la ligne qui dit qu’il ne contient ni alcool, ni tabac, ni médicaments, ni armes.',
        'Pour la Roumanie ou la Bulgarie, “Codes pour la Roumanie et la Bulgarie” demande pour chaque pays : “J’ai le code”, avec le code et son jour, ou une raison pour laquelle il n’en faut pas.',
        'Un chargement qui attend votre parole ne peut pas encore être pris en charge. Lisez la ligne dessous et touchez “Donner ma parole” : l’équipe ne peut pas le faire à votre place.',
        'Pour un nouveau code, ouvrez le chargement et touchez “Donner un nouveau code”. Il est sous “En route”, et le chauffeur est prévenu.',
      ],
      remember: 'Dans l’UE, vous cochez les marchandises, pas un formulaire de douane. En tant qu’expéditeur, vous répondez des codes que vous donnez.',
    },
  },
  scenes: {
    sentback: {
      situation: 'Pieter expédie un conteneur de pommes pour Noord Fruit depuis Rotterdam. Amina, la commissionnaire en douane, a renvoyé la liste de colisage avec une raison : deux lignes n’ont pas de poids. Le portail ferme dans quatre jours.',
      options: {
        wait: {
          say: 'Attendre : le commissionnaire corrigera la liste.',
          then: 'Le commissionnaire ne peut pas changer la liste, qui est le propre fichier de Pieter. Elle apparaît comme manquante, et l’exportation dit ce qui manque encore avant le portail.',
        },
        forwarder: {
          say: 'Remettre l’ancienne liste au transitaire sans rien dire.',
          then: 'L’exportation compte toujours le document comme manquant, et le dossier de remise le marque. Le transitaire aurait une liste que le commissionnaire n’a pas acceptée.',
        },
        again: {
          say: 'Lire la raison, corriger la liste dans le fichier de Pieter, toucher “Importer une nouvelle liste”, et la signer.',
          then: 'La nouvelle version est signée et gardée telle que signée, et le commissionnaire peut l’accepter. La ligne manquante disparaît.',
        },
      },
      rule: 'Un document renvoyé reste manquant tant que vous ne le redonnez pas.',
    },
    hold: {
      situation: 'Daniel importe des panneaux solaires pour Kilima Traders à Mombasa. Son commissionnaire, Wanjiru, a enregistré que la douane a examiné physiquement le conteneur. On a dit à Daniel qu’il avait seulement attendu dans la file.',
      options: {
        blame: {
          say: 'Reprocher le retard à Wanjiru, et chercher un autre commissionnaire.',
          then: 'Une retenue est ce que la douane a fait, gardée à part de ce qu’a fait le commissionnaire. Elle ne joue ni pour ni contre le commissionnaire, donc le dossier ne donne aucune raison de blâmer Wanjiru.',
        },
        differ: {
          say: 'Toucher “Dire que cela s’est passé autrement” sous “Ce qu’a fait la douane”, et donner ce qui s’est passé.',
          then: 'La version de Daniel figure au dossier à côté de celle de Wanjiru. Les deux restent, et SeeBuyGet ne tranche pas entre elles.',
        },
        staff: {
          say: 'Demander à l’équipe SeeBuyGet de supprimer l’enregistrement de Wanjiru.',
          then: 'L’équipe ne tranche pas entre les deux versions. Pour répondre à un enregistrement, on met sa propre version à côté.',
        },
      },
      rule: 'Chaque partie peut enregistrer une retenue, et l’autre peut dire que cela s’est passé autrement. Les deux versions restent.',
    },
    sign: {
      situation: 'Peter est gestionnaire chez Kilima Traders. Peter enregistre une importation vers l’Ouganda et choisit un commissionnaire, mais l’application dit que nommer demande un mandat signé, et que seul un propriétaire en signe un. Nadia est propriétaire.',
      options: {
        owner: {
          say: 'Demander à Nadia de toucher “Signer et nommer”, en choisissant le type de représentation et, si voulu, un dernier jour.',
          then: 'Le mandat couvre tous les dossiers en Ouganda jusqu’à son dernier jour. Le commissionnaire est prévenu et l’accepte sur son “Bureau de dédouanement”.',
        },
        again: {
          say: 'Toucher “Nommer” encore, jusqu’à ce que ça passe.',
          then: 'Rien ne change. Aucun mandat ne couvre encore ce commissionnaire dans ce pays, et un gestionnaire ne peut pas en signer.',
        },
        borrow: {
          say: 'Utiliser l’identifiant de Nadia, et signer à la place de Nadia.',
          then: 'Un mandat est gardé avec qui l’a signé, et son empreinte. Un faux nom dessus est une faute en soi. Nadia signe pour Nadia.',
        },
      },
      rule: 'Seul un propriétaire signe un mandat. Un gestionnaire le demande au propriétaire.',
    },
    licence: {
      situation: 'Zeynep dédouane des marchandises à Plovdiv. L’agrément de dédouanement de Zeynep pour la Bulgarie expire dans trois semaines. Douze dossiers sont en cours là-bas.',
      options: {
        wait: {
          say: 'Attendre le dernier jour, puis enregistrer le nouvel agrément.',
          then: 'Le dernier jour, l’agrément s’arrête, et aucun nouveau dossier ne peut être confié à Zeynep en Bulgarie tant que le renouvellement n’est pas vérifié. Deux membres de l’équipe doivent d’abord le retrouver.',
        },
        renew: {
          say: 'Toucher “Enregistrer l’agrément renouvelé” dès maintenant, avec le nouveau dernier jour.',
          then: 'L’agrément de Zeynep continue pendant que l’équipe vérifie le nouveau, qui prend ensuite sa place. Zeynep est prévenue 30 et 7 jours avant le dernier jour.',
        },
        stop: {
          say: 'Dire aux clients que les douze dossiers s’arrêtent le dernier jour.',
          then: 'Les dossiers en cours se poursuivent, quoi qu’il arrive à l’agrément. Seules les nouvelles nominations s’arrêtent.',
        },
      },
      rule: 'Enregistrez le renouvellement avant le dernier jour : l’ancien agrément court pendant que l’équipe vérifie le nouveau.',
    },
    parcel: {
      situation: 'L’entreprise de Wanjiru est désignée pour dédouaner les colis vers le Kenya. La douane retient un colis et demande les droits. Le destinataire ne peut pas payer, et la date limite de paiement est passée.',
      options: {
        release: {
          say: 'Toucher “Payé : la douane l’a libéré”, pour que le destinataire puisse le retirer.',
          then: 'Le colis apparaîtrait comme payé et libéré, et il n’est ni l’un ni l’autre. Cette touche est pour un colis dont les droits sont payés et que la douane a libéré.',
        },
        dispose: {
          say: 'L’enregistrer comme abandonné, pour clore le dossier.',
          then: 'Seul l’expéditeur abandonne un colis. Wanjiru enregistre ce qu’a fait la douane, pas le choix de l’expéditeur.',
        },
        leave: {
          say: 'Le laisser retenu tel qu’enregistré : on demande à l’expéditeur que faire.',
          then: 'L’expéditeur choisit : quelqu’un d’autre le prend, ou il est abandonné. La ligne dit si l’expéditeur a nommé quelqu’un d’autre, et un colis abandonné est listé sous “Abandonné par l’expéditeur”.',
        },
      },
      rule: 'Un colis retenu et impayé revient à l’expéditeur, qui décide. Le commissionnaire enregistre ce qu’a fait la douane, jamais le choix de l’expéditeur.',
    },
    word: {
      situation: 'Pieter publie un chargement de Rotterdam à Plovdiv en Bulgarie. Les codes pour la Bulgarie sont donnés, et le chargement attend la parole de l’expéditeur : Pieter doit les certifier avant que le chauffeur puisse le prendre en charge.',
      options: {
        staff: {
          say: 'Demander à l’équipe SeeBuyGet de donner la parole à la place de Pieter.',
          then: 'L’équipe ne peut pas la donner pour l’expéditeur. Le chargement reste en attente.',
        },
        word: {
          say: 'Lire la ligne dessous, et toucher “Donner ma parole”.',
          then: 'En tant qu’expéditeur, Pieter répond des codes, ou des raisons données pour l’absence de code. Le chauffeur peut maintenant prendre le chargement en charge.',
        },
        driver: {
          say: 'Laisser le chauffeur le récupérer, et donner la parole plus tard.',
          then: 'Le chauffeur ne prend pas le chargement en charge avant que l’expéditeur donne sa parole, donc il attend au portail.',
        },
      },
      rule: 'L’expéditeur donne sa parole sur les codes, et le chauffeur ne prend le chargement en charge qu’ensuite.',
    },
  },
  questions: {
    decides: {
      ask: 'Des marchandises sont retenues au port. Qui décide si elles sont retenues ou libérées ?',
      options: {
        customs: 'La douane. SeeBuyGet tient seulement le registre.',
        agent: 'Le commissionnaire, dès qu’il a tous les documents.',
        app: 'SeeBuyGet, une fois les documents enregistrés.',
      },
      why: 'La douane décide. SeeBuyGet n’en juge rien, et montre à part ce que fait la douane, jamais compté contre le commissionnaire.',
    },
    fee: {
      ask: 'Vous acceptez les honoraires d’un commissionnaire. Que fait SeeBuyGet de l’argent ?',
      options: {
        holds: 'Il le garde jusqu’à la mainlevée de la douane, puis paie le commissionnaire.',
        pays: 'Il paie aussitôt le commissionnaire depuis votre solde.',
        between: 'Rien. Vous et le commissionnaire réglez cela entre vous.',
      },
      why: 'Accepter n’est pas payer. SeeBuyGet garde le devis, et ne fait passer aucun argent entre vous.',
    },
    written: {
      ask: 'Que doit avoir un commissionnaire pour agir pour votre entreprise dans un pays ?',
      options: {
        licence: 'Seulement son propre agrément : votre entreprise ne signe rien.',
        written: 'Votre autorisation écrite, signée une fois et couvrant tous les dossiers du pays.',
        message: 'Un message de vous nommant le dossier.',
      },
      why: 'Le commissionnaire agit sur une autorisation écrite, signée une fois quand vous le nommez pour la première fois dans ce pays. Elle couvre tous les dossiers de ce pays jusqu’à son dernier jour.',
    },
    codes: {
      ask: 'Un chargement sera livré en Roumanie. Qui transmet à l’expéditeur le code de transport (UIT) de la Roumanie ?',
      options: {
        buyer: 'L’acheteur ou le fournisseur roumain, qui déclare le transport.',
        app: 'SeeBuyGet, d’après les documents du chargement.',
        driver: 'Le chauffeur, au premier contrôle sur la route.',
      },
      why: 'L’acheteur ou le fournisseur roumain déclare le transport et vous transmet le code. Demandez-le avant la publication du chargement.',
    },
    signs: {
      ask: 'Un gestionnaire tente de nommer un commissionnaire dans un pays sans mandat. Qui le signe ?',
      options: {
        anyone: 'Toute personne qui travaille dans l’entreprise, une fois connectée.',
        owner: 'Un propriétaire de l’entreprise.',
        finance: 'La personne des finances, qui fait aussi le travail de tous les jours.',
      },
      why: 'Nommer demande un mandat signé, et seul un propriétaire de l’entreprise le signe.',
    },
    check: {
      ask: 'Un commissionnaire enregistre son agrément de dédouanement. Quand les négociants peuvent-ils le nommer dans ce pays ?',
      options: {
        typed: 'Aussitôt : le numéro saisi suffit.',
        one: 'Après qu’un membre de l’équipe a lu une copie envoyée.',
        two: 'Quand deux membres différents de l’équipe l’ont trouvé sur la liste de l’autorité elle-même.',
      },
      why: 'La vérification se fait sur la liste de l’autorité elle-même, jamais sur une copie envoyée. Deux membres différents de l’équipe le recherchent chacun.',
    },
    lapse: {
      ask: 'L’agrément d’un commissionnaire passe son dernier jour, et aucun renouvellement n’est encore vérifié. Que devient un dossier qu’il y détient déjà ?',
      options: {
        carry: 'Il se poursuit ; seules les nouvelles nominations sont arrêtées.',
        stop: 'Il s’arrête aussitôt jusqu’à la vérification du renouvellement.',
        move: 'SeeBuyGet le confie à un autre commissionnaire agréé du pays.',
      },
      why: 'Les dossiers en cours se poursuivent. Aucun nouveau dossier ne peut être confié au commissionnaire là-bas tant que l’agrément renouvelé n’est pas vérifié.',
    },
    desk: {
      ask: 'Où le “Bureau de dédouanement” place-t-il le dossier qui attend le plus longtemps de votre part ?',
      options: {
        bottom: 'Tout en bas de “À la douane”, puisque la douane est lente.',
        top: 'En haut de “En attente de vous”.',
        done: 'Sous “Terminés ce mois-ci”, avec une note disant qu’il est en retard.',
      },
      why: '“En attente de vous” vient en premier, celui qui attend le plus longtemps en haut. Ce n’est pas une note : SeeBuyGet ne classe aucun commissionnaire selon sa vitesse.',
    },
    hold: {
      ask: 'Le commissionnaire a enregistré que la douane a examiné le conteneur, et l’importateur dit que non. Que fait l’importateur ?',
      options: {
        staff: 'Demande à l’équipe de supprimer l’enregistrement du commissionnaire.',
        agree: 'L’accepte, puisque le commissionnaire était au guichet.',
        differ: 'Touche “Dire que cela s’est passé autrement”, et les deux versions restent.',
      },
      why: 'L’autre partie peut dire que cela s’est passé autrement. Les deux versions restent, et SeeBuyGet ne tranche pas.',
    },
    air: {
      ask: 'La marchandise a atterri et l’avis d’arrivée du manutentionnaire est enregistré. Le trajet routier est-il proposé à un camion ?',
      options: {
        not: 'Non. L’avis dit seulement qu’elle a atterri ; toutes les mainlevées doivent d’abord être enregistrées.',
        yes: 'Oui, car la marchandise a atterri et les heures gratuites ont commencé.',
        after: 'Oui, mais seulement à un chauffeur que l’importateur nomme.',
      },
      why: 'L’avis dit que la marchandise a atterri, pas qu’elle peut partir. Le trajet routier s’ouvre quand la dernière mainlevée est enregistrée, sauf si l’importateur l’envoie quand même et paie l’attente.',
    },
    rail: {
      ask: 'Le terminal dit par téléphone que le conteneur est là, mais l’avis de la compagnie ferroviaire tarde. Qui peut envoyer le camion quand même ?',
      options: {
        agent: 'Le commissionnaire, puisqu’il connaît la douane.',
        importer: 'L’importateur, qui paie alors toute attente.',
        driver: 'Le chauffeur, en arrivant au terminal.',
      },
      why: 'C’est la décision de l’importateur seul, car c’est lui qui paie un camion qui attend. La raison est gardée à côté du trajet routier.',
    },
    stale: {
      ask: 'Vous avez signé la lettre d’instructions. Puis le poids du conteneur a changé sur l’exportation. Que dit la lettre ?',
      options: {
        same: 'Rien ne change : elle reste telle que signée.',
        gone: 'La signature est retirée, et l’exportation ne peut continuer avant votre signature.',
        out: 'Qu’elle est périmée : signez-la de nouveau pour une nouvelle version.',
      },
      why: 'Une lettre signée est gardée exactement telle que signée. Quand l’exportation change dessous, on vous demande de signer de nouveau, et la version précédente reste lisible.',
    },
    tick: {
      ask: 'Vous réservez un colis de Rotterdam à Sofia. L’application dit qu’il n’y a pas de douane. Que faites-vous ?',
      options: {
        tick: 'Cocher qu’il ne contient ni alcool, ni tabac, ni médicaments, ni armes.',
        invoice: 'Joindre une facture commerciale et une déclaration en douane pour le colis.',
        nothing: 'Rien de plus : il est réservé tel quel.',
      },
      why: 'Entre pays de l’Union européenne, il n’y a pas de douane, donc ni facture ni déclaration. Sans la case cochée, il ne peut pas être envoyé.',
    },
    agree: {
      ask: 'Vous touchez “Accepter ces honoraires” sur une importation. Que s’est-il passé ?',
      options: {
        paid: 'Le commissionnaire a été payé depuis votre solde.',
        agreed: 'Vous avez accepté le chiffre. Personne n’a encore payé.',
        held: 'SeeBuyGet garde l’argent pour le commissionnaire.',
      },
      why: 'Accepter n’est pas payer. Chaque partie dit quand c’est payé, et SeeBuyGet ne fait passer aucun argent entre vous.',
    },
  },
};
