import type { TrainingWords } from '../training.types';

/** business-receiving, in Français: a translation of business-receiving.en.ts, key for key (2026-12-25). Names of buttons are the app’s own words. */
export const fr: TrainingWords = {
  title: 'Recevoir des marchandises : vos sites, ce qui arrive, et votre exemplaire de la lettre de voiture',
  summary: 'Pour une entreprise qui reçoit des marchandises de ses fournisseurs. Apprenez comment un de vos sites obtient un code, comment lire ce qui est en route, ce qui est enregistré à la porte, ce qui reste attendu quand tout n’est pas arrivé, et à quoi sert votre exemplaire de la lettre de voiture. SeeBuyGet tient le registre et ne juge aucune réclamation.',
  pages: {
    places: {
      title: 'Où vous recevez : un code pour chaque site',
      body: 'Une entreprise qui reçoit des marchandises travaille dans une seule section, “Arrivées”. Chaque site à vous qui reçoit a un code. Vous donnez le code à vos fournisseurs. Quand ils publient un chargement sur SeeBuyGet, ils l’écrivent, donc le chargement vient à ce site et apparaît dans votre liste. Le code indique au fournisseur le site, avec les horaires de réception que vous lui donnez, et rien d’autre de chez vous. Un propriétaire, un gestionnaire et une personne des finances peuvent le faire. Un lecteur voit tout et ne change rien.',
      steps: [
        'Ajoutez d’abord le site, sous “Détails de l’entreprise”, “Vos lieux” : une cour, un magasin, la porte d’une usine.',
        'Ouvrez “Arrivées”, sous “Sites”. Sous “Où vous recevez”, touchez “Recevoir des marchandises ici” sur le site : il a maintenant un code.',
        'Touchez “Définir les horaires de réception” pour dire quand les marchandises y sont reçues, jour par jour. Votre fournisseur lit les horaires quand il saisit le code, le chauffeur les lit sur le chargement, et aucune commande ne peut être passée pour un jour où le site est fermé.',
        'Touchez “Envoyer le code” pour le passer à un fournisseur, avec la façon de l’utiliser. Le fournisseur coche “Livrer à une autre entreprise, avec le code qu’elle vous a donné” et le saisit, avec votre numéro de commande si vous en avez donné un.',
        '“Nouveau code” fait que l’ancien ne désigne plus rien. “Ne plus recevoir ici” ferme le site, et ce qui y a déjà été envoyé reste visible.',
      ],
      remember: 'Un code pour chaque site. Il désigne le site et ses horaires de réception, et rien d’autre de chez vous.',
    },
    coming: {
      title: 'En route vers vous : lire une ligne',
      body: 'Sous “En route vers vous”, vous voyez chaque chargement que vos fournisseurs ont publié vers vos sites, pendant qu’il avance. Une ligne commence par votre propre numéro de commande si votre fournisseur l’a donné, sinon par ce que sont les marchandises. Elle dit de qui elles viennent, combien de colis et quel poids, vers quel site elles viennent, quand elles sont attendues, et qui les apporte : le transporteur, le chauffeur et la plaque. Elle ne dit jamais le prix du transport. Cela se passe entre votre fournisseur et son transporteur, sauf si votre condition de vente met le transport à votre charge. Un chargement venu de l’étranger dit aussi s’il a passé la douane, et à qui il revient de le dédouaner selon la condition de vente convenue.',
      steps: [
        'Lisez l’étiquette sur la ligne : “En attente d’un transporteur”, “Transporteur en route pour l’enlever” ou “En route”. Quand un chargement est en retard, sa ligne le dit, avec l’heure prévue.',
        'Touchez “Le suivre” pour ouvrir la page de suivi du chargement.',
        'Un chargement que votre fournisseur a annulé descend dans “Arrivé ou retiré, ces quinze derniers jours”, et dit qu’il ne viendra pas.',
        'Un téléviseur à votre quai peut montrer la même liste : ouvrez “Écrans”, puis touchez “Connecter un écran”.',
      ],
      remember: 'Vous voyez ce qui vient, de qui, quand et avec qui. Jamais son prix.',
    },
    door: {
      title: 'À la porte : le chauffeur enregistre, et vous dites ce que vous trouvez',
      body: 'Vous ne confirmez rien dans l’application à l’arrivée des marchandises. À la porte, le chauffeur enregistre le nom de celui qui reçoit, une photo des marchandises telles que livrées, et tout ce qui n’est pas comme le dit la lettre : colis manquants, colis en trop, abîmés, pas les marchandises de la lettre, ou refusés. Un colis abîmé demande une photo. Cela est écrit à côté de votre nom et figé dans une nouvelle copie de la lettre de voiture, et votre fournisseur est prévenu de ce qui a été trouvé. Dites-le donc à la porte, avant que le chauffeur parte. Vous pouvez refuser un chargement, ou une partie de ses colis. Où vont les marchandises refusées, c’est à votre fournisseur de le dire et de le payer : retour, autre site, ou abandon. Sans réponse en 48 heures, elles retournent.',
      steps: [
        'Comptez les colis d’après la lettre pendant que le chauffeur est là, et regardez chacun d’eux.',
        'Dites au chauffeur ce qui manque, ce qui est abîmé ou n’est pas les bonnes marchandises, et voyez-le enregistré avant de donner votre nom.',
        'Pour refuser, dites-le au chauffeur. Le chargement apparaît alors comme “Refusé à votre porte” dans “Arrivées”.',
      ],
      remember: 'Ce que vous trouvez se dit à la porte. Les marchandises refusées, c’est à votre fournisseur de décider et de payer.',
    },
    still: {
      title: 'Livré, mais pas en entier : “Encore attendu”',
      body: 'Quand un chargement est livré avec des colis manquants, ou des colis qui ne sont pas les bonnes marchandises, ce qui manque reste sous “Encore attendu” jusqu’à ce que vous le clôturiez. La ligne dit combien de colis sont encore attendus et ce qui a été trouvé à la remise. La clôture est votre propre registre. Elle n’est pas écrite sur la lettre et votre fournisseur n’est pas prévenu, car ce qui a été trouvé est déjà sur sa lettre comme sur la vôtre. Une ligne se clôture une seule fois, puis elle dit qui l’a clôturée et quand.',
      steps: [
        'Quand les colis manquants arrivent finalement, touchez “C’est arrivé”, puis “Clôturer : c’est arrivé”.',
        'Quand vous cessez de les attendre, touchez “Ne viendra pas”, puis “Clôturer : ne viendra pas”.',
        'Dans les deux cas, vous pouvez d’abord ajouter une ligne pour vos propres registres.',
      ],
      remember: 'Ce qui n’est pas arrivé reste en vue jusqu’à ce que vous le clôturiez vous-même.',
    },
    note: {
      title: 'Votre exemplaire de la lettre, et un problème avec les marchandises',
      body: 'Un chargement livré reste quinze jours sous “Arrivé ou retiré, ces quinze derniers jours”. Ouvrez-le pour votre exemplaire de la lettre de voiture, gardé pour vous tel qu’il a été signé. Un problème avec les marchandises est à vous de le réclamer seulement si la condition de vente convenue vous a transmis le risque dès l’origine, et seulement dans les sept jours après la livraison. Sinon, c’est votre fournisseur qui réclame, et le chargement le dit. SeeBuyGet ne juge aucune réclamation. Sauf si une entreprise de SeeBuyGet a déclaré une couverture pour le chargement, personne dans le réseau ne tranche ni ne paie : la lettre, figée avec votre réclamation, est votre rapport pour le transporteur ou votre assureur.',
      steps: [
        'Touchez “Ouvrir” sur le chargement livré, puis “Votre exemplaire de la lettre de voiture”.',
        'Pour votre comptable ou votre assureur, touchez “Créer un lien à transmettre” sous “Liens vers cette lettre de voiture”. Un lien ouvre la lettre sans connexion, et s’arrête de lui-même.',
        'Quand la réclamation est à vous, touchez “Signaler un problème avec les marchandises”. Dites ce qui ne va pas, ajoutez une photo si vous en avez une, et touchez “Envoyer la réclamation”.',
      ],
      remember: 'Votre exemplaire est gardé tel que signé. Une réclamation est signalée sur la lettre, et SeeBuyGet ne la juge pas.',
    },
  },
  scenes: {
    code: {
      situation: 'Achieng s’occupe de la cour de Jenga Hardware à Kisumu. Un nouveau fournisseur, Mabati Mills, demande où envoyer quarante paquets de tôles de toiture.',
      options: {
        address: {
          say: 'Leur écrire l’adresse de la cour et son propre numéro de téléphone.',
          then: 'Le chargement serait publié vers une adresse, pas vers le code de la cour. Il n’apparaîtrait pas sous “Arrivées”, et Achieng ne le verrait pas avancer.',
        },
        send: {
          say: 'Toucher “Envoyer le code” sur la cour, et le passer à Mabati Mills.',
          then: 'Mabati Mills écrit le code en publiant le chargement. Le chargement vient à la cour et apparaît dans la liste d’Achieng pendant qu’il avance.',
        },
        signin: {
          say: 'Ajouter l’employé du fournisseur sous “Personnes”, pour qu’il puisse voir la cour.',
          then: 'Cela laisserait un fournisseur entrer dans toute l’entreprise. Le code ne montre au fournisseur qu’un site, avec ses horaires de réception, et rien d’autre.',
        },
      },
      rule: 'Un fournisseur reçoit le code d’un site, jamais une connexion.',
    },
    short: {
      situation: 'Le chauffeur décharge du ciment à la cour. La lettre dit 40 sacs. Achieng en compte 36, et deux sont éventrés.',
      options: {
        sign: {
          say: 'Donner son nom et laisser partir le chauffeur. Elle appellera le fournisseur plus tard.',
          then: 'La lettre dirait que les 40 sont arrivés en bon état. Rien n’a été trouvé à la remise, donc rien n’est sur la lettre de personne.',
        },
        refuse: {
          say: 'Refuser tout le chargement et renvoyer le chauffeur.',
          then: 'Elle le peut. Mais les 36 sacs dont elle a besoin partent aussi, et son fournisseur décide où ils vont. On peut enregistrer ce qui ne va pas sans refuser le reste.',
        },
        tell: {
          say: 'Dire au chauffeur, avant de donner son nom : quatre sacs manquent et deux sont abîmés, avec une photo.',
          then: 'Le chauffeur l’enregistre à côté de son nom. Cela est figé sur la lettre, son fournisseur est prévenu, et les quatre sacs restent sous “Encore attendu”.',
        },
      },
      rule: 'Ce qui n’est pas comme le dit la lettre est enregistré à la porte, à côté du nom de celui qui reçoit.',
    },
    damaged: {
      situation: 'Deux jours après une livraison, Achieng déballe une palette de carreaux et en trouve un tiers fendus. Aucune condition de vente n’a été convenue pour ce chargement.',
      options: {
        supplier: {
          say: 'Ouvrir le chargement, lire qui réclame, et envoyer à son fournisseur les photos et un lien vers la lettre.',
          then: 'Sans condition de vente, le risque est resté chez son fournisseur, donc c’est lui qui réclame. Le chargement le dit, et le lien lui donne la lettre.',
        },
        staff: {
          say: 'Écrire à l’équipe SeeBuyGet et lui demander de décider qui paie.',
          then: 'SeeBuyGet ne juge aucune réclamation. Sauf si une entreprise de SeeBuyGet a déclaré une couverture pour le chargement, personne dans le réseau ne tranche ni ne paie.',
        },
        wait: {
          say: 'Attendre la prochaine livraison du fournisseur et en parler alors.',
          then: 'Une réclamation se fait dans les sept jours après la livraison. Ensuite, le chargement dit que le délai pour réclamer est passé.',
        },
      },
      rule: 'La condition de vente dit qui réclame, et une réclamation se fait dans les sept jours.',
    },
    wrong: {
      situation: 'Un camion apporte douze palettes de peinture pour sol. Achieng avait commandé de la peinture pour murs, et la lettre dit aussi peinture pour murs.',
      options: {
        keep: {
          say: 'Prendre les palettes et régler cela avec le fournisseur la semaine prochaine.',
          then: 'La lettre dirait que les marchandises sont livrées comme écrit. La cour garde des marchandises que personne n’a commandées, et rien n’est enregistré.',
        },
        refuse: {
          say: 'Les refuser à la porte, et laisser le chauffeur noter pourquoi.',
          then: 'Le chargement apparaît comme “Refusé à votre porte”. Son fournisseur dit où vont les marchandises et paie le trajet. Sans réponse en 48 heures, elles retournent.',
        },
        pay: {
          say: 'Payer le chauffeur pour les ramener tout de suite au fournisseur.',
          then: 'Où vont les marchandises refusées, c’est à son fournisseur de le dire, et de le payer. Le chauffeur les garde jusqu’à la réponse du fournisseur.',
        },
      },
      rule: 'Les marchandises refusées à la porte sont à l’expéditeur de décider et de payer.',
    },
  },
  questions: {
    code: {
      ask: 'Que dit à votre fournisseur le code d’un site ?',
      options: {
        place: 'Le site et ses horaires de réception, et rien d’autre de chez vous.',
        all: 'Tous les sites de votre entreprise, avec leurs horaires et leurs personnes.',
        price: 'Le site, et le prix convenu avec votre fournisseur pour les marchandises.',
      },
      why: 'Un code désigne un seul site. Votre fournisseur l’écrit en publiant un chargement, et voit ce site et ses horaires de réception — rien d’autre de votre entreprise.',
    },
    price: {
      ask: 'Pourquoi “Arrivées” ne montre-t-il aucun prix de transport ?',
      options: {
        between: 'Cela se passe entre votre fournisseur et son transporteur, sauf si votre condition de vente met le transport à votre charge.',
        owners: 'Il est montré aux propriétaires seulement.',
        later: 'Il apparaît une fois le chargement livré.',
      },
      why: 'Ce que votre fournisseur paie à son transporteur se règle entre eux. Il n’est sur votre exemplaire de la lettre que si la condition de vente met le transport à votre charge.',
    },
    door: {
      ask: 'Qui enregistre que les marchandises sont livrées, et ce qui a été trouvé ?',
      options: {
        driver: 'Le chauffeur, à la porte, avec votre nom et une photo.',
        you: 'Vous, dans “Arrivées”, en touchant le chargement quand le chauffeur a quitté votre site.',
        supplier: 'Votre fournisseur, après que vous avez appelé pour dire que tout est arrivé.',
      },
      why: 'Le chauffeur enregistre le nom de celui qui reçoit, une photo et tout ce qui n’est pas comme le dit la lettre. Vous ne confirmez rien dans l’application.',
    },
    refused: {
      ask: 'Vous refusez un chargement à la porte. Qui décide où vont les marchandises, et qui paie le trajet ?',
      options: {
        you: 'Vous décidez, et vous payez le chauffeur pour le retour.',
        sender: 'Votre fournisseur décide, et paie.',
        staff: 'L’équipe SeeBuyGet décide, et le transporteur paie le trajet.',
      },
      why: 'L’expéditeur décide : retour, autre site, ou abandon, et il paie le trajet. Sans réponse en 48 heures, les marchandises retournent.',
    },
    still: {
      ask: 'Quatre sacs ne sont pas venus avec un chargement livré. Où restent-ils jusqu’à ce que vous les clôturiez ?',
      options: {
        claim: 'Chez l’équipe SeeBuyGet, comme réclamation contre le transporteur.',
        gone: 'Nulle part : un chargement livré est terminé.',
        still: 'Sous “Encore attendu”.',
      },
      why: 'Ce qui manque, ou n’est pas les bonnes marchandises, reste sous “Encore attendu” jusqu’à ce que vous touchiez “C’est arrivé” ou “Ne viendra pas”.',
    },
    closed: {
      ask: 'Vous touchez “Ne viendra pas” et clôturez ce qui était encore attendu. Qui est prévenu ?',
      options: {
        both: 'Le transporteur et votre fournisseur, chacun par un avis et un e-mail le jour même.',
        nobody: 'Personne : c’est votre registre, et il n’est pas sur la lettre.',
        supplier: 'Votre fournisseur, qui doit alors renvoyer les marchandises manquantes.',
      },
      why: 'La clôture est votre propre registre. Ce qui a été trouvé à la remise est déjà sur la lettre de votre fournisseur comme sur la vôtre.',
    },
    claim: {
      ask: 'Quand un problème avec des marchandises livrées est-il à vous de le réclamer ?',
      options: {
        always: 'Toujours : celui qui reçoit les marchandises réclame.',
        term: 'Quand la condition de vente convenue vous a transmis le risque dès l’origine, dans les sept jours après la livraison.',
        never: 'Jamais : seul le transporteur peut réclamer.',
      },
      why: 'La condition de vente décide qui réclame. Sans condition, ou avec une condition qui laisse le risque à l’expéditeur, c’est votre fournisseur qui réclame.',
    },
    judge: {
      ask: 'Vous avez envoyé une réclamation, et aucune entreprise de SeeBuyGet n’a déclaré de couverture pour le chargement. Que devient-elle ?',
      options: {
        pays: 'L’équipe SeeBuyGet regarde les photos, décide qui est en faute et vous paie sous un mois.',
        report: 'Elle est sur la lettre, figée : votre rapport pour le transporteur ou l’assureur.',
        charged: 'Le transporteur est facturé aussitôt.',
      },
      why: 'SeeBuyGet ne juge aucune réclamation. Sans couverture déclarée, personne dans le réseau ne tranche ni ne paie : la lettre figée est le rapport.',
    },
    viewer: {
      ask: 'Qui, dans l’entreprise, ne peut pas donner de code à un site, ni clôturer ce qui était encore attendu ?',
      options: {
        booker: 'Un gestionnaire, qui a besoin d’un propriétaire à côté pour chaque acte.',
        finance: 'Une personne des finances, qui ne fait que lire les lettres.',
        viewer: 'Un lecteur.',
      },
      why: 'Un propriétaire, un gestionnaire et une personne des finances font le travail. Un lecteur voit tout et ne change rien.',
    },
  },
};
