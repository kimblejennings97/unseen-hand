// Real-world-ish baseline data (approx. 2025/26). GDP in $B nominal, pop in millions,
// military active personnel in thousands, mil spend in $B.
// Resource production scores 0-100: oil, gas, food, metals, rare (critical minerals), tech, goods (manufacturing)

export type Gov = 'democracy' | 'hybrid' | 'autocracy' | 'monarchy' | 'communist' | 'theocracy';
export type Archetype = 'superpower' | 'great' | 'regional' | 'developing' | 'petro' | 'richsmall' | 'embattled';
export type Region = 'namerica' | 'samerica' | 'europe' | 'eeurope' | 'mideast' | 'africa' | 'sasia' | 'easia' | 'seasia' | 'oceania' | 'casia';

export interface NationSeed {
  code: string; iso2: string; iso: string; name: string; gov: Gov; region: Region; arch: Archetype;
  pop: number; gdp: number; growth: number; milK: number; milB: number; nukes: number; debtPct: number;
  cap: [number, number]; res: [number, number, number, number, number, number, number];
  blocs: string[]; corruption: number; color?: string; names: string; adj?: string;
}

// prettier-ignore
export const NATIONS: NationSeed[] = [
  { code:'USA', iso2:'us', iso:'840', name:'United States', gov:'democracy', region:'namerica', arch:'superpower', pop:340, gdp:30500, growth:2.0, milK:1330, milB:900, nukes:5044, debtPct:122, cap:[-77.04,38.9], res:[100,100,95,45,25,95,70], blocs:['NATO','G7','QUAD','AUKUS','FIVEEYES'], corruption:25, color:'#3d7bdc', names:'anglo', adj:'American' },
  { code:'CHN', iso2:'cn', iso:'156', name:'China', gov:'communist', region:'easia', arch:'superpower', pop:1409, gdp:19200, growth:4.5, milK:2035, milB:300, nukes:600, debtPct:90, cap:[116.4,39.9], res:[35,30,100,90,100,85,100], blocs:['BRICS','SCO'], corruption:55, color:'#d8413b', names:'chinese', adj:'Chinese' },
  { code:'RUS', iso2:'ru', iso:'643', name:'Russia', gov:'autocracy', region:'eeurope', arch:'great', pop:144, gdp:2080, growth:1.0, milK:1500, milB:140, nukes:5580, debtPct:20, cap:[37.6,55.75], res:[85,95,60,75,30,25,35], blocs:['BRICS','SCO','CSTO'], corruption:75, color:'#7a5bb5', names:'slavic', adj:'Russian' },
  { code:'IND', iso2:'in', iso:'356', name:'India', gov:'democracy', region:'sasia', arch:'great', pop:1450, gdp:4190, growth:6.5, milK:1475, milB:85, nukes:180, debtPct:83, cap:[77.2,28.6], res:[15,15,85,45,20,45,60], blocs:['BRICS','SCO','QUAD'], corruption:60, color:'#f08a24', names:'indian', adj:'Indian' },
  { code:'JPN', iso2:'jp', iso:'392', name:'Japan', gov:'democracy', region:'easia', arch:'great', pop:123, gdp:4200, growth:0.7, milK:247, milB:55, nukes:0, debtPct:235, cap:[139.7,35.7], res:[0,2,25,5,5,80,75], blocs:['G7','QUAD'], corruption:27, color:'#e8e2d8', names:'japanese', adj:'Japanese' },
  { code:'DEU', iso2:'de', iso:'276', name:'Germany', gov:'democracy', region:'europe', arch:'great', pop:84, gdp:4750, growth:0.3, milK:182, milB:88, nukes:0, debtPct:63, cap:[13.4,52.5], res:[2,2,40,15,3,70,85], blocs:['NATO','EU','G7'], corruption:22, color:'#8c8c8c', names:'german', adj:'German' },
  { code:'GBR', iso2:'gb', iso:'826', name:'United Kingdom', gov:'democracy', region:'europe', arch:'great', pop:69, gdp:3840, growth:1.1, milK:145, milB:82, nukes:225, debtPct:101, cap:[-0.12,51.5], res:[20,15,30,10,3,60,45], blocs:['NATO','G7','AUKUS','FIVEEYES'], corruption:29, color:'#c8325a', names:'anglo', adj:'British' },
  { code:'FRA', iso2:'fr', iso:'250', name:'France', gov:'democracy', region:'europe', arch:'great', pop:68, gdp:3200, growth:0.8, milK:200, milB:65, nukes:290, debtPct:113, cap:[2.35,48.85], res:[2,1,60,10,3,55,50], blocs:['NATO','EU','G7'], corruption:29, color:'#3955b8', names:'french', adj:'French' },
  { code:'ITA', iso2:'it', iso:'380', name:'Italy', gov:'democracy', region:'europe', arch:'regional', pop:59, gdp:2420, growth:0.6, milK:165, milB:38, nukes:0, debtPct:137, cap:[12.5,41.9], res:[3,3,40,8,2,40,55], blocs:['NATO','EU','G7'], corruption:42, color:'#4aa55a', names:'italian', adj:'Italian' },
  { code:'BRA', iso2:'br', iso:'076', name:'Brazil', gov:'democracy', region:'samerica', arch:'regional', pop:212, gdp:2130, growth:2.2, milK:370, milB:22, nukes:0, debtPct:88, cap:[-47.9,-15.8], res:[55,15,95,70,25,15,35], blocs:['BRICS','MERCOSUR'], corruption:62, color:'#2fae4f', names:'lusophone', adj:'Brazilian' },
  { code:'CAN', iso2:'ca', iso:'124', name:'Canada', gov:'democracy', region:'namerica', arch:'regional', pop:41, gdp:2230, growth:1.3, milK:68, milB:30, nukes:0, debtPct:107, cap:[-75.7,45.4], res:[70,60,70,60,15,35,35], blocs:['NATO','G7','FIVEEYES'], corruption:25, color:'#d8645c', names:'anglo', adj:'Canadian' },
  { code:'KOR', iso2:'kr', iso:'410', name:'South Korea', gov:'democracy', region:'easia', arch:'regional', pop:52, gdp:1790, growth:1.5, milK:500, milB:48, nukes:0, debtPct:55, cap:[127,37.55], res:[0,0,15,5,3,85,75], blocs:[], corruption:37, color:'#4fa3d9', names:'korean', adj:'Korean' },
  { code:'AUS', iso2:'au', iso:'036', name:'Australia', gov:'democracy', region:'oceania', arch:'regional', pop:27, gdp:1830, growth:1.8, milK:58, milB:34, nukes:0, debtPct:50, cap:[149.1,-35.3], res:[15,55,70,95,40,25,15], blocs:['QUAD','AUKUS','FIVEEYES'], corruption:25, color:'#e0a43a', names:'anglo', adj:'Australian' },
  { code:'MEX', iso2:'mx', iso:'484', name:'Mexico', gov:'democracy', region:'namerica', arch:'regional', pop:131, gdp:1860, growth:1.0, milK:280, milB:16, nukes:0, debtPct:58, cap:[-99.1,19.4], res:[30,15,45,40,5,20,55], blocs:[], corruption:69, color:'#3f9e6e', names:'hispanic', adj:'Mexican' },
  { code:'IDN', iso2:'id', iso:'360', name:'Indonesia', gov:'democracy', region:'seasia', arch:'regional', pop:283, gdp:1430, growth:5.0, milK:400, milB:13, nukes:0, debtPct:40, cap:[106.8,-6.2], res:[20,30,65,60,45,10,40], blocs:['ASEAN','BRICS'], corruption:63, color:'#c94f4f', names:'malay', adj:'Indonesian' },
  { code:'SAU', iso2:'sa', iso:'682', name:'Saudi Arabia', gov:'monarchy', region:'mideast', arch:'petro', pop:34, gdp:1080, growth:3.5, milK:257, milB:80, nukes:0, debtPct:30, cap:[46.7,24.7], res:[95,35,8,15,5,10,15], blocs:['GCC','OPEC'], corruption:47, color:'#1f8a4c', names:'arabic', adj:'Saudi' },
  { code:'TUR', iso2:'tr', iso:'792', name:'Turkey', gov:'hybrid', region:'mideast', arch:'regional', pop:87, gdp:1440, growth:3.0, milK:355, milB:25, nukes:0, debtPct:25, cap:[32.85,39.9], res:[3,2,50,20,5,20,45], blocs:['NATO'], corruption:66, color:'#c23a3a', names:'turkish', adj:'Turkish' },
  { code:'IRN', iso2:'ir', iso:'364', name:'Iran', gov:'theocracy', region:'mideast', arch:'regional', pop:91, gdp:400, growth:1.5, milK:610, milB:10, nukes:0, debtPct:34, cap:[51.4,35.7], res:[50,70,35,25,5,10,25], blocs:['BRICS','SCO','OPEC'], corruption:76, color:'#4c8f5a', names:'persian', adj:'Iranian' },
  { code:'ISR', iso2:'il', iso:'376', name:'Israel', gov:'democracy', region:'mideast', arch:'embattled', pop:10, gdp:580, growth:2.5, milK:170, milB:47, nukes:90, debtPct:68, cap:[35.2,31.8], res:[1,20,10,5,1,75,25], blocs:[], corruption:36, color:'#5a8fe0', names:'hebrew', adj:'Israeli' },
  { code:'UKR', iso2:'ua', iso:'804', name:'Ukraine', gov:'democracy', region:'eeurope', arch:'embattled', pop:37, gdp:190, growth:2.5, milK:900, milB:65, nukes:0, debtPct:95, cap:[30.5,50.45], res:[3,15,70,35,15,15,15], blocs:[], corruption:65, color:'#f2c94c', names:'slavic', adj:'Ukrainian' },
  { code:'POL', iso2:'pl', iso:'616', name:'Poland', gov:'democracy', region:'eeurope', arch:'regional', pop:37, gdp:980, growth:3.2, milK:200, milB:38, nukes:0, debtPct:57, cap:[21,52.23], res:[2,3,50,25,3,25,45], blocs:['NATO','EU'], corruption:46, color:'#d95a6a', names:'slavic', adj:'Polish' },
  { code:'ESP', iso2:'es', iso:'724', name:'Spain', gov:'democracy', region:'europe', arch:'regional', pop:48, gdp:1800, growth:2.5, milK:120, milB:24, nukes:0, debtPct:102, cap:[-3.7,40.4], res:[1,1,55,15,2,30,40], blocs:['NATO','EU'], corruption:44, color:'#e3b23c', names:'hispanic', adj:'Spanish' },
  { code:'NLD', iso2:'nl', iso:'528', name:'Netherlands', gov:'democracy', region:'europe', arch:'richsmall', pop:18, gdp:1270, growth:1.4, milK:34, milB:24, nukes:0, debtPct:45, cap:[4.9,52.37], res:[3,15,40,5,1,70,35], blocs:['NATO','EU'], corruption:21, color:'#ef8a3a', names:'german', adj:'Dutch' },
  { code:'SWE', iso2:'se', iso:'752', name:'Sweden', gov:'democracy', region:'europe', arch:'richsmall', pop:10.5, gdp:620, growth:1.8, milK:25, milB:13, nukes:0, debtPct:33, cap:[18.07,59.33], res:[0,0,25,40,10,45,35], blocs:['NATO','EU'], corruption:20, color:'#4d8fd1', names:'nordic', adj:'Swedish' },
  { code:'NOR', iso2:'no', iso:'578', name:'Norway', gov:'democracy', region:'europe', arch:'richsmall', pop:5.5, gdp:500, growth:1.5, milK:25, milB:12, nukes:0, debtPct:42, cap:[10.75,59.91], res:[55,70,15,15,5,25,15], blocs:['NATO'], corruption:16, color:'#b5485a', names:'nordic', adj:'Norwegian' },
  { code:'FIN', iso2:'fi', iso:'246', name:'Finland', gov:'democracy', region:'europe', arch:'richsmall', pop:5.6, gdp:300, growth:1.0, milK:24, milB:7, nukes:0, debtPct:82, cap:[24.94,60.17], res:[0,0,15,25,10,35,20], blocs:['NATO','EU'], corruption:12, color:'#6fb3e0', names:'nordic', adj:'Finnish' },
  { code:'DNK', iso2:'dk', iso:'208', name:'Denmark', gov:'democracy', region:'europe', arch:'richsmall', pop:6, gdp:430, growth:2.5, milK:15, milB:8, nukes:0, debtPct:30, cap:[12.57,55.68], res:[5,5,40,2,2,35,25], blocs:['NATO','EU'], corruption:10, color:'#c84b4b', names:'nordic', adj:'Danish' },
  { code:'CHE', iso2:'ch', iso:'756', name:'Switzerland', gov:'democracy', region:'europe', arch:'richsmall', pop:9, gdp:950, growth:1.3, milK:20, milB:6, nukes:0, debtPct:37, cap:[7.45,46.95], res:[0,0,15,5,2,55,40], blocs:[], corruption:18, color:'#e05555', names:'german', adj:'Swiss' },
  { code:'GRC', iso2:'gr', iso:'300', name:'Greece', gov:'democracy', region:'europe', arch:'developing', pop:10.4, gdp:260, growth:2.0, milK:140, milB:8, nukes:0, debtPct:155, cap:[23.73,37.98], res:[0,0,30,10,2,10,10], blocs:['NATO','EU'], corruption:51, color:'#5d9bd5', names:'greek', adj:'Greek' },
  { code:'ROU', iso2:'ro', iso:'642', name:'Romania', gov:'democracy', region:'eeurope', arch:'developing', pop:19, gdp:400, growth:1.5, milK:70, milB:9, nukes:0, debtPct:55, cap:[26.1,44.43], res:[5,15,45,10,2,15,25], blocs:['NATO','EU'], corruption:54, color:'#d6b43c', names:'latin', adj:'Romanian' },
  { code:'HUN', iso2:'hu', iso:'348', name:'Hungary', gov:'hybrid', region:'eeurope', arch:'developing', pop:9.6, gdp:230, growth:1.0, milK:30, milB:4.5, nukes:0, debtPct:74, cap:[19.04,47.5], res:[1,1,35,5,1,15,30], blocs:['NATO','EU'], corruption:59, color:'#5e9e57', names:'magyar', adj:'Hungarian' },
  { code:'SRB', iso2:'rs', iso:'688', name:'Serbia', gov:'hybrid', region:'eeurope', arch:'developing', pop:6.6, gdp:90, growth:3.5, milK:25, milB:2, nukes:0, debtPct:50, cap:[20.46,44.8], res:[1,1,35,15,5,5,15], blocs:[], corruption:64, color:'#9c4a5f', names:'slavic', adj:'Serbian' },
  { code:'BLR', iso2:'by', iso:'112', name:'Belarus', gov:'autocracy', region:'eeurope', arch:'developing', pop:9.2, gdp:75, growth:2.0, milK:48, milB:1.5, nukes:0, debtPct:40, cap:[27.56,53.9], res:[2,0,35,10,3,10,20], blocs:['CSTO','SCO'], corruption:63, color:'#9a7cc2', names:'slavic', adj:'Belarusian' },
  { code:'EGY', iso2:'eg', iso:'818', name:'Egypt', gov:'autocracy', region:'africa', arch:'regional', pop:116, gdp:350, growth:4.0, milK:440, milB:5, nukes:0, debtPct:90, cap:[31.24,30.04], res:[15,25,30,10,3,5,20], blocs:['BRICS','AU'], corruption:70, color:'#c9a34a', names:'arabic', adj:'Egyptian' },
  { code:'NGA', iso2:'ng', iso:'566', name:'Nigeria', gov:'democracy', region:'africa', arch:'regional', pop:232, gdp:250, growth:3.2, milK:143, milB:3, nukes:0, debtPct:50, cap:[7.49,9.06], res:[40,25,40,10,5,5,10], blocs:['AU','OPEC'], corruption:74, color:'#3aa463', names:'westafrican', adj:'Nigerian' },
  { code:'ZAF', iso2:'za', iso:'710', name:'South Africa', gov:'democracy', region:'africa', arch:'regional', pop:64, gdp:410, growth:1.2, milK:74, milB:3, nukes:0, debtPct:75, cap:[28.19,-25.75], res:[1,1,35,75,30,10,20], blocs:['BRICS','AU'], corruption:59, color:'#e0a24a', names:'southafrican', adj:'South African' },
  { code:'ETH', iso2:'et', iso:'231', name:'Ethiopia', gov:'hybrid', region:'africa', arch:'developing', pop:132, gdp:120, growth:6.5, milK:160, milB:1, nukes:0, debtPct:40, cap:[38.74,9.03], res:[0,0,35,5,5,2,8], blocs:['BRICS','AU'], corruption:63, color:'#7cbf4a', names:'eastafrican', adj:'Ethiopian' },
  { code:'KEN', iso2:'ke', iso:'404', name:'Kenya', gov:'democracy', region:'africa', arch:'developing', pop:56, gdp:130, growth:5.0, milK:24, milB:1.2, nukes:0, debtPct:70, cap:[36.82,-1.29], res:[0,0,30,5,5,5,8], blocs:['AU'], corruption:69, color:'#a3423a', names:'eastafrican', adj:'Kenyan' },
  { code:'DZA', iso2:'dz', iso:'012', name:'Algeria', gov:'autocracy', region:'africa', arch:'petro', pop:47, gdp:270, growth:3.5, milK:140, milB:22, nukes:0, debtPct:50, cap:[3.06,36.75], res:[30,45,15,10,5,3,10], blocs:['AU','OPEC'], corruption:66, color:'#4f9a6a', names:'arabic', adj:'Algerian' },
  { code:'MAR', iso2:'ma', iso:'504', name:'Morocco', gov:'monarchy', region:'africa', arch:'developing', pop:38, gdp:160, growth:3.5, milK:195, milB:6, nukes:0, debtPct:70, cap:[-6.84,34.02], res:[0,0,30,40,5,5,15], blocs:['AU'], corruption:62, color:'#b9473f', names:'arabic', adj:'Moroccan' },
  { code:'COD', iso2:'cd', iso:'180', name:'DR Congo', gov:'hybrid', region:'africa', arch:'embattled', pop:109, gdp:70, growth:5.0, milK:135, milB:1, nukes:0, debtPct:15, cap:[15.3,-4.32], res:[2,1,25,60,80,1,2], blocs:['AU'], corruption:80, color:'#4a90b5', names:'centralafrican', adj:'Congolese' },
  { code:'ARG', iso2:'ar', iso:'032', name:'Argentina', gov:'democracy', region:'samerica', arch:'developing', pop:46, gdp:680, growth:4.5, milK:72, milB:4, nukes:0, debtPct:85, cap:[-58.38,-34.6], res:[20,25,80,30,30,10,20], blocs:['MERCOSUR'], corruption:63, color:'#74b3e8', names:'hispanic', adj:'Argentine' },
  { code:'COL', iso2:'co', iso:'170', name:'Colombia', gov:'democracy', region:'samerica', arch:'developing', pop:53, gdp:420, growth:2.5, milK:290, milB:11, nukes:0, debtPct:60, cap:[-74.07,4.71], res:[25,10,40,25,5,5,15], blocs:[], corruption:61, color:'#e6c63a', names:'hispanic', adj:'Colombian' },
  { code:'VEN', iso2:'ve', iso:'862', name:'Venezuela', gov:'autocracy', region:'samerica', arch:'petro', pop:28, gdp:100, growth:2.0, milK:125, milB:1, nukes:0, debtPct:150, cap:[-66.9,10.5], res:[30,20,15,15,5,2,5], blocs:['OPEC'], corruption:87, color:'#b84a6a', names:'hispanic', adj:'Venezuelan' },
  { code:'CHL', iso2:'cl', iso:'152', name:'Chile', gov:'democracy', region:'samerica', arch:'developing', pop:20, gdp:340, growth:2.4, milK:70, milB:6, nukes:0, debtPct:42, cap:[-70.66,-33.45], res:[0,0,35,85,45,5,10], blocs:[], corruption:34, color:'#d6564a', names:'hispanic', adj:'Chilean' },
  { code:'PER', iso2:'pe', iso:'604', name:'Peru', gov:'democracy', region:'samerica', arch:'developing', pop:34, gdp:300, growth:3.0, milK:81, milB:3, nukes:0, debtPct:33, cap:[-77.04,-12.05], res:[3,10,30,65,15,3,10], blocs:[], corruption:69, color:'#c0574d', names:'hispanic', adj:'Peruvian' },
  { code:'CUB', iso2:'cu', iso:'192', name:'Cuba', gov:'communist', region:'namerica', arch:'embattled', pop:11, gdp:100, growth:-1.0, milK:50, milB:1, nukes:0, debtPct:120, cap:[-82.37,23.11], res:[1,1,15,15,5,2,3], blocs:[], corruption:58, color:'#b8323f', names:'hispanic', adj:'Cuban' },
  { code:'PAK', iso2:'pk', iso:'586', name:'Pakistan', gov:'hybrid', region:'sasia', arch:'regional', pop:251, gdp:380, growth:3.0, milK:650, milB:10, nukes:170, debtPct:70, cap:[73.05,33.68], res:[2,15,50,10,5,8,25], blocs:['SCO'], corruption:73, color:'#2f7a4a', names:'urdu', adj:'Pakistani' },
  { code:'BGD', iso2:'bd', iso:'050', name:'Bangladesh', gov:'hybrid', region:'sasia', arch:'developing', pop:173, gdp:470, growth:5.5, milK:163, milB:4, nukes:0, debtPct:40, cap:[90.41,23.81], res:[0,10,45,2,1,5,40], blocs:[], corruption:77, color:'#2e9a6a', names:'bengali', adj:'Bangladeshi' },
  { code:'AFG', iso2:'af', iso:'004', name:'Afghanistan', gov:'theocracy', region:'casia', arch:'embattled', pop:42, gdp:17, growth:2.0, milK:150, milB:1, nukes:0, debtPct:5, cap:[69.2,34.55], res:[0,1,15,15,20,1,2], blocs:[], corruption:83, color:'#7a6a4a', names:'persian', adj:'Afghan' },
  { code:'KAZ', iso2:'kz', iso:'398', name:'Kazakhstan', gov:'autocracy', region:'casia', arch:'petro', pop:20, gdp:290, growth:4.5, milK:39, milB:2, nukes:0, debtPct:23, cap:[71.43,51.13], res:[35,15,35,60,30,5,10], blocs:['CSTO','SCO'], corruption:61, color:'#3fb4c9', names:'turkic', adj:'Kazakh' },
  { code:'VNM', iso2:'vn', iso:'704', name:'Vietnam', gov:'communist', region:'seasia', arch:'developing', pop:101, gdp:490, growth:6.5, milK:450, milB:8, nukes:0, debtPct:37, cap:[105.85,21.03], res:[8,5,55,15,25,30,60], blocs:['ASEAN'], corruption:60, color:'#d9483a', names:'vietnamese', adj:'Vietnamese' },
  { code:'THA', iso2:'th', iso:'764', name:'Thailand', gov:'hybrid', region:'seasia', arch:'developing', pop:72, gdp:550, growth:2.5, milK:360, milB:6, nukes:0, debtPct:63, cap:[100.5,13.75], res:[5,10,55,10,5,30,45], blocs:['ASEAN'], corruption:65, color:'#5a6fd1', names:'thai', adj:'Thai' },
  { code:'PHL', iso2:'ph', iso:'608', name:'Philippines', gov:'democracy', region:'seasia', arch:'developing', pop:116, gdp:490, growth:5.8, milK:145, milB:6, nukes:0, debtPct:60, cap:[120.98,14.6], res:[1,2,40,30,10,25,25], blocs:['ASEAN'], corruption:66, color:'#4a7fd6', names:'filipino', adj:'Filipino' },
  { code:'MYS', iso2:'my', iso:'458', name:'Malaysia', gov:'democracy', region:'seasia', arch:'developing', pop:35, gdp:470, growth:4.5, milK:113, milB:4, nukes:0, debtPct:68, cap:[101.69,3.14], res:[15,25,35,15,15,45,35], blocs:['ASEAN'], corruption:50, color:'#3b5fa8', names:'malay', adj:'Malaysian' },
  { code:'SGP', iso2:'sg', iso:'702', name:'Singapore', gov:'hybrid', region:'seasia', arch:'richsmall', pop:6, gdp:560, growth:2.5, milK:51, milB:14, nukes:0, debtPct:60, cap:[103.82,1.35], res:[0,0,1,0,0,55,35], blocs:['ASEAN'], corruption:17, color:'#e04a5a', names:'chinese', adj:'Singaporean' },
  { code:'MMR', iso2:'mm', iso:'104', name:'Myanmar', gov:'autocracy', region:'seasia', arch:'embattled', pop:54, gdp:65, growth:-1.0, milK:300, milB:3, nukes:0, debtPct:60, cap:[96.13,19.75], res:[3,15,35,20,40,2,8], blocs:['ASEAN'], corruption:80, color:'#a3a34a', names:'burmese', adj:'Burmese' },
  { code:'TWN', iso2:'tw', iso:'158', name:'Taiwan', gov:'democracy', region:'easia', arch:'embattled', pop:23, gdp:800, growth:4.0, milK:170, milB:19, nukes:0, debtPct:28, cap:[121.56,25.04], res:[0,0,10,2,1,100,50], blocs:[], corruption:33, color:'#3ec1a0', names:'chinese', adj:'Taiwanese' },
  { code:'PRK', iso2:'kp', iso:'408', name:'North Korea', gov:'communist', region:'easia', arch:'embattled', pop:26, gdp:25, growth:1.0, milK:1280, milB:4, nukes:50, debtPct:0, cap:[125.75,39.03], res:[0,0,10,20,10,2,5], blocs:[], corruption:83, color:'#8f2a2a', names:'korean', adj:'North Korean' },
  { code:'ARE', iso2:'ae', iso:'784', name:'United Arab Emirates', gov:'monarchy', region:'mideast', arch:'petro', pop:10, gdp:550, growth:4.5, milK:63, milB:23, nukes:0, debtPct:30, cap:[54.37,24.45], res:[55,25,5,10,2,20,20], blocs:['GCC','OPEC','BRICS'], corruption:32, color:'#2a9a7a', names:'arabic', adj:'Emirati' },
  { code:'QAT', iso2:'qa', iso:'634', name:'Qatar', gov:'monarchy', region:'mideast', arch:'petro', pop:3, gdp:220, growth:2.5, milK:16, milB:15, nukes:0, debtPct:40, cap:[51.53,25.29], res:[30,60,2,2,1,10,5], blocs:['GCC'], corruption:41, color:'#8a2a4a', names:'arabic', adj:'Qatari' },
  { code:'IRQ', iso2:'iq', iso:'368', name:'Iraq', gov:'hybrid', region:'mideast', arch:'petro', pop:46, gdp:270, growth:3.0, milK:190, milB:8, nukes:0, debtPct:50, cap:[44.36,33.31], res:[70,10,15,5,2,2,5], blocs:['OPEC'], corruption:77, color:'#a6744a', names:'arabic', adj:'Iraqi' },
  { code:'SYR', iso2:'sy', iso:'760', name:'Syria', gov:'autocracy', region:'mideast', arch:'embattled', pop:24, gdp:20, growth:1.0, milK:170, milB:2, nukes:0, debtPct:100, cap:[36.29,33.51], res:[3,3,15,3,1,1,3], blocs:[], corruption:87, color:'#7f8f5a', names:'arabic', adj:'Syrian' },
  { code:'NZL', iso2:'nz', iso:'554', name:'New Zealand', gov:'democracy', region:'oceania', arch:'richsmall', pop:5.3, gdp:260, growth:1.2, milK:9, milB:3, nukes:0, debtPct:45, cap:[174.78,-41.29], res:[2,5,55,8,2,15,8], blocs:['FIVEEYES'], corruption:15, color:'#4a4a4a', names:'anglo', adj:'New Zealand' },
];

// Map features that belong to a nation but are separate shapes in the atlas.
export const DEPENDENCIES: Record<string, string> = {
  'Puerto Rico': 'USA', 'Guam': 'USA', 'U.S. Virgin Is.': 'USA', 'N. Mariana Is.': 'USA', 'American Samoa': 'USA',
  'Greenland': 'DNK', 'Faeroe Is.': 'DNK',
  'St. Pierre and Miquelon': 'FRA', 'Wallis and Futuna Is.': 'FRA', 'St-Martin': 'FRA', 'St-Barthélemy': 'FRA', 'Fr. Polynesia': 'FRA', 'New Caledonia': 'FRA', 'Fr. S. Antarctic Lands': 'FRA',
  'Falkland Is.': 'GBR', 'Bermuda': 'GBR', 'Cayman Is.': 'GBR', 'British Virgin Is.': 'GBR', 'Turks and Caicos Is.': 'GBR', 'Montserrat': 'GBR', 'Anguilla': 'GBR', 'Saint Helena': 'GBR', 'Pitcairn Is.': 'GBR', 'S. Geo. and the Is.': 'GBR', 'Br. Indian Ocean Ter.': 'GBR', 'Jersey': 'GBR', 'Guernsey': 'GBR', 'Isle of Man': 'GBR',
  'Aruba': 'NLD', 'Curaçao': 'NLD', 'Sint Maarten': 'NLD',
  'Macao': 'CHN', 'Hong Kong': 'CHN', 'Åland': 'FIN',
  'Norfolk Island': 'AUS', 'Heard I. and McDonald Is.': 'AUS', 'Indian Ocean Ter.': 'AUS', 'Ashmore and Cartier Is.': 'AUS',
  'Cook Is.': 'NZL', 'Niue': 'NZL', 'Siachen Glacier': 'IND',
};

export const BLOCS: Record<string, { name: string; defense: boolean; desc: string; color: string }> = {
  NATO: { name: 'NATO', defense: true, desc: 'North Atlantic collective defense. An attack on one is an attack on all.', color: '#4f7fe0' },
  EU: { name: 'European Union', defense: false, desc: 'Single market & political union. Members trade freely.', color: '#f2d24c' },
  G7: { name: 'G7', defense: false, desc: 'Club of the largest liberal economies.', color: '#9fb4d8' },
  BRICS: { name: 'BRICS+', defense: false, desc: 'Emerging-economy bloc pushing a multipolar order.', color: '#e0703a' },
  SCO: { name: 'Shanghai Cooperation Org.', defense: false, desc: 'Eurasian security & economic forum.', color: '#c4483a' },
  CSTO: { name: 'CSTO', defense: true, desc: 'Russia-led collective security treaty.', color: '#8a5bc2' },
  GCC: { name: 'Gulf Cooperation Council', defense: false, desc: 'Gulf monarchies coordinating security and oil.', color: '#2aa07a' },
  OPEC: { name: 'OPEC+', defense: false, desc: 'Oil cartel. Members coordinate output and prices.', color: '#3a3a3a' },
  ASEAN: { name: 'ASEAN', defense: false, desc: 'Southeast Asian economic community.', color: '#4ab0c9' },
  AU: { name: 'African Union', defense: false, desc: 'Continental union of African states.', color: '#3aa463' },
  MERCOSUR: { name: 'Mercosur', defense: false, desc: 'South American common market.', color: '#2fae9f' },
  QUAD: { name: 'The Quad', defense: false, desc: 'Indo-Pacific security dialogue.', color: '#5a8fd0' },
  AUKUS: { name: 'AUKUS', defense: false, desc: 'Trilateral defense-tech pact.', color: '#3c5ea8' },
  FIVEEYES: { name: 'Five Eyes', defense: false, desc: 'Intelligence-sharing alliance. Shared intel boosts spy ops.', color: '#5a6a8a' },
};

// Starting bilateral defense commitments (beyond blocs)
export const PACTS: [string, string][] = [
  ['USA', 'JPN'], ['USA', 'KOR'], ['USA', 'PHL'], ['USA', 'AUS'], ['USA', 'TWN'], ['USA', 'ISR'],
  ['CHN', 'PRK'], ['RUS', 'PRK'], ['RUS', 'BLR'], ['SAU', 'ARE'], ['AUS', 'NZL'], ['GBR', 'UKR'],
];

// Explicit starting relations (-100..100). Others are derived from blocs/regions/government.
export const RELATIONS: [string, string, number][] = [
  ['USA', 'CHN', -35], ['USA', 'RUS', -60], ['USA', 'IRN', -85], ['USA', 'PRK', -90], ['USA', 'CUB', -55], ['USA', 'VEN', -60], ['USA', 'ISR', 80], ['USA', 'GBR', 85], ['USA', 'CAN', 55], ['USA', 'MEX', 35], ['USA', 'JPN', 80], ['USA', 'KOR', 75], ['USA', 'TWN', 65], ['USA', 'UKR', 50], ['USA', 'SAU', 40], ['USA', 'IND', 45], ['USA', 'BRA', 20], ['USA', 'SYR', -30], ['USA', 'AFG', -60], ['USA', 'ZAF', -5], ['USA', 'COL', 30], ['USA', 'PHL', 65], ['USA', 'AUS', 85], ['USA', 'PAK', 5], ['USA', 'BLR', -50], ['USA', 'DNK', 30],
  ['CHN', 'RUS', 70], ['CHN', 'PRK', 55], ['CHN', 'TWN', -80], ['CHN', 'JPN', -40], ['CHN', 'IND', -25], ['CHN', 'PAK', 75], ['CHN', 'IRN', 45], ['CHN', 'KOR', -5], ['CHN', 'PHL', -50], ['CHN', 'VNM', -10], ['CHN', 'AUS', -15], ['CHN', 'BRA', 40], ['CHN', 'ZAF', 45], ['CHN', 'SAU', 35], ['CHN', 'KAZ', 40], ['CHN', 'MMR', 40], ['CHN', 'COD', 30], ['CHN', 'ETH', 40], ['CHN', 'VEN', 40], ['CHN', 'CUB', 40], ['CHN', 'GBR', -10], ['CHN', 'DEU', 15], ['CHN', 'FRA', 10],
  ['RUS', 'UKR', -100], ['RUS', 'BLR', 85], ['RUS', 'IRN', 55], ['RUS', 'PRK', 65], ['RUS', 'POL', -80], ['RUS', 'GBR', -75], ['RUS', 'FIN', -60], ['RUS', 'SWE', -55], ['RUS', 'DEU', -55], ['RUS', 'FRA', -55], ['RUS', 'IND', 50], ['RUS', 'KAZ', 50], ['RUS', 'SRB', 55], ['RUS', 'HUN', 20], ['RUS', 'TUR', 15], ['RUS', 'SYR', -10], ['RUS', 'VEN', 50], ['RUS', 'CUB', 50], ['RUS', 'JPN', -45], ['RUS', 'CAN', -60], ['RUS', 'NOR', -45], ['RUS', 'DNK', -50], ['RUS', 'ROU', -55], ['RUS', 'ITA', -40], ['RUS', 'ESP', -40], ['RUS', 'NLD', -55], ['RUS', 'AUS', -45], ['RUS', 'EGY', 30], ['RUS', 'DZA', 45], ['RUS', 'ETH', 30], ['RUS', 'ZAF', 30], ['RUS', 'BRA', 20],
  ['UKR', 'POL', 55], ['UKR', 'BLR', -70], ['UKR', 'HUN', -15], ['UKR', 'GBR', 75], ['UKR', 'DEU', 55], ['UKR', 'FRA', 55], ['UKR', 'CAN', 65], ['UKR', 'FIN', 60], ['UKR', 'SWE', 60], ['UKR', 'TUR', 20],
  ['ISR', 'IRN', -95], ['ISR', 'SYR', -55], ['ISR', 'EGY', 15], ['ISR', 'SAU', -5], ['ISR', 'ARE', 25], ['ISR', 'TUR', -45], ['ISR', 'IRQ', -60], ['ISR', 'DZA', -60], ['ISR', 'MAR', 20], ['ISR', 'ZAF', -40], ['ISR', 'DEU', 50], ['ISR', 'IND', 50], ['ISR', 'QAT', -20], ['ISR', 'GBR', 30], ['ISR', 'FRA', 10], ['ISR', 'ESP', -25],
  ['IRN', 'SAU', -25], ['IRN', 'IRQ', 50], ['IRN', 'ARE', -10], ['IRN', 'GBR', -55], ['IRN', 'SYR', -30], ['IRN', 'PAK', 5], ['IRN', 'AFG', -10], ['IRN', 'VEN', 50], ['IRN', 'TUR', 0],
  ['IND', 'PAK', -75], ['IND', 'BGD', 10], ['IND', 'JPN', 55], ['IND', 'AFG', 0], ['IND', 'FRA', 50],
  ['PAK', 'AFG', -35], ['PAK', 'SAU', 55], ['PAK', 'TUR', 50],
  ['KOR', 'PRK', -85], ['KOR', 'JPN', 30], ['JPN', 'PRK', -80], ['JPN', 'TWN', 55], ['JPN', 'AUS', 70], ['JPN', 'PHL', 55],
  ['SAU', 'QAT', 10], ['SAU', 'ARE', 55], ['SAU', 'EGY', 55], ['SAU', 'TUR', 15], ['ARE', 'QAT', 5], ['TUR', 'GRC', -25], ['TUR', 'SYR', 40], ['TUR', 'QAT', 60], ['TUR', 'EGY', 10], ['TUR', 'AZE', 0],
  ['DZA', 'MAR', -55], ['EGY', 'ETH', -45], ['ETH', 'KEN', 25], ['COD', 'ZAF', 15],
  ['VEN', 'COL', -20], ['VEN', 'CUB', 80], ['ARG', 'GBR', -25], ['ARG', 'BRA', 40], ['BRA', 'VEN', -10], ['CHL', 'PER', 20],
  ['SRB', 'HUN', 50], ['HUN', 'POL', 20], ['GRC', 'CYP', 50],
  ['VNM', 'PHL', 15], ['THA', 'MMR', 0], ['MYS', 'SGP', 40], ['IDN', 'AUS', 25],
  ['MMR', 'BGD', -30], ['AFG', 'CHN', 10], ['KAZ', 'UKR', 0],
];

// Who sanctions whom at start
export const SANCTIONS: [string, string[]][] = [
  ['RUS', ['USA', 'GBR', 'CAN', 'DEU', 'FRA', 'ITA', 'ESP', 'NLD', 'POL', 'SWE', 'FIN', 'DNK', 'NOR', 'JPN', 'KOR', 'AUS', 'NZL', 'CHE', 'ROU', 'GRC', 'UKR', 'TWN', 'SGP']],
  ['IRN', ['USA', 'GBR', 'CAN', 'DEU', 'FRA', 'ITA', 'ISR', 'AUS']],
  ['PRK', ['USA', 'JPN', 'KOR', 'GBR', 'DEU', 'FRA', 'AUS', 'CAN']],
  ['BLR', ['USA', 'GBR', 'CAN', 'POL', 'DEU', 'FRA', 'UKR']],
  ['VEN', ['USA', 'CAN']],
  ['CUB', ['USA']],
  ['SYR', ['USA']],
  ['AFG', ['USA']],
  ['MMR', ['USA', 'GBR']],
];

export const START_WARS = [
  { a: 'RUS', d: 'UKR', control: 18, name: 'Russo-Ukrainian War' },
];
