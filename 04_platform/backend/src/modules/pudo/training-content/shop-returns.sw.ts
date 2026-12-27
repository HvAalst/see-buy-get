import type { TrainingWords } from '../training.types';

/** The Shop app, module 2, in Kiswahili: a translation of shop-returns.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kifurushi ambacho hakuna anayekichukua, na kifurushi kinachorudi',
  summary: 'Kinachotokea kwa kifurushi kinachokaa kwenye rafu yako kupita muda wake wa bure, mpokeaji anachoweza kujibu, unachochukua na kubaki nacho, na jinsi ya kushughulikia bidhaa zinazorudi kwa mtumaji wake au zilizokataliwa mlangoni.',
  pages: {
    free: {
      title: 'Siku tatu za bure kwenye rafu yako',
      body: 'Kifurushi cha kuchukuliwa kinakaa bure kwenye rafu yako kwa siku tatu tangu kinapowekwa hapo. Mpokeaji wake anaambiwa kwenye programu yake ya SeeBuyGet, na anakumbushwa mara moja zaidi baada ya siku moja. Hakuna anayetumiwa ujumbe mfupi (SMS) kamwe kuhusu kifurushi. Baada ya siku tatu muda wa bure umepita, na kifurushi bado ni mali ya mpokeaji wake.',
      steps: [
        'Fungua “Toa”. “Vinasubiri kuchukuliwa” inaorodhesha kila kifurushi kilicho kwenye rafu yako, pamoja na rafu yake na tangu lini.',
        'Kifurushi kilichopita siku zake tatu kinasema “kimepita muda wa bure”.',
        'Juu ya programu vinahesabiwa pia, kwa mfano “2 vimesubiri muda mrefu mno”.',
      ],
      remember: 'Siku tatu ni bure; baada ya hapo kifurushi kinaendelea kusubiri, na bado ni mali ya mpokeaji wake.',
    },
    late: {
      title: 'Kuchukuliwa kwa kuchelewa: siku za ziada kwanza',
      body: 'Baada ya muda wa bure hakuna kinachoondolewa: kifurushi kinabaki mahali pake, na msimbo wa mpokeaji bado unakifungua. Kuanzia hapo kila siku kinayosubiri inagharimu kiasi kidogo kilichowekwa na SeeBuyGet, kwa siku 14 zaidi na kamwe si zaidi ya gharama ya safari ya kifurushi. Programu ya mpokeaji inamwonyesha kiasi hichohicho. Anakulipa taslimu, na duka lako linabaki nacho: hakikatwi kwenye float yako. Skrini ikiuliza “Inalipwa vipi?”, wanaweza kulipa pia kwa simu au msimbo wa QR, na pesa zinaingia kwenye salio lako.',
      steps: [
        'Omba msimbo, uchanganue au uuandike, na uguse “Tafuta kifurushi”, kama kawaida.',
        'Juu ya kitufe cha kukabidhi skrini inasema “Chukua … kwa siku za ziada”.',
        'Chukua kiasi hicho taslimu kwanza. Ni cha duka lako kubaki nacho.',
        'Kisha kabidhi kifurushi: “Kabidhi — kila kitu kiko sawa”, au “Thibitisha makabidhiano” kwa msimbo wa tarakimu nne.',
      ],
      remember: 'Mpokeaji aliyechelewa bado anachukua kwa msimbo wake; pesa ya siku za ziada inakuja kwanza.',
    },
    word: {
      title: 'Neno kutoka kwako',
      body: 'Mtandao unamkumbusha mpokeaji mara moja ndani ya siku za bure, unamwambia muda wa bure unapoisha, na unamwambia tena kabla kifurushi hakijaenda kwa wafanyakazi wa SeeBuyGet. Katikati ya hapo ni wewe. Kando ya kila kifurushi chini ya “Vinasubiri kuchukuliwa” kuna “Ujumbe”: unamwandikia mteja ndani ya SeeBuyGet. Unamfikia tu mteja aliyeingia kwenye programu ya SeeBuyGet kwa nambari ya simu aliyoitoa; kama hakuna wa kufikiwa, programu inasema hivyo.',
      steps: [
        'Tafuta kifurushi chini ya “Vinasubiri kuchukuliwa”: kilichosubiri muda mrefu zaidi kiko juu.',
        'Gusa “Ujumbe” kando yake, na useme unafungua lini, au kwamba kimekaa hapa kwa muda.',
        'Usiandike msimbo kwenye ujumbe kamwe: mpokeaji ana msimbo wake kwenye programu yake mwenyewe.',
      ],
      remember: 'SeeBuyGet haitumi kamwe ujumbe mfupi (SMS) kuhusu kifurushi: unaandika kupitia programu.',
    },
    answers: {
      title: 'Mpokeaji anachoweza kujibu',
      body: 'Muda wa bure ukiisha, mpokeaji anapata taarifa kwenye programu yake ya SeeBuyGet: “Muda wako wa kuchukua umeisha”. Inamwambia kwamba kifurushi bado ni chake, inasema kukihifadhi kumegharimu kiasi gani hadi sasa, na inampa majibu manne.',
      steps: [
        '“Ninakuja — nishikilie”: siku tatu zaidi, bure mara ya kwanza. Mara ya pili, siku hizo zinalipwa kwenye kaunta yako. Kwa njia yoyote ile, duka lako linalipwa kwa siku za ziada zilizohesabiwa hadi hapo.',
        '“Mtu mwingine atakichukua”: mpokeaji anamtaja mtu na kumpa msimbo unaoanza na COL-. Msimbo huo unakifungua kifurushi, na msimbo wa mpokeaji mwenyewe pia.',
        '“Sikitaki”: mpokeaji anakiacha kifurushi. Kinabaki mahali pake hadi wafanyakazi wa SeeBuyGet wakifunge, na kengele yako inakuambia.',
        '“Sikuwahi kuagiza hiki”: wafanyakazi wa SeeBuyGet wanaambiwa, na wanalichunguza. Kifurushi hakijaachwa, na kinabaki mahali pake.',
      ],
      remember: 'Mpokeaji ajibu nini, kifurushi kinabaki mahali pake hadi kichukuliwe au wafanyakazi wakifunge.',
    },
    giveup: {
      title: 'Hakuna mwingine anayeweza kukiacha',
      body: 'Bidhaa ni mali ya mtu zilizokusudiwa. Ni mtu huyo tu anayeweza kuziacha, kwenye programu yake mwenyewe: si mtumaji, si duka la mtandaoni, na si wewe. Kifurushi kilichoachwa kinaingia kwenye orodha ambayo wafanyakazi wa SeeBuyGet wanaishughulikia, na pia kifurushi ambacho mpokeaji wake hajajibu kwa siku 14 baada ya muda wa bure. Wanakifunga kwa kufuata sheria za nchi yako, na duka lako linalipwa kwa siku lilizokihifadhi. Kisha taarifa yao inasema la kufanya na sanduku: kama kanuni ya nchi yako kwa bidhaa kama hizo bado haiko kwenye SeeBuyGet, kiache mahali pake, bado ni mali ya mwenyewe; kama iko, kimpe dereva anayefuata anayepeleka mfuko kwenye kituo, ukikichanganua kwake kwenye “Kabidhi kwa basi”, au kiweke kando hadi wafanyakazi wakichukue. Kengele yako inakuambia katika kila hatua, na kila taarifa inafungua mahali unapolifanya.',
      steps: [
        'Acha kifurushi mahali pake hadi kitoke kwenye “Vinasubiri kuchukuliwa”.',
        'Usikiuze kamwe, usikifungue, usikitupe wala usimkabidhi mtu yeyote bila msimbo.',
        'Mtu kwenye kaunta yako anasema hakitaki kifurushi chake? Muda wake wa bure ukishaisha, anajibu taarifa kwenye programu yake mwenyewe ya SeeBuyGet, chini ya Vifurushi vyangu.',
        'Wafanyakazi wanapokifunga, fanya na sanduku kile taarifa yao inasema, na si kingine.',
      ],
      remember: 'Ni mwenyewe tu anayeweza kukiacha kifurushi, na ni wafanyakazi wa SeeBuyGet tu wanaokifunga.',
    },
    closed: {
      title: 'Kufunga kwa sasa kunasimamisha saa',
      body: 'Duka lako likiwa limefungwa kwa “Funga kwa sasa”, hakuna anayeweza kuchukua, kwa hiyo siku za bure za vifurushi vilivyo kwenye rafu yako zinaacha kuhesabika, na hakuna siku za ziada zinazohesabiwa. Wateja na mabasi yanaacha kutumwa kwako, na wapokeaji wa vifurushi vilivyo kwenye rafu yako wanaambiwa. Ukifungua tena, muda uliokuwa umefunga unaongezwa tena.',
      steps: [
        'Kwenye “Duka langu”, gusa “Funga kwa sasa”, kisha “Ndiyo, funga kwa sasa”.',
        'Vitunze salama vifurushi vilivyo kwenye rafu yako ukiwa umefunga: vinabaki jukumu lako.',
        'Ukirudi kazini, gusa “Fungua duka tena”: siku za bure zinaendelea pale zilipoishia.',
      ],
      remember: 'Funga kwenye programu, si mlango tu: hapo saa inasimama kwa wateja wako.',
    },
    wayback: {
      title: 'Bidhaa zinazorudi kwa mtumaji wake',
      body: 'Wafanyakazi wa SeeBuyGet wakikiondoa kifurushi cha mtu kwenye kituo, kinarudi kwenye duka kilipokabidhiwa, kwa nambari mpya kwenye lebo mpya. Kinaelekezwa kwa mtumaji wake, anayekichukua kwa msimbo wa tarakimu nne kutoka kwenye programu yake ya SeeBuyGet, na kulipa gharama ya kurudi kwake taslimu kwenye kaunta yako. Kifurushi cha duka la mtandaoni kilichositishwa kwenye kituo kinaweza kurudi vivyo hivyo: duka la mtandaoni linakilipia, na linakichukua kwa msimbo wake lenyewe. Skrini ikiuliza “Inalipwa vipi?”, toa kwanza simu au msimbo wa QR: pesa hizo zinakwenda kwa SeeBuyGet yenyewe, na hupokei taslimu.',
      steps: [
        'Andika msimbo wa tarakimu nne wa mtumaji kwenye “Toa” na uguse “Tafuta kifurushi”; kisha changanua lebo ya kifurushi na uguse “Tafuta kifurushi” tena.',
        'Skrini inasema “Chukua … taslimu: gharama ya kurudi kwake”. Chukua pesa hizo kwanza.',
        'Kiasi hicho kinakatwa kwenye float yako unapokabidhi kifurushi. Float yako ikiwa ndogo mno, programu inakuomba uongeze salio kwanza.',
        'Hakikisha msimbo na uguse “Thibitisha makabidhiano”.',
      ],
      remember: 'Bidhaa zinazorudi zinakabidhiwa kama kifurushi kingine chochote: msimbo, na pesa kwanza.',
    },
    refused: {
      title: 'Mzigo uliokataliwa mlangoni: mtumaji anaamua',
      body: 'Mzigo uliouweka kutoka kwenye kaunta yako unaweza kukataliwa kwenye mlango wa mpokeaji, wote au sehemu yake. Bidhaa ni za mtumaji, kwa hiyo mtumaji anaamua ziende wapi na analipia usafiri; kwa mzigo uliouweka wewe, huyo ni duka lako. Dereva anabaki na bidhaa hadi utakaposema. Bila jibu ndani ya saa 48, zinarudishwa pale zilipochukuliwa, kwa gharama yako.',
      steps: [
        'Fungua “Mizigo”. Mzigo unasema “Imekataliwa mlangoni: sema bidhaa ziende wapi kufikia …”.',
        'Kama uliuweka kwa ajili ya mteja, muulize bidhaa ziende wapi.',
        'Chagua “Rudisha hadi …”, “Kwenda mahali pengine” au “Ziache”. Zikirudi au zikienda kwingine, dereva anazibeba kama mzigo mpya kwa bei ya gari lake.',
        'Thibitisha kwenye dirisha: “Zirudishwe”, “Zipeleke huko” au “Ziache”. Zikiachwa, mpokeaji anaweza kubaki nazo, au msafirishaji anaziondoa kwa gharama yako.',
      ],
      remember: 'Bidhaa zilizokataliwa: mtumaji anaamua ziende wapi, na analipia usafiri.',
    },
  },
  scenes: {
    late: {
      situation: 'Amina anakuja kuchukua kifurushi chake siku tano baada ya kuwekwa kwenye rafu yako, akiwa na msimbo wake. Skrini inasema “Chukua … kwa siku za ziada”, pamoja na kiasi. Anasema hakuna aliyemwambia, na anakuomba uache.',
      options: {
        waive: {
          say: 'Kabidhi kifurushi na uziache siku za ziada.',
          then: 'Rekodi inasema siku za ziada zililipwa kwenye kaunta yako, kwa hiyo hakuna atakayelilipa duka lako baadaye. Pesa hizo zimepotea kwako tu.',
        },
        cash: {
          say: 'Chukua kiasi kilicho kwenye skrini taslimu, kisha kabidhi kifurushi.',
          then: 'Amina analipa kile programu yake mwenyewe ilichomwonyesha, na duka lako linabaki nacho. Kifurushi chake kilikuwa salama mahali pake muda wote.',
        },
        gone: {
          say: 'Mwambie kifurushi si chake tena, kwa sababu muda wa bure umeisha.',
          then: 'Hilo si kweli: bidhaa bado ni zake, na msimbo wake bado unakifungua kifurushi. Anaondoka bila kilicho chake.',
        },
      },
      rule: 'Baada ya muda wa bure kifurushi bado ni cha mpokeaji. Chukua pesa ya siku za ziada kwanza, kisha kabidhi.',
    },
    throw: {
      situation: 'Kifurushi kimekaa mahali pake kwa wiki tatu, kimepita muda wa bure. Rafu yako karibu imejaa. Jirani anakuambia maduka huwa yanauza vifurushi kama hivyo, au kuvitupa.',
      options: {
        keep: {
          say: 'Kiache mahali pake. Kinatoka tu kwa msimbo wake, au wafanyakazi wa SeeBuyGet wakikifunga.',
          then: 'Bidhaa zinabaki salama kwa mwenyewe. Mpokeaji akikiacha, au asipojibu kamwe, kinaenda kwa wafanyakazi wa SeeBuyGet. Wafanyakazi wanakifunga kwa kufuata sheria za nchi yako na kulilipa duka lako kwa siku lilizokihifadhi.',
        },
        sell: {
          say: 'Kiuze, na ubaki na pesa kwa ajili ya nafasi.',
          then: 'Bidhaa hazikuwahi kuwa zako. Rekodi inaonyesha kifurushi kilikuwa mahali pako, na duka lako linawajibika kwake.',
        },
        open: {
          say: 'Kifungue uone kama kinastahili kuhifadhiwa.',
          then: 'Umefungua kifurushi cha mtu mwingine. Chochote kitakachokosekana baadaye ni jukumu la duka lako.',
        },
      },
      rule: 'Kifurushi ambacho hakuna anayekichukua bado ni cha mtu. Kinabaki mahali pake hadi kichukuliwe au wafanyakazi wa SeeBuyGet wakifunge.',
    },
    proxy: {
      situation: 'Jirani anakuja kuchukua kifurushi cha Amina. Anasema Amina alimtaja kwenye programu yake, na anaonyesha msimbo unaoanza na COL-.',
      options: {
        refuse: {
          say: 'Kataa: ni Amina tu anayeweza kuchukua kifurushi chake mwenyewe.',
          then: 'Amina alimtaja mtu huyu kwenye programu yake, na msimbo ulitengenezwa kwa ajili yake. Anaondoka bila kifurushi, na kinasubiri zaidi kwenye rafu yako.',
        },
        phone: {
          say: 'Kabidhi bila msimbo, kwa sababu anajua jina la Amina na nambari ya kifurushi.',
          then: 'Mtu yeyote anaweza kujua jina na nambari. Bila msimbo hakuna anayeweza kuonyesha nani alichukua kifurushi.',
        },
        code: {
          say: 'Andika msimbo, gusa “Tafuta kifurushi” na ukabidhi kama kawaida.',
          then: 'Msimbo unakifungua kifurushi, na rekodi inaonyesha kilichukuliwa na mtu ambaye Amina alimtaja. Pesa yoyote ya siku za ziada inachukuliwa kwanza, kama kawaida.',
        },
      },
      rule: 'Msimbo kutoka kwa mpokeaji unakifungua kifurushi kwa mtu aliyemtaja. Usikabidhi kamwe bila msimbo.',
    },
    wayback: {
      situation: 'Kifurushi cha Peter kiliondolewa kwenye kituo na kurudi kwenye duka lako. Peter anakuja na msimbo wa tarakimu nne kutoka kwenye programu yake. Skrini inasema “Chukua … taslimu: gharama ya kurudi kwake”. Peter anasema alishalipa alipokituma.',
      options: {
        cash: {
          say: 'Chukua kiasi kilicho kwenye skrini taslimu, kisha thibitisha makabidhiano.',
          then: 'Kurudi ni safari yake yenyewe, na mtumaji wake analipia. Kiasi hicho kinakatwa kwenye float yako unapokabidhi, na pesa iliyo mkononi mwako inakilipia.',
        },
        free: {
          say: 'Kabidhi bila pesa: alishalipa mara moja.',
          then: 'Float yako inakatwa gharama ya kurudi unapokabidhi, hata ulichukua nini. Inatoka mfukoni mwako mwenyewe.',
        },
        later: {
          say: 'Kabidhi, na umwache alipe atakapokuja tena.',
          then: 'Float yako inakatwa sasa. Asiporudi, pesa hizo zinapotea kwako.',
        },
      },
      rule: 'Bidhaa zinazorudi kwa mtumaji wake: chukua pesa ya kurudi kwanza, kisha msimbo na makabidhiano.',
    },
    refused: {
      situation: 'Uliweka mzigo kwenye kaunta yako kwa ajili ya mteja. Chini ya “Mizigo uliyoweka” mzigo sasa unasema “Imekataliwa mlangoni: sema bidhaa ziende wapi kufikia …”. Mteja aliyeuweka yuko kwenye kaunta yako.',
      options: {
        nothing: {
          say: 'Usifanye kitu: dereva atajaribu mlangoni tena kesho.',
          then: 'Dereva anabaki na bidhaa na kusubiri jibu. Lisipokuja kwa wakati, zinarudishwa pale zilipochukuliwa, kwa gharama yako.',
        },
        giveup: {
          say: 'Gusa “Ziache”, ili hakuna anayehitaji kulipia chochote.',
          then: 'Hakuna kinachosafirishwa, lakini mtumaji amepoteza bidhaa: mpokeaji anaweza kubaki nazo, au msafirishaji anaziondoa, na gharama yoyote ya hilo ni yako.',
        },
        ask: {
          say: 'Muulize mteja bidhaa ziende wapi, na uchague hilo kabla ya muda ulioonyeshwa.',
          then: 'Dereva anazipeleka mahali mtumaji anaposema, kama mzigo mpya kwa bei ya gari lake. Mtumaji ameamua, na analipia usafiri.',
        },
      },
      rule: 'Bidhaa zilizokataliwa ni za mtumaji: mtumaji anaamua ziende wapi, na analipia usafiri.',
    },
    closed: {
      situation: 'Kuna msiba katika familia yako na lazima ufunge kwa siku tatu. Vifurushi vitano viko kwenye rafu yako vikisubiri kuchukuliwa.',
      options: {
        away: {
          say: 'Funga mlango kwa kufuli na ubandike karatasi juu yake.',
          then: 'Programu bado inalihesabu duka lako kuwa wazi. Siku za bure za vifurushi zinaisha, siku za ziada zinaanza kuhesabiwa, na wapokeaji wanakuta mlango umefungwa.',
        },
        close: {
          say: 'Kwenye “Duka langu”, gusa “Funga kwa sasa”, kisha “Ndiyo, funga kwa sasa”.',
          then: 'Wateja na mabasi yanaacha kutumwa kwako, na siku za bure zinaacha kuhesabika. Ukifungua tena, muda uliofunga unaongezwa tena, na wapokeaji wanaambiwa.',
        },
        move: {
          say: 'Peleka vifurushi kwenye duka la rafiki karibu kwa siku hizo tatu.',
          then: 'Kifurushi kinakabidhiwa tu kwenye duka kilipotumwa: programu ya duka lile lingine haiwezi kukitoa, na bidhaa zimetoka mikononi mwako.',
        },
      },
      rule: 'Funga kwenye programu, si mlango tu: siku za bure za vifurushi vyako zinasimama hadi utakapofungua tena.',
    },
  },
  questions: {
    free: {
      ask: 'Kifurushi cha kuchukuliwa kinakaa bure kwenye rafu yako kwa muda gani?',
      options: {
        three: 'Siku tatu tangu kinapowekwa kwenye rafu.',
        seven: 'Siku saba, au zaidi mpokeaji akiomba muda zaidi.',
        one: 'Siku moja, kisha kinarudi kwa mtumaji wake.',
      },
      why: 'Muda wa bure ni siku tatu tangu kifurushi kiwe kwenye rafu yako. Baada ya hapo bado ni cha mpokeaji, na kila siku ya ziada inagharimu kidogo.',
    },
    remind: {
      ask: 'Mpokeaji anakumbushwaje kuhusu kifurushi kinachosubiri kwenye rafu yako?',
      options: {
        app: 'Mara moja, kwenye programu yake ya SeeBuyGet, baada ya siku moja.',
        text: 'Kwa ujumbe mfupi (SMS) kwenye simu yake, kila siku hadi aje.',
        shop: 'Na wewe tu, ukimpigia simu.',
      },
      why: 'Mtandao unamkumbusha mpokeaji mara moja, kwenye programu yake. Hakuna anayetumiwa SMS kamwe kuhusu kifurushi; baada ya ukumbusho, unaweza kuandika kwa “Ujumbe”.',
    },
    still: {
      ask: 'Kifurushi kimepita muda wa bure, na mpokeaji wake anakuja na msimbo sahihi. Unafanya nini?',
      options: {
        hand: 'Kabidhi kama kawaida, pesa ya siku za ziada ikishalipwa.',
        refuse: 'Kataa: muda wa bure umepita.',
        staff: 'Omba ruhusa kwa wafanyakazi wa SeeBuyGet kabla ya kukabidhi.',
      },
      why: 'Mwisho wa muda wa bure unabadilisha kinachodaiwa, si mwenye kifurushi. Msimbo bado unakifungua.',
    },
    extra: {
      ask: 'Skrini inasema “Chukua … kwa siku za ziada”. Unachukua pesa hizo lini?',
      options: {
        before: 'Kabla ya kukabidhi kifurushi.',
        after: 'Baada ya makabidhiano, mteja akikubali kulipa.',
        never: 'Kamwe: zinatozwa kwenye akaunti ya mpokeaji baadaye.',
      },
      why: 'Kiasi kinaonekana juu ya kitufe cha kukabidhi kwa makusudi: kuomba pesa wakati kifurushi kiko mikononi mwao ni mazungumzo ambayo hakuna anayeshinda.',
    },
    keeps: {
      ask: 'Mpokeaji aliyechelewa anakulipa taslimu kwa siku za ziada. Pesa hizo ni za nani?',
      options: {
        shop: 'Za duka lako: hazikatwi kwenye float yako.',
        float: 'Za SeeBuyGet: ziweke kando kwa ajili ya kuongeza float yako wakati ujao.',
        sender: 'Za mtumaji: anazirudishiwa kifurushi kikishachukuliwa.',
      },
      why: 'Duka lako lilihifadhi nafasi, kwa hiyo pesa ya siku za ziada ni yako kubaki nayo. Hakuna kinachokatwa kwenye float yako kwa ajili yake.',
    },
    cap: {
      ask: 'Siku za ziada zinaweza kumgharimu mpokeaji kiasi gani zaidi?',
      options: {
        cap: 'Siku 14 zaidi, na kamwe si zaidi ya gharama ya safari ya kifurushi.',
        nolimit: 'Hakuna kikomo: kila siku inaongeza kiasi kilekile.',
        value: 'Kiasi sawa na thamani ya bidhaa.',
      },
      why: 'Bili kubwa kuliko bidhaa ingewafanya watu waache vifurushi vyao. Kwa hiyo inasimama baada ya siku 14, na haipiti kamwe gharama ya safari.',
    },
    giveup: {
      ask: 'Kifurushi kimesubiri wiki tatu kwenye rafu yako. Nani anaweza kukiacha?',
      options: {
        receiver: 'Mtu kilichokusudiwa tu, kwenye programu yake mwenyewe.',
        store: 'Duka la mtandaoni au mtumaji, kwa sababu walilipia safari.',
        shop: 'Duka lako, kwa sababu linashikilia nafasi.',
      },
      why: 'Bidhaa ni mali ya mtu zilizokusudiwa. Hakuna anayeweza kuacha kisicho chake.',
    },
    queue: {
      ask: 'Mpokeaji alijibu “Sikitaki”. Nini kinatokea kwa kifurushi?',
      options: {
        staff: 'Kinabaki mahali pake hadi wafanyakazi wa SeeBuyGet wakifunge.',
        bin: 'Sasa ni chako: kiuze au kitupe.',
        sender: 'Unakirudisha kwa mtumaji wake wewe mwenyewe, kama kifurushi kipya kwa gharama yako.',
      },
      why: 'Kifurushi kilichoachwa kinaingia kwenye orodha ya wafanyakazi wa SeeBuyGet. Wanakifunga kwa kufuata sheria za nchi yako na kulilipa duka lako kwa siku lilizokihifadhi. Kengele yako inakuambia kinapoachwa, na wafanyakazi wanapokifunga. Taarifa yao inasema la kufanya na sanduku.',
    },
    notmine: {
      ask: 'Mpokeaji alijibu “Sikuwahi kuagiza hiki”. Unafanya nini na kifurushi?',
      options: {
        stays: 'Kiache mahali pake: hakijaachwa.',
        throw: 'Kitupe: hakuna anayekitaka.',
        give: 'Mpe yeyote atakayekuja kwanza na kukiomba, kwa kuwa hakuna anayekidai.',
      },
      why: '“Sikuwahi kuagiza hiki” kinaandikwa kwenye rekodi ya kifurushi, na wafanyakazi wa SeeBuyGet wanaambiwa. Si sawa na kukiacha: kifurushi kinabaki kilipo.',
    },
    silence: {
      ask: 'Mpokeaji hajibu kamwe kuhusu kifurushi ambacho muda wake wa bure umepita. Nini kinatokea baada ya siku 14?',
      options: {
        staff: 'Kinaenda kwa wafanyakazi wa SeeBuyGet waamue, na kinabaki mahali pake hadi wakifunge.',
        shop: 'Kinakuwa mali ya duka lako, kukiuza au kukiweka.',
        wait: 'Hakuna chochote: kinasubiri kwenye rafu yako kwa muda wowote unaohitajika, hata kama ni wiki au miezi mingapi.',
      },
      why: 'Ukimya una mwisho: siku 14 baada ya muda wa bure kinaingia kwenye orodha ya wafanyakazi, na bado ni mali ya mpokeaji wake. Kengele yako inakuambia, na duka lako linalipwa kwa siku lilizokihifadhi.',
    },
    closed: {
      ask: 'Unafunga kwa “Funga kwa sasa” kwa siku mbili. Nini kinatokea kwa siku za bure za vifurushi vilivyo kwenye rafu yako?',
      options: {
        stop: 'Zinaacha kuhesabika, na muda uliofunga unaongezwa tena ukifungua.',
        run: 'Zinaendelea kama kawaida.',
        end: 'Zinaisha papo hapo, na vifurushi vinarudishwa.',
      },
      why: 'Hakuna anayeweza kuchukua kwenye duka lililofungwa, kwa hiyo muda wa bure wa mtu yeyote hauishi likiwa limefungwa, na hakuna siku za ziada zinazohesabiwa.',
    },
    proxycode: {
      ask: 'Mtu aliyetajwa na mpokeaji anakuja kuchukua kifurushi. Anakuonyesha nini?',
      options: {
        col: 'Msimbo unaoanza na COL-, aliopewa na mpokeaji.',
        id: 'Kitambulisho chake tu; hakuna msimbo unaohitajika.',
        nothing: 'Hakuna kitu: mpokeaji alikupigia simu, na unaijua sauti yake vizuri.',
      },
      why: 'Mpokeaji anapata msimbo kwa ajili ya mtu anayemtaja. Unakifungua kifurushi kama msimbo wake mwenyewe, na rekodi inaonyesha nani alikichukua.',
    },
    wayback: {
      ask: 'Skrini inasema “Chukua … taslimu: gharama ya kurudi kwake”. Kipi ni kweli?',
      options: {
        cash: 'Chukua pesa kwanza: kiasi hicho kinakatwa kwenye float yako unapokabidhi kifurushi.',
        free: 'Hakuna kinachodaiwa: mtumaji alilipa alipokituma mara ya kwanza.',
        float: 'Kabidhi: SeeBuyGet inakichukua kutoka kwenye akaunti ya mtumaji.',
      },
      why: 'Kurudi ni safari yake yenyewe, inayolipwa na mtumaji taslimu kwenye kaunta yako. Float yako inakatwa unapokabidhi, kwa hiyo pesa inakuja kwanza.',
    },
    refused: {
      ask: 'Mzigo uliouweka ulikataliwa mlangoni, na hakuna aliyejibu ndani ya saa 48. Nini kinatokea?',
      options: {
        back: 'Unarudishwa pale ulipochukuliwa, kwa gharama yako.',
        kept: 'Dereva anabaki na bidhaa, na sasa ni zake kuziuza.',
        free: 'Unaachwa kwenye mlango wa mpokeaji bila malipo.',
      },
      why: 'Bila jibu la mtumaji kwa wakati, dereva aliye na bidhaa anazirudisha pale zilipochukuliwa, na mtumaji analipa.',
    },
    whopays: {
      ask: 'Bidhaa ulizoweka kama mzigo zinakataliwa mlangoni. Nani anaamua ziende wapi, na analipia usafiri?',
      options: {
        sender: 'Mtumaji: kwa mzigo uliouweka wewe, duka lako.',
        receiver: 'Mpokeaji aliyezikataa, kwa sababu bidhaa zilienda mlangoni kwake.',
        driver: 'Dereva aliye nazo, kutoka kwenye bei aliyolipwa.',
      },
      why: 'Bidhaa zilizokataliwa bado ni za mtumaji. Mtumaji anasema ziende wapi, na analipia usafiri.',
    },
  },
};
