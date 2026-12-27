import type { TrainingWords } from '../training.types';

/** The Shop app, module 1, in Kiswahili: a translation of shop-take-in.en.ts, key for key. */
export const sw: TrainingWords = {
  title: 'Kupokea kifurushi kilichowekwa nafasi',
  summary: 'Mtumaji ameweka nafasi ya kifurushi kwenye programu ya Send na anakileta kwenye kaunta yako. Soma nafasi iliyowekwa, chukua kinachodaiwa, piga picha kifurushi, kipokee, na ujue la kufanya jambo lisipokuwa sawa.',
  pages: {
    scan: {
      title: 'Changanua kwanza: kifurushi kimoja, stika moja',
      body: 'Mtumaji aliyeweka nafasi kwenye programu ya Send analeta kifurushi kwenye kaunta yako. Changanua lebo au stika yake kwanza, au andika nambari yake: nafasi iliyowekwa inajijaza yenyewe, pamoja na kifurushi kinakokwenda, ukubwa wake na kinachodaiwa. Kila kifurushi kina lebo yake milele, na bei yake.',
      steps: [
        'Gusa “Pokea” chini ya skrini.',
        'Changanua lebo au stika ya kifurushi, au andika nambari yake kwenye kisanduku.',
        'Soma kinachojijaza: kifurushi kinakokwenda, ukubwa wake, na pesa.',
        'Programu inasema “Stika hii tayari inatumika”? Stika hiyo ni ya kifurushi kingine. Kifurushi hiki kinahitaji stika mpya.',
        'Masanduku mawili ni vifurushi viwili. Pokea sanduku lililowekwa nafasi, na lingine kama kifurushi kipya, chenye stika yake mpya na bei yake.',
      ],
      remember: 'Usikokotoe bei au mahali wewe mwenyewe kamwe: nafasi iliyowekwa tayari inavijua.',
    },
    signal: {
      title: 'Hakuna mtandao: weka kando kifurushi kilichowekwa nafasi',
      body: 'Bila mtandao programu haiwezi kusoma nafasi iliyowekwa, wala kinachodaiwa juu yake. Kama kifurushi kiko kwenye orodha yako ya vifurushi vilivyowekwa nafasi ya kukabidhiwa hapa, programu inasema “Kimewekwa nafasi ya kukabidhiwa hapa: kiweke kando”. Kikipokelewa kama cha mteja wa papo hapo, kingekuwa kifurushi cha pili kwa bei nyingine, na nafasi iliyowekwa isingesogea kamwe.',
      steps: [
        'Kiweke kifurushi kando, mahali salama.',
        'Mwambie mtumaji kwamba bado hakijapokelewa.',
        'Mtandao ukirudi, kichanganue tena: nafasi iliyowekwa inajijaza, na unakipokea kama kawaida.',
        'Usimtume mtumaji kwenye duka lingine: kifurushi kimewekwa nafasi kwa duka lako, na duka lingine haliwezi kukipokea.',
      ],
      remember: 'Kifurushi kilichowekwa nafasi kinasubiri mtandao; hakigeuzwi kamwe kuwa cha mteja wa papo hapo.',
    },
    pay: {
      title: 'Bei iliyo kwenye skrini',
      body: 'Nafasi iliyowekwa ya kulipwa taslimu inaonyesha “Chukua pesa taslimu” na kiasi. Bei hiyo ilifungwa mtumaji alipoweka nafasi: haibadiliki kaunta, hata mtumaji aseme nini au akupe nini. Float yako inakatwa kiasi kamili, kwa hiyo chochote kidogo zaidi unachochukua kinatoka mfukoni mwako mwenyewe. Skrini ikiuliza “Inalipwa vipi?”, toa kwanza simu au msimbo wa QR: pesa hizo zinakwenda kwa SeeBuyGet yenyewe, na hupokei taslimu.',
      steps: [
        '“Chukua pesa taslimu”: chukua kiasi hicho, au usipokee kifurushi.',
        '“Kimelipwa mtandaoni wakati wa kuweka nafasi”: mtumaji ameshalipa. Usichukue chochote.',
        '“Kimelipiwa mapema na duka la mtandaoni”: duka la mtandaoni limeshalipa. Usichukue chochote.',
        '“Tunasubiri malipo ya duka la mtandaoni”: usikipokee bado. Duka la mtandaoni linalipia usafirishaji kwanza.',
      ],
      remember: 'Kiasi kilicho kwenye skrini ndiyo bei; hakuna anayeipunguza kwa kubishana kaunta.',
    },
    weigh: {
      title: 'Mizani yako inapohesabika',
      body: 'Kama duka lako lina mizani inayohesabika kwa bei, nafasi iliyowekwa inaomba uzito wa kifurushi. Bei basi inafuata uzito kwenye mizani yako, na programu inaonyesha uzito uliowekwa kando ya uzito uliopimwa. Uzito wowote tofauti na unaoonyeshwa na mizani yako ni rekodi ya uongo, inayohifadhiwa chini ya jina la duka lako.',
      steps: [
        'Pima kifurushi kwenye mizani yako.',
        'Andika kinachoonyeshwa na mizani kwenye “Uzito kwenye mizani yako, kwa kilo”.',
        'Subiri kiasi kipya, na uchukue kiasi ambacho skrini inaonyesha wakati huo.',
        'Oda ya duka la mtandaoni inabaki na bei yake: uzito unaoandika unahifadhiwa pamoja na kifurushi, na duka la mtandaoni linaambiwa.',
      ],
      remember: 'Andika kinachoonyeshwa na mizani, hata bei ikipanda.',
    },
    look: {
      title: 'Kiangalie kifurushi kabla ya kukipokea',
      body: 'Nafasi iliyowekwa inaweza kuonyesha kwamba mtumaji alisema hakuna chochote ndani kilicho kwenye orodha ya bidhaa ambazo hatubebi kamwe. Orodha hiyo: silaha, vitu vinavyowaka au kulipuka kama mafuta au pombe kali, sumu, dawa za kulevya, wanyama hai, pesa au dhahabu, na bidhaa bandia za chapa. Kwenda nchi nyingine, pia hakuna pombe, tumbaku wala dawa.',
      steps: [
        'Angalia kifurushi kizima: kifungashio, pembe, na chochote unachoweza kuona kupitia mahali palipochanika.',
        'Usifungue kifurushi kamwe, wala usitoe chochote ndani yake. Kifurushi kisicho sawa kinakataliwa na kurudishwa.',
      ],
      remember: 'Macho yako na tiki ya mtumaji visipokubaliana, amini macho yako.',
    },
    papers: {
      title: 'Kifurushi cha duka la mtandaoni kinachovuka mpaka',
      body: 'Kifurushi cha duka la mtandaoni kinachovuka mpaka kinaonyesha “Hati za forodha”. Kinasafiri na nakala za ankara yake ya kibiashara, zilizochapishwa na duka la mtandaoni, ndani ya kifuko kilicho nje. Bila hizo kifurushi kinazuiliwa mpakani. Tiki yako ni neno lako kwamba uliziona hati hizo hapo wewe mwenyewe.',
      steps: [
        'Angalia ndani ya kifuko kilicho nje ya kifurushi.',
        'Nakala zipo: weka tiki kwamba ziko ndani ya kifuko.',
        'Kifuko ni kitupu: usiweke tiki, na usipokee kifurushi. Liombe duka la mtandaoni lichapishe hati zake kwanza.',
        'Ukikikataa kwa sababu hii, chagua “Nyaraka zake hazipo”, ili duka la mtandaoni lijue cha kurekebisha.',
      ],
      remember: 'Tiki maana yake uliangalia na ukaona: hakuna hati, hakuna tiki.',
    },
    refuse: {
      title: 'Kikatae, na useme kwa nini',
      body: 'Kifurushi chenye bidhaa zisizoruhusiwa kutumwa, kinachovuja, kilichofungwa vibaya au kisicho na hati zake kinakataliwa, hakipokelewi. Kinachovuja kinaharibu vifurushi vilivyo kando yake. Mtumaji, au duka la mtandaoni, anaambiwa sababu. Nafasi iliyowekwa inabaki wazi: hakuna pesa inayorudishwa wala kutozwa, na kikisharekebishwa kifurushi kinaweza kukabidhiwa tena.',
      steps: [
        'Gusa “Kikatae” chini ya nafasi iliyowekwa.',
        'Chagua sababu inayofaa, kama “Bidhaa zisizoruhusiwa kutumwa”, “Imeharibika au inavuja” au “Nyaraka zake hazipo”.',
        'Piga picha kifurushi kama kilivyo, kisha gusa “Kikatae, na umwambie mtumaji”.',
        'Mrudishie kifurushi mtu aliyekileta.',
      ],
      remember: 'Kukataa kunarudisha kifurushi pamoja na sababu; nafasi iliyowekwa inasubiri kirudi kikiwa sawa.',
    },
    takein: {
      title: 'Picha, pesa taslimu, kisha kipokee',
      body: 'Picha ya ushahidi inaonyesha kifurushi kama kilivyokuwa ulipokipokea, iwapo kutakuwa na ubishi baadaye. Kiasi kinachodaiwa kinatoka kwenye float yako mara tu unapopokea kifurushi, kwa hiyo pesa taslimu zinatangulia. Kisha programu inataja mfuko au nafasi ya rafu ya kifurushi: hapo ndipo mtu anayefuata atakapokitafuta.',
      steps: [
        'Gusa “Piga picha ya ushahidi” na upige picha kifurushi kilicho kwenye kaunta yako.',
        'Chukua pesa taslimu, na uzishike mkononi mwako.',
        'Gusa kitufe “Chukua … kisha ukipokee”, kinachotaja kiasi. Pasipo cha kuchukua, kinasema “Kipokee”.',
        'Programu ikionyesha lebo, gusa “Fungua na uchapishe lebo” na ubandike lebo kwenye kifurushi.',
        'Weka kifurushi kwenye mfuko au nafasi ya rafu ambayo programu inataja.',
      ],
      remember: 'Picha kwanza, pesa taslimu mkononi, kisha kitufe.',
    },
    television: {
      title: 'Televisheni inayoonyesha mahali',
      body: 'Televisheni au kompyuta karibu na kaunta inaweza kuonyesha mahali pa kuweka kifurushi ulichopokea sasa hivi: herufi na rangi ya safu, nambari ya mstari na mchoro wa rafu wenye alama mahali hapo. Unapokabidhi kifurushi, huonyesha mahali pa kukichukua. Wateja wako wanaweza kuisoma, kwa hiyo haionyeshi kamwe jina, nambari ya simu wala msimbo. Mmiliki wa duka pekee ndiye huiunganisha, kwa simu.',
      steps: [
        'Kwenye televisheni, fungua kivinjari chake cha intaneti na uende seebuyget.com/tv. Itaonyesha msimbo wa mraba.',
        'Mmiliki hufungua Duka langu, hugusa “Skrini”, kisha “Unganisha skrini”, na kuchanganua msimbo. Hakikisha televisheni inaonyesha msimbo uleule, ipe jina lake na uguse “Unganisha skrini hii”.',
        'Pokea kifurushi: televisheni husema “Kiweke kwenye rafu” pamoja na mahali pake. Weka kifurushi hapo.',
      ],
      remember: 'Mahali palipo kwenye televisheni ndipo programu inapopataja: weka kifurushi hapo, si kwingine.',
    },
  },
  scenes: {
    price: {
      situation: 'Nafasi iliyowekwa inajijaza na inaonyesha kiasi cha kuchukua taslimu. Mtumaji anasema rafiki yake alilipa bei ya chini zaidi wiki iliyopita, na anakupa kiasi hicho cha chini.',
      options: {
        screen: {
          say: 'Chukua kiasi kilicho kwenye skrini, au usipokee kifurushi.',
          then: 'Mtumaji analipa kile ambacho nafasi iliyowekwa inasema, au anarudi nyumbani na kifurushi. Bei ilifungwa alipoweka nafasi, kwa hiyo hakuna cha kubishania kaunta.',
        },
        offer: {
          say: 'Chukua anachokupa mtumaji, kisha upokee kifurushi.',
          then: 'Float yako inakatwa kiasi kilicho kwenye skrini, bila kujali ulichukua kiasi gani. Tofauti inatoka mfukoni mwako mwenyewe.',
        },
        weight: {
          say: 'Andika uzito mdogo zaidi hadi bei ilingane.',
          then: 'Uzito ambao si ule unaoonyeshwa na mizani yako ni rekodi ya uongo, inayohifadhiwa pamoja na kifurushi chini ya jina la duka lako.',
        },
      },
      rule: 'Bei iliyofungwa mtumaji alipoweka nafasi ndiyo bei. Chukua kiasi hicho, au usipokee kifurushi.',
    },
    signal: {
      situation: 'Hakuna mtandao. Mtumaji anakukabidhi kifurushi alichokiwekea nafasi. Chini ya nambari, programu inasema “Kimewekwa nafasi ya kukabidhiwa hapa: kiweke kando”.',
      options: {
        aside: {
          say: 'Kiweke kando, mwambie mtumaji kwamba bado hakijapokelewa, na ukipokee mtandao ukirudi.',
          then: 'Mtandao ukirudi, nafasi iliyowekwa inajijaza, pamoja na kinachodaiwa. Hadi hapo kifurushi hakijaanza safari, na mtumaji anajua hivyo.',
        },
        walkup: {
          say: 'Kipokee kama kifurushi kipya chenye stika mpya.',
          then: 'Kifurushi cha pili kinatengenezwa kwa bei nyingine. Nafasi aliyoweka mtumaji inabaki wazi na haisogei kamwe, na msimbo anaoufuatilia hauonyeshi chochote.',
        },
        away: {
          say: 'Mwambie mtumaji aende kwenye duka lingine lenye mtandao.',
          then: 'Kifurushi kimewekwa nafasi ya kukabidhiwa kwenye duka lako. Duka lingine linakataliwa kukipokea.',
        },
      },
      rule: 'Hakuna mtandao na kifurushi kimewekwa nafasi: kiweke kando. Kifurushi kilichowekwa nafasi hakipokelewi kamwe kama cha mteja wa papo hapo.',
    },
    forbidden: {
      situation: 'Nafasi iliyowekwa inaonyesha kwamba mtumaji alisema hakuna chochote ndani ya kifurushi kilicho kwenye orodha ya bidhaa ambazo hatubebi kamwe. Kupitia mahali palipochanika kwenye kifungashio unaona chupa ya pombe kali.',
      options: {
        refuse: {
          say: 'Gusa “Kikatae”, chagua “Bidhaa zisizoruhusiwa kutumwa”, piga picha kifurushi na ukirudishe.',
          then: 'Mtumaji anaambiwa sababu. Nafasi iliyowekwa inabaki wazi: chupa ikitolewa, kifurushi kinaweza kukabidhiwa tena. Hakuna pesa inayorudishwa wala kutozwa.',
        },
        trust: {
          say: 'Kipokee: mtumaji aliweka tiki kwenye kisanduku, kwa hiyo ni tatizo lake.',
          then: 'Sasa kinasafiri ndani ya gari la dereva kando ya vifurushi vya watu wengine. Uliiona chupa hiyo, na rekodi inaonyesha kwamba kaunta yako ndiyo iliyokipokea.',
        },
        remove: {
          say: 'Toa chupa wewe mwenyewe, kisha upokee kilichobaki.',
          then: 'Umefungua kifurushi cha mtu. Chochote kinachokosekana kule kinakofika sasa ni jukumu la duka lako kujibu.',
        },
      },
      rule: 'Unachokiona kina uzito zaidi kuliko tiki. Kikatae, sema sababu, kipige picha na ukirudishe. Usifungue kifurushi kamwe.',
    },
    papers: {
      situation: 'Kifurushi cha duka la mtandaoni kinavuka mpaka. Programu inaonyesha “Hati za forodha” na inakuomba uweke tiki kwamba nakala za ankara yake ya kibiashara ziko kwenye kifuko kilicho nje. Kifuko ni kitupu.',
      options: {
        store: {
          say: 'Usikipokee. Liombe duka la mtandaoni lichapishe hati zake kwanza.',
          then: 'Duka la mtandaoni linachapisha hati na kifurushi kinakabidhiwa tena, kikiwa kamili. Hakuna kinachopotea isipokuwa muda kidogo.',
        },
        tick: {
          say: 'Weka tiki kwenye kisanduku na ukipokee. Duka la mtandaoni linaweza kutuma ankara baadaye.',
          then: 'Kifurushi kinazuiliwa mpakani bila hati zake, na tiki inasema kaunta yako iliziona.',
        },
        other: {
          say: 'Kikatae na uchague “Kitu kingine”.',
          then: 'Kukikataa ni sawa, lakini sababu ni “Nyaraka zake hazipo”: hapo duka la mtandaoni linaambiwa hasa kinachotakiwa kurekebishwa.',
        },
      },
      rule: 'Kifurushi kinachovuka mpaka kinasafiri na hati zake ndani ya kifuko. Kamwe usiweke tiki kwa kile ambacho hukukiona.',
    },
    two: {
      situation: 'Mtumaji aliweka nafasi ya kifurushi kimoja na analeta masanduku mawili. Anakuomba uyaunganishe kwa utepe wa gundi na uyapokee kama kile kimoja alichokiwekea nafasi.',
      options: {
        each: {
          say: 'Pokea sanduku lililowekwa nafasi. Sanduku la pili ni kifurushi kingine, chenye stika yake na bei yake.',
          then: 'Kila sanduku lina lebo yake na linaweza kufuatiliwa na kutolewa peke yake. Mtumaji analipia anachotuma.',
        },
        tape: {
          say: 'Yaunganishe kwa utepe wa gundi na uyapokee kama kimoja.',
          then: 'Ukubwa na uzito havilingani tena na nafasi iliyowekwa. Utepe ukiachia njiani, sanduku moja linasafiri bila lebo yoyote.',
        },
        refuse: {
          say: 'Kataa masanduku yote mawili.',
          then: 'Sanduku lililowekwa nafasi lilikuwa sawa. Mtumaji anaondoka na kifurushi ambacho kingeweza kuwa safarini tayari.',
        },
      },
      rule: 'Kifurushi kimoja, lebo moja. Kila kifurushi kina stika yake na bei yake.',
    },
  },
  questions: {
    first: {
      ask: 'Mtumaji analeta kifurushi alichokiwekea nafasi kwenye programu ya Send. Unafanya nini kwanza?',
      options: {
        scan: 'Fungua “Pokea” na uchanganue lebo au stika ya kifurushi, au uandike nambari yake.',
        ask: 'Muulize mtumaji ni kiasi gani alicholipa, na uandike kiasi hicho kama bei ya kuchukua.',
        weigh: 'Kipime na ukokotoe bei wewe mwenyewe.',
      },
      why: 'Lebo au stika ndiyo inayotangulia: nafasi iliyowekwa inajijaza yenyewe, pamoja na kifurushi kinakokwenda, ukubwa wake na kinachodaiwa.',
    },
    locked: {
      ask: 'Nafasi iliyowekwa inaonyesha “Chukua pesa taslimu” na kiasi. Mtumaji anasema bei imebadilika tangu hapo. Bei ipi inahesabika?',
      options: {
        screen: 'Kiasi kilicho kwenye skrini: kilifungwa mtumaji alipoweka nafasi.',
        today: 'Bei ambayo duka lako linatoza leo, kwa sababu huenda bei zimebadilika tangu nafasi ilipowekwa.',
        agree: 'Bei yoyote mtakayokubaliana wewe na mtumaji.',
      },
      why: 'Nafasi iliyowekwa inabaki na bei ya wakati ilipowekwa. Programu inasema hivyo chini ya kiasi: hakuna kubishana kaunta.',
    },
    online: {
      ask: 'Nafasi iliyowekwa inasema kililipwa mtandaoni wakati wa kuweka nafasi. Unachukua nini kutoka kwa mtumaji?',
      options: {
        nothing: 'Hakuna: kimeshalipwa.',
        cash: 'Bei kwa taslimu; inarudishwa baadaye.',
        fee: 'Ada yako mwenyewe tu, kwa taslimu.',
      },
      why: '“Kimelipwa mtandaoni wakati wa kuweka nafasi” maana yake hakuna cha kuchukua kaunta. Hapo kitufe kinasema “Kipokee” tu.',
    },
    photo: {
      ask: 'Kwa nini unapiga picha ya ushahidi kabla ya kupokea kifurushi kilichowekwa nafasi?',
      options: {
        proof: 'Inaonyesha kifurushi kama kilivyokabidhiwa kwenye kaunta yako, iwapo kutakuwa na ubishi baadaye.',
        face: 'Inamwezesha mpokeaji kuona ni nani aliyetuma kifurushi na kuukagua uso wa mtumaji kabla ya kukichukua.',
        label: 'Inatumika badala ya lebo.',
      },
      why: 'Picha moja ya kifurushi kwenye kaunta yako inakulinda: inaonyesha hali ambayo kifurushi kilikuwa nayo ulipokipokea.',
    },
    signal: {
      ask: 'Hakuna mtandao, na programu inasema “Kimewekwa nafasi ya kukabidhiwa hapa: kiweke kando”. Unafanya nini?',
      options: {
        aside: 'Weka kifurushi kando na ukipokee mtandao ukirudi.',
        walkup: 'Kipokee kama cha mteja wa papo hapo, kwa stika mpya.',
        driver: 'Andika nambari yake kwenye karatasi na ukikabidhi kwa dereva anayefuata.',
      },
      why: 'Bila mtandao, nafasi iliyowekwa, na kinachodaiwa juu yake, haviwezi kusomwa. Kikipokelewa kama cha mteja wa papo hapo kinakuwa kifurushi cha pili, na nafasi iliyowekwa haisogei kamwe.',
    },
    leaking: {
      ask: 'Kifurushi kilichowekwa nafasi kinavuja kwenye pembe moja. Unafanya nini?',
      options: {
        refuse: 'Gusa “Kikatae”, chagua “Imeharibika au inavuja”, kipige picha na ukirudishe.',
        bag: 'Kipokee na ukiweke ndani ya mfuko wa plastiki.',
        low: 'Kipokee, ukiweke sehemu ya chini kabisa ya rafu na umtahadharishe dereva anayekuja kukichukua.',
      },
      why: 'Kifurushi kinachovuja kinaharibu vifurushi vilivyo kando yake. Kikikataliwa, mtumaji wake anaambiwa sababu na anaweza kukikabidhi tena kikisharekebishwa.',
    },
    open: {
      ask: 'Umekataa kifurushi kilichowekwa nafasi. Nafasi yake iliyowekwa inakuwaje?',
      options: {
        stays: 'Inabaki wazi: kikirekebishwa, kifurushi kinaweza kukabidhiwa tena. Hakuna pesa inayorudishwa wala kutozwa.',
        ends: 'Inaghairiwa, na mtumaji analipa ada.',
        moves: 'Inahamia kwenye duka lingine lililo karibu zaidi.',
      },
      why: 'Kukataa kunasema sababu na kunarudisha kifurushi. Nafasi iliyowekwa inasubiri kifurushi kirudi kikiwa sawa.',
    },
    papers: {
      ask: 'Kifurushi cha duka la mtandaoni kinavuka mpaka, na kifuko kilicho nje hakina hati zozote. Unafanya nini?',
      options: {
        store: 'Usikipokee: liombe duka la mtandaoni lichapishe hati zake kwanza.',
        tick: 'Weka tiki kwamba hati zipo; zinaweza kufuata kwa barua pepe.',
        leave: 'Kipokee na umwachie dereva ujumbe.',
      },
      why: 'Bila ankara yake ya kibiashara, kifurushi kinazuiliwa mpakani. Tiki ni neno lako kwamba uliziona hati ndani ya kifuko.',
    },
    sticker: {
      ask: 'Unachanganua stika na programu inasema “Stika hii tayari inatumika”. Hiyo inamaanisha nini?',
      options: {
        fresh: 'Stika ni ya kifurushi kingine: kifurushi hiki kinahitaji stika mpya.',
        again: 'Ichanganue tena hadi ikubaliwe.',
        same: 'Pokea kifurushi hiki chini ya rekodi ya kile kifurushi kingine, kwa kuwa vyote viwili vinakwenda njia moja.',
      },
      why: 'Stika ni ya kifurushi kimoja tu, milele. Vifurushi viwili chini ya stika moja haviwezi kutofautishwa kule vinakofika.',
    },
    unpaid: {
      ask: 'Oda ya duka la mtandaoni inaonyesha “Tunasubiri malipo ya duka la mtandaoni”. Unafanya nini?',
      options: {
        wait: 'Usikipokee bado: duka la mtandaoni linalipia usafirishaji kwanza.',
        cash: 'Kipokee na uchukue bei taslimu kutoka kwa yeyote aliyekileta.',
        later: 'Kipokee; duka la mtandaoni linalipa kikishafikishwa.',
      },
      why: 'Oda ya duka la mtandaoni hulipiwa mapema na duka lenyewe. Hadi ilipwe, hakuna cha kupokea kaunta.',
    },
    heavier: {
      ask: 'Mizani yako inahesabika kwa bei. Kifurushi kilichowekwa nafasi kina uzito mkubwa zaidi kwenye mizani yako kuliko ule mtumaji alioweka. Unaandika nini?',
      options: {
        scale: 'Uzito unaoonyeshwa na mizani yako: bei inaufuata, na unachukua kiasi kinachoonyeshwa hapo.',
        booked: 'Uzito uliowekwa wakati wa kuweka nafasi, ili bei ibaki ile ambayo mtumaji aliambiwa alipoweka nafasi.',
        round: 'Uzito uliopunguzwa hadi kilo kamili iliyo chini yake.',
      },
      why: 'Mahali mizani yako inahesabika, bei hufuata uzito kwenye mizani yako. Programu inaonyesha zote mbili: uzito uliowekwa na uzito uliopimwa.',
    },
    place: {
      ask: 'Kifurushi kimepokelewa. Unakiweka wapi?',
      options: {
        said: 'Mahali programu inaposema: nafasi ya rafu au mfuko inaoutaja.',
        any: 'Popote penye nafasi; kitapatikana baadaye.',
        back: 'Kwa mtumaji tena, hadi dereva aje.',
      },
      why: 'Nafasi au mfuko uliotajwa ndipo mtu anayefuata atakapokitafuta. Kifurushi kilicho mahali pengine kinalazimu kutafutwa huku dereva akisubiri.',
    },
    seen: {
      ask: 'Nafasi iliyowekwa inaonyesha kwamba mtumaji alisema hakuna kilichokatazwa ndani. Unaona sanduku la fataki kupitia kifungashio. Unafanya nini?',
      options: {
        refuse: 'Kikatae na uchague “Bidhaa zisizoruhusiwa kutumwa”.',
        trust: 'Kipokee: mtumaji alitoa neno lake.',
        take: 'Toa sanduku hilo, kisha upokee kilichobaki.',
      },
      why: 'Unachokiona kina uzito zaidi kuliko tiki ya mtumaji. Kifurushi hakifunguliwi kamwe kaunta: kinakataliwa na kurudishwa.',
    },
    cash: {
      ask: 'Kitufe kinasema “Chukua” pamoja na kiasi “kisha ukipokee”. Unakigusa lini?',
      options: {
        after: 'Pesa taslimu zikishakuwa mkononi mwako.',
        before: 'Kabla mtumaji hajalipa, ili kushikilia bei.',
        either: 'Hakuna tofauti yoyote.',
      },
      why: 'Float yako inakatwa kiasi hicho mara tu unapopokea kifurushi. Pesa taslimu kwanza, kisha kitufe.',
    },
  },
};
