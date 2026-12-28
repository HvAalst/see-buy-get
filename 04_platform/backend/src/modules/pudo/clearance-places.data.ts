/*
 * 2026-12-28 — WHERE GOODS ARE CLEARED: the seaports, airports, land borders and inland customs stations somebody looking for a
 * clearing agent picks from on a map (the owner: "Find a clearing agent … should … actually open a map with a search and a picker").
 *
 * One line each: kind | country, or both countries of a border | name | latitude | longitude | other names, by `;`.
 * Kinds: P seaport or lake port · A airport · B border post · I inland customs station (a dry port, a container depot).
 *
 * Sources, all free to use: the ports of Natural Earth (public domain), each put in its country by Natural Earth's borders, with
 * its UN/LOCODE where one matched; the large airports with scheduled flights of OurAirports (public domain); the border posts and
 * inland stations written by hand and each checked against OpenStreetMap. A place missing here is still found by its name: the
 * finder takes what somebody typed. It is a list to pick from, never a claim that a customs office is open there today.
 */
export const CLEARANCE_PLACE_LINES = `
A|AE|Al Ain International Airport|24.262|55.609|AAN
A|AE|Al Maktoum International Airport|24.896|55.162|DWC;Dubai
A|AE|Dubai International Airport|25.250|55.371|DXB
A|AE|Fujairah International Airport|25.108|56.328|FJR
A|AE|Ras Al Khaimah International Airport|25.614|55.939|RKT
A|AE|Sharjah International Airport|25.329|55.517|SHJ
A|AE|Zayed International Airport|24.441|54.649|AUH;Abu Dhabi
P|AE|Abu Dhabi|24.525|54.373|AEMZD
P|AE|Al Fujayrah|25.178|56.357|AEFJR
P|AE|Dubai|25.267|55.269|AEDXB
B|AE,OM|Hatta – Al Wajajah|24.807|56.201
B|AE,SA|Al Ghuwaifat – Al Batha|24.128|51.618
A|AF|Ahmad Shah Baba International Airport|31.506|65.848|KDH;Kandahar
A|AF|Herat - Khwaja Abdullah Ansari International Airport|34.210|62.228|HEA;Guzara
A|AF|Kabul International Airport|34.566|69.212|KBL
A|AF|Mazar-i-Sharif International Airport|36.704|67.210|MZR
A|AG|V. C. Bird International Airport|17.137|-61.793|ANU;Osbourn
P|AG|Saint John's|17.123|-61.852|AGSJO
A|AL|Tirana International Airport Mother Teresa|41.415|19.721|TIA;Rinas
P|AL|Durres|41.308|19.453
A|AM|Shirak International Airport|40.750|43.859|LWN;Gyumri
A|AM|Zvartnots International Airport|40.149|44.398|EVN;Yerevan
A|AO|Dr. Antonio Agostinho Neto International Airport|-9.051|13.499|NBJ;Luanda
P|AO|Ambriz|-7.833|13.094
P|AO|Cabinda|-5.550|12.190
P|AO|Lobito|-12.337|13.569
P|AO|Luanda|-8.784|13.251
P|AO|Namibe|-15.194|12.135
P|AO|Soyo|-6.121|12.320
A|AR|Aeroparque Jorge Newbery|-34.559|-58.416|AEP;Buenos Aires
A|AR|Ezeiza International Airport - Ministro Pistarini|-34.822|-58.536|EZE;Buenos Aires
A|AR|General Enrique Mosconi International Airport|-45.787|-67.463|CRD;Comodoro Rivadavia
A|AR|Gobernador Horacio Guzman International Airport|-24.393|-65.098|JUJ;San Salvador de Jujuy
A|AR|Governor Francisco Gabrielli International Airport|-32.832|-68.793|MDZ;Mendoza
A|AR|Ingeniero Aeronáutico Ambrosio L.V. Taravella International Airport|-31.312|-64.208|COR;Cordoba
A|AR|Martín Miguel de Güemes International Airport|-24.856|-65.486|SLA;Salta
A|AR|Piloto Civil Norberto Fernández International Airport|-51.609|-69.309|RGL;Rio Gallegos
A|AR|Presidente Perón International Airport|-38.949|-68.156|NQN;Neuquén
A|AR|Resistencia International Airport|-27.450|-59.056|RES
A|AR|Rosario Islas Malvinas International Airport|-32.904|-60.785|ROS
A|AR|Teniente Benjamín Matienzo International Airport|-26.837|-65.104|TUC;San Miguel de Tucumán
A|AR|Teniente Luis Candelaria International Airport|-41.151|-71.158|BRC;San Carlos de Bariloche
P|AR|Bahia Blanca|-38.791|-62.271|ARINW
P|AR|Buenos Aires|-34.599|-58.370|ARBUE
P|AR|Caleta Olivia|-46.433|-67.508
P|AR|Campana|-34.153|-58.951|ARCMP
P|AR|Comodoro Rivadavia|-45.856|-67.460
P|AR|Ingeniero White/Bahia Blanca|-38.792|-62.260|ARINW
P|AR|La Plata|-34.855|-57.890|ARLPG
P|AR|Mar del Plata|-38.043|-57.533|ARMDQ
P|AR|Puerto Belgrano/Bahia Blanca|-38.894|-62.101|ARBHI
P|AR|Puerto Deseado|-47.756|-65.904|ARPUD
P|AR|Puerto Galvan/Bahia Blanca|-38.783|-62.301|ARBHI
P|AR|Puerto Madryn|-42.736|-65.033|ARPMY
P|AR|Rio Gallegos|-51.612|-69.218|ARRGL
P|AR|Rio Grande|-53.794|-67.702|ARRGA
P|AR|San Julian|-49.300|-67.719|ARULA
P|AR|Ushuaia|-54.809|-68.301|ARUSH
P|AR|Zarate|-34.099|-59.005|ARZAE
A|AS|Pago Pago International Airport|-14.331|-170.710|PPG
P|AS|Pago Pago|-14.274|-170.688|ASPPG
A|AT|Graz Airport|46.991|15.440|GRZ;Feldkirchen bei Graz
A|AT|Innsbruck Airport|47.260|11.344|INN
A|AT|Klagenfurt Airport|46.643|14.338|KLU;Klagenfurt am Wörthersee
A|AT|Linz-Hörsching Airport|48.235|14.188|LNZ
A|AT|Salzburg Airport|47.793|13.004|SZG
A|AT|Vienna International Airport|48.110|16.570|VIE
A|AU|Adelaide International Airport|-34.948|138.533|ADL
A|AU|Brisbane International Airport|-27.384|153.117|BNE
A|AU|Broome International Airport|-17.949|122.228|BME
A|AU|Cairns International Airport|-16.879|145.749|CNS
A|AU|Darwin International Airport / RAAF Darwin|-12.415|130.882|DRW
A|AU|Gold Coast Airport|-28.166|153.507|OOL
A|AU|Hobart International Airport|-42.837|147.513|HBA
A|AU|Melbourne Airport|-37.671|144.838|MEL
A|AU|Melbourne Avalon International Airport|-38.040|144.467|AVV;Geelong
A|AU|Newcastle Airport|-32.796|151.835|NTL;Williamtown
A|AU|Perth International Airport|-31.940|115.967|PER
A|AU|Port Hedland International Airport|-20.383|118.630|PHE
A|AU|Sunshine Coast Airport|-26.593|153.083|MCY;Maroochydore
A|AU|Sydney Kingsford Smith International Airport|-33.946|151.177|SYD
A|AU|Toowoomba Wellcamp Airport|-27.558|151.793|WTB
A|AU|Western Sydney International (Nancy-Bird Walton) Airport|-33.883|150.713|WSI
P|AU|Adelaide|-34.799|138.508|AUADL
P|AU|Albany|-35.032|117.887
P|AU|Barrow Island|-20.726|115.471
P|AU|Botany Bay|-33.973|151.210
P|AU|Bowen|-20.021|148.251
P|AU|Brisbane|-27.383|153.168|AUPBN
P|AU|Broome|-18.003|122.209
P|AU|Bunbury|-33.315|115.651
P|AU|Bundaberg|-24.767|152.388
P|AU|Burketown|-17.554|139.738|AUBUC
P|AU|Burnie|-41.053|145.908
P|AU|Cairns|-16.930|145.776
P|AU|Carnarvon|-24.895|113.643
P|AU|Coffs Harbour|-30.308|153.141
P|AU|Cooktown|-15.460|145.244
P|AU|Darwin|-12.470|130.855|AUDRW
P|AU|Derby|-17.292|123.605
P|AU|Devonport|-41.168|146.368|AUEVP
P|AU|Eden|-37.072|149.905
P|AU|Esperance|-33.872|121.893
P|AU|Fremantle|-32.047|115.738|AUNFM
P|AU|Geelong|-38.127|144.387|AUGWT
P|AU|George Town|-41.110|146.820
P|AU|Geraldton|-28.773|114.601
P|AU|Gladstone|-23.830|151.252
P|AU|Hobart|-42.880|147.336|AUHBA
P|AU|Karumba|-17.489|140.833|AUKRB
P|AU|Kingscote|-35.655|137.640
P|AU|Mackay|-21.108|149.224|AUMKY
P|AU|Maryborough|-25.295|152.906
P|AU|Melbourne|-37.833|144.917|AUPOR
P|AU|Newcastle|-32.907|151.769
P|AU|Perth|-31.965|115.855|AUPER
P|AU|Port Augusta|-32.489|137.757
P|AU|Port Hedland|-20.317|118.573
P|AU|Port Kembla|-34.462|150.894|AUKGA
P|AU|Port Lincoln|-34.718|135.869
P|AU|Port Pirie|-33.177|138.007
P|AU|Portland|-38.349|141.609
P|AU|Rockhampton|-23.851|151.284
P|AU|Strahan|-42.158|145.321
P|AU|Sydney|-33.862|151.189|AUSYD
P|AU|Thursday Island|-10.586|142.219
P|AU|Townsville|-19.251|146.825
P|AU|Weipa|-12.670|141.867
P|AU|Whyalla|-33.038|137.591
P|AU|Wyndham|-15.451|128.101
A|AW|Queen Beatrix International Airport|12.501|-70.014|AUA;Oranjestad
P|AW|Oranjestad|12.520|-70.039
P|AW|Sint Nicolaas|12.438|-69.924
A|AZ|Ganja International Airport|40.739|46.320|GNJ
A|AZ|Heydar Aliyev International Airport|40.473|50.051|GYD;Baku
A|AZ|Nakhchivan International Airport|39.189|45.458|NAJ
A|BA|Banja Luka International Airport|44.941|17.298|BNX;Mahovljani
A|BA|Mostar International Airport|43.282|17.846|OMO
A|BA|Sarajevo International Airport|43.825|18.331|SJJ
A|BA|Tuzla International Airport|44.460|18.724|TZL;Dubrave Gornje
A|BB|Grantley Adams International Airport|13.075|-59.491|BGI;Bridgetown
P|BB|Bridgetown|13.107|-59.624
A|BD|Hazrat Shahjalal International Airport|23.843|90.398|DAC;Dhaka
A|BD|Osmany International Airport|24.964|91.865|ZYL;Sylhet
A|BD|Shah Amanat International Airport|22.250|91.813|CGP;Chattogram
P|BD|Chittagong|22.269|91.826
P|BD|Mongla|22.487|89.586
A|BE|Brussels Airport|50.901|4.484|BRU;Zaventem;Brussels
A|BE|Brussels South Charleroi Airport|50.462|4.460|CRL;Charleroi
A|BE|Ostend-Bruges International Airport|51.200|2.875|OST;Oostende
P|BE|Antwerp|51.298|4.294|BEANR
P|BE|Brussels|50.886|4.386|BEMSJ
P|BE|Ghent|51.114|3.767|BEGNE
P|BE|Ostend|51.230|2.934|BEOST
P|BE|Zeebrugge|51.336|3.205|BEZEE
A|BF|Bobo Dioulasso Airport|11.160|-4.331|BOY
A|BF|Ouagadougou Thomas Sankara International Airport|12.353|-1.512|OUA
A|BG|Burgas Airport|42.570|27.515|BOJ
A|BG|Plovdiv International Airport|42.068|24.851|PDV
A|BG|Sofia Airport|42.696|23.418|SOF
A|BG|Varna Airport|43.232|27.825|VAR
I|BG|Plovdiv|42.150|24.750
I|BG|Sofia|42.690|23.360
P|BG|Burgas|42.470|27.458
P|BG|Lom, Danube|43.830|23.250
P|BG|Ruse, Danube|43.850|25.940
P|BG|Varna|43.194|27.889|BGKVN
B|BG,MK|Gyueshevo – Deve Bair|42.219|22.461
B|BG,MK|Zlatarevo – Novo Selo|41.397|22.963
B|BG,RS|Kalotina – Gradina|42.999|22.832
B|BG,RS|Vrashka Chuka – Vrška Čuka|43.850|22.379
B|BG,TR|Kapitan Andreevo – Kapıkule|41.719|26.349
B|BG,TR|Lesovo – Hamzabeyli|41.962|26.606
B|BG,TR|Malko Tarnovo – Dereköy|41.968|27.459
A|BH|Bahrain International Airport|26.267|50.638|BAH;Manama
P|BH|Mina Sulman Port|26.199|50.608|BHMIN
P|BH|Sitrah|26.159|50.659|BHSIT
A|BI|Bujumbura Melchior Ndadaye International Airport|-3.324|29.319|BJM
I|BI|Bujumbura port|-3.380|29.340
B|BI,TZ|Kobero – Kabanga|-2.665|30.410
B|BI,TZ|Mugina – Manyovu|-4.433|29.775
A|BJ|Cotonou Cadjehoun International Airport|6.357|2.384|COO
P|BJ|Cotonou|6.347|2.422
B|BJ,NG|Sèmè-Kraké|6.378|2.704
A|BM|L.F. Wade International Airport|32.364|-64.678|BDA;Hamilton
P|BM|Hamilton|32.291|-64.776
P|BM|Saint George|32.379|-64.673|BMSGE
A|BN|Brunei International Airport|4.944|114.928|BWN;Bandar Seri Begawan
A|BO|Alcantarí International Airport|-19.247|-65.150|SRE;Sucre
A|BO|El Alto International Airport|-16.510|-68.189|LPB;La Paz
A|BO|Jorge Wilsterman International Airport|-17.421|-66.177|CBB;Cochabamba
A|BO|Joya Andina International Airport|-20.441|-66.858|UYU;Quijarro
A|BO|Juan Mendoza International Airport|-17.956|-67.076|ORU;Oruro
A|BO|Viru Viru International Airport|-17.645|-63.135|VVI;Santa Cruz
A|BQ|Flamingo International Airport|12.131|-68.269|BON;Kralendijk
P|BQ|Kralendijk, Bonaire|12.148|-68.274
A|BR|Cataratas International Airport|-25.594|-54.489|IGU;Foz do Iguaçu
A|BR|Congonhas–Deputado Freitas Nobre Airport|-23.628|-46.655|CGH;São Paulo
A|BR|Curitiba-Afonso Pena International Airport|-25.529|-49.176|CWB
A|BR|Deputado Luiz Eduardo Magalhães International Airport|-12.909|-38.322|SSA;Salvador
A|BR|Eduardo Gomes International Airport|-3.039|-60.050|MAO;Manaus
A|BR|Eurico de Aguiar Salles International Airport|-20.258|-40.285|VIX;Vitória
A|BR|Governador Jorge Teixeira de Oliveira International Airport|-8.708|-63.902|PVH;Porto Velho
A|BR|Hercílio Luz International Airport|-27.670|-48.553|FLN;Florianópolis
A|BR|Marechal Cunha Machado International Airport|-2.586|-44.235|SLZ;São Luís
A|BR|Ministro Victor Konder International Airport|-26.879|-48.651|NVT;Navegantes
A|BR|Pinto Martins International Airport|-3.776|-38.533|FOR;Fortaleza
A|BR|Porto Alegre-Salgado Filho International Airport|-29.994|-51.167|POA
A|BR|Porto Seguro International Airport|-16.438|-39.081|BPS
A|BR|Presidente Castro Pinto International Airport|-7.149|-34.951|JPA;João Pessoa
A|BR|Presidente Juscelino Kubitschek International Airport|-15.869|-47.921|BSB;Brasília
A|BR|Recife / Guararapes - Gilberto Freyre International Airport|-8.127|-34.923|REC
A|BR|Rio Branco-Plácido de Castro International Airport|-9.869|-67.894|RBR
A|BR|Rio de Janeiro Galeão – Tom Jobim International Airport|-22.810|-43.251|GIG
A|BR|Rio Grande do Norte / São Gonçalo do Amarante–Governador Aluízio Alves International Airport|-5.770|-35.367|NAT;Natal
A|BR|Santa Genoveva International Airport|-16.632|-49.221|GYN;Goiânia
A|BR|Santos Dumont Airport|-22.910|-43.163|SDU;Rio de Janeiro
A|BR|São Paulo / Guarulhos–Governor André Franco Montoro International Airport|-23.431|-46.470|GRU
A|BR|Tancredo Neves International Airport|-19.636|-43.967|CNF;Belo Horizonte
A|BR|Val de Cans / Júlio Cezar Ribeiro International Airport|-1.379|-48.476|BEL;Belém
A|BR|Várzea Grande–Marechal Rondon International Airport|-15.653|-56.117|CGB;Cuiabá
A|BR|Viracopos International Airport|-23.007|-47.135|VCP;Campinas
A|BR|Zumbi dos Palmares International Airport|-9.513|-35.792|MCZ;Maceió
P|BR|Aracaju|-10.925|-37.040|BRAJU
P|BR|Belem|-1.452|-48.485|BRBEL
P|BR|Fortaleza|-3.717|-38.521|BRFOR
P|BR|Ilheus|-14.780|-39.026|BRIOS
P|BR|Macapa|0.032|-51.043|BRMCP
P|BR|Maceio|-9.679|-35.722|BRMCZ
P|BR|Mucuripe|-3.708|-38.473
P|BR|Natal|-5.783|-35.200|BRNAT
P|BR|Navegantes|-26.899|-48.654|BRNVT
P|BR|Niteroi|-22.879|-43.125|BRNTR
P|BR|Paranagua|-25.501|-48.519|BRPNG
P|BR|Pelotas|-31.782|-52.324|BRPET
P|BR|Porto Alegre|-30.017|-51.224|BRPOA
P|BR|Recife|-8.054|-34.869|BRREC
P|BR|Rio de Janeiro|-22.883|-43.192|BRRIO
P|BR|Rio Grande|-32.056|-52.076|BRRIG
P|BR|Salvador|-12.959|-38.505|BRSSA
P|BR|Santos|-23.969|-46.301|BRSSZ
P|BR|Sao Francisco do Sul|-26.238|-48.635|BRSFS
P|BR|Vitoria|-20.323|-40.335|BRVIX
A|BS|Grand Bahama International Airport|26.558|-78.696|FPO;Freeport
A|BS|Lynden Pindling International Airport|25.039|-77.466|NAS;Nassau
A|BS|San Salvador International Airport|24.063|-74.523|ZSA
P|BS|Freeport|26.538|-78.728
P|BS|Nassau|25.077|-77.321|BSNAS
A|BT|Paro International Airport|27.403|89.425|PBH
A|BW|Kasane International Airport|-17.832|25.166|BBK
A|BW|Maun International Airport|-19.970|23.431|MUB
A|BW|Phillip Gaonwe Matante International Airport|-21.159|27.469|FRW;Francistown
A|BW|Sir Seretse Khama International Airport|-24.555|25.918|GBE;Gaborone
B|BW,ZA|Skilpadshek – Pioneer Gate|-25.275|25.713
B|BW,ZM|Kazungula|-17.790|25.262
A|BY|Brest International Airport|52.108|23.897|BQT
A|BY|Minsk National Airport|53.888|28.040|MSQ
A|BZ|Philip S. W. Goldson International Airport|17.540|-88.304|BZE;Belize City
P|BZ|Belize City|17.480|-88.202|BZTZA
A|CA|Calgary International Airport|51.119|-114.010|YYC
A|CA|Edmonton International Airport|53.310|-113.580|YEG
A|CA|Halifax / Stanfield International Airport|44.881|-63.509|YHZ
A|CA|John C. Munro Hamilton International Airport|43.171|-79.929|YHM
A|CA|Kelowna International Airport|49.956|-119.378|YLW
A|CA|Montreal / Pierre Elliott Trudeau International Airport|45.468|-73.742|YUL
A|CA|Ottawa Macdonald-Cartier International Airport|45.322|-75.669|YOW
A|CA|Quebec Jean Lesage International Airport|46.791|-71.393|YQB
A|CA|Saskatoon John G. Diefenbaker International Airport|52.171|-106.701|YXE
A|CA|St. John's International Airport|47.619|-52.752|YYT
A|CA|Toronto Pearson International Airport|43.676|-79.629|YYZ
A|CA|Vancouver International Airport|49.194|-123.184|YVR
A|CA|Victoria International Airport|48.647|-123.428|YYJ
A|CA|Windsor International Airport|42.276|-82.956|YQG
A|CA|Winnipeg / James Armstrong Richardson International Airport|49.910|-97.240|YWG
P|CA|Argentia|47.293|-53.987|CANWP
P|CA|Bathurst|47.617|-65.650
P|CA|Campbell River|50.032|-125.239|CACAM
P|CA|Caraquet|47.796|-64.925
P|CA|Charlottetown|46.232|-63.119|CACHA
P|CA|Chatham|47.034|-65.468
P|CA|Chicoutimi|48.430|-71.053|CASHC
P|CA|Clarenville|48.163|-53.957|CACLE
P|CA|Comox|49.671|-124.924
P|CA|Corner Brook|48.961|-57.936|CACBK
P|CA|Detroit|42.330|-83.030
P|CA|Digby|44.625|-65.752
P|CA|Esquimalt|48.436|-123.434
P|CA|Gaspe|48.824|-64.437|CAGPE
P|CA|Goderich|43.750|-81.730
P|CA|Goose Bay|53.384|-60.342|CAGOO
P|CA|Grand Bank|47.100|-55.751|CAGRB
P|CA|Halifax|44.657|-63.574
P|CA|Hamilton|43.250|-79.850
P|CA|Harbour Grace|47.690|-53.217|CAHRE
P|CA|Liverpool|44.043|-64.704
P|CA|Masset|54.007|-132.141
P|CA|Matane|48.842|-67.571
P|CA|Midland|44.750|-79.910
P|CA|Montreal|45.544|-73.525|CAMRE
P|CA|Nanaimo|49.169|-123.926
P|CA|Nanisivik|73.069|-84.543
P|CA|New Richmond|48.139|-65.835
P|CA|North Sydney|46.209|-60.239
P|CA|Ocean Falls|52.351|-127.689
P|CA|Ottawa|45.430|-75.700|CAYOW
P|CA|Owen Sound|44.580|-80.930
P|CA|Pictou|45.675|-62.704
P|CA|Port Alberni|49.230|-124.819
P|CA|Port Hardy|50.721|-127.484
P|CA|Port Hawkesbury|45.610|-61.356
P|CA|Powell River|49.835|-124.525
P|CA|Prince Rupert|54.310|-130.337
P|CA|Quebec|46.806|-71.209
P|CA|Rimouski|48.478|-68.508
P|CA|Riviere-du-Loup|47.847|-69.568|CARDL
P|CA|Saint-Anthony|51.367|-55.577|CASAT
P|CA|Saint-John|45.268|-66.060|CASJB
P|CA|Saint-John's|47.563|-52.692|CASJF
P|CA|Sandspit|53.255|-131.820
P|CA|Sept-Iles|50.206|-66.384|CASEI
P|CA|Shelburne|43.750|-65.318
P|CA|Sorel|46.041|-73.118|CASVD
P|CA|Springdale|49.500|-56.060|CASPD
P|CA|Squamish|49.683|-123.167
P|CA|Stephenville|48.535|-58.541|CASTV
P|CA|Stewart|55.929|-129.990
P|CA|Summerside|46.389|-63.787
P|CA|Sydney|46.142|-60.203|CASRV
P|CA|Tahsis|49.917|-126.654
P|CA|Toronto|43.610|-79.380|CAYTZ
P|CA|Trenton|44.100|-77.560
P|CA|Trois-Rivieres (Three Rivers)|46.336|-72.539
P|CA|Tuktoyaktuk|69.431|-132.986
P|CA|Vancouver|49.298|-123.071|CAWVR
P|CA|Victoria|48.431|-123.407|CAVIC
P|CA|Windsor|42.310|-83.030
P|CA|Yarmouth|43.836|-66.121
A|CC|Cocos (Keeling) Islands Airport|-12.192|96.834|CCK;West Island
A|CD|Bangoka International Airport|0.482|25.338|FKI;Kisangani
A|CD|Goma International Airport|-1.667|29.238|GOM
A|CD|Lubumbashi International Airport|-11.591|27.531|FBM
A|CD|Ndjili International Airport|-4.386|15.445|FIH;Kinshasa
A|CF|Bangui M'Poko International Airport|4.398|18.519|BGF
A|CG|Antonio Agostinho-Neto International Airport|-4.816|11.887|PNR;Pointe Noire
A|CG|Maya-Maya International Airport|-4.252|15.253|BZV;Brazzaville
P|CG|Pointe Noire|-4.784|11.827|CGPNR
A|CH|Geneva International Airport|46.238|6.109|GVA
A|CH|Zürich Airport|47.458|8.548|ZRH
A|CI|Félix-Houphouët-Boigny International Airport|5.261|-3.926|ABJ;Abidjan
P|CI|Abidjan|5.233|-3.967|CIABJ
P|CI|San-Pedro|4.743|-6.617|CISPY
A|CK|Rarotonga International Airport|-21.203|-159.806|RAR;Avarua
A|CL|Andrés Sabella Gálvez International Airport|-23.445|-70.445|ANF;Antofagasta
A|CL|Carriel Sur International Airport|-36.772|-73.063|CCP;Concepcion
A|CL|Comodoro Arturo Merino Benítez International Airport|-33.390|-70.795|SCL;Santiago
A|CL|Diego Aracena International Airport|-20.536|-70.181|IQQ;Iquique
A|CL|El Tepual International Airport|-41.443|-73.094|PMC;Puerto Montt
A|CL|La Araucanía International Airport|-38.926|-72.651|ZCO;Temuco
A|CL|Mataveri International Airport|-27.165|-109.421|IPC;Isla De Pascua
A|CL|President Carlos Ibáñez International Airport|-53.003|-70.855|PUQ;Punta Arenas
P|CL|Ancud|-41.869|-73.826|CLZUD
P|CL|Antofagasta|-23.650|-70.404|CLANF
P|CL|Arica|-18.473|-70.322|CLARI
P|CL|Castro|-42.483|-73.767|CLWCA
P|CL|Chanaral|-26.351|-70.634|CLCNR
P|CL|Coronel|-37.028|-73.153|CLCNL
P|CL|Iquique|-20.203|-70.152|CLIQQ
P|CL|Lota|-37.098|-73.158|CLLTA
P|CL|Puerto Montt|-41.484|-72.954|CLPMC
P|CL|Puerto Natales|-51.731|-72.509|CLPNT
P|CL|Punta Arenas|-53.168|-70.905|CLPUQ
P|CL|San Antonio|-33.587|-71.618|CLSAI
P|CL|Talcahuano|-36.705|-73.102|CLTAL
P|CL|Taltal|-25.397|-70.485|CLTTC
P|CL|Tocopilla|-22.086|-70.206|CLTOQ
P|CL|Valdivia|-39.817|-73.227|CLZAL
P|CL|Valparaiso|-33.035|-71.619|CLVAP
A|CM|Douala International Airport|4.006|9.719|DLA
A|CM|Garoua International Airport|9.335|13.372|GOU
A|CM|Yaoundé Nsimalen International Airport|3.723|11.553|NSI
P|CM|Douala|4.055|9.686
A|CN|Baotou Donghe International Airport|40.560|109.997|BAV
A|CN|Beijing Capital International Airport|40.077|116.597|PEK
A|CN|Beijing Daxing International Airport|39.501|116.414|PKX
A|CN|Changchun Longjia International Airport|43.996|125.685|CGQ
A|CN|Changsha Huanghua International Airport|28.189|113.220|CSX
A|CN|Chengdu Shuangliu International Airport|30.558|103.946|CTU
A|CN|Chengdu Tianfu International Airport|30.313|104.441|TFU
A|CN|Chongqing Jiangbei International Airport|29.712|106.652|CKG
A|CN|Dalian Zhoushuizi International Airport|38.966|121.538|DLC
A|CN|Datong Yungang International Airport|40.061|113.481|DAT
A|CN|Dunhuang Mogao International Airport|40.162|94.813|DNH
A|CN|Ezhou Huahu International Airport|30.341|115.039|EHU
A|CN|Fuzhou Changle International Airport|25.929|119.673|FOC
A|CN|Guangzhou Baiyun International Airport|23.392|113.299|CAN
A|CN|Guilin Liangjiang International Airport|25.220|110.040|KWL
A|CN|Guiyang Longdongbao International Airport|26.542|106.804|KWE
A|CN|Haikou Meilan International Airport|19.935|110.459|HAK
A|CN|Hangzhou Xiaoshan International Airport|30.236|120.429|HGH
A|CN|Harbin Taiping International Airport|45.623|126.250|HRB
A|CN|Hefei Xinqiao International Airport|31.988|116.977|HFE
A|CN|Hohhot Shengle International Airport|40.480|111.573|HET
A|CN|Huai'an Lianshui Airport|33.793|119.127|HIA
A|CN|Huangshan Tunxi International Airport|29.733|118.256|TXN
A|CN|Hulunbuir Hailar Airport|49.209|119.822|HLD
A|CN|Jiayuguan International Airport|39.859|98.339|JGN
A|CN|Jieyang Chaoshan International Airport|23.552|116.503|SWA
A|CN|Jinan Yaoqiang International Airport|36.857|117.216|TNA
A|CN|Kashgar Laining International Airport|39.542|76.020|KHG
A|CN|Kunming Changshui International Airport|25.110|102.937|KMG
A|CN|Lanzhou Zhongchuan International Airport|36.515|103.620|LHW
A|CN|Lhasa Gonggar International Airport|29.298|90.912|LXA;Shannan
A|CN|Lianyungang Huaguoshan International Airport|34.414|119.179|LYG
A|CN|Lijiang Sanyi International Airport|26.677|100.245|LJG
A|CN|Luoyang Beijiao Airport|34.741|112.388|LYA
A|CN|Nanchang Changbei International Airport|28.865|115.903|KHN
A|CN|Nanjing Lukou International Airport|31.735|118.866|NKG
A|CN|Nanning Wuxu International Airport|22.598|108.182|NNG
A|CN|Ningbo Lishe International Airport|29.827|121.462|NGB
A|CN|Ordos Ejin Horo International Airport|39.494|109.860|DSN
A|CN|Qingdao Jiaodong International Airport|36.362|120.088|TAO
A|CN|Qiqihar Sanjiazi Airport|47.230|123.914|NDG
A|CN|Quanzhou Jinjiang International Airport|24.796|118.589|JJN
A|CN|Sanya Phoenix International Airport|18.303|109.412|SYX
A|CN|Shanghai Hongqiao International Airport|31.198|121.334|SHA
A|CN|Shanghai Pudong International Airport|31.143|121.805|PVG
A|CN|Shenyang Taoxian International Airport|41.640|123.484|SHE
A|CN|Shenzhen Bao'an International Airport|22.639|113.803|SZX
A|CN|Shijiazhuang Zhengding International Airport|38.281|114.697|SJW
A|CN|Sunan Shuofang International Airport|31.497|120.430|WUX;Wuxi
A|CN|Taiyuan Wusu International Airport|37.747|112.628|TYN
A|CN|Tianjin Binhai International Airport|39.124|117.346|TSN
A|CN|Ürümqi Tianshan International Airport|43.914|87.479|URC
A|CN|Wenzhou Longwan International Airport|27.911|120.853|WNZ
A|CN|Wuhan Tianhe International Airport|30.775|114.214|WUH
A|CN|Xi'an Xianyang International Airport|34.442|108.762|XIY
A|CN|Xiamen Gaoqi International Airport|24.544|118.127|XMN
A|CN|Xigaze Peace Airport / Shigatse Air Base|29.351|89.299|RKZ
A|CN|Xining Caojiabao International Airport|36.528|102.040|XNN;Haidong
A|CN|Xishuangbanna Gasa International Airport|21.975|100.762|JHG;Jinghong
A|CN|Yancheng Nanyang International Airport|33.428|120.205|YNZ
A|CN|Yantai Penglai International Airport|37.660|120.978|YNT
A|CN|Yinchuan Hedong International Airport|38.323|106.393|INC
A|CN|Yiwu Airport|29.342|120.031|YIW
A|CN|Yuncheng Yanhu International Airport|35.118|111.034|YCU
A|CN|Zhangjiajie Hehua International Airport|29.105|110.443|DYG
A|CN|Zhanjiang Wuchuan International Airport|21.482|110.590|ZHA
A|CN|Zhengzhou Xinzheng International Airport|34.526|113.849|CGO
A|CN|Zhoushan Putuoshan International Airport|29.934|122.362|HSN
A|CN|Zhuhai Jinwan Airport|22.006|113.376|ZUH
P|CN|Beihai|21.459|109.071|CNBIH
P|CN|Changsha|28.200|112.980|Chang Sha
P|CN|Dalian|38.934|121.650|CNDAL
P|CN|Fuzhou|26.047|119.301|CNFZH
P|CN|Guangzhou|22.640|113.671|CNGZG
P|CN|Haikou|20.028|110.275|CNHKO
P|CN|Haimen|28.690|121.442|CNHME
P|CN|Wuhan|30.580|114.280|Hankow
P|CN|Jiangmen|22.503|113.002|CNJMN
P|CN|Jiangyin|31.932|120.221|CNJIA
P|CN|Lianyungang|34.745|119.408|CNLYG
P|CN|Nanjing|32.080|118.750|CNNJI
P|CN|Ningbo|29.867|121.553|CNNBO
P|CN|Qingdao|36.096|120.317|CNQIN
P|CN|Qinhuangdao|39.907|119.586|CNSHP
P|CN|Sanya|18.240|109.501
P|CN|Shanghai|31.222|121.487|CNSGH
P|CN|Shantou|23.355|116.704|CNSTG
P|CN|Tianjin|39.009|117.457|CNTXG
P|CN|Wenzhou|27.998|120.885|CNWZO
P|CN|Xiamen|24.450|118.020|CNXAM
P|CN|Yantai|37.571|121.389|CNYTG
P|CN|Yantian|22.574|114.267|CNYTN
P|CN|Yingkou|40.696|122.235
P|CN|Zhanjiang|21.170|110.406|CNZNG
P|CN|Zhoushan|30.003|122.103|CNMAJ
P|CN|Zhuhai|22.240|113.584|CNZUH
A|CO|Alfonso Bonilla Aragon International Airport|3.543|-76.382|CLO;Cali
A|CO|El Dorado International Airport|4.702|-74.147|BOG;Bogota
A|CO|Ernesto Cortissoz International Airport|10.890|-74.781|BAQ;Barranquilla
A|CO|Gustavo Rojas Pinilla International Airport|12.584|-81.711|ADZ;San Andrés
A|CO|Jose Maria Córdova International Airport|6.165|-75.423|MDE;Medellín
A|CO|Rafael Nuñez International Airport|10.442|-75.513|CTG;Cartagena
P|CO|Barranquilla|10.967|-74.756
P|CO|Buenaventura|3.883|-77.053
P|CO|Cartagena|10.403|-75.526|COSPC
P|CO|Santa Marta|11.252|-74.217
P|CO|Tolu|9.520|-75.585|COTLU
P|CO|Tumaco|1.813|-78.760
P|CO|Turbo|8.088|-76.734|COTRB
A|CR|Daniel Oduber Quirós International Airport|10.593|-85.544|LIR;Liberia
A|CR|Juan Santamaría International Airport|9.994|-84.209|SJO;San José
P|CR|Golfito|8.638|-83.167|CRGLF
P|CR|Moin|10.006|-83.074|CRMOB
P|CR|Puntarenas|9.982|-84.804|CRPAS
A|CU|Abel Santamaria International Airport|22.492|-79.943|SNU;Santa Clara
A|CU|Antonio Maceo International Airport|19.975|-75.836|SCU;Santiago
A|CU|Frank Pais International Airport|20.785|-76.316|HOG;Holguin
A|CU|Ignacio Agramonte International Airport|21.420|-77.848|CMW;Camaguey
A|CU|José Martí International Airport|22.989|-82.409|HAV;Havana
A|CU|Juan Gualberto Gomez International Airport|23.034|-81.435|VRA;Matanzas
P|CU|Banes|20.919|-75.703|CUBAN
P|CU|Baracoa|20.353|-74.502
P|CU|Caibarien|22.529|-79.469|CUCAI
P|CU|Cienfuegos|22.140|-80.454
P|CU|Isabela de Sagua|22.940|-80.008
P|CU|Manzanillo|20.337|-77.134
P|CU|Mariel|23.006|-82.756|CUMAR
P|CU|Matanzas|23.051|-81.537
P|CU|Nicaro|20.713|-75.551
P|CU|Nueva Gerona|21.903|-82.793
P|CU|Nuevitas|21.563|-77.240|CUNVT
P|CU|Santiago de Cuba|20.002|-75.857
A|CV|Amílcar Cabral International Airport|16.741|-22.949|SID;Espargos
A|CV|Aristides Pereira International Airport|16.136|-22.889|BVC;Rabil
A|CV|Cesaria Evora International Airport|16.833|-25.055|VXE;São Pedro
A|CV|Nelson Mandela International Airport|14.941|-23.485|RAI;Praia
P|CV|Praia|14.945|-23.503
A|CW|Hato International Airport|12.189|-68.960|CUR;Willemstad
P|CW|Curacao|12.119|-68.918|CWCUR
A|CY|Ercan International Airport|35.153|33.507|ECN;Tymbou
A|CY|Larnaca International Airport|34.875|33.625|LCA
A|CY|Paphos International Airport|34.718|32.486|PFO
P|CY|Famagusta|35.128|33.940|CYFMG
P|CY|Larnaca|34.924|33.639|CYLCA
P|CY|Limassol|34.650|33.018|CYLMS
A|CZ|České Budějovice South Bohemian Airport|48.948|14.428|JCL
A|CZ|Leoš Janáček Airport Ostrava|49.696|18.111|OSR;Mošnov
A|CZ|Pardubice Airport|50.015|15.740|PED
A|CZ|Václav Havel Airport Prague|50.101|14.260|PRG
A|DE|Berlin Brandenburg Airport|52.362|13.502|BER
A|DE|Bodensee Airport Friedrichshafen|47.671|9.511|FDH
A|DE|Bremen Airport|53.047|8.789|BRE
A|DE|Cologne Bonn Airport|50.866|7.143|CGN;Köln
A|DE|Dortmund Airport|51.518|7.612|DTM
A|DE|Dresden Airport|51.134|13.768|DRS
A|DE|Düsseldorf Airport|51.290|6.767|DUS
A|DE|Erfurt-Weimar Airport|50.978|10.961|ERF
A|DE|Frankfurt-Hahn Airport|49.946|7.262|HHN;Frankfurt am Main
A|DE|Frankfurt Main Airport|50.027|8.558|FRA;Frankfurt am Main
A|DE|Hamburg Helmut Schmidt Airport|53.630|9.988|HAM
A|DE|Hannover Airport|52.461|9.685|HAJ
A|DE|Karlsruhe Baden-Baden Airport|48.779|8.081|FKB;Rheinmünster
A|DE|Kassel Airport|51.418|9.392|KSF;Calden
A|DE|Leipzig / Halle Airport|51.421|12.233|LEJ;Schkeuditz
A|DE|Memmingen Allgau Airport|47.988|10.238|FMM
A|DE|Munich Airport|48.354|11.786|MUC
A|DE|Münster Osnabrück Airport|52.134|7.688|FMO;Greven
A|DE|Nuremberg Airport|49.499|11.078|NUE
A|DE|Paderborn Lippstadt Airport|51.613|8.617|PAD;Büren
A|DE|Stuttgart Airport|48.690|9.222|STR
A|DE|Weeze (Niederrhein) Airport|51.601|6.141|NRN
P|DE|Bremen|53.097|8.751|DEBLM
P|DE|Bremerhaven|53.564|8.553|DEBRV
P|DE|Cuxhaven|53.865|8.707|DECUX
P|DE|Eckernforde|54.474|9.836|DE5AI
P|DE|Emden|53.346|7.193|DEEME
P|DE|Flensburg|54.803|9.437|DEOI8
P|DE|Hamburg|53.525|9.958|DEHAM
P|DE|Helgoland|54.178|7.891|DEHGL
P|DE|Kiel|54.331|10.157|DEKEL
P|DE|Nordenham|53.487|8.490|DENHA
P|DE|Papenburg|53.096|7.369|DEPAP
P|DE|Rostock|54.153|12.118|DERSK
P|DE|Travemunde|53.952|10.868
P|DE|Wilhelmshaven|53.530|8.122|DEWVN
P|DE|Wismar|53.906|11.439|DEB8O
A|DJ|Djibouti-Ambouli Airport|11.547|43.160|JIB;Djibouti City
P|DJ|Djibouti|11.602|43.136|DJPOD
P|DJ|Doraleh|11.597|43.106
A|DK|Aalborg Airport|57.095|9.850|AAL
A|DK|Aarhus Airport|56.303|10.618|AAR
A|DK|Billund Airport|55.740|9.157|BLL
A|DK|Copenhagen Kastrup Airport|55.618|12.656|CPH
A|DK|Odense Hans Christian Andersen Airport|55.475|10.327|ODE
P|DK|Aalborg|57.061|10.005
P|DK|Esbjerg|55.466|8.434
P|DK|Fredericia|55.558|9.741
P|DK|Frederikshavn|57.438|10.541
P|DK|Haderslev|55.251|9.504
P|DK|Helsingor|56.034|12.617
P|DK|Horsens|55.854|9.868
P|DK|Kalundborg|55.669|11.086
P|DK|Kolding|55.493|9.493
P|DK|Nakskov|54.832|11.121
P|DK|Nyborg|55.299|10.807|DKNYB
P|DK|Nykobing Falster|54.771|11.857|DKNYF
P|DK|Odense|55.466|10.525
P|DK|Randers|56.460|10.053
P|DK|Ronne|55.096|14.688
P|DK|Rudkobing|54.940|10.705
P|DK|Skagen|57.719|10.589
P|DK|Sonderborg|54.907|9.777|DKSGD
P|DK|Svendborg|55.059|10.617
P|DK|Thisted|56.953|8.692
P|DK|Tuborg|55.726|12.584
P|DK|Vejle|55.706|9.552
P|DM|Roseau|15.296|-61.386
A|DO|Casa De Campo International Airport|18.452|-68.911|LRM;La Romana
A|DO|Cibao International Airport|19.404|-70.604|STI;Santiago
A|DO|Las Américas International Airport|18.430|-69.669|SDQ;Santo Domingo
A|DO|Punta Cana International Airport|18.567|-68.365|PUJ
P|DO|Barahona|18.212|-71.087
P|DO|Cabo Rojo|17.925|-71.655
P|DO|Puerto Plata|19.804|-70.701
P|DO|Rio Haina|18.420|-70.018
P|DO|Santo Domingo|18.475|-69.876|DOSDQ
A|DZ|Aguenar – Hadj Bey Akhamok Airport|22.811|5.451|TMR;Tamanrasset
A|DZ|Annaba Rabah Bitat Airport|36.827|7.813|AAE
A|DZ|Batna Mostefa Ben Boulaid Airport|35.752|6.309|BLJ
A|DZ|Biskra - Mohamed Khider Airport|34.793|5.739|BSK
A|DZ|Chlef Aboubakr Belkaid International Airport|36.217|1.341|CFK
A|DZ|Houari Boumediene Airport|36.694|3.215|ALG;Algiers
A|DZ|Jijel Ferhat Abbas Airport|36.794|5.874|GJL;Tahir
A|DZ|Mohamed Boudiaf International Airport|36.276|6.620|CZL;Constantine
A|DZ|Oran Es-Sénia (Ahmed Ben Bella) International Airport|35.621|-0.622|ORN
A|DZ|Soummam–Abane Ramdane Airport|36.713|5.070|BJA;Béjaïa
A|DZ|Tiska Djanet Airport|24.285|9.464|DJG
A|DZ|Zenata – Messali El Hadj Airport|35.013|-1.457|TLM
P|DZ|Alger|36.760|3.060|DZALG
P|DZ|Bejaia|36.750|5.080
P|DZ|Mostaganem|35.934|0.071
P|DZ|Oran|35.712|-0.637|DZ2ON
A|EC|Carlos Concha Torres International Airport|0.979|-79.627|ESM;Tachina
A|EC|General Ulpiano Paez International Airport|-2.210|-80.985|SNC;Salinas
A|EC|José Joaquín de Olmedo International Airport|-2.157|-79.884|GYE;Guayaquil
A|EC|Mariscal Sucre International Airport|-0.125|-78.354|UIO;Quito
P|EC|Esmeraldas|0.989|-79.643|ECESM
P|EC|Guayaquil|-2.284|-79.902|ECGYE
P|EC|Manta|-0.936|-80.721|ECMEC
A|EE|Lennart Meri Tallinn Airport|59.413|24.833|TLL
P|EE|Parnu|58.381|24.475|EEPRV
P|EE|Tallinn|59.460|24.691|EETLL
A|EG|Alexandria International Airport|30.932|29.696|HBE
A|EG|Aswan International Airport|23.961|32.820|ASW
A|EG|Asyut International Airport|27.046|31.013|ATZ
A|EG|Cairo International Airport|30.112|31.397|CAI
A|EG|El Alamein International Airport|30.924|28.462|DBB
A|EG|El Arish International Airport|31.055|33.828|AAC
A|EG|Hurghada International Airport|27.177|33.797|HRG
A|EG|Luxor International Airport|25.671|32.706|LXR
A|EG|Marsa Alam International Airport|25.556|34.592|RMF
A|EG|Mersa Matruh International Airport|31.324|27.222|MUH;Marsa Matruh
A|EG|Port Said International Airport|31.279|32.241|PSD
A|EG|Sharm El Sheikh International Airport|27.977|34.395|SSH
A|EG|Sphinx International Airport|30.108|30.896|SPX;Al Jiza
A|EG|Suhaj International Airport|26.343|31.743|HMB
P|EG|Alexandria|31.335|30.168|EGALY
P|EG|Damietta|31.467|31.759|EGDAM
P|EG|Port Said|31.253|32.306|EGPSE
P|EG|Safaga|26.742|33.941
A|EH|Dakhla Airport|23.718|-15.932|VIL
A|EH|Laayoune Hassan I International Airport|27.142|-13.225|EUN;El Aaiún
P|ER|Assab|13.000|42.750|ERASA
P|ER|Massawa|15.610|39.460|ERMSW
A|ES|Adolfo Suárez Madrid–Barajas Airport|40.493|-3.572|MAD
A|ES|Alicante-Elche Miguel Hernández Airport|38.282|-0.558|ALC
A|ES|Asturias Airport|43.564|-6.035|OVD;Ranón
A|ES|Bilbao Airport|43.301|-2.911|BIO
A|ES|César Manrique-Lanzarote Airport|28.945|-13.605|ACE;San Bartolomé
A|ES|Fuerteventura Airport|28.453|-13.864|FUE;El Matorral
A|ES|Girona-Costa Brava Airport|41.905|2.762|GRO
A|ES|Gran Canaria Airport|27.932|-15.387|LPA;Gran Canaria Island
A|ES|Ibiza Airport|38.873|1.373|IBZ
A|ES|Josep Tarradellas Barcelona-El Prat Airport|41.297|2.078|BCN
A|ES|Málaga-Costa del Sol Airport|36.678|-4.500|AGP
A|ES|Menorca Airport|39.863|4.219|MAH;Mahón
A|ES|Palma de Mallorca Airport|39.552|2.739|PMI
A|ES|Region of Murcia International Airport|37.803|-1.125|RMU;Corvera
A|ES|Reus Airport|41.148|1.168|REU
A|ES|Santiago-Rosalía de Castro Airport|42.896|-8.415|SCQ;Santiago de Compostela
A|ES|Seville Airport|37.418|-5.893|SVQ
A|ES|Tenerife Norte-Ciudad de La Laguna Airport|28.483|-16.342|TFN
A|ES|Tenerife Sur Airport|28.044|-16.573|TFS
A|ES|Valencia Airport|39.489|-0.481|VLC
A|ES|Zaragoza Airport|41.666|-1.042|ZAZ
P|ES|A Coruna|43.363|-8.388|ESLCG
P|ES|Algeciras|36.148|-5.400
P|ES|Alicante|38.335|-0.488|ESZMA
P|ES|Almeria|36.832|-2.471|ESLEI
P|ES|Arrecife|28.949|-13.624
P|ES|Aviles|43.579|-5.920
P|ES|Barcelona|41.355|2.169|ESZFB
P|ES|Bilbao|43.343|-3.027|ESBIO
P|ES|Bonanza|36.800|-6.330
P|ES|Cadiz|36.520|-6.259
P|ES|Cartagena|37.589|-0.986|ESCAR
P|ES|Ceuta|35.890|-5.310
P|ES|Corralejo|28.741|-13.859|ESZRJ
P|ES|Ferrol|43.480|-8.251|ESFRO
P|ES|Gijon|43.559|-5.689|ESGIJ
P|ES|Huelva|37.193|-6.936
P|ES|Ibiza|38.900|1.450|ESIBZ
P|ES|Malaga|36.709|-4.418|ESAGP
P|ES|Melilla|35.280|-2.923|ESMLN
P|ES|Palma de Mallorca|39.551|2.625|ESPMI
P|ES|Pasajes|43.323|-1.919|ESPJJ
P|ES|Rota|36.619|-6.335
P|ES|San Sebastian|43.323|-1.987|ESNST
P|ES|San Sebastian de la Gomera|28.088|-17.105
P|ES|Santa Cruz de La Palma|28.676|-17.767|ESSPC
P|ES|Santa Cruz de Tenerife|28.475|-16.227|ESTCI
P|ES|Santander|43.442|-3.805
P|ES|Tarragona|41.096|1.220
P|ES|Valencia|39.444|-0.318
P|ES|Vigo|42.242|-8.726
A|ET|Aba Tenna Dejazmach Yilma International Airport|9.624|41.855|DIR;Dire Dawa
A|ET|Addis Ababa Bole International Airport|8.978|38.799|ADD
A|ET|Gerad Wilwal International Airport|9.332|42.912|JIJ;Jijiga
A|ET|Hawassa International Airport|7.101|38.396|AWA
I|ET|Kality customs, Addis Ababa|8.938|38.763
I|ET|Modjo dry port|8.583|39.150
I|ET|Semera dry port|11.792|41.009
B|ET,DJ|Dewele – Guelile|11.063|42.640
B|ET,DJ|Galafi|11.717|41.837
B|ET,ER|Humera – Om Hajer|14.288|36.609
B|ET,SD|Metema – Gallabat|12.958|36.152
B|ET,SO|Togochale – Wajaale|9.600|43.332
A|FI|Helsinki Vantaa Airport|60.318|24.963|HEL
A|FI|Ivalo Airport|68.607|27.405|IVL
A|FI|Kittilä International Airport|67.701|24.847|KTT
A|FI|Kuopio Airport|63.007|27.798|KUO
A|FI|Lappeenranta Airport|61.045|28.145|LPP
A|FI|Oulu Airport|64.930|25.355|OUL
A|FI|Rovaniemi Airport|66.563|25.830|RVN
A|FI|Tampere-Pirkkala Airport|61.414|23.604|TMP
A|FI|Turku Airport|60.514|22.263|TKU
A|FI|Vaasa Airport|63.050|21.763|VAA
P|FI|Helsinki|60.160|24.960|FIHEL
P|FI|Joensuu|62.604|29.777|FIJOE
P|FI|Kemi|65.730|24.560|FIKEM
P|FI|Kotka|60.461|26.942|FIKTK
P|FI|Kuopio|62.888|27.690|FIKUO
P|FI|Oulu|65.016|25.455|FIOUL
P|FI|Turku|60.450|22.230|FITKU
P|FI|Vaasa|63.100|21.580|FIVAA
P|FI|Varkaus|62.313|27.875|FIVRK
P|FI|Veitsiluoto|65.683|24.617|FIVEI
A|FJ|Nadi International Airport|-17.762|177.438|NAN
A|FJ|Nausori International Airport|-18.044|178.561|SUV
P|FJ|Savusavu|-16.818|179.309
P|FJ|Suva|-18.133|178.421|FJSUV
P|FK|Fox Bay|-51.956|-60.071
A|FM|Chuuk International Airport|7.462|151.843|TKK;Weno Island
A|FM|Kosrae International Airport|5.357|162.958|KSA;Okat
A|FM|Yap International Airport|9.499|138.083|YAP;Yap Island
P|FM|Yap|9.513|138.119
A|FO|Vágar Airport|62.063|-7.276|FAE
A|FR|Bastia-Poretta International airport|42.553|9.484|BIA
A|FR|Beauvais-Tillé airport|49.454|2.113|BVA
A|FR|Bordeaux–Mérignac Airport|44.829|-0.715|BOD
A|FR|Brest Bretagne airport|48.448|-4.419|BES
A|FR|Charles de Gaulle International Airport|49.009|2.554|CDG;Paris
A|FR|Clermont-Ferrand Auvergne airport|45.787|3.169|CFE
A|FR|EuroAirport Basel–Mulhouse–Freiburg|47.601|7.521|BSL;Bâle
A|FR|Figari Sud-Corse Airport|41.502|9.097|FSC
A|FR|Lille Airport|50.567|3.102|LIL;Lesquin
A|FR|Lyon Saint-Exupéry Airport|45.726|5.090|LYS;Colombier-Saugnieu, Rhône
A|FR|Marseille Provence Airport|43.438|5.213|MRS;Marignane, Bouches-du-Rhône
A|FR|Montpellier-Méditerranée Airport|43.576|3.963|MPL
A|FR|Nantes Atlantique Airport|47.153|-1.611|NTE
A|FR|Nice-Côte d'Azur Airport|43.658|7.216|NCE;Nice, Alpes-Maritimes
A|FR|Paris-Orly Airport|48.729|2.359|ORY
A|FR|Strasbourg Airport|48.538|7.628|SXB
A|FR|Toulouse-Blagnac Airport|43.629|1.364|TLS
P|FR|Ajaccio|41.920|8.739|FRAJA
P|FR|Arcachon|44.659|-1.142|FRARC
P|FR|Basse-Terre|15.996|-61.727
P|FR|Bastia|42.700|9.452|FRBIA
P|FR|Bayonne|43.520|-1.494|FRBAY
P|FR|Bordeaux|44.865|-0.553|FRBOD
P|FR|Boulogne-sur-Mer|50.724|1.576|FRBOL
P|FR|Brest|48.381|-4.471|FRBES
P|FR|Caen|49.191|-0.326|FRCFR
P|FR|Calais|50.966|1.850|FRCQF
P|FR|Calvi|42.566|8.755|FRCLY
P|FR|Cannes|43.548|7.009|FRCEQ
P|FR|Cayenne|4.853|-52.272
P|FR|Cherbourg|49.646|-1.620|FRCER
P|FR|Deauville|49.366|0.073|FRDOL
P|FR|Dieppe|49.926|1.086|FRDPE
P|FR|Dunkerque|51.022|2.171|FRDKK
P|FR|Fecamp|49.762|0.369|FRFEC
P|FR|Fort-de-France|14.599|-61.057
P|FR|Granville|48.835|-1.601|FRGFR
P|FR|Honfleur|49.422|0.235|FRHON
P|FR|Kourou|5.159|-52.624
P|FR|La Pallice|46.157|-1.224|FRLPE
P|FR|La Rochelle|46.147|-1.158|FRLRH
P|FR|Le Havre|49.467|0.174|FRLEH
P|FR|Lorient|47.734|-3.352|FRLRT
P|FR|Marseille|43.329|5.341|FRMRS
P|FR|Morlaix|48.585|-3.835|FRMXN
P|FR|Nice|43.694|7.286|FRNCE
P|FR|Pointe-a-Pitre|16.234|-61.538
P|FR|Propriano|41.677|8.900|FRPRP
P|FR|Quimper|47.989|-4.108|FRUIP
P|FR|Rochefort|45.949|-0.953|FRRCO
P|FR|Saint-Malo|48.644|-2.023|FRSML
P|FR|Saint-Tropez|43.271|6.633|FRSTP
P|FR|Sete|43.405|3.710|FRSET
P|FR|Toulon|43.111|5.905|FRTLN
P|FR|Vannes|47.644|-2.756|FRVNE
A|GA|Libreville Leon M'ba International Airport|0.459|9.412|LBV
A|GA|Port Gentil International Airport|-0.712|8.754|POG
P|GA|Libreville|0.401|9.434
P|GA|Owendo|0.288|9.501|GANGI
P|GA|Port Gentil|-0.712|8.785
A|GB|Aberdeen International Airport|57.202|-2.198|ABZ
A|GB|Belfast International Airport|54.658|-6.216|BFS
A|GB|Birmingham Airport|52.454|-1.748|BHX;Birmingham, West Midlands
A|GB|Bristol Airport|51.382|-2.716|BRS
A|GB|Cardiff International Airport|51.397|-3.343|CWL
A|GB|East Midlands Airport|52.831|-1.328|EMA;Nottingham, Leicestershire
A|GB|Edinburgh Airport|55.950|-3.372|EDI;Ingliston, Edinburgh
A|GB|Glasgow Airport|55.872|-4.433|GLA
A|GB|Glasgow Prestwick Airport|55.501|-4.577|PIK;Prestwick, South Ayrshire
A|GB|Leeds Bradford Airport|53.866|-1.661|LBA;Leeds, West Yorkshire
A|GB|Liverpool John Lennon Airport|53.335|-2.850|LPL
A|GB|London Gatwick Airport|51.149|-0.186|LGW
A|GB|London Heathrow Airport|51.471|-0.460|LHR
A|GB|London Luton Airport|51.875|-0.368|LTN;Luton, Luton
A|GB|London Stansted Airport|51.885|0.235|STN;London, Essex
A|GB|Manchester Airport|53.349|-2.280|MAN;Manchester, Greater Manchester
A|GB|Newcastle International Airport|55.038|-1.690|NCL;Newcastle upon Tyne, Tyne and Wear
P|GB|Aberdeen|57.142|-2.075|GBABD
P|GB|Belfast|54.621|-5.891|GBBEL
P|GB|Bristol|51.499|-2.708|GBBRS
P|GB|Dover|51.121|1.322
P|GB|Dundee|56.460|-2.960|GBDUN
P|GB|Falmouth|50.153|-5.054
P|GB|Glasgow|55.863|-4.303|GBGLW
P|GB|Great Yarmouth|52.610|1.730
P|GB|Greenock|55.955|-4.757|GBGRK
P|GB|Hull|53.744|-0.285|GBHUL
P|GB|Inverness|57.487|-4.235|GBINV
P|GB|Leith|55.983|-3.172|GBLEI
P|GB|Liverpool|53.436|-3.007|GBLIV
P|GB|London|51.503|-0.067|GBLGP
P|GB|Londonderry|55.000|-7.310|GBRRY
P|GB|Montrose|56.704|-2.468|GBMON
P|GB|Newcastle upon Tyne|54.965|-1.591|GBNCL
P|GB|Newport|51.559|-2.985|GBNEP
P|GB|Oban|56.410|-5.460|GBOBA
P|GB|Plymouth|50.365|-4.154|GBPLY
P|GB|Poole|50.714|-1.987
P|GB|Portmahomack Harbor|57.830|-3.830|GBPMK
P|GB|Portsmouth|50.807|-1.100
P|GB|Rochester|51.435|0.686
P|GB|Silloth|54.860|-3.400
P|GB|Southampton|50.903|-1.424
P|GB|Stornoway Harbor|58.180|-6.360|GBSTO
P|GB|Sunderland|54.907|-1.356|GBSUN
P|GB|Teesport|54.608|-1.157|GBTEE
P|GB|Tyne|54.994|-1.441|GBTYN
P|GB|Wick|58.430|-3.080|GBWIC
A|GD|Maurice Bishop International Airport|12.004|-61.785|GND;Saint George's
P|GD|Saint George's|12.047|-61.751
A|GE|Alexander Kartveli Batumi International Airport|41.609|41.600|BUS
A|GE|David the Builder Kutaisi International Airport|42.177|42.485|KUT;Kopitnari
A|GE|Tbilisi International Airport|41.669|44.955|TBS
A|GE|Vladislav Ardzinba Sukhum International Airport|42.858|41.128|SUI;Sukhumi
P|GE|Batumi|41.649|41.651
P|GE|Poti|42.155|41.653
A|GF|Cayenne – Félix Eboué Airport|4.820|-52.361|CAY;Matoury
A|GH|Kotoka International Airport|5.605|-0.167|ACC;Accra
A|GH|Prempeh I International Airport|6.715|-1.591|KMS;Kumasi
A|GH|Yakubu Tali International Airport|9.554|-0.866|TML;Tamale
P|GH|Takoradi|4.884|-1.738
P|GH|Tema|5.632|0.007
B|GH,BF|Paga – Dakola|11.005|-1.116
B|GH,CI|Elubo – Noé|5.290|-2.780
B|GH,TG|Aflao – Lomé|6.113|1.198
A|GI|Gibraltar Airport|36.152|-5.350|GIB
P|GI|Gibraltar|36.137|-5.357
A|GL|Ilulissat Airport|69.246|-51.052|JAV
A|GL|North Pole Santa Airport|90.000|0.000|XXX
A|GL|Nuuk International Airport|64.191|-51.679|GOH
P|GL|Nanortalik|60.140|-45.238
P|GL|Qaanaaq|77.467|-69.235
P|GL|Uummannaq|70.675|-52.119
A|GM|Banjul International Airport|13.338|-16.652|BJL
P|GM|Banjul|13.444|-16.570
A|GN|Ahmed Sékou Touré International Airport|9.577|-13.612|CKY;Conakry
P|GN|Conakry|9.516|-13.710|GNCKA
A|GP|Maryse Condé International Airport|16.265|-61.533|PTP;Pointe-à-Pitre
A|GQ|Bata International Airport|1.905|9.806|BSG
A|GQ|Corisco International Airport|0.911|9.330|OCS;Corisco Island
A|GQ|Malabo International Airport|3.755|8.709|SSG
P|GQ|Bata|1.824|9.738
A|GR|Athens Eleftherios Venizelos International Airport|37.936|23.945|ATH;Spata-Artemida
A|GR|Chania International Airport|35.531|24.151|CHQ;Souda
A|GR|Corfu Ioannis Kapodistrias International Airport|39.601|19.912|CFU;Kerkyra
A|GR|Heraklion International Nikos Kazantzakis Airport|35.340|25.180|HER
A|GR|Kavala Alexander the Great International Airport|40.913|24.619|KVA
A|GR|Kefalonia International Airport "Anna Pollatou"|38.120|20.500|EFL;Kefallinia Island
A|GR|Kos International Airport "Ippokratis"|36.795|27.091|KGS;Kos Island
A|GR|Rhodes International Airport "Diagoras"|36.405|28.086|RHO
A|GR|Santorini International Airport|36.400|25.479|JTR;Santorini Island
A|GR|Thessaloniki Macedonia International Airport|40.519|22.970|SKG
A|GR|Zakynthos International Airport "Dionysios Solomos"|37.751|20.884|ZTH
P|GR|Alexandroupolis|40.841|25.889|GRAXD
P|GR|Canea|35.518|24.010
P|GR|Chios|38.377|26.138|GRJKH
P|GR|Corfu|39.622|19.911|GRCFU
P|GR|Gythion|36.760|22.568|GRGYT
P|GR|Iraklion|35.346|25.141|GRHER
P|GR|Kalamata|37.023|22.108|GRKLX
P|GR|Katakolon|37.646|21.319|GRKAK
P|GR|Kavala|40.931|24.402|GRKVA
P|GR|Kos|36.894|27.290|GRKGS
P|GR|Paros|37.088|25.151|GRPAS
P|GR|Patras|38.254|21.735|GRGPA
P|GR|Piraeus|37.937|23.657|GRPIR
P|GR|Rhodes|36.444|28.234|GRLAR
P|GR|Samos|37.754|26.967
P|GR|Thessaloniki|40.635|22.918|GRSKG
P|GR|Volos|39.353|22.937|GRVOL
B|GR,MK|Evzonoi – Bogorodica|41.120|22.550
B|GR,TR|Kipoi – İpsala|40.945|26.311
A|GT|La Aurora International Airport|14.583|-90.528|GUA;Guatemala City
P|GT|Puerto Barrios|15.728|-88.604
P|GT|San Jose|13.916|-90.841|GTPSJ
A|GU|Antonio B. Won Pat International Airport|13.485|144.797|GUM;Hagåtña
A|GW|Osvaldo Vieira International Airport|11.894|-15.654|OXB;Bissau
P|GW|Bissau|11.858|-15.573|GWOXB
A|GY|Cheddi Jagan International Airport|6.499|-58.254|GEO;Georgetown
P|GY|Georgetown|6.819|-58.167
P|GY|New Amsterdam|6.238|-57.522
A|HK|Hong Kong International Airport|22.312|113.915|HKG
P|HK|Hong Kong|22.321|114.156|HKHKG
A|HN|Juan Manuel Gálvez International Airport|16.317|-86.523|RTB;Coxen Hole
A|HN|Palmerola International Airport|14.382|-87.621|XPL
A|HN|Ramón Villeda Morales International Airport|15.453|-87.924|SAP;San Pedro Sula
P|HN|La Ceiba|15.794|-86.757
P|HN|Puerto Cortes|15.833|-87.940
P|HN|Tela|15.784|-87.456
A|HR|Dubrovnik Ruđer Bošković Airport|42.562|18.266|DBV
A|HR|Pula Airport|44.894|13.922|PUY
A|HR|Rijeka Airport|45.216|14.571|RJK
A|HR|Split Saint Jerome Airport|43.539|16.298|SPU
A|HR|Zadar Airport|44.097|15.354|ZAD
A|HR|Zagreb Franjo Tuđman International Airport|45.743|16.069|ZAG;Velika Gorica
P|HR|Bakar|45.300|14.541|HRBAK
P|HR|Dubrovnik|42.660|18.076|HRDBV
P|HR|Mali Losinj|44.538|14.458|HRLSZ
P|HR|Pula|44.872|13.835|HRPUY
P|HR|Rijeka|45.328|14.422|HRRJK
P|HR|Rovinj|45.081|13.635|HRROV
P|HR|Sibenik|43.726|15.892|HRSIB
P|HR|Split|43.515|16.426|HRSPU
P|HR|Zadar|44.117|15.219|HRZAD
B|HR,RS|Bajakovo – Batrovci|45.040|19.100
A|HT|Cap Haitien International Airport|19.726|-72.201|CAP
A|HT|Toussaint Louverture International Airport|18.580|-72.293|PAP;Port-au-Prince
P|HT|Gonaives|19.448|-72.704
P|HT|Jacmel|18.232|-72.536
P|HT|Jeremie|18.644|-74.107
P|HT|Port-au-Prince|18.566|-72.340
A|HU|Budapest Liszt Ferenc International Airport|47.430|19.262|BUD
A|HU|Debrecen International Airport|47.489|21.616|DEB
A|HU|Pécs-Pogány International Airport|45.989|18.242|PEV
B|HU,RS|Röszke – Horgoš|46.170|19.980
B|HU,UA|Záhony – Chop|48.420|22.180
A|ID|Adisoemarmo International Airport|-7.516|110.757|SOC;Surakarta
A|ID|Denpasar I Gusti Ngurah Rai International Airport|-8.748|115.167|DPS;Kuta, Badung
A|ID|Dortheys Hiyo Eluay International Airport|-2.580|140.520|DJJ;Sentani
A|ID|Halim Perdanakusuma International Airport|-6.267|106.890|HLP;Jakarta
A|ID|Hang Nadim International Airport|1.121|104.119|BTH;Batam
A|ID|Jenderal Ahmad Yani Airport|-6.971|110.373|SRG;Semarang
A|ID|Juanda International Airport|-7.380|112.787|SUB;Surabaya
A|ID|Kualanamu International Airport|3.638|98.871|KNO;Beringin
A|ID|Lombok International Airport|-8.760|116.278|LOP;Mataram
A|ID|Minangkabau International Airport|-0.786|100.280|PDG;Padang
A|ID|Pattimura International Airport|-3.710|128.089|AMQ;Ambon
A|ID|Sam Ratulangi International Airport|1.549|124.926|MDC;Manado
A|ID|Soekarno-Hatta International Airport|-6.126|106.656|CGK;Jakarta
A|ID|Sultan Aji Muhammad Sulaiman Sepinggan International Airport|-1.268|116.895|BPN;Balikpapan
A|ID|Sultan Hasanuddin International Airport|-5.076|119.554|UPG;Makassar
A|ID|Sultan Iskandar Muda International Airport|5.525|95.420|BTJ;Banda Aceh
A|ID|Supadio International Airport|-0.152|109.404|PNK;Pontianak
A|ID|Syamsudin Noor International Airport|-3.440|114.761|BDJ;Banjarbaru
A|ID|Yogyakarta International Airport|-7.905|110.057|YIA
P|ID|Banjarmasin|-3.322|114.555
P|ID|Belawan|3.780|98.680
P|ID|Kupang|-10.160|123.580
P|ID|Lhokseumawe|5.167|97.143|IDLSW
P|ID|Manado|1.482|124.826
P|ID|Nunukan|4.146|117.655
P|ID|Panjang|-5.460|105.307
P|ID|Semarang|-6.950|110.410|IDSRG
P|ID|Senipah|-1.050|117.217|IDSZH
P|ID|Sorong|-0.877|131.243
P|ID|Surabaya|-7.617|113.917
P|ID|Tanjung Pandan|-2.750|107.627|IDTJQ
P|ID|Tanjung Priok|-6.101|106.890|IDTPP
P|ID|Ujungpandang|-5.130|119.400
A|IE|Cork International Airport|51.841|-8.491|ORK
A|IE|Dublin Airport|53.429|-6.262|DUB
A|IE|Ireland West Airport Knock|53.910|-8.817|NOC;Charlestown
A|IE|Shannon Airport|52.702|-8.925|SNN
P|IE|Bantry|51.681|-9.456|IEBTH
P|IE|Cork|51.901|-8.424|IELIC
P|IE|Dublin|53.344|-6.206|IEESB
P|IE|Galway|53.270|-9.044
P|IE|Limerick|52.663|-8.633
P|IE|Sligo|54.272|-8.471
P|IE|Waterford|52.266|-7.119|IEWAT
P|IE|Wexford|52.341|-6.456
A|IL|Ben Gurion International Airport|32.011|34.887|TLV;Tel Aviv
A|IL|Ramon International Airport|29.727|35.014|ETM;Eilat
P|IL|Elat|29.550|34.950
P|IL|Haifa|32.822|35.018|ILHBT
P|IL|Tel Aviv Yafo|32.060|34.760|ILTLV
A|IM|Isle of Man Airport|54.083|-4.624|IOM;Castletown, Rushen
P|IM|Douglas|54.150|-4.460|IMDGS
A|IN|Alluri Sitarama Raju International Airport (Vizag)|17.972|83.504|VTZ;Visakhapatnam
A|IN|Bagdogra Airport|26.681|88.329|IXB;Siliguri
A|IN|Biju Patnaik International Airport|20.251|85.815|BBI;Bhubaneswar
A|IN|Bir Tikendrajit International Airport|24.760|93.897|IMF;Imphal
A|IN|Calicut International Airport|11.136|75.955|CCJ
A|IN|Chaudhary Charan Singh International Airport|26.761|80.889|LKO;Lucknow
A|IN|Chennai International Airport|12.990|80.169|MAA
A|IN|Chhatrapati Shivaji Maharaj International Airport|19.089|72.868|BOM;Mumbai
A|IN|Cochin International Airport|10.151|76.401|COK;Kochi
A|IN|Coimbatore International Airport|11.030|77.043|CJB
A|IN|Devi Ahilya Bai Holkar International Airport|22.721|75.801|IDR;Indore
A|IN|Dr. Babasaheb Ambedkar International Airport|21.092|79.047|NAG;Nagpur
A|IN|Goa Dabolim International Airport|15.380|73.833|GOI;Vasco da Gama
A|IN|Halwara International Airport|30.749|75.630|HWR
A|IN|Indira Gandhi International Airport|28.556|77.095|DEL;New Delhi
A|IN|Jaipur International Airport|26.824|75.812|JAI
A|IN|Kannur International Airport|11.916|75.545|CNN
A|IN|Kempegowda International Airport Bengaluru|13.198|77.706|BLR
A|IN|Lal Bahadur Shastri International Airport|25.452|82.863|VNS;Varanasi
A|IN|Lokpriya Gopinath Bordoloi International Airport|26.107|91.585|GAU;Guwahati
A|IN|Maharaja Agrasen International Airport|29.186|75.741|HSS;Hisar
A|IN|Mangaluru International Airport|12.955|74.887|IXE
A|IN|Manohar International Airport|15.744|73.861|GOX;Mopa
A|IN|Nashik International Airport|20.119|73.913|ISK
A|IN|Navi Mumbai International Airport|18.985|73.065|NMI
A|IN|Netaji Subhash Chandra Bose International Airport|22.654|88.448|CCU;Kolkata
A|IN|Noida International Airport|28.180|77.612|DXN;Gautam Buddha Nagar
A|IN|Pune International Airport|18.582|73.920|PNQ
A|IN|Raja Bhoj International Airport|23.288|77.337|BHO;Bhopal
A|IN|Rajiv Gandhi International Airport|17.231|78.430|HYD;Hyderabad
A|IN|Rajkot International Airport|22.379|71.039|HSR
A|IN|Sardar Vallabh Patel International Airport|23.077|72.635|AMD;Ahmedabad
A|IN|Shaheed Bhagat Singh International Airport|30.674|76.788|IXC;Chandigarh
A|IN|Shirdi International Airport|19.689|74.374|SAG;Kakadi
A|IN|Sri Guru Ram Das Ji International Airport|31.710|74.797|ATQ;Amritsar
A|IN|Srinagar International Airport|33.987|74.774|SXR
A|IN|Surat International Airport|21.116|72.743|STV
A|IN|Thiruvananthapuram International Airport|8.482|76.920|TRV
A|IN|Tiruchirappalli International Airport|10.763|78.718|TRZ
A|IN|Tirupati International Airport|13.632|79.540|TIR
A|IN|Vadodara International Airport|22.336|73.226|BDQ
A|IN|Veer Savarkar International Airport / INS Utkrosh|11.640|92.729|IXZ;Port Blair
A|IN|Vijayawada International Airport|16.530|80.805|VGA
P|IN|Alleppey|9.492|76.310|INALF
P|IN|Bhavnagar|21.770|72.206|INBHU
P|IN|Mumbai|18.830|72.830|Bombay;INBOM
P|IN|Kolkata|22.550|88.310|Calcutta;INCCU
P|IN|Kochi|9.960|76.230|Cochin
P|IN|Jawaharlal Nehru Port|18.950|72.930
P|IN|Kakinada|16.978|82.275|INCOA
P|IN|Kandla|23.014|70.222|INIXY
P|IN|Chennai|13.100|80.300|Madras;INMAA
P|IN|Mangalore|12.927|74.807|INMAI
P|IN|Pondicherry|11.914|79.822|INPNY
P|IN|Porbandar|21.639|69.587
P|IN|Port Blair|11.672|92.724
P|IN|Ratnagiri|17.002|73.272
P|IN|Tuticorin|8.758|78.187|INNTU
P|IN|Visakhapatnam|17.693|83.287|INVTZ
A|IQ|Al Najaf International Airport|31.991|44.405|NJF
A|IQ|Baghdad International Airport / New Al Muthana Air Base|33.263|44.235|BGW
A|IQ|Basra International Airport|30.549|47.662|BSR
A|IQ|Erbil International Airport|36.236|43.947|EBL;Arbil
A|IQ|Kirkuk International Airport|35.470|44.349|KIK
A|IR|Abadan Ayatollah Jami International Airport|30.368|48.230|ABD
A|IR|Ayatollah Hashemi Rafsanjani International Airport|30.271|56.950|KER;Kerman
A|IR|Bandar Abbas International Airport|27.218|56.378|BND
A|IR|Birjand International Airport|32.897|59.281|XBJ
A|IR|Imam Khomeini International Airport|35.416|51.152|IKA;Tehran
A|IR|Isfahan Shahid Beheshti International Airport|32.755|51.884|IFN
A|IR|Kish International Airport|26.525|53.980|KIH;Kish Island
A|IR|Mashhad International Airport|36.235|59.643|MHD
A|IR|Mehrabad International Airport|35.689|51.314|THR;Tehran
A|IR|Payam International Airport|35.776|50.827|PYK;Karaj
A|IR|Qasem Soleimani International Airport|31.336|48.764|AWZ;Ahvaz
A|IR|Qeshm International Airport|26.755|55.902|GSM
A|IR|Shiraz Shahid Dastghaib International Airport|29.539|52.590|SYZ
A|IR|Tabriz International Airport|38.134|46.235|TBZ
A|IR|Zahedan International Airport|29.476|60.906|ZAH
P|IR|Bandar Abbas|27.141|56.204|IRBND
P|IR|Bushehr|28.985|50.837|IRBUZ
P|IR|Khorramshahr|30.433|48.185
A|IS|Akureyri International Airport|65.657|-18.072|AEY
A|IS|Keflavik International Airport|63.985|-22.606|KEF;Reykjavík
P|IS|Djupivogur|64.661|-14.287|ISDJU
P|IS|Faskrudsfjordur|64.930|-14.009
P|IS|Raufarhofn|66.456|-15.941|ISRAU
P|IS|Reykjavik|64.148|-21.838|ISREY
P|IS|Seydisfjordur|65.263|-14.004
A|IT|Abruzzo Airport|42.431|14.183|PSR;Pescara
A|IT|Bari Karol Wojtyła International Airport|41.139|16.761|BRI
A|IT|Bologna Guglielmo Marconi Airport|44.535|11.289|BLQ
A|IT|Brindisi Airport|40.658|17.947|BDS
A|IT|Cagliari Elmas Airport|39.251|9.054|CAG
A|IT|Catania-Fontanarossa Airport|37.467|15.066|CTA
A|IT|Ciampino–G. B. Pastine International Airport|41.799|12.595|CIA;Rome
A|IT|Falcone–Borsellino Airport|38.176|13.091|PMO;Palermo
A|IT|Federico Fellini International Airport|44.020|12.612|RMI;Rimini
A|IT|Florence Airport, Peretola|43.809|11.203|FLR;Firenze
A|IT|Genoa Cristoforo Colombo Airport|44.412|8.841|GOA;Genova
A|IT|Il Caravaggio International Airport|45.669|9.709|BGY;Orio al Serio
A|IT|Lamezia Terme Sant'Eufemia International Airport|38.906|16.246|SUF
A|IT|Milan Malpensa International Airport|45.631|8.728|MXP;Ferno
A|IT|Milano Linate Airport|45.445|9.277|LIN;Segrate
A|IT|Naples International Airport|40.886|14.291|NAP;Napoli
A|IT|Olbia Costa Smeralda Airport|40.899|9.518|OLB
A|IT|Perugia San Francesco d'Assisi – Umbria International Airport|43.096|12.513|PEG
A|IT|Pisa International Airport|43.684|10.393|PSA
A|IT|Rome–Fiumicino Leonardo da Vinci International Airport|41.805|12.252|FCO
A|IT|Treviso Airport|45.648|12.194|TSF
A|IT|Trieste Airport|45.828|13.467|TRS;Ronchi dei Legionari
A|IT|Turin Airport|45.201|7.650|TRN;Caselle Torinese
A|IT|Venice Marco Polo Airport|45.505|12.352|VCE;Venezia
A|IT|Verona Villafranca Valerio Catullo Airport|45.395|10.887|VRN;Caselle
P|IT|Alghero|40.563|8.308|ITAHO
P|IT|Ancona|43.618|13.492|ITAOI
P|IT|Bagnoli|40.803|14.160|ITBLN
P|IT|Bari|41.137|16.855|ITBRI
P|IT|Barletta|41.326|16.288|ITBLT
P|IT|Brindisi|40.646|17.956|ITBDS
P|IT|Cagliari|39.204|9.108|ITCAG
P|IT|Catania|37.496|15.091|ITCTA
P|IT|Civitavecchia|42.099|11.776|ITCVV
P|IT|Crotone|39.086|17.123|ITCRV
P|IT|Fiumicino|41.756|12.235|ITFCO
P|IT|Gallipoli|40.056|17.976|ITGAL
P|IT|Imperia|43.883|8.027|ITIMP
P|IT|Ischia|40.745|13.938|ITPDI
P|IT|La Maddalena|41.213|9.409|ITMDA
P|IT|La Spezia|44.087|9.850|ITSPE
P|IT|Lampedusa|35.499|12.602|ITLMP
P|IT|Licata|37.090|13.938|ITLIC
P|IT|Livorno|43.556|10.302|ITLIV
P|IT|Manfredonia|41.624|15.925|ITMFR
P|IT|Marghera|45.453|12.241|ITPMA
P|IT|Marsala|37.790|12.435|ITMRA
P|IT|Messina|38.200|15.559|ITMSN
P|IT|Molfetta|41.208|16.588|ITMOL
P|IT|Monfalcone|45.789|13.553|ITMNF
P|IT|Monopoli|40.956|17.300|ITMNP
P|IT|Olbia|40.923|9.518|ITOLB
P|IT|Palermo|38.131|13.370|ITPMO
P|IT|Pantelleria|36.833|11.938|ITPNL
P|IT|Pesaro|43.921|12.902|ITPES
P|IT|Pescara|42.468|14.224|ITPSR
P|IT|Porto Torres|40.844|8.392|ITPTO
P|IT|Ravenna|44.462|12.250|ITRAN
P|IT|Reggio Calabria|38.124|15.644|ITSLC
P|IT|Savona|44.312|8.490|ITSVN
P|IT|Siracusa|37.066|15.288|ITSIR
P|IT|Taranto|40.488|17.189|ITTAR
P|IT|Torre Annunziata|40.750|14.443|ITTOA
P|IT|Trapani|38.014|12.504|ITTPS
P|IT|Trieste|45.645|13.754
A|JM|Norman Manley International Airport|17.936|-76.787|KIN;Kingston
A|JM|Sangster International Airport|18.503|-77.913|MBJ;Montego Bay
P|JM|Kingston|17.982|-76.825|JMKTP
P|JM|Montego Bay|18.468|-77.935
P|JM|Ocho Rios|18.410|-77.107
P|JM|Port Antonio|18.181|-76.452
A|JO|King Hussein International Airport|29.612|35.018|AQJ;Aqaba
A|JO|Marka International (Amman Civil) Airport|31.973|35.992|ADJ
A|JO|Queen Alia International Airport|31.723|35.993|AMM;Amman
A|JP|Aomori Airport|40.734|140.689|AOJ
A|JP|Chubu Centrair International Airport|34.858|136.805|NGO;Tokoname
A|JP|Fukuoka Airport|33.586|130.451|FUK
A|JP|Hakodate Airport|41.770|140.822|HKD
A|JP|Hiroshima Airport|34.436|132.919|HIJ
A|JP|Ibaraki Airport|36.181|140.414|IBR;Omitama
A|JP|Kagoshima Airport|31.803|130.719|KOJ
A|JP|Kansai International Airport|34.427|135.244|KIX;Osaka
A|JP|Kitakyushu Airport|33.846|131.035|KKJ
A|JP|Kobe Airport|34.633|135.224|UKB
A|JP|Kochi Ryoma Airport|33.545|133.670|KCZ;Nankoku
A|JP|Komatsu Airport / JASDF Komatsu Air Base|36.393|136.407|KMQ;Kanazawa
A|JP|Kumamoto Airport|32.837|130.855|KMJ
A|JP|Kyushu Saga International Airport|33.150|130.302|HSG
A|JP|Matsuyama Airport|33.827|132.700|MYJ
A|JP|Miyazaki Airport|31.877|131.449|KMI
A|JP|Mount Fuji Shizuoka Airport|34.795|138.191|FSZ;Makinohara
A|JP|Nagasaki Airport|32.917|129.914|NGS
A|JP|Naha International Airport|26.192|127.640|OKA
A|JP|Narita International Airport|35.769|140.389|NRT
A|JP|New Chitose Airport|42.775|141.690|CTS;Sapporo
A|JP|Niigata Airport|37.954|139.112|KIJ
A|JP|Okayama Momotaro Airport|34.757|133.855|OKJ
A|JP|Osaka Itami International Airport|34.781|135.441|ITM
A|JP|Sendai Airport|38.140|140.917|SDJ;Natori
A|JP|Takamatsu Airport|34.215|134.015|TAK
A|JP|Tokushima Awaodori Airport / JMSDF Tokushima Air Base|34.133|134.608|TKS
A|JP|Tokyo Haneda International Airport|35.550|139.787|HND
P|JP|Akita|39.762|140.040|JPAFG
P|JP|Amagasaki|34.691|135.383|JPAMX
P|JP|Aomori|40.831|140.743|JPHOA
P|JP|Fushiki|36.776|137.108|JPFTX
P|JP|Hachinohe|40.546|141.524
P|JP|Hakodate|41.788|140.709
P|JP|Hiroshima|34.365|132.421|JPAIG
P|JP|Imabari|34.068|133.006
P|JP|Ishigaki|24.336|124.151|JPISG
P|JP|Iwakuni|34.177|132.235
P|JP|Kagoshima|31.593|130.569
P|JP|Kainan|34.153|135.188
P|JP|Kanazawa|36.617|136.607
P|JP|Kawasaki|35.506|139.744
P|JP|Kitakyushu|33.922|130.854|JPTBT
P|JP|Kobe|34.684|135.238|JPUKB
P|JP|Kochi|33.524|133.557|JPTSL
P|JP|Kokura|33.908|130.874|JPKOK
P|JP|Kushiro|42.989|144.352
P|JP|Maizuru|35.482|135.385
P|JP|Matsusaka|34.608|136.553
P|JP|Matsuyama|33.855|132.693
P|JP|Miyazu|35.543|135.193
P|JP|Muroran|42.336|140.954
P|JP|Nagasaki|32.740|129.860|JPOSM
P|JP|Niigata|37.955|139.125|JPAGA
P|JP|Niihama|33.971|133.260
P|JP|Nishinoomote|30.732|130.986
P|JP|Oita|33.272|131.676|JPHFF
P|JP|Omura|32.902|129.950
P|JP|Osaka|34.636|135.434|JPOSA
P|JP|Otaru|43.197|141.017
P|JP|Saganoseki|33.251|131.869
P|JP|Sakata|38.939|139.804
P|JP|Sasebo|33.157|129.708
P|JP|Shimizu|35.014|138.510|JPUZI
P|JP|Shimonoseki|33.934|130.901
P|JP|Shimotsu|34.116|135.133
P|JP|Takamatsu|34.355|134.053
P|JP|Tokyo|35.625|139.788|JPARI
P|JP|Tomakomai|42.638|141.653
P|JP|Tottori|35.540|134.188
P|JP|Toyama|36.757|137.223|JPFTX
P|JP|Ube|33.938|131.238
P|JP|Wakayama|34.223|135.127|JPGOO
P|JP|Wakkanai|45.411|141.689
P|JP|Yokohama|35.436|139.667|JPYOK
P|JP|Yokosuka|35.304|139.654|JPYOS
A|KE|Eldoret International Airport|0.404|35.239|EDL
A|KE|Jomo Kenyatta International Airport|-1.319|36.928|NBO;Nairobi;JKIA
A|KE|Kisumu International Airport|-0.086|34.729|KIS
A|KE|Moi International Airport|-4.035|39.594|MBA;Mombasa
I|KE|Nairobi, Embakasi inland container depot|-1.336|36.879
I|KE|Naivasha inland container depot|-1.043|36.483
P|KE|Kisumu, Lake Victoria|-0.100|34.740
P|KE|Lamu, Manda Bay|-2.170|40.930
P|KE|Malindi|-3.214|40.123
P|KE|Mombasa|-4.053|39.622
B|KE,ET|Moyale|3.527|39.053
B|KE,SO|Liboi|0.352|40.874
B|KE,SO|Mandera|3.934|41.870
B|KE,SS|Nadapal|4.405|34.284
B|KE,TZ|Isebania – Sirari|-1.245|34.478
B|KE,TZ|Loitokitok – Tarakea|-2.975|37.550
B|KE,TZ|Lunga Lunga – Horohoro|-4.575|39.115
B|KE,TZ|Namanga|-2.546|36.790
B|KE,TZ|Taveta – Holili|-3.385|37.650
B|KE,UG|Busia|0.465|34.098
B|KE,UG|Lwakhakha|0.794|34.379
B|KE,UG|Malaba|0.638|34.264
B|KE,UG|Suam|1.220|34.734
A|KG|Issyk-Kul International Airport|42.586|76.701|IKU;Tamchy
A|KG|Manas International Airport|43.061|74.478|BSZ;Bishkek
A|KG|Osh International Airport|40.609|72.793|OSS
A|KH|Dara Sakor International Airport|10.914|103.227|DSY;Ta Noun
A|KH|Siem Reap-Angkor International Airport|13.370|104.224|SAI
A|KH|Sihanouk International Airport|10.571|103.632|KOS;Preah Sihanouk
A|KH|Techo International Airport|11.360|104.921|KTI;Phnom Penh
P|KH|Phnom Penh|11.583|104.921
A|KI|Bonriki International Airport|1.382|173.147|TRW;South Tarawa
A|KI|Cassidy International Airport|1.986|-157.350|CXI;Kiritimati
P|KM|Moroni|-11.701|43.243
A|KN|Robert L. Bradshaw International Airport|17.311|-62.719|SKB;Basseterre
P|KN|Basseterre|17.279|-62.750
A|KP|Pyongyang Sunan International Airport|39.224|125.670|FNJ
A|KR|Cheongju International Airport|36.716|127.500|CJJ
A|KR|Daegu International Airport|35.894|128.657|TAE
A|KR|Gimhae International Airport|35.180|128.938|PUS;Busan
A|KR|Incheon International Airport|37.469|126.451|ICN;Seoul
A|KR|Jeju International Airport|33.512|126.493|CJU;Jeju City
A|KR|Muan International Airport|34.991|126.383|MWX
A|KR|Seoul Gimpo International Airport|37.558|126.791|GMP
A|KR|Yangyang International Airport|38.060|128.670|YNY;Gonghang-ro
P|KR|Gunsan|35.960|126.588|KRKUV
P|KR|Pohang|36.020|129.403|KRKPO
P|KR|Samcheok|37.434|129.188|KRSUK
P|KR|Sokcho|38.207|128.592|KRSHO
P|KR|Ulsan|35.488|129.386|KRMIP
A|KW|Kuwait International Airport|29.224|47.970|KWI;Kuwait City
P|KW|Al Kuwayt|29.380|47.960
A|KY|Owen Roberts International Airport|19.293|-81.358|GCM;George Town
A|KZ|Aktau International Airport|43.860|51.091|SCO
A|KZ|Aktobe International Airport|50.248|57.204|AKX
A|KZ|Almaty International Airport|43.354|77.043|ALA
A|KZ|Atyrau International Airport|47.121|51.820|GUW
A|KZ|Baikonur Krayniy International Airport|45.622|63.211|BXY
A|KZ|Hazrat Sultan International Airport|43.311|68.550|HSA;Turkıstan
A|KZ|Kokshetau International Airport|53.329|69.595|KOV
A|KZ|Korkyt Ata International Airport|44.707|65.592|KZO;Kyzylorda
A|KZ|Kostanay International Airport|53.207|63.550|KSN
A|KZ|Manshuk Mametova International Airport|51.152|51.544|URA;Uralsk
A|KZ|Nursultan Nazarbayev International Airport|51.027|71.467|NQZ;Astana
A|KZ|Oskemen International Airport|50.035|82.496|UKK;Ust-Kamenogorsk
A|KZ|Pavlodar International Airport|52.195|77.073|PWQ
A|KZ|Petropavl International Airport|54.776|69.187|PPK
A|KZ|Sary-Arka Airport|49.671|73.334|KGF;Karaganda
A|KZ|Semei International Airport|50.351|80.234|PLX;Semey
A|KZ|Shymkent International Airport|42.365|69.476|CIT
A|KZ|Taraz International Airport|42.854|71.304|DMB
A|KZ|Zhezkazgan National Airport|47.709|67.738|DZN
A|LA|Luang Phabang International Airport|19.904|102.167|LPQ
A|LA|Pakse International Airport|15.134|105.780|PKZ
A|LA|Wattay International Airport|17.985|102.567|VTE;Vientiane
A|LB|Beirut Rafic Hariri International Airport|33.820|35.487|BEY
P|LB|Beirut|33.905|35.519|LBBEY
P|LB|Tripoli|34.455|35.819
A|LC|Hewanorra International Airport|13.733|-60.953|UVF;Vieux Fort
A|LK|Bandaranaike International Colombo Airport|7.181|79.884|CMB
A|LK|Colombo Ratmalana International Airport|6.822|79.886|RML
A|LK|Jaffna International Airport|9.792|80.070|JAF
P|LK|Colombo|6.951|79.850|LKCMB
P|LK|Galle|6.033|80.225
P|LK|Trincomalee|8.558|81.204
A|LR|Roberts International Airport|6.234|-10.362|ROB;Monrovia
P|LR|Buchanan|5.858|-10.053
P|LR|Monrovia|6.346|-10.794|LRMLW
A|LS|Moshoeshoe I International Airport|-29.456|27.554|MSU;Maseru
A|LT|Kaunas International Airport|54.964|24.086|KUN
A|LT|Palanga International Airport|55.973|21.094|PLQ
A|LT|Vilnius International Airport|54.634|25.286|VNO
P|LT|Klaipeda|55.687|21.134|LTMLM
A|LU|Luxembourg-Findel International Airport|49.627|6.212|LUX
A|LV|Riga International Airport|56.921|23.971|RIX
P|LV|Liepaja|56.510|21.010|LVLPX
P|LV|Riga|57.008|24.088
P|LV|Ventspils|57.403|21.537
A|LY|Al Abraq International Airport|32.789|21.955|LAQ;Al Albraq
A|LY|Benina International Airport|32.097|20.270|BEN
A|LY|Mitiga International Airport|32.892|13.288|MJI;Tripoli
P|LY|Tripoli|32.907|13.194
A|MA|Al Massira Airport|30.322|-9.412|AGA;Agadir
A|MA|Beni Mellal Airport|32.402|-6.316|BEM;Oulad Yaich
A|MA|Fes Saïss International Airport|33.927|-4.978|FEZ
A|MA|Marrakesh Menara Airport|31.605|-8.036|RAK
A|MA|Mohammed V International Airport|33.367|-7.590|CMN;Casablanca
A|MA|Nador Al Aaroui International Airport|34.989|-3.028|NDR
A|MA|Ouarzazate International Airport|30.939|-6.909|OZZ
A|MA|Oujda Angads Airport|34.790|-1.926|OUD;Ahl Angad
A|MA|Rabat-Salé Airport|34.051|-6.752|RBA
A|MA|Sania Ramel Airport|35.594|-5.320|TTU;Tétouan
A|MA|Tangier Ibn Battuta Airport|35.732|-5.921|TNG
A|MA|Zagora Airport|30.266|-5.861|OZG
P|MA|Agadir|30.424|-9.635
P|MA|Al Hoceima|35.248|-3.920|MAAHU
P|MA|Casablanca|33.609|-7.600|MACAS
P|MA|Dakhla|23.682|-15.934
P|MA|Safi|32.307|-9.243|MANPS
P|MA|Tangier|35.796|-5.825|MATNG
P|MC|Monaco|43.732|7.421
A|MD|Chişinău International Airport|46.928|28.932|RMO
A|ME|Podgorica Airport / Podgorica Golubovci Airbase|42.359|19.252|TGD
A|MG|Amborovy Airport|-15.667|46.351|MJN;Mahajanga
A|MG|Ivato International Airport|-18.797|47.479|TNR;Antananarivo
A|MG|Nosy Be International Airport|-13.312|48.315|NOS
A|MG|Toamasina Ambalamanasy Airport|-18.114|49.392|TMM
P|MG|Antalaha|-14.900|50.276
P|MG|Manakara|-22.142|48.019
P|MG|Mananjary|-21.249|48.326
P|MG|Morondava|-20.289|44.272
P|MG|Toamasina|-18.157|49.422
A|MH|Marshall Islands International Airport|7.065|171.272|MAJ;Majuro Atoll
A|MK|Skopje International Airport|41.958|21.623|SKP;Ilinden
A|ML|Modibo Keita International Airport|12.534|-7.950|BKO;Bamako
A|ML|Tombouktou Airport|16.730|-3.008|TOM;Timbuktu
A|MM|Mandalay International Airport|21.702|95.978|MDL
A|MM|Nay Pyi Taw International Airport|19.624|96.201|NYT;Naypyitaw
A|MM|Yangon International Airport|16.907|96.133|RGN
P|MM|Pathein|16.780|94.723|Bassein
P|MM|Yangon|16.766|96.169
A|MN|Ulaanbaatar Chinggis Khaan International Airport|47.647|106.820|UBN
A|MO|Macau International Airport|22.150|113.592|MFM;Nossa Senhora do Carmo
A|MP|Rota International Airport|14.173|145.241|ROP;Rota Island
P|MP|Saipan|15.226|145.735
A|MQ|Martinique Aimé Césaire International Airport|14.591|-61.003|FDF;Fort-de-France
A|MR|Nouadhibou International Airport|20.932|-17.030|NDB
A|MR|Nouakchott–Oumtounsy International Airport|18.310|-15.970|NKC
P|MR|Nouadhibou|20.907|-17.042
P|MR|Nouakchott|18.035|-16.021
P|MR|St Louis|16.010|-16.510
A|MS|John A. Osborne Airport|16.792|-62.193|MNI;Gerald's Park
P|MS|Plymouth|16.703|-62.220
A|MT|Malta International Airport|35.846|14.492|MLA;Valletta
P|MT|Marsaxlokk|35.826|14.541|MTMAR
A|MU|Sir Seewoosagur Ramgoolam International Airport|-20.430|57.684|MRU;Plaine Magnien
P|MU|Port Louis|-20.148|57.490
A|MV|Gan International Airport|-0.693|73.153|GAN
A|MV|Hanimaadhoo International Airport|6.743|73.167|HAQ;Haa Dhaalu Atoll
A|MV|Velana International Airport|4.192|73.529|MLE;Malé
P|MV|Male|4.175|73.507|MVMCP
A|MW|Chileka International Airport|-15.677|34.972|BLZ;Blantyre
A|MW|Kamuzu International Airport|-13.789|33.781|LLW;Lumbadzi
B|MW,MZ|Mwanza – Zobue|-15.600|34.445
A|MX|Abraham González International Airport|31.637|-106.429|CJS;Ciudad Juárez
A|MX|Adolfo López Mateos International Airport|19.337|-99.566|TLC;Toluca
A|MX|Aguascalientes International Airport|21.700|-102.318|AGU
A|MX|Bachigualato Federal International Airport|24.765|-107.475|CUL;Culiacán
A|MX|Bahías de Huatulco International Airport|15.775|-96.260|HUX
A|MX|Cancún International Airport|21.041|-86.873|CUN
A|MX|Carlos Rovirosa Pérez International Airport|17.994|-92.818|VSA;Villahermosa
A|MX|Cozumel International Airport|20.515|-86.929|CZM
A|MX|Felipe Ángeles International Airport|19.744|-99.015|NLU;Mexico City
A|MX|Felipe Carrillo Puerto International Airport Tulum|20.172|-87.660|TQO
A|MX|General Abelardo L. Rodriguez International Airport|32.541|-116.970|TIJ;Tijuana
A|MX|General Francisco J. Mujica International Airport|19.850|-101.025|MLM;Morelia
A|MX|General Heriberto Jara International Airport|19.140|-96.189|VER;Veracruz
A|MX|General Ignacio L. Pesqueira International Airport|29.093|-111.053|HMO;Hermosillo
A|MX|General Juan N. Álvarez International Airport|16.757|-99.753|ACA;Acapulco
A|MX|General Rafael Buelna International Airport|23.163|-106.265|MZT;Mazatlàn
A|MX|General Roberto Fierro Villalobos International Airport|28.703|-105.964|CUU;Chihuahua
A|MX|Guadalajara International Airport|20.523|-103.310|GDL
A|MX|Guanajuato International Airport|20.993|-101.480|BJX;Silao
A|MX|Hermanos Serdán International Airport|19.158|-98.372|PBC;Puebla
A|MX|Ixtapa-Zihuatanejo International Airport|17.602|-101.461|ZIH
A|MX|Loreto International Airport|25.990|-111.348|LTO
A|MX|Los Cabos International Airport|23.152|-109.721|SJD;San José del Cabo
A|MX|Manuel Crescencio Rejón International Airport|20.930|-89.645|MID;Mérida
A|MX|Mexico City Benito Juárez International Airport|19.436|-99.070|MEX
A|MX|Monterrey International Airport|25.779|-100.107|MTY
A|MX|Puerto Vallarta International Airport|20.680|-105.254|PVR
A|MX|Querétaro Intercontinental Airport|20.619|-100.186|QRO
A|MX|Xoxocotlán International Airport|16.999|-96.726|OAX;Oaxaca
P|MX|Acapulco|16.844|-99.902|MXACA
P|MX|Cabo San Lucas|22.884|-109.901|MXCSL
P|MX|Campeche|19.813|-90.590
P|MX|Coatzacoalcos|18.130|-94.419|MXCOA
P|MX|Cozumel|20.495|-86.957|MXCZM
P|MX|Ensenada|31.851|-116.623|MXESE
P|MX|Frontera|18.530|-92.652|MXFRN
P|MX|Guaymas|27.919|-110.869|MXGYM
P|MX|La Paz|24.169|-110.310|MXLAP
P|MX|Loreto|26.015|-111.337|MXLRO
P|MX|Manzanillo|19.071|-104.301|MXZLO
P|MX|Mazatlan|23.192|-106.393|MXMZT
P|MX|Minatitlan|17.976|-94.535
P|MX|Pajaritos|18.128|-94.401|MXPAJ
P|MX|Playa del Carmen|20.624|-87.068|MXPCM
P|MX|Progreso|21.314|-89.671|MXPGO
P|MX|Puerto Penasco|31.306|-113.542
P|MX|Puerto Vallarta|20.659|-105.241|MXPVR
P|MX|Salina Cruz|16.157|-95.202|MXSCX
P|MX|Santa Rosalia|27.339|-112.258
P|MX|Tampico|22.237|-97.834|MXTAM
P|MX|Tuxpan|20.941|-97.371|MXTUX
P|MX|Veracruz|19.208|-96.134|MXVER
A|MY|Kota Kinabalu International Airport|5.933|116.049|BKI
A|MY|Kuala Lumpur International Airport|2.746|101.710|KUL;Sepang
A|MY|Kuching International Airport|1.487|110.353|KCH
A|MY|Langkawi International Airport|6.330|99.729|LGK
A|MY|Penang International Airport|5.296|100.276|PEN
A|MY|Senai International Airport|1.641|103.670|JHB;Johor Bahru
A|MY|Sultan Abdul Aziz Shah International Airport|3.131|101.549|SZB;Subang
A|MY|Sultan Azlan Shah Airport|4.567|101.092|IPH;Ipoh
P|MY|Kemaman|4.249|103.459
P|MY|Kota Kinabalu|5.980|116.060|MYBKI
P|MY|Kuching|1.560|110.350
P|MY|Malacca|2.249|102.123
P|MY|Miri|4.380|113.960
P|MY|Port Dickson|2.536|101.789
P|MY|Pulau Pinang|5.410|100.350
P|MY|Sandakan|5.830|118.110
A|MZ|Beira International Airport|-19.796|34.908|BEW
A|MZ|Maputo Airport|-25.921|32.573|MPM
A|MZ|Nampula Airport|-15.106|39.282|APL
A|MZ|Tete Airport|-16.105|33.640|TET
P|MZ|Beira|-19.819|34.834
P|MZ|Maputo|-25.973|32.557
P|MZ|Mozambique Island|-15.030|40.730
P|MZ|Nacala|-14.541|40.667
P|MZ|Pemba|-12.967|40.485
P|MZ|Quelimane|-17.882|36.877
B|MZ,ZW|Machipanda – Forbes|-19.006|32.711
A|NA|Hosea Kutako International Airport|-22.480|17.471|WDH;Windhoek
A|NA|Walvis Bay International Airport|-22.979|14.647|WVB
P|NA|Luderitz|-26.638|15.154|NALUD
P|NA|Walvis Bay|-22.941|14.501
A|NC|La Tontouta International Airport|-22.015|166.213|NOU;Nouméa
P|NC|Noumea|-22.260|166.426|NCNOU
A|NE|Diori Hamani International Airport|13.482|2.184|NIM;Niamey
A|NG|Akanu Ibiam International Airport|6.474|7.560|ENU;Enegu
A|NG|Asaba International Airport|6.204|6.665|ABB
A|NG|General Tunde Idiagbon International Airport|8.440|4.494|ILR;Ilorin
A|NG|Kaduna International Airport|10.696|7.320|KAD
A|NG|Maiduguri International Airport|11.854|13.081|MIU
A|NG|Mallam Aminu Kano International Airport|12.046|8.524|KAN
A|NG|Murtala Muhammed International Airport|6.577|3.321|LOS;Lagos
A|NG|Nnamdi Azikiwe International Airport|9.007|7.263|ABV;Abuja
A|NG|Port Harcourt International Airport|5.015|6.950|PHC
A|NG|Sadiq Abubakar III International Airport|12.916|5.208|SKO;Sokoto
A|NG|Sir Abubakar Tafawa Balewa Bauchi State International Airport|10.483|9.744|BCU
P|NG|Calabar|4.986|8.317
P|NG|Port Harcourt|4.769|7.003
P|NG|Tin Can Island|6.410|3.300
A|NI|Augusto C. Sandino (Managua) International Airport|12.142|-86.168|MGA
P|NI|Bluefields|12.012|-83.757
P|NI|Corinto|12.482|-87.169
A|NL|Amsterdam Airport Schiphol|52.309|4.764|AMS
A|NL|Eindhoven Airport|51.450|5.375|EIN
A|NL|Groningen Airport Eelde|53.119|6.578|GRQ
A|NL|Maastricht Aachen Airport|50.911|5.769|MST
A|NL|Rotterdam The Hague Airport|51.957|4.437|RTM
I|NL|Tilburg|51.580|5.030
I|NL|Venlo|51.380|6.130
P|NL|Amsterdam|52.413|4.824|NLAMS
P|NL|Delfzijl|53.321|6.955
P|NL|Den Helder|52.958|4.784|NLDHR
P|NL|Dordrecht|51.806|4.651|NLDOR
P|NL|Europoort|51.950|4.110
P|NL|Groningen|53.218|6.587
P|NL|Moerdijk|51.690|4.600
P|NL|Rotterdam|51.927|4.293|NLRTM
P|NL|Vlissingen|51.450|3.680
A|NO|Ålesund Airport|62.560|6.111|AES
A|NO|Bergen Airport, Flesland|60.293|5.218|BGO
A|NO|Bodø Airport|67.269|14.365|BOO
A|NO|Harstad / Narvik Airport|68.491|16.678|EVE;Evenes
A|NO|Kristiansand Airport|58.204|8.085|KRS
A|NO|Oslo Airport|60.194|11.100|OSL
A|NO|Sandefjord Airport, Torp|59.187|10.259|TRF
A|NO|Stavanger Airport, Sola|58.877|5.638|SVG
A|NO|Tromsø Airport|69.683|18.919|TOS
A|NO|Trondheim Airport, Værnes|63.458|10.924|TRD
P|NO|Alesund|62.472|6.172|NOAES
P|NO|Alta|69.968|23.237|NOALF
P|NO|Andenes|69.324|16.124|NOADN
P|NO|Arendal|58.454|8.757|NOARE
P|NO|Batsfjord|70.634|29.718|NOBJF
P|NO|Bergen|60.397|5.320|NOBGO
P|NO|Bodo|67.289|14.373|NOBOO
P|NO|Bronnoysund|65.472|12.202|NOBNN
P|NO|Drammen|59.737|10.225|NODRM
P|NO|Farsund|58.089|6.790|NOFAN
P|NO|Floro|61.598|5.003|NOFRO
P|NO|Halden|59.118|11.375|NOHAL
P|NO|Hammerfest|70.667|23.671|NOHFT
P|NO|Harstad|68.789|16.542|NOHRD
P|NO|Haugesund|59.412|5.256|NOHAU
P|NO|Kirkenes|69.728|30.056|NOKKN
P|NO|Kristiansand|58.142|7.986|NOKRS
P|NO|Kristiansund|63.115|7.733|NOKSU
P|NO|Larvik|59.045|10.026|NOLAR
P|NO|Longyearbyen|78.226|15.624
P|NO|Mo i Rana|66.315|14.124|NOMQN
P|NO|Molde|62.736|7.157|NOMOL
P|NO|Mosjoen|65.852|13.187|NOMJF
P|NO|Moss|59.432|10.653|NOMSS
P|NO|Namsos|64.464|11.490|NOOSY
P|NO|Narvik|68.439|17.419|NONVK
P|NO|Oslo|59.897|10.735|NOOSL
P|NO|Rorvik|64.861|11.227|NORVK
P|NO|Sandefjord|59.124|10.225|NOTRF
P|NO|Sandnessjoen|66.022|12.619|NOSSJ
P|NO|Stavanger|58.979|5.737|NOSVG
P|NO|Stokmarknes|68.568|14.910|NOSKN
P|NO|Stord|59.780|5.501|NOSBA
P|NO|Tonsberg|59.265|10.405|NOTON
P|NO|Tromso|69.656|18.969|NOTOS
P|NO|Trondheim|63.438|10.389|NOTRD
P|NO|Vadso|70.071|29.738|NOVDS
P|NO|Vardo|70.373|31.104|NOVAO
A|NP|Gautam Buddha International Airport|27.505|83.410|BWA;Siddharthanagar
A|NP|Pokhara International Airport|28.184|84.015|PHH
A|NP|Tribhuvan International Airport|27.697|85.359|KTM;Kathmandu
A|NZ|Auckland International Airport|-37.012|174.786|AKL
A|NZ|Christchurch International Airport|-43.489|172.532|CHC
A|NZ|Queenstown Airport|-45.019|168.746|ZQN
A|NZ|Wellington International Airport|-41.327|174.807|WLG
P|NZ|Auckland|-36.836|174.769|NZAKL
P|NZ|Dunedin|-45.876|170.519|NZDUD
P|NZ|Gisborne|-38.672|178.022|NZGIS
P|NZ|Greymouth|-42.445|171.201|NZGMN
P|NZ|Lyttelton|-43.606|172.710|NZLYT
P|NZ|Napier|-39.475|176.918|NZNPE
P|NZ|Nelson|-41.260|173.272|NZPON
P|NZ|New Plymouth|-39.057|174.038|NZNPL
P|NZ|Picton|-41.286|174.004|NZPCN
P|NZ|Tauranga|-37.659|176.174|NZTRG
P|NZ|Timaru|-44.389|171.254|NZTIU
P|NZ|Wanganui|-39.944|174.990|NZWAG
P|NZ|Wellington|-41.278|174.790|NZWLG
P|NZ|Westport|-41.750|171.591|NZWSZ
P|NZ|Whangarei|-35.751|174.343|NZWRE
A|OM|Duqm International Airport|19.502|57.634|DQM
A|OM|Muscat International Airport|23.600|58.285|MCT
A|OM|Salalah International Airport|17.039|54.091|SLL
P|OM|Muscat|23.607|58.409|OMSTQ
P|OM|Qalhat|22.657|59.421|OMQAL
P|OM|Salalah|16.942|54.003
P|OM|Sohar|24.378|56.738
A|PA|Tocumen International Airport|9.071|-79.383|PTY
P|PA|Balboa|8.956|-79.569
P|PA|Bocas del Toro|9.340|-82.238|PABOC
P|PA|Colon|9.373|-79.885|PAONX
P|PA|Cristobal|9.350|-79.905|PACTB
P|PA|La Palma|8.414|-78.151
P|PA|Pedregal|8.365|-82.435|PAPED
A|PE|Alejandro Velasco Astete International Airport|-13.536|-71.939|CUZ;Cusco
A|PE|Cap FAP David Abenzur Rengifo International Airport|-8.378|-74.574|PCL;Pucallpa
A|PE|Capitán FAP Carlos Martínez de Pinillos International Airport|-8.082|-79.109|TRU;Trujillo
A|PE|Capitán FAP José A. Quiñones González International Airport|-6.789|-79.828|CIX;Chiclayo
A|PE|Coronel FAP Francisco Secada Vignetta International Airport|-3.785|-73.309|IQT;Iquitos
A|PE|Inca Manco Capac International Airport|-15.468|-70.157|JUL;Juliaca
A|PE|Jorge Chávez International Airport|-12.022|-77.114|LIM;Lima
A|PE|Rodríguez Ballón International Airport|-16.341|-71.569|AQP;Arequipa
P|PE|Callao|-12.045|-77.142|PECLL
P|PE|Chimbote|-9.077|-78.608
P|PE|Ilo|-17.647|-71.344|PEILQ
P|PE|Matarani|-16.998|-72.104
P|PE|Mollendo|-17.031|-72.010
P|PE|Pisco|-13.733|-76.222
P|PE|Talara|-4.573|-81.275
A|PF|Fa'a'ā International Airport|-17.553|-149.607|PPT;Papeete
P|PF|Bora-Bora|-16.517|-151.750|PFBOB
P|PF|Papeete|-17.531|-149.570|PFPPT
A|PG|Nadzab Tomodachi International Airport|-6.568|146.727|LAE;Lae
A|PG|Port Moresby Jacksons International Airport|-9.443|147.220|POM
P|PG|Alotau|-10.313|150.451
P|PG|Buka|-5.432|154.672
P|PG|Daru|-9.068|143.207
P|PG|Kavieng|-2.585|150.787
P|PG|Kieta|-6.215|155.627
P|PG|Lae|-6.741|146.985
P|PG|Madang|-5.213|145.800|PGMAG
P|PG|Port Moresby|-9.467|147.151
P|PG|Rabaul|-4.241|152.185
P|PG|Vanimo|-2.684|141.292
P|PG|Wewak|-3.570|143.651
A|PH|Bacolod-Silay International Airport|10.776|123.019|BCD;Bacolod City
A|PH|Bicol International Airport|13.112|123.677|DRP;Legazpi
A|PH|Bohol-Panglao International Airport|9.573|123.770|TAG
A|PH|Clark International Airport / Clark Air Base|15.186|120.560|CRK;Mabalacat
A|PH|Francisco Bangoy International Airport|7.126|125.646|DVO;Davao
A|PH|General Santos International Airport|6.057|125.096|GES
A|PH|Iloilo International Airport|10.833|122.493|ILO;Cabatuan
A|PH|Kalibo International Airport|11.679|122.376|KLO
A|PH|Laguindingan International Airport|8.612|124.456|CGY
A|PH|Laoag International Airport|18.175|120.531|LAO;Laoag City
A|PH|Mactan Cebu International Airport|10.309|123.980|CEB;Cebu City
A|PH|Ninoy Aquino International Airport|14.509|121.020|MNL;Manila
A|PH|Puerto Princesa International Airport / PAF Antonio Bautista Air Base|9.742|118.759|PPS
A|PH|Subic Bay International Airport / Naval Air Station Cubi Point|14.795|120.272|SFS;Olongapo
A|PH|Zamboanga International Airport|6.922|122.060|ZAM
P|PH|Cebu|10.306|123.923|PHLPU
P|PH|Davao|7.060|125.610
P|PH|Dumaguete|9.312|123.308
P|PH|General Santos|6.086|125.154|PHGES
P|PH|Manila|14.524|120.943|PHPSG
P|PH|Masbate|12.368|123.620
P|PH|Subic Bay|14.808|120.275|PHSBI
P|PH|Zamboanga|6.903|122.071|PHVTL
A|PK|Allama Iqbal International Airport|31.522|74.404|LHE;Lahore
A|PK|Bacha Khan International Airport|33.994|71.515|PEW;Peshawar
A|PK|Faisalabad International Airport|31.365|72.995|LYP
A|PK|Islamabad International Airport|33.549|72.826|ISB;Attock
A|PK|Jinnah International Airport|24.907|67.161|KHI;Karachi
A|PK|Multan International Airport|30.203|71.419|MUX
A|PK|New Gwadar International Airport|25.297|62.499|GWD;Gurandani
A|PK|Quetta International Airport|30.251|66.938|UET
A|PK|Sialkot International Airport|32.536|74.365|SKT
A|PK|Skardu International Airport|35.339|75.539|KDU
A|PK|Turbat International Airport|25.985|63.029|TUK
P|PK|Gwadar|25.112|62.339
P|PK|Karachi|24.835|66.974|PKKCT
A|PL|Copernicus Wrocław Airport|51.104|16.882|WRO
A|PL|Gdańsk Lech Wałęsa Airport|54.378|18.466|GDN
A|PL|Katowice Wojciech Korfanty International Airport|50.476|19.081|KTW
A|PL|Kraków John Paul II International Airport|50.078|19.785|KRK;Balice
A|PL|Lublin Airport|51.240|22.713|LUZ
A|PL|Łódź Władysław Reymont Airport|51.722|19.398|LCJ
A|PL|Poznań-Ławica Airport|52.422|16.823|POZ
A|PL|Rzeszów-Jasionka Airport|50.110|22.024|RZE
A|PL|Solidarity Szczecin–Goleniów Airport|53.585|14.902|SZZ
A|PL|Warsaw Chopin Airport|52.166|20.967|WAW
A|PL|Warsaw Modlin Airport|52.451|20.652|WMI;Nowy Dwór Mazowiecki
P|PL|Gdansk|54.393|18.669|PLNOW
P|PL|Gdynia|54.533|18.538|PLGDY
P|PL|Swinoujscie|53.905|14.269|PLSWI
P|PL|Szczecin|53.431|14.586
B|PL,BY|Koroszczyn – Brest|52.071|23.643
B|PL,UA|Dorohusk – Yahodyn|51.180|23.800
B|PL,UA|Medyka – Shehyni|49.800|22.950
A|PR|Luis Munoz Marin International Airport|18.439|-66.002|SJU;San Juan
P|PR|Aguadilla|18.429|-67.157
P|PR|Arecibo|18.481|-66.700
P|PR|Mayaguez|18.214|-67.157
P|PR|Ponce|17.968|-66.610
P|PR|San Juan|18.436|-66.091|PRSJU
A|PT|Cristiano Ronaldo International Airport|32.698|-16.775|FNC;Funchal
A|PT|Faro - Gago Coutinho International Airport|37.016|-7.971|FAO
A|PT|Francisco de Sá Carneiro Airport|41.248|-8.681|OPO;Porto
A|PT|João Paulo II Airport|37.741|-25.698|PDL;Ponta Delgada
A|PT|Lisbon Humberto Delgado Airport|38.781|-9.136|LIS
P|PT|Aveiro|40.644|-8.720|PTAVE
P|PT|Faro|37.011|-7.926|PTFAO
P|PT|Horta|38.530|-28.622|PTHOR
P|PT|Leixoes|41.185|-8.693|PTLEI
P|PT|Lisbon|38.700|-9.160|Lisboa;PTLIS
P|PT|Ponta Delgada|37.737|-25.659|PTPDL
P|PT|Porto|41.141|-8.619|PTOPO
P|PT|Setubal|38.490|-8.821|PTSET
P|PT|Sines|37.943|-8.867|PTSIE
P|PT|Viana do Castelo|41.686|-8.823|PTVDC
A|PW|Roman Tmetuchl International Airport|7.367|134.544|ROR;Babelthuap Island
A|PY|Guaraní International Airport|-25.456|-54.844|AGT;Ciudad del Este
A|PY|Silvio Pettirossi International Airport|-25.240|-57.519|ASU;Asunción
A|PY|Teniente Ramon A. Ayub Gonzalez International Airport|-27.228|-55.838|ENO;Encarnación
A|QA|Hamad International Airport|25.273|51.608|DOH;Doha
P|QA|Doha|25.298|51.556
A|RE|Roland Garros Airport|-20.890|55.519|RUN;Sainte-Marie
A|RE|Saint-Pierre Pierrefonds Airport|-21.319|55.423|ZSE
A|RO|Avram Iancu Cluj International Airport|46.786|23.686|CLJ;Cluj-Napoca
A|RO|Bacău George Enescu International Airport|46.522|26.910|BCM
A|RO|Brașov-Ghimbav International Airport|45.706|25.523|GHV
A|RO|Bucharest Băneasa Aurel Vlaicu International Airport|44.503|26.103|BBU
A|RO|Bucharest Henri Coandă International Airport|44.572|26.103|OTP;Otopeni
A|RO|Craiova International Airport|44.318|23.889|CRA
A|RO|Iaşi International Airport|47.180|27.621|IAS
A|RO|Mihail Kogălniceanu International Airport|44.362|28.488|CND;Constanța
A|RO|Oradea International Airport|47.025|21.902|OMR
A|RO|Sibiu International Airport|45.786|24.087|SBZ
A|RO|Suceava Ștefan cel Mare International Airport|47.688|26.354|SCV
A|RO|Timișoara Traian Vuia International Airport|45.810|21.338|TSR
I|RO|Bucharest|44.440|26.100
P|RO|Constanța|44.100|28.660|ROCND;Constanta
P|RO|Galați|45.442|28.084|ROGAL
P|RO|Tulcea|45.191|28.817|ROTCE
B|RO,MD|Albița – Leușeni|46.787|28.143
B|RO,MD|Galați – Giurgiulești|45.474|28.200
B|RO,MD|Sculeni|47.320|27.615
B|RO,RS|Moravița – Vatin|45.233|21.272
B|RO,UA|Halmeu – Diakove|47.992|23.003
B|RO,UA|Siret – Porubne|47.989|26.061
A|RS|Belgrade Nikola Tesla Airport|44.818|20.309|BEG
A|RS|Niš Constantine the Great Airport|43.337|21.856|INI
A|RU|Abakan International Airport|53.740|91.385|ABA
A|RU|Akhmat Kadyrov Grozny International Airport|43.388|45.700|GRV
A|RU|Alexei Leonov Kemerovo International Airport|55.270|86.107|KEJ
A|RU|Alykel International Airport|69.308|87.326|NSK;Norilsk
A|RU|Astrakhan Narimanovo Boris M. Kustodiev International Airport|46.283|48.011|ASF
A|RU|Baikal International Airport|51.809|107.440|UUD;Ulan Ude
A|RU|Barnaul Gherman Titov International Airport|53.361|83.540|BAX
A|RU|Chita-Kadala International Airport|52.026|113.305|HTA
A|RU|Domodedovo International Airport|55.409|37.906|DME;Moscow
A|RU|Emperor Nicholas II Murmansk Airport|68.782|32.751|MMK
A|RU|Gagarin International Airport|51.713|46.171|GSV;Saratov
A|RU|Golden Ring Yaroslavl International Airport|57.561|40.157|IAR;Tunoshna
A|RU|Irkutsk International Airport|52.267|104.396|IKT
A|RU|Kazan International Airport|55.606|49.279|KZN
A|RU|Khrabrovo Airport|54.892|20.599|KGD;Kaliningrad
A|RU|Koltsovo Airport|56.743|60.803|SVX;Yekaterinburg
A|RU|Krasnodar Pashkovsky International Airport|45.034|39.174|KRR
A|RU|Krasnoyarsk International Airport|56.176|92.486|KJA
A|RU|Kurchatov Chelyabinsk International Airport|55.303|61.505|CEK
A|RU|Kurumoch International Airport|53.505|50.164|KUF;Samara
A|RU|Magnitogorsk International Airport|53.392|58.755|MQF
A|RU|Makhachkala Uytash International Airport|42.817|47.652|MCX
A|RU|Mineralnye Vody Airport|44.225|43.082|MRV;Mineralnyye Vody
A|RU|Nizhnevartovsk Airport|60.949|76.484|NJC
A|RU|Nizhny Novgorod / Strigino International Airport|56.227|43.785|GOJ
A|RU|Novosibirsk Tolmachevo Airport|55.020|82.619|OVB
A|RU|Omsk Central Airport|54.963|73.312|OMS
A|RU|Perm International Airport|57.915|56.021|PEE
A|RU|Platon Oyunsky Yakutsk International Airport|62.093|129.771|YKS
A|RU|Pulkovo Airport|59.800|30.263|LED;St. Petersburg
A|RU|Roshchino International Airport|57.179|65.328|TJM;Tyumen
A|RU|Saransk International Airport|54.125|45.212|SKX
A|RU|Sheremetyevo International Airport|55.977|37.387|SVO;Moscow
A|RU|Sochi International Airport|43.450|39.957|AER
A|RU|Surgut International Airport|61.341|73.406|SGC
A|RU|Tomsk Kamov Airport|56.380|85.208|TOF
A|RU|Ufa International Airport|54.557|55.874|UFA
A|RU|Vladivostok International Airport|43.396|132.148|VVO;Artyom
A|RU|Vnukovo International Airport|55.591|37.262|VKO;Moscow
A|RU|Volgograd International Airport|48.781|44.339|VOG
A|RU|Yelizovo Airport|53.169|158.451|PKC;Petropavlovsk-Kamchatsky
A|RU|Yuzhno-Sakhalinsk International Airport|46.885|142.717|UUS
A|RU|Zhukovsky International Airport|55.553|38.150|ZIA;Moscow
P|RU|Amderma|69.756|61.559|RUAMV
P|RU|Anadyr|64.744|177.539
P|RU|Arkhangelsk|64.543|40.556
P|RU|Kaliningrad|54.700|20.455
P|RU|Kandalaksha|67.135|32.405
P|RU|Kerch|45.355|36.486
P|RU|Khabarovsk|48.500|135.160
P|RU|Kholmsk|47.051|142.040|RUKHO
P|RU|Korsakov|46.627|142.758
P|RU|Kronshtadt|59.987|29.767|RUKDT
P|RU|Murmansk|68.972|33.041
P|RU|Nakhodka|42.805|132.908
P|RU|Novorossiysk|44.715|37.804|RUNVS
P|RU|Petropavlovsk|53.050|158.650
P|RU|Pevek|69.702|170.277
P|RU|Rostov-Na-Donu|47.160|39.710|RURND
P|RU|Sankt-Peterburg|59.930|30.300
P|RU|Sevastopol|44.619|33.541
P|RU|Tiksi|71.643|128.873
P|RU|Tuapse|44.092|39.067
P|RU|Vladivostok|43.094|131.888|RUFIP
P|RU|Vyborg|60.705|28.726
A|RW|Kigali International Airport|-1.969|30.140|KGL
I|RW|Kigali, Masoro|-1.940|30.130
B|RW,BI|Akanyaru|-2.791|29.667
B|RW,BI|Nemba – Gasenyi|-2.357|30.220
B|RW,CD|Rubavu – Goma|-1.697|29.245
B|RW,CD|Rusizi – Bukavu|-2.492|28.890
B|RW,TZ|Rusumo|-2.385|30.784
A|SA|Abha International Airport|18.240|42.657|AHB
A|SA|Al-Ahsa International Airport|25.285|49.485|HOF;Hofuf
A|SA|Al-Jawf International Airport|29.783|40.101|AJF
A|SA|Al-Ula International Airport|26.484|38.117|ULH
A|SA|Hail International Airport|27.438|41.686|HAS
A|SA|King Abdulaziz International Airport|21.680|39.157|JED;Jeddah
A|SA|King Fahd International Airport|26.469|49.798|DMM;Ad Dammam
A|SA|King Khalid International Airport|24.958|46.699|RUH;Riyadh
A|SA|Neom Bay Airport|27.924|35.294|NUM;Sharma
A|SA|Prince Abdulmohsen Bin Abdulaziz International Airport|24.144|38.063|YNB;Yanbu
A|SA|Prince Mohammad Bin Abdulaziz Airport|24.553|39.705|MED;Medina
A|SA|Prince Naif bin Abdulaziz International Airport|26.303|43.774|ELQ;Qassim
A|SA|Prince Sultan bin Abdulaziz International Airport|28.371|36.625|TUU;Tabuk
A|SA|Qaisumah–Hafar Al-Batin International Airport|28.336|46.127|AQI
A|SA|Red Sea International Airport|25.628|37.089|RSI;Hanak
A|SA|Taif International Airport|21.485|40.544|TIF
P|SA|Jeddah|21.459|39.159|SAJED
P|SA|Jizan|16.890|42.535|SAGIZ
P|SA|Jubail|27.029|49.671|SAJUB
P|SA|Ras al Khafji|28.415|48.522
B|SA,JO|Al Haditha – Al Omari|31.528|37.082
A|SB|Honiara International Airport|-9.428|160.055|HIR
P|SB|Gizo|-8.101|156.839|SBGZO
P|SB|Viru Harbour|-8.500|157.726
A|SC|Seychelles International Airport|-4.674|55.522|SEZ;Victoria
A|SD|Khartoum International Airport|15.589|32.553|KRT
A|SD|Port Sudan New International Airport|19.435|37.234|PZU
P|SD|Port Sudan|19.616|37.222
A|SE|Göteborg Landvetter Airport|57.663|12.280|GOT
A|SE|Kiruna Airport|67.822|20.337|KRN
A|SE|Linköping City Airport|58.405|15.684|LPI
A|SE|Luleå Airport|65.544|22.122|LLA
A|SE|Malmö Sturup Airport|55.536|13.376|MMX
A|SE|Scandinavian Mountains Airport|61.165|12.834|SCR;Malung-Sälen
A|SE|Stockholm-Arlanda Airport|59.648|17.929|ARN
A|SE|Stockholm Skavsta Airport|58.790|16.911|NYO;Nyköping
A|SE|Stockholm Västerås Airport|59.589|16.634|VST
A|SE|Umeå Airport|63.792|20.283|UME
A|SE|Visby Airport|57.663|18.346|VBY
P|SE|Ahus|55.926|14.305|SEAHU
P|SE|Falkenberg|56.889|12.476|SEFAG
P|SE|Gavle|60.684|17.193|SEGVX
P|SE|Gothenburg|57.689|11.870|Goteborg;SEGOT
P|SE|Halmstad|56.655|12.850|SEHAD
P|SE|Harnosand|62.641|17.939|SEHND
P|SE|Helsingborg|56.033|12.688
P|SE|Hoganas|56.199|12.541|SEHOG
P|SE|Hudiksvall|61.722|17.119|SEHUV
P|SE|Kalmar|56.659|16.369|SEKLR
P|SE|Karlshamn|56.163|14.858|SEKAN
P|SE|Karlskrona|56.160|15.586|SEKAA
P|SE|Karlstad|59.375|13.520|SEKSD
P|SE|Lidkoping|58.509|13.159|SELDK
P|SE|Lulea|65.579|22.158|SELLA
P|SE|Malmo|55.626|13.002|SEMMA
P|SE|Norrkoping|58.610|16.226|SENRK
P|SE|Nynashamn|58.913|17.958|SENYN
P|SE|Ornskoldsvik|63.276|18.726|SEOER
P|SE|Oskarshamn|57.265|16.471|SEOSK
P|SE|Oxelosund|58.662|17.108|SEOXE
P|SE|Pitea|65.309|21.470|SEPIT
P|SE|Ronneby|56.175|15.300|SERBY
P|SE|Skelleftea|64.678|21.252|SESFT
P|SE|Soderhamn|61.308|17.089
P|SE|Sodertalje|59.170|17.659|SESOE
P|SE|Stockholm|59.335|18.109|SESTO
P|SE|Trelleborg|55.368|13.152|SETRG
P|SE|Uddevalla|58.348|11.905|SEUDD
P|SE|Umea|63.817|20.268|SEUME
P|SE|Vastervik|57.756|16.652|SEVVK
P|SE|Visby|57.636|18.275|SEVBY
P|SE|Ystad|55.421|13.821|SEYST
A|SG|Singapore Changi Airport|1.350|103.994|SIN
P|SG|Singapore|1.293|103.722|SGSIN
A|SI|Ljubljana Jože Pučnik Airport|46.224|14.458|LJU;Zgornji Brnik
A|SK|M. R. Štefánik Airport|48.170|17.213|BTS;Bratislava
A|SL|Lungi International Airport|8.616|-13.195|FNA;Freetown
P|SL|Freetown|8.494|-13.208|SLHGS
A|SN|Blaise Diagne International Airport|14.671|-17.073|DSS;Dakar
P|SN|Dakar|14.682|-17.425
P|SN|Kaolack|14.129|-16.072
P|SN|Ziguinchor|12.590|-16.268
A|SO|Aden Adde International Airport|2.014|45.305|MGQ;Mogadishu
A|SO|Bender Qassim International Airport|11.275|49.139|BSA;Bosaso
A|SO|Egal International Airport|9.514|44.083|HGA;Hargeisa
P|SO|Berbera|10.440|45.000
P|SO|Bosaso|11.290|49.180
P|SO|Kismayo|-0.374|42.541
P|SO|Mogadishu|2.029|45.341
A|SR|Johan Adolf Pengel International Airport|5.453|-55.188|PBM;Paramaribo
P|SR|Nieuw Nickerie|5.952|-57.002
P|SR|Paramaribo|5.820|-55.139|SRORG
A|SS|Juba International Airport|4.872|31.601|JUB
I|SS|Juba|4.850|31.600
A|ST|São Tomé International Airport|0.378|6.712|TMS
A|SV|El Salvador International Airport Saint Óscar Arnulfo Romero y Galdámez|13.444|-89.056|SAL;San Salvador
A|SX|Princess Juliana International Airport|18.041|-63.109|SXM;Sint Maarten
P|SX|Philipsburg|18.014|-63.044|SXPHI
A|SY|Aleppo International Airport|36.181|37.227|ALP
A|SY|Damascus International Airport|33.411|36.516|DAM
A|SZ|King Mswati III International Airport|-26.359|31.717|SHO;Mpaka
A|TC|Providenciales International Airport|21.774|-72.268|PLS
P|TC|Providenciales|21.763|-72.256
A|TD|N'Djamena International Airport|12.134|15.034|NDJ
A|TG|Lomé–Tokoin International Airport|6.166|1.255|LFW
P|TG|Lome|6.139|1.285
A|TH|Chiang Mai International Airport|18.767|98.963|CNX
A|TH|Don Mueang International Airport|13.913|100.607|DMK;Bangkok
A|TH|Hat Yai International Airport|6.933|100.393|HDY
A|TH|Krabi International Airport|8.096|98.989|KBV
A|TH|Mae Fah Luang - Chiang Rai International Airport|19.952|99.883|CEI
A|TH|Phuket International Airport|8.113|98.317|HKT
A|TH|Samui International Airport|9.548|100.062|USM;Na Thon
A|TH|Suvarnabhumi Airport|13.681|100.747|BKK;Bangkok
A|TH|U-Tapao–Rayong–Pattaya International Airport|12.680|101.005|UTP
A|TH|Udon Thani International Airport|17.386|102.789|UTH
P|TH|Bangkok|13.696|100.585|THSBP
P|TH|Laem Chabang|13.074|100.891|THLCH
P|TH|Phuket|7.830|98.400|THPKT
P|TH|Songkhla|7.229|100.570|THSGK
P|TH|Sriracha|13.171|100.919
A|TJ|Bokhtar International Airport|37.866|68.864|KQT
A|TJ|Dushanbe International Airport|38.544|68.823|DYU
A|TJ|Khujand International Airport|40.215|69.695|LBD
A|TJ|Kulob International Airport|37.988|69.805|TJU
A|TL|Oecusse Route of the Sandalwood International Airport|-9.198|124.338|OEC;Oecussi-Ambeno
A|TL|Presidente Nicolau Lobato International Airport|-8.547|125.525|DIL;Dili
A|TM|Ashgabat International Airport|37.987|58.361|ASB
A|TM|Dashoguz International Airport|41.760|59.836|TAZ;Daşoguz
A|TM|Türkmenabat International Airport|38.931|63.564|CRZ
A|TN|Djerba Zarzis International Airport|33.875|10.777|DJE;Mellita
A|TN|Tunis Carthage International Airport|36.851|10.227|TUN
P|TN|Tunis|36.800|10.250|TNLYT
A|TO|Fua'amotu International Airport|-21.241|-175.149|TBU;Nuku'alofa
A|TO|Vava'u International Airport|-18.585|-173.962|VAV;Vava'u Island
A|TR|Adnan Menderes International Airport|38.292|27.157|ADB;Gaziemir
A|TR|Antalya International Airport|36.899|30.801|AYT
A|TR|Balıkesir Koca Seyit Airport|39.553|27.010|EDO;Edremit
A|TR|Çukurova International Airport|36.891|35.071|COV;Tarsus
A|TR|Dalaman International Airport|36.713|28.793|DLM
A|TR|Esenboğa International Airport|40.128|32.995|ESB;Ankara
A|TR|Gaziantep Oğuzeli International Airport|36.947|37.479|GZT
A|TR|Hasan Polatkan Airport|39.812|30.519|AOE;Eskişehir
A|TR|İstanbul Airport|41.275|28.732|IST
A|TR|Istanbul Sabiha Gökçen International Airport|40.899|29.309|SAW;Pendik, Istanbul
A|TR|Kayseri Erkilet International Airport|38.770|35.495|ASR
A|TR|Konya Airport|37.979|32.562|KYA
A|TR|Milas Bodrum International Airport|37.249|27.664|BJV
A|TR|Nevşehir Kapadokya Airport|38.772|34.535|NAV
A|TR|Şanlıurfa GAP Airport|37.446|38.896|GNY
P|TR|Bandirma|40.354|27.957|TRBDM
P|TR|Canakkale|40.265|26.522|TRCKZ
P|TR|Istanbul|41.013|28.993|TRIST
P|TR|Izmir|38.444|27.154|TRIZM
P|TR|Mersin|36.797|34.641|TRMFZ
P|TR|Samsun|41.300|36.340|TRSSX
P|TR|Sinop|42.023|35.143|TRSIC
P|TR|Tekirdag|40.968|27.508|TRTEK
P|TR|Trabzon|41.006|39.737|TRTZX
A|TT|A.N.R. Robinson International Airport|11.150|-60.831|TAB;Scarborough
A|TT|Piarco International Airport|10.595|-61.338|POS;Port of Spain
P|TT|Point Lisas|10.388|-61.490
A|TW|Hualien Chiashan Airport|24.023|121.618|HUN;Hualien City
A|TW|Kaohsiung International Airport|22.577|120.350|KHH
A|TW|Penghu Magong Airport|23.569|119.628|MZG;Huxi
A|TW|Taichung International Airport / Ching Chuang Kang Air Base|24.265|120.621|RMQ
A|TW|Tainan International Airport / Tainan Air Base|22.950|120.206|TNN
A|TW|Taipei Songshan International Airport|25.067|121.553|TSA
A|TW|Taiwan Taoyuan International Airport|25.078|121.233|TPE
P|TW|Kaohsiung|22.565|120.307
P|TW|Keelung|25.221|121.726
P|TW|Taichung|24.258|120.504
P|TW|Taipei|25.152|121.375|TWTPE
A|TZ|Abeid Amani Karume International Airport|-6.222|39.225|ZNZ;Zanzibar
A|TZ|Julius Nyerere International Airport|-6.873|39.207|DAR;Dar es Salaam
A|TZ|Kilimanjaro International Airport|-3.427|37.074|JRO;Arusha
A|TZ|Mwanza International Airport|-2.447|32.936|MWZ
I|TZ|Isaka dry port|-3.905|32.946
I|TZ|Kwala dry port|-6.804|38.579
P|TZ|Dar es Salaam|-6.834|39.293|TZDAR
P|TZ|Kigoma, Lake Tanganyika|-4.890|29.630
P|TZ|Mtwara|-10.270|40.190
P|TZ|Mwanza, Lake Victoria|-2.510|32.890
P|TZ|Tanga|-5.066|39.103
P|TZ|Zanzibar|-6.160|39.190
B|TZ,MW|Kasumulu – Songwe|-9.592|33.776
B|TZ,ZM|Tunduma – Nakonde|-9.316|32.763
P|UA|Berdyansk|46.751|36.773
P|UA|Kherson|46.619|32.607|UAKHE
P|UA|Odessa|46.501|30.737
A|UG|Entebbe International Airport|0.042|32.444|EBB
I|UG|Kampala, Nakawa|0.329|32.615
I|UG|Tororo inland port|0.692|34.179
P|UG|Port Bell, Lake Victoria|0.288|32.654
B|UG,CD|Bunagana|-1.299|29.599
B|UG,CD|Goli|2.376|31.029
B|UG,CD|Mpondwe – Kasindi|0.041|29.720
B|UG,RW|Cyanika|-1.342|29.741
B|UG,RW|Katuna – Gatuna|-1.423|30.011
B|UG,RW|Mirama Hills – Kagitumba|-1.054|30.458
B|UG,SS|Elegu – Nimule|3.565|32.055
B|UG,SS|Oraba – Kaya|3.539|30.885
B|UG,TZ|Mutukula|-1.001|31.416
A|US|Albany International Airport|42.748|-73.802|ALB
A|US|Albuquerque International Sunport|35.040|-106.609|ABQ
A|US|Austin Bergstrom International Airport|30.198|-97.662|AUS
A|US|Baltimore / Washington International Thurgood Marshall Airport|39.175|-76.668|BWI
A|US|Birmingham-Shuttlesworth International Airport|33.563|-86.751|BHM
A|US|Boise Air Terminal / Gowen Field|43.564|-116.223|BOI
A|US|Boston Logan International Airport|42.362|-71.008|BOS
A|US|Bradley International Airport|41.939|-72.688|BDL;Hartford
A|US|Buffalo Niagara International Airport|42.940|-78.732|BUF
A|US|Charleston International Airport|32.896|-80.038|CHS
A|US|Charlotte Douglas International Airport|35.214|-80.943|CLT
A|US|Chicago Midway International Airport|41.786|-87.752|MDW
A|US|Chicago O'Hare International Airport|41.979|-87.905|ORD
A|US|Cincinnati Northern Kentucky International Airport|39.049|-84.668|CVG
A|US|Cleveland Hopkins International Airport|41.412|-81.850|CLE
A|US|Colorado Springs Airport|38.806|-104.701|COS
A|US|Dallas Fort Worth International Airport|32.897|-97.038|DFW
A|US|Dallas Love Field|32.845|-96.848|DAL
A|US|Daniel K. Inouye International Airport|21.318|-157.926|HNL;Honolulu, Oahu
A|US|Denver International Airport|39.860|-104.674|DEN
A|US|Des Moines International Airport|41.534|-93.657|DSM
A|US|Detroit Metropolitan Wayne County Airport|42.214|-83.354|DTW
A|US|El Paso International Airport|31.810|-106.376|ELP
A|US|Ellison Onizuka Kona International Airport at Keāhole|19.739|-156.046|KOA;Kailua-Kona
A|US|Eppley Airfield|41.303|-95.894|OMA;Omaha
A|US|Fort Lauderdale Hollywood International Airport|26.073|-80.153|FLL
A|US|Frederick Douglass Greater Rochester International Airport|43.119|-77.672|ROC
A|US|Frederick W. Smith International Airport|35.044|-89.976|MEM;Memphis
A|US|Fresno Yosemite International Airport|36.776|-119.718|FAT
A|US|General Mitchell International Airport|42.947|-87.897|MKE;Milwaukee
A|US|George Bush Intercontinental Airport|29.984|-95.341|IAH;Houston
A|US|Gerald R. Ford International Airport|42.881|-85.523|GRR;Grand Rapids
A|US|Harrisburg International Airport|40.193|-76.762|MDT
A|US|Harry Reid International Airport|36.083|-115.152|LAS;Las Vegas
A|US|Hartsfield Jackson Atlanta International Airport|33.637|-84.428|ATL
A|US|Hollywood Burbank / Bob Hope Airport|34.203|-118.358|BUR
A|US|Indianapolis International Airport|39.717|-86.294|IND
A|US|Jacksonville International Airport|30.492|-81.688|JAX
A|US|John F. Kennedy International Airport|40.639|-73.779|JFK;New York
A|US|John Glenn Columbus International Airport|39.998|-82.892|CMH
A|US|John Wayne Orange County International Airport|33.675|-117.869|SNA;Santa Ana
A|US|Kahului International Airport|20.896|-156.432|OGG
A|US|Kansas City International Airport|39.302|-94.714|MCI
A|US|LaGuardia Airport|40.777|-73.873|LGA;New York
A|US|Lihue Airport|21.974|-159.337|LIH;Lihue, Kauai
A|US|Long Beach International Airport|33.817|-118.150|LGB
A|US|Los Angeles International Airport|33.943|-118.408|LAX
A|US|Louis Armstrong New Orleans International Airport|29.993|-90.265|MSY
A|US|Louisville Muhammad Ali International Airport|38.171|-85.735|SDF
A|US|McGhee Tyson Airport|35.811|-83.994|TYS;Knoxville
A|US|Miami International Airport|25.796|-80.290|MIA
A|US|Mineta San Jose International Airport|37.362|-121.929|SJC
A|US|Minneapolis–Saint Paul International Airport / Wold–Chamberlain Field|44.880|-93.222|MSP
A|US|Myrtle Beach International Airport|33.680|-78.928|MYR
A|US|Nashville International Airport|36.124|-86.678|BNA
A|US|Newark Liberty International Airport|40.689|-74.171|EWR
A|US|Norfolk International Airport|36.895|-76.201|ORF
A|US|Oakland San Francisco Bay Airport|37.720|-122.221|OAK
A|US|OKC Will Rogers World Airport|35.393|-97.598|OKC;Oklahoma City
A|US|Ontario International Airport|34.056|-117.601|ONT
A|US|Orlando International Airport|28.429|-81.309|MCO
A|US|Orlando Sanford International Airport|28.774|-81.235|SFB
A|US|Palm Springs International Airport|33.830|-116.507|PSP
A|US|Pensacola International Airport|30.473|-87.187|PNS
A|US|Philadelphia International Airport|39.872|-75.241|PHL
A|US|Phoenix Sky Harbor International Airport|33.435|-112.006|PHX
A|US|Piedmont Triad International Airport|36.099|-79.937|GSO;Greensboro
A|US|Pittsburgh International Airport|40.492|-80.233|PIT
A|US|Portland International Airport|45.589|-122.598|PDX
A|US|Portland International Jetport|43.646|-70.309|PWM
A|US|President Donald J. Trump International Airport|26.683|-80.096|DJT;West Palm Beach
A|US|Raleigh-Durham International Airport|35.879|-78.787|RDU
A|US|Reno Tahoe International Airport|39.499|-119.768|RNO
A|US|Rhode Island T. F. Green International Airport|41.725|-71.426|PVD;Providence
A|US|Richmond International Airport|37.505|-77.320|RIC
A|US|Ronald Reagan Washington National Airport|38.852|-77.038|DCA
A|US|Sacramento International Airport|38.695|-121.591|SMF
A|US|Salt Lake City International Airport|40.789|-111.980|SLC
A|US|San Antonio International Airport|29.534|-98.470|SAT
A|US|San Bernardino International Airport|34.097|-117.237|SBD
A|US|San Diego International Airport|32.734|-117.190|SAN
A|US|San Francisco International Airport|37.620|-122.375|SFO
A|US|Sarasota Bradenton International Airport|27.395|-82.554|SRQ
A|US|Savannah Hilton Head International Airport|32.127|-81.200|SAV
A|US|Seattle–Tacoma International Airport|47.448|-122.310|SEA
A|US|Southwest Florida International Airport|26.535|-81.753|RSW;Fort Myers
A|US|Spokane International Airport|47.620|-117.534|GEG
A|US|St. Louis Lambert International Airport|38.749|-90.370|STL
A|US|St. Petersburg Clearwater International Airport|27.910|-82.687|PIE;Pinellas Park
A|US|Syracuse Hancock International Airport|43.111|-76.106|SYR
A|US|Tampa International Airport|27.976|-82.533|TPA
A|US|Ted Stevens Anchorage International Airport|61.179|-149.993|ANC
A|US|Tucson International Airport|32.115|-110.938|TUS
A|US|Tulsa International Airport|36.197|-95.886|TUL
A|US|Washington Dulles International Airport|38.944|-77.456|IAD
A|US|William P. Hobby Airport|29.645|-95.277|HOU;Houston
P|US|Alexandria|38.801|-77.037|USAXR
P|US|Anchorage|61.236|-149.888
P|US|Annapolis|38.965|-76.474|USQAJ
P|US|Apalachicola|29.727|-84.987
P|US|Astoria|46.189|-123.826
P|US|Baltimore|39.233|-76.556|USUSB
P|US|Bangor|44.792|-68.770
P|US|Bay City|43.600|-83.860|USBCY
P|US|Bayonne|40.663|-74.102
P|US|Beaumont|30.078|-94.084
P|US|Bellingham|48.741|-122.500
P|US|Boston|42.364|-71.035
P|US|Bremerton|47.563|-122.638
P|US|Bridgeport|41.172|-73.176|USR5D
P|US|Brownsville|47.651|-122.609
P|US|Buffalo|42.880|-78.880
P|US|Cambridge|38.574|-76.071
P|US|Charleston|32.822|-79.924|USZGT
P|US|Cheboygan|45.650|-84.460
P|US|Chesapeake|36.722|-76.240
P|US|Chicago|41.880|-87.600|USLPD
P|US|Cleveland|41.500|-81.710|USCLE
P|US|Coos Bay|43.360|-124.210
P|US|Cordova|60.550|-145.756
P|US|Corpus Christi|27.813|-97.405|USOCT
P|US|Duluth|46.760|-92.100
P|US|Erie|42.150|-80.100|USAB4
P|US|Escanaba|45.760|-87.050
P|US|Eureka|40.800|-124.180
P|US|Galveston|29.304|-94.818
P|US|Gary|41.610|-87.330
P|US|Gloucester City|39.904|-75.123
P|US|Green Bay|44.510|-88.010|USGRB
P|US|Gulfport|30.359|-89.088
P|US|Hilo|19.733|-155.069
P|US|Honolulu|21.309|-157.874|USHNL
P|US|Houghton|47.110|-88.560
P|US|Houston|29.739|-95.202|USHOU
P|US|Jacksonville|30.381|-81.559|USJVB
P|US|Juneau|58.379|-134.670
P|US|Ketchikan|55.347|-131.671
P|US|Kodiak|57.780|-152.400|USADQ
P|US|Long Beach|33.749|-118.201|USLGB
P|US|Longview|46.113|-122.967
P|US|Los Angeles|33.732|-118.260|USLAX
P|US|Menominee|45.100|-87.600|USMNM
P|US|Miami|25.775|-80.167|USKKV
P|US|Milwaukee|43.030|-87.880|USMK6
P|US|Mobile|30.711|-88.038
P|US|Monterey|36.606|-121.889|USMY3
P|US|Muskegon|43.230|-86.260|USMKG
P|US|Nawiliwili|21.954|-159.353|USNIJ
P|US|New Haven|41.286|-72.910
P|US|New Orleans|29.934|-90.056
P|US|New York|40.688|-74.024|USNYC
P|US|Newark|40.700|-74.137|USPNJ
P|US|Newport|41.483|-71.324
P|US|Newport News|36.981|-76.426|USNNS
P|US|Nome|64.498|-165.425
P|US|Norfolk|36.902|-76.293
P|US|Oakland|37.799|-122.301
P|US|Olympia|47.053|-122.901
P|US|Pascagoula|30.351|-88.537
P|US|Petersburg|56.810|-132.950
P|US|Philadelphia|39.895|-75.135|USXWR
P|US|Port Angeles|48.131|-123.435
P|US|Port Arthur|29.843|-93.957|USPOA
P|US|Port Everglades|26.084|-80.109|USPEF
P|US|Port Of Memphis|35.060|-90.160|USEI2
P|US|Port Townsend|48.114|-122.753
P|US|Portland|45.606|-122.784
P|US|Portsmouth|36.817|-76.288|USPTM
P|US|Quincy|42.241|-70.969
P|US|Racine|42.730|-87.780
P|US|Richmond|37.914|-122.359
P|US|Rockland|44.103|-69.102
P|US|Rouge River|42.280|-83.110
P|US|Sacramento|38.580|-121.500|USSAC
P|US|Saginaw|43.430|-83.930|USSGM
P|US|San Diego|32.684|-117.157|USSAN
P|US|San Francisco|37.789|-122.401
P|US|Santa Cruz|36.966|-122.001
P|US|Sault Ste Marie|46.510|-84.350
P|US|Savannah|32.111|-81.122
P|US|Seattle|47.602|-122.360|USAFY
P|US|Sitka|57.050|-135.330
P|US|Skagway|59.451|-135.322
P|US|St Joseph|42.110|-86.480
P|US|Stockton|37.951|-121.323|USSCK
P|US|Tacoma|47.267|-122.404
P|US|Tampa|27.930|-82.436
P|US|Tri-City Port|38.710|-90.200
P|US|Valdez|61.104|-146.357|USVDZ
P|US|Vancouver|45.635|-122.704
P|US|Waukegan|42.360|-87.810|USUGN
P|US|Wilmington|39.717|-75.520
P|US|Wrangell|56.460|-132.380|USWRG
A|UY|Carrasco General Cesáreo L. Berisso International Airport|-34.836|-56.026|MVD;Ciudad de la Costa
P|UY|Colonia|-34.472|-57.842
P|UY|Montevideo|-34.901|-56.204|UYZFM
A|UZ|Bukhara International Airport|39.775|64.482|BHK
A|UZ|Nukus International Airport|42.488|59.623|NCU
A|UZ|Samarkand International Airport|39.702|66.981|SKD
A|UZ|Tashkent International Airport|41.258|69.281|TAS
A|UZ|Urgench International Airport|41.583|60.643|UGC
A|VC|Argyle International Airport|13.160|-61.149|SVD;Kingstown
P|VC|Kingstown|13.169|-61.243|VCKTN
A|VE|Arturo Michelena International Airport|10.150|-67.928|VLN;Valencia
A|VE|Del Caribe Santiago Mariño International Airport|10.913|-63.967|PMV;Isla Margarita
A|VE|General José Antonio Anzoategui International Airport|10.111|-64.692|BLA;Barcelona
A|VE|General Manuel Carlos Piar International Airport|8.289|-62.760|PZO;Guyana City
A|VE|Jacinto Lara International Airport|10.043|-69.359|BRM;Barquisimeto
A|VE|La Chinita International Airport|10.558|-71.729|MAR;Maracaibo
A|VE|Maiquetía Simón Bolívar International Airport|10.602|-66.991|CCS
P|VE|Cumana|10.474|-64.188
P|VE|Guanta|10.249|-64.590
P|VE|La Guaira|10.603|-66.940
P|VE|Maracaibo|10.684|-71.588
P|VE|Puerto Cabello|10.477|-67.993
A|VG|Terrance B. Lettsome International Airport|18.445|-64.542|EIS;Beef Island
A|VI|Cyril E. King Airport|18.337|-64.973|STT;Charlotte Amalie
P|VI|St Thomas|18.332|-64.928
A|VN|Cam Ranh International Airport / Cam Ranh Air Base|11.998|109.219|CXR;Nha Trang
A|VN|Can Tho International Airport|10.083|105.709|VCA
A|VN|Cat Bi International Airport|20.817|106.724|HPH;Haiphong
A|VN|Da Nang International Airport|16.044|108.199|DAD
A|VN|Noi Bai International Airport|21.221|105.807|HAN;Hanoi
A|VN|Phu Bai International Airport|16.401|107.704|HUI;Huế
A|VN|Phú Quốc International Airport|10.170|103.994|PQC;Phu Quoc Island
A|VN|Tan Son Nhat International Airport|10.819|106.652|SGN;Ho Chi Minh City
P|VN|Da Nang|16.082|108.223|VNDAD
P|VN|Hai Phong|20.867|106.675
P|VN|Ho Chi Minh City|10.794|106.722|VNSGN
A|VU|Bauerfield International Airport|-17.699|168.320|VLI;Port Vila
P|VU|Port Vila|-17.747|168.306
A|WF|Hihifo Airport|-13.239|-176.199|WLS;Wallis Island
A|WS|Faleolo International Airport|-13.830|-172.008|APW;Apia
P|WS|Apia|-13.828|-171.758
A|XK|Priština Adem Jashari International Airport|42.573|21.036|PRN;Prishtina
A|YE|Aden International Airport|12.830|45.030|ADE
A|YE|Riyan International Airport|14.662|49.375|RIY;Mukalla
A|YE|Sanaa International Airport|15.476|44.220|SAH
A|YE|Seiyun Hadhramaut International Airport|15.966|48.788|GXF
P|YE|Aden|12.796|44.990|YELAD
P|YE|Hodeidah|14.834|42.935|YEHOD
P|YE|Mukalla|14.522|49.144|YEZAM
A|YT|Dzaoudzi Pamandzi International Airport|-12.809|45.282|DZA
A|ZA|Bram Fischer International Airport|-29.093|26.302|BFN;Bloemfontein
A|ZA|Cape Town International Airport|-33.974|18.604|CPT
A|ZA|Chief Dawid Stuurman International Airport|-33.990|25.617|PLZ;Gqeberha
A|ZA|George Airport|-34.006|22.379|GRJ
A|ZA|Kimberley Airport|-28.805|24.765|KIM
A|ZA|King Phalo Airport|-33.036|27.826|ELS;East London
A|ZA|King Shaka International Airport|-29.613|31.118|DUR;Durban
A|ZA|Kruger Mpumalanga International Airport|-25.383|31.105|MQP;Mbombela
A|ZA|Lanseria International Airport|-25.939|27.927|HLA;Johannesburg
A|ZA|O.R. Tambo International Airport|-26.140|28.247|JNB;Johannesburg
A|ZA|Polokwane International Airport|-23.845|29.459|PTG
I|ZA|City Deep, Johannesburg|-26.215|28.064
P|ZA|Cape Town|-33.909|18.435|ZACPT
P|ZA|Durban|-29.881|31.023|ZADUR
P|ZA|East London|-33.025|27.905
P|ZA|Mossel Bay|-34.375|21.418
P|ZA|Port Elizabeth|-33.961|25.635|Gqeberha
P|ZA|Richards Bay|-28.805|32.056
B|ZA,LS|Maseru Bridge|-29.299|27.456
B|ZA,MZ|Lebombo – Ressano Garcia|-25.442|31.986
B|ZA,SZ|Oshoek – Ngwenya|-26.212|30.991
B|ZA,ZW|Beitbridge|-22.221|29.986
A|ZM|Harry Mwanga Nkumbula International Airport|-17.822|25.820|LVI;Livingstone
A|ZM|Kenneth Kaunda International Airport|-15.331|28.453|LUN;Lusaka
A|ZM|Mfuwe International Airport|-13.259|31.937|MFU
A|ZM|Simon Mwansa Kapwepwe International Airport|-12.965|28.516|NLA;Ndola
B|ZM,CD|Kasumbalesa|-12.262|27.797
B|ZM,ZW|Chirundu|-16.035|28.849
B|ZM,ZW|Victoria Falls – Livingstone|-17.929|25.858
A|ZW|Joshua Mqabuko Nkomo International Airport|-20.016|28.623|BUQ;Bulawayo
A|ZW|Robert Gabriel Mugabe International Airport|-17.932|31.093|HRE;Harare
A|ZW|Victoria Falls International Airport|-18.097|25.837|VFA
`;
