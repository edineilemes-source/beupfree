import type {SportFilterLabel} from "./sports-taxonomy";
export type ReviewedModelV3={brand:string;family:string;generation:string;canonicalName:string;aliases:readonly string[];sports:readonly SportFilterLabel[];source:string;verifiedOn:string};
const checked="2026-12-02";
const running=["Corrida e Caminhada"] as const;
// Exact model-level manufacturer evidence, not SKU identity or authorization to publish.
export const REVIEWED_MODELS_V3:readonly ReviewedModelV3[]=[
 // Batch: manufacturer-confirmed exact expressions; not evidence of current store presence.
 {"brand":"Nike","family":"Downshifter","generation":"13","canonicalName":"Nike Downshifter 13","aliases":["Downshifter 13"],"sports":["Corrida e Caminhada"],"source":"https://www.nike.com.br/tenis-nike-downshifter-13-masculino-027915.html","verifiedOn":"2026-12-21"},
 {"brand":"Nike","family":"Revolution","generation":"7","canonicalName":"Nike Revolution 7","aliases":["Revolution 7"],"sports":["Corrida e Caminhada"],"source":"https://www.nike.com/t/revolution-7-mens-road-running-shoes-72BvdH","verifiedOn":"2026-12-21"},
 {"brand":"Nike","family":"Pegasus","generation":"41","canonicalName":"Nike Pegasus 41","aliases":["Pegasus 41"],"sports":["Corrida e Caminhada"],"source":"https://about.nike.com/en/newsroom/releases/nike-pegasus-41-official-images","verifiedOn":"2026-12-21"},
 {"brand":"Nike","family":"Precision","generation":"7","canonicalName":"Nike Precision 7","aliases":["Precision 7"],"sports":["Basquete"],"source":"https://www.nike.com/t/precision-7-mens-basketball-shoes-IKdj8qoO","verifiedOn":"2026-12-21"},
 {"brand":"Nike","family":"Giannis Immortality","generation":"4","canonicalName":"Nike Giannis Immortality 4","aliases":["Giannis Immortality 4"],"sports":["Basquete"],"source":"https://www.nike.com/t/giannis-immortality-4-big-kids-basketball-shoes-oxI1QKUr/IH7664-003","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Nimbus","generation":"27","canonicalName":"Asics Gel Nimbus 27","aliases":["Gel Nimbus 27"],"sports":["Corrida e Caminhada"],"source":"https://outlet.asics.com/pt/en-pt/gel-nimbus-27/p/1011B958-002.html","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Kayano","generation":"31","canonicalName":"Asics Gel Kayano 31","aliases":["Gel Kayano 31"],"sports":["Corrida e Caminhada"],"source":"https://outlet.asics.com/pt/pt-pt/gel-kayano-31/p/1011B867-002.html","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Excite","generation":"10","canonicalName":"Asics Gel Excite 10","aliases":["Gel Excite 10"],"sports":["Corrida e Caminhada"],"source":"https://outlet.asics.com/gb/en-gb/gel-excite-10/p/1011B600-010.html","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Cumulus","generation":"26","canonicalName":"Asics Gel Cumulus 26","aliases":["Gel Cumulus 26"],"sports":["Corrida e Caminhada"],"source":"https://www.asics.com/on/demandware.static/-/Sites-asics-us-Library/default/TEAM_AW24.pdf#page=176","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Dedicate","generation":"8","canonicalName":"Asics Gel Dedicate 8","aliases":["Gel Dedicate 8"],"sports":["Tennis"],"source":"https://www.asics.com/us/en-us/gel-dedicate-8/p/ANA_1041A408-103.html","verifiedOn":"2026-12-21"},
 {"brand":"Asics","family":"Gel Rocket","generation":"11","canonicalName":"Asics Gel Rocket 11","aliases":["Gel Rocket 11"],"sports":["Vôlei","Handebol"],"source":"https://www.asics.com/us/en-us/gel-rocket-11/p/ANA_1071A091-100.html","verifiedOn":"2026-12-21"},
 {"brand":"Adidas","family":"Galaxy","generation":"7","canonicalName":"Adidas Galaxy 7","aliases":["Galaxy 7"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com.br/tenis-corrida-galaxy-7/ID8757.html","verifiedOn":"2026-12-21"},
 {"brand":"Adidas","family":"Duramo Speed","generation":"2","canonicalName":"Adidas Duramo Speed 2","aliases":["Duramo Speed 2"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com.br/tenis-de-corrida-duramo-speed-2/JQ2200.html","verifiedOn":"2026-12-21"},
 {"brand":"Adidas","family":"Runfalcon","generation":"3","canonicalName":"Adidas Runfalcon 3","aliases":["Runfalcon 3"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com.br/tenis-runfalcon-3/HP7544.html","verifiedOn":"2026-12-21"},
 {"brand":"Adidas","family":"OwnTheGame","generation":"3.0","canonicalName":"Adidas OwnTheGame 3.0","aliases":["OwnTheGame 3.0"],"sports":["Basquete"],"source":"https://www.adidas.com/us/ownthegame-3.0-shoes/JS2173.html","verifiedOn":"2026-12-21"},
 {"brand":"Adidas","family":"Courtflash Speed","generation":"2","canonicalName":"Adidas Courtflash Speed 2","aliases":["Courtflash Speed 2"],"sports":["Tennis"],"source":"https://www.adidas.com/qa/en/courtflash-speed-2-tennis-shoes/KI3612.html","verifiedOn":"2026-12-21"},
 {"brand":"Olympikus","family":"Corre Vento","generation":"2","canonicalName":"Olympikus Corre Vento 2","aliases":["Corre Vento 2"],"sports":["Corrida e Caminhada"],"source":"https://qrcode.olympikus.com.br/qr-corre-vento2","verifiedOn":"2026-12-21"},
 {"brand":"Olympikus","family":"Corre","generation":"3","canonicalName":"Olympikus Corre 3","aliases":["Corre 3"],"sports":["Corrida e Caminhada"],"source":"https://qrcode.olympikus.com.br/qr-corre3","verifiedOn":"2026-12-21"},
 {"brand":"Olympikus","family":"Challenger","generation":"5","canonicalName":"Olympikus Challenger 5","aliases":["Challenger 5"],"sports":["Corrida e Caminhada"],"source":"https://www.qrcode.olympikus.com.br/masculino/calcados/caminhada/872?map=c%2Cc%2Cc%2CproductClusterSearchableIds","verifiedOn":"2026-12-21"},
 {"brand":"Mizuno","family":"Wave Rider","generation":"28","canonicalName":"Mizuno Wave Rider 28","aliases":["Wave Rider 28"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/tenis-de-corrida-masculino-mizuno-wave-rider-28-102235001-1-006/p","verifiedOn":"2026-12-21"},
 {"brand":"Mizuno","family":"Wave Rider","generation":"29","canonicalName":"Mizuno Wave Rider 29","aliases":["Wave Rider 29"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/tenis-de-corrida-mizuno-wave-rider-29-102330001-085/p","verifiedOn":"2026-12-21"},
 {"brand":"Mizuno","family":"Wave Prophecy","generation":"13","canonicalName":"Mizuno Wave Prophecy 13","aliases":["Wave Prophecy 13"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/wave-prophecy-13","verifiedOn":"2026-12-21"},
 {"brand":"Mizuno","family":"Wave Prophecy S","generation":"13","canonicalName":"Mizuno Wave Prophecy 13-S","aliases":["Wave Prophecy 13-S"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/tenis-mizuno-wave-prophecy-13-s-102185001-1-030/p","verifiedOn":"2026-12-21"},
 {"brand":"Mizuno","family":"Wave Momentum Mid","generation":"3","canonicalName":"Mizuno Wave Momentum 3 Mid","aliases":["Wave Momentum 3 Mid"],"sports":["Vôlei"],"source":"https://www.mizuno.com.br/tenis-de-volei-feminino-mizuno-wave-momentum-3-mid-102228002-3-207/p","verifiedOn":"2026-12-21"},
 {"brand":"Puma","family":"Velocity Nitro Fade","generation":"3","canonicalName":"Puma Velocity Nitro 3 Fade","aliases":["Velocity Nitro 3 Fade"],"sports":["Corrida e Caminhada"],"source":"https://us.puma.com/us/en/pd/velocity-nitro-3-fade-mens-running-shoes/310483","verifiedOn":"2026-12-21"},
 {"brand":"Fila","family":"Racer T2 Xtreme","generation":"","canonicalName":"Fila Racer T2 Xtreme","aliases":["Racer T2 Xtreme"],"sports":["Corrida e Caminhada"],"source":"https://www.fila.com.br/tenis-fila-racer-t2-xtreme-feminino-1282902/p","verifiedOn":"2026-12-21"},
 {"brand":"Brooks","family":"Ghost","generation":"16","canonicalName":"Brooks Ghost 16","aliases":["Ghost 16"],"sports":["Corrida e Caminhada"],"source":"https://www.brooksrunning.com/en_us/ghost-16/1104181D432.115.html","verifiedOn":"2026-12-21"},
 {"brand":"Salomon","family":"Speedcross","generation":"6","canonicalName":"Salomon Speedcross 6","aliases":["Speedcross 6"],"sports":["Trilha"],"source":"https://www.salomon.com/en-us/product/speedcross-6-lg9212/L41738000","verifiedOn":"2026-12-21"},
 {brand:"Asics",family:"Novablast TR",generation:"5",canonicalName:"Asics Novablast 5 TR",aliases:["Novablast 5 TR"],sports:["Corrida e Caminhada","Trilha"],source:"https://www.asics.com/ca/en-ca/novablast-5-tr-1012b983-020",verifiedOn:"2026-12-21"},
 {brand:"Adidas",family:"Adizero Takumi Sen",generation:"10",canonicalName:"Adidas Adizero Takumi Sen 10",aliases:["Adizero Takumi Sen 10"],sports:running,source:"https://www.adidas.com.br/tenis-adizero-takumi-sen-10/ID2793.html",verifiedOn:checked},
 {brand:"Olympikus",family:"Corre Grafeno",generation:"3",canonicalName:"Olympikus Corre Grafeno 3",aliases:["Corre Grafeno 3"],sports:running,source:"https://www.olympikus.com.br/tenis-corre-grafeno-3",verifiedOn:checked},
 {brand:"Asics",family:"Metarise",generation:"2",canonicalName:"Asics Metarise 2",aliases:["Metarise 2"],sports:["Vôlei"],source:"https://www.asics.com/us/en-us/metarise-2/p/ANA_1051A089-103.html",verifiedOn:checked},
 {brand:"Asics",family:"Gel Cumulus",generation:"28",canonicalName:"Asics Gel Cumulus 28",aliases:["Gel Cumulus 28"],sports:running,source:"https://www.asics.com/us/en-us/gel-cumulus-28/p/ANA_1011C143-002.html",verifiedOn:checked},
 {brand:"Asics",family:"Gel Excite",generation:"11",canonicalName:"Asics Gel Excite 11",aliases:["Gel Excite 11"],sports:running,source:"https://www.asics.com/us/en-us/gel-excite-11/p/ANA_1011C080-004.html",verifiedOn:checked},
 {brand:"New Balance",family:"Fresh Foam X 1080",generation:"V13",canonicalName:"New Balance Fresh Foam X 1080 V13",aliases:["Fresh Foam X 1080 V13","Freshfoam X 1080 V13","1080 V13"],sports:running,source:"https://www.newbalance.com/pd/fresh-foam-x-1080v13/W1080V13-43098.html",verifiedOn:checked},
 {brand:"New Balance",family:"1080",generation:"V15",canonicalName:"New Balance 1080 V15",aliases:["1080 V15","Infinion 1080 V15"],sports:running,source:"https://www.newbalance.com.br/lancamento-1080v15",verifiedOn:checked},
 {brand:"New Balance",family:"FuelCell SuperComp Elite",generation:"V5",canonicalName:"New Balance FuelCell SuperComp Elite V5",aliases:["Fuelcell Supercomp Elite V5","SC Elite V5"],sports:running,source:"https://www.newbalance.com.br/lancamento-elite-v5",verifiedOn:checked},
 {brand:"New Balance",family:"Fresh Foam X More",generation:"V6",canonicalName:"New Balance Fresh Foam X More V6",aliases:["Fresh Foam X More V6","Freshfoam X More V6","More V6"],sports:running,source:"https://www.newbalance.com/pd/fresh-foam-x-more-v6/MMORV6-50399.html",verifiedOn:checked},
 {brand:"New Balance",family:"FuelCell Rebel",generation:"V5",canonicalName:"New Balance FuelCell Rebel V5",aliases:["Fuelcell Rebel V5"],sports:running,source:"https://www.newbalance.com.br/esportes/corrida",verifiedOn:checked},
 {"brand":"Adidas","family":"Duramo SL","generation":"2","canonicalName":"Adidas Duramo SL 2","aliases":["Duramo SL 2","Duramo SL2"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com.br/tenis-corrida-duramo-sl-2/KI4832.html","verifiedOn":"2026-12-02"},
 {"brand":"Asics","family":"Novablast","generation":"5","canonicalName":"Asics Novablast 5","aliases":["Novablast 5"],"sports":["Corrida e Caminhada"],"source":"https://www.asics.com/us/en-us/product/novablast--5/p/ANA_1011B974-002.html","verifiedOn":"2026-12-02"},
 {"brand":"Reebok","family":"Nano","generation":"X5","canonicalName":"Reebok Nano X5","aliases":["Nano X5"],"sports":["Academia e Fitness"],"source":"https://www.reebok.com/pages/nano-shoes-built-for-how-you-train","verifiedOn":"2026-12-02"},
 {"brand":"Olympikus","family":"Voa","generation":"3","canonicalName":"Olympikus Voa 3","aliases":["Voa 3"],"sports":["Corrida e Caminhada"],"source":"https://www.qrcode.olympikus.com.br/tenis-olympikus-voa-3-masculino-cinza-e-preto-12284/p","verifiedOn":"2026-12-02"},
 {"brand":"Olympikus","family":"Corre Max","generation":"","canonicalName":"Olympikus Corre Max","aliases":["Corre Max"],"sports":["Corrida e Caminhada"],"source":"https://www.olympikus.com.br/tenis-corre-max","verifiedOn":"2026-12-02"},
 {"brand":"Asics","family":"Gel Nimbus","generation":"28","canonicalName":"Asics Gel Nimbus 28","aliases":["Gel Nimbus 28"],"sports":["Corrida e Caminhada"],"source":"https://www.asics.com/us/en-us/gel-nimbus-28/p/ANA_1011C127-020.html","verifiedOn":"2026-12-02"},
 {"brand":"Olympikus","family":"Corre","generation":"4","canonicalName":"Olympikus Corre 4","aliases":["Corre 4"],"sports":["Corrida e Caminhada"],"source":"https://www.olympikus.com.br/corre-4","verifiedOn":"2026-12-02"},
 {"brand":"Fila","family":"Racer Speedzone","generation":"","canonicalName":"Fila Racer Speedzone","aliases":["Racer Speedzone"],"sports":["Corrida e Caminhada"],"source":"https://www.fila.com.br/racer-speedzone","verifiedOn":"2026-12-02"},
 {"brand":"Mizuno","family":"Neo Aura","generation":"","canonicalName":"Mizuno Neo Aura","aliases":["Neo Aura"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/tenis-de-corrida-mizuno-neo-aura-101169169-031/p","verifiedOn":"2026-12-02"},
 {"brand":"Adidas","family":"Ultraboost","generation":"5","canonicalName":"Adidas Ultraboost 5","aliases":["Ultraboost 5"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com.br/tenis-ultraboost-5/JH9066.html","verifiedOn":"2026-12-02"},
 {"brand":"Adidas","family":"Runfalcon","generation":"5","canonicalName":"Adidas Runfalcon 5","aliases":["Runfalcon 5"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com/us/runfalcon-5-running-shoes/JQ6300.html","verifiedOn":"2026-12-02"},
 {"brand":"New Balance","family":"Fresh Foam X 1080","generation":"V14","canonicalName":"New Balance Fresh Foam X 1080 V14","aliases":["Fresh Foam X 1080 V14","Freshfoam X 1080 V14","1080 V14"],"sports":["Corrida e Caminhada"],"source":"https://www.newbalance.com/pd/fresh-foam-x-1080v14/M1080V14-47512-PMG-NA-PR.html","verifiedOn":"2026-12-02"},
 {"brand":"Nike","family":"Defy All Day","generation":"","canonicalName":"Nike Defy All Day","aliases":["Defy All Day"],"sports":["Academia e Fitness"],"source":"https://www.nike.com/pt/t/sapatilhas-de-treino-nike-defy-all-day-para-homem-s1cPct/DJ1196-001","verifiedOn":"2026-12-02"},
 {"brand":"Asics","family":"Versablast","generation":"4","canonicalName":"Asics Versablast 4","aliases":["Versablast 4"],"sports":["Corrida e Caminhada","Academia e Fitness"],"source":"https://www.asics.com/ca/en-ca/versablast-4-1011b984-004","verifiedOn":"2026-12-02"},
 {"brand":"Nike","family":"Precision Low","generation":"8","canonicalName":"Nike Precision 8 Low","aliases":["Precision 8 Low"],"sports":["Basquete"],"source":"https://www.nike.com/t/precision-8-low-mens-basketball-shoes-QaX6zVIf","verifiedOn":"2026-12-03"},
 {"brand":"Asics","family":"Gel Dedicate Clay","generation":"9","canonicalName":"Asics Gel Dedicate 9 Clay","aliases":["Gel Dedicate 9 Clay"],"sports":["Tennis"],"source":"https://www.asics.com/us/en-us/gel-dedicate-9-clay/p/ANA_1041A547-102.html","verifiedOn":"2026-12-03"},
 {"brand":"Asics","family":"Solution Speed FF Clay","generation":"4","canonicalName":"Asics Solution Speed FF 4 Clay","aliases":["Solution Speed FF 4 Clay","Solution Speed FF 4 Clay Court"],"sports":["Tennis"],"source":"https://www.asics.com/gb/en-gb/solution-speed--ff-4-clay/p/1041A533-100.html","verifiedOn":"2026-12-03"},
 {"brand":"Puma","family":"ForeverRun Nitro","generation":"","canonicalName":"Puma ForeverRun Nitro","aliases":["Foreverrun Nitro","Foreverrun Nitro Wns"],"sports":["Corrida e Caminhada"],"source":"https://br.puma.com/pd/tenis-de-corrida-foreverrun-nitrotm-feminino/378469.html","verifiedOn":"2026-12-03"},
 {"brand":"Fila","family":"Racer Carbon","generation":"3","canonicalName":"Fila Racer Carbon 3","aliases":["Racer Carbon 3"],"sports":["Corrida e Caminhada"],"source":"https://www.fila.com.br/lancamento-fila-racer-carbon-3","verifiedOn":"2026-12-03"},
 {"brand":"Nike","family":"Downshifter","generation":"14","canonicalName":"Nike Downshifter 14","aliases":["Downshifter 14"],"sports":["Corrida e Caminhada"],"source":"https://www.nike.com.br/tenis-nike-downshifter-14-masculino-097816.html","verifiedOn":"2026-12-03"},
 {"brand":"Olympikus","family":"Corre","generation":"5","canonicalName":"Olympikus Corre 5","aliases":["Corre 5"],"sports":["Corrida e Caminhada"],"source":"https://www.olympikus.com.br/corre-5","verifiedOn":"2026-12-03"},
 {"brand":"Olympikus","family":"Corre Turbo","generation":"","canonicalName":"Olympikus Corre Turbo","aliases":["Corre Turbo"],"sports":["Corrida e Caminhada"],"source":"https://www.olympikus.com.br/novo_corre_turbo","verifiedOn":"2026-12-03"},
 {"brand":"Olympikus","family":"Corre Supra","generation":"2","canonicalName":"Olympikus Corre Supra 2","aliases":["Corre Supra 2"],"sports":["Corrida e Caminhada"],"source":"https://www.olympikus.com.br/corre_supra_2","verifiedOn":"2026-12-03"},
 {"brand":"Olympikus","family":"Corre Vento","generation":"3","canonicalName":"Olympikus Corre Vento 3","aliases":["Corre Vento 3"],"sports":["Corrida e Caminhada"],"source":"https://www.qrcode.olympikus.com.br/tenis-olympikus-corre-vento-3-43447473-3-030/p","verifiedOn":"2026-12-03"},
 {"brand":"On","family":"Cloudmonster","generation":"2","canonicalName":"On Cloudmonster 2","aliases":["Cloudmonster 2"],"sports":["Corrida e Caminhada"],"source":"https://www.on.com/en-br/products/cloudmonster-2-m-3me1012","verifiedOn":"2026-12-03"},
 {"brand":"On","family":"Cloudsurfer Next","generation":"","canonicalName":"On Cloudsurfer Next","aliases":["Cloudsurfer Next"],"sports":["Corrida e Caminhada"],"source":"https://www.on.com/en-br/products/cloudsurfer-next-3me3002","verifiedOn":"2026-12-03"},
 {"brand":"Nike","family":"Promina","generation":"","canonicalName":"Nike Promina","aliases":["Promina"],"sports":["Corrida e Caminhada"],"source":"https://www.nike.com/t/promina-mens-walking-shoes-Vl7XgXKA","verifiedOn":"2026-12-03"},
 {"brand":"Adidas","family":"Response Runner","generation":"2","canonicalName":"Adidas Response Runner 2","aliases":["Response Runner 2"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com/us/response-runner-2-shoes/KJ1737.html","verifiedOn":"2026-12-03"},
 {"brand":"Asics","family":"Gel Venture","generation":"11","canonicalName":"Asics Gel Venture 11","aliases":["Gel Venture 11"],"sports":["Trilha"],"source":"https://www.asics.com/pt/en-pt/gel-venture-%C2%A011/p/1011C160-403.html","verifiedOn":"2026-12-03"},
 {"brand":"Olympikus","family":"Challenger","generation":"6","canonicalName":"Olympikus Challenger 6","aliases":["Challenger 6"],"sports":["Corrida e Caminhada"],"source":"https://www.qrcode.olympikus.com.br/tenis-olympikus-challenger-6-43341472-2-031/p","verifiedOn":"2026-12-03"},
 {"brand":"Nike","family":"Revolution","generation":"8","canonicalName":"Nike Revolution 8","aliases":["Revolution 8"],"sports":["Corrida e Caminhada"],"source":"https://www.nike.com/t/revolution-8-mens-road-running-shoes-U0b8oy8S","verifiedOn":"2026-12-03"},
 {"brand":"Asics","family":"Court Slide","generation":"4","canonicalName":"Asics Court Slide 4","aliases":["Court Slide 4"],"sports":["Tennis"],"source":"https://www.asics.com/pt/en-pt/court-slide-4/p/1041A483-401.html","verifiedOn":"2026-12-03"},
 {"brand":"Adidas","family":"GameCourt","generation":"2","canonicalName":"Adidas GameCourt 2","aliases":["GameCourt 2","Game Court 2"],"sports":["Tennis"],"source":"https://www.adidas.com/us/gamecourt-2-tennis-shoes/KI0780.html","verifiedOn":"2026-12-03"},
 {"brand":"Adidas","family":"Questar","generation":"3","canonicalName":"Adidas Questar 3","aliases":["Questar 3"],"sports":["Corrida e Caminhada"],"source":"https://www.adidas.com/us/questar-3-running-shoes/ID6320.html","verifiedOn":"2026-12-03"},
 {"brand":"Mizuno","family":"Neo Vista","generation":"2","canonicalName":"Mizuno Neo Vista 2","aliases":["Neo Vista 2"],"sports":["Corrida e Caminhada"],"source":"https://www.mizuno.com.br/tenis-de-corrida-mizuno-neo-vista-2-102328001-009/p","verifiedOn":"2026-12-03"},
];
const normalize=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
// Build the lookup once rather than scanning every reviewed model for each offer.
const reviewedByAlias=new Map<string,ReviewedModelV3|null>();
for(const model of REVIEWED_MODELS_V3)for(const alias of model.aliases){
 const key=JSON.stringify([model.brand,normalize(alias)]),prior=reviewedByAlias.get(key);
 if(prior===undefined)reviewedByAlias.set(key,model);
 else if(prior!==model)reviewedByAlias.set(key,null); // ambiguous aliases fail closed
}
export function findReviewedModelV3(brand:string,expression:string|null):ReviewedModelV3|undefined{
 if(!expression)return undefined;
 return reviewedByAlias.get(JSON.stringify([brand,normalize(expression)]))??undefined;
}

// Explicit model-level negative evidence, not an exclusion of the whole brand.
export const REVIEWED_CASUAL_MODELS_V3=[
 {brand:"Adidas",aliases:["VL Court 3.0","VL Court 3.0 Sola Vulcanizada"],source:"https://www.adidas.com.br/casual-vl_court"},
 {brand:"Reebok",aliases:["Classic Leather"],source:"https://www.reebok.com/pages/classic-shoes"},
 {"brand":"Fila","aliases":["Court 80"],"source":"https://www.fila.com.br/tenis-fila-court-80-feminino-1362614/p"},
 {"brand":"Fila","aliases":["Euro Jogger Vintage"],"source":"https://www.fila.com.br/euro-jogger-vintage"},
 {"brand":"New Balance","aliases":["550"],"source":"https://www.newbalance.com.br/new-color-550"},
 {"brand":"Nike","aliases":["Air Max 90"],"source":"https://www.nike.com.br/nav/categorias/chuteiras/categorias/tenis/modelos/airmax90"},
 {"brand":"Nike","aliases":["Air Max AP"],"source":"https://www.nike.com/ph/w/nike-air-max-lifestyle-13jrmz7yfbz98pddzstp2"},
 {"brand":"Adidas","aliases":["Grand Court Base 2.0"],"source":"https://www.adidas.com.br/tenis-grand-court-base-2.0/IV1970.html"},
 {"brand":"Puma","aliases":["Carina"],"source":"https://br.puma.com/colecoes/lifestyle/carina"},
] as const;
export function findReviewedCasualV3(brand:string,expression:string|null){
 return expression?REVIEWED_CASUAL_MODELS_V3.find(m=>m.brand===brand&&m.aliases.some(a=>normalize(a)===normalize(expression))):undefined;
}

// Manufacturer evidence of a lifestyle family does not establish the exact suffix/generation.
// Hold these expressions for verification, rather than treating them as sports shoes.
export const V3_FAMILY_REVIEW_EVIDENCE=[
 {brand:"New Balance",aliases:["327 V1","574 V2"],sources:["https://www.newbalance.com.br/tenis-new-balance-327-unisex-1325285/p","https://www.newbalance.com/mens-shop-by-activity/lifestyle/lifestyle-shoes/"]},
 {brand:"On",aliases:["The Roger Advantage 2"],sources:["https://www.on.com/pt-br/collection/the-roger"]}
] as const;
export function requiresFamilyReviewV3(brand:string,expression:string|null){return Boolean(expression&&V3_FAMILY_REVIEW_EVIDENCE.some(x=>x.brand===brand&&x.aliases.some(a=>normalize(a)===normalize(expression))));}
