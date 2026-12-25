import type { TrainingWords } from '../training.types';

/** business-loads, in Français: a translation of business-loads.en.ts, key for key (2026-12-25). Names of buttons are the app’s own words. */
export const fr: TrainingWords = {
  title: 'Envoyer un chargement : de la publication à la lettre de voiture signée',
  summary: 'Pour une entreprise qui expédie des marchandises, ou qui organise l’envoi pour ses clients. Apprenez à publier un chargement, ce que contient la lettre de voiture, ce que vous faites avant l’enlèvement, ce que vous voyez sur la route et à la porte, et quoi faire quand des marchandises sont refusées ou abîmées, ou quand le chargement doit être repris.',
  pages: {
    post: {
      title: 'Publier un chargement, une partie à la fois',
      body: 'La publication d’un chargement demande une partie à la fois, et rien ne part avant la dernière. Si vous avez un contrat avec un transporteur, vous choisissez entre la bourse ouverte et ce transporteur. Un commissionnaire de transport dit aussi à qui sont les marchandises. Vous payez le transporteur directement, ou par votre propre système de paiement : SeeBuyGet ne perçoit, ne garde et n’envoie pas l’argent de vos chargements. Il tient le registre : le prix, la facture du transporteur et son état de paiement. Pour un camion qui part de toute façon, “Places sur les départs” liste les départs avec de la place : le prix est celui du transporteur, et vous le payez directement.',
      steps: [
        'Ouvrez “National”, puis “Chargements”, et touchez “Publier un chargement”. La barre du haut nomme chaque partie : “Qui le transporte”, “De et vers”, “Ce que c’est”, “Quand”, “Valeur et prix”, “Le jour même” et “Vérifier et publier”. “Retour” revient à la partie précédente. Un chargement commencé reste trois jours sur le téléphone, et “Poursuivre le chargement commencé” le reprend.',
        'Sur la bourse ouverte, choisissez comment le prix est fixé : “Les transporteurs proposent leur prix, et je choisis”, ou “Le premier transporteur au prix de la bourse le prend”. Sous contrat, il n’y a pas de prix à choisir : il est dans votre contrat, et vous indiquez le jour où le chargement doit arriver.',
        'Sur “Vérifier et publier”, relisez chaque partie. “Modifier” revient à l’une d’elles. Sous “Qui le verra”, lisez qui pourra voir le chargement une fois parti.',
        'Touchez “Publier le chargement”, ou, sous contrat, “Envoyer la commande à …”. Le code du chargement s’affiche, avec “Ouvrir le chargement” et “En publier un autre”.',
      ],
      remember: 'Rien n’est public avant “Publier le chargement”, et vous payez vous-même le transporteur.',
    },
    note: {
      title: 'La lettre de voiture : faite à la publication, gardée telle que signée',
      body: 'La lettre de voiture (CMR) est faite à partir de ce que vous avez donné à la publication : personne ne la ressaisit d’après un papier. Publier le chargement vaut votre confirmation, et le transporteur confirme à la prise en charge des marchandises. Une copie est conservée dès ce moment. Chaque signature ou remarque ultérieure crée une nouvelle copie, et une copie antérieure n’est jamais modifiée. L’entreprise destinataire lit sa propre copie, qui n’indique pas le prix du transport, sauf si le transport est à sa charge.',
      steps: [
        'Ouvrez le chargement et touchez “Lettre de voiture” dans “Vue d’ensemble”. Elle s’ouvre page par page, telle qu’elle s’imprimera.',
        'Une fois les marchandises prises en charge, touchez “Télécharger cette lettre de voiture et ses photos” pour un fichier avec chaque copie telle que signée.',
        'Pour quelqu’un sans compte, ouvrez “Documents”, et sous “Liens vers cette lettre de voiture” touchez “Créer un lien à transmettre”. Le lien ne s’affiche qu’une seule fois : touchez “L’envoyer” ou “Le copier” tout de suite.',
        'Pour arrêter un lien, touchez “L’annuler” sur sa ligne, puis “Oui, l’annuler”. Un lien annulé ne se rétablit pas.',
      ],
      remember: 'La lettre est faite d’après ce que vous avez publié, et gardée telle que signée.',
    },
    packages: {
      title: 'Plusieurs colis sous une même lettre de voiture',
      body: 'Trois palettes et dix cartons pour un même destinataire font un chargement, avec une lettre de voiture. Un chargement va à un seul destinataire, parce qu’une lettre n’en nomme qu’un : les colis d’un autre destinataire font un chargement à part. Indiquez chaque type une seule fois, sur sa propre ligne, et l’application fait le total. Un chargement contient 500 colis au plus. Le sable ou le grain, versé ou déversé, fait exception : il n’a pas de colis, seulement un poids.',
      steps: [
        'Sur “Ce que c’est”, remplissez une ligne sous “Les colis” : “Combien”, “Type de colis” et “Poids d’un colis, en kg”. “Ajouter d’autres colis” donne une autre ligne. Pour du sable ou du grain, cochez plutôt “C’est en vrac : pas de colis”.',
        'Ouvrez le chargement. Sous “Comment reconnaître les colis”, choisissez “Notre étiquette sur chaque colis”, avec le nom du destinataire en gros sur chacun, ou “Mes propres étiquettes”.',
        'Avec notre étiquette, touchez “Imprimer les étiquettes” et collez-en une sur chaque colis, numérotée 1 sur 3, 2 sur 3. “Liste de colisage” ouvre une liste à imprimer et à joindre aux marchandises. Elle n’indique aucun prix.',
        'Faites-le avant l’arrivée du chauffeur : vous seul changez le marquage des colis, et seulement jusqu’à la prise en charge par le chauffeur.',
      ],
      remember: 'Un destinataire, une lettre de voiture : chaque type de colis une fois, et le marquage avant l’enlèvement.',
    },
    pickup: {
      title: 'Avant l’enlèvement : scellés, instructions et notes du chauffeur',
      body: 'Avant l’enlèvement, vous réglez ce que le chauffeur lit à la porte. Vous écrivez vous-même chaque scellé, et le chauffeur le lit sur la porte : avec un numéro différent de celui que vous avez écrit, le chargement ne part pas. Le chauffeur ne voit jamais le numéro d’un scellé avant l’enlèvement. Quand l’entreprise du pays exige un scellé pour votre type de chargement, les marchandises ne sont pas prises en charge tant qu’il n’est pas écrit. Ce que le chauffeur note sur les marchandises à la prise en charge apparaît sur le chargement. Cela ne vous engage que si vous êtes d’accord.',
      steps: [
        'Ouvrez le chargement, puis “Documents”, et trouvez “Scellés”. Touchez “Écrire un scellé” : son numéro tel qu’imprimé dessus, sa classe, qui l’a fermé, et trois photos. Puis touchez “Écrire le scellé”. “Le retirer” en enlève un avant l’enlèvement.',
        'Sur “En route”, “Pour le chauffeur” dit ce qu’on dit au chauffeur. “Modifier les instructions” le réécrit jusqu’à la prise en charge. Ensuite, “Ajouter une note pour le chauffeur” : le chauffeur est prévenu aussitôt, et ce que vous avez dit avant reste.',
        'Si le chauffeur a noté quelque chose, “Documents” montre “Ce que le chauffeur a noté à l’enlèvement”. Touchez “D’accord”, ou touchez “Contester” et dites pourquoi. Vous répondez une fois, et vos mots figurent sur la lettre à côté de ceux du chauffeur.',
      ],
      remember: 'Scellés, étiquettes et instructions sont à vous jusqu’à la prise en charge, et la note d’un chauffeur ne vous engage que si vous êtes d’accord.',
    },
    road: {
      title: 'En route : où est le chargement, et qui prévenir',
      body: 'Ouvrez le chargement et touchez “En route”. Vous y voyez ce que le chauffeur a dit en chemin, dans l’ordre, et quand le chargement est attendu. Un chargement retenu par la police ou la douane affiche “Retenu par une autorité”, par qui et depuis quand, jusqu’à sa libération. Vous êtes prévenu des deux fois sous la cloche. Le chauffeur et vous pouvez vous écrire dès la prise en charge et jusqu’à sept jours après la livraison. Quand un chargement aurait dû arriver, l’application interroge le chauffeur. Deux heures plus tard sans réponse, vous et la flotte du chauffeur êtes prévenus.',
      steps: [
        'Touchez “Écrire au chauffeur” et écrivez, ou touchez une question toute prête comme “Où êtes-vous maintenant ?”. Le chauffeur est prévenu aussitôt. Un lecteur ne peut pas écrire au chauffeur.',
        'Sous “Photos de ce chargement”, vous voyez les photos prises au chargement et à la livraison.',
        'Touchez la cloche. Un avis ouvre le chargement à la partie concernée. “Marquer comme lu” et “Tout marquer comme lu” font baisser le nombre. La boîte appartient à toute l’entreprise : un lecteur peut la lire mais ne peut pas marquer un avis comme lu.',
        'Partagez “Suivi”, dans “Vue d’ensemble”, avec celui qui reçoit les marchandises. Il montre qu’un chargement est retenu en route, mais jamais par qui ni où.',
      ],
      remember: 'Tout ce qui arrive en route vient à la partie “En route” du chargement et à la cloche.',
    },
    door: {
      title: 'Livraison : le code, la porte et un refus',
      body: 'Un chargement qui nomme son destinataire reçoit un code de livraison, et dès qu’un chauffeur a le chargement, le code parvient au destinataire sans vous. Le chauffeur ne peut marquer le chargement livré qu’avec ce code, ou après que vous avez dit qu’il est arrivé. À la porte, le chauffeur note le nom du destinataire et tout ce que le destinataire a trouvé différent de la lettre : cela est signalé, jamais jugé. Si le destinataire refuse les marchandises, le chauffeur les garde, et vous dites dans les 48 heures où elles vont, et vous payez le trajet. Sans réponse à temps, elles retournent au lieu d’enlèvement, à vos frais.',
      steps: [
        'Sur “Le jour même”, donnez “Nom du destinataire, comme sur sa pièce d’identité”, “Téléphone du destinataire” et “E-mail du destinataire”. Le code s’affiche comme “Code de livraison” dans “Vue d’ensemble”. Si l’e-mail est revenu, donnez le code vous-même, ou saisissez “Une autre adresse e-mail” et touchez “Envoyer le code à cette adresse”.',
        'Si le destinataire a les marchandises mais pas le code, et que vous lui avez parlé vous-même, touchez “Il est arrivé”, cochez “J’ai parlé moi-même au destinataire, et il l’a”, puis touchez “Oui, il est arrivé”.',
        'Refus à la porte : dans “Vue d’ensemble”, choisissez “Retour vers …” le lieu d’enlèvement, “Vers un autre endroit”, ou “Y renoncer”. En retour ou ailleurs, le chauffeur qui les a les transporte comme un nouveau chargement au prix de son véhicule, et vous le payez. Si vous y renoncez, rien ne voyage.',
        'Refus partiel : le reste a été livré et signé comme d’habitude. Seule la partie refusée attend votre réponse.',
      ],
      remember: 'L’expéditeur décide dans les 48 heures où vont les marchandises refusées, et paie.',
    },
    wrong: {
      title: 'Quand quelque chose tourne mal après coup',
      body: 'Un problème avec les marchandises est signalé, pas jugé. Vous le signalez dans les sept jours après la livraison, et SeeBuyGet ne décide de rien : sauf si une entreprise de SeeBuyGet a déclaré une couverture pour le chargement, personne du réseau ne tranche ni ne paie. La lettre, figée avec vos mots dessus, est le rapport de sinistre, à remettre au transporteur ou à votre assureur par un lien. Si la condition commerciale convenue a transféré le risque au destinataire, c’est lui qui réclame, pas vous. Seule une personne habilitée à agir, pas un lecteur, retire un chargement, note le transporteur ou signale un problème.',
      steps: [
        'Ouvrez le chargement, puis “Réclamation”, et touchez “Signaler un problème avec les marchandises”. Choisissez “Endommagé”, “Incomplet : une partie manque” ou “Pas reçu du tout”, dites ce que vous avez trouvé, ajoutez une photo si vous en avez une, et touchez “Envoyer la réclamation”.',
        'Pour reprendre un chargement, ouvrez-le, remplissez “Pourquoi (le transporteur en est informé)” et touchez “Le retirer”. Cela n’est proposé que jusqu’à la prise en charge des marchandises.',
        'Une fois le chargement livré, “Comment le transporteur s’est-il débrouillé ?” demande un nombre de 1 à 5. Votre note va au dossier du transporteur.',
        'Un chauffeur qui dit que vous n’avez pas payé apparaît sur le chargement comme “Non payé, dit le chauffeur”. Si vous avez payé, touchez “Nous avons payé — donner la référence” : un code de paiement mobile, une référence bancaire, ou quand et à qui vous avez remis l’argent liquide. Une seule réponse est gardée.',
      ],
      remember: 'Signalez dans les sept jours : la lettre figée sert de rapport, et personne chez SeeBuyGet ne juge.',
    },
    after: {
      title: 'Après le chargement : documents, anciens dossiers et qui fait quoi',
      body: 'Un chargement qui passe une frontière douanière n’est pas pris en charge tant que vous n’avez pas signé sa facture commerciale, ou dit que votre propre facture accompagne les marchandises. Entre pays de l’UE, aucune facture n’est nécessaire. Entre le Kenya et l’Éthiopie, le chargement porte aussi un manifeste frontalier pour le poste de Moyale. Les chargements terminés depuis plus de 60 jours ne figurent pas dans la liste tant que vous ne le demandez pas. Chaque personne de l’entreprise a un rôle, et ce qu’elle fait est enregistré sous son nom.',
      steps: [
        'Ouvrez le chargement, puis “Documents”. Sous “Documents pour les marchandises”, touchez “Rédiger la facture commerciale”, donnez chaque ligne avec sa valeur et son code, et touchez “Signer la facture”. Ou touchez “Notre propre facture accompagne les marchandises”.',
        'Sous la liste des chargements, touchez “Les afficher aussi” pour voir les chargements terminés depuis plus de 60 jours.',
        'Sous “Personnes”, un propriétaire touche “Ajouter quelqu’un”. Propriétaire : tout, y compris les personnes. Gestionnaire : le travail de tous les jours. Finances : le même travail qu’un gestionnaire. Lecteur : voit tout, ne change rien.',
        'Seul un propriétaire lie un contrat avec un transporteur sous “Transporteurs”, ou y met fin. Les chargements déjà commandés sont tout de même livrés.',
      ],
      remember: 'Un lecteur voit tout et ne change rien ; seul un propriétaire gère les personnes et les transporteurs.',
    },
  },
  scenes: {
    refused: {
      situation: 'Daniel envoie des sacs de haricots depuis Mombasa pour Kilima Traders. Le destinataire à Nairobi refuse 4 des 10 sacs et dit qu’ils sont humides. Le chauffeur a fait signer les 6 autres comme livrés, et garde les 4 refusés.',
      options: {
        wait: {
          say: 'Ne rien faire, et laisser le chauffeur s’arranger avec le destinataire.',
          then: 'Personne ne décide. Après 48 heures, les 4 sacs retournent au lieu d’enlèvement, à ses frais, car c’est ce qui se passe sans réponse.',
        },
        decide: {
          say: 'Ouvrir le chargement, et choisir dans les 48 heures “Retour vers …” le lieu d’enlèvement, “Vers un autre endroit”, ou “Y renoncer”.',
          then: 'Les marchandises vont où il l’a dit. En retour ou ailleurs, le chauffeur les transporte comme un nouveau chargement au prix de son véhicule, et il le paie. Les 6 livrés restent livrés.',
        },
        receiver: {
          say: 'Dire au chauffeur de laisser les 4 sacs au destinataire, qui les a refusés.',
          then: 'Le chauffeur garde les marchandises refusées jusqu’à ce que l’expéditeur dise où elles vont. Les laisser, c’est seulement “Y renoncer”, que Daniel doit choisir sur le chargement, et le coût éventuel est pour lui.',
        },
      },
      rule: 'Les marchandises refusées attendent l’expéditeur, qui décide dans les 48 heures où elles vont, et paie.',
    },
    seal: {
      situation: 'Pieter expédie un conteneur de fleurs de Rotterdam à Sofia pour Noord Fruit. “Scellés” dit qu’un scellé est exigé, et aucun n’est écrit. Le chauffeur arrive dans une heure.',
      options: {
        write: {
          say: 'Ouvrir “Documents”, toucher “Écrire un scellé”, donner le numéro, la classe et qui l’a fermé, ajouter les trois photos, et toucher “Écrire le scellé”.',
          then: 'Le scellé est au dossier, rattaché au conteneur et aux colis du chargement. Le chauffeur le lit sur la porte à l’enlèvement, et le chargement peut être pris en charge.',
        },
        phone: {
          say: 'Donner le numéro du scellé au chauffeur par téléphone, et le laisser prendre le chargement.',
          then: 'Le chauffeur ne voit jamais le numéro d’un scellé avant l’enlèvement, et quand un scellé est exigé, les marchandises ne sont pas prises en charge tant qu’il n’est pas écrit dans l’application.',
        },
        skip: {
          say: 'Passer : le chargement ne voyage qu’un jour.',
          then: 'Quand l’entreprise du pays exige un scellé, les marchandises ne sont pas prises en charge sans lui, et le chargement ne part pas.',
        },
      },
      rule: 'Écrivez chaque scellé dans l’application avant l’enlèvement : le chauffeur le lit sur la porte.',
    },
    nocode: {
      situation: 'Amina a envoyé un chargement de carrelage depuis Plovdiv. Le destinataire à Varna a les marchandises, mais a perdu le code de livraison. Amina vient de parler elle-même au destinataire.',
      options: {
        driver: {
          say: 'Dire au chauffeur par le chat de livrer quand même.',
          then: 'Le chauffeur ne peut pas marquer le chargement livré sans le code, ni sans la parole d’Amina sur le chargement. Un message de chat n’est pas cette parole.',
        },
        post: {
          say: 'Publier de nouveau le chargement, pour qu’il reçoive un nouveau code.',
          then: 'Ce serait un second chargement pour les mêmes marchandises. Le premier reste ouvert, et rien n’est livré.',
        },
        arrived: {
          say: 'Ouvrir le chargement, toucher “Il est arrivé”, cocher “J’ai parlé moi-même au destinataire, et il l’a”, et toucher “Oui, il est arrivé”.',
          then: 'Le chargement indique qu’elle a dit qu’il est arrivé. Le chauffeur peut maintenant livrer sans le code.',
        },
      },
      rule: 'Touchez “Il est arrivé” seulement si vous avez parlé vous-même au destinataire : le chauffeur peut alors livrer sans le code.',
    },
    reserve: {
      situation: 'Wanjiru expédie de la farine de maïs depuis Eldoret. À l’enlèvement, le chauffeur a écrit qu’un sac était déchiré. Elle a assisté au chargement, et tous les sacs étaient intacts. “Ce que le chauffeur a noté à l’enlèvement” affiche “Sans réponse”.',
      options: {
        dispute: {
          say: 'Toucher “Contester”, dire pourquoi le sac était intact, et envoyer.',
          then: 'Ses mots figurent sur la lettre de voiture à côté de ceux du chauffeur. Elle répond une fois.',
        },
        agree: {
          say: 'Toucher “D’accord”, pour que rien ne reste ouvert.',
          then: 'Une réserve n’engage l’expéditeur que s’il est d’accord. Être d’accord dit sur la lettre qu’elle accepte un sac déchiré, ce qu’elle ne fait pas.',
        },
        ignore: {
          say: 'La laisser : elle disparaîtra d’elle-même.',
          then: 'La note du chauffeur reste sur la lettre et sur le chargement comme “Sans réponse”. Elle ne l’engage pas, mais son point de vue n’est jamais dit.',
        },
      },
      rule: 'La réserve d’un chauffeur ne vous engage que si vous êtes d’accord. Répondez une fois, et dites pourquoi si vous contestez.',
    },
    viewer: {
      situation: 'Hannah est lectrice dans une entreprise qui expédie depuis Rotterdam. Un chargement est encore sur la bourse ouverte, et elle voit que son adresse est fausse. Elle veut le retirer.',
      options: {
        try: {
          say: 'Chercher “Le retirer” dans “Vue d’ensemble” du chargement et le toucher.',
          then: 'Un lecteur voit tout et ne change rien, donc le bouton ne lui est pas proposé.',
        },
        owner: {
          say: 'Prévenir quelqu’un qui peut agir, un gestionnaire ou un propriétaire, et lui demander de le retirer.',
          then: 'Cette personne ouvre le chargement, remplit “Pourquoi (le transporteur en est informé)” et touche “Le retirer”. Un nouveau chargement peut être publié avec la bonne adresse.',
        },
        again: {
          say: 'Publier un second chargement avec la bonne adresse, et laisser le premier.',
          then: 'Un lecteur ne peut pas non plus publier de chargement, et le premier resterait sur la bourse ouverte avec la mauvaise adresse.',
        },
      },
      rule: 'Un lecteur voit tout et ne change rien : demandez à quelqu’un qui peut agir.',
    },
    paid: {
      situation: 'Pieter a remis de l’argent liquide au bureau de la flotte du chauffeur à Sofia mardi dernier. Maintenant son chargement indique “Non payé, dit le chauffeur”.',
      options: {
        pay: {
          say: 'Payer de nouveau, pour que le chauffeur soit satisfait.',
          then: 'Ce n’est pas nécessaire : SeeBuyGet ne juge aucune des deux parties, et il peut répondre avec ce qu’il a déjà fait.',
        },
        wait: {
          say: 'Attendre : SeeBuyGet réglera cela entre eux.',
          then: 'SeeBuyGet ne garde aucun argent pour le chargement et ne règle rien. Une semaine plus tard sans réponse, les chauffeurs le voient avant de prendre ses chargements.',
        },
        reference: {
          say: 'Toucher “Nous avons payé — donner la référence”, et écrire quand et à qui il a remis l’argent liquide.',
          then: 'Le chauffeur est prévenu, et les chauffeurs voient sa réponse à côté de ce qui a été dit, comme contesté plutôt que non payé. Une seule réponse est gardée.',
        },
      },
      rule: 'Si vous avez payé, répondez avec une référence que le chauffeur peut vérifier. SeeBuyGet ne juge aucune des deux parties.',
    },
  },
  questions: {
    board: {
      ask: 'Vous publiez un chargement sur la bourse ouverte sans jour d’enlèvement. Qui peut le lire quand vous touchez “Publier le chargement” ?',
      options: {
        all: 'Tous les transporteurs de SeeBuyGet, aussitôt.',
        contract: 'Seulement les transporteurs avec qui vous avez un contrat, qui le voient en premier.',
        accept: 'Personne, tant que vous n’avez pas accepté le prix d’un transporteur.',
      },
      why: 'Sur la bourse ouverte, tous les transporteurs de SeeBuyGet peuvent lire le chargement. Seule une commande sous contrat va à ce seul transporteur.',
    },
    money: {
      ask: 'Qui paie le transporteur pour un chargement que vous publiez ?',
      options: {
        seebuyget: 'SeeBuyGet encaisse le prix auprès de vous et paie le transporteur.',
        receiver: 'Le destinataire paie toujours le transporteur à la porte.',
        you: 'Vous, directement ou par votre propre système de paiement.',
      },
      why: 'SeeBuyGet ne perçoit, ne garde et n’envoie pas l’argent de vos chargements. Il tient le registre : le prix, la facture du transporteur et son état de paiement.',
    },
    collectday: {
      ask: 'Vous donnez un jour d’enlèvement la semaine prochaine sous “À collecter le (facultatif)”, et vous publiez. Que se passe-t-il ?',
      options: {
        now: 'Il passe aussitôt sur la bourse ouverte, avec ce jour affiché.',
        waits: 'Il attend, vu d’aucun transporteur, jusqu’à 08:00 ce jour-là. Puis il passe sur la bourse.',
        refused: 'Il est refusé : un chargement ne se publie que pour aujourd’hui.',
      },
      why: 'Un chargement avec un jour d’enlèvement plus tard attend hors de la bourse jusqu’à 08:00 ce jour-là. “Vérifier et publier” le dit avant que vous publiiez.',
    },
    contractprice: {
      ask: 'Vous commandez un chargement sous contrat avec un transporteur. Où est son prix ?',
      options: {
        contract: 'Dans votre propre contrat avec le transporteur. SeeBuyGet garde la commande, la lettre et le suivi.',
        board: 'Le prix de la bourse pour cette distance.',
        step: 'Vous le donnez sur “Valeur et prix”.',
      },
      why: 'Sous contrat, le prix et le mode de paiement se règlent entre vous et le transporteur. Il n’y a pas de prix à choisir dans l’application.',
    },
    noteprice: {
      ask: 'La copie de la lettre de voiture du destinataire montre-t-elle le prix du transport ?',
      options: {
        always: 'Toujours, pour que le destinataire puisse le vérifier.',
        never: 'Jamais, quel que soit celui qui paie le transport.',
        unless: 'Non, sauf si le transport est à la charge du destinataire.',
      },
      why: 'Le prix est une affaire entre l’expéditeur et le transporteur. La copie du destinataire ne le montre que si la condition convenue met le transport à sa charge.',
    },
    link: {
      ask: 'Votre assureur n’a pas de compte et a besoin de la lettre de voiture. Que faites-vous ?',
      options: {
        login: 'Lui donner votre propre identifiant.',
        once: 'Créer un lien à transmettre, et l’envoyer tout de suite : il ne s’affiche qu’une fois.',
        mail: 'Demander à SeeBuyGet de lui envoyer le fichier par e-mail.',
      },
      why: 'Sous “Liens vers cette lettre de voiture”, “Créer un lien à transmettre” n’affiche le lien qu’une fois, car SeeBuyGet n’en garde aucune copie. Un lien perdu est annulé et un autre est créé.',
    },
    packages: {
      ask: 'Trois palettes et dix cartons vont à un même destinataire. Comment les publier ?',
      options: {
        one: 'En un chargement, avec une ligne par type.',
        many: 'En treize chargements, un par colis, chacun avec sa propre lettre.',
        single: 'Sur une seule ligne, comme treize colis du même type.',
      },
      why: 'Un chargement va à un seul destinataire, parce qu’une lettre de voiture n’en nomme qu’un. Chaque type ou poids est une ligne à part, et l’application fait le total.',
    },
    labelsuntil: {
      ask: 'Jusqu’à quand pouvez-vous changer le marquage des colis d’un chargement ?',
      options: {
        delivered: 'Jusqu’à la livraison au destinataire.',
        taken: 'Jusqu’à la prise en charge par le chauffeur.',
        price: 'Jusqu’à l’accord sur un prix.',
      },
      why: 'Seul l’expéditeur change le marquage des colis, et seulement jusqu’à la prise en charge par le chauffeur. La lettre de voiture dit comment ils sont marqués.',
    },
    sealnum: {
      ask: 'Vous avez écrit un scellé sur un chargement. Qui voit son numéro avant l’enlèvement ?',
      options: {
        shown: 'Le chauffeur, sur la fiche du chargement, pour pouvoir le vérifier.',
        staff: 'L’équipe SeeBuyGet, qui le dit ensuite au chauffeur.',
        read: 'Personne : le chauffeur le lit sur la porte.',
      },
      why: 'Un numéro consulté ne remplace pas un numéro lu. Avec un numéro différent de celui que vous avez écrit, le chargement ne part pas.',
    },
    reserve: {
      ask: 'À l’enlèvement, le chauffeur a écrit une note sur les marchandises. Quand vous engage-t-elle ?',
      options: {
        written: 'Dès que le chauffeur l’écrit.',
        hours: 'Après 48 heures sans réponse.',
        agree: 'Seulement si vous êtes d’accord.',
      },
      why: 'Une réserve n’engage l’expéditeur que s’il est d’accord. Si vous la contestez, vos mots figurent sur la lettre à côté de ceux du chauffeur. Vous répondez une fois.',
    },
    code: {
      ask: 'Quand le chauffeur peut-il marquer un chargement livré sans le code de livraison ?',
      options: {
        arrived: 'Après que vous avez touché “Il est arrivé”, ayant parlé au destinataire.',
        driver: 'Quand il dit que le destinataire a les marchandises et donne son nom.',
        staff: 'Quand l’équipe SeeBuyGet le dit.',
      },
      why: 'Sans le code, ou le “Il est arrivé” de l’expéditeur, le chauffeur ne peut pas marquer le chargement livré. Vous cochez que vous avez parlé vous-même au destinataire.',
    },
    refuse48: {
      ask: 'Un destinataire a refusé une partie d’un chargement, et vous ne répondez pas pendant 48 heures. Que deviennent les marchandises refusées ?',
      options: {
        kept: 'Le chauffeur les garde aussi longtemps qu’il faut, et personne ne paie.',
        back: 'Elles retournent au lieu d’enlèvement, à vos frais.',
        receiver: 'Le destinataire les garde et les paie.',
      },
      why: 'L’expéditeur décide et paie. Sans réponse dans les 48 heures, les marchandises retournent au lieu d’enlèvement, aux frais de l’expéditeur.',
    },
    claim7: {
      ask: 'Vos marchandises ont été livrées abîmées. De combien de temps disposez-vous pour le signaler avec “Signaler un problème avec les marchandises” ?',
      options: {
        day: 'Un jour.',
        month: 'Un mois.',
        seven: 'Sept jours à partir de la livraison.',
      },
      why: 'Un problème se signale dans les sept jours après la livraison. Passé ce délai, la partie réclamation dit que le temps est écoulé.',
    },
    viewer: {
      ask: 'Que peut faire un lecteur de l’entreprise sur un chargement ?',
      options: {
        see: 'Tout voir, et ne rien changer.',
        post: 'Publier des chargements, mais pas les retirer.',
        rate: 'Noter le transporteur, mais pas publier de chargements.',
      },
      why: 'Un lecteur voit tout et ne change rien : il ne publie, ne retire, ne note ni ne signale de problème. Un gestionnaire, les finances ou un propriétaire peuvent agir.',
    },
  },
};
