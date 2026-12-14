import type { TrainingWords } from '../training.types';

/** The Hub app, module 1, in Swahili: a translation of hub-receive.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kupokea na kutuma mifuko sakafuni',
  summary: 'Mfuko unaingia kwa lakiri yake na mfuko unatoka kwenda kwa dereva. Soma lakiri kabla ya kufungua chochote, zuia kisicho kama kilivyofungwa, kabidhi mfuko kwa mtu ambaye beji ni yake tu, na ujue kinachosubiri forodha, dereva au mtandao.',
  scenes: {
    seal: {
      situation: 'Kwenye “Shusha mfuko” unaandika nambari unayoisoma kwenye lakiri ya mfuko. Programu inasema si nambari ambayo mfuko ulifungwa nayo.',
      options: {
        guess: {
          say: 'Andika nambari nyingine zinazokaribiana nayo hadi moja ikubaliwe.',
          then: 'Kila nambari isiyo sahihi inahesabiwa, na skrini inasema ngapi hadi sasa. Kwenye nambari ya tatu isiyo sahihi mfululizo, mfuko unazuiliwa na kitengo cha uendeshaji cha SeeBuyGet kinaarifiwa.',
        },
        again: {
          say: 'Isome tena, polepole, kwenye lakiri yenyewe. Bado si sawa: gusa “Bado si sawa? Ripoti”, na usifungue mfuko.',
          then: 'Kosa la kusoma linarekebishwa mara moja. Lakiri ambayo kweli ina nambari nyingine inaripotiwa pamoja na picha, mfuko unazuiliwa, na kitengo cha uendeshaji cha SeeBuyGet kinaarifiwa.',
        },
        open: {
          say: 'Fungua mfuko na uhesabu vifurushi. Kama vyote vipo, lakiri haijalishi.',
          then: 'Ukishaufungua, hakuna anayeweza tena kujua kilichokuwa ndani ulipofungwa. Kinachokosekana baadaye ni jukumu la kituo chako kujibu.',
        },
      },
      rule: 'Soma lakiri kabla ya kufungua mfuko. Nambari ambayo si ile mfuko ulifungwa nayo inasomwa tena, kisha inaripotiwa, na mfuko haufunguliwi kamwe.',
    },
    cut: {
      situation: 'Mfuko ulioletwa na basi umekatwa zipu yake. Lakiri bado iko juu yake.',
      options: {
        report: {
          say: 'Gusa “Umekatwa, umefunguliwa au lakiri imevunjika”, piga picha mfuko kama ulivyo, uripoti na uuache ukiwa umefungwa pale ulipo.',
          then: 'Mfuko unazuiliwa na kitengo cha uendeshaji cha SeeBuyGet kinaarifiwa mara moja. Unapokelewa uendeshaji ukishauangalia na kuuachilia.',
        },
        open: {
          say: 'Ufungue uone kinachokosekana, kisha uripoti.',
          then: 'Sasa picha inaonyesha mfuko uliofunguliwa na wewe, si mfuko kama ulivyowasili. Kilichokutwa hakiwezi tena kutofautishwa na ulichofanya wewe.',
        },
        sort: {
          say: 'Toa vifurushi vyote ndani yake na uvipange kama kawaida. Mwambie dereva wakati ujao.',
          then: 'Vifurushi ambavyo huenda vilifunguliwa vinaendelea kwa wapokeaji wake, na hakuna aliyeambiwa. Hakuna kilichozuiliwa, kwa hiyo hakuna kinachoweza kuchunguzwa.',
        },
      },
      rule: 'Mfuko ambao si kama ulivyofungwa unazuiliwa, unapigwa picha na kuripotiwa. Hakuna anayeufungua hadi kitengo cha uendeshaji cha SeeBuyGet kiuangalie.',
    },
    badge: {
      situation: 'Kwenye “Pakia mfuko uendelee mbele” unachanganua beji kwenye simu ya dereva. Picha na jina vinavyoonyeshwa chini ya beji ni vya mtu mwingine. Dereva anasema beji ni ya mwenzake, aliyemwambia aje kuchukua mfuko.',
      options: {
        plate: {
          say: 'Upakie: namba ya gari inayoonyeshwa ni ya gari lililosimama nje.',
          then: 'Mfuko unaingia kwenye rekodi ya mwenzake huku mtu ambaye hujamkagua akiondoka nao. Usipofika, rekodi inaonyesha mtu asiye sahihi, na kituo chako ndicho kilichoupakia.',
        },
        lend: {
          say: 'Upakie: mwenzake alisema kwenye simu kwamba ni sawa.',
          then: 'Neno kwenye simu si ukaguzi. Mfuko unaondoka kwa beji ya mtu mwingine, na kituo chako ndicho kilichoupakia.',
        },
        photo: {
          say: 'Usipakie chochote. Mwombe mwenzake ambaye beji ni yake aje, au mwombe dereva aliye mbele yako afungue beji yake mwenyewe.',
          then: 'Mfuko unasubiri sakafuni kwako hadi mtu sahihi awe mbele yako. Hakuna kilichoondoka kwa jina lisilo sahihi.',
        },
      },
      rule: 'Pakia mfuko kwa ajili ya mtu aliye kwenye picha ya beji tu. Si yeye, hakuna kinachokabidhiwa.',
    },
    abroad: {
      situation: 'Kifurushi kutoka nje ya nchi kiko kwenye rafu ya forodha chini ya “Vinasubiri forodha”. Taarifa ya forodha inasema kimezuiliwa hadi kiasi fulani kilipwe.',
      options: {
        release: {
          say: 'Gusa “Kimeachiliwa na forodha” ili kisikwame kwenye rafu.',
          then: 'Kifurushi kinapangwa kuendelea kama kifurushi chochote huku forodha bado ikikizuia. Kinaondoka kituoni kwako kinyume na uamuzi wa forodha, kwa jina la kituo chako.',
        },
        hold: {
          say: 'Gusa “Kimezuiliwa na forodha”, andika kiasi ambacho forodha inadai kilipwe na kumbukumbu yake kama ilivyo kwenye taarifa, na uguse “Hifadhi uzuiaji”.',
          then: 'Kinabaki kwenye rafu ya forodha. Skrini inasema kinachopaswa kulipwa, kumbukumbu, na nani analipa kufikia lini. Kikishalipwa, “Imelipwa: forodha imeiachilia”.',
        },
        sort: {
          say: 'Kipange kiendelee: mpokeaji anaweza kulipa forodha akija kukichukua.',
          then: 'Kifurushi kilichozuiliwa na forodha si chako kukituma mbele. Kinabaki hapa hadi kinachodaiwa na forodha kilipwe.',
        },
      },
      rule: 'Kifurushi kutoka nje ya nchi kinasubiri kwenye rafu ya forodha. Sema hasa kile forodha iliamua, kama ilivyo kwenye taarifa yake.',
    },
    door: {
      situation: 'Skrini ya Panga inaonyesha kifurushi chini ya “Kinaenda mlangoni: kiweke kando kwa ajili ya dereva wake”. Dereva anaingia na kukiomba kwa msimbo wa mzigo wake. Kadi inasema hakuna dereva aliyechukua mzigo bado.',
      options: {
        hand: {
          say: 'Mpe: anaujua msimbo wa mzigo.',
          then: 'Kadi haionyeshi kitufe chochote hadi dereva achukue mzigo. Kikikabidhiwa kwa mkono, kinaondoka bila rekodi ya nani anacho.',
        },
        bag: {
          say: 'Kipange kwenye mfuko wa eneo hilo ili kisizuie njia.',
          then: 'Kinakwenda dukani badala ya mlango kilikokusudiwa. Mzigo unasubiri kifurushi ambacho hakipo hapa tena.',
        },
        wait: {
          say: 'Kiweke kando. Dereva akishachukua mzigo, changanua pasi ya dereva huyo chini ya “Pasi ya dereva” na uguse “Kikabidhi”.',
          then: 'Kifurushi kinakwenda kwa dereva aliyechukua mzigo tu, na rekodi inasema nani anacho.',
        },
      },
      rule: 'Kifurushi kilichowekwa kando kwa ajili ya mlango kinakwenda kwa dereva aliyechukua mzigo wake tu, akichanganuliwa kwa pasi yake.',
    },
    signal: {
      situation: 'Hakuna mtandao sakafuni. Dereva amekuja kuchukua mfuko uliojaa na ana haraka.',
      options: {
        wait: {
          say: 'Mwambie dereva mfuko utapakiwa mtandao ukirudi. Endelea kupanga na kupokea kutoka kwenye jedwali lililo kwenye simu.',
          then: '“Pakia mfuko uendelee mbele” inahitaji mtandao: beji ya dereva inakaguliwa unapofanya hivyo. Mfuko unaondoka na rekodi yake mara tu mtandao unapopatikana.',
        },
        kept: {
          say: 'Upakie hata hivyo: simu inauhifadhi na kuutuma baadaye.',
          then: 'Mfuko ambao kituo kinaupakia kwa beji ya dereva hauhifadhiwi kwenye simu kamwe: beji lazima ikaguliwe wakati huo huo. Programu inasema inahitaji mtandao.',
        },
        paper: {
          say: 'Andika msimbo wa mfuko na nambari ya beji kwenye karatasi na umruhusu dereva auchukue.',
          then: 'Mfuko unaondoka bila rekodi na kwa beji ambayo hakuna aliyeikagua. Kwenye rekodi bado uko sakafuni kwako.',
        },
      },
      rule: 'Kupanga na kupokea kunaendelea bila mtandao. Kumkabidhi dereva mfuko kunasubiri mtandao.',
    },
  },
  questions: {
    seal: {
      ask: 'Unapokea mfuko. Unasoma nambari ya lakiri yake wapi?',
      options: {
        seal: 'Kwenye lakiri yenyewe.',
        screen: 'Kwenye skrini ya mfuko katika programu ya Hub, inayoonyesha nambari ya lakiri ambayo ulifungwa nayo.',
        tag: 'Kwenye lebo ya mfuko, chini ya msimbo wake wa QR.',
      },
      why: 'Nambari hiyo haionyeshwi kwako kamwe: usomaji wako wa lakiri ndio unaohesabika.',
    },
    third: {
      ask: 'Nini kinatokea kwenye nambari ya tatu ya lakiri isiyo sahihi mfululizo?',
      options: {
        held: 'Mfuko unazuiliwa na uendeshaji wa SeeBuyGet unaarifiwa.',
        opened: 'Mfuko unaweza kufunguliwa wakati huo, ili vifurushi vyake vihesabiwe kimoja kimoja.',
        driver: 'Dereva aliyeuleta anaurudisha.',
      },
      why: 'Usomaji usio sahihi mara tatu mfululizo si kosa dogo tena. Mfuko unazuiliwa hadi uendeshaji uuangalie.',
    },
    held: {
      ask: 'Mfuko kwenye kituo chako umezuiliwa baada ya ripoti. Nani anaweza kuuachilia?',
      options: {
        ops: 'Uendeshaji wa SeeBuyGet.',
        owner: 'Mmiliki wa kituo, kutoka “Mipangilio ya kituo”, mfuko ukishapigwa picha.',
        you: 'Wewe, ukishaupiga picha.',
      },
      why: 'Mfuko au kifurushi kilichozuiliwa kinawekwa kando na hakikabidhiwi kwa mtu yeyote. Kitengo cha uendeshaji cha SeeBuyGet pekee ndicho kinachokiachilia.',
    },
    cutparcel: {
      ask: 'Ukiwa unapanga, unakuta kifurushi ambacho kifungashio chake kimekatwa. Unafanya nini?',
      options: {
        tape: 'Kifunge kwa utepe wa gundi na ukipange kwenye mfuko wake.',
        report: 'Gusa “Kifungashio kimekatwa au kufunguliwa? Kiripoti”, na ukipige picha kama kilivyo.',
        open: 'Kifungue uone kinachokosekana, kisha ukipange.',
      },
      why: 'Kinazuiliwa hapa: hakipangwi kwenye mfuko wowote, hakipakiwi kwenye basi lolote, na kitengo cha uendeshaji cha SeeBuyGet kinaarifiwa mara moja.',
    },
    badge: {
      ask: 'Unachanganua beji ya dereva. Skrini inaonyesha picha, jina na namba ya gari. Unafanya nini?',
      options: {
        plate: 'Hakikisha namba ya gari inalingana na gari lililo nje, kisha upakie.',
        trust: 'Upakie: beji inayochanganulika inatosha.',
        compare: 'Upakie kwa ajili ya mtu aliye kwenye picha tu.',
      },
      why: 'Picha ipo ili umkabidhi mfuko mtu huyo na si mwingine yeyote.',
    },
    nophoto: {
      ask: 'Hakuna picha ya beji chini ya beji ya dereva. Unafanya nini?',
      options: {
        load: 'Upakie: msimbo ulikuwa sahihi, na beji isiyo na picha bado ni beji.',
        id: 'Linganisha kitambulisho au pasipoti yake na yeye, andika nambari yake na uguse “Kagua namba”.',
        call: 'Piga simu ofisi ya kampuni yake ya magari na uulize anafananaje.',
      },
      why: 'Linganisha uso na jina kwenye kitambulisho chake, kisha andika nambari yake: unaambiwa tu kama ni nambari ambayo SeeBuyGet inayo. Ukiwa na shaka, usikabidhi chochote.',
    },
    weigh: {
      ask: 'Kwenye mizani inayohesabika, kifurushi kina uzito zaidi kuliko mtumaji wake alivyosema. Nini kinatokea baada ya “Kipime”?',
      options: {
        price: 'Kifurushi kinawekewa bei upya, na mtumaji analipa tofauti kabla hakijaendelea.',
        told: 'Uzito unahifadhiwa kwenye rekodi ya kifurushi, na mtumaji wake anaambiwa.',
        stop: 'Kifurushi kinabaki kituoni hadi mtumaji alipe.',
      },
      why: 'Uzito unahifadhiwa pamoja na kifurushi na mtumaji anaambiwa. Ukiwa ni ule ule, hakuna kinachohifadhiwa.',
    },
    whole: {
      ask: 'Mfuko mzima unaingia kwa ajili ya kituo kilicho mbele zaidi. Unaufanyia nini?',
      options: {
        empty: 'Toa vifurushi vyake na uvipange kwenye mifuko yako mwenyewe.',
        hold: 'Uweke sakafuni kwako hadi kituo hicho kiuombe kwa jina.',
        pass: 'Upokee kwa lakiri yake na uupitishe mbele bila kuufungua.',
      },
      why: 'Mfuko mzima wa kituo kilicho mbele zaidi hautolewi vifurushi vyake hapa: unapokelewa kwa lakiri yake na kutolewa kwa madereva kama ulivyo.',
    },
    foreign: {
      ask: 'Mfuko kutoka nchi nyingine unawasili. Nani anaupokea kwenye kituo chako?',
      options: {
        person: 'Mmoja wa watu wa kituo wenyewe, aliyeingia kwa jina lake mwenyewe.',
        hub: 'Yeyote aliyeingia kwa “Kuingia kwa kituo chenyewe”.',
        driver: 'Hakuna: dereva anauchanganua kuingia peke yake.',
      },
      why: 'Mfuko wa namna hiyo unakabidhiwa kwa jina pande zote mbili. Kuingia kwa kituo chenyewe kunakataliwa.',
    },
    customs: {
      ask: 'Kifurushi kutoka nje ya nchi kiko chini ya “Vinasubiri forodha”. Kinabaki wapi?',
      options: {
        bag: 'Kwenye mfuko wa kituo chake kinachofuata, ili kiwe tayari kuondoka mara forodha itakapokiruhusu.',
        shelf: 'Kwenye rafu ya forodha, hadi forodha ikiachilie.',
        carrier: 'Kwa msafirishaji aliyekileta.',
      },
      why: 'Kikiachiliwa na forodha, kinapangwa kama kifurushi chochote. Kikizuiliwa, kinabaki kwenye rafu hadi kinachodaiwa na forodha kilipwe.',
    },
    nosignal: {
      ask: 'Hakuna mtandao kituoni. Bado unaweza kufanya nini?',
      options: {
        sort: 'Kupanga vifurushi na kupokea mifuko, kutoka kwenye jedwali lililohifadhiwa kwenye simu.',
        load: 'Kupakia mifuko kwa madereva; simu inatuma baadaye.',
        nothing: 'Hakuna: kila kitu kinasubiri mtandao.',
      },
      why: 'Ulichofanya kinakaguliwa mtandao ukirudi. Kupakia mfuko kwa dereva kunahitaji mtandao, kama kawaida.',
    },
    notplanned: {
      ask: 'Unatoa vifurushi kwenye mfuko na ujumbe unasema “Hakikupangwa kuja hapa”. Unafanya nini?',
      options: {
        back: 'Rudisha vifurushi kwenye mfuko na umpe dereva.',
        report: 'Viripoti kama vilivyokatwa au kufunguliwa, ili vizuiliwe hadi mtu aeleze.',
        sort: 'Vipange kama skrini inavyosema.',
      },
      why: 'Vinapangiwa safari kuanzia hapa, na uendeshaji unaweza kuona hilo. Hakuna zaidi unalopaswa kufanya.',
    },
    empties: {
      ask: 'Duka la mtandaoni lilileta vifurushi vyake kwenye paleti. Vimeshushwa. Paleti tupu zinakuwaje?',
      options: {
        keep: 'Zinabaki kituoni kwa ajili ya mzigo unaofuata kuwasili.',
        back: 'Zihesabu mlangoni kwako ukimpa yeyote aliyezileta, na uguse “Vimehesabiwa”.',
        driver: 'Zinarudi na dereva anayefuata anayeelekea kwa duka hilo, kwa hiyo duka linazipata baadaye.',
      },
      why: 'Paleti tupu zinarudi na yeyote aliyezileta, katika ziara hiyo hiyo. Hakuna kinachohifadhiwa zaidi kuzihusu.',
    },
    waits: {
      ask: 'Mfuko uliofungwa unasema unasubiri hapa nafasi kwenye kituo unakokwenda. Unafanya nini?',
      options: {
        load: 'Upakie kwa dereva anayefuata hata hivyo.',
        empty: 'Toa vifurushi vyake na uvipange kwenye mfuko mwingine.',
        keep: 'Uweke sakafuni kwako.',
      },
      why: 'Unatolewa kwa madereva wenyewe nafasi ikipatikana, na kengele yako inakuambia. Vinginevyo dereva angefika kwenye kituo kisicho na nafasi.',
    },
  },
};
