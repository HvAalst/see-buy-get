import type { TrainingWords } from '../training.types';

/** The Store app's lesson for somebody who sells in a chat, in Kiswahili: a translation of store-selling.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Uza kwenye chat: kutoka kiungo chako hadi pesa zako',
  summary: 'Unauza kwenye Telegram, TikTok, Instagram au WhatsApp. Jifunze jinsi ya kutengeneza kiungo cha oda, kukabidhi kifurushi, kuona pesa zako kwanza, na kupata bidhaa zilizorudi ambazo mnunuzi hakuzitaka.',
  pages: {
    ready: {
      title: 'Kabla ya oda yako ya kwanza',
      body: 'Mambo mawili yanahitajika mara moja. Wanunuzi lazima wajue mahali pa kukulipa: wanakulipa moja kwa moja, na SeeBuyGet haipokei wala haishikilii pesa hizi kamwe. Na wafanyakazi wetu wanaangalia picha ya ID yako mara moja, kwa sababu wanunuzi wako wanakuamini kwa pesa zao.',
      steps: [
        'Fungua “Duka langu” kisha gusa “Mahali wanunuzi wanakulipa”.',
        'Andika nambari unayolipwa nayo au IBAN yako, au ongeza msimbo wako wa QR: “Jinsi ya kulipwa kwa msimbo wa QR” inakuonyesha jinsi. Gusa “Hifadhi”. Lipa kiasi kidogo kwenye nambari hiyo mara moja, ujue kwamba ni sahihi.',
        'Gusa “ID yako”. Piga picha ya kadi ya kitambulisho, pasipoti au leseni ya udereva. Unaweza kuficha nambari. Gusa “Itume”.',
      ],
      remember: 'Hakuna mtu kutoka SeeBuyGet anayeomba PIN au nenosiri la benki yako au pochi yako kamwe.',
    },
    link: {
      title: 'Tengeneza kiungo cha oda',
      body: 'Kiungo cha oda ni ukurasa mdogo wa kitu kimoja unachouza: picha, bei yako, na maduka ambako mnunuzi anaweza kuchukua. Mnunuzi hahitaji programu. Unaweza kutengeneza kiungo tunapoendelea kuangalia ID yako; kinapokea oda baada ya hapo.',
      steps: [
        'Gusa “Kiungo kipya”. Weka picha ya kitu chenyewe, sema ni nini, kisha andika bei yako.',
        'Chagua ukubwa mdogo zaidi unaoingia kikiwa kimefungwa. Gusa “Ifuatayo: itakavyokwenda”.',
        'Chagua duka ambako unakabidhi, nani analipa usafirishaji, kama mnunuzi anaruhusiwa kuangalia kwanza, na nani anaweza kukiona: kila mtu kwenye ukurasa wako, au anayepata kiungo pekee.',
        'Gusa “Tengeneza kiungo changu”, kisha “Nakili ujumbe”. Bandika kwenye chat yako au chini ya video yako. Kwa status, gusa “Tengeneza picha ya status yangu”.',
      ],
      remember: 'Watu wengi zaidi huagiza wanaporuhusiwa kuangalia kwanza na kulipa baadaye.',
    },
    handin: {
      title: 'Mtu ameagiza: ikabidhi',
      body: 'Simu yako inakuambia kuhusu kila oda. Funga bidhaa na uzilete dukani ulilochagua, ndani ya siku 7. Baada ya hapo oda inaghairiwa yenyewe. Unalipa usafirishaji kwenye kaunta, hata kama mnunuzi ndiye hatimaye analipa: analipa kwako, pamoja na bei yako.',
      steps: [
        'Kwenye “Oda”, fungua oda. Inaonyesha msimbo.',
        'Onyesha msimbo huo kwenye kaunta na ulipe usafirishaji hapo.',
        'Huwezi kuituma? Gusa “Siwezi kutuma hii”, kisha mwambie mnunuzi wako kwa nini kwenye chat.',
      ],
      remember: 'Ikabidhi ndani ya siku 7, kwa msimbo wa oda hiyo.',
    },
    tell: {
      title: 'Iko dukani: mwambie mnunuzi wako',
      body: 'Tunakujulisha kifurushi kikiwa kwenye duka la mnunuzi. Hatutumi ujumbe wa maandishi kwa mnunuzi wako. Wewe ndiye unayefanya hivyo, kwenye chat mnayozungumza tayari.',
      steps: [
        'Fungua oda kisha gusa “Nakili ujumbe”.',
        'Bandika kwenye chat yako. Unasema ni duka gani, na una kiungo cha ukurasa wa mnunuzi mwenyewe.',
        'Mnunuzi anaenda dukani, anaangalia bidhaa ukiruhusu, kisha anakulipa hapo.',
      ],
      remember: 'Mnunuzi wako anasikia kutoka kwako, kwenye chat yako mwenyewe.',
    },
    money: {
      title: 'Angalia kwenye akaunti yako mwenyewe kwanza',
      body: 'Mnunuzi yuko kwenye kaunta na anasema kwamba amelipa. Duka linashika kifurushi hadi useme kwamba pesa zimefika. Kwa hiyo angalia sasa, na uangalie mahali sahihi: benki yako mwenyewe au pochi yako. Picha ya malipo ni rahisi kutengeneza, na ujumbe unaweza kuwa wa uongo.',
      steps: [
        'Fungua oda. Soma kiasi ambacho mnunuzi anapaswa kukulipa.',
        'Fungua benki yako mwenyewe au pochi yako, kisha utafute kiasi hicho.',
        'Kipo? Gusa “Pesa zimefika”. Mnunuzi anapata kifurushi, na hilo haliwezi kurudishwa nyuma.',
        'Hakipo? Gusa “Sioni bado”. Mnunuzi anasoma hilo, na anaweza kuangalia tena upande wake.',
      ],
      remember: 'Sema kwamba zimefika tu ukiziona kwenye akaunti yako mwenyewe, si kwa sababu ya picha.',
    },
    back: {
      title: 'Mnunuzi hakuitaka',
      body: 'Mnunuzi anaweza kusema hapana kwenye kaunta, na hapo halipi chochote. Au hakuna anayekuja kwa wakati. Bidhaa bado ni zako, na zinasubiri dukani hapo hadi uchague jinsi ya kuzipata tena.',
      steps: [
        'Fungua oda. Inasema kwa nini mnunuzi hakuitaka.',
        'Chagua “Irudishe kwenye …”, pamoja na bei karibu nayo, au “Naichukua kwenye …”.',
        'Utapata msimbo. Onyesha msimbo huo kwenye kaunta ambako unachukua bidhaa.',
      ],
      remember: 'Chagua mapema: duka halihifadhi bidhaa milele.',
    },
  },
  scenes: {
    picture: {
      situation: 'Marta aliuza gauni. Mnunuzi wake yuko dukani na anatuma picha kwenye chat: malipo ya kiasi sahihi. Programu inamuuliza Marta kama pesa zimefika. Watu wanamsubiri mnunuzi nyuma yake.',
      options: {
        here: {
          say: 'Gusa “Pesa zimefika”: picha inaonyesha kiasi sahihi.',
          then: 'Mnunuzi anaondoka na gauni. Picha ilikuwa ya uongo, hakuna pesa inayokuja, na hilo haliwezi kurudishwa nyuma.',
        },
        look: {
          say: 'Fungua benki yake mwenyewe au pochi yake, tafuta kiasi, kisha ujibu.',
          then: 'Inachukua dakika moja. Anaona kama pesa zimefika kweli, na anasema hivyo kwenye programu. Mnunuzi mwaminifu anapata kifurushi chake mara moja.',
        },
        leave: {
          say: 'Usifanye chochote. Duka litajua la kufanya.',
          then: 'Duka haliwezi kuona akaunti yake. Mnunuzi anaendelea kusubiri, na baada ya nusu saa wafanyakazi wetu wanapaswa kuliangalia.',
        },
      },
      rule: 'Wewe peke yako ndiye unayeweza kuona akaunti yako. Angalia hapo kwanza, kisha jibu mara moja: kuna mtu anasubiri.',
    },
    quiet: {
      situation: 'Viatu vya Yonas viko dukani tangu jana. Yonas bado hajaja.',
      options: {
        tell: {
          say: 'Fungua oda, nakili ujumbe na ubandike kwenye chat na Yonas.',
          then: 'Yonas hakujua kwamba viatu viko pale. Ujumbe unasema ni duka gani, na Yonas anakuja siku hiyo hiyo.',
        },
        wait: {
          say: 'Subiri. SeeBuyGet imemwambia Yonas kwa ujumbe wa maandishi.',
          then: 'Hatutumi ujumbe wa maandishi kwa wanunuzi. Yonas anaangalia ukurasa wake tu anapokumbuka, na siku zinapita.',
        },
        fetch: {
          say: 'Nenda dukani na uchukue viatu leo.',
          then: 'Duka haliwezi kuvirudisha bado: vinawekwa kwa ajili ya Yonas hadi muda wa kuvichukua uishe.',
        },
      },
      rule: 'Mwambie mnunuzi wako mwenyewe, kwenye chat. Uliza tena mara moja anapokosa kuja.',
    },
    caller: {
      situation: 'Mtu anampigia Marta simu: “Ninatoka SeeBuyGet. Kuna malipo yako yaliyokwama. Nipe PIN ya pochi yako, kisha nitayatoa.”',
      options: {
        pin: {
          say: 'Mpe PIN, ili pesa zifike.',
          then: 'Mpigaji anatoa pesa zote kwenye pochi yake. Hakukuwa na malipo yaliyokwama: wanunuzi wake wanamlipa moja kwa moja.',
        },
        ask: {
          say: 'Mpe tarakimu mbili za kwanza tu, ili kuona kama mpigaji ni mwaminifu.',
          then: 'Kila tarakimu inamsaidia mwizi. Mpigaji mwaminifu haombi hata moja.',
        },
        end: {
          say: 'Kata simu, kisha uandikie SeeBuyGet kupitia Msaada kwenye programu.',
          then: 'Pesa zake ziko salama, na tunaweza kuwaonya wengine. Hatushikilii pesa za muuzaji kamwe, kwa hiyo haziwezi kukwama kwetu.',
        },
      },
      rule: 'SeeBuyGet haiombi PIN, nenosiri wala msimbo kamwe. Yeyote anayeomba mojawapo yake si sisi.',
    },
    unwanted: {
      situation: 'Mnunuzi aliangalia mkoba kwenye kaunta na kusema kwamba si kama kwenye picha. Marta hakubaliani. Mkoba bado uko dukani.',
      options: {
        force: {
          say: 'Liambie duka litoe mkoba baada tu ya mnunuzi kulipa.',
          then: 'Marta aliruhusu kuangalia kwanza, kwa hiyo mnunuzi anaweza kusema hapana kwenye kaunta. Duka haliwezi kumlazimisha mtu yeyote kulipa.',
        },
        choose: {
          say: 'Fungua oda, soma kwa nini, kisha uchague jinsi mkoba utakavyorudi.',
          then: 'Mkoba unarudi kwenye duka alikoukabidhi, au anauchukua mahali ulipo. Anapiga picha nzuri zaidi kwa kiungo kijacho, na anauuza tena.',
        },
        leave: {
          say: 'Acha mkoba dukani hadi mnunuzi mwingine aje kuuchukua.',
          then: 'Duka halimuuzii, na halihifadhi bidhaa milele. Kadiri anavyosubiri, ndivyo inavyokuwa vigumu kupata mkoba tena.',
        },
      },
      rule: 'Bidhaa ambazo mnunuzi hakuzichukua bado ni zako. Fungua oda na uchague jinsi zitakavyorudi.',
    },
  },
  questions: {
    who: {
      ask: 'Mnunuzi analipa bidhaa. Ni nani anapata pesa hizo?',
      options: {
        sbg: 'SeeBuyGet inazihifadhi kwa ajili yako hadi kifurushi kichukuliwe.',
        you: 'Wewe, moja kwa moja, kwenye nambari yako mwenyewe.',
        shop: 'Duka, ambalo litakulipa baadaye.',
      },
      why: 'Wanunuzi wanakulipa moja kwa moja. SeeBuyGet wala duka hawashikilii pesa za bidhaa kamwe.',
    },
    delivery: {
      ask: 'Unakabidhi kifurushi. Nani analipa usafirishaji kwenye kaunta?',
      options: {
        buyer: 'Mnunuzi, kabla hujakikabidhi.',
        nobody: 'Hakuna: usafirishaji unalipwa kifurushi kinapochukuliwa.',
        you: 'Wewe. Mnunuzi akilipa usafirishaji, analipa kwako pamoja na bei yako.',
      },
      why: 'Usafirishaji hulipwa kila wakati unapokabidhi kifurushi. Kiungo chako kinasema kama mnunuzi atakurudishia.',
    },
    proof: {
      ask: 'Unaangalia nini kabla ya kugusa “Pesa zimefika”?',
      options: {
        account: 'Benki yako mwenyewe au pochi yako.',
        picture: 'Picha ya malipo ambayo mnunuzi wako anakutumia kwenye chat.',
        word: 'Kile ambacho duka linasema.',
      },
      why: 'Picha inaweza kutengenezwa na mtu yeyote, na duka haliwezi kuona akaunti yako. Akaunti yako mwenyewe ndiyo inayokuambia ukweli.',
    },
    days: {
      ask: 'Mtu ameagiza kwa kiungo chako. Una muda gani wa kukabidhi kifurushi?',
      options: {
        month: 'Mwezi mmoja.',
        seven: 'Siku 7.',
        open: 'Muda unaotaka: oda inabaki wazi hadi uikabidhi.',
      },
      why: 'Baada ya siku 7 oda inaghairiwa yenyewe, na mnunuzi wako anaisoma kwenye ukurasa wake.',
    },
    told: {
      ask: 'Kifurushi kiko kwenye duka la mnunuzi wako. Nani anamwambia mnunuzi?',
      options: {
        you: 'Wewe, kwenye chat yako.',
        text: 'SeeBuyGet, kwa ujumbe wa maandishi kwenye simu ya mnunuzi.',
        call: 'Duka linampigia simu.',
      },
      why: 'Sisi tunakujulisha. Unatuma ujumbe kutoka kwenye oda kwa mnunuzi wako, kwenye chat mnayozungumza.',
    },
    look: {
      ask: 'Ulichagua “Ndiyo, angalia kwanza, kisha ulipe”. Mnunuzi wako analipa lini?',
      options: {
        order: 'Anapoagiza.',
        counter: 'Kwenye kaunta, baada ya kuangalia.',
        home: 'Nyumbani, siku chache baada ya kuondoka nacho.',
      },
      why: 'Wanaangalia kwenye kaunta na kukulipa hapo. Kifurushi kinatoka dukani tu baada ya wewe kusema kwamba pesa zimefika.',
    },
    change: {
      ask: 'Unabadilisha nambari ambayo wanunuzi wanakulipia. Wanunuzi wanaona mpya lini?',
      options: {
        once: 'Mara moja.',
        never: 'Kamwe: nambari uliyoandika kwanza inabaki muda wote unaouza.',
        day: 'Siku moja baadaye.',
      },
      why: 'Siku hiyo ipo kukulinda. Mtu mwingine akiibadilisha, unapata muda wa kuiona na kuirekebisha.',
    },
    id: {
      ask: 'Picha ya ID yako inafanyiwa nini?',
      options: {
        deleted: 'Wafanyakazi wetu wanaiangalia mara moja, kisha inafutwa.',
        shown: 'Wanunuzi wako wanaiona kwenye ukurasa wa kila kiungo unachotengeneza.',
        kept: 'Tunaiweka muda wote unaouza.',
      },
      why: 'Tunaangalia mara moja, tunaamua, na kufuta picha. Wanunuzi hawaioni kamwe.',
    },
    five: {
      ask: 'Wewe ni mpya, na unaweza kuwa na oda 5 zilizo wazi kwa wakati mmoja. Kikomo hicho kinaondoka lini?',
      options: {
        pay: 'Ukilipia kikomo hicho.',
        three: 'Chenyewe, baada ya oda 3 kwenda vizuri.',
        always: 'Kamwe: kila muuzaji anacho, hata akiuza nasi kwa muda gani.',
      },
      why: 'Muuzaji mpya huanza kidogo. Baada ya oda 3 zilizokwenda vizuri, unaweza kuwa na oda nyingi unavyotaka zilizo wazi.',
    },
  },
};
