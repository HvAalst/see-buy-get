import type { TrainingWords } from '../training.types';

/** The Fleet app, module 1, in Swahili: a translation of fleet-manager.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kuendesha ofisi ya kampuni ya magari: madereva, magari na hati',
  summary: 'Madereva na magari yako yanafanya kazi kwa tarehe na stika unazorekodi. Rekodi hati kutokana na kile ulichosoma tu, endeleza kazi wafanyakazi wanaposimamisha kazi mpya, mweke mtu mwingine kwenye safari kabla dereva hajaondoka, mwache dereva aliyechoka apumzike, na upige simu kabla ya kubahatisha.',
  pages: {
    papers: {
      title: 'Tarehe za hati zinazima na kuwasha kazi',
      body: 'Bima, ukaguzi na leseni ya udereva kila kimoja kina tarehe ya kuisha. Ikishapita, gari au dereva huyo hachukui chochote kipya, kwenye gari lolote, na zamu inayoendelea juu yake inamalizwa, dereva akiambiwa kwa nini. Hati isiyo na tarehe haizimi chochote, na hakuna kinachoifuatilia kwa niaba yako pia.',
      steps: [
        'Chini ya Magari, rekodi tarehe za gari kwa “Hati” iliyo chini yake, kama unavyozisoma kwenye hati.',
        'Leseni iliyohuishwa iliyotumwa kutoka programu ya Driver: chini ya Madereva, gusa “Soma kadi”, na uandike tarehe ya kuisha unayoisoma kwenye picha wewe mwenyewe.',
        'Tarehe inayotofautiana na yake inaonyeshwa kabla ya kuhifadhiwa. Huwezi kuikubali: “Haikukubaliwa”, pamoja na sababu kwa sentensi ambayo dereva anaonyeshwa.',
        'Tarehe mpya inahesabika mara tu inaporekodiwa.',
      ],
      remember: 'Tarehe ipo ili ichukue nafasi ya neno la dereva mwenyewe: andika tu kile ulichosoma wewe mwenyewe.',
    },
    drivers: {
      title: 'Madereva wanaoondoka, na safari walizokuwa nazo',
      body: 'Dereva anayebeba mojawapo ya mizigo yako, au aliye kwenye mojawapo ya safari zako, hawezi kuondolewa hadi mzigo ufikishwe au urudishwe na mtu mwingine awe kwenye safari. Dereva anaweza pia kuondoka mwenyewe, kutoka programu yake mwenyewe, pale ambapo hakuna chako mikononi mwake. Safari ambayo bado haijaondoka haimzuii.',
      steps: [
        'Dereva anakuambia ataondoka: chini ya Safari za ratiba, kwenye safari yake, gusa “Isitishe”, sema hakuna dereva, na umweke dereva mwingine juu yake. Kila nafasi iliyohifadhiwa inabaki.',
        'Kumwondoa dereva: chini ya Madereva, gusa “Mwondoe kwenye kampuni” kando ya jina lake, na uchague sababu.',
        'Kengele yako inakuambia dereva anapoondoka, pamoja na safari zako zozote ambazo sasa hazina dereva.',
      ],
      remember: 'Mweke mtu mwingine kwenye safari za dereva kabla hajaondoka, si baadaye.',
    },
    codes: {
      title: 'Beji, picha za beji na stika za magari',
      body: 'Kaunta zinaonyesha picha mpya ya beji pale tu SeeBuyGet imeilinganisha na kitambulisho cha dereva. Misimbo mitano isiyo sahihi ikijaribiwa kwa beji, beji inapewa msimbo mpya mara moja, na kengele yako inasema ni ya nani na wapi. Stika ya gari iliyoanzisha zamu ambayo hukutarajia huenda ilipigwa picha.',
      steps: [
        'Tuma picha ya beji kwa “Picha ya beji” chini ya dereva, kwenye Madereva. Hadi ilinganishwe, kaunta zinaonyesha picha ya awali.',
        'Kengele yako inakuambia kuhusu misimbo isiyo sahihi, au zamu iliyoanzishwa kwa stika ambayo hukutarajia: mpigie dereva simu kwanza.',
        'Bado hukutarajia: chini ya gari, gusa “QR”, kisha “Tengeneza stika mpya”, na ubandike mpya juu ya ile ya zamani. Ya zamani inaacha kufanya kazi mara moja.',
        '“Limeuzwa au limeachwa” ni kwa gari ambalo huna tena tu, na kamwe si wakati zamu inaendelea juu yake.',
      ],
      remember: 'Msimbo au kuanza ambako hukutarajia: mpigie dereva simu kabla ya kubadilisha chochote.',
    },
    shifts: {
      title: 'Zamu, kikomo cha saa 13 na kupumzika',
      body: 'Unachagua gari la dereva chini ya Zamu, na anaambiwa; dereva anaanza zamu mwenyewe, kwa PIN yake mwenyewe. Baada ya saa 13 kazini dereva hachukui chochote kipya, na Ugawaji wa mizigo haumpi chochote. Baada ya siku ya kazi ya saa nne au zaidi, zamu inayofuata inasubiri saa 9 za kupumzika.',
      steps: [
        'Dereva aliyepita kikomo anawekewa alama kwenye skrini ya Kampuni na chini ya Zamu, na kengele yako inakuambia.',
        'Mwombe afikishe kilicho garini, amalize zamu na apumzike.',
        'Mpe dereva mwingine aliye zamuni mzigo mpya, kutoka Ugawaji wa mizigo.',
      ],
      remember: 'Zamu mpya inayoanzishwa mapema mno inakataliwa, kwa hiyo mpe mtu mwingine kazi na umwache dereva aliyechoka apumzike.',
    },
    dispatch: {
      title: 'Ugawaji wa mizigo, na oda kwa washirika wako',
      body: 'Kutoka Ugawaji wa mizigo unampa dereva aliye zamuni mzigo, ukiona soko kama dereva huyo angeliona: huwezi kamwe kumpa kile ambacho asingeweza kukubali mwenyewe. Mzigo uliowekwa kwa bei ya kukubaliana hauwezi kupewa dereva; dereva anaweza kumtumia mtumaji wa mzigo bei kutoka kwenye ubao wake mwenyewe.',
      steps: [
        'Chini ya Ugawaji wa mizigo, au “Tafuta mzigo” kando ya dereva: chagua dereva, soma soko kwa ajili yake, na uguse “Mpe …”.',
        'Oda ambayo malori yako mwenyewe hayawezi kuichukua: ifungue na uguse “Itoe kwa washirika wako”. Washirika wako wote wanaulizwa kwa wakati mmoja, na wa kwanza kuichukua ndiye anayeibeba.',
        'Ambayo hakuna mshirika anayeichukua: “Iweke kwenye ubao wa wazi”.',
      ],
      remember: 'Wewe unabaki msafirishaji ambaye mtumaji wako wa mzigo aliagiza kutoka kwake, yeyote anayebeba bidhaa.',
    },
    money: {
      title: 'Pesa: zilizoandikwa, zilizolipwa, na washirika',
      body: 'Chini ya Mapato, “Zimeandikwa kama unazodai” maana yake mtandao umeandika kiasi unachoudai. “Zimelipwa” maana yake njia ya malipo imethibitisha kwamba pesa zimetoka. Bei kati yako na mshirika, au msafirishaji kutoka ubao wa wazi, ni yako kukubaliana na kulipa: SeeBuyGet haishughulikii.',
      steps: [
        'Kwenye skrini ya Kampuni, fungua kadi “Mapato”.',
        'Soma “Pesa ziko wapi”: zilizoandikwa, zilizo njiani, na zilizolipwa.',
      ],
      remember: 'Zilizoandikwa na zilizolipwa si kitu kimoja: zilizolipwa pekee ndizo zinamaanisha pesa zimetoka.',
    },
    still: {
      title: 'Gari lililosimama tuli, au simu iliyonyamaza',
      body: 'Kadi “Yaliyosimama tuli au kimya” kwenye skrini ya Kampuni inaorodhesha magari yaliyo zamuni yanayosimama tuli mahali yasipo na sababu ya kusimama, au ambayo simu zake hazijasema chochote kwa muda mrefu kuliko ulioweka. Simu iliyozimwa au isiyo na mtandao haisemi chochote pia, kwa hiyo kimya si ushahidi kwamba kuna tatizo.',
      steps: [
        'Mpigie dereva simu.',
        'Sema ilikuwaje: “Kila kitu kiko sawa”, “Hakuna jibu” au “Kuna tatizo”, pamoja na tatizo ni nini.',
        'Kuweka baada ya dakika ngapi uambiwe, gusa “Badilisha”.',
      ],
      remember: 'Kesi inaisha yenyewe simu inaposikika tena, lakini simu yako ya kumpigia dereva pekee ndiyo inakuambia mapema kama kuna tatizo.',
    },
    stopped: {
      title: 'Wafanyakazi wa SeeBuyGet wanaposimamisha kampuni yako',
      body: 'Wafanyakazi wanaweza kusimamisha kampuni yako kuchukua kazi mpya: safari mpya, oda mpya na mizigo mipya. Kilicho njiani kinamalizwa: zamu zinaendelea, mizigo iliyo garini inafikishwa, safari zilizokwisha uzwa zinaondoka na kilichohifadhiwa. Unasoma maneno ya wafanyakazi kwenye kengele na kwenye skrini ya mwanzo, lakini si nani aliyeisimamisha.',
      steps: [
        'Waambie madereva wako waache simu zao zikiwa zimewashwa, wafikishe wanachobeba, na wachukue mzigo au mfuko wowote waliokwisha kukubali.',
        'Kuwajibu wafanyakazi, iandikie SeeBuyGet kutoka kwenye msaada.',
        'Oda za washirika zilizoondolewa wakati ulikuwa umesimamishwa hazirudi zenyewe: kampuni iliyozitoa inaweza kuzitoa tena.',
      ],
      remember: 'Endelea kufikisha: kilicho kipya pekee ndicho kinasubiri hadi wafanyakazi waruhusu kampuni yako kufanya kazi tena.',
    },
  },
  scenes: {
    licence: {
      situation: 'Leseni ya udereva ya dereva iliisha muda jana. Anasema kadi iliyohuishwa iko nyumbani, na anakuomba uandike tarehe ya mwaka mmoja mbele ili aweze kufanya kazi leo.',
      options: {
        type: {
          say: 'Andika tarehe anayokuambia, ili aweze kuendesha leo.',
          then: 'Tarehe ndiyo swichi: ikishahifadhiwa, yuko barabarani tena kwa kadi ambayo hakuna aliyeisoma. Tarehe ipo ili ichukue nafasi ya neno la dereva mwenyewe, si kulirudia.',
        },
        read: {
          say: 'Mwombe atume picha ya kadi iliyohuishwa kutoka programu ya Driver, na urekodi tarehe unayoisoma juu yake.',
          then: 'Inafika chini ya Madereva ikiwa na “Soma kadi”. Unaandika tarehe uliyoisoma mwenyewe, na anachukua kazi mpya tena mara tu inaporekodiwa.',
        },
        vehicle: {
          say: 'Mweke kwenye gari lingine kwa leo.',
          then: 'Hati iliyoisha muda ni leseni ya dereva, si ya gari. Kwenye gari lolote hapewi chochote kipya, na kila mzigo mpya unakataliwa.',
        },
      },
      rule: 'Rekodi tarehe ya hati kutoka kwenye hati uliyoisoma mwenyewe tu.',
    },
    stopped: {
      situation: 'Wafanyakazi wa SeeBuyGet wamesimamisha kampuni yako ya magari kuchukua kazi mpya. Dereva anapiga simu: anabeba mizigo miwili, na anauliza kama airudishe kwenye depo yako.',
      options: {
        return: {
          say: 'Rudisha kila kitu depo hadi wafanyakazi waruhusu kampuni kufanya kazi tena.',
          then: 'Bidhaa zinakaa tu kwenye depo yako huku watumaji na wapokeaji wake wakisubiri. Usimamishaji unakataa kazi mpya tu: kilicho njiani bado ni chako kukimaliza.',
        },
        hide: {
          say: 'Mwambie kila dereva azime simu yake hadi hali hii iishe.',
          then: 'Zamu zinaendelea wakati kampuni imesimamishwa. Simu zikiwa zimezimwa, mizigo iliyo garini inakaa tu na hakuna anayeweza kuwafikia madereva.',
        },
        deliver: {
          say: 'Fikisha wanachobeba, na uchukue mzigo au mfuko wowote waliokwisha kukubali.',
          then: 'Kilicho njiani kinamalizwa. Hakuna kipya kinachochukuliwa hadi wafanyakazi waruhusu kampuni kufanya kazi tena. Kuwajibu wafanyakazi, iandikie SeeBuyGet kutoka kwenye msaada.',
        },
      },
      rule: 'Usimamishaji unakataa kazi mpya tu. Kile ambacho kampuni yako tayari inabeba au imekubali kinamalizwa kama kawaida.',
    },
    leave: {
      situation: 'Dereva anakuambia ataondoka kwenye kampuni yako Ijumaa. Yuko kwenye mojawapo ya safari zako za ratiba inayoondoka Jumatatu ijayo.',
      options: {
        replace: {
          say: 'Mweke dereva mwingine kwenye safari sasa, chini ya “Sitisha safari hii”, ili kila nafasi iliyohifadhiwa ibaki.',
          then: 'Safari inaondoka na nafasi zake zilizohifadhiwa na dereva. Dereva anapoondoka, hakuna chako kinachobaki kikimsubiri.',
        },
        hold: {
          say: 'Mwambie hawezi kuondoka akiwa kwenye safari yako.',
          then: 'Safari ambayo bado haijaondoka haimzuii. Anaondoka kutoka kwenye programu yake mwenyewe, ruhusa ya mtu yeyote haihitajiki, na anaondolewa kwenye safari.',
        },
        wait: {
          say: 'Subiri kengele atakapoondoka, kisha ushughulikie safari wakati huo.',
          then: 'Kengele inakuambia kuhusu safari ambayo sasa haina dereva, labda ikiwa karibu kuondoka, na watumaji wa mizigo waliohifadhi nafasi wanasubiri.',
        },
      },
      rule: 'Dereva anaweza kuondoka pale ambapo hakuna chako mikononi mwake. Mweke mtu mwingine kwenye safari zake kabla hajaondoka.',
    },
    dispatch: {
      situation: 'Dereva amekuwa kazini kwa zaidi ya saa 13 na amefikisha kila kitu alichobeba. Mzigo unaingia karibu naye, na mtumaji wa mzigo ana haraka.',
      options: {
        put: {
          say: 'Mpe mzigo kutoka Ugawaji wa mizigo: yeye ndiye aliye karibu zaidi.',
          then: 'Ugawaji wa mizigo haumpi mzigo dereva aliyepita kikomo. Mzigo bado unasubiri, na mtumaji wa mzigo pia.',
        },
        start: {
          say: 'Mwombe amalize zamu yake na aanze mpya mara moja.',
          then: 'Baada ya siku ya kazi ya saa nne au zaidi, zamu inayofuata inasubiri saa 9 za kupumzika. Kuanza kunakataliwa, na kunasema lazima asubiri muda gani.',
        },
        rest: {
          say: 'Mwombe amalize zamu yake na apumzike. Mpe dereva mwingine aliye zamuni mzigo, kutoka Ugawaji wa mizigo.',
          then: 'Mzigo unakwenda kwa dereva anayeruhusiwa kuuchukua. Dereva aliyechoka anaweza kuanza tena saa 9 baada ya zamu kuisha.',
        },
      },
      rule: 'Baada ya kikomo cha zamu dereva hachukui chochote kipya. Maliza zamu na umwache apumzike.',
    },
    sticker: {
      situation: 'Kengele yako inasema mmoja wa madereva wako alianza zamu kwenye gari kwa stika yake, ingawa gari hilo halikuwa kwenye orodha yake. Hukutarajia hilo.',
      options: {
        nothing: {
          say: 'Usifanye chochote: stika ilifanya kazi, kwa hiyo lazima iko sawa.',
          then: 'Huenda stika ilipigwa picha. Yeyote mwenye picha hiyo anaweza kuanza zamu kwenye gari hilo tena.',
        },
        renew: {
          say: 'Mpigie dereva simu. Kama bado haikutarajiwa, gusa “Tengeneza stika mpya” chini ya “QR” na ubandike mpya juu ya ile ya zamani.',
          then: 'Stika ya zamani inaacha kufanya kazi mara moja, na gari linaondolewa kwenye orodha ya dereva aliyelifikia kwa stika yake peke yake.',
        },
        scrap: {
          say: 'Gusa “Limeuzwa au limeachwa”, ili mtu yeyote asiweze kutumia gari hilo.',
          then: 'Gari haliwezi kuondolewa wakati zamu inaendelea juu yake, na gari halikuuzwa. Stika ya zamani bado inafanya kazi.',
        },
      },
      rule: 'Kuanza ambako hukutarajia: piga simu kwanza. Bado hukutarajia, tengeneza stika mpya.',
    },
    still: {
      situation: '“Yaliyosimama tuli au kimya” inaorodhesha mojawapo ya magari yako yaliyo zamuni. Simu yake haijasema chochote kwa muda mrefu kuliko ulioweka.',
      options: {
        call: {
          say: 'Mpigie dereva simu, kisha sema ilikuwaje: “Kila kitu kiko sawa”, “Hakuna jibu” au “Kuna tatizo”.',
          then: 'Unajua kilichotokea, na kesi inasema hivyo. Kama kuna tatizo, unalisikia mapema.',
        },
        assume: {
          say: 'Ripoti mara moja kwamba gari limeibiwa.',
          then: 'Simu isiyo na mtandao au yenye betri iliyokwisha pia haisemi chochote. Kimya ni sababu ya kupiga simu, si ushahidi kwamba kuna tatizo.',
        },
        ignore: {
          say: 'Subiri: kesi inaisha yenyewe.',
          then: 'Inaisha simu inaposikika tena. Kama kuna tatizo, hakuna aliyempigia dereva simu kwa wakati huo.',
        },
      },
      rule: 'Gari lililosimama tuli au kimya ni sababu ya kumpigia dereva simu, si sababu ya kubahatisha.',
    },
  },
  questions: {
    nodate: {
      ask: 'Bima ya gari haina tarehe ya kuisha iliyorekodiwa. Hiyo inamaanisha nini?',
      options: {
        off: 'Gari haliruhusiwi barabarani hadi tarehe irekodiwe.',
        staff: 'Wafanyakazi wa SeeBuyGet wanaifuatilia kwa niaba yako, na wanakuambia mwezi mmoja kabla haijaisha.',
        nothing: 'Hakuna kinachozimwa, na hakuna kinachoifuatilia kwa niaba yako pia.',
      },
      why: 'Tarehe iliyorekodiwa pekee ndiyo inayofuatiliwa. Bila tarehe, kadi ya “Hati” inaihesabu miongoni mwa hati zisizo na tarehe yoyote.',
    },
    lapse: {
      ask: 'Cheti cha ukaguzi cha gari kinaisha muda wakati dereva yuko zamuni ndani yake. Nini kinatokea?',
      options: {
        goes: 'Zamu inaendelea hadi dereva aimalize, na gari linaondolewa barabarani baada ya hapo.',
        ended: 'Zamu inamalizwa, na dereva anaambiwa kwa nini.',
        warn: 'Dereva anaonywa na anaweza kumaliza wiki.',
      },
      why: 'Mtandao unakagua kila kampuni ya magari kila saa sita. Anwani yako ya mawasiliano inatumiwa barua pepe ya kilichoondolewa barabarani na kinachoisha muda hivi karibuni.',
    },
    card: {
      ask: 'Dereva alituma picha ya leseni yake iliyohuishwa. Tarehe unayoisoma juu yake si tarehe aliyoiandika. Unafanya nini?',
      options: {
        yours: 'Andika tarehe uliyoisoma mwenyewe.',
        theirs: 'Hifadhi tarehe aliyoiandika: ni kadi yake.',
        silent: 'Chagua “Haikukubaliwa”, na usimpe sababu yoyote.',
      },
      why: 'Tarehe inayotofautiana na yake inaonyeshwa kabla ya kuhifadhiwa. “Haikukubaliwa” inahitaji sababu, kwa sentensi ambayo dereva anaonyeshwa.',
    },
    stopnew: {
      ask: 'Wafanyakazi wa SeeBuyGet wamesimamisha kampuni yako ya magari. Nini kinakataliwa?',
      options: {
        all: 'Kazi zote, pamoja na mizigo iliyo tayari garini.',
        new: 'Kazi mpya: safari mpya, oda mpya na mizigo mipya.',
        nothing: 'Hakuna kinachokataliwa: kengele inasema hivyo tu, na kampuni inaendelea kufanya kazi kama awali.',
      },
      why: 'Mizigo iliyo garini inafikishwa, safari zilizokwisha uzwa zinaondoka na kilichohifadhiwa, na oda zilizokwisha wekwa bado ni zako kufikisha.',
    },
    who: {
      ask: 'Kampuni yako imesimamishwa. Unaweza kuona ni mfanyakazi gani wa SeeBuyGet aliyeisimamisha?',
      options: {
        bell: 'Ndiyo: kengele inamtaja.',
        yes: 'Ndiyo, kwenye skrini ya mwanzo kando ya sababu, pamoja na siku iliposimamishwa.',
        no: 'Hapana: unasoma maneno yake, si jina lake.',
      },
      why: 'Aliyeisimamisha anahifadhiwa mahali ambapo wafanyakazi wa SeeBuyGet pekee wanasoma. Kujibu, iandikie SeeBuyGet kutoka kwenye msaada.',
    },
    orders: {
      ask: 'Oda ambazo mshirika alikupa ziliondolewa wakati kampuni yako ilikuwa imesimamishwa. Zinakuwaje unaporuhusiwa kufanya kazi tena?',
      options: {
        gone: 'Hazirudi zenyewe.',
        back: 'Zinarudi kwako zenyewe, kwa mpangilio ambao zilitolewa mara ya kwanza.',
        kept: 'Zilikusubiri muda wote.',
      },
      why: 'Kampuni iliyozitoa inaweza kuzitoa tena.',
    },
    shift: {
      ask: 'Nani anaanza zamu ya dereva?',
      options: {
        office: 'Ofisi, kutoka Zamu, gari likishachaguliwa.',
        driver: 'Dereva, kwa PIN yake mwenyewe.',
        either: 'Yeyote kati yao: atakayetangulia.',
      },
      why: 'Unachagua gari lake chini ya Zamu na anaambiwa. Hakuna anayeanza zamu kwa niaba ya mtu mwingine.',
    },
    takeoff: {
      ask: 'Unataka kumwondoa dereva kwenye kampuni yako. Anabeba mojawapo ya mizigo yako. Unaweza lini?',
      options: {
        now: 'Mara moja: mzigo unaondoka pamoja naye.',
        after: 'Mzigo ukishafikishwa au kurudishwa.',
        office: 'Mara moja: mzigo unarudi ofisini wenyewe, na unampa dereva mwingine.',
      },
      why: 'Dereva anayebeba mojawapo ya mizigo yako, au aliye kwenye mojawapo ya safari zako, anaondolewa pale tu mzigo umefikishwa au kurudishwa na mtu mwingine yuko kwenye safari.',
    },
    badgephoto: {
      ask: 'Ulituma picha mpya ya beji kwa ajili ya dereva. Kaunta zinaionyesha lini?',
      options: {
        sent: 'Mara tu unapoituma.',
        driver: 'Dereva akishaikubali kwenye programu yake mwenyewe.',
        checked: 'SeeBuyGet ikishailinganisha na kitambulisho cha dereva.',
      },
      why: 'Hadi hapo kaunta zinaonyesha picha ya awali, au hakuna. Picha ambayo hakuna aliyeilinganisha inaweza kuwa uso wa mtu yeyote.',
    },
    wrongcodes: {
      ask: 'Kengele yako inasema misimbo mitano isiyo sahihi ilijaribiwa kwa beji ya mmoja wa madereva wako. Unafanya nini?',
      options: {
        call: 'Kama hukutarajia hilo, mpigie dereva simu.',
        new: 'Mtengenezee beji mpya chini ya Madereva, na uichapishe aibebe.',
        stop: 'Mwondoe kwenye kampuni.',
      },
      why: 'Beji tayari ina msimbo mpya: kengele inasema ni ya nani, na msimbo wa tano uliandikwa wapi. Dereva anafungua “Onyesha beji yangu” tena.',
    },
    partner: {
      ask: 'Unatoa oda kwa washirika wako. Nani anaibeba?',
      options: {
        cheapest: 'Mshirika anayeomba bei ya chini zaidi.',
        first: 'Mshirika wa kwanza kuichukua.',
        you: 'Mshirika unayemchagua kati ya waliojibu.',
      },
      why: 'Washirika wako wote wanaulizwa kwa wakati mmoja; wa kwanza kuchukua oda ndiye anayeibeba. Wewe unabaki msafirishaji ambaye mtumaji wako wa mzigo aliagiza kutoka kwake.',
    },
    price: {
      ask: 'Nani anashughulikia pesa kati ya kampuni yako na mshirika anayebeba mojawapo ya oda zako?',
      options: {
        sbg: 'SeeBuyGet, kutoka kwa kile mtumaji wa mzigo alicholipa.',
        shipper: 'Mtumaji wa mzigo anamlipa mshirika moja kwa moja.',
        you: 'Wewe na mshirika, kati yenu.',
      },
      why: 'Bei kati yako na mshirika, au msafirishaji kutoka ubaoni, ni yako kukubaliana na kulipa. SeeBuyGet haishughulikii.',
    },
    assign: {
      ask: 'Mzigo umewekwa ili mtumaji akubaliane bei. Unaweza kumpa dereva kutoka Ugawaji wa mizigo?',
      options: {
        yes: 'Ndiyo, kwa bei ambayo mzigo unaonyesha sokoni.',
        no: 'Hapana: dereva anaweza kumtumia mtumaji wa mzigo bei kutoka kwenye ubao wake mwenyewe.',
        office: 'Ndiyo, kwa bei ambayo ofisi inaiandika.',
      },
      why: 'Ofisi haiwezi kamwe kumpa dereva kile ambacho dereva asingeweza kukubali mwenyewe. Mzigo wa kukubaliana bei unajibiwa kwa bei.',
    },
    booked: {
      ask: 'Chini ya Mapato, kuna tofauti gani kati ya “Zimeandikwa” na “Zimelipwa”?',
      options: {
        same: 'Hakuna: ni maneno mawili ya pesa zilizokufikia.',
        bank: '“Zimeandikwa” maana yake tayari ziko benki kwako.',
        differ: '“Zimeandikwa” ni deni lililoandikwa; “Zimelipwa” maana yake pesa zimetoka.',
      },
      why: '“Zimeandikwa” maana yake mtandao umeandika kiasi unachoudai. “Zimelipwa” maana yake njia ya malipo imethibitisha kwamba pesa zimetoka.',
    },
  },
};
