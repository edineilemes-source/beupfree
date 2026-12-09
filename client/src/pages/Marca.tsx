import {Redirect,useParams} from "wouter";
import {findSelectedBrandFromField} from "@shared/product-knowledge/brand-policy";
export default function Marca(){
 const {slug}=useParams<{slug:string}>();
 const brand=findSelectedBrandFromField((slug??"").replace(/-/g," "));
 return <Redirect to={brand?"/catalogo?marca="+encodeURIComponent(brand.canonical):"/catalogo"}/>;
}
