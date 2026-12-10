import MasterOffers from "./MasterOffers";
import {commercialOfferLink} from "@/lib/commercialOfferLink";
// A Ficha Inteligente permanece no projeto, mas fica desativada na versão comercial V1.
// Ativação futura exige configuração explícita e homologação da funcionalidade.
export const SHOW_INTELLIGENT_CARD = import.meta.env?.VITE_UPPULSE_INTELLIGENT_CARD_ENABLED === "true";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, PackageX } from "lucide-react";
import FavoriteButton from "@/components/FavoriteButton";
import ProductBadges from "@/components/ProductBadges";
import { getProductBadges } from "@/lib/productBadges";
import { toFavoriteProduct } from "@/lib/favoriteProductAdapter";
import { requestDemoProductNotice } from "@/components/DemoProductDialog";
import {
  DEMO_PRODUCT_LABEL,
  PUBLIC_DEMO_MODE,
  publicOfferSource,
} from "@/lib/publicDemo";

interface ProductCardProps {
  id: string;
  name: string;
  brand: string;
  price: number;
  oldPrice?: number;
  discount?: number;
  image: string;
  category: string;
  affiliateUrl: string;
  referenceUrl?: string;
  marketplaceName?: string;
  sellerName?: string;
  freeShipping?: boolean;
  averageRating?: number | null;
  totalReviews?: number;
  promotionType?: string;
  lastSeenAt?: Date | string;
  soldOut?: boolean;
  demonstrative?: boolean;
}

export default function ProductCard({
  id,
  name,
  brand,
  price,
  oldPrice,
  discount,
  image,
  category,
  affiliateUrl,
  referenceUrl,
  marketplaceName,
  sellerName,
  freeShipping,
  averageRating,
  totalReviews,
  promotionType,
  lastSeenAt,
  soldOut = false,
  demonstrative = PUBLIC_DEMO_MODE,
}: ProductCardProps) {
  const favoriteProduct = toFavoriteProduct({
    id,
    name,
    brand,
    price,
    oldPrice,
    discount,
    image,
    category,
    affiliateUrl,
    referenceUrl,
    marketplaceName,
    sellerName,
    freeShipping,
    averageRating,
    totalReviews,
    promotionType,
    soldOut,
    demonstrative,
  });
  const safePrice = favoriteProduct.price;
  const purchaseUrl = commercialOfferLink(affiliateUrl);
  const safeOldPrice = favoriteProduct.oldPrice;
  const computedDiscount = favoriteProduct.discount;
  const badges = getProductBadges({
    discount: computedDiscount,
    freeShipping,
    averageRating,
    totalReviews,
    promotionType,
  });

  const getTimeAgoText = (date: Date | string | undefined) => {
    if (!date) return "";
    const d = new Date(date);
    const now = new Date();
    const minAgo = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (minAgo < 1) return "agora";
    if (minAgo < 60) return `${minAgo}min atrás`;
    const hoursAgo = Math.floor(minAgo / 60);
    if (hoursAgo < 24) return `${hoursAgo}h atrás`;
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  };

  const timeAgo = getTimeAgoText(lastSeenAt);
  const offerSource = publicOfferSource(marketplaceName, sellerName, demonstrative);
  const ratingText = averageRating != null && averageRating > 0
    ? `⭐ ${averageRating.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${totalReviews ? ` (${totalReviews.toLocaleString("pt-BR")})` : ""}`
    : "";

  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  // Economia calculada apenas com os dois preços reais da oferta (nunca inventada).
  const savings = safeOldPrice && safeOldPrice > safePrice ? safeOldPrice - safePrice : 0;

  return (
    <Card
      className="group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:bg-card"
      data-testid={`card-product-${id}`}
    >
      {/* Image area */}
      <div className={`relative bg-white px-4 pb-2 pt-6 ${soldOut ? "opacity-60" : ""}`}>
        {soldOut && (
          <div className="absolute left-3 top-3 z-10">
            <Badge
              variant="outline"
              className="bg-background/80 text-muted-foreground backdrop-blur-sm"
              data-testid={`badge-soldout-${id}`}
            >
              <PackageX className="mr-1 h-3 w-3" />
              Esgotado
            </Badge>
          </div>
        )}

        {!soldOut && computedDiscount > 0 && (
          <span
            className="absolute left-3 top-3 z-10 rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-sm"
            data-testid={`text-discount-${id}`}
          >
            -{computedDiscount}%
          </span>
        )}

        <FavoriteButton
          product={favoriteProduct}
          className="absolute right-3 top-3 z-20"
        />

        <img
          src={image}
          alt={`${brand} ${name}`.trim()}
          loading="lazy"
          decoding="async"
          className={`mx-auto h-44 w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${soldOut ? "grayscale" : ""}`}
          data-testid={`img-product-${id}`}
        />
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-2">
        {demonstrative && (
          <div className="mb-2" data-testid={`demo-label-area-${id}`}>
            <Badge className="bg-slate-900 text-[10px] text-white" data-testid={`badge-demo-${id}`}>
              {DEMO_PRODUCT_LABEL}
            </Badge>
          </div>
        )}
        <span
          className="text-[11px] font-bold uppercase tracking-wider text-primary"
          data-testid={`text-brand-${id}`}
        >
          {brand}
        </span>
        <h3
          className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-foreground"
          data-testid={`text-product-name-${id}`}
        >
          {name}
        </h3>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
          <p className="text-2xl font-extrabold tracking-tight text-foreground" data-testid={`text-price-${id}`}>
            {brl(safePrice)}
          </p>
          {safeOldPrice && safeOldPrice > safePrice && (
            <p className="text-sm text-muted-foreground line-through" data-testid={`text-old-price-${id}`}>
              {brl(safeOldPrice)}
            </p>
          )}
        </div>
        {savings > 0 && !soldOut && (
          <p className="mt-0.5 text-xs font-semibold text-emerald-700" data-testid={`text-savings-${id}`}>
            Você economiza {brl(savings)}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {freeShipping && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              🚚 Frete grátis
            </span>
          )}
          {ratingText && (
            <span className="text-xs font-medium text-muted-foreground" data-testid={`text-rating-${id}`}>
              {ratingText}
            </span>
          )}
        </div>
        {offerSource && (
          <p
            className="mt-2 truncate text-xs text-muted-foreground"
            data-testid={`text-offer-source-${id}`}
            title={offerSource}
          >
            {offerSource}
          </p>
        )}

        {!demonstrative && SHOW_INTELLIGENT_CARD && <MasterOffers productId={id} />}

        <ProductBadges badges={badges} productId={id} className="mt-2" />

        <Button
          className="mt-3 w-full gap-2 rounded-xl font-bold"
          size="lg"
          variant={soldOut ? "outline" : "default"}
          disabled={soldOut || (!demonstrative && !purchaseUrl)}
          onClick={soldOut ? undefined : () => {
            if (demonstrative) requestDemoProductNotice(referenceUrl);
            else if (purchaseUrl) window.open(purchaseUrl, "_blank", "noopener,noreferrer");
          }}
          data-testid={`button-buy-${id}`}
        >
          {soldOut ? (
            <>
              <PackageX className="h-4 w-4" />
              Oferta Encerrada
            </>
          ) : (
            <>
              <ExternalLink className="h-4 w-4" />
              {demonstrative ? "Ver referência" : purchaseUrl ? "Ver oferta" : "Link indisponível"}
            </>
          )}
        </Button>

        <p className="mt-2 text-center text-[10px] text-muted-foreground" data-testid={`text-updated-${id}`}>
          {!demonstrative && timeAgo ? `Atualizado ${timeAgo}` : ""}
        </p>
      </div>
    </Card>
  );
}
