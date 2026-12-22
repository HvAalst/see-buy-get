import type { TrainingWords } from '../training.types';

/** fleet-manager, in Français: a translation of fleet-manager.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "Tenir le bureau du transporteur : chauffeurs, véhicules et documents",
  "summary": "Vos chauffeurs et vos véhicules travaillent selon les dates et les autocollants que vous enregistrez. N’enregistrez un document que d’après ce que vous lisez, gardez le travail en marche quand l’équipe interrompt le nouveau travail, mettez quelqu’un d’autre sur un départ avant qu’un chauffeur parte, laissez se reposer un chauffeur fatigué, et appelez avant de deviner.",
  "pages": {
    "papers": {
      "title": "Les dates des documents coupent et rétablissent le travail",
      "body": "L’assurance, le contrôle technique et le permis de conduire d’un chauffeur ont chacun une date d’échéance. Une fois qu’elle est passée, ce véhicule ou ce chauffeur ne prend plus rien de nouveau, dans aucun véhicule, et un service en cours à son nom est terminé, le chauffeur étant prévenu du motif. Un document sans date ne coupe rien, et rien ne le surveille pour vous non plus.",
      "steps": [
        "Sous Véhicules, enregistrez les dates d’un véhicule avec “Documents” sous lui, telles que vous les lisez sur le document.",
        "Un permis renouvelé envoyé depuis l’application Driver : sous Chauffeurs, touchez “Lire la carte”, et saisissez vous-même la date d’échéance que vous lisez sur la photo.",
        "Une date qui diffère de la leur est signalée avant d’être enregistrée. Vous ne pouvez pas l’accepter : “Non accepté”, avec un motif en une phrase que le chauffeur verra.",
        "La nouvelle date compte dès qu’elle est enregistrée."
      ],
      "remember": "La date est là pour remplacer la simple parole du chauffeur : ne saisissez que ce que vous avez lu vous-même."
    },
    "drivers": {
      "title": "Chauffeurs qui partent, et départs qu’ils assuraient",
      "body": "Un chauffeur qui transporte l’un de vos chargements, ou qui assure l’un de vos départs, ne peut pas être retiré tant que le chargement n’est pas livré ou rendu et que quelqu’un d’autre n’est pas sur le départ. Un chauffeur peut aussi partir de lui-même, depuis sa propre application, dès que rien de ce qui est à vous n’est entre ses mains. Un départ qui n’est pas encore parti ne le retient pas.",
      "steps": [
        "Un chauffeur vous annonce qu’il va partir : sous Départs, sur son départ, touchez “L’annuler”, dites qu’il n’y a pas de chauffeur, et mettez un autre chauffeur dessus. Toutes les réservations restent.",
        "Pour retirer un chauffeur : sous Chauffeurs, touchez “Retirer du transporteur” à côté de son nom, et choisissez pourquoi.",
        "Vos notifications vous préviennent quand un chauffeur part, avec ceux de vos départs qui n’ont plus de chauffeur."
      ],
      "remember": "Mettez quelqu’un d’autre sur les départs d’un chauffeur avant qu’il parte, pas après."
    },
    "codes": {
      "title": "Badges, photos de badge et autocollants de véhicule",
      "body": "Les comptoirs n’affichent une nouvelle photo de badge qu’une fois que SeeBuyGet l’a comparée à la pièce d’identité du chauffeur. Cinq mauvais codes essayés avec un badge lui donnent aussitôt un nouveau code, et vos notifications disent de qui il s’agit et où. L’autocollant d’un véhicule qui a lancé un service que vous n’attendiez pas a peut-être été photographié.",
      "steps": [
        "Envoyez une photo de badge avec “Photo du badge” sous le chauffeur, dans Chauffeurs. Tant qu’elle n’est pas comparée, les comptoirs affichent la photo d’avant.",
        "Vos notifications vous signalent de mauvais codes, ou un service lancé par un autocollant que vous n’attendiez pas : appelez d’abord le chauffeur.",
        "Toujours pas attendu : sous le véhicule, touchez “QR”, puis “Faire un nouvel autocollant”, et collez le nouveau sur l’ancien. L’ancien cesse de fonctionner aussitôt.",
        "“Vendu ou mis au rebut” ne sert que pour un véhicule que vous n’avez plus, et jamais pendant qu’un service est en cours dessus."
      ],
      "remember": "Un code ou un démarrage que vous n’attendiez pas : appelez le chauffeur avant de rien changer."
    },
    "shifts": {
      "title": "Services, la limite de 13 heures et le repos",
      "body": "Vous choisissez le véhicule d’un chauffeur sous Services, et il en est prévenu ; le chauffeur prend lui-même son service, avec son propre code PIN. Après 13 heures de service, un chauffeur ne prend plus rien de nouveau, et la Répartition ne lui affecte plus rien. Après une journée de travail de quatre heures ou plus, le service suivant attend 9 heures de repos.",
      "steps": [
        "Un chauffeur qui dépasse la limite est signalé sur l’écran Fleet et sous Services, et vos notifications vous le disent.",
        "Demandez-lui de livrer ce qu’il a à bord, de terminer son service et de se reposer.",
        "Affectez un nouveau chargement à un autre chauffeur en service, depuis la Répartition."
      ],
      "remember": "Un nouveau service pris trop tôt est refusé : donnez donc le travail à quelqu’un d’autre et laissez se reposer le chauffeur fatigué."
    },
    "dispatch": {
      "title": "La Répartition, et les commandes pour vos partenaires",
      "body": "Depuis la Répartition, vous affectez un chargement à un chauffeur en service, en voyant la bourse de fret comme ce chauffeur la verrait : vous ne pouvez jamais lui affecter ce qu’il n’aurait pas pu réserver. Un chargement publié avec un prix à convenir ne peut pas être affecté à un chauffeur ; le chauffeur peut envoyer un prix au chargeur depuis son propre tableau.",
      "steps": [
        "Sous Répartition, ou “Trouver un chargement” à côté d’un chauffeur : choisissez le chauffeur, lisez la bourse de fret pour lui, et touchez “Affecter à …”.",
        "Une commande que vos propres camions ne peuvent pas prendre : ouvrez-la et touchez “La proposer à vos partenaires”. Tous vos partenaires sont sollicités en même temps, et le premier qui la prend la transporte.",
        "Ce qu’aucun partenaire ne prend : “La mettre sur la bourse ouverte”."
      ],
      "remember": "Vous restez le transporteur auprès de qui votre chargeur a commandé, quel que soit celui qui transporte les marchandises."
    },
    "money": {
      "title": "Argent : comptabilisé, versé, et partenaires",
      "body": "Sous Gains, “Comptabilisé comme vous étant dû” signifie que le réseau a noté ce qu’il vous doit. “Versé” signifie qu’un circuit de paiement a confirmé que l’argent est parti. Le prix entre vous et un partenaire, ou un transporteur de la bourse ouverte, est à vous de le convenir et de le payer : SeeBuyGet ne s’en occupe pas.",
      "steps": [
        "Sur l’écran Fleet, ouvrez la carte “Gains”.",
        "Lisez “Où est l’argent” : comptabilisé, en route, et versé."
      ],
      "remember": "Comptabilisé et versé ne sont pas la même chose : seul versé signifie que l’argent est parti."
    },
    "still": {
      "title": "Un véhicule à l’arrêt, ou un téléphone devenu silencieux",
      "body": "La carte “À l’arrêt ou silencieux” sur l’écran Fleet liste les véhicules en service qui restent à l’arrêt là où ils n’ont aucune raison de le faire, ou dont le téléphone n’a rien signalé depuis plus longtemps que le délai que vous avez fixé. Un téléphone éteint ou sans réseau ne signale rien non plus : le silence n’est donc pas la preuve qu’il y a un problème.",
      "steps": [
        "Appelez le chauffeur.",
        "Dites comment cela s’est passé : “Tout va bien”, “Pas de réponse” ou “Quelque chose ne va pas”, avec ce qui ne va pas.",
        "Pour fixer après combien de minutes vous êtes prévenu, touchez “Modifier”."
      ],
      "remember": "Un cas se termine de lui-même quand le téléphone se manifeste de nouveau, mais seul votre appel vous apprend tôt que quelque chose ne va pas."
    },
    "stopped": {
      "title": "Quand l’équipe SeeBuyGet interrompt votre transporteur",
      "body": "L’équipe peut empêcher votre transporteur de prendre du nouveau travail : nouveaux départs, nouvelles commandes et nouveaux chargements. Ce qui est en cours est mené à terme : les services continuent, les chargements à bord sont livrés, les départs déjà vendus partent avec ce qui a été réservé. Vous lisez les mots de l’équipe dans les notifications et sur l’écran d’accueil, mais pas qui a interrompu.",
      "steps": [
        "Dites à vos chauffeurs de garder leur téléphone allumé, de livrer ce qu’ils transportent, et de retirer tout chargement ou sac qu’ils avaient déjà réservé.",
        "Pour répondre à l’équipe, écrivez à SeeBuyGet depuis l’aide.",
        "Les commandes de partenaires reprises pendant l’interruption ne reviennent pas d’elles-mêmes : le transporteur qui les avait proposées peut les proposer de nouveau."
      ],
      "remember": "Continuez à livrer : seul ce qui est nouveau attend que l’équipe laisse de nouveau travailler votre transporteur."
    }
  },
  "scenes": {
    "licence": {
      "situation": "Le permis de conduire d’un chauffeur a expiré hier. Il dit que la carte renouvelée est chez lui, et vous demande de saisir une date dans un an pour qu’il puisse travailler aujourd’hui.",
      "options": {
        "type": {
          "say": "Saisir la date qu’il vous donne, pour qu’il puisse conduire aujourd’hui.",
          "then": "La date est l’interrupteur : une fois enregistrée, il est de nouveau sur la route avec une carte que personne n’a lue. La date est là pour remplacer la simple parole du chauffeur, pas pour la répéter."
        },
        "read": {
          "say": "Lui demander d’envoyer une photo de la carte renouvelée depuis l’application Driver, et enregistrer la date que vous y lisez.",
          "then": "Elle arrive sous Chauffeurs avec “Lire la carte”. Vous saisissez la date que vous lisez vous-même, et il reprend du nouveau travail dès qu’elle est enregistrée."
        },
        "vehicle": {
          "say": "Le mettre sur un autre véhicule pour aujourd’hui.",
          "then": "Le document qui a expiré est le permis du chauffeur, pas celui du véhicule. Dans n’importe quel véhicule, rien de nouveau ne lui est proposé, et chaque nouveau chargement est refusé."
        }
      },
      "rule": "N’enregistrez la date d’un document que d’après le document que vous avez lu vous-même."
    },
    "stopped": {
      "situation": "L’équipe SeeBuyGet a empêché votre transporteur de prendre du nouveau travail. Un chauffeur appelle : il transporte deux chargements, et demande s’il doit les ramener à votre dépôt.",
      "options": {
        "return": {
          "say": "Tout ramener au dépôt jusqu’à ce que l’équipe laisse de nouveau travailler le transporteur.",
          "then": "Les marchandises restent immobiles à votre dépôt pendant que leurs expéditeurs et leurs destinataires attendent. Une interruption ne refuse que le nouveau travail : ce qui est en cours, c’est à vous de le terminer."
        },
        "hide": {
          "say": "Dire à chaque chauffeur d’éteindre son téléphone jusqu’à la fin.",
          "then": "Les services continuent pendant l’interruption du transporteur. Téléphones éteints, les chargements à bord restent immobiles et personne ne peut joindre les chauffeurs."
        },
        "deliver": {
          "say": "Livrer ce qu’ils transportent, et retirer tout chargement ou sac qu’ils avaient déjà réservé.",
          "then": "Ce qui est en cours est mené à terme. Rien de nouveau n’est pris tant que l’équipe ne laisse pas de nouveau travailler le transporteur. Pour répondre à l’équipe, écrivez à SeeBuyGet depuis l’aide."
        }
      },
      "rule": "Une interruption ne refuse que le nouveau travail. Ce que votre transporteur transporte déjà ou a déjà réservé est mené à terme comme d’habitude."
    },
    "leave": {
      "situation": "Un chauffeur vous annonce qu’il quittera votre transporteur vendredi. Il assure l’un de vos départs, qui part lundi prochain.",
      "options": {
        "replace": {
          "say": "Mettre dès maintenant un autre chauffeur sur le départ, sous “Annuler ce départ”, pour que toutes les réservations restent.",
          "then": "Le départ part avec ses réservations et un chauffeur. Quand le chauffeur s’en va, rien de ce qui est à vous n’attend après lui."
        },
        "hold": {
          "say": "Lui dire qu’il ne peut pas partir tant qu’il est sur votre départ.",
          "then": "Un départ qui n’est pas encore parti ne le retient pas. Il part depuis sa propre application, sans l’autorisation de personne, et il est retiré du départ."
        },
        "wait": {
          "say": "Attendre la notification quand il part, et s’occuper alors du départ.",
          "then": "La notification vous signale le départ qui n’a plus de chauffeur, peut-être au moment où il va partir, et les chargeurs qui ont réservé de la place attendent."
        }
      },
      "rule": "Un chauffeur peut partir dès que rien de ce qui est à vous n’est entre ses mains. Mettez quelqu’un d’autre sur ses départs avant qu’il parte."
    },
    "dispatch": {
      "situation": "Un chauffeur est en service depuis plus de 13 heures et a livré tout ce qu’il avait à bord. Un chargement arrive près de lui, et le chargeur est pressé.",
      "options": {
        "put": {
          "say": "Lui affecter le chargement depuis la Répartition : c’est le plus proche.",
          "then": "La Répartition n’affecte pas de chargement à un chauffeur qui dépasse la limite. Le chargement attend toujours, et le chargeur aussi."
        },
        "start": {
          "say": "Lui demander de terminer son service et d’en prendre un nouveau tout de suite.",
          "then": "Après une journée de travail de quatre heures ou plus, le service suivant attend 9 heures de repos. Le démarrage est refusé, et indique combien de temps il doit attendre."
        },
        "rest": {
          "say": "Lui demander de terminer son service et de se reposer. Affecter le chargement à un autre chauffeur en service, depuis la Répartition.",
          "then": "Le chargement va à un chauffeur qui peut le prendre. Le chauffeur fatigué peut reprendre 9 heures après la fin de son service."
        }
      },
      "rule": "Passé la limite de service, un chauffeur ne prend plus rien de nouveau. Terminez le service et laissez-le se reposer."
    },
    "sticker": {
      "situation": "Vos notifications disent que l’un de vos chauffeurs a pris son service dans un véhicule grâce à son autocollant, alors que le véhicule n’était pas sur sa liste. Vous ne vous y attendiez pas.",
      "options": {
        "nothing": {
          "say": "Ne rien faire : l’autocollant a fonctionné, donc tout va bien.",
          "then": "L’autocollant a peut-être été photographié. Quiconque détient la photo peut de nouveau prendre un service dans ce véhicule."
        },
        "renew": {
          "say": "Appeler le chauffeur. Si ce n’est toujours pas attendu, touchez “Faire un nouvel autocollant” sous “QR” et collez le nouveau sur l’ancien.",
          "then": "L’ancien autocollant cesse de fonctionner aussitôt, et le véhicule disparaît de la liste d’un chauffeur qui y était arrivé par son seul autocollant."
        },
        "scrap": {
          "say": "Toucher “Vendu ou mis au rebut”, pour que personne ne puisse utiliser le véhicule.",
          "then": "Un véhicule ne peut pas être retiré pendant qu’un service est en cours dessus, et le véhicule n’avait pas été vendu. L’ancien autocollant fonctionne toujours."
        }
      },
      "rule": "Un démarrage que vous n’attendiez pas : appelez d’abord. Toujours pas attendu, faites un nouvel autocollant."
    },
    "still": {
      "situation": "“À l’arrêt ou silencieux” liste l’un de vos véhicules en service. Son téléphone n’a rien signalé depuis plus longtemps que le délai que vous avez fixé.",
      "options": {
        "call": {
          "say": "Appeler le chauffeur, puis dire comment cela s’est passé : “Tout va bien”, “Pas de réponse” ou “Quelque chose ne va pas”.",
          "then": "Vous savez ce qui s’est passé, et le cas le dit. Si quelque chose ne va pas, vous l’apprenez tôt."
        },
        "assume": {
          "say": "Déclarer tout de suite le véhicule volé.",
          "then": "Un téléphone sans réseau ou à la batterie vide ne signale rien non plus. Le silence est une raison d’appeler, pas la preuve qu’il y a un problème."
        },
        "ignore": {
          "say": "Attendre : le cas se termine de lui-même.",
          "then": "Il se termine quand le téléphone se manifeste de nouveau. Si quelque chose ne va pas, personne n’a appelé le chauffeur entre-temps."
        }
      },
      "rule": "Un véhicule à l’arrêt ou silencieux est une raison d’appeler le chauffeur, pas de deviner."
    }
  },
  "questions": {
    "nodate": {
      "ask": "L’assurance d’un véhicule n’a aucune date d’échéance enregistrée. Qu’est-ce que cela signifie ?",
      "options": {
        "off": "Le véhicule est retiré de la route jusqu’à l’enregistrement d’une date.",
        "staff": "L’équipe SeeBuyGet la surveille pour vous, et vous prévient un mois avant qu’elle expire.",
        "nothing": "Rien ne se coupe, et rien ne la surveille pour vous non plus."
      },
      "why": "Seule une date enregistrée est surveillée. Sans date, la carte Documents la compte parmi les documents sans aucune date."
    },
    "lapse": {
      "ask": "Le contrôle technique d’un véhicule expire pendant qu’un chauffeur est en service dedans. Que se passe-t-il ?",
      "options": {
        "goes": "Le service continue jusqu’à ce que le chauffeur le termine, et le véhicule est retiré de la route ensuite.",
        "ended": "Le service est terminé, et le chauffeur est prévenu du motif.",
        "warn": "Le chauffeur est averti et peut finir la semaine."
      },
      "why": "Le réseau vérifie chaque transporteur toutes les six heures. Votre adresse de contact reçoit par e-mail ce qui est retiré de la route et ce qui expire bientôt."
    },
    "card": {
      "ask": "Un chauffeur a envoyé une photo de son permis renouvelé. La date que vous y lisez n’est pas celle qu’il a saisie. Que faites-vous ?",
      "options": {
        "yours": "Saisir la date que vous lisez vous-même.",
        "theirs": "Enregistrer la date qu’il a saisie : c’est sa carte.",
        "silent": "Choisir “Non accepté”, sans lui donner de motif."
      },
      "why": "Une date qui diffère de la leur est signalée avant d’être enregistrée. “Non accepté” demande un motif, en une phrase que le chauffeur verra."
    },
    "stopnew": {
      "ask": "L’équipe SeeBuyGet a interrompu votre transporteur. Qu’est-ce qui est refusé ?",
      "options": {
        "all": "Tout le travail, y compris les chargements déjà à bord.",
        "new": "Le nouveau travail : nouveaux départs, nouvelles commandes et nouveaux chargements.",
        "nothing": "Rien n’est refusé : la notification ne fait que le dire, et le transporteur travaille comme avant."
      },
      "why": "Les chargements à bord sont livrés, les départs déjà vendus partent avec ce qui a été réservé, et les commandes déjà passées restent à vous de livrer."
    },
    "who": {
      "ask": "Votre transporteur est interrompu. Pouvez-vous voir quel membre de l’équipe SeeBuyGet l’a interrompu ?",
      "options": {
        "bell": "Oui : les notifications le nomment.",
        "yes": "Oui, sur l’écran d’accueil à côté du motif, avec le jour de l’interruption.",
        "no": "Non : vous lisez ses mots, pas son nom."
      },
      "why": "Qui a interrompu est conservé là où seule l’équipe SeeBuyGet le lit. Pour répondre, écrivez à SeeBuyGet depuis l’aide."
    },
    "orders": {
      "ask": "Des commandes qu’un partenaire vous avait proposées ont été reprises pendant l’interruption de votre transporteur. Que deviennent-elles quand vous pouvez retravailler ?",
      "options": {
        "gone": "Elles ne reviennent pas d’elles-mêmes.",
        "back": "Elles reviennent à vous d’elles-mêmes, dans l’ordre où elles ont d’abord été proposées.",
        "kept": "Elles vous ont attendu tout ce temps."
      },
      "why": "Le transporteur qui les avait proposées peut les proposer de nouveau."
    },
    "shift": {
      "ask": "Qui prend le service d’un chauffeur ?",
      "options": {
        "office": "Le bureau, depuis Services, une fois le véhicule choisi.",
        "driver": "Le chauffeur, avec son propre code PIN.",
        "either": "L’un ou l’autre : le premier qui s’en charge."
      },
      "why": "Vous choisissez son véhicule sous Services et il en est prévenu. Personne ne prend un service à la place de quelqu’un d’autre."
    },
    "takeoff": {
      "ask": "Vous voulez retirer un chauffeur de votre transporteur. Il transporte l’un de vos chargements. Quand pouvez-vous le faire ?",
      "options": {
        "now": "Tout de suite : le chargement part avec lui.",
        "after": "Une fois le chargement livré ou rendu.",
        "office": "Tout de suite : le chargement revient de lui-même au bureau, et vous le donnez à un autre chauffeur."
      },
      "why": "Un chauffeur qui transporte l’un de vos chargements, ou qui assure l’un de vos départs, n’est retiré qu’une fois le chargement livré ou rendu et quelqu’un d’autre sur le départ."
    },
    "badgephoto": {
      "ask": "Vous avez envoyé une nouvelle photo de badge pour un chauffeur. Quand les comptoirs l’affichent-ils ?",
      "options": {
        "sent": "Dès que vous l’envoyez.",
        "driver": "Une fois que le chauffeur l’approuve dans sa propre application.",
        "checked": "Une fois que SeeBuyGet l’a comparée à la pièce d’identité du chauffeur."
      },
      "why": "D’ici là, les comptoirs affichent la photo d’avant, ou aucune. Une photo que personne n’a comparée pourrait être le visage de n’importe qui."
    },
    "wrongcodes": {
      "ask": "Vos notifications disent que cinq mauvais codes ont été essayés avec le badge de l’un de vos chauffeurs. Que faites-vous ?",
      "options": {
        "call": "Si vous ne vous y attendiez pas, appeler le chauffeur.",
        "new": "Lui faire un nouveau badge sous Chauffeurs, et l’imprimer pour qu’il le porte.",
        "stop": "Le retirer du transporteur."
      },
      "why": "Le badge a déjà un nouveau code : la notification dit de qui il s’agit, et où le cinquième a été saisi. Le chauffeur rouvre “Afficher mon badge”."
    },
    "partner": {
      "ask": "Vous proposez une commande à vos partenaires. Qui la transporte ?",
      "options": {
        "cheapest": "Le partenaire qui demande le prix le plus bas.",
        "first": "Le premier partenaire qui la prend.",
        "you": "Le partenaire que vous choisissez parmi ceux qui ont répondu."
      },
      "why": "Tous vos partenaires sont sollicités en même temps ; le premier qui prend une commande la transporte. Vous restez le transporteur auprès de qui votre chargeur a commandé."
    },
    "price": {
      "ask": "Qui s’occupe de l’argent entre votre transporteur et un partenaire qui transporte l’une de vos commandes ?",
      "options": {
        "sbg": "SeeBuyGet, sur ce que le chargeur a payé.",
        "shipper": "Le chargeur paie directement le partenaire.",
        "you": "Vous et le partenaire, entre vous."
      },
      "why": "Le prix entre vous et un partenaire, ou un transporteur de la bourse de fret, est à vous de le convenir et de le payer. SeeBuyGet ne s’en occupe pas."
    },
    "assign": {
      "ask": "Un chargement est publié pour que l’expéditeur convienne d’un prix. Pouvez-vous l’affecter à un chauffeur depuis la Répartition ?",
      "options": {
        "yes": "Oui, au prix que le chargement affiche sur la bourse de fret.",
        "no": "Non : le chauffeur peut envoyer un prix au chargeur depuis son propre tableau.",
        "office": "Oui, à un prix que le bureau saisit."
      },
      "why": "Le bureau ne peut jamais affecter à un chauffeur ce que le chauffeur n’aurait pas pu réserver. Un chargement dont le prix est à convenir reçoit une réponse avec un prix."
    },
    "booked": {
      "ask": "Sous Gains, quelle est la différence entre “comptabilisé” et “versé” ?",
      "options": {
        "same": "Il n’y en a pas : ce sont deux mots pour l’argent qui vous est parvenu.",
        "bank": "Comptabilisé signifie que c’est déjà sur votre compte bancaire.",
        "differ": "Comptabilisé est noté comme dû ; versé signifie que l’argent est parti."
      },
      "why": "Comptabilisé signifie que le réseau a noté ce qu’il vous doit. Versé signifie qu’un circuit de paiement a confirmé que l’argent est parti."
    }
  }
};
