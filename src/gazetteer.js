// Turning a place as a family wrote it into a spot on the map. No page code in this file, so it runs in Node too.
// tools/make-towns.mjs packs the towns and explains the packing.

const Gaz = {
  SIZES: '0123456789:;=>?@[]',
  BASE: Array.from({ length: 91 }, (_, i) => String.fromCharCode(35 + i))
    .filter(c => !'\\<}'.includes(c))
    .join(''),
  bare: s =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .replace(/ø/g, 'o')
      .replace(/æ/g, 'ae')
      .replace(/œ/g, 'oe')
      .replace(/ł/g, 'l')
      .replace(/[đð]/g, 'd')
      .replace(/þ/g, 'th')
      .replace(/ı/g, 'i'),
  /** One spelling for every way of writing a name: "St. Mary's" and "SAINT MARYS" come out the same. */
  fold(s) {
    if (/^[A-Z][a-z]+$/.test(s) && s.length > 4) return s.toLowerCase();
    const t = Gaz.bare(s)
      .replace(/[’'`.]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z]+/g, ' ')
      .trim();
    return t
      .replace(/\bst\b/g, 'saint')
      .replace(/\bste\b/g, 'sainte')
      .replace(/\bmt\b/g, 'mount')
      .replace(/\bft\b/g, 'fort')
      .replace(/ /g, '');
  },
  /** Takes "County", "Co.", "Province of" and the like off a county or state. */
  foldArea: s =>
    Gaz.fold(
      Gaz.bare(s)
        .replace(/[.’']/g, '')
        .replace(
          /^(the )?(county|co|state|province|kingdom|duchy|grand duchy|republic|territory|commonwealth|canton|colony|provinz|provincia|departement|region) (borough )?(of |de |di |del )?(the )?/,
          '',
        )
        .replace(
          / (county|co|cnty|cty|parish|province|provinz|state|territory|region|district|oblast|gubernia|guberniya|governorate|voivodeship|colony|canton|lan|fylke|amt|municipality|megye|shire county)$/,
          '',
        ),
    ),
  /* name ; other names ; which country codes it covers now ; middle ; circle in km around the middle, when it covers only part of those countries */
  OLD: `Prussia;Preussen,Kingdom of Prussia,Prussian Empire,Royal Prussia;DE,PL,RU*54.7*20.5*160,LT*55.4*21.6*90;52.5,15.5
East Prussia;Ostpreussen;PL*53.9*21*160,RU*54.7*21*150,LT*55.4*21.6*90;54.2,21.2
West Prussia;Westpreussen;PL*53.8*18.4*130;53.8,18.4
Pomerania;Pommern;DE*54*13.2*110,PL*54*16.2*170;53.9,15.4
Silesia;Schlesien,Prussian Silesia,Lower Silesia,Upper Silesia,Oberschlesien,Niederschlesien;PL*50.9*17.3*170,CZ*49.9*17.9*70;50.9,17.2
Posen;Provinz Posen,Province of Posen,Grand Duchy of Posen;PL*52.4*17.3*130;52.4,17.2
Russian Poland;Congress Poland,Kingdom of Poland;PL,LT;52,20.5
Galicia;Galizien,Halychyna,Austrian Poland;PL*49.9*21.3*190,UA*49.3*24.6*170;49.6,22.9
Bohemia;Böhmen,Bohmen,Boehmen,Cechy,Kingdom of Bohemia;CZ*50*14.4*150;49.9,14.5
Moravia;Mähren,Morava,Maehren;CZ*49.4*17*120;49.3,16.8
Austria-Hungary;Austro-Hungarian Empire,Austro Hungary,Austrian Empire,Österreich-Ungarn,Habsburg Empire;AT,HU,CZ,SK,SI,HR,BA,RO*46.5*24*300,UA*49*24.5*230,PL*49.9*20.8*190,IT*46.2*11.8*180,RS*45.4*20*130;47.5,17.5
Czechoslovakia;Ceskoslovensko,Czecho-Slovakia;CZ,SK;49.4,17.2
Yugoslavia;Jugoslavia,Jugoslavija,Yugoslavija;SI,HR,BA,RS,ME,MK,XK;44.2,18.3
USSR;Soviet Union,U.S.S.R.,CCCP,Union of Soviet Socialist Republics,Russian Empire,Imperial Russia,Soviet Russia;RU,UA,BY,LT,LV,EE,MD,GE,AM,AZ,KZ,UZ,TM,KG,TJ,PL*52*20.8*330,FI;55.5,38
Ottoman Empire;Turkish Empire;TR,GR,BG,MK,AL,BA,RS,XK,ME,SY,LB,IL,PS,JO,IQ,EG,CY,AM;39.5,32
Palestine;British Mandate Palestine,Holy Land;IL,PS;31.8,35
Transylvania;Siebenbürgen,Siebenburgen,Erdely,Ardeal;RO*46.3*24.2*210;46.4,24.3
Banat;;RO*45.6*21.6*110,RS*45.3*20.7*90;45.6,21.2
Bukovina;Bukowina,Bucovina;RO*47.7*25.8*90,UA*48.2*25.9*80;48,25.9
Bessarabia;Bessarabien;MD,UA*46*29.3*120;47,28.7
Volhynia;Wolhynien,Volhynien,Wolyn;UA*50.7*26.4*230;50.7,26.2
Courland;Kurland;LV*56.8*22.5*130;56.8,22.4
Livonia;Livland;LV,EE*58.4*26*130;57.7,25.8
Schleswig;Slesvig,Sønderjylland;DE*54.5*9.3*80,DK*55*9.2*70;54.8,9.3
Holstein;;DE*54*9.9*95;54.1,9.8
Hanover;Hannover,Kingdom of Hanover;DE*52.7*9.3*190;52.8,9.3
Westphalia;Westfalen;DE*51.8*8*110;51.8,8
Rhineland;Rheinland,Rhine Province,Rheinprovinz,Rhenish Prussia;DE*50.7*6.9*140;50.7,6.9
Palatinate;Pfalz,Rheinpfalz,Kurpfalz,Rhenish Bavaria;DE*49.4*7.9*75;49.4,7.9
Baden;Grand Duchy of Baden;DE*48.6*8.4*160;48.5,8.3
Württemberg;Wuerttemberg,Wurtemberg;DE*48.6*9.5*110;48.6,9.4
Mecklenburg;Mecklenburg-Schwerin,Mecklenburg-Strelitz;DE*53.7*12.2*110;53.7,12.2
Hesse-Darmstadt;Hesse-Cassel,Hessen-Kassel,Hessen-Darmstadt,Hesse-Nassau,Hessen-Nassau,Nassau;DE*50.4*9*120;50.4,8.9
Alsace-Lorraine;Elsass-Lothringen,Elsaß-Lothringen;FR*48.6*7.1*120;48.6,7.2
Alsace;Elsass,Elsaß;FR*48.2*7.4*85;48.3,7.4
Lorraine;Lothringen;FR*48.7*6.2*110;48.7,6.2
Picardy;Picardie;FR*49.7*2.9*95;49.7,2.8
Burgundy;Bourgogne;FR*47.2*4.4*120;47.2,4.4
Champagne;Champagne-Ardenne;FR*48.8*4.5*120;48.8,4.5
Gascony;Gascogne;FR*43.9*0.2*130;43.9,.1
Languedoc;Languedoc-Roussillon;FR*43.6*3*140;43.6,3
Provence;;FR*43.8*5.9*130;43.8,5.9
Savoy;Savoie,Duchy of Savoy;FR*45.7*6.4*70,IT*45.2*7.5*60;45.7,6.4
Persia;;IR;32.5,54.4
Ceylon;;LK;7.7,80.7
Burma;;MM;21.6,95.9
Siam;;TH;15.5,101
British India;East Indies,Hindustan,British Raj;IN,PK,BD,MM;23.5,79
Bengal;Bengal Presidency;IN*23.5*87.8*260,BD;23.6,89
Punjab;;IN*31*75.4*200,PK*31.3*72.8*330;31.2,74
Rhodesia;Southern Rhodesia,Northern Rhodesia;ZW,ZM;-18.9,29.9
Cape Colony;Cape of Good Hope,Cape Province;ZA*-32.6*22*560;-32.6,22
Natal;KwaZulu-Natal;ZA*-29*30.8*230;-29,30.8
Transvaal;South African Republic;ZA*-25.3*28.7*320;-25.3,28.7
Gold Coast;;GH;7.7,-1
British Guiana;;GY;5.1,-58.9
Upper Canada;Canada West;CA*44.2*-79.5*480;44.2,-79.5
Lower Canada;Canada East,New France;CA*46.8*-72*420;46.8,-72
Acadia;;CA*45.4*-64.4*260;45.4,-64.5
Van Diemen's Land;;AU*-42*146.7*260;-42,146.7
Dakota Territory;;US*45.8*-100.2*480;45.8,-100.2
New England;;US*43.6*-71.5*330;43.6,-71.5
British America;Colonial America,American Colonies,British Colonial America,Thirteen Colonies,New Netherland;US;39.8,-76
West Indies;British West Indies,Caribbean;JM,BB,TT,GD,LC,VC,AG,DM,KN,BS,MS,CU,DO,HT,PR,GP,MQ,VI,VG,AI;17,-66
Småland;Smaland;SE*57.2*15*120;57.2,15
Dalarna;Kopparberg,Dalecarlia;SE*60.8*14.6*140;60.8,14.6
Västergötland;Skaraborg,Älvsborg;SE*58*12.9*100;58.1,13
Jutland;Jylland;DK*56.2*9.1*170;56.2,9.1
Funen;Fyn;DK*55.3*10.4*45;55.3,10.4
Zealand Denmark;Sjælland,Sjaelland,Zeeland Denmark;DK*55.5*11.9*75;55.5,11.9
Hordaland;Sogn og Fjordane;NO*60.7*6.3*140;60.5,6.3
Hedmark;Oppland;NO*61.2*10.3*170;61.2,10.3
Humberside;;GB*53.7*-0.4*65;53.7,-.4
Tyneside;Tyne and Wear,Tyne & Wear;GB*54.95*-1.5*25;54.95,-1.5
Ulster;;IE*54.4*-7.5*140,GB*54.6*-6.6*110;54.5,-7
Leinster;;IE*53*-6.9*120;53,-6.9
Munster;;IE*52.2*-8.8*150;52.2,-8.8
Connacht;Connaught;IE*53.7*-8.8*120;53.7,-8.9`,
  /* old county ; short forms ; the present districts it covered */
  COUNTIES: `Bedfordshire;Beds;Bedford,Central Bedfordshire,Luton
Berkshire;Berks;Bracknell Forest,Reading,Slough,West Berkshire,Windsor and Maidenhead,Wokingham,Oxfordshire
Buckinghamshire;Bucks;Buckinghamshire,Milton Keynes,Slough
Cambridgeshire;Cambs;Cambridgeshire,Peterborough
Huntingdonshire;Hunts;Cambridgeshire,Peterborough
Cheshire;Ches;Cheshire East,Cheshire West and Chester,Halton,Warrington,Stockport,Tameside,Trafford,Wirral
Cornwall;Corn;Cornwall
Cumberland;Cumb,Cumbd;Cumbria
Westmorland;Westm,Westmoreland;Cumbria
Derbyshire;Derbys;Derbyshire,Derby
Devon;Devonshire;Devon,Plymouth,Torbay
Dorset;Dorsetshire;Dorset,Bournemouth Christchurch and Poole Council,Bournemouth, Christchurch and Poole
County Durham;Dur,Durham;Durham,Darlington,Hartlepool,Stockton-on-Tees,Gateshead,South Tyneside,Sunderland
Essex;;Essex,Southend-on-Sea,Thurrock,Greater London
Gloucestershire;Glos,Gloucs;Gloucestershire,South Gloucestershire,Bristol
Hampshire;Hants,Southamptonshire;Hampshire,Portsmouth,Southampton,Isle of Wight,Bournemouth, Christchurch and Poole
Herefordshire;Herefs;Herefordshire
Hertfordshire;Herts;Hertfordshire,Greater London
Kent;;Kent,Medway,Greater London
Lancashire;Lancs;Lancashire,Blackburn with Darwen,Blackpool,Bolton,Bury,Halton,Knowsley,Liverpool,Manchester,Oldham,Rochdale,Salford,Sefton,St. Helens,Tameside,Trafford,Warrington,Wigan,Cumbria
Leicestershire;Leics;Leicestershire,Leicester
Lincolnshire;Lincs;Lincolnshire,North Lincolnshire,North East Lincolnshire
Middlesex;Middx,Mddx,Mdx;Greater London,Surrey,Hertfordshire
Greater London;London;Greater London
Monmouthshire;Mon,Monm;Monmouthshire,Blaenau Gwent,Newport,Torfaen,Caerphilly
Norfolk;Norf;Norfolk
Northamptonshire;Northants;West Northamptonshire,North Northamptonshire,Peterborough
Northumberland;Northumb,Northd;Northumberland,Newcastle upon Tyne,North Tyneside
Nottinghamshire;Notts,Nott;Nottinghamshire,Nottingham
Oxfordshire;Oxon;Oxfordshire
Rutland;Rutlandshire;Rutland
Shropshire;Salop,Shrops;Shropshire,Telford and Wrekin
Somerset;Som,Somersetshire;Somerset,Bath and North East Somerset,North Somerset,Bristol
Staffordshire;Staffs;Staffordshire,Stoke-on-Trent,Walsall,Wolverhampton,Sandwell,Birmingham,Dudley
Suffolk;Suff;Suffolk
Surrey;Surr;Surrey,Greater London
Sussex;Suss,East Sussex,West Sussex;East Sussex,West Sussex,Brighton and Hove
Warwickshire;Warks,War;Warwickshire,Birmingham,Coventry,Solihull
West Midlands;;Birmingham,Coventry,Dudley,Sandwell,Solihull,Walsall,Wolverhampton
Greater Manchester;;Bolton,Bury,Manchester,Oldham,Rochdale,Salford,Stockport,Tameside,Trafford,Wigan
Merseyside;;Knowsley,Liverpool,Sefton,St. Helens,Wirral
Wiltshire;Wilts;Wiltshire,Swindon
Worcestershire;Worcs;Worcestershire,Dudley,Birmingham,Sandwell
Yorkshire;Yorks,East Riding,West Riding,North Riding,East Riding of Yorkshire,West Riding of Yorkshire,North Riding of Yorkshire,Yorkshire West Riding,Yorkshire East Riding,Yorkshire North Riding,West Yorkshire,South Yorkshire,North Yorkshire,East Yorkshire,West Yorks,South Yorks,North Yorks,W Yorks,S Yorks,WRY,ERY,NRY;North Yorkshire,York,East Riding of Yorkshire,Kingston upon Hull,Leeds,Bradford,Wakefield,Kirklees,Calderdale,Sheffield,Rotherham,Doncaster,Barnsley,Middlesbrough,Redcar and Cleveland,Stockton-on-Tees
Avon;;Bristol,Bath and North East Somerset,North Somerset,South Gloucestershire
Cleveland;;Middlesbrough,Redcar and Cleveland,Stockton-on-Tees,Hartlepool
Glamorgan;Glam,Glamorganshire,South Glamorgan,Mid Glamorgan,West Glamorgan;Cardiff,Swansea,Rhondda Cynon Taf,Merthyr Tydfil,Vale of Glamorgan,Bridgend,Neath Port Talbot,Caerphilly
Gwent;;Monmouthshire,Blaenau Gwent,Newport,Torfaen,Caerphilly
Dyfed;;Carmarthenshire,Ceredigion,Pembrokeshire
Clwyd;;Flintshire,Denbighshire,Wrexham,Conwy
Breconshire;Brecknockshire,Brecon,Brecknock;Powys
Radnorshire;Radnor;Powys
Montgomeryshire;Montgomery;Powys
Cardiganshire;Cardigan,Cards;Ceredigion
Carmarthenshire;Carms,Carmarthen;Carmarthenshire
Pembrokeshire;Pembs,Pembroke;Pembrokeshire
Caernarfonshire;Caernarvonshire,Carnarvonshire,Caernarvon,Carnarvon;Gwynedd,Conwy
Merionethshire;Merioneth;Gwynedd
Anglesey;Isle of Anglesey,Ynys Mon;Anglesey
Denbighshire;Denbigh,Denbs;Denbighshire,Conwy,Wrexham
Flintshire;Flint,Flints;Flintshire,Wrexham
Aberdeenshire;Aberdeen;Aberdeenshire,Aberdeen
Angus;Forfarshire,Forfar;Angus,Dundee
Argyll;Argyllshire,Argyle,Argyleshire;Argyll and Bute,Highland
Ayrshire;Ayr;East Ayrshire,North Ayrshire,South Ayrshire
Banffshire;Banff;Aberdeenshire,Moray
Berwickshire;Berwick;Scottish Borders
Bute;Buteshire;Argyll and Bute,North Ayrshire
Caithness;;Highland
Clackmannanshire;Clackmannan;Clackmannanshire
Dumfriesshire;Dumfries;Dumfries and Galloway
Dunbartonshire;Dumbartonshire,Dumbarton;East Dunbartonshire,West Dunbartonshire,Argyll and Bute,North Lanarkshire
East Lothian;Haddingtonshire,Haddington;East Lothian
Fife;Fifeshire;Fife
Inverness-shire;Invernessshire,Inverness;Highland,Western Isles
Kincardineshire;Kincardine,Mearns;Aberdeenshire
Kinross-shire;Kinross;Perth and Kinross
Kirkcudbrightshire;Kirkcudbright;Dumfries and Galloway
Lanarkshire;Lanark;South Lanarkshire,North Lanarkshire,Glasgow
Midlothian;Edinburghshire;Midlothian,Edinburgh
Morayshire;Elginshire,Elgin,Moray;Moray,Highland
Nairnshire;Nairn;Highland
Orkney;Orkney Islands;Orkney Islands
Peeblesshire;Peebles;Scottish Borders
Perthshire;Perth;Perth and Kinross,Stirling
Renfrewshire;Renfrew;Renfrewshire,East Renfrewshire,Inverclyde,Glasgow
Ross-shire;Ross and Cromarty,Ross & Cromarty,Cromarty;Highland,Western Isles
Roxburghshire;Roxburgh;Scottish Borders
Selkirkshire;Selkirk;Scottish Borders
Shetland;Zetland,Shetland Islands;Shetland Islands
Stirlingshire;Stirling;Stirling,Falkirk
Sutherland;Sutherlandshire;Highland
West Lothian;Linlithgowshire,Linlithgow;West Lothian,Falkirk
Wigtownshire;Wigtown;Dumfries and Galloway
County Antrim;Antrim;Antrim and Newtownabbey,Mid and East Antrim,Causeway Coast and Glens,Belfast,Lisburn and Castlereagh
County Armagh;Armagh;Armagh Banbridge and Craigavon,Newry Mourne and Down
County Down;Down;Ards and North Down,Newry Mourne and Down,Lisburn and Castlereagh,Armagh Banbridge and Craigavon,Belfast
County Fermanagh;Fermanagh;Fermanagh and Omagh
County Londonderry;Londonderry,County Derry,Derry;Derry and Strabane,Causeway Coast and Glens,Mid Ulster
County Tyrone;Tyrone;Mid Ulster,Fermanagh and Omagh,Derry and Strabane
County Cork;Cork;Cork@IE
County Dublin;Dublin;Dublin@IE,Fingal@IE,South Dublin@IE,Dún Laoghaire-Rathdown@IE
County Galway;Galway;Galway@IE
County Limerick;Limerick;Limerick and County Council@IE,Limerick@IE
County Waterford;Waterford;Waterford@IE
County Offaly;Offaly,King's County,Kings,Kings Co;Offaly@IE
County Laois;Laois,Queen's County,Queens,Leix;Laois@IE`,
  /* country code ; other ways of writing it ; the countries it also took in at some time */
  LANDS: `GB;UK,U.K.,Great Britain,Britain,G.B.,GBR,United Kingdom of Great Britain;IE,IM,JE,GG
IE;Eire,Éire,Irish Free State,Republic of Ireland,Irl,Southern Ireland,Rep of Ireland;GB*54.6*-6.7*130
US;USA,U.S.A.,U.S.,US,United States of America,America,North America,Estados Unidos,United States America,Etats-Unis,Vereinigte Staaten;PR,VI
DE;Deutschland,German Empire,Deutsches Reich,Ger,West Germany,East Germany,GDR,Prussia Germany,Allemagne,Holy Roman Empire;PL,RU*54.7*20.5*160,FR*48.5*7.3*110,LT*55.4*21.6*90,CZ,DK*55*9.2*70
FR;Francia,Frankreich;DE*49*7.5*90,DZ
AT;Österreich,Oesterreich,Osterreich;CZ,SK,SI,HU,HR,PL*49.9*20.8*190,UA*49*24.5*230,IT*46.2*11.8*180,RO*46.5*24*300
HU;Magyarország,Magyarorszag,Kingdom of Hungary;SK,RO*46.5*24*300,RS*45.4*20*130,HR,AT*47.6*16.5*70,UA*48.3*22.8*110
PL;Polska,Polen,Pologne;UA*50*25*260,LT,BY
RU;Russian Federation,Rossiya,Russland;UA,BY,LT,LV,EE,PL,MD,FI,GE,AM,AZ,KZ,UZ
CZ;Czech Republic,Ceska Republika,Česko;
NL;Holland,Nederland,Pays-Bas,Niederlande,Netherlands;BE
BE;Belgique,België,Belgie,Belgien;
CH;Schweiz,Suisse,Svizzera,Helvetia;
IT;Italia,Italien,Kingdom of Italy;HR*45.3*13.9*120,SI*45.8*13.8*60
ES;España,Espana,Spanien;
PT;Portugal;
DK;Danmark;DE*54.3*9.5*100,IS,NO
NO;Norge,Noreg;
SE;Sverige,Schweden;FI
FI;Suomi;RU*60.9*29.5*130
GR;Hellas,Ellada;
TR;Türkiye,Turkiye;GR
RO;Roumania,Rumania,România;MD,UA*48.2*25.9*110
UA;Ukrania,Ukraina,The Ukraine;
IN;Bharat;PK,BD
MX;México,Mejico;US*32*-108*1100
BR;Brasil;
CA;Dominion of Canada,Can,British North America;
AU;Aus,Commonwealth of Australia,Aust;
NZ;N.Z.,Aotearoa;
ZA;Union of South Africa,S Africa,RSA;
NL;The Netherlands;
VN;Viet Nam;
CI;Côte d'Ivoire;
IM;Isle of Man,Isle of Mann,IOM;
JE;Channel Islands;GG
AE;UAE;`,
  /* state or region ; its country ; other ways of writing it */
  STATES: `Alabama;US;Ala|Alaska;US;|Arizona;US;Ariz|Arkansas;US;Ark|California;US;Calif,Cal|Colorado;US;Colo|Connecticut;US;Conn|Delaware;US;Del|Florida;US;Fla|Georgia;US;|Illinois;US;Ill,Ills|Indiana;US;Ind|Iowa;US;|Kansas;US;Kans,Kan|Kentucky;US;Kent'y,Kty|Louisiana;US;Louis|Maryland;US;|Massachusetts;US;Mass,Massachusetts Bay|Michigan;US;Mich|Minnesota;US;Minn|Mississippi;US;Miss|Missouri;US;Misso|Montana;US;Mont|Nebraska;US;Nebr,Neb|Nevada;US;Nev|New Hampshire;US;N Hamp|New Jersey;US;N Jersey|New Mexico;US;N Mex|New York;US;New York State,N York|North Carolina;US;N Car,N Carolina|North Dakota;US;N Dak|Oklahoma;US;Okla,Indian Territory|Oregon;US;Oreg,Ore|Pennsylvania;US;Penn,Penna,Pa|Rhode Island;US;|South Carolina;US;S Car,S Carolina|South Dakota;US;S Dak|Tennessee;US;Tenn|Texas;US;Tex|Utah;US;|Vermont;US;Verm|Virginia;US;Virg|Washington;US;Wash,Washington State|West Virginia;US;W Va,W Virginia|Wisconsin;US;Wis,Wisc|Wyoming;US;Wyo|District of Columbia;US;D.C.
Ontario;CA;ON,Ont|Quebec;CA;QC,Que,PQ|Nova Scotia;CA;NS|New Brunswick;CA;NB|Prince Edward Island;CA;PEI,PE|Newfoundland and Labrador;CA;NL,Newfoundland,Nfld|Manitoba;CA;MB,Man|Saskatchewan;CA;SK,Sask|Alberta;CA;AB,Alta|British Columbia;CA;BC,B.C.
New South Wales;AU;NSW,N.S.W.|Victoria;AU;VIC|Queensland;AU;QLD|South Australia;AU;SA|Western Australia;AU;WA|Tasmania;AU;TAS|Northern Territory;AU;NT|Australian Capital Territory;AU;ACT
England;GB;Eng,Engl,ENGL,Angleterre|Scotland;GB;Scot,Sco,SCT,North Britain,N.B.,Alba|Wales;GB;Cymru,Wal,WLS|Northern Ireland;GB;N Ireland,NI,N.I.,NIR
Bavaria;DE;Bayern,Kingdom of Bavaria|Saxony;DE;Sachsen,Kingdom of Saxony|Hesse;DE;Hessen|Thuringia;DE;Thüringen,Thueringen|Lower Saxony;DE;Niedersachsen|North Rhine-Westphalia;DE;Nordrhein-Westfalen,NRW|Rheinland-Pfalz;DE;Rhineland-Palatinate|Saxony-Anhalt;DE;Sachsen-Anhalt,Anhalt|Brandenburg;DE;|Baden-Württemberg;DE;Baden-Wuerttemberg
Lower Austria;AT;Niederösterreich,Niederoesterreich|Upper Austria;AT;Oberösterreich,Oberoesterreich|Styria;AT;Steiermark|Carinthia;AT;Kärnten,Kaernten|Tyrol;AT;Tirol|Vienna;AT;Wien
Sicily;IT;Sicilia|Tuscany;IT;Toscana|Piedmont;IT;Piemonte|Lombardy;IT;Lombardia|Apulia;IT;Puglia|Sardinia;IT;Sardegna|Basilicate;IT;Basilicata|The Marches;IT;Marche|Lazio;IT;Latium|Aosta Valley;IT;Valle d'Aosta
Brittany;FR;Bretagne|Normandy;FR;Normandie|Corsica;FR;Corse|New Aquitaine;FR;Aquitaine
Catalonia;ES;Catalunya,Cataluña|Andalusia;ES;Andalucía|Basque Country;ES;País Vasco|Navarre;ES;Navarra|Castille and León;ES;Castilla y León
North Holland;NL;Noord-Holland|South Holland;NL;Zuid-Holland|North Brabant;NL;Noord-Brabant|Friesland;NL;Fryslân
Skåne;SE;Scania,Skane,Malmöhus,Kristianstad|Grisons;CH;Graubünden,Graubuenden|Bern;CH;Berne|Lucerne;CH;Luzern|Geneva;CH;Genève,Genf|Zurich;CH;Zürich,Zuerich`,
  /* the name written ; country code ; the town's name now, or its spot when it isn't in the list */
  ALSO: `New York;US;New York City|New Amsterdam;US;New York City|Greater New York;US;New York City|Quebec;CA;Québec|Constantinople;TR;Istanbul|Vilna;LT;Vilnius|Wilno;LT;Vilnius|Smyrna;TR;İzmir|Angora;TR;Ankara
Leningrad;RU;Saint Petersburg|Petrograd;RU;Saint Petersburg|Stalingrad;RU;Volgograd|Christiania;NO;Oslo|Kristiania;NO;Oslo|Trondhjem;NO;Trondheim|Saigon;VN;Ho Chi Minh City|Peking;CN;Beijing|Canton;CN;Guangzhou
Bombay;IN;Mumbai|Calcutta;IN;Kolkata|Madras;IN;Chennai|Bangalore;IN;Bengaluru|Cawnpore;IN;Kanpur|Poona;IN;Pune|Rangoon;MM;Yangon|Queenstown;IE;Cobh|Kingstown;IE;Dún Laoghaire|Derry;GB;Londonderry|Salonica;GR;Thessaloníki|Missolonghi;GR;Mesolóngi
Port Elizabeth;ZA;Gqeberha|Hobart Town;AU;Hobart|Port Phillip;AU;Melbourne|Bytown;CA;Ottawa|Salisbury Rhodesia;ZW;Harare|Danzig;PL;Gdańsk|Dantzig;PL;Gdańsk|Philadelphia City;US;Philadelphia
Westminster;GB;51.4975,-0.1357|St Pancras;GB;51.5290,-0.1255|Clerkenwell;GB;51.5237,-0.1055|St Marylebone;GB;51.5225,-0.1570|Stepney;GB;51.5152,-0.0462|Finsbury;GB;51.5255,-0.0990|Holborn;GB;51.5174,-0.1180`,
  VAGUE:
    /^(the )?(home|hospital|at home|unknown|not known|unk|none|same|ditto|do|sea|private|living|deceased|dead|infant|stillborn|church|parish church|chapel|street|farm|workhouse|cemetery|married|single|died|born|abroad|overseas|n\.?a\.?)$/i,
  FRONT:
    /^(?:of|in|at|near|nr|late of|formerly of|probably|prob|possibly|poss|perhaps|maybe|about|abt|born in|born at|died in|died at|now|then|city of|town of|borough of|royal borough of|city and borough of|township of|parish of|village of|municipality of)\.?\s+(?=\S)/i,
  BACK: /\s+(?:township|twp|twsp|tp|village|town|city|borough|boro|parish|district|municipality|abbey|priory|castle|hall|manor|house|park|farm|church|cathedral|cemetery|hospital|infirmary|workhouse|rd|registration district|precinct|station|area)\.?$/i,
};

/** raw is the text of towns.js, or the string inside it. Returns { find(text) } where find gives { name, lat, lon, country, about } or null. */
function openTowns(raw) {
  const a = raw.startsWith('window.') ? raw.indexOf('"') + 1 : 0,
    text = a ? raw.slice(a, raw.lastIndexOf('"')) : raw;
  const { SIZES, BASE, fold, foldArea } = Gaz,
    B = BASE.length,
    side = Math.floor(Math.sqrt(B ** 3)),
    worth = new Map([...BASE].map((c, i) => [c, i]));
  const size = new Map([...SIZES].map((c, i) => [c, i])),
    towns = new Map(),
    short = new Map(),
    areas = new Map(),
    later = new Map(),
    lands = new Map(),
    regions = [],
    counties = new Map();
  let total = 0;
  const into = (map, key, v) => {
    if (!key) return;
    const had = map.get(key);
    if (!had) map.set(key, [v]);
    else if (!had.includes(v)) had.push(v);
  };
  const nameArea = (area, names) => {
    for (const n of names) {
      into(areas, fold(n), area);
      into(areas, foldArea(n), area);
    }
  };
  const two = (s, i) => worth.get(s[i]) + worth.get(s[i + 1]) * B;

  /* ---- unpack ---- */
  let iso = '',
    state = null;
  for (const line of text.split('~')) {
    const f = line.split('}');
    if (!f[0]) continue;
    if (f[0] === 'C') {
      const [lat, lon] = f[3].split(',').map(n => n / 100),
        land = { kind: 'land', iso: f[1], name: f[2], lat, lon };
      iso = f[1];
      land.has = t => t.iso === land.iso;
      land.wide = () => false;
      lands.set(iso, land);
      nameArea(land, [f[2]]);
      continue;
    }
    const area = {
      kind: f[0] === 'R' ? 'state' : 'county',
      iso,
      name: f[1],
      n: 0,
      lat: 0,
      lon: 0,
      up: null,
      box: null,
      wide: () => false,
    };
    if (f[0] === 'R') {
      state = area;
      area.has = t => t.state === area;
    } else {
      area.up = state;
      area.has = t => t.county === area;
      into(counties, `${iso}:${fold(f[1])}`, area);
    }
    regions.push(area);
    if (f[1]) nameArea(area, [f[1]]);
    if (f[2] && iso === 'US') into(areas, fold(f[2]), area);
    if (!f[3]) continue;
    const y0 = two(f[3], 0) / 20 - 90,
      x0 = two(f[3], 2) / 20 - 180,
      dy = two(f[3], 4) / 20,
      dx = two(f[3], 6) / 20,
      s = f[4];
    area.box = [y0, x0, y0 + dy, x0 + dx];
    for (let i = 0; i < s.length;) {
      const rank = size.get(s[i]),
        spot = worth.get(s[i + 1]) + (worth.get(s[i + 2]) + worth.get(s[i + 3]) * B) * B;
      let j = i + 4;
      while (j < s.length && !size.has(s[j])) j++;
      const names = s.slice(i + 4, j).split('|'),
        t = {
          name: names[0],
          iso,
          state,
          county: area.kind === 'county' ? area : null,
          rank,
          lat: y0 + (Math.floor(spot / side) / (side - 1)) * dy,
          lon: x0 + ((spot % side) / (side - 1)) * dx,
        };
      for (const n of names) {
        into(towns, fold(n), n === t.name ? t : { ...t, was: n });
        const m = n.match(/^(.{4,}?)(?: upon | under | on | in | am | an der | im | bei | ob |-on-|-in-|-le-|-upon-|-sur-|\/)/);
        if (m) into(short, fold(m[1]), t);
      }
      const w = 1 + (rank * rank) / 10;
      for (const r of area.up ? [area, area.up] : [area]) {
        r.lat += t.lat * w;
        r.lon += t.lon * w;
        r.n += w;
      }
      total++;
      i = j;
    }
  }
  for (const r of regions)
    if (r.n) {
      r.lat /= r.n;
      r.lon /= r.n;
    }

  /* ---- older and shorter names ---- */
  const far = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(((a.lat + b.lat) * Math.PI) / 360)) * 111.2;
  const covers = list => {
    // "DE,PL*53.8*18.4*130" : all of Germany, and Poland within 130 km of that spot
    const rules = new Map(
      list
        .split(',')
        .filter(Boolean)
        .map(r => {
          const [code, lat, lon, km] = r.split('*');
          return [code, km ? { lat: +lat, lon: +lon, km: +km } : null];
        }),
    );
    return t => rules.has(t.iso) && (!rules.get(t.iso) || far(t, rules.get(t.iso)) <= rules.get(t.iso).km);
  };
  for (const line of Gaz.LANDS.split('\n')) {
    const [code, names, wide] = line.split(';'),
      land = lands.get(code);
    if (!land) continue;
    nameArea(land, names.split(','));
    if (wide) land.wide = covers(wide);
  }
  for (const line of Gaz.OLD.split('\n')) {
    const [name, names, list, at] = line.split(';'),
      [lat, lon] = at.split(',').map(Number);
    nameArea({ kind: 'old', name, iso: list.slice(0, 2), lat, lon, has: covers(list), wide: () => false }, [
      name,
      ...names.split(',').filter(Boolean),
    ]);
  }
  for (const s of Gaz.STATES.split(/[|\n]/)) {
    const [name, code, names] = s.split(';'),
      area = regions.find(r => r.kind === 'state' && r.iso === code && fold(r.name) === fold(name));
    if (area) {
      area.name = name;
      nameArea(area, [name, ...names.split(',')].filter(Boolean));
    }
  }
  const england = regions.find(r => r.iso === 'GB' && r.name === 'England'),
    wales = regions.find(r => r.iso === 'GB' && r.name === 'Wales');
  if (england) england.wide = t => t.state === wales;
  for (const line of Gaz.COUNTIES.split('\n')) {
    const [name, names, list] = line.split(';'),
      parts = list
        .split(',')
        .map(s => s.trim())
        .flatMap(p => {
          const [n, c = 'GB'] = p.split('@');
          return counties.get(`${c}:${fold(n)}`) || [];
        });
    if (!parts.length) continue;
    const all = new Set(parts),
      n = parts.reduce((s, p) => s + p.n, 0) || 1,
      one = {
        kind: 'county',
        name,
        iso: parts[0].iso,
        up: parts[0].up,
        has: t => all.has(t.county),
        wide: () => false,
        parts,
        box: [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(...parts.filter(p => p.box).map(p => p.box[i]))),
      };
    const first = parts.find(p => p.name === name) || (parts.length < 3 && parts[0]);
    one.lat = first ? first.lat : parts.reduce((s, p) => s + p.lat * p.n, 0) / n;
    one.lon = first ? first.lon : parts.reduce((s, p) => s + p.lon * p.n, 0) / n;
    if (name === 'Greater London') {
      into(later, 'london', one);
      nameArea(one, [name]);
      continue;
    }
    nameArea(one, [name]);
    for (const s of names.split(',').filter(Boolean)) {
      into(areas, fold(s), one);
      if (one.iso === 'IE') into(later, fold(s), one);
    }
    const root = name.match(/^(\w+)shire$/);
    if (root) into(later, fold(root[1]), one);
  }

  for (const s of Gaz.ALSO.split(/[|\n]/)) {
    const [name, code, now] = s.split(';'),
      at = now.split(',').map(Number),
      is =
        at.length > 1
          ? {
              name,
              iso: code,
              state: england,
              county: (counties.get('GB:greaterlondon') || [null])[0],
              rank: 8,
              lat: at[0],
              lon: at[1],
            }
          : (towns.get(fold(now)) || []).filter(t => t.iso === code).sort((a, b) => b.rank - a.rank)[0];
    if (is) into(towns, fold(name), is.name === name || /^(US|CA|MX)$/.test(code) ? { ...is, name } : { ...is, was: name });
  }

  /* ---- reading what was written ---- */
  const cache = new Map(),
    umlaut = k => k.replace(/oe/g, 'o').replace(/ae/g, 'a').replace(/ue/g, 'u');
  const trim = s => {
    let t = s.trim();
    for (let i = 0; i < 3; i++) t = t.replace(Gaz.FRONT, '');
    return t.trim();
  };
  const townsOf = s => {
    const k = fold(s);
    let hit = towns.get(k) || short.get(k);
    if (hit) return towns.get(k) && short.get(k) ? [...towns.get(k), ...short.get(k)] : hit;
    const u = umlaut(k);
    if (u !== k && (hit = towns.get(u))) return hit;
    const cut = s.replace(Gaz.BACK, '');
    if (cut !== s && cut.length > 2) return townsOf(cut);
    return [];
  };
  const areasOf = (s, last) => {
    const k = fold(s),
      u = umlaut(k),
      out = [...(areas.get(k) || []), ...((last && later.get(k)) || [])];
    for (const a of areas.get(foldArea(s)) || []) if (!out.includes(a)) out.push(a);
    return out.length || u === k ? out : areas.get(u) || [];
  };
  const isCounty = s => /^(co|county)\b|\b(co|county|shire)\.?$/i.test(s.trim());
  /** "Seaham Durham England" has no commas: take known counties and countries off the end. */
  function unstick(part) {
    const w = part.split(/\s+/);
    if (w.length < 2 || areasOf(part).length) return [part];
    const whole = towns.has(fold(part));
    if (whole) return [part];
    for (let i = 1; i < w.length; i++) {
      const tail = w.slice(i).join(' ');
      if (areasOf(tail, i > 1 || w.length === 2).length && fold(tail).length > 1)
        return [...unstick(w.slice(0, i).join(' ')), tail];
    }
    return [part];
  }
  const near = (t, a) =>
    a.box &&
    t.iso === a.iso &&
    t.lat > a.box[0] - 0.2 &&
    t.lat < a.box[2] + 0.2 &&
    t.lon > a.box[1] - 0.3 &&
    t.lon < a.box[3] + 0.3;
  /** How well a spot agrees with what was written after it. Null when it contradicts it. */
  function agrees(t, rest) {
    let score = 0;
    for (const r of rest) {
      if (!r.areas.length && !r.towns.length) continue;
      if (r.areas.some(a => a.has(t))) {
        score += 1;
        continue;
      }
      if (r.areas.some(a => a.wide(t))) {
        score += 0.6;
        continue;
      }
      if (r.towns.some(o => o.iso === t.iso && far(o, t) < 55)) {
        score += 0.7;
        continue;
      }
      if (r.areas.some(a => a.kind === 'county' && near(t, a))) {
        score += 0.5;
        continue;
      }
      return null;
    }
    return score;
  }
  const countryOf = t => (t.iso === 'GB' && t.state?.name ? t.state.name : lands.get(t.iso)?.name || '');
  const round = n => Math.round(n * 1e4) / 1e4;
  const giveTown = t => ({
    name: t.was && !/^(GB|US)$/.test(t.iso) && !(t.iso === 'IE' && !/town$/.test(t.was)) ? `${t.was} (${t.name})` : t.name,
    lat: round(t.lat),
    lon: round(t.lon),
    country: countryOf(t),
  });
  const giveArea = a => ({
    name: a.name,
    lat: round(a.lat),
    lon: round(a.lon),
    country:
      a.kind === 'state' && a.iso === 'GB'
        ? a.name
        : a.kind === 'old'
          ? a.name
          : a.up && a.iso === 'GB'
            ? a.up.name
            : lands.get(a.iso)?.name || a.name,
    about: true,
  });
  /** An area as if it were a town, so it can be checked against the areas around it. */
  const asSpot = a => ({
    iso: a.iso,
    lat: a.lat,
    lon: a.lon,
    state: a.kind === 'state' ? a : a.up || null,
    county: a.parts ? a.parts[0] : a,
  });
  const WEIGHT = { land: 3, state: 2, old: 1.5, county: 1 };
  // Some parishes of Jamaica share a name with somewhere bigger: "Kingdom of Hanover" is the one in Germany.
  const parish = a => a.iso === 'JM' && a.kind === 'state' && !/^(Saint|St\.?) /.test(a.name);
  function bestArea(p, rest) {
    let best = null,
      top = -1,
      tie = false;
    for (const a of p.areas) {
      const s = agrees(asSpot(a), rest);
      if (s == null) continue;
      const v = s * 10 + (parish(a) ? 0.5 : WEIGHT[a.kind]) + (a.parts ? 0.5 : 0) + (p.county && a.kind === 'county' ? 3 : 0);
      if (v > top) {
        tie = false;
        best = a;
        top = v;
      } else if (v === top && far(a, best) > 300) tie = true;
    }
    return best && !tie ? best : null;
  }
  function choose(p, rest) {
    const told = rest.some(r => r.areas.length || r.towns.length),
      area = bestArea(p, rest);
    let best = null,
      top = -1,
      list = [];
    for (const t of p.towns) {
      const s = agrees(t, rest);
      if (s == null) continue;
      list.push([s, t]);
      const v = s * 100 + t.rank;
      if (v > top) {
        top = v;
        best = t;
      }
    }
    if (best) {
      const s = agrees(best, rest),
        rivals = list.filter(([v, t]) => v === s && far(t, best) > 60),
        next = Math.max(-9, ...rivals.map(r => r[1].rank)),
        abroad = Math.max(-9, ...rivals.filter(r => r[1].iso !== best.iso).map(r => r[1].rank));
      if (area?.kind === 'land' && !area.has(best) && !told) return giveArea(area);
      if (area && !area.has(best) && !(told ? best.rank >= 10 : false)) {
        if (told || best.rank < 9) return giveArea(area);
        return null;
      } // "Norfolk, England" is the county, and "Norfolk" alone could be either side of the ocean
      if (p.county && area) return giveArea(area);
      if (told ? next < best.rank : next < best.rank - 1 && abroad < best.rank - 2) return giveTown(best);
      const states = new Set([best, ...rivals.map(r => r[1])].map(t => t.state));
      if (told && states.size === 1 && best.state?.name && !rest.some(r => r.areas.some(a => a.kind === 'county')))
        return giveArea(best.state);
      return told ? undefined : null; // two places fit equally well: say no more than what comes after
    }
    return area ? giveArea(area) : undefined;
  }
  function read(written) {
    const clean = String(written)
      .normalize('NFC')
      .replace(/\?+/g, ' ')
      .replace(/[\[\]"“”]/g, ' ')
      .replace(/[(;/|\n]/g, ',')
      .replace(/\)/g, ',')
      .replace(/\b\d+\w*\b/g, ' ')
      .replace(/<[^>]*>/g, ',')
      .replace(/\s-\s|\s–\s/g, ',')
      .replace(/\s+/g, ' ');
    const parts = clean
      .split(',')
      .map(trim)
      .filter(s => /\p{L}{2}/u.test(s.replace(/\./g, '')) && !Gaz.VAGUE.test(s))
      .flatMap(unstick)
      .slice(0, 9);
    // After the first part, a country or state is just that: "England" there is never the town of England in Arkansas.
    const read = parts.map((s, i) => {
      const areas = areasOf(s, i > 0);
      return {
        s,
        county: isCounty(s),
        areas,
        towns: i && areas.some(a => a.kind === 'land' || a.kind === 'state') ? [] : townsOf(s),
      };
    });
    for (let i = read.length - 2; i > 0; i--) {
      // "Toronto, York, Ontario": there is no York County in Ontario now, so say nothing about it rather than think of Pennsylvania
      const rest = read.slice(i + 1);
      read[i].areas = read[i].areas.filter(a => agrees(asSpot(a), rest) != null);
      read[i].towns = read[i].towns.filter(t => agrees(t, rest) != null);
    }
    for (let i = 0; i < read.length; i++) {
      const got = choose(read[i], read.slice(i + 1));
      if (got !== undefined) return got;
    }
    return null;
  }
  return {
    size: total,
    find(written) {
      if (!written) return null;
      if (!cache.has(written)) cache.set(written, read(written));
      return cache.get(written);
    },
  };
}

if (typeof module !== 'undefined') module.exports = { openTowns };
