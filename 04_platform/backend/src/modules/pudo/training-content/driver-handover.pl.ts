import type { TrainingWords } from '../training.types';

/** driver-handover, in Polski: a translation of driver-handover.en.ts, key for key (2026-12-30). Generated from translations/pl. */
export const pl: TrainingWords = {
  "title": "Odbieranie i przekazywanie paczek, worków i ładunków",
  "summary": "To, co punkt albo hub ci przekazuje, idzie przez twój identyfikator i zostaje zliczone. To, co ty przekazujesz, idzie przez kod odbiorcy. Wiedz, co zrobić, gdy liczba się nie zgadza, worek jest przecięty, odbiorca nie ma kodu, towar jest uszkodzony albo nie ma zasięgu.",
  "pages": {
    "badge": {
      "title": "Twój identyfikator jest tylko twój",
      "body": "Punkt albo hub przekazuje ci paczki i worki po twoim identyfikatorze: skanują go albo wpisują kod pod nim. Ten kod zmienia się co zmianę, więc sam numer identyfikatora nic nie przekazuje. Cokolwiek przekażą na twój identyfikator, jest w twojej historii, bez względu na to, kto to wiezie.",
      "steps": [
        "Przy okienku dotknij “Pokaż identyfikator” i trzymaj go sam.",
        "Nigdy nie wysyłaj zdjęcia swojego identyfikatora ani jego kodu nikomu, także koledze.",
        "Otwórz “Zdjęcie na identyfikatorze” w menu i sprawdź, czy to ty. Jeśli to nie ty, dotknij od razu “To nie ja”, a potem “Tak, zdejmij”."
      ],
      "remember": "Lada porównuje cię ze zdjęciem obok identyfikatora i nikomu innemu niczego nie wydaje."
    },
    "count": {
      "title": "Policz przed potwierdzeniem",
      "body": "Hub, który ładuje na ciebie worki, wysyła listę załadunku, a punkt, który przekazuje ci luźne paczki, wysyła powiadomienie. Oba trafiają do twojego dzwonka. To, co potwierdzasz, mówi, że wszystko jest u ciebie, i po potwierdzeniu zostaje potwierdzone.",
      "steps": [
        "Policz, co jest w twoim pojeździe, według listy albo powiadomienia.",
        "Lista z huba, wszystko na miejscu: dotknij “Potwierdź: to jest to, co przejęto”. Nie zgadza się: powiedz o tym w hubie, zanim odjedziesz, i nie potwierdzaj.",
        "Luźne paczki, wszystko na miejscu: dotknij “Wszystkie są przy mnie”.",
        "Brakuje części: dotknij “Niektóre nie są przy mnie”, zaznacz każdą, której nie masz, i dotknij “Wyślij te, których nie mam przy sobie”. Punkt zostanie powiadomiony i odpowie, co znalazł."
      ],
      "remember": "Potwierdzaj tylko to, co jest w twoim pojeździe, i powiedz o brakach, zanim odjedziesz."
    },
    "bags": {
      "title": "Worki: odczytaj plombę, zgłoś, co jest nie tak",
      "body": "Worek, który punkt albo hub załadował na ciebie po twoim identyfikatorze, nigdzie nie jest przyjęty, dopóki nie odczytasz jego plomby i nie zrobisz zdjęcia. Twój odczyt pokazuje worek w takim stanie, w jakim został przyjęty. Worek przecięty albo niezamknięty tak, jak był zamknięty, nigdy nie jest otwierany ani zaklejany: zgłasza się go tam, gdzie jest.",
      "steps": [
        "W “Moje ładunki” dotknij worka, potem “Odczytaj jego plombę”, odczytaj numer z plomby i zrób zdjęcie worka.",
        "Przecięty albo niezgodny: dotknij “Coś jest nie tak z tym workiem”, zrób zdjęcie takim, jakim jest, i wyślij zgłoszenie. Worek jest wstrzymany, a zespół SeeBuyGet dostaje informację.",
        "Punkt był zamknięty: dotknij “Punkt okazał się zamknięty?”, wybierz do trzech punktów pod “Punkty w pobliżu z miejscem” i dotknij “Zapytaj kupujących”.",
        "Żaden punkt w pobliżu nie ma miejsca: zostaw worek przy sobie i zadzwoń do zespołu SeeBuyGet."
      ],
      "remember": "Kto przyjmuje worek, czyta jego plombę ponownie przed otwarciem, więc to, co znaleziono, musi być zapisane, zanim worek opuści twoje ręce."
    },
    "pickup": {
      "title": "Odbiór ładunku i w trasie",
      "body": "Przy odbiorze to, co już jest nie tak z towarem, idzie na list przewozowy jako twoje zastrzeżenie: list pokazuje wtedy, że towar był taki, zanim go przejęto. Dopóki towar nie jest w twoim pojeździe, możesz oddać ładunek. W trasie ładunek wstrzymany przez policję albo służbę celną zgłasza się od razu w aplikacji.",
      "steps": [
        "Podarty worek albo za mało sztuk: wpisz to w “Z towarem coś jest nie tak przy odbiorze? (opcjonalnie)”, zanim dotkniesz “Potwierdź odbiór”.",
        "Nie możesz go wziąć: otwórz ładunek, dotknij “Nie mogę przyjąć tego ładunku” i napisz dlaczego. Wraca na giełdę, a twój powód zostaje zapisany.",
        "Wstrzymany: dotknij “Zatrzymała cię policja albo służba celna?”, napisz, kto go wstrzymuje, a potem “Zgłoś — zespół SeeBuyGet dowie się od razu”. Zespół SeeBuyGet, nadawca ładunku i twoje biuro są powiadomione.",
        "Gdy jedziesz dalej, dotknij “Puść — jedziemy dalej”."
      ],
      "remember": "Mów o tym w aplikacji, gdy się dzieje: zastrzeżenie przy odbiorze, oddanie z powodem, wstrzymanie w trasie."
    },
    "door": {
      "title": "Przy drzwiach: kod, nikogo nie ma, odmowa",
      "body": "Ładunek, za który nadawca zapłacił z góry, przekazuje się tylko za kodem dostawy. Bez kodu albo bez potwierdzenia od nadawcy, że dotarł, nie jest dostarczony i nie dostajesz za niego zapłaty. Gdy nie możesz dostarczyć, towar zostaje przy tobie, a nadawca jest powiadomiony w swojej aplikacji. SeeBuyGet nigdy nie wysyła SMS-a do odbiorcy.",
      "steps": [
        "Poproś o kod i wpisz go pod “Kod dostawy”. Gdy aplikacja pokazuje imię, sprawdź, czy to osoba przed tobą.",
        "Brak kodu: dotknij “Nie udało się dostarczyć”, wybierz “Nie mają kodu dostawy”, chwilę poczekaj i spróbuj ponownie.",
        "Nikogo nie ma: dotknij “Nie udało się dostarczyć”, napisz, co się stało, i dotknij “Zapisz nieudaną próbę”.",
        "Odmowa: zachowaj towar. W ciągu 48 godzin nadawca mówi, dokąd idzie: z powrotem, w inne miejsce albo porzucony. Wieziesz go dalej jako nowy ładunek, za który płaci nadawca; bez odpowiedzi wraca tam, skąd został odebrany."
      ],
      "remember": "Przekazuj za kodem, a towar, którego nie udało się dostarczyć, zachowaj, aż nadawca powie, dokąd idzie."
    },
    "damage": {
      "title": "Szkoda jest zgłaszana, nie oceniana",
      "body": "Przy drzwiach nikt nie decyduje, czyja jest wina za szkodę, i nikt nie płaci: ani ty, ani odbiorca, ani SeeBuyGet. Zapisujesz tylko to, co znalazł odbiorca, ze zdjęciem. Trafia to na list przewozowy obok nazwiska odbiorcy, dostawa nadal obowiązuje, a nadawca jest powiadomiony.",
      "steps": [
        "Policz paczki z odbiorcą według listu.",
        "Zaznacz “Odbiorca stwierdził, że towar nie zgadza się z listem przewozowym”, napisz tylko, co znaleziono, i dodaj zdjęcie uszkodzonej rzeczy.",
        "Problem zgłoszony później jest w “Moje ładunki”, w “Zgłoszone problemy”. Odpowiedz raz: co zauważono przy odbiorze i przy drzwiach, ze swoim zdjęciem, jeśli je masz. Twoja odpowiedź jest pokazana obok zgłoszenia."
      ],
      "remember": "Pisz, co znaleziono, nigdy kto jest winien, i nie przekazuj gotówki."
    },
    "paid": {
      "title": "Ładunek, za który nadawca ładunku płaci ci bezpośrednio",
      "body": "Niektóre ładunki mówią, że nadawca ładunku płaci ci bezpośrednio, po uzgodnionej cenie. Za nie SeeBuyGet nie płaci ci nic: płaci nadawca ładunku. Wiadomość o płatności na cudzym telefonie może być sfałszowana.",
      "steps": [
        "Sprawdź na własnym telefonie, czy pieniądze wpłynęły.",
        "Gdy nadawca ładunku ci zapłaci, zaznacz “Nadawca mi zapłacił …”, przekazując towar.",
        "Nie zapłacono przy drzwiach: ty decydujesz, czy przekazać. Później powiedz “Zapłacono mi” albo “Jeszcze nie zapłacono” w sekcji Zarobki."
      ],
      "remember": "Wierz własnemu telefonowi, nigdy ekranowi nadawcy ładunku."
    },
    "signal": {
      "title": "Brak zasięgu",
      "body": "Punkt albo hub nic ci nie przekazuje, gdy nie ma zasięgu: twój identyfikator musi być sprawdzony na bieżąco. Worek możesz wziąć samodzielnie, skanując jego kod QR przy worku: czeka na twoim telefonie, niepotwierdzony, i pójdzie, gdy będzie zasięg. Numer wpisany z kodem kontrolnym wymaga zasięgu.",
      "steps": [
        "Włącz lokalizację w telefonie i stań przy worku.",
        "Zeskanuj jego kod QR, odczytaj plombę i zrób zdjęcie worka."
      ],
      "remember": "Zacznij zmianę tam, gdzie jest zasięg: jej zakończenie i odczyt plomby mogą poczekać na twoim telefonie."
    }
  },
  "scenes": {
    "badge": {
      "situation": "Kolega z innego pojazdu proponuje, że odbierze twoje worki z punktu po drugiej stronie miasta. Prosi cię o zdjęcie ekranu twojego identyfikatora.",
      "options": {
        "photo": {
          "say": "Wyślij zdjęcie: punkt może je zeskanować z telefonu.",
          "then": "Punkt widzi twoje zdjęcie i twoje nazwisko obok identyfikatora, nie nazwisko kolegi, i nie powinien nic przekazywać. Jeśli przekaże, worki są w twojej historii, a niesie je ktoś inny."
        },
        "no": {
          "say": "Powiedz nie i odbierz je osobiście.",
          "then": "Worki idą do osoby, której identyfikator został zeskanowany, a zapis mówi, kto je ma. Nic nie jest na twoim nazwisku, czego nie masz w rękach."
        },
        "code": {
          "say": "Wyślij mu kod pod swoim identyfikatorem zamiast zdjęcia.",
          "then": "Kod działa przez całą zmianę. To, co zostanie przekazane za jego pomocą, jest w twojej historii, a niesie to ktoś, kogo przy ladzie nigdy nie sprawdzono."
        }
      },
      "rule": "Twój identyfikator jest tylko twój. Przy ladzie wydaje się rzeczy tylko osobie ze zdjęcia na identyfikatorze, a to, co się wyda, jest w historii tej osoby."
    },
    "loose": {
      "situation": "Punkt przekazał ci luźne paczki. Powiadomienie w dzwonku wymienia siedem. W twoim pojeździe liczysz sześć.",
      "options": {
        "all": {
          "say": "Dotknij “Wszystkie są przy mnie”. Punkt znajdzie ostatnią.",
          "then": "Potwierdzono paczkę, której nie masz. Jeśli zaginie później, twoja własna odpowiedź mówi, że była u ciebie."
        },
        "ignore": {
          "say": "Zostaw powiadomienie. To tylko jedna paczka.",
          "then": "Punkt nie wie, że jednej brakuje, więc nikt jej nie szuka, gdy może jeszcze być na podłodze punktu."
        },
        "some": {
          "say": "Dotknij “Niektóre nie są przy mnie”, zaznacz tę, której nie masz, i dotknij “Wyślij te, których nie mam przy sobie”.",
          "then": "Punkt wie, która, i odpowiada, co znalazł. Twoja odpowiedź nie przenosi paczki i nikogo nie obciąża."
        }
      },
      "rule": "Licz przed potwierdzeniem. Potwierdzaj tylko to, co jest w twoim pojeździe."
    },
    "cut": {
      "situation": "Na postoju widzisz, że worek, który wieziesz, jest przecięty wzdłuż boku.",
      "options": {
        "report": {
          "say": "Dotknij “Coś jest nie tak z tym workiem”, zrób zdjęcie takim, jakim jest, i wyślij zgłoszenie.",
          "then": "Worek zostaje wstrzymany tam, gdzie jest, a zespół SeeBuyGet dostaje informację. Nie przechodzi do nikogo, dopóki zespół SeeBuyGet go nie obejrzy i nie zwolni."
        },
        "tape": {
          "say": "Zaklej go i dostarcz jak zwykle.",
          "then": "Kto go przyjmuje, patrzy na worek przed otwarciem. Taśmę tam znajdzie, a worek był ostatnio w twoich rękach."
        },
        "check": {
          "say": "Otwórz, żeby zobaczyć, czego brakuje, a potem zgłoś.",
          "then": "Gdy go otworzysz, nikt nie będzie wiedział, co zginęło, zanim trafiło do ciebie, a co po."
        }
      },
      "rule": "Worek, który nie jest taki, jak był zamknięty, zgłasza się ze zdjęciem i wstrzymuje. Nigdy go nie otwieraj."
    },
    "door": {
      "situation": "Dostarczasz ładunek, za który nadawca zapłacił z góry. Aplikacja prosi o “Kod dostawy”. Osoba przy drzwiach mówi, że jest odbiorcą, i pokazuje dowód, ale nie ma kodu.",
      "options": {
        "hand": {
          "say": "Przekaż: dowód pokazuje, kim jest.",
          "then": "Bez kodu albo bez potwierdzenia od nadawcy, że dotarł, nie został dostarczony: opłata za przewóz wraca do osoby, która zapłaciła, a ty nie dostajesz zapłaty za ładunek."
        },
        "nocode": {
          "say": "Dotknij “Nie udało się dostarczyć”, wybierz “Nie mają kodu dostawy” i chwilę poczekaj.",
          "then": "Kod zostaje im wysłany ponownie i nadawca jest proszony o potwierdzenie, że dotarł. Potem spróbuj ponownie i przekaż za kodem."
        },
        "later": {
          "say": "Zostaw towar u nich i wpisz kod, gdy go znajdą.",
          "then": "Towar jest poza twoimi rękami i nie masz na to dowodu. Jeśli kod nigdy nie przyjdzie, nie został dostarczony i nie dostajesz zapłaty."
        }
      },
      "rule": "Ładunek, za który nadawca zapłacił z góry, przekazuje się za jego kodem dostawy."
    },
    "damage": {
      "situation": "Przy drzwiach odbiorca otwiera pudło i znajduje złamaną część. Prosi cię o zapłatę od razu.",
      "options": {
        "pay": {
          "say": "Daj gotówkę, żeby wszyscy mogli ruszyć dalej.",
          "then": "SeeBuyGet nie ocenia reklamacji ani jej nie płaci, i nie robi tego nikt przy drzwiach. Gotówka, którą przekażesz, nigdzie nie jest zapisana, a reklamacja nadal może zostać zgłoszona."
        },
        "judge": {
          "say": "Napisz na liście przewozowym, że to pakowanie nadawcy, a nie twoja wina.",
          "then": "Winy nie ustala się przy drzwiach, ani przez ciebie, ani przez nikogo. List przewozowy zachowuje to, co znaleziono, a twoje słowa o winie są przy nim zachowane."
        },
        "note": {
          "say": "Zaznacz “Odbiorca stwierdził, że towar nie zgadza się z listem przewozowym”, napisz tylko to, co znalazł, i dodaj zdjęcie.",
          "then": "Trafia to na list przewozowy obok nazwiska odbiorcy, dostawa nadal obowiązuje, a nadawca jest powiadomiony."
        }
      },
      "rule": "Szkoda jest zgłaszana, nie oceniana. Zapisz, co znaleziono, dodaj zdjęcie, a przy drzwiach nikt nie płaci."
    },
    "signal": {
      "situation": "W punkcie nie ma zasięgu. Przyjeżdżasz po zamknięty worek, który jest na twoich ładunkach. Sprzedawca proponuje zeskanować twój identyfikator, żeby można było jechać.",
      "options": {
        "scan": {
          "say": "Z włączoną lokalizacją w telefonie stań przy worku, zeskanuj jego kod QR, odczytaj plombę i zrób zdjęcie.",
          "then": "Worek zostaje w twoim telefonie, niepotwierdzony, i pójdzie w chwili, gdy będzie zasięg."
        },
        "badge": {
          "say": "Pozwól im zeskanować identyfikator: przejdzie, gdy wróci zasięg.",
          "then": "Punkt albo hub przekazuje worek kierowcy tylko z zasięgiem: identyfikator jest sprawdzany na bieżąco. Nic nie zostaje w ich telefonie."
        },
        "typed": {
          "say": "Wpisz numer worka i kod kontrolny pod jego kodem QR.",
          "then": "Numer wpisany z kodem kontrolnym też wymaga zasięgu. Aplikacja to mówi, a worek zostaje w punkcie."
        }
      },
      "rule": "Brak zasięgu: weź worek samodzielnie, skanując jego kod QR przy worku. Punkt albo hub nic ci nie przekaże, dopóki nie będzie zasięgu."
    }
  },
  "questions": {
    "badgecode": {
      "ask": "Czego punkt albo hub potrzebuje od ciebie, żeby przekazać ci paczki?",
      "options": {
        "number": "Numer twojego identyfikatora, odczytany im.",
        "badge": "Twój identyfikator z “Pokaż identyfikator”, zeskanowany albo z wpisanym kodem.",
        "plate": "Numer rejestracyjny twojego pojazdu i imię, pod którym się rejestrujesz."
      },
      "why": "Kod na końcu zmienia się co zmianę: sam numer identyfikatora nic nie przekazuje."
    },
    "photo": {
      "ask": "Zdjęcie na identyfikatorze, które pokazują lady, nie jest twoje. Co robisz?",
      "options": {
        "wait": "Napisz o tym do biura na koniec miesiąca.",
        "id": "Nic nie mów i pokaż przy ladzie swój dowód osobisty.",
        "notme": "Dotknij od razu pod nim “To nie ja”."
      },
      "why": "Lady przestają je pokazywać od razu, a SeeBuyGet na nie patrzy. Przy ladzie nic się nie wydaje komuś, kto nie jest osobą ze zdjęcia."
    },
    "loadout": {
      "ask": "Lista załadunku z huba mówi pięć worków. Cztery są w twoim pojeździe. Co robisz?",
      "options": {
        "say": "Powiedz o tym w hubie, zanim odjedziesz, i nie potwierdzaj.",
        "confirm": "Potwierdź od razu, a do huba napisz o tym później, w ciągu dnia.",
        "drive": "Odjedź: następny hub je policzy."
      },
      "why": "Po potwierdzeniu zostaje potwierdzone. Lista, którą potwierdzasz, mówi, że wszystko jest u ciebie."
    },
    "carried": {
      "ask": "Hub załadował na ciebie worek po twoim identyfikatorze. W “Moje ładunki” jest napisane “Odczytaj jego plombę”. Dlaczego?",
      "options": {
        "records": "Jest tylko dla twoich własnych zapisów.",
        "pay": "Tak jest opłacane przewożenie worka.",
        "received": "Worek nigdzie nie jest przyjęty, dopóki nie odczytasz jego plomby i nie zrobisz zdjęcia."
      },
      "why": "Twój odczyt pokazuje worek w takim stanie, w jakim został przyjęty. Kto go przyjmuje, odczytuje plombę ponownie przed otwarciem."
    },
    "closed": {
      "ask": "Przyjeżdżasz z workiem, a jego punkt jest zamknięty. Co robisz?",
      "options": {
        "leave": "Zostaw worek sąsiadowi punktu i zrób zdjęcie jako dowód.",
        "find": "Dotknij “Punkt okazał się zamknięty?”, wybierz do trzech punktów w pobliżu i dotknij “Zapytaj kupujących”.",
        "home": "Zatrzymaj go, aż punkt znów się otworzy, i nikomu nie mów."
      },
      "why": "Punkt i zespół SeeBuyGet są powiadomieni, że był zamknięty, a kupujący wybierają z twojego wyboru. Gdy żaden punkt w pobliżu nie ma miejsca, zatrzymaj worek i zadzwoń do zespołu SeeBuyGet."
    },
    "text": {
      "ask": "Nikogo nie ma przy drzwiach, by przyjąć ładunek. Co robisz?",
      "options": {
        "sms": "Znajdź numer telefonu odbiorcy i wyślij mu SMS, że przyjechano pod adres.",
        "leave": "Zostaw towar przy drzwiach i zrób zdjęcie.",
        "app": "Dotknij “Nie udało się dostarczyć”, napisz, co się stało, i dotknij “Zapisz nieudaną próbę”."
      },
      "why": "Towar zostaje przy tobie, a nadawca jest powiadomiony w swojej aplikacji, więc może zadzwonić do odbiorcy albo powiedzieć ci, dokąd go zawieźć. SeeBuyGet nigdy nie wysyła SMS-a do odbiorcy."
    },
    "refused": {
      "ask": "Odbiorca odmawia towaru przy drzwiach. Co się z nim dzieje?",
      "options": {
        "keep": "Zatrzymujesz go, aż nadawca powie, dokąd idzie.",
        "leave": "Zostawiasz go przy drzwiach: odmówiony czy nie, został tam przywieziony i zlecenie jest wykonane.",
        "hub": "Zawozisz go do najbliższego huba."
      },
      "why": "Nadawca ma 48 godzin, żeby powiedzieć: z powrotem, w inne miejsce albo porzucony. Wieziesz go dalej jako nowy ładunek, za który płaci nadawca. Bez odpowiedzi wraca tam, skąd został odebrany."
    },
    "reservation": {
      "ask": "Przy odbiorze jeden worek jest podarty. Co robisz?",
      "options": {
        "later": "Powiedz o tym dopiero przy drzwiach odbiorcy, gdy dostarczasz towar.",
        "note": "Napisz to w polu na coś nie tak, zanim dotkniesz “Potwierdź odbiór”.",
        "fix": "Zaklej go i nic nie mów; to tylko małe rozdarcie."
      },
      "why": "Trafia to na list przewozowy jako twoje zastrzeżenie: list pokazuje wtedy, że towar był taki, zanim został przejęty."
    },
    "held": {
      "ask": "Policja zatrzymuje cię w trasie i wstrzymuje ładunek. Co robisz w aplikacji?",
      "options": {
        "office": "Nic w aplikacji: zadzwoń do biura, a jeśli chcą, niech powiedzą nadawcy ładunku i SeeBuyGet.",
        "drive": "Oznaczasz ładunek jako dostarczony, bo jest poza twoimi rękami.",
        "say": "Dotknij “Zatrzymała cię policja albo służba celna?”, napisz, kto go wstrzymuje, a potem “Zgłoś — zespół SeeBuyGet dowie się od razu”."
      },
      "why": "Zespół SeeBuyGet, nadawca ładunku i twoje biuro są powiadomieni od razu. Gdy jedziesz dalej, dotknij “Puść — jedziemy dalej”."
    },
    "nosignal": {
      "ask": "Które z tego wymaga zasięgu?",
      "options": {
        "end": "Zakończenie zmiany.",
        "start": "Rozpoczęcie zmiany.",
        "seal": "Odczyt plomby worka, który hub załadował na ciebie."
      },
      "why": "Zakończenie zmiany i odczyt plomby czekają w twoim telefonie i pójdą, gdy będzie zasięg. Rozpoczęcie zmiany i przyjęcie oferty wymagają połączenia."
    },
    "shipper": {
      "ask": "Ładunek mówi: “Nadawca płaci ci bezpośrednio, po uzgodnionej tu cenie.” Kto ci za niego płaci?",
      "options": {
        "sbg": "SeeBuyGet, dzień po dostawie.",
        "receiver": "Odbiorca, gotówką przy drzwiach.",
        "shipper": "Nadawca ładunku, po uzgodnionej cenie."
      },
      "why": "SeeBuyGet za taki ładunek nic nie płaci. Gdy nadawca ładunku zapłaci, zaznacz, że ci zapłacono; jeśli nie zapłacił, możesz o tym powiedzieć później w sekcji Zarobki."
    },
    "payphone": {
      "ask": "Nadawca pokazuje ci wiadomość o płatności na swoim telefonie. Co robisz?",
      "options": {
        "theirs": "Jego ekran wystarczy: zaznacz, że ci zapłacono.",
        "own": "Sprawdź na własnym telefonie, czy pieniądze wpłynęły.",
        "photo": "Zrób zdjęcie jego ekranu jako dowód i zaznacz, że ci zapłacono."
      },
      "why": "Wiadomość o płatności można sfałszować. Twój własny telefon pokazuje, czy ci zapłacono."
    },
    "handback": {
      "ask": "Masz zarezerwowany ładunek. Przed odbiorem twój pojazd ma problem. Co robisz?",
      "options": {
        "handback": "Otwórz ładunek, dotknij “Nie mogę przyjąć tego ładunku” i napisz dlaczego.",
        "silent": "Nie jedź; ładunek sam wygaśnie po chwili.",
        "friend": "Oddaj ładunek innemu znajomemu kierowcy i nie mów o tym ani biuru, ani nadawcy."
      },
      "why": "Dopóki towar nie jest w pojeździe, ładunek można oddać. Wraca na giełdę, a twój powód jest zapisany."
    },
    "answer": {
      "ask": "Zgłoszono problem z ładunkiem dostarczonym przez ciebie, w “Moje ładunki › Zgłoszone problemy”. Co robisz?",
      "options": {
        "call": "Zadzwoń do osoby, która zgłosiła, i ustalcie między sobą, co jej zwrócić.",
        "once": "Odpowiedz raz: co zauważono przy odbiorze i przy drzwiach, ze swoim zdjęciem, jeśli je masz.",
        "nothing": "Nic: pracownicy SeeBuyGet decydują o tym bez ciebie."
      },
      "why": "Twoja odpowiedź jest pokazana obok zgłoszenia. Wynik zależy od tego, co zapisano, i jest taki sam dla wszystkich."
    }
  }
};
