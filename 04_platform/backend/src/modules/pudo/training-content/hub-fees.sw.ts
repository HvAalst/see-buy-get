import type { TrainingWords } from '../training.types';

/** The Hub app, module 2, in Swahili: a translation of hub-fees.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Ada za kituo: kinachotoza na kinacholipwa',
  summary: 'Kituo chako kinalipwa ada kinazoweka chenyewe: moja kwa kila kifurushi kinachopanga, moja kwa kila mfuko mzima kinachopitisha, na, pale kinapopokea vifurushi vya maduka ya mtandaoni kwa wingi, moja kwa kila kipimo kinachohesabu kuingia. Jifunze nani anaziweka, watumaji hulipa nini juu yake, nini hutokea ada inapobadilika au kupita kikomo, na kila moja hupatikana lini.',
  pages: {
    own: {
      title: 'Ada za kituo chako ni zake chenyewe',
      body: 'Kituo kinalipwa ada kinazoweka: ada ya kupanga kwa kila kifurushi kinachopanga, na ada kwa kila mfuko mzima kinachopitisha bila kufunguliwa. Kituo kinachopokea vifurushi vya maduka ya mtandaoni kwa wingi kinaweza kutoza kwa kila kipimo kinachopokea, na kituo chenye kaunta kina ada ya kaunta yake yenyewe. Mmiliki wa kituo pekee ndiye anayeziweka. Kituo ambacho hakijawahi kuweka ada ya kupanga kinaanza na kiwango cha orodha ya kampuni yake. Wafanyakazi wa SeeBuyGet hawawekei kituo ada kamwe.',
      steps: [
        'Fungua “Mipangilio ya kituo”: gusa picha yako.',
        'Kadi ya “Ada yako ya kupanga” inaonyesha ada yako kwa kifurushi kimoja na, chini yake, ada yako kwa mfuko unaopitishwa bila kufunguliwa.',
        'Watu wanaofanya kazi sakafuni kwako hawaioni kadi hii: ada na pesa za kituo zinabaki kwa mmiliki.',
      ],
      remember: 'Mmiliki wa kituo pekee ndiye anayeweka ada za kituo, na kituo kinalipwa ada kinazoweka.',
    },
    paid: {
      title: 'Mtumaji analipa nini, na wewe unalipwa nini',
      body: 'Watumaji hulipa ada yako ya kupanga kwa kila kifurushi kituo chako kinachopanga. Wanacholipa ni zaidi ya ada yako: ada ya SeeBuyGet yenyewe inaongezwa juu yake, pamoja na kodi. Ada yako ya kupokea ni hivyo hivyo: duka la mtandaoni linailipa pamoja na ada ya SeeBuyGet na kodi juu yake. Unalipwa ada yako yote, kwa pesa yako mwenyewe. Hakuna kinachokatwa.',
      remember: 'Ada yako inakufikia kamili: kile SeeBuyGet inachotoza juu yake hakikatwi kwako kamwe.',
    },
    near: {
      title: 'Ada yako iko wazi kwa wote, na vituo vya karibu vinashindana juu yake',
      body: 'Vituo vya karibu vinaiona ada yako ya kupanga, kama wewe unavyoziona zao. Duka hupeleka vifurushi vyake kwenye kituo kilicho karibu zaidi kinachohudumia eneo lake na chenye nafasi sakafuni. Kituo cha bei nafuu zaidi chenye nafasi huchaguliwa badala yake kikiwa si mbali zaidi ya sehemu moja ya kumi.',
      steps: [
        'Kwenye “Mipangilio ya kituo”, kwenye kadi ya “Ada yako ya kupanga”, gusa “Ada karibu nawe”.',
        'Soma vituo vingi vya karibu vinatoza nini, na ada zao “Kituo kwa kituo”, kila kimoja na umbali wake.',
        'Ada yako ikitofautiana na zao, kitufe kinajitolea kuweka yako sawa na ada iliyo katikati ya zao. Kukigusa au la ni uamuzi wako.',
      ],
      remember: 'Kituo cha bei nafuu zaidi chenye nafasi kinapata vifurushi vya duka kikiwa si mbali zaidi ya sehemu moja ya kumi kuliko kilicho karibu zaidi.',
    },
    change: {
      title: 'Badilisha ada yako',
      body: 'Mmiliki hubadilisha ada ya kifurushi na ada ya mfuko unaopitishwa pamoja, kwenye karatasi moja. Karatasi inataja kikomo cha nchi yako: hadi kikomo hicho, ada mpya ni yako mara moja.',
      steps: [
        'Kwenye “Mipangilio ya kituo”, kwenye kadi ya “Ada yako ya kupanga”, gusa “Badilisha ada yangu”.',
        'Weka ada ya kifurushi kimoja chini ya “Ada kwa kila kifurushi”, na ada chini ya “Ada yako kwa mfuko unaopitishwa bila kufunguliwa”.',
        'Gusa “Hifadhi ada mpya”. Umebadili nia? Gusa “Iache kama ilivyo”.',
        'Hadi kikomo, programu inasema “Ada ya kupanga imesasishwa”. Juu yake, programu inasema “Imetumwa kuidhinishwa”.',
      ],
      remember: 'Hadi kikomo kinachotajwa na karatasi, ada yako mpya ni yako mara moja.',
    },
    ceiling: {
      title: 'Juu ya kikomo, SeeBuyGet huidhinisha kwanza',
      body: 'Ada iliyo juu ya kikomo cha nchi yako inasubiri wafanyakazi wa SeeBuyGet. Hadi watakapoamua, kadi inasema ada ipi inasubiri, na unalipwa ada yako kama ilivyokuwa. Kengele yako inakuambia wakishaamua. Wasipoidhinisha, kadi inasema kwa nini, na ada yako inabaki kama ilivyokuwa.',
      steps: [
        'Soma mstari kwenye kadi ya “Ada yako ya kupanga”: unasema ada ipi inasubiri kuidhinishwa.',
        'Endelea kufanya kazi kama siku yoyote: hakuna kitu sakafuni kinachosubiri jibu.',
        'Haikuidhinishwa: soma kwenye kadi kwa nini. Unaweza kuomba tena, au kuchagua ada hadi kikomo.',
      ],
      remember: 'Ada ikisubiri kuidhinishwa, unalipwa ada yako kama ilivyokuwa.',
    },
    sold: {
      title: 'Kifurushi kilichokwisha kuuzwa kinabaki na ada yake',
      body: 'Kifurushi kinapewa bei kinapouzwa, kwa ada yako kama ilivyokuwa wakati huo. Ukibadilisha ada yako, vifurushi vilivyokwisha kuuzwa vinabaki na ada vilivyouzwa nayo, iwe uliipandisha au uliishusha. Vifurushi vinavyouzwa baada ya mabadiliko pekee ndivyo vinavyobeba ada mpya. Usajili wa duka la mtandaoni kwa vifurushi vya wingi unabaki na ada ya kupokea uliyosajiliwa nayo, vivyo hivyo.',
      remember: 'Badilisha ada yako wakati wowote unaotaka: kilichouzwa kabla kinabaki na ada kilichouzwa nayo.',
    },
    receiving: {
      title: 'Ada yako kwa vifurushi vya maduka ya mtandaoni kwa wingi',
      body: 'Kituo kinachopokea vifurushi vya maduka ya mtandaoni kwa wingi kinaweza kutoza kwa kila paleti, katoni, kizimba au gunia kinachopokea. Duka la mtandaoni hulipa linaposajili, kwa kila kipimo. Unalipwa kwa kila kipimo unachohesabu kuingia mlangoni kwako. Aina iliyoachwa wazi inapokelewa bure.',
      steps: [
        'Kwenye “Zinazowasili”, mmiliki anagusa “Pokea vifurushi kwa wingi”, au “Badilisha siku, saa au milango” pale kituo kinapovipokea tayari.',
        'Chini ya “Unachotoza kupokea kila kipimo (si lazima)”, weka ada kwa kila aina, au iache wazi. Gusa “Hifadhi”.',
        'Mlangoni, hesabu kilichokuja na uguse “Imepokelewa mlangoni”. Kisha kinachowasili kinasema ulicholipwa kwa kupokea.',
        'Pungufu ya vilivyosajiliwa: duka la mtandaoni linarudishiwa vilivyobaki. Zaidi: duka linalipia vile vya ziada sasa, kwa ada ambayo lilisajili nayo; pale lisipoweza, pokea tu kile lilichosajili.',
      ],
      remember: 'Unalipwa kwa unachohesabu kuingia mlangoni kwako, kwa ada ambayo duka lilisajili nayo.',
    },
    earned: {
      title: 'Unapata ada yako lini, na unaiona wapi',
      body: 'Ada yako inapatikana pale pale kazi inapofanyika: kifurushi kinapopangwa, ndani ya mfuko wake au kwenye rafu ya kaunta yako mwenyewe; mfuko mzima unapopokelewa kwa lakiri yake na kupitishwa; vipimo vinapohesabiwa kuingia mlangoni kwako. Haisubiri kitu kingine, hata mpokeaji kuchukua kifurushi.',
      steps: [
        'Kwenye “Mipangilio ya kituo”, kadi ya “Ulichopata na ulicholipwa” inaonyesha wiki hii na wiki iliyopita, Jumapili hadi Jumamosi: kupanga, mifuko iliyopitishwa na kupokea, ngapi na kiasi gani. Gusa mstari kuona kila kimoja. Kwenye “Zinazowasili”, kinachowasili ulichopokea pia kinasema “Umelipwa kwa kupokea”, pamoja na kiasi.',
        'Pale kampuni mshirika inapoingia mkataba na kulipia mtandao katika nchi yako, kadi hiyo haionyeshwi: skrini ya mwanzo ya mmiliki inaonyesha “Deni la mshirika kwako” badala yake, hatua kwa hatua.',
        'Pale nchi yako inapolipa kwa nambari au akaunti ya benki, sema ipi kwenye Mipangilio, kwenye safu ya “Nambari ya malipo yako” au “Akaunti ya benki ya malipo”.',
      ],
      remember: 'Ada yako inapatikana kazi inapofanyika: kupanga, mfuko kupitishwa, kuhesabu mlangoni kwako.',
    },
  },
  scenes: {
    lower: {
      situation: 'Amina anamiliki kituo Kibera. Anataka kushusha ada yake ya kupanga kutoka 50 hadi 40 kwa kifurushi. Vifurushi mia mbili vilivyouzwa wiki iliyopita viko sakafuni kwake, bado havijapangwa.',
      options: {
        wait: {
          say: 'Asubiri hadi vifurushi hivyo vipangwe, ili visilipwe kwa ada ya chini.',
          then: 'Hakuna faida: vinabaki na ada vilivyouzwa nayo, wakati wowote atakapoibadilisha. Wakati huo, vifurushi vipya vinauzwa kwa ada yake ya zamani kwa siku zaidi.',
        },
        now: {
          say: 'Aibadilishe sasa, kwa “Badilisha ada yangu” kwenye “Mipangilio ya kituo”.',
          then: 'Vifurushi mia mbili vinalipwa 50 kila kimoja, ada vilivyouzwa nayo. Vifurushi vinavyouzwa kuanzia sasa vinabeba 40.',
        },
        ask: {
          say: 'Awaombe wafanyakazi wa SeeBuyGet waibadilishe kwa vifurushi vipya tu.',
          then: 'Wafanyakazi hawawekei kituo ada kamwe: ni ya mmiliki. Na hakuna cha kuomba: ada mpya tayari inahesabika kwa vifurushi vinavyouzwa baada yake tu.',
        },
      },
      rule: 'Kifurushi kilichokwisha kuuzwa kinabaki na ada kilichouzwa nayo. Ada mpya inahesabika kwa vifurushi vinavyouzwa baada yake.',
    },
    ceiling: {
      situation: 'Amina anahifadhi ada ya 80 kwa kifurushi. Karatasi ilisema hadi 60 ni yake mara moja. Sasa kadi inasema ada inasubiri SeeBuyGet iidhinishe. Sakafu imejaa vifurushi.',
      options: {
        sort: {
          say: 'Aendelee kupanga kama siku yoyote, na asubiri kengele.',
          then: 'Kila kifurushi kinalipwa ada yake kama ilivyokuwa hadi wafanyakazi waamue. Kengele inamwambia waliamua nini; wasipoidhinisha, kadi inasema kwa nini.',
        },
        stop: {
          say: 'Asimamishe upangaji hadi ada mpya iidhinishwe, ili hakuna kifurushi kinachopangwa kwa ada ya zamani.',
          then: 'Vifurushi vinasimama na mifuko inaondoka kwa kuchelewa, na hakuna faida: vifurushi hivyo viliuzwa kwa ada ya zamani na vinabaki nayo, vyovyote wafanyakazi watakavyoamua.',
        },
        again: {
          say: 'Ahifadhi 80 tena na tena hadi ipite.',
          then: 'Kila uhifadhi ni ombi jipya juu ya kikomo, na wafanyakazi hushughulikia maombi ya zamani kwanza: anajirudisha nyuma tu. Ada yake inabaki kama ilivyokuwa.',
        },
      },
      rule: 'Juu ya kikomo, ada inasubiri wafanyakazi wa SeeBuyGet. Hadi watakapoamua, kituo kinalipwa ada yake kama ilivyokuwa.',
    },
    clerk: {
      situation: 'Peter anafanya kazi sakafuni katika kituo. Dereva wa duka la mtandaoni anamwomba walitoze duka lao kidogo kwa kila kifurushi, kwa kuwa wanaleta vingi sana.',
      options: {
        staff: {
          say: 'Awaombe wafanyakazi wa SeeBuyGet waweke ada ya chini kwa duka hilo.',
          then: 'Wafanyakazi hawawekei kituo ada kamwe, iwe kwa duka moja au kwa yote. Ada inabaki kuwa uamuzi wa mmiliki.',
        },
        promise: {
          say: 'Awaahidi ada ya chini, na amwambie mmiliki baadaye.',
          then: 'Peter hawezi kubadilisha ada, na duka hulipa ada ambayo kituo kinaonyesha, kama kila mtumaji. Ahadi hiyo haiwezi kutimizwa.',
        },
        owner: {
          say: 'Awaambie ada inawekwa na mmiliki, ada moja kwa kila mtumaji, na apeleke ombi lao kwa mmiliki.',
          then: 'Duka linasikia ukweli, na mmiliki anaamua. Chochote mmiliki atakachoweka kinaonekana kwenye kadi ya “Ada yako ya kupanga”, na vituo vya karibu vinakiona.',
        },
      },
      rule: 'Ada ya kituo inawekwa na mmiliki wake, ada moja kwa kila mtumaji. Watu wa sakafuni hupeleka ombi mbele na hawaahidi chochote.',
    },
    near: {
      situation: 'Amina anatoza 60 kwa kifurushi. “Ada karibu nawe” inasema vituo vingi vya karibu vinatoza kati ya 35 na 45. Kituo chake kinahudumia maeneo matatu, lakini vifurushi vichache tu vinakuja.',
      options: {
        zones: {
          say: 'Ahudumie maeneo zaidi: ada haina uhusiano na vifurushi vinakoenda.',
          then: 'Maeneo zaidi yanaweza kuleta vifurushi zaidi, lakini ada inahesabika: pale kituo cha bei nafuu zaidi chenye nafasi kiko si mbali zaidi ya sehemu moja ya kumi kuliko chake, vifurushi vya duka vinakwenda huko.',
        },
        fee: {
          say: 'Aangalie ada “Kituo kwa kituo” na aamue ada yake, akijua kwamba kituo cha bei nafuu zaidi chenye nafasi huchaguliwa kikiwa si mbali zaidi ya sehemu moja ya kumi.',
          then: 'Anaamua akiwa na kanuni mbele yake. Chochote atakachoweka ndicho anacholipwa, na vituo vya karibu vinakiona.',
        },
        wait: {
          say: 'Asubiri: maduka huchagua kituo chao yenyewe, na yatakuja kwake baada ya muda.',
          then: 'Maduka hayachagui kituo kwa mkono. Vifurushi vyao vinakwenda kwenye kituo kilicho karibu zaidi kinachohudumia eneo lao chenye nafasi, au cha bei nafuu zaidi kilicho si mbali zaidi ya sehemu moja ya kumi.',
        },
      },
      rule: 'Ada ya kituo iko wazi kwa wote. Kituo cha bei nafuu zaidi chenye nafasi huchaguliwa kikiwa si mbali zaidi ya sehemu moja ya kumi kuliko kilicho karibu zaidi.',
    },
    bulk: {
      situation: 'Duka la mtandaoni lilisajili paleti 10 kwenye kituo cha Amina alipokuwa akitoza 200 kwa paleti. Tangu hapo ameipandisha hadi 250. Siku yenyewe, paleti 12 zinakuja.',
      options: {
        new: {
          say: 'Amwombe dereva wa duka 50 zaidi kwa kila paleti, kwa pesa taslimu, kwa kuwa ada sasa ni 250.',
          then: 'Usajili unabaki na ada uliyosajiliwa nayo. Pesa taslimu mlangoni ziko nje ya programu, na hakuna chochote kati yake kilichoandikwa.',
        },
        short: {
          say: 'Ahesabu 10, ili hakuna kinachotozwa zaidi, na apokee zile 2 nyingine hata hivyo.',
          then: 'Kumbukumbu sasa si sahihi: paleti mbili ziko sakafuni kwake ambazo hakuna aliyezihesabu kuingia, na analipwa kwa 10.',
        },
        count: {
          say: 'Ahesabu 12 na aguse “Imepokelewa mlangoni”.',
          then: 'Duka linalipia zile 2 nyingine sasa, kwa ada ya 200 ambayo lilisajili nayo. Salio lake lisipotosha, programu inasema hivyo, naye anapokea zile 10 tu. Analipwa 200 kwa kila paleti iliyohesabiwa kuingia.',
        },
      },
      rule: 'Hesabu kilichokuja kweli. Usajili unabaki na ada ya kupokea uliyosajiliwa nayo, hata kwa vipimo vya ziada.',
    },
    passon: {
      situation: 'Mfuko mzima wa kituo kilicho mbele zaidi unashushwa kwenye kituo chako. Peter anasema kituo kinapata zaidi kwa kupanga kila kifurushi kuliko kwa kupitisha mfuko mmoja, kwa hiyo anataka kuufungua.',
      options: {
        pass: {
          say: 'Upokee kwa lakiri yake na uache uendelee bila kufunguliwa, kama programu inavyosema.',
          then: 'Kituo kinalipwa ada yake kwa mfuko unaopitishwa, na mfuko unafika kituo kinachofuata kama ulivyofungwa.',
        },
        open: {
          say: 'Aufungue na apange vifurushi kimoja kimoja.',
          then: 'Mfuko mzima wa kwenda mbele zaidi haupangwi hapa. Ukifunguliwa, lakiri yake inavunjika, na kituo kinachofuata kinaukuta si kama ulivyofungwa.',
        },
        hold: {
          say: 'Aubakize sakafuni hadi kituo unachokwenda kiuombe.',
          then: 'Mfuko mzima wa kwenda mbele zaidi hutolewa kwa madereva kama ulivyo. Ukizuiliwa, vifurushi vyake vinafika kwa kuchelewa, na hakuna kinachopatikana zaidi.',
        },
      },
      rule: 'Mfuko mzima wa kituo kilicho mbele zaidi hupitishwa bila kufunguliwa, kwa ada yako ya mfuko unaopitishwa.',
    },
  },
  questions: {
    who: {
      ask: 'Nani anaweka ada ya kupanga ya kituo chako?',
      options: {
        owner: 'Mmiliki wa kituo.',
        staff: 'Wafanyakazi wa SeeBuyGet, ada moja kwa kila kituo nchini.',
        people: 'Yeyote anayeongoza sakafu siku hiyo.',
      },
      why: 'Mmiliki pekee ndiye anayeona kadi ya “Ada yako ya kupanga” na kuibadilisha. Wafanyakazi wa SeeBuyGet hawaiweki kamwe; wanaidhinisha tu ada iliyo juu ya kikomo.',
    },
    start: {
      ask: 'Kituo hakijawahi kuweka ada ya kupanga. Kinalipwa nini kwa kila kifurushi kinachopanga?',
      options: {
        list: 'Kiwango cha orodha ya kampuni yake.',
        nothing: 'Hakuna kitu, hadi mmiliki wake akiwekee kituo ada yake yenyewe.',
        median: 'Kile vituo vya karibu vinachotoza.',
      },
      why: 'Kituo kisichoweka ada kinaanza na kiwango cha orodha ya kampuni yake, hadi mmiliki wake aweke yake yenyewe.',
    },
    ontop: {
      ask: 'Mtumaji analipia kifurushi kinachopangwa na kituo chako. Kiasi gani cha ada yako ya kupanga kinakufikia?',
      options: {
        all: 'Chote.',
        less: 'Ada yako, ukiondoa sehemu ambayo SeeBuyGet huibakiza kwa kuendesha mtandao.',
        half: 'Nusu: nusu nyingine inakwenda dukani.',
      },
      why: 'Ada ya SeeBuyGet yenyewe na kodi zinaongezwa juu ya yako kwa mtumaji. Hakuna kinachokatwa kwenye ada yako.',
    },
    sold: {
      ask: 'Unapandisha ada yako ya kupanga kutoka 40 hadi 50. Kifurushi kilichouzwa jana kinapangwa leo. Unalipwa nini kwacho?',
      options: {
        old: '40: ada kilichouzwa nayo.',
        new: '50, kwa sababu ada inayotumika siku kinapopangwa ndiyo inayohesabika.',
        both: '45, katikati ya hizo mbili.',
      },
      why: 'Kifurushi kilichokwisha kuuzwa kinabaki na ada kilichouzwa nayo. Ada mpya inahesabika kwa vifurushi vinavyouzwa baada ya mabadiliko.',
    },
    ceiling: {
      ask: 'Uliomba ada iliyo juu ya kikomo cha nchi yako. Unalipwa nini hadi wafanyakazi wa SeeBuyGet waamue?',
      options: {
        was: 'Ada yako kama ilivyokuwa.',
        asked: 'Ada uliyoomba, tangu wakati ulipoihifadhi kwenye karatasi.',
        none: 'Hakuna kitu kwa kupanga.',
      },
      why: 'Ada iliyo juu ya kikomo inasubiri wafanyakazi. Hadi watakapoamua, unalipwa ada yako kama ilivyokuwa.',
    },
    refused: {
      ask: 'Wafanyakazi wa SeeBuyGet hawakuidhinisha ada uliyoomba. Unasoma wapi kwa nini?',
      options: {
        card: 'Kwenye kadi ya “Ada yako ya kupanga”.',
        email: 'Katika barua inayotumwa kwa anwani ya barua pepe ya kituo siku chache baadaye.',
        never: 'Hakuna mahali: wafanyakazi hawasemi kwa nini.',
      },
      why: 'Kadi inasema kwa nini, na kengele yako inakuambia kwamba wameamua. Ada yako inabaki kama ilivyokuwa.',
    },
    near: {
      ask: '“Ada karibu nawe” inaonyesha nini?',
      options: {
        hubs: 'Vituo vya karibu vinatoza nini kupanga kifurushi kimoja, kwa ujumla na kituo kwa kituo.',
        shops: 'Maduka ya karibu nawe yanatoza watumaji nini.',
        paid: 'Kila kituo cha karibu kililipwa nini mwezi uliopita.',
      },
      why: 'Ada yako ya kupanga iko wazi kwa wote: vituo vya karibu vinaiona yako kama unavyoziona zao, na vinashindana juu yake.',
    },
    cheaper: {
      ask: 'Vituo viwili vinahudumia eneo la duka, na vyote vina nafasi. Chako kiko mbali kidogo zaidi, na ni cha bei nafuu zaidi. Vifurushi vya duka vinakwenda wapi?',
      options: {
        yours: 'Kwako, kikiwa si mbali zaidi ya sehemu moja ya kumi.',
        nearest: 'Kwenye kilicho karibu zaidi, kila mara, vyovyote vile viwili vinavyotoza kwa kupanga.',
        shop: 'Popote duka linapochagua.',
      },
      why: 'Kituo cha bei nafuu zaidi chenye nafasi huchaguliwa kikiwa si mbali zaidi ya sehemu moja ya kumi kuliko kilicho karibu zaidi.',
    },
    passon: {
      ask: 'Unalipwa lini ada yako ya mfuko unaopitishwa?',
      options: {
        passed: 'Mfuko mzima wa kituo kilicho mbele zaidi unapopokelewa hapa kwa lakiri yake na kupitishwa.',
        opened: 'Unapofungua mfuko na kupanga vilivyomo.',
        loaded: 'Dereva anapopakia mfuko wowote mlangoni kwako.',
      },
      why: 'Mfuko mzima wa kwenda mbele zaidi haufunguliwi hapa: unapokelewa kwa lakiri yake na kutumwa mbele, nawe unalipwa ada yako kwa ajili yake.',
    },
    counter: {
      ask: 'Kituo chako pia kinakabidhi kwenye kaunta. Kaunta inatoza nini kwa kifurushi?',
      options: {
        own: 'Ada yake yenyewe, inayotajwa unapoifungua.',
        same: 'Ada yako ya kupanga, kwa sababu kaunta ni ya kituo hicho hicho na mmiliki wake.',
        list: 'Kiwango cha orodha ya kampuni.',
      },
      why: 'Ada ya kaunta ni yake yenyewe, kando ya ada yako ya kupanga: watumaji na wanunuzi wanaiona kama wanavyoiona ya duka.',
    },
    bulkfee: {
      ask: 'Chini ya “Unachotoza kupokea kila kipimo (si lazima)”, unaacha magunia wazi. Nini kinatokea?',
      options: {
        free: 'Unapokea magunia bure.',
        list: 'Duka la mtandaoni linalipa kiwango cha orodha ya kampuni kwa kila gunia.',
        refused: 'Maduka hayawezi kusajili magunia.',
      },
      why: 'Aina iliyoachwa wazi inapokelewa bure. Maduka bado yanaweza kuisajili.',
    },
    booked: {
      ask: 'Duka la mtandaoni lilisajili paleti kwa ada yako ya zamani ya kupokea. Tangu hapo umeipandisha. Ada ipi inahesabika zinapokuja?',
      options: {
        booked: 'Ada ambayo duka lilisajili nayo.',
        new: 'Ada yako mpya: duka linalipa tofauti mlangoni.',
        choose: 'Yoyote utakayochagua.',
      },
      why: 'Usajili unabaki na ada ya kupokea uliyosajiliwa nayo, hata kwa vipimo vya ziada.',
    },
    fewer: {
      ask: 'Duka la mtandaoni lilisajili paleti 8 na zinakuja 6. Unahesabu 6 na kugusa “Imepokelewa mlangoni”. Nini kinatokea?',
      options: {
        six: 'Unalipwa kwa 6, na duka linarudishiwa zile 2 nyingine.',
        eight: 'Unalipwa kwa 8: duka lilizisajili.',
        none: 'Hakuna kinacholipwa hadi zote 8 zifike.',
      },
      why: 'Unalipwa kwa kila kipimo unachohesabu kuingia. Kilichosajiliwa na hakikuhesabiwa kinarudi kwa duka.',
    },
    when: {
      ask: 'Ada yako ya kupanga inapatikana lini kwa kifurushi?',
      options: {
        sorted: 'Kinapopangwa kwenye kituo chako: ndani ya mfuko wake, au kwenye rafu ya kaunta yako.',
        collected: 'Mpokeaji wake anapokichukua.',
        month: 'Mwishoni mwa mwezi.',
      },
      why: 'Ada yako inapatikana pale pale kazi inapofanyika kwenye kituo chako.',
    },
  },
};
