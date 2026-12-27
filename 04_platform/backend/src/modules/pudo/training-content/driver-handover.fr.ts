import type { TrainingWords } from '../training.types';

/** driver-handover, in Français: a translation of driver-handover.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "Prendre et remettre colis, sacs et chargements",
  "summary": "Ce qu’un point relais ou un hub vous remet passe par votre badge et est compté. Ce que vous remettez passe par le code du destinataire. Sachez quoi faire quand le compte est faux, qu’un sac est coupé, qu’un destinataire n’a pas de code, que des marchandises sont abîmées, ou quand il n’y a pas de réseau.",
  "pages": {
    "badge": {
      "title": "Votre badge n’est qu’à vous",
      "body": "Un point relais ou un hub vous remet colis et sacs grâce à votre badge : il le scanne, ou saisit le code placé dessous. Ce code change à chaque service, donc votre numéro de badge seul ne permet aucune remise. Tout ce qui est remis avec votre badge est inscrit à votre nom, quelle que soit la personne qui le porte.",
      "steps": [
        "Au comptoir, touchez “Afficher mon badge” et présentez-le vous-même.",
        "N’envoyez jamais une photo de votre badge, ni son code, à personne, pas même à un collègue.",
        "Ouvrez “Photo du badge” dans le menu et vérifiez que c’est bien vous. Si ce n’est pas vous : touchez tout de suite “Ce n’est pas moi”, puis “Oui, la retirer”."
      ],
      "remember": "Le comptoir vous compare à la photo à côté de votre badge, et ne remet rien à une autre personne."
    },
    "count": {
      "title": "Comptez avant de confirmer",
      "body": "Un hub qui vous charge des sacs envoie une liste de chargement, et un point relais qui vous remet des colis en vrac envoie une notification. Les deux arrivent dans vos notifications. Ce que vous confirmez dit que tout est avec vous, et une fois confirmé, cela reste confirmé.",
      "steps": [
        "Comptez ce qui est dans votre véhicule d’après la liste ou la notification.",
        "Liste d’un hub, tout est là : touchez “Confirmer : voici ce que j’ai pris”. Si ce n’est pas juste : dites-le au hub avant de partir, et ne confirmez pas.",
        "Colis en vrac, tout est là : touchez “Ils sont tous avec moi”.",
        "Il en manque : touchez “Certains ne sont pas avec moi”, cochez chacun de ceux qui ne sont pas avec vous, puis touchez “Envoyer ceux qui ne sont pas avec moi”. Le point relais est prévenu, et répond avec ce qu’il a trouvé."
      ],
      "remember": "Ne confirmez que ce qui est dans votre véhicule, et dites ce qui manque avant de partir."
    },
    "bags": {
      "title": "Sacs : lisez le scellé, signalez ce qui ne va pas",
      "body": "Un sac qu’un point relais ou un hub vous a chargé avec votre badge n’est reçu nulle part tant que vous n’avez pas lu son scellé et pris une photo. Votre lecture montre le sac tel que vous l’avez pris. Un sac coupé, ou pas comme il a été fermé, n’est jamais ouvert ni scotché : il est signalé là où il se trouve.",
      "steps": [
        "Sous “Mes chargements”, touchez le sac, puis “Lire son scellé”, lisez le numéro sur le scellé et photographiez le sac.",
        "Coupé ou pas en ordre : touchez “Il y a un problème avec ce sac”, photographiez-le tel qu’il est et envoyez le signalement. Le sac est retenu et l’exploitation de SeeBuyGet est prévenue.",
        "Son point relais était fermé à votre arrivée : touchez “Point relais fermé à votre arrivée ?”, choisissez jusqu’à trois points relais sous “Points relais proches avec de la place”, puis touchez “Demander aux acheteurs”.",
        "Aucun point relais proche n’a de place : gardez le sac avec vous et appelez l’exploitation."
      ],
      "remember": "Celui qui reçoit un sac relit son scellé avant de l’ouvrir : ce que vous avez constaté doit donc être enregistré avant que le sac quitte vos mains."
    },
    "pickup": {
      "title": "Prendre un chargement, et sur la route",
      "body": "À l’enlèvement, ce qui ne va déjà pas avec les marchandises est inscrit sur la lettre de voiture comme votre réserve : la lettre montre alors qu’elles étaient ainsi avant que vous les preniez. Tant que les marchandises ne sont pas dans votre véhicule, vous pouvez rendre un chargement. Sur la route, un chargement retenu par la police ou la douane se déclare tout de suite dans l’application.",
      "steps": [
        "Un sac déchiré ou un compte trop court : écrivez-le sous “Un défaut sur les marchandises remises ? (facultatif)” avant de toucher “Confirmer l’enlèvement”.",
        "Vous ne pouvez pas le prendre : ouvrez le chargement, touchez “Je ne peux pas prendre ce chargement” et dites pourquoi. Il retourne sur la bourse de fret, avec votre motif enregistré.",
        "Retenu : touchez “Retenu par la police ou la douane ?”, dites qui le retient, puis “Le déclarer — l’exploitation est prévenue”. L’exploitation, le chargeur et votre bureau du transporteur sont prévenus.",
        "Quand vous repartez, touchez “Libéré — nous repartons”."
      ],
      "remember": "Dites-le dans l’application au moment où cela arrive : une réserve à l’enlèvement, une restitution avec son motif, une retenue sur la route."
    },
    "door": {
      "title": "À la porte : le code, personne, refus",
      "body": "Un chargement que l’expéditeur a payé d’avance n’est remis que contre son code de livraison. Sans le code, ou sans que l’expéditeur dise qu’il est arrivé, il n’est pas livré et vous n’êtes pas payé pour lui. Quand vous ne pouvez pas livrer, les marchandises restent avec vous et l’expéditeur est prévenu dans son application. SeeBuyGet n’envoie jamais de SMS à un destinataire.",
      "steps": [
        "Demandez le code et saisissez-le sous “Code de livraison”. Quand l’application affiche un nom, vérifiez que c’est la personne en face de vous.",
        "Pas de code : touchez “Je n’ai pas pu livrer”, choisissez “Ils n’ont pas le code de livraison”, attendez un moment, puis réessayez.",
        "Personne sur place : touchez “Je n’ai pas pu livrer”, dites ce qui s’est passé, puis touchez “Enregistrer la tentative échouée”.",
        "Refusé : gardez les marchandises. Sous 48 heures, l’expéditeur dit où elles vont : retour, un autre endroit, ou abandon. Vous les transportez alors comme un nouveau chargement que l’expéditeur paie ; sans réponse, elles retournent là où elles ont été enlevées."
      ],
      "remember": "Remettez contre le code, et gardez ce que vous n’avez pas pu livrer jusqu’à ce que l’expéditeur dise où cela va."
    },
    "damage": {
      "title": "Le dommage est signalé, pas jugé",
      "body": "À la porte, personne ne décide de qui est la faute, et personne ne paie : ni vous, ni le destinataire, ni SeeBuyGet. Vous notez seulement ce que le destinataire a trouvé, avec une photo. Cela figure sur la lettre de voiture à côté du nom du destinataire, la livraison reste valable, et l’expéditeur est prévenu.",
      "steps": [
        "Comptez les colis avec le destinataire d’après la lettre de voiture.",
        "Cochez “Le destinataire a trouvé quelque chose qui ne correspond pas à la lettre de voiture”, écrivez seulement ce qui a été trouvé, et ajoutez une photo de ce qui est abîmé.",
        "Un problème signalé plus tard se trouve sous “Mes chargements”, dans “Problèmes signalés”. Répondez une seule fois : ce que vous avez vu à l’enlèvement et à la porte, avec votre propre photo si vous en avez une. Votre réponse est affichée à côté du signalement."
      ],
      "remember": "Écrivez ce qui a été trouvé, jamais qui est fautif, et ne remettez pas d’argent liquide."
    },
    "paid": {
      "title": "Un chargement que le chargeur vous paie directement",
      "body": "Certains chargements indiquent que le chargeur vous paie directement, au prix convenu. Pour ceux-là, SeeBuyGet ne vous paie rien : c’est le chargeur qui vous paie. Un message de paiement sur le téléphone de quelqu’un d’autre peut être falsifié.",
      "steps": [
        "Vérifiez sur votre propre téléphone que l’argent est arrivé.",
        "Une fois que le chargeur vous a payé, cochez “Le chargeur m’a payé …” au moment de remettre les marchandises.",
        "Pas payé à la porte : c’est vous qui décidez de remettre ou non. Plus tard, dites “J’ai été payé” ou “Pas encore payé” sous Gains."
      ],
      "remember": "Croyez votre propre téléphone, jamais l’écran du chargeur."
    },
    "signal": {
      "title": "Pas de réseau",
      "body": "Un point relais ou un hub ne vous remet rien sans réseau : votre badge doit être vérifié sur le moment. Vous pouvez quand même prendre un sac vous-même en scannant son code QR près du sac : il attend sur votre téléphone, pas encore confirmé, et part dès qu’il y a du réseau. Un numéro saisi avec son code de contrôle demande du réseau.",
      "steps": [
        "Activez la localisation de votre téléphone et tenez-vous près du sac.",
        "Scannez son code QR, lisez son scellé et photographiez le sac."
      ],
      "remember": "Prenez votre service là où il y a du réseau : le terminer, et une lecture de scellé, peuvent attendre sur votre téléphone."
    }
  },
  "scenes": {
    "badge": {
      "situation": "Un collègue d’un autre véhicule propose de retirer vos sacs dans un point relais de l’autre côté de la ville. Il vous demande de lui envoyer une photo de l’écran de votre badge.",
      "options": {
        "photo": {
          "say": "Envoyer la photo : le point relais peut la scanner depuis son téléphone.",
          "then": "Le point relais voit votre photo et votre nom à côté du badge, pas ceux de votre collègue, et ne devrait rien remettre. S’il le fait, les sacs sont à votre nom pendant que quelqu’un d’autre les porte."
        },
        "no": {
          "say": "Dire non, et les retirer vous-même.",
          "then": "Les sacs vont à la personne dont le badge est scanné, et l’enregistrement dit qui les a. Rien n’est à votre nom qui ne soit entre vos mains."
        },
        "code": {
          "say": "Lui envoyer plutôt le code sous votre badge, au lieu de la photo.",
          "then": "Le code fonctionne pendant tout le service. Ce qui est remis avec lui est à votre nom, porté par quelqu’un que le comptoir n’a jamais vérifié."
        }
      },
      "rule": "Votre badge n’est qu’à vous. Un comptoir ne remet qu’à la personne de la photo du badge, et ce qu’il remet est inscrit au nom de cette personne."
    },
    "loose": {
      "situation": "Un point relais vous a remis des colis en vrac. La notification dans vos notifications en liste sept. Dans votre véhicule, vous en comptez six.",
      "options": {
        "all": {
          "say": "Touchez “Ils sont tous avec moi”. Le point relais retrouvera le dernier.",
          "then": "Vous avez confirmé un colis qui n’est pas avec vous. S’il manque plus tard, votre propre réponse dit que vous l’aviez."
        },
        "ignore": {
          "say": "Laisser la notification. Ce n’est qu’un colis.",
          "then": "Le point relais n’est pas prévenu qu’il en manque un, donc personne ne le cherche alors qu’il est peut-être encore par terre dans le point relais."
        },
        "some": {
          "say": "Touchez “Certains ne sont pas avec moi”, cochez celui qui n’est pas avec vous, puis touchez “Envoyer ceux qui ne sont pas avec moi”.",
          "then": "Le point relais est prévenu duquel il s’agit et répond avec ce qu’il a trouvé. Votre réponse ne déplace aucun colis et ne fait payer personne."
        }
      },
      "rule": "Comptez avant de confirmer. Ne confirmez que ce qui est dans votre véhicule."
    },
    "cut": {
      "situation": "À un arrêt, vous voyez qu’un sac que vous transportez a été ouvert d’une coupure le long d’un côté.",
      "options": {
        "report": {
          "say": "Touchez “Il y a un problème avec ce sac”, photographiez-le tel qu’il est et envoyez le signalement.",
          "then": "Le sac est retenu là où il est et l’exploitation de SeeBuyGet est prévenue. Il ne change de mains avec personne tant que l’exploitation ne l’a pas examiné et libéré."
        },
        "tape": {
          "say": "Le fermer avec du ruban adhésif et le livrer comme d’habitude.",
          "then": "Celui qui le reçoit regarde le sac avant de l’ouvrir. Le ruban y est découvert, et le sac était en dernier lieu entre vos mains."
        },
        "check": {
          "say": "L’ouvrir pour voir ce qui manque, puis le signaler.",
          "then": "Une fois que vous l’avez ouvert, personne ne peut dire ce qui a été pris avant qu’il vous parvienne et ce qui l’a été après."
        }
      },
      "rule": "Un sac qui n’est pas comme il a été fermé est signalé avec une photographie et retenu. Ne l’ouvrez jamais."
    },
    "door": {
      "situation": "Vous livrez un chargement que l’expéditeur a payé d’avance. L’application demande le “Code de livraison”. La personne à la porte dit être le destinataire et montre une pièce d’identité, mais elle n’a pas le code.",
      "options": {
        "hand": {
          "say": "Le remettre : la pièce d’identité montre qui elle est.",
          "then": "Sans le code, ou sans que l’expéditeur dise qu’il est arrivé, il n’a pas été livré : le prix du transport est rendu à la personne qui l’a payé, et vous n’êtes pas payé pour le chargement."
        },
        "nocode": {
          "say": "Touchez “Je n’ai pas pu livrer”, choisissez “Ils n’ont pas le code de livraison” et attendez un moment.",
          "then": "Le code leur est renvoyé et l’expéditeur est invité à dire qu’il est arrivé. Réessayez ensuite, et remettez-le avec le code."
        },
        "later": {
          "say": "Leur laisser les marchandises, et saisir le code quand ils l’auront trouvé.",
          "then": "Les marchandises ne sont plus entre vos mains sans rien pour le prouver. Si le code ne vient jamais, il n’a pas été livré, et vous n’êtes pas payé."
        }
      },
      "rule": "Un chargement que l’expéditeur a payé d’avance est remis contre son code de livraison."
    },
    "damage": {
      "situation": "À la porte, le destinataire ouvre une caisse et trouve une pièce cassée. Il vous demande de la payer tout de suite.",
      "options": {
        "pay": {
          "say": "Lui donner un peu d’argent liquide pour que tout le monde puisse passer à autre chose.",
          "then": "SeeBuyGet ne juge pas la réclamation et ne la paie pas, et personne à la porte non plus. L’argent liquide que vous remettez n’est enregistré nulle part, et une réclamation peut encore être faite."
        },
        "judge": {
          "say": "Écrire sur la lettre de voiture que c’est l’emballage de l’expéditeur, pas votre faute.",
          "then": "La faute ne se décide pas à la porte, ni par vous ni par personne. La lettre de voiture garde ce qui a été trouvé, et vos mots de reproche sont conservés avec."
        },
        "note": {
          "say": "Cochez “Le destinataire a trouvé quelque chose qui ne correspond pas à la lettre de voiture”, écrivez seulement ce qu’il a trouvé, et ajoutez une photo.",
          "then": "Cela figure sur la lettre de voiture à côté du nom du destinataire, la livraison reste valable, et l’expéditeur est prévenu."
        }
      },
      "rule": "Le dommage est signalé, pas jugé. Écrivez ce qui a été trouvé, ajoutez une photo, et personne ne paie à la porte."
    },
    "signal": {
      "situation": "Il n’y a pas de réseau dans un point relais. Vous êtes venu chercher un sac fermé qui figure dans vos chargements. Le commerçant propose de scanner votre badge pour que vous puissiez partir.",
      "options": {
        "scan": {
          "say": "Avec la localisation de votre téléphone activée, tenez-vous près du sac, scannez son code QR, lisez son scellé et photographiez-le.",
          "then": "Le sac est conservé sur votre téléphone, pas encore confirmé, et part dès qu’il y a du réseau."
        },
        "badge": {
          "say": "Les laisser scanner votre badge : cela passera quand le réseau reviendra.",
          "then": "Un point relais ou un hub ne remet un sac à un chauffeur qu’avec du réseau : le badge est vérifié sur le moment. Rien n’est conservé sur leur téléphone."
        },
        "typed": {
          "say": "Saisir le numéro du sac et le code de contrôle sous son code QR.",
          "then": "Un numéro saisi avec son code de contrôle demande aussi du réseau. L’application le dit, et le sac reste au point relais."
        }
      },
      "rule": "Pas de réseau : prenez un sac vous-même en scannant son code QR près du sac. Un point relais ou un hub ne vous remet rien tant qu’il n’y a pas de réseau."
    }
  },
  "questions": {
    "badgecode": {
      "ask": "Que faut-il de votre part à un point relais ou à un hub pour vous remettre ses colis ?",
      "options": {
        "number": "Votre numéro de badge, lu à voix haute.",
        "badge": "Votre badge depuis “Afficher mon badge”, scanné ou son code saisi.",
        "plate": "La plaque d’immatriculation de votre véhicule et le nom avec lequel vous vous êtes inscrit."
      },
      "why": "Le code à la fin change à chaque service : votre numéro de badge seul ne permet aucune remise."
    },
    "photo": {
      "ask": "La photo du badge que montrent les comptoirs n’est pas vous. Que faites-vous ?",
      "options": {
        "wait": "En parler à votre bureau du transporteur en fin de mois.",
        "id": "Ne rien dire, et montrer plutôt votre pièce d’identité aux comptoirs.",
        "notme": "Toucher tout de suite “Ce n’est pas moi” sous la photo."
      },
      "why": "Les comptoirs cessent aussitôt de l’afficher, et SeeBuyGet l’examine. Un comptoir ne remet rien à quelqu’un qui n’est pas la personne de la photo."
    },
    "loadout": {
      "ask": "La liste de chargement d’un hub indique cinq sacs. Quatre sont dans votre véhicule. Que faites-vous ?",
      "options": {
        "say": "Le dire au hub avant de partir, et ne pas confirmer.",
        "confirm": "Confirmer, et envoyer plus tard dans la journée un message au hub à ce sujet.",
        "drive": "Partir : le hub suivant les comptera."
      },
      "why": "Une fois confirmé, cela reste confirmé. Une liste que vous confirmez dit que tout est avec vous."
    },
    "carried": {
      "ask": "Un hub vous a chargé un sac avec votre badge. Sous “Mes chargements”, il est écrit “Lire son scellé”. Pourquoi ?",
      "options": {
        "records": "C’est seulement pour vos propres dossiers.",
        "pay": "C’est ainsi que vous êtes payé pour transporter le sac.",
        "received": "Le sac n’est reçu nulle part tant que vous n’avez pas lu son scellé et pris une photo."
      },
      "why": "Votre lecture montre le sac tel que vous l’avez pris. Celui qui le reçoit relit le scellé avant de l’ouvrir."
    },
    "closed": {
      "ask": "Vous arrivez avec un sac et son point relais est fermé. Que faites-vous ?",
      "options": {
        "leave": "Laisser le sac à un voisin du point relais et prendre une photo comme preuve.",
        "find": "Toucher “Point relais fermé à votre arrivée ?”, choisir jusqu’à trois points relais proches, puis toucher “Demander aux acheteurs”.",
        "home": "Le garder jusqu’à la réouverture du point relais, sans le dire à personne."
      },
      "why": "Le point relais et l’exploitation sont prévenus qu’il était fermé, et les acheteurs choisissent parmi votre sélection. Quand aucun point relais proche n’a de place, gardez le sac et appelez l’exploitation."
    },
    "text": {
      "ask": "Personne n’est à la porte pour prendre un chargement. Que faites-vous ?",
      "options": {
        "sms": "Chercher le numéro de téléphone du destinataire et lui envoyer un SMS disant que vous êtes passé.",
        "leave": "Laisser les marchandises à la porte et prendre une photo.",
        "app": "Toucher “Je n’ai pas pu livrer”, dire ce qui s’est passé, puis toucher “Enregistrer la tentative échouée”."
      },
      "why": "Les marchandises restent avec vous et l’expéditeur est prévenu dans son application, pour qu’il puisse appeler le destinataire ou vous dire où les emporter. SeeBuyGet n’envoie jamais de SMS à un destinataire."
    },
    "refused": {
      "ask": "Le destinataire refuse les marchandises à la porte. Qu’en advient-il ?",
      "options": {
        "keep": "Vous les gardez jusqu’à ce que l’expéditeur dise où elles vont.",
        "leave": "Vous les laissez à la porte : refusées ou non, elles ont été apportées et le travail est fait.",
        "hub": "Vous les emportez au hub le plus proche."
      },
      "why": "L’expéditeur a 48 heures pour le dire : retour, un autre endroit, ou abandon. Vous les transportez alors comme un nouveau chargement que l’expéditeur paie. Sans réponse, elles retournent là où elles ont été enlevées."
    },
    "reservation": {
      "ask": "À l’enlèvement, un sac est déchiré. Que faites-vous ?",
      "options": {
        "later": "Le dire à la porte au moment de livrer.",
        "note": "L’écrire dans la case prévue pour tout défaut avant de toucher “Confirmer l’enlèvement”.",
        "fix": "Le fermer avec du ruban adhésif et ne rien dire ; ce n’est qu’une petite déchirure."
      },
      "why": "Cela figure sur la lettre de voiture comme votre réserve : la lettre montre alors que les marchandises étaient ainsi avant que vous les preniez en charge."
    },
    "held": {
      "ask": "La police vous arrête sur la route et retient un chargement. Que faites-vous dans l’application ?",
      "options": {
        "office": "Rien dans l’application : appeler votre bureau du transporteur, et le laisser prévenir le chargeur et SeeBuyGet s’il le souhaite.",
        "drive": "Marquer le chargement comme livré, puisqu’il n’est plus entre vos mains.",
        "say": "Toucher “Retenu par la police ou la douane ?”, dire qui le retient, puis “Le déclarer — l’exploitation est prévenue”."
      },
      "why": "L’exploitation, le chargeur et votre bureau du transporteur sont prévenus aussitôt. Quand vous repartez, touchez “Libéré — nous repartons”."
    },
    "nosignal": {
      "ask": "Laquelle de ces actions demande du réseau ?",
      "options": {
        "end": "Terminer votre service.",
        "start": "Prendre un service.",
        "seal": "Lire le scellé d’un sac qu’un hub vous a chargé."
      },
      "why": "Terminer un service et lire un scellé attendent sur votre téléphone et partent dès qu’il y a du réseau. Prendre un service et accepter une offre demandent une connexion."
    },
    "shipper": {
      "ask": "Un chargement indique “Le chargeur vous paie directement, au prix convenu ici.” Qui vous paie pour lui ?",
      "options": {
        "sbg": "SeeBuyGet, un jour après la livraison.",
        "receiver": "Le destinataire, en argent liquide à la porte.",
        "shipper": "Le chargeur, au prix convenu."
      },
      "why": "SeeBuyGet ne paie rien pour un tel chargement. Une fois qu’il vous a payé, cochez que vous avez été payé ; sinon, vous pouvez le dire plus tard sous Gains."
    },
    "payphone": {
      "ask": "Le chargeur vous montre un message de paiement sur son téléphone. Que faites-vous ?",
      "options": {
        "theirs": "Son écran suffit : cocher que vous avez été payé.",
        "own": "Vérifier sur votre propre téléphone que l’argent est arrivé.",
        "photo": "Photographier son écran comme preuve, et cocher que vous avez été payé."
      },
      "why": "Un message de paiement peut être falsifié. Votre propre téléphone montre si vous avez été payé."
    },
    "handback": {
      "ask": "Vous avez réservé un chargement. Avant l’enlèvement, votre véhicule a un problème. Que faites-vous ?",
      "options": {
        "handback": "Ouvrir le chargement, toucher “Je ne peux pas prendre ce chargement” et dire pourquoi.",
        "silent": "Ne pas y aller ; le chargement expire de lui-même après un moment.",
        "friend": "Donner le chargement à un autre chauffeur que vous connaissez, sans le dire à personne."
      },
      "why": "Tant que les marchandises ne sont pas dans le véhicule, un chargement peut être rendu. Il retourne sur la bourse de fret, et votre motif est enregistré."
    },
    "answer": {
      "ask": "Un problème est signalé sur un chargement que vous avez livré, sous “Mes chargements › Problèmes signalés”. Que faites-vous ?",
      "options": {
        "call": "Appeler la personne qui l’a signalé et convenir à deux de ce qui doit lui être remboursé.",
        "once": "Répondre une seule fois : ce que vous avez vu à l’enlèvement et à la porte, avec votre propre photo si vous en avez une.",
        "nothing": "Rien : l’équipe SeeBuyGet décide sans vous."
      },
      "why": "Votre réponse est affichée à côté du signalement. Le résultat est lu d’après ce qui a été enregistré, le même pour tout le monde."
    }
  }
};
