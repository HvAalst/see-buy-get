import type { TrainingWords } from '../training.types';

/** hub-receive, in Français: a translation of hub-receive.en.ts, key for key (2026-12-22). Generated from translations/fr. */
export const fr: TrainingWords = {
  "title": "Recevoir et envoyer des sacs sur le plateau",
  "summary": "Un sac arrive sur son scellé et un sac part avec un chauffeur. Lisez le scellé avant d’ouvrir quoi que ce soit, retenez ce qui n’est pas tel qu’il a été fermé, ne remettez un sac qu’à la personne dont c’est le badge, et sachez ce qui attend la douane, un chauffeur ou le signal.",
  "pages": {
    "seal": {
      "title": "Un sac arrive : lisez d’abord son scellé",
      "body": "Avant d’ouvrir un sac, lisez le numéro sur son scellé. L’application ne vous montre jamais ce numéro : c’est votre lecture qui compte. Un mauvais numéro est refusé, et l’écran compte les mauvaises lectures. Au troisième mauvais numéro de suite, le sac est retenu et l’exploitation de SeeBuyGet est prévenue.",
      "steps": [
        "Touchez “Déposer un sac”, scannez ou saisissez le code du sac, puis touchez “Examiner ce sac”.",
        "Lisez le numéro sur le scellé lui-même, et photographiez le sac tel qu’il est arrivé, son scellé bien visible.",
        "Refusé ? Relisez-le, lentement. Toujours pas le même : touchez “Toujours pas le même ? Signalez-le”, et n’ouvrez pas le sac.",
        "Le sac est “Tel qu’il a été fermé” : touchez “Vider ce sac”."
      ],
      "remember": "Lisez le scellé avant d’ouvrir le sac, et n’essayez jamais des numéros pour voir lequel est accepté."
    },
    "held": {
      "title": "Pas tel qu’il a été fermé : retenez-le et signalez-le",
      "body": "Personne n’ouvre un sac coupé, ouvert ou dont le scellé est brisé, et personne ne trie un colis dont l’emballage est coupé. Chacun est photographié tel qu’il est et retenu, et l’exploitation de SeeBuyGet est prévenue aussitôt. Seule l’exploitation de SeeBuyGet peut libérer ce qui est retenu : ni vous, ni le propriétaire du hub.",
      "steps": [
        "Un sac : touchez “Coupé, ouvert ou scellé brisé”, photographiez-le avant d’y toucher, et signalez-le.",
        "Un colis, pendant le tri : touchez “Emballage coupé ou ouvert ? Signalez-le”, photographiez-le tel qu’il est, et touchez “Signalez-le — retenir le colis”.",
        "Gardez-le fermé et mettez-le à part. Il ne va dans aucun sac, dans aucun bus et à personne tant que l’exploitation ne l’a pas libéré."
      ],
      "remember": "Ce que vous ouvrez, scotchez ou triez ne se distingue plus de ce que vous avez trouvé : signalez donc d’abord, et ne touchez à rien."
    },
    "through": {
      "title": "Sacs pour plus loin, sacs de l’étranger et emballages vides",
      "body": "Un sac entier pour un hub plus loin est reçu sur son scellé et transmis sans être ouvert. Un sac d’un autre pays est pris en charge nominativement, par une des personnes du hub connectée sous son propre nom. La connexion du hub lui-même est refusée pour cela.",
      "steps": [
        "Chaque personne sur le plateau se connecte avec “Je travaille sur le plateau ici”.",
        "Un sac d’un autre pays : dans “Déposer un sac”, scannez le badge sur le téléphone du chauffeur sous “Le badge du chauffeur”, puis lisez son scellé comme pour tout sac.",
        "Les palettes, cages ou sacs postaux d’une boutique en ligne sous “Arrivées” : une fois déchargés, comptez-les à votre porte pour la personne qui les a apportés, et touchez “Recomptés”."
      ],
      "remember": "Un sac pour plus loin reste fermé, un sac de l’étranger est pris en charge sous votre propre nom, et les emballages vides repartent avec la personne qui les a apportés."
    },
    "sort": {
      "title": "Trier des colis, et en peser un",
      "body": "L’écran indique où va chaque colis : un sac, ou l’étagère de votre comptoir. Une mention “Pas prévu ici” ne vous demande rien de plus : les colis sont prévus pour la suite à partir d’ici, et l’exploitation peut le voir. Sur une balance qui compte, un poids différent de celui de l’expéditeur est conservé avec le colis, et l’expéditeur est prévenu.",
      "steps": [
        "Après avoir vidé un sac, touchez “Commencer le tri”, ou ouvrez “Trier les colis”.",
        "Scannez l’autocollant de chaque colis, et placez-le où l’écran l’indique.",
        "Pour en peser un : touchez “Peser un colis”, scannez-le, indiquez son poids en kg, et touchez “Le peser”."
      ],
      "remember": "Triez comme l’écran l’indique ; un poids que vous constatez est conservé et l’expéditeur est prévenu, mais le colis n’est pas retarifé et ne s’arrête pas."
    },
    "customs": {
      "title": "Les colis de l’étranger attendent la douane",
      "body": "Un colis qui arrive de l’étranger va sur l’étagère de la douane, sous “En attente de la douane”. Il n’est pas trié tant que la douane ne l’a pas libéré. Vous indiquez exactement ce que la douane a décidé, tel qu’il est écrit sur son avis.",
      "steps": [
        "À son arrivée, touchez “Reçu du transporteur” à côté de lui, et placez-le sur l’étagère de la douane.",
        "La douane le libère : touchez “Libéré par la douane”. Il est alors trié comme tout colis.",
        "La douane le retient : touchez “Retenu par la douane”, indiquez “Ce que la douane demande de payer” et “La référence de la douane, comme sur son avis”, puis touchez “Enregistrer la retenue”.",
        "Une fois payé : touchez “Payé : libéré par la douane”."
      ],
      "remember": "Un colis que la douane retient reste sur l’étagère jusqu’à ce que ce que la douane demande soit payé."
    },
    "door": {
      "title": "Un colis mis de côté pour une porte",
      "body": "Certains colis vont à une porte sous forme de chargement. L’écran Trier les montre sous “Vers une porte : mis de côté pour son chauffeur”, avec le code du chargement. Connaître le code du chargement ne suffit pas : le colis ne va qu’au chauffeur qui a pris ce chargement, et la carte n’affiche aucun bouton tant qu’aucun chauffeur ne l’a pris.",
      "steps": [
        "Gardez le colis de côté, hors de tout sac.",
        "Quand la carte dit qu’un chauffeur a pris le chargement, scannez le badge de ce chauffeur sous “Le badge du chauffeur”.",
        "Touchez “Le remettre”."
      ],
      "remember": "Tant qu’aucun chauffeur n’a pris le chargement, le colis reste chez vous."
    },
    "load": {
      "title": "Charger un sac chez un chauffeur : vérifiez la personne",
      "body": "Un badge qui se scanne ne suffit pas. Dessous, l’écran affiche une photo, un nom et une plaque : ne chargez que pour la personne de la photo, jamais pour un de ses collègues, quoi qu’on ait dit au téléphone. Sans photo, sa carte d’identité ou son passeport montre qui elle est.",
      "steps": [
        "Dans “Charger un sac pour la suite”, touchez le sac, puis scannez le badge sur le téléphone du chauffeur sous “Badge du chauffeur”.",
        "Comparez la photo avec la personne en face de vous. Ce n’est pas elle : ne chargez rien.",
        "Pas de photo : comparez le visage et le nom sur sa carte d’identité ou son passeport, saisissez son numéro et touchez “Vérifier le numéro”. On vous dit seulement si c’est bien le numéro que SeeBuyGet a.",
        "Un sac qui indique qu’il attend de la place au hub où il va reste sur votre plateau : il est proposé aux chauffeurs de lui-même, et vos notifications vous le disent."
      ],
      "remember": "Pas la personne de la photo, ou un doute : ne remettez rien."
    },
    "signal": {
      "title": "Pas de signal sur le plateau",
      "body": "L’application Hub garde une table de tri sur le téléphone. Sans signal, vous continuez à trier des colis et à recevoir des sacs à partir d’elle, et ce que vous avez fait est vérifié au retour du signal. Charger un sac chez un chauffeur est différent : le badge est vérifié sur le moment, donc il n’est jamais conservé sur le téléphone ni fait sur papier.",
      "steps": [
        "Ouvrez l’application Hub avec du signal au moins une fois par jour, pour que sa table soit à jour.",
        "Triez et recevez comme un jour ordinaire.",
        "Au retour du signal, faites les “Déplacements à faire” et touchez “Terminé”.",
        "Chargez ensuite les sacs en attente avec “Charger un sac pour la suite”."
      ],
      "remember": "Sans signal, continuez à trier, et faites attendre le chauffeur jusqu’au signal avant qu’un sac ne parte."
    },
    "wall": {
      "title": "Un écran au mur",
      "body": "Un téléviseur ou un ordinateur au mur peut montrer le plateau à tout le monde : les travées, les sacs et les prochaines heures limites. Personne ne s’y connecte avec un compte, et rien ne peut s’y faire. Le propriétaire du hub ou un superviseur le connecte avec le téléphone.",
      "steps": [
        "Sur l’écran, ouvrez le navigateur internet et allez à seebuyget.com/tv. Un code carré s’affiche.",
        "Dans “Paramètres du hub”, sous “Écrans muraux”, touchez “Connecter un écran” et scannez le code. Vérifiez que l’écran affiche le même code, donnez-lui son nom et touchez “Connecter cet écran”.",
        "Enregistrez la page comme favori sur l’écran : dès lors, le tableau s’ouvre d’une seule pression."
      ],
      "remember": "Ne connectez qu’un écran devant lequel vous vous trouvez, jamais un code que quelqu’un vous a envoyé."
    }
  },
  "scenes": {
    "seal": {
      "situation": "Dans “Déposer un sac”, vous saisissez le numéro lu sur le scellé d’un sac. L’application dit que ce n’est pas le numéro avec lequel le sac a été fermé.",
      "options": {
        "guess": {
          "say": "Saisir d’autres numéros proches jusqu’à ce que l’un soit accepté.",
          "then": "Chaque mauvais numéro est compté, et l’écran dit combien jusqu’ici. Au troisième mauvais numéro de suite, le sac est retenu et l’exploitation de SeeBuyGet est prévenue."
        },
        "again": {
          "say": "Le relire, lentement, sur le scellé lui-même. Toujours pas le même : touchez “Toujours pas le même ? Signalez-le”, et n’ouvrez pas le sac.",
          "then": "Une erreur de lecture se corrige aussitôt. Un scellé qui porte vraiment un autre numéro est signalé avec une photo, le sac est retenu, et l’exploitation de SeeBuyGet est prévenue."
        },
        "open": {
          "say": "Ouvrir le sac et compter les colis. S’ils sont tous là, le scellé n’a pas d’importance.",
          "then": "Une fois ouvert, personne ne peut plus savoir ce qu’il contenait quand il a été fermé. Ce qui manquera plus tard sera à la charge de votre hub."
        }
      },
      "rule": "Lisez le scellé avant d’ouvrir un sac. Un numéro qui n’est pas celui avec lequel il a été fermé se relit, puis se signale, et le sac n’est jamais ouvert."
    },
    "cut": {
      "situation": "Un sac apporté par le bus a sa fermeture éclair coupée. Le scellé est toujours dessus.",
      "options": {
        "report": {
          "say": "Toucher “Coupé, ouvert ou scellé brisé”, photographier le sac tel qu’il est, le signaler et le garder fermé là où il est.",
          "then": "Le sac est retenu et l’exploitation de SeeBuyGet est prévenue aussitôt. Il est reçu une fois que l’exploitation l’a examiné et libéré."
        },
        "open": {
          "say": "L’ouvrir pour voir ce qui manque, puis le signaler.",
          "then": "La photo montre maintenant un sac que vous avez ouvert, pas le sac tel qu’il est arrivé. Ce qui a été trouvé ne se distingue plus de ce que vous avez fait."
        },
        "sort": {
          "say": "Le vider et trier les colis comme d’habitude. Le dire au chauffeur la prochaine fois.",
          "then": "Des colis qui ont peut-être été ouverts continuent vers leurs destinataires, et personne n’a été prévenu. Rien n’a été retenu, donc rien ne peut être examiné."
        }
      },
      "rule": "Un sac qui n’est pas tel qu’il a été fermé est retenu, photographié et signalé. Personne ne l’ouvre avant que l’exploitation de SeeBuyGet l’ait examiné."
    },
    "badge": {
      "situation": "Dans “Charger un sac pour la suite”, vous scannez le badge sur le téléphone d’un chauffeur. La photo et le nom affichés sous le badge sont ceux de quelqu’un d’autre. Le chauffeur dit que le badge est celui de son collègue, qui lui a dit d’aller chercher le sac.",
      "options": {
        "plate": {
          "say": "Le charger : la plaque affichée est celle du véhicule garé dehors.",
          "then": "Le sac est inscrit au nom du collègue alors qu’une personne que vous n’avez pas vérifiée repart avec. S’il n’arrive pas, l’historique désigne la mauvaise personne, et c’est votre hub qui l’a chargé."
        },
        "lend": {
          "say": "Le charger : le collègue a dit au téléphone que c’est bon.",
          "then": "Une parole au téléphone n’est pas une vérification. Le sac part sous le badge d’une autre personne, et c’est votre hub qui l’a chargé."
        },
        "photo": {
          "say": "Ne rien charger. Demander au collègue dont c’est le badge de venir, ou demander au chauffeur en face de vous d’ouvrir son propre badge.",
          "then": "Le sac attend sur votre plateau que la bonne personne soit en face de vous. Rien n’est parti sous un mauvais nom."
        }
      },
      "rule": "Ne chargez un sac que pour la personne de la photo du badge. Pas la bonne personne, rien n’est remis."
    },
    "abroad": {
      "situation": "Un colis de l’étranger est sur l’étagère de la douane sous “En attente de la douane”. L’avis de la douane dit qu’il est retenu jusqu’au paiement d’une somme.",
      "options": {
        "release": {
          "say": "Toucher “Libéré par la douane” pour qu’il ne reste pas bloqué sur l’étagère.",
          "then": "Le colis est trié pour la suite comme tout colis alors que la douane le retient encore. Il quitte votre hub contre la décision de la douane, au nom de votre hub."
        },
        "hold": {
          "say": "Toucher “Retenu par la douane”, saisir ce que la douane demande de payer et sa référence comme sur l’avis, puis toucher “Enregistrer la retenue”.",
          "then": "Il reste sur l’étagère de la douane. L’écran indique ce qui est à payer, la référence, et qui paie avant quand. Une fois payé, “Payé : libéré par la douane”."
        },
        "sort": {
          "say": "Le trier pour la suite : le destinataire pourra payer la douane en le retirant.",
          "then": "Un colis que la douane retient n’est pas à vous d’envoyer plus loin. Il reste ici jusqu’à ce que ce que la douane demande soit payé."
        }
      },
      "rule": "Un colis de l’étranger attend sur l’étagère de la douane. Indiquez exactement ce que la douane a décidé, comme sur son avis."
    },
    "door": {
      "situation": "L’écran Trier montre un colis sous “Vers une porte : mis de côté pour son chauffeur”. Un chauffeur entre et le réclame avec son code de chargement. La carte dit qu’aucun chauffeur n’a encore pris le chargement.",
      "options": {
        "hand": {
          "say": "Le lui donner : il connaît le code du chargement.",
          "then": "La carte n’affiche aucun bouton tant qu’aucun chauffeur n’a pris le chargement. Remis de la main à la main, le colis part sans trace de qui l’a."
        },
        "bag": {
          "say": "Le trier dans le sac de cette zone pour qu’il ne gêne pas.",
          "then": "Il va à un point relais au lieu de la porte à laquelle il était destiné. Le chargement attend un colis qui n’est plus là."
        },
        "wait": {
          "say": "Le garder de côté. Une fois qu’un chauffeur a pris le chargement, scanner le badge de ce chauffeur sous “Le badge du chauffeur” et toucher “Le remettre”.",
          "then": "Le colis ne va qu’au chauffeur qui a pris le chargement, et l’historique dit qui l’a."
        }
      },
      "rule": "Un colis mis de côté pour une porte ne va qu’au chauffeur qui a pris son chargement, scanné avec son badge."
    },
    "signal": {
      "situation": "Il n’y a pas de signal sur le plateau. Un chauffeur est venu chercher un sac plein et est pressé.",
      "options": {
        "wait": {
          "say": "Dire au chauffeur que le sac sera chargé au retour du signal. Continuer à trier et à recevoir à partir de la table sur le téléphone.",
          "then": "“Charger un sac pour la suite” a besoin de signal : le badge du chauffeur est vérifié pendant que vous le faites. Le sac part avec son historique dès qu’il y a du signal."
        },
        "kept": {
          "say": "Le charger quand même : le téléphone le garde et l’envoie plus tard.",
          "then": "Un sac qu’un hub charge sur le badge d’un chauffeur n’est jamais conservé sur le téléphone : le badge doit être vérifié sur le moment. L’application dit qu’elle a besoin de signal."
        },
        "paper": {
          "say": "Écrire le code du sac et le numéro du badge sur papier et laisser le chauffeur le prendre.",
          "then": "Le sac part sans historique et avec un badge que personne n’a vérifié. Dans l’historique, il est toujours sur votre plateau."
        }
      },
      "rule": "Le tri et la réception continuent sans signal. Remettre un sac à un chauffeur attend le signal."
    }
  },
  "questions": {
    "seal": {
      "ask": "Vous recevez un sac. Où lisez-vous le numéro de son scellé ?",
      "options": {
        "seal": "Sur le scellé lui-même.",
        "screen": "Sur l’écran du sac dans l’application Hub, qui montre le numéro de scellé avec lequel il a été fermé.",
        "tag": "Sur l’étiquette du sac, sous son code QR."
      },
      "why": "Le numéro ne vous est jamais montré : c’est votre lecture du scellé qui compte."
    },
    "third": {
      "ask": "Que se passe-t-il au troisième mauvais numéro de scellé de suite ?",
      "options": {
        "held": "Le sac est retenu et l’exploitation de SeeBuyGet est prévenue.",
        "opened": "Le sac peut alors être ouvert, pour que ses colis soient comptés un par un.",
        "driver": "Le chauffeur qui l’a apporté le reprend."
      },
      "why": "Trois mauvaises lectures de suite ne sont plus une étourderie. Le sac est retenu jusqu’à ce que l’exploitation l’ait examiné."
    },
    "held": {
      "ask": "Un sac de votre hub est retenu après un signalement. Qui peut le libérer ?",
      "options": {
        "ops": "L’exploitation de SeeBuyGet.",
        "owner": "Le propriétaire du hub, depuis “Paramètres du hub”, une fois le sac photographié.",
        "you": "Vous, une fois que vous l’avez photographié."
      },
      "why": "Un sac ou un colis retenu est gardé à part et remis à personne. Seule l’exploitation de SeeBuyGet le libère."
    },
    "cutparcel": {
      "ask": "Pendant le tri, vous trouvez un colis dont l’emballage est coupé. Que faites-vous ?",
      "options": {
        "tape": "Le fermer avec du scotch et le trier dans son sac.",
        "report": "Toucher “Emballage coupé ou ouvert ? Signalez-le”, et le photographier tel qu’il est.",
        "open": "L’ouvrir pour voir ce qui manque, puis le trier."
      },
      "why": "Il est retenu ici : trié dans aucun sac, chargé dans aucun bus, et l’exploitation de SeeBuyGet est prévenue aussitôt."
    },
    "badge": {
      "ask": "Vous scannez le badge d’un chauffeur. L’écran affiche une photo, un nom et une plaque. Que faites-vous ?",
      "options": {
        "plate": "Vérifier que la plaque correspond au véhicule dehors, et charger.",
        "trust": "Charger : un badge qui se scanne suffit.",
        "compare": "Ne charger que pour la personne de la photo."
      },
      "why": "La photo est là pour que vous remettiez le sac à cette personne et à personne d’autre."
    },
    "nophoto": {
      "ask": "Il n’y a pas de photo sous le badge d’un chauffeur. Que faites-vous ?",
      "options": {
        "load": "Charger : le code était bon, et un badge sans photo reste un badge.",
        "id": "Comparer sa carte d’identité ou son passeport avec lui, saisir son numéro et toucher “Vérifier le numéro”.",
        "call": "Appeler le bureau de son transporteur et demander à quoi il ressemble."
      },
      "why": "Comparez le visage et le nom sur sa pièce d’identité, puis saisissez son numéro : on vous dit seulement si c’est bien le numéro que SeeBuyGet a. En cas de doute, ne remettez rien."
    },
    "weigh": {
      "ask": "Sur une balance qui compte, un colis pèse plus que ce que l’expéditeur a indiqué. Que se passe-t-il après “Le peser” ?",
      "options": {
        "price": "Le colis est retarifé, et l’expéditeur paie la différence avant qu’il reparte.",
        "told": "Le poids est conservé avec le colis, et son expéditeur est prévenu.",
        "stop": "Le colis reste au hub jusqu’à ce que l’expéditeur paie."
      },
      "why": "Le poids est conservé avec le colis et l’expéditeur est prévenu. S’il est identique, rien n’est conservé."
    },
    "whole": {
      "ask": "Un sac entier arrive pour un hub plus loin. Que faites-vous ?",
      "options": {
        "empty": "Le vider et trier ses colis dans vos propres sacs.",
        "hold": "Le garder sur votre plateau jusqu’à ce que ce hub le demande nommément.",
        "pass": "Le recevoir sur son scellé et le transmettre sans l’ouvrir."
      },
      "why": "Un sac entier pour un hub plus loin n’est pas vidé ici : il est reçu sur son scellé et proposé tel quel aux chauffeurs."
    },
    "foreign": {
      "ask": "Un sac d’un autre pays arrive. Qui le prend en charge à votre hub ?",
      "options": {
        "person": "Une des personnes du hub, connectée sous son propre nom.",
        "hub": "N’importe qui connecté avec la connexion du hub lui-même.",
        "driver": "Personne : le chauffeur le scanne seul."
      },
      "why": "Un tel sac est remis nominativement des deux côtés. La connexion du hub lui-même est refusée."
    },
    "customs": {
      "ask": "Un colis de l’étranger est “En attente de la douane”. Où reste-t-il ?",
      "options": {
        "bag": "Dans le sac de sa prochaine étape, pour être prêt à partir dès que la douane le libère.",
        "shelf": "Sur l’étagère de la douane, jusqu’à ce que la douane le libère.",
        "carrier": "Chez le transporteur qui l’a apporté."
      },
      "why": "Libéré par la douane, il est trié comme tout colis. Retenu, il reste sur l’étagère jusqu’à ce que ce que la douane demande soit payé."
    },
    "nosignal": {
      "ask": "Il n’y a pas de signal au hub. Que pouvez-vous encore faire ?",
      "options": {
        "sort": "Trier des colis et recevoir des sacs, à partir de la table gardée sur le téléphone.",
        "load": "Charger des sacs chez des chauffeurs ; le téléphone l’envoie plus tard.",
        "nothing": "Rien : tout attend le signal."
      },
      "why": "Ce que vous avez fait est vérifié au retour du signal. Charger un sac chez un chauffeur a besoin de signal, comme toujours."
    },
    "notplanned": {
      "ask": "Vous videz un sac et une mention dit “Pas prévu ici”. Que faites-vous ?",
      "options": {
        "back": "Remettre les colis dans le sac et le donner au chauffeur.",
        "report": "Les signaler comme coupés ou ouverts, pour qu’ils soient retenus jusqu’à ce que quelqu’un l’explique.",
        "sort": "Les trier comme l’écran l’indique."
      },
      "why": "Ils sont prévus pour la suite à partir d’ici, et l’exploitation peut le voir. Vous n’avez rien de plus à faire."
    },
    "empties": {
      "ask": "Une boutique en ligne a apporté ses colis sur des palettes. Elles sont déchargées. Que deviennent les palettes vides ?",
      "options": {
        "keep": "Elles restent au hub pour la prochaine arrivée.",
        "back": "Les compter à votre porte pour la personne qui les a apportées, et toucher “Recomptés”.",
        "driver": "Elles repartent avec le prochain chauffeur qui va vers la boutique en ligne, qui les récupère donc plus tard."
      },
      "why": "Les emballages vides repartent avec la personne qui les a apportés, pendant la même visite. Il n’en est rien conservé de plus."
    },
    "waits": {
      "ask": "Un sac fermé indique qu’il attend ici de la place au hub où il va. Que faites-vous ?",
      "options": {
        "load": "Le charger quand même chez le prochain chauffeur.",
        "empty": "Le vider et trier ses colis dans un autre sac.",
        "keep": "Le garder sur votre plateau."
      },
      "why": "Il est proposé aux chauffeurs de lui-même quand il y a de la place, et vos notifications vous le disent. Sinon, un chauffeur arriverait à un hub sans place."
    },
    "screen": {
      "ask": "Quelqu’un vous envoie une photo d’un code carré et vous demande de le connecter comme écran mural de votre hub. Que faites-vous ?",
      "options": {
        "connect": "Le connecter : un écran mural n’affiche aucun nom, donc rien ne peut mal tourner.",
        "refuse": "Ne pas le connecter : vous n’êtes pas devant cet écran.",
        "later": "Le connecter maintenant, et le retirer à la fin de la journée."
      },
      "why": "La personne qui a cet écran lirait votre plateau où qu’elle soit. Un écran de votre hub affiche son propre code."
    }
  }
};
