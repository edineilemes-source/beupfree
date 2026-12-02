import type {SportFilterLabel} from "./sports-taxonomy";
export type ReviewedModelV3={brand:string;family:string;generation:string;canonicalName:string;aliases:readonly string[];sports:readonly SportFilterLabel[];source:string;verifiedOn:string};
const checked="2026-12-02";
const running=["Corrida e Caminhada"] as const;
// Exact model-level manufacturer evidence, not SKU identity or authorization to publish.
export const REVIEWED_MODELS_V3:readonly ReviewedModelV3[]=[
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
];
const normalize=(s:string)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function findReviewedModelV3(brand:string,expression:string|null):ReviewedModelV3|undefined{
 if(!expression)return undefined;
 return REVIEWED_MODELS_V3.find(m=>m.brand===brand&&m.aliases.some(a=>normalize(a)===normalize(expression)));
}
