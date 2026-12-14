import type { TrainingWords } from '../training.types';

/** The Driver app, module 1, in Swahili: a translation of driver-handover.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kuchukua na kukabidhi vifurushi, mifuko na mizigo',
  summary: 'Duka au kituo kinachokukabidhi kitu kinafanya hivyo kwa beji yako, na kinahesabiwa. Unachokabidhi wewe kinakwenda kwa msimbo wa mpokeaji. Jua la kufanya idadi ikipungua, mfuko ukiwa umekatwa, mpokeaji akiwa hana msimbo, bidhaa zikiwa zimeharibika, au kukiwa hakuna mtandao.',
  scenes: {
    badge: {
      situation: 'Mwenzako wa gari lingine anajitolea kukuchukulia mifuko yako kwenye duka la upande mwingine wa mji. Anakuomba umtumie picha ya skrini ya beji yako.',
      options: {
        photo: {
          say: 'Mtumie picha: duka linaweza kuichanganua kutoka kwenye simu yake.',
          then: 'Duka linaona picha yako na jina lako kando ya beji, si ya mwenzako, na halipaswi kukabidhi chochote. Likikabidhi, mifuko iko kwenye rekodi yako huku mtu mwingine akiibeba.',
        },
        no: {
          say: 'Kataa, na uichukue mwenyewe.',
          then: 'Mifuko inakwenda kwa mtu ambaye beji yake inachanganuliwa, na rekodi inasema nani anayo. Hakuna kilicho kwa jina lako ambacho hakiko mikononi mwako.',
        },
        code: {
          say: 'Mtumie msimbo ulio chini ya beji yako badala ya picha.',
          then: 'Msimbo unafanya kazi zamu nzima. Kinachokabidhiwa kwa msimbo huo kiko kwenye rekodi yako, kikibebwa na mtu ambaye kaunta haikumkagua kamwe.',
        },
      },
      rule: 'Beji yako ni yako peke yako. Kaunta inakabidhi kwa mtu aliye kwenye picha ya beji tu, na inachokabidhi kiko kwenye rekodi ya mtu huyo.',
    },
    loose: {
      situation: 'Duka limekukabidhi vifurushi visivyo kwenye mfuko. Taarifa iliyo kwenye kengele yako inaorodhesha saba. Ndani ya gari lako unahesabu sita.',
      options: {
        all: {
          say: 'Gusa “Vyote viko nami”. Duka litakipata cha mwisho.',
          then: 'Umethibitisha kifurushi ambacho hakiko nawe. Kikikosekana baadaye, jibu lako mwenyewe linasema ulikuwa nacho.',
        },
        ignore: {
          say: 'Iache taarifa. Ni kifurushi kimoja tu.',
          then: 'Duka haliambiwi kwamba kimoja kinakosekana, kwa hiyo hakuna anayekitafuta wakati huenda bado kiko sakafuni dukani.',
        },
        some: {
          say: 'Gusa “Baadhi haviko nami”, weka tiki kwenye kile kisicho nawe, na uguse “Tuma visivyo nami”.',
          then: 'Duka linaambiwa ni kipi na linajibu kile lilichokipata. Jibu lako halisogezi kifurushi chochote na halimtozi mtu yeyote.',
        },
      },
      rule: 'Hesabu kabla ya kuthibitisha. Thibitisha kilicho ndani ya gari lako tu.',
    },
    cut: {
      situation: 'Ukiwa umesimama njiani unaona kwamba mfuko unaoubeba umekatwa upande mmoja.',
      options: {
        report: {
          say: 'Gusa “Kuna kitu kisicho sawa na mfuko huu”, upige picha kama ulivyo, na utume ripoti.',
          then: 'Mfuko unazuiliwa pale ulipo na kitengo cha uendeshaji cha SeeBuyGet kinaarifiwa. Haukabidhiwi kwa mtu yeyote hadi uendeshaji uuangalie na kuuachilia.',
        },
        tape: {
          say: 'Ufunge kwa utepe wa gundi na uufikishe kama kawaida.',
          then: 'Yeyote anayeupokea anauangalia mfuko kabla ya kuufungua. Utepe unaonekana hapo, na mfuko ulikuwa mikononi mwako mwisho.',
        },
        check: {
          say: 'Ufungue uone kinachokosekana, kisha uripoti.',
          then: 'Ukishaufungua, hakuna anayeweza kujua kilichochukuliwa kabla haujakufikia na kilichochukuliwa baadaye.',
        },
      },
      rule: 'Mfuko ambao si kama ulivyofungwa unaripotiwa pamoja na picha na kuzuiliwa. Usiufungue kamwe.',
    },
    door: {
      situation: 'Unafikisha mzigo ambao mtumaji alilipia kwanza. Programu inaomba “Msimbo wa kufikisha”. Mtu aliye mlangoni anasema yeye ndiye mpokeaji na anaonyesha kitambulisho, lakini hana msimbo.',
      options: {
        hand: {
          say: 'Mkabidhi: kitambulisho kinaonyesha yeye ni nani.',
          then: 'Bila msimbo, au mtumaji kusema umefika, haukufikishwa: bei ya usafirishaji inarudi kwa aliyelipa, na wewe hulipwi kwa mzigo huo.',
        },
        nocode: {
          say: 'Gusa “Sikuweza kufikisha”, chagua “Hawana msimbo wa kufikisha”, na usubiri kidogo.',
          then: 'Msimbo unatumwa kwao tena na mtumaji anaombwa aseme umefika. Kisha jaribu tena, na ukabidhi kwa msimbo.',
        },
        later: {
          say: 'Waachie bidhaa, na uandike msimbo watakapoupata.',
          then: 'Bidhaa haziko mikononi mwako tena na huna cha kuonyesha. Msimbo usipokuja kamwe, haukufikishwa, na hulipwi.',
        },
      },
      rule: 'Mzigo ambao mtumaji alilipia kwanza unakabidhiwa kwa msimbo wake wa kufikisha.',
    },
    damage: {
      situation: 'Mlangoni mpokeaji anafungua sanduku na kukuta kipande kilichovunjika. Anakuomba umlipe sasa hivi.',
      options: {
        pay: {
          say: 'Mpe pesa taslimu kidogo ili kila mtu aendelee.',
          then: 'SeeBuyGet haiamui dai hilo wala hailipi, na vivyo hivyo hakuna yeyote mlangoni. Pesa taslimu unazotoa hazirekodiwi popote, na dai bado linaweza kuwasilishwa.',
        },
        judge: {
          say: 'Andika kwenye hati kwamba ni ufungaji wa mtumaji, si kosa lako.',
          then: 'Kosa haliamuliwi mlangoni, si na wewe wala na mtu yeyote. Hati inahifadhi kilichokutwa, na maneno yako ya kulaumu yanahifadhiwa pamoja nayo.',
        },
        note: {
          say: 'Weka tiki kwenye “Mpokeaji amekuta kitu si kama hati inavyosema”, andika tu alichokikuta, na uongeze picha.',
          then: 'Kinaingia kwenye hati kando ya jina la mpokeaji, ufikishaji bado unasimama, na mtumaji anaambiwa.',
        },
      },
      rule: 'Uharibifu unaripotiwa, hauamuliwi. Andika kilichokutwa, ongeza picha, na hakuna anayelipa mlangoni.',
    },
    signal: {
      situation: 'Hakuna mtandao kwenye duka. Umekuja kuchukua mfuko uliofungwa ulio kwenye mizigo yako. Mwenye duka anajitolea kuchanganua beji yako ili uweze kuondoka.',
      options: {
        scan: {
          say: 'Mahali pa simu yako pakiwa pamewashwa, simama karibu na mfuko, changanua msimbo wake wa QR, soma lakiri yake na uupige picha.',
          then: 'Mfuko unahifadhiwa kwenye simu yako, bado haujathibitishwa, na unatumwa mara tu mtandao unapopatikana.',
        },
        badge: {
          say: 'Mruhusu achanganue beji yako: itapita mtandao ukirudi.',
          then: 'Duka au kituo kinamkabidhi dereva mfuko pale tu kuna mtandao: beji inakaguliwa wakati huo huo. Hakuna kinachohifadhiwa kwenye simu yao.',
        },
        typed: {
          say: 'Andika nambari ya mfuko na msimbo wa uthibitisho ulio chini ya msimbo wake wa QR.',
          then: 'Nambari iliyoandikwa pamoja na msimbo wake wa uthibitisho inahitaji mtandao pia. Programu inasema hivyo, na mfuko unabaki dukani.',
        },
      },
      rule: 'Hakuna mtandao: chukua mfuko mwenyewe kwa kuchanganua msimbo wake wa QR ukiwa kando ya mfuko. Duka au kituo hakikukabidhi chochote hadi mtandao upatikane.',
    },
  },
  questions: {
    badgecode: {
      ask: 'Duka au kituo kinahitaji nini kutoka kwako ili kikukabidhi vifurushi vyake?',
      options: {
        number: 'Nambari ya beji yako, ukiwasomea kwa sauti.',
        badge: 'Beji yako kutoka “Onyesha beji yangu”, ikichanganuliwa au msimbo wake ukiandikwa.',
        plate: 'Namba ya gari lako na jina ulilojisajili nalo.',
      },
      why: 'Msimbo ulio mwishoni ni mpya kila zamu: nambari ya beji yako peke yake haikabidhi chochote.',
    },
    photo: {
      ask: 'Picha ya beji ambayo kaunta zinaonyesha si wewe. Unafanya nini?',
      options: {
        wait: 'Iambie ofisi yako kuhusu hilo mwishoni mwa mwezi.',
        id: 'Usiseme chochote, na uzionyeshe kaunta kitambulisho chako badala yake.',
        notme: 'Gusa “Huyu si mimi” chini yake mara moja.',
      },
      why: 'Kaunta zinaacha kuionyesha mara moja, na SeeBuyGet inaiangalia. Kaunta haikabidhi chochote kwa mtu ambaye si yule aliye kwenye picha.',
    },
    loadout: {
      ask: 'Orodha ya upakiaji ya kituo inasema mifuko mitano. Minne iko ndani ya gari lako. Unafanya nini?',
      options: {
        say: 'Sema hivyo kituoni kabla ya kuondoka, na usiithibitishe.',
        confirm: 'Ithibitishe, na ukitumie kituo ujumbe kuhusu hilo baadaye mchana.',
        drive: 'Ondoka: kituo kinachofuata kitaihesabu.',
      },
      why: 'Ikishathibitishwa, inabaki imethibitishwa. Orodha unayoithibitisha inasema yote iko nawe.',
    },
    carried: {
      ask: 'Kituo kilikupakia mfuko kwa beji yako. Chini ya “Mizigo yangu” inasema “Soma lakiri yake”. Kwa nini?',
      options: {
        records: 'Ni kwa ajili ya kumbukumbu zako mwenyewe tu.',
        pay: 'Ndivyo unavyolipwa kwa kubeba mfuko.',
        received: 'Mfuko haupokelewi popote hadi usome lakiri yake na uupige picha.',
      },
      why: 'Usomaji wako unaonyesha mfuko kama ulivyouchukua. Yeyote anayeupokea anasoma lakiri tena kabla ya kuufungua.',
    },
    closed: {
      ask: 'Unafika na mfuko na duka lake limefungwa. Unafanya nini?',
      options: {
        leave: 'Mwachie jirani wa duka mfuko na upige picha kama ushahidi.',
        find: 'Gusa “Duka limefungwa ulipofika?”, chagua hadi maduka matatu yaliyo karibu nalo, na uguse “Waulize wanunuzi”.',
        home: 'Uweke hadi duka lifunguliwe tena, na usimwambie mtu yeyote.',
      },
      why: 'Duka na uendeshaji wanaambiwa lilikuwa limefungwa, na wanunuzi wanachagua kati ya maduka uliyochagua. Pasipo duka lililo karibu lenye nafasi, baki na mfuko na upige simu kwa uendeshaji.',
    },
    text: {
      ask: 'Hakuna mtu mlangoni wa kupokea mzigo. Unafanya nini?',
      options: {
        sms: 'Tafuta nambari ya simu ya mpokeaji na umtumie ujumbe mfupi kusema kwamba ulifika.',
        leave: 'Acha bidhaa mlangoni na upige picha.',
        app: 'Gusa “Sikuweza kufikisha”, sema kilichotokea, na uguse “Rekodi jaribio lililoshindikana”.',
      },
      why: 'Bidhaa zinabaki nawe na mtumaji anaambiwa kwenye programu yake, ili ampigie mpokeaji simu au akuambie uzipeleke wapi. SeeBuyGet haimtumii mpokeaji ujumbe mfupi kamwe.',
    },
    refused: {
      ask: 'Mpokeaji anakataa bidhaa mlangoni. Zinakuwaje?',
      options: {
        keep: 'Unabaki nazo hadi mtumaji aseme zinakwenda wapi.',
        leave: 'Unaziacha mlangoni: zimekataliwa au la, zililetwa hapo na kazi imekwisha.',
        hub: 'Unazipeleka kwenye kituo kilicho karibu zaidi.',
      },
      why: 'Mtumaji ana saa 48 za kusema: zirudishwe, ziende mahali pengine, au aziache. Unaziendeleza kama mzigo mpya ambao mtumaji analipia. Bila jibu, zinarudi pale zilipochukuliwa.',
    },
    reservation: {
      ask: 'Wakati wa kuchukua mzigo, gunia moja limechanika. Unafanya nini?',
      options: {
        later: 'Sema hivyo mlangoni unapofikisha.',
        note: 'Liandike kwenye kisanduku cha chochote kisicho sawa kabla ya kugusa “Thibitisha uchukuaji”.',
        fix: 'Liunganishe kwa utepe wa gundi na usiseme chochote; ni mchaniko mdogo tu.',
      },
      why: 'Linaingia kwenye hati ya mzigo kama pingamizi lako: hati hiyo basi inaonyesha bidhaa zilikuwa hivyo kabla hujazipokea.',
    },
    held: {
      ask: 'Polisi wanakusimamisha barabarani na kuzuia mzigo. Unafanya nini kwenye programu?',
      options: {
        office: 'Hakuna kwenye programu: piga simu ofisini kwako, na uwaache wamwambie mtumaji wa mzigo na SeeBuyGet wakitaka.',
        drive: 'Weka alama kwamba mzigo umefikishwa, kwa sababu hauko mikononi mwako tena.',
        say: 'Gusa “Umezuiliwa na polisi au forodha?”, sema nani anauzuia, kisha “Sema — uendeshaji unaarifiwa”.',
      },
      why: 'Uendeshaji, mtumaji wa mzigo na ofisi yako wanaarifiwa mara moja. Ukiendelea na safari, gusa “Tumeachiliwa — tunaendelea”.',
    },
    nosignal: {
      ask: 'Kati ya hivi, kipi kinahitaji mtandao?',
      options: {
        end: 'Kumaliza zamu yako.',
        start: 'Kuanza zamu.',
        seal: 'Kusoma lakiri ya mfuko ambao kituo kilikupakia.',
      },
      why: 'Kumaliza zamu na usomaji wa lakiri vinasubiri kwenye simu yako na kutumwa kukiwa na mtandao. Kuanza zamu na kukubali mzigo unaotolewa kunahitaji mtandao.',
    },
    shipper: {
      ask: 'Mzigo unasema “Mtumaji wa mzigo anakulipa moja kwa moja, kwa bei iliyokubaliwa hapa.” Nani anakulipa kwa mzigo huo?',
      options: {
        sbg: 'SeeBuyGet, siku moja baada ya kufikisha.',
        receiver: 'Mpokeaji, kwa pesa taslimu mlangoni.',
        shipper: 'Mtumaji wa mzigo, kwa bei iliyokubaliwa.',
      },
      why: 'SeeBuyGet hailipi chochote kwa mzigo wa namna hiyo. Akishakulipa, weka tiki kwamba ulilipwa; asipolipa, unaweza kusema hivyo baadaye chini ya Mapato.',
    },
    payphone: {
      ask: 'Mtumaji wa mzigo anakuonyesha ujumbe wa malipo kwenye simu yake. Unafanya nini?',
      options: {
        theirs: 'Skrini yake inatosha: weka tiki kwamba ulilipwa.',
        own: 'Angalia kwenye simu yako mwenyewe kwamba pesa zimeingia.',
        photo: 'Piga picha skrini yake kama ushahidi, na uweke tiki kwamba ulilipwa.',
      },
      why: 'Ujumbe wa malipo unaweza kughushiwa. Simu yako mwenyewe inaonyesha kama ulilipwa.',
    },
    handback: {
      ask: 'Umekubali mzigo. Kabla ya kuuchukua, gari lako linapata tatizo. Unafanya nini?',
      options: {
        handback: 'Fungua mzigo, gusa “Siwezi kubeba mzigo huu”, na useme kwa nini.',
        silent: 'Usiende; mzigo unakwisha wenyewe baada ya muda fulani.',
        friend: 'Mpe dereva mwingine unayemjua mzigo, bila kumwambia mtu yeyote.',
      },
      why: 'Hadi bidhaa ziwe kwenye gari, mzigo unaweza kurudishwa. Unarudi sokoni, na sababu yako iko kwenye rekodi.',
    },
    answer: {
      ask: 'Tatizo limeripotiwa kuhusu mzigo uliofikisha, chini ya “Mizigo yangu › Matatizo yaliyoripotiwa”. Unafanya nini?',
      options: {
        call: 'Mpigie simu aliyeliripoti na mkubaliane ninyi wawili kiasi gani arudishiwe.',
        once: 'Jibu mara moja: ulichoona wakati wa kuchukua na mlangoni, pamoja na picha yako mwenyewe kama unayo.',
        nothing: 'Hakuna: wafanyakazi wanaamua bila wewe.',
      },
      why: 'Jibu lako linaonyeshwa kando ya ripoti. Matokeo yanasomwa kutoka kwa kilichorekodiwa, sawa kwa kila mtu.',
    },
  },
};
