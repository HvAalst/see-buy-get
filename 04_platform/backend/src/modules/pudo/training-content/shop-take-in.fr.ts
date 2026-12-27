import type { TrainingWords } from '../training.types';

/** shop-take-in, in Français: a translation of shop-take-in.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "Prendre en charge un colis réservé",
  "summary": "Une personne a réservé un colis dans l’application Send et l’apporte à votre comptoir. Lisez la réservation, encaissez ce qui est dû, photographiez le colis, prenez-le en charge, et sachez quoi faire quand quelque chose ne va pas.",
  "pages": {
    "scan": {
      "title": "D’abord scanner : un colis, un autocollant",
      "body": "Une personne qui a réservé dans l’application Send apporte le colis à votre comptoir. Scannez d’abord son étiquette ou son autocollant, ou saisissez son numéro : la réservation se remplit toute seule, avec la destination du colis, sa taille et ce qui est dû. Chaque colis a pour toujours sa propre étiquette et son propre prix.",
      "steps": [
        "Touchez “Prendre en charge” en bas de l’écran.",
        "Scannez l’étiquette ou l’autocollant du colis, ou saisissez son numéro dans la case.",
        "Lisez ce qui s’affiche : la destination du colis, sa taille et l’argent.",
        "L’application affiche “Cet autocollant est déjà utilisé” ? Cet autocollant appartient à un autre colis. Ce colis a besoin d’un autocollant neuf.",
        "Deux cartons font deux colis. Prenez en charge le carton réservé, puis l’autre comme un nouveau colis, avec son propre autocollant neuf et son propre prix."
      ],
      "remember": "Ne calculez jamais un prix ni une destination vous-même : la réservation les connaît déjà."
    },
    "signal": {
      "title": "Pas de signal : mettez le colis réservé de côté",
      "body": "Sans signal, l’application ne peut pas lire une réservation ni ce qui est dû. Si le colis figure sur votre liste des colis réservés pour être déposés ici, l’application affiche “Réservé pour être déposé ici : mettez-le de côté”. Pris en charge comme colis sans réservation, il deviendrait un deuxième colis à un autre prix, et la réservation n’avancerait jamais.",
      "steps": [
        "Gardez le colis de côté, en lieu sûr.",
        "Dites à la personne qui envoie qu’il n’est pas encore pris en charge.",
        "Quand le signal est revenu, scannez-le de nouveau : la réservation se remplit, et vous le prenez en charge comme d’habitude.",
        "N’envoyez pas la personne vers un autre point relais : le colis est réservé pour votre point relais, et un autre point relais ne peut pas le prendre en charge."
      ],
      "remember": "Un colis réservé attend le signal ; il n’est jamais traité comme un colis sans réservation."
    },
    "pay": {
      "title": "Le prix affiché à l’écran",
      "body": "Une réservation à payer en espèces affiche “Encaisser en espèces” et un montant. Ce prix a été fixé quand la personne a réservé : il ne change pas au comptoir, quoi qu’elle dise ou propose. Votre solde est débité du montant complet, donc tout ce que vous encaissez en moins sort de votre poche. Quand l’écran demande “Comment est-ce payé ?”, proposez d’abord le téléphone ou le code QR : cet argent va à SeeBuyGet directement, et vous ne prenez pas d’espèces.",
      "steps": [
        "“Encaisser en espèces” : encaissez ce montant, ou ne prenez pas le colis en charge.",
        "“Payé en ligne à la réservation” : la personne a déjà payé. N’encaissez rien.",
        "“Prépayé par la boutique en ligne” : la boutique en ligne a déjà payé. N’encaissez rien.",
        "“En attente du paiement de la boutique en ligne” : ne le prenez pas encore en charge. La boutique en ligne paie d’abord l’envoi."
      ],
      "remember": "Le montant à l’écran est le prix ; personne ne le négocie au comptoir."
    },
    "weigh": {
      "title": "Quand votre balance compte",
      "body": "Si votre point relais a une balance qui compte pour le prix, la réservation demande le poids du colis. Le prix suit alors le poids de votre balance, et l’application montre le poids réservé à côté du poids pesé. Tout poids autre que celui de votre balance est un faux enregistrement, gardé au nom de votre point relais.",
      "steps": [
        "Pesez le colis sur votre balance.",
        "Saisissez ce que la balance indique dans “Pesé sur votre balance, en kg”.",
        "Attendez le nouveau montant, et encaissez le montant alors affiché à l’écran.",
        "La commande d’une boutique en ligne garde son prix : le poids que vous saisissez est conservé avec le colis, et la boutique en ligne est prévenue."
      ],
      "remember": "Saisissez ce que la balance indique, même quand le prix augmente."
    },
    "look": {
      "title": "Regardez le colis avant de le prendre en charge",
      "body": "La réservation peut montrer que la personne a déclaré que rien à l’intérieur ne figure sur la liste des marchandises que nous ne transportons jamais. Cette liste : armes, objets qui brûlent ou explosent comme le carburant ou les alcools forts, poisons, drogues, animaux vivants, argent ou or, et contrefaçons. Vers un autre pays, aussi : pas d’alcool, de tabac ni de médicaments.",
      "steps": [
        "Regardez tout le colis : l’emballage, les coins, et tout ce que vous voyez par une déchirure.",
        "N’ouvrez jamais un colis, et n’en sortez jamais rien. Un colis qui n’est pas en règle est refusé et rendu."
      ],
      "remember": "Si vos yeux et la case cochée par l’expéditeur ne concordent pas, croyez vos yeux."
    },
    "papers": {
      "title": "Le colis d’une boutique en ligne qui passe une frontière",
      "body": "Le colis d’une boutique en ligne qui passe une frontière affiche “Documents de douane”. Il voyage avec des copies de sa facture commerciale, imprimées par la boutique en ligne, dans la pochette à l’extérieur. Sans elles, le colis est retenu à la frontière. Votre coche est votre parole que vous avez vu vous-même les documents à cet endroit.",
      "steps": [
        "Regardez dans la pochette à l’extérieur du colis.",
        "Les copies y sont : cochez qu’elles sont dans la pochette.",
        "La pochette est vide : ne cochez pas, et ne prenez pas le colis en charge. Demandez à la boutique en ligne d’imprimer d’abord ses documents.",
        "Si vous le refusez pour cette raison, choisissez “Ses documents manquent”, pour que la boutique en ligne sache quoi corriger."
      ],
      "remember": "Une coche veut dire que vous avez regardé et vu : pas de documents, pas de coche."
    },
    "refuse": {
      "title": "Refusez-le, et dites pourquoi",
      "body": "Un colis qui contient des marchandises interdites à l’envoi, une fuite, un mauvais emballage ou des documents manquants est refusé, et non pris en charge. Une fuite abîme les colis voisins. La personne qui envoie, ou la boutique en ligne, est informée du motif. La réservation reste ouverte : rien n’est remboursé ni facturé, et une fois le problème corrigé, le colis peut être déposé de nouveau.",
      "steps": [
        "Touchez “Le refuser” sous la réservation.",
        "Choisissez le motif qui convient, par exemple “Marchandises interdites à l’envoi”, “Abîmé ou fuyant” ou “Ses documents manquent”.",
        "Photographiez le colis tel qu’il est, puis touchez “Le refuser et prévenir l’expéditeur”.",
        "Rendez le colis à la personne qui l’a apporté."
      ],
      "remember": "Un refus rend le colis avec un motif ; la réservation attend qu’il revienne en règle."
    },
    "takein": {
      "title": "Photo, espèces, puis prise en charge",
      "body": "La photo de preuve montre le colis tel qu’il était quand vous l’avez reçu, si quelque chose est contesté plus tard. Le montant dû sort de votre solde à l’instant où vous prenez le colis en charge, donc les espèces passent d’abord. Ensuite, l’application indique le sac ou l’emplacement d’étagère du colis : c’est là que la personne suivante le cherchera.",
      "steps": [
        "Touchez “Prendre la photo de preuve” et photographiez le colis sur votre comptoir.",
        "Prenez les espèces, et gardez-les en main.",
        "Touchez le bouton “Encaisser … et prendre en charge”, qui indique le montant. Quand il n’y a rien à encaisser, il affiche “Prendre en charge”.",
        "Si l’application affiche une étiquette, touchez “Ouvrir et imprimer l’étiquette” et collez l’étiquette sur le colis.",
        "Placez le colis dans le sac ou l’emplacement d’étagère que l’application indique."
      ],
      "remember": "D’abord la photo, les espèces en main, puis le bouton."
    },
    "television": {
      "title": "Un téléviseur qui montre l’emplacement",
      "body": "Un téléviseur ou un ordinateur près du comptoir peut montrer où va le colis que vous venez de prendre en charge : la lettre et la couleur de la colonne, le numéro de la rangée et un dessin de l’étagère où l’emplacement est marqué. Quand vous remettez un colis, il montre où le prendre. Vos clients peuvent le lire : il n’affiche donc jamais un nom, un numéro de téléphone ou un code. Seul le propriétaire du point relais le connecte, avec le téléphone.",
      "steps": [
        "Sur le téléviseur, ouvrez le navigateur internet et allez à seebuyget.com/tv. Un code carré s’affiche.",
        "Le propriétaire ouvre Mon point relais, touche “Écrans” puis “Connecter un écran”, et scanne le code. Vérifiez que le téléviseur affiche le même code, donnez-lui son nom et touchez “Connecter cet écran”.",
        "Prenez un colis en charge : le téléviseur indique “Posez-le sur l’étagère” avec l’emplacement. Posez-y le colis."
      ],
      "remember": "L’emplacement sur le téléviseur est celui que l’application indique : posez-y le colis, et nulle part ailleurs."
    }
  },
  "scenes": {
    "price": {
      "situation": "La réservation se remplit et affiche un montant à encaisser en espèces. La personne dit qu’un ami a payé moins la semaine dernière et vous propose le montant plus bas.",
      "options": {
        "screen": {
          "say": "Encaissez le montant de l’écran, ou ne prenez pas le colis en charge.",
          "then": "La personne paie ce que dit la réservation, ou remporte le colis. Le prix a été fixé à la réservation, il n’y a donc rien à discuter au comptoir."
        },
        "offer": {
          "say": "Encaissez ce que la personne propose et prenez le colis en charge.",
          "then": "Votre solde est débité du montant de l’écran, quoi que vous ayez encaissé. La différence sort de votre poche."
        },
        "weight": {
          "say": "Saisissez un poids plus bas jusqu’à ce que le prix convienne.",
          "then": "Un poids qui n’est pas celui de votre balance est un faux enregistrement, gardé avec le colis au nom de votre point relais."
        }
      },
      "rule": "Le prix fixé à la réservation est le prix. Encaissez ce montant, ou ne prenez pas le colis en charge."
    },
    "signal": {
      "situation": "Il n’y a pas de signal. Une personne vous remet un colis qu’elle a réservé. Sous le numéro, l’application affiche “Réservé pour être déposé ici : mettez-le de côté”.",
      "options": {
        "aside": {
          "say": "Gardez-le de côté, dites à la personne qu’il n’est pas encore pris en charge, et prenez-le en charge quand le signal est revenu.",
          "then": "Quand le signal est revenu, la réservation se remplit, avec ce qui est dû. D’ici là, le colis n’est pas en route, et la personne le sait."
        },
        "walkup": {
          "say": "Prenez-le en charge comme un nouveau colis avec un autocollant neuf.",
          "then": "Un deuxième colis est créé à un autre prix. La réservation de la personne reste ouverte et n’avance jamais, et le code qu’elle suit n’affiche rien."
        },
        "away": {
          "say": "Envoyez la personne vers un autre point relais qui a du signal.",
          "then": "Le colis est réservé pour être déposé dans votre point relais. Un autre point relais ne peut pas l’accepter."
        }
      },
      "rule": "Pas de signal et un colis réservé : mettez-le de côté. Un colis réservé n’est jamais pris en charge comme colis sans réservation."
    },
    "forbidden": {
      "situation": "La réservation montre que la personne a déclaré que rien dans le colis ne figure sur la liste des marchandises que nous ne transportons jamais. Par une déchirure de l’emballage, vous voyez une bouteille d’alcool fort.",
      "options": {
        "refuse": {
          "say": "Touchez “Le refuser”, choisissez “Marchandises interdites à l’envoi”, photographiez le colis et rendez-le.",
          "then": "La personne est informée du motif. La réservation reste ouverte : la bouteille retirée, le colis peut être déposé de nouveau. Rien n’est remboursé ni facturé."
        },
        "trust": {
          "say": "Prenez-le en charge : la personne a coché la case, c’est son problème.",
          "then": "Il voyage maintenant dans le véhicule d’un chauffeur, à côté des colis des autres. Vous l’avez vu, et l’enregistrement montre que votre comptoir l’a pris en charge."
        },
        "remove": {
          "say": "Retirez vous-même la bouteille et prenez en charge le reste.",
          "then": "Vous avez ouvert le colis de quelqu’un. Tout ce qui manquera à l’arrivée relève désormais de votre point relais."
        }
      },
      "rule": "Ce que vous voyez compte plus qu’une coche. Refusez-le, dites pourquoi, photographiez-le et rendez-le. N’ouvrez jamais un colis."
    },
    "papers": {
      "situation": "Le colis d’une boutique en ligne passe une frontière. L’application affiche “Documents de douane” et vous demande de cocher que les copies de sa facture commerciale sont dans la pochette à l’extérieur. La pochette est vide.",
      "options": {
        "store": {
          "say": "Ne le prenez pas en charge. Demandez à la boutique en ligne d’imprimer d’abord ses documents.",
          "then": "La boutique en ligne imprime les documents et le colis est déposé de nouveau, complet. On ne perd qu’un peu de temps."
        },
        "tick": {
          "say": "Cochez la case et prenez-le en charge. La boutique en ligne pourra envoyer la facture plus tard.",
          "then": "Le colis est retenu à la frontière sans ses documents, et la coche dit que votre comptoir les a vus."
        },
        "other": {
          "say": "Refusez-le et choisissez “Autre chose”.",
          "then": "Refuser est juste, mais le motif est “Ses documents manquent” : ainsi la boutique en ligne sait exactement quoi corriger."
        }
      },
      "rule": "Un colis qui passe une frontière voyage avec ses documents dans la pochette. Ne cochez jamais ce que vous n’avez pas vu."
    },
    "two": {
      "situation": "Une personne a réservé un colis et apporte deux cartons. Elle vous demande de les scotcher ensemble et de les prendre en charge comme le colis réservé.",
      "options": {
        "each": {
          "say": "Prenez en charge le carton réservé. Le deuxième carton est un colis à part, avec son propre autocollant et son propre prix.",
          "then": "Chaque carton a sa propre étiquette et peut être suivi et remis séparément. La personne paie ce qu’elle envoie."
        },
        "tape": {
          "say": "Scotchez-les ensemble et prenez-les en charge comme un seul colis.",
          "then": "La taille et le poids ne correspondent plus à la réservation. Si le scotch cède en route, un carton voyage sans aucune étiquette."
        },
        "refuse": {
          "say": "Refusez les deux cartons.",
          "then": "Le carton réservé était en règle. La personne repart avec un colis qui aurait pu être en route."
        }
      },
      "rule": "Un colis, une étiquette. Chaque colis a son propre autocollant et son propre prix."
    }
  },
  "questions": {
    "first": {
      "ask": "Une personne apporte un colis qu’elle a réservé dans l’application Send. Que faites-vous en premier ?",
      "options": {
        "scan": "Ouvrir “Prendre en charge” et scanner l’étiquette ou l’autocollant du colis, ou saisir son numéro.",
        "ask": "Demander à la personne combien elle a payé, et saisir ce montant comme prix à encaisser.",
        "weigh": "Le peser et calculer vous-même un prix."
      },
      "why": "L’étiquette ou l’autocollant d’abord : la réservation se remplit toute seule, avec la destination du colis, sa taille et ce qui est dû."
    },
    "locked": {
      "ask": "La réservation affiche “Encaisser en espèces” et un montant. La personne dit que le prix a changé depuis. Quel prix compte ?",
      "options": {
        "screen": "Le montant de l’écran : il a été fixé à la réservation.",
        "today": "Le prix que votre point relais demande aujourd’hui, car les prix ont pu changer depuis la réservation.",
        "agree": "Ce dont vous et la personne convenez."
      },
      "why": "Une réservation garde le prix auquel elle a été faite. L’application le dit sous le montant : on ne discute pas au comptoir."
    },
    "online": {
      "ask": "La réservation indique qu’elle a été payée en ligne à la réservation. Que prenez-vous à la personne ?",
      "options": {
        "nothing": "Rien : c’est déjà payé.",
        "cash": "Le prix en espèces ; il est remboursé plus tard.",
        "fee": "Seulement vos propres frais, en espèces."
      },
      "why": "“Payé en ligne à la réservation” signifie qu’il n’y a rien à encaisser au comptoir. Le bouton affiche alors seulement “Prendre en charge”."
    },
    "photo": {
      "ask": "Pourquoi prenez-vous la photo de preuve avant de prendre en charge un colis réservé ?",
      "options": {
        "proof": "Elle montre le colis tel qu’il a été déposé à votre comptoir, si quelque chose est contesté plus tard.",
        "face": "Elle permet au destinataire de voir qui a envoyé le colis et de vérifier le visage de l’expéditeur avant de le retirer.",
        "label": "Elle remplace l’étiquette."
      },
      "why": "Une photo du colis sur votre comptoir vous protège : elle montre l’état du colis quand vous l’avez reçu."
    },
    "signal": {
      "ask": "Il n’y a pas de signal, et l’application affiche “Réservé pour être déposé ici : mettez-le de côté”. Que faites-vous ?",
      "options": {
        "aside": "Garder le colis de côté et le prendre en charge quand le signal est revenu.",
        "walkup": "Le prendre en charge comme colis sans réservation avec un autocollant neuf.",
        "driver": "Écrire son numéro sur papier et le donner au prochain chauffeur."
      },
      "why": "Sans signal, la réservation et ce qui est dû ne peuvent pas être lus. Pris en charge comme colis sans réservation, il devient un deuxième colis, et la réservation n’avance jamais."
    },
    "leaking": {
      "ask": "Un colis réservé fuit à un coin. Que faites-vous ?",
      "options": {
        "refuse": "Toucher “Le refuser”, choisir “Abîmé ou fuyant”, le photographier et le rendre.",
        "bag": "Le prendre en charge et le mettre dans un sac en plastique.",
        "low": "Le prendre en charge, le mettre en bas de l’étagère et prévenir le chauffeur qui viendra le chercher."
      },
      "why": "Un colis qui fuit abîme les colis voisins. Refusé, la personne qui l’envoie est informée du motif et peut le déposer de nouveau une fois le problème corrigé."
    },
    "open": {
      "ask": "Vous avez refusé un colis réservé. Que devient sa réservation ?",
      "options": {
        "stays": "Elle reste ouverte : une fois corrigé, le colis peut être déposé de nouveau. Rien n’est remboursé ni facturé.",
        "ends": "Elle est annulée, et la personne paie des frais.",
        "moves": "Elle passe au point relais le plus proche."
      },
      "why": "Un refus dit pourquoi et rend le colis. La réservation attend que le colis revienne en règle."
    },
    "papers": {
      "ask": "Le colis d’une boutique en ligne passe une frontière, et la pochette à l’extérieur ne contient aucun document. Que faites-vous ?",
      "options": {
        "store": "Ne pas le prendre en charge : demander à la boutique en ligne d’imprimer d’abord ses documents.",
        "tick": "Cocher que les documents sont là ; ils peuvent suivre par e-mail.",
        "leave": "Le prendre en charge et laisser une note au chauffeur."
      },
      "why": "Sans sa facture commerciale, le colis est retenu à la frontière. La coche est votre parole que vous avez vu les documents dans la pochette."
    },
    "sticker": {
      "ask": "Vous scannez un autocollant et l’application affiche “Cet autocollant est déjà utilisé”. Que veut dire cela ?",
      "options": {
        "fresh": "L’autocollant appartient à un autre colis : ce colis a besoin d’un autocollant neuf.",
        "again": "Le scanner de nouveau jusqu’à ce qu’il soit accepté.",
        "same": "Prendre ce colis en charge sous l’enregistrement de l’autre colis, puisque les deux vont au même endroit."
      },
      "why": "Un autocollant appartient à un seul colis, pour toujours. Deux colis sous un seul autocollant ne se distinguent plus à l’arrivée."
    },
    "unpaid": {
      "ask": "Une commande d’une boutique en ligne affiche “En attente du paiement de la boutique en ligne”. Que faites-vous ?",
      "options": {
        "wait": "Ne pas encore la prendre en charge : la boutique en ligne paie d’abord l’envoi.",
        "cash": "La prendre en charge et encaisser le prix en espèces auprès de la personne qui l’apporte.",
        "later": "La prendre en charge ; la boutique en ligne paie à la livraison."
      },
      "why": "La commande d’une boutique en ligne est prépayée par celle-ci. Tant qu’elle n’est pas payée, il n’y a rien à prendre en charge au comptoir."
    },
    "heavier": {
      "ask": "Votre balance compte pour le prix. Un colis réservé pèse plus sur votre balance que le poids réservé. Que saisissez-vous ?",
      "options": {
        "scale": "Le poids que montre votre balance : le prix le suit, et vous encaissez le montant alors affiché.",
        "booked": "Le poids réservé, pour que le prix reste celui annoncé à la personne lors de la réservation.",
        "round": "Le poids arrondi au kilo entier inférieur."
      },
      "why": "Là où votre balance compte, le prix suit le poids de votre balance. L’application montre les deux : le poids réservé et le poids pesé."
    },
    "place": {
      "ask": "Le colis est pris en charge. Où le mettez-vous ?",
      "options": {
        "said": "Là où l’application l’indique : l’emplacement d’étagère ou le sac qu’elle nomme.",
        "any": "N’importe où il y a de la place ; on le retrouvera plus tard.",
        "back": "Chez la personne qui l’a apporté, jusqu’à l’arrivée du chauffeur."
      },
      "why": "L’emplacement ou le sac indiqué est l’endroit où la personne suivante le cherchera. Un colis ailleurs coûte une recherche pendant qu’un chauffeur attend."
    },
    "seen": {
      "ask": "La réservation montre que la personne a déclaré qu’il n’y a rien d’interdit à l’intérieur. Vous voyez une boîte de feux d’artifice à travers l’emballage. Que faites-vous ?",
      "options": {
        "refuse": "Le refuser et choisir “Marchandises interdites à l’envoi”.",
        "trust": "Le prendre en charge : la personne a donné sa parole.",
        "take": "Retirer la boîte et prendre en charge le reste."
      },
      "why": "Ce que vous voyez compte plus que la coche de la personne. On n’ouvre jamais un colis au comptoir : il est refusé et rendu."
    },
    "cash": {
      "ask": "Le bouton affiche “Encaisser” avec un montant “et prendre en charge”. Quand le touchez-vous ?",
      "options": {
        "after": "Une fois les espèces en main.",
        "before": "Avant que la personne paie, pour bloquer le prix.",
        "either": "Cela ne fait aucune différence."
      },
      "why": "Votre solde est débité de ce montant à l’instant où vous prenez le colis en charge. D’abord les espèces, puis le bouton."
    }
  }
};
