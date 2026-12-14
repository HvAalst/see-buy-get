import type { TrainingWords } from '../training.types';

/** The Fleet app, module 1, in Swahili: a translation of fleet-manager.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kuendesha ofisi ya kampuni ya magari: madereva, magari na hati',
  summary: 'Madereva na magari yako yanafanya kazi kwa tarehe na stika unazorekodi. Rekodi hati kutokana na kile ulichosoma tu, endeleza kazi wafanyakazi wanaposimamisha kazi mpya, mweke mtu mwingine kwenye safari kabla dereva hajaondoka, mwache dereva aliyechoka apumzike, na upige simu kabla ya kubahatisha.',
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
