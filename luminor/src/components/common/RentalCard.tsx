import Image from "next/image";
import Link from "next/link";
import { rentalLocation, rentalPhotos, rentalPrice, type Rental } from "@/data/cipRentals";
import { RentalFavoriteButton } from "./RentalFavoriteButton";
import RentalContact from "./RentalContact";

export default function RentalCard({ rental, list = false, headingLevel = 2 }: { rental: Rental; list?: boolean; headingLevel?: 2 | 3 }) {
    const Heading = headingLevel === 3 ? "h3" : "h2";
    const photo = rentalPhotos(rental)[0];
    const href = `/logements/${rental.slug}`;
    const facts = [
        rental.beds !== null && `${rental.beds} chambre${rental.beds > 1 ? "s" : ""}`,
        rental.area !== null && `${rental.area} m²`,
        rental.furnished,
    ].filter(Boolean);

    return <article className={list ? "rental-card rental-row" : "rental-card"} data-slug={rental.slug}>
        <div className="cip-cover">
            <Link href={href}>
                <span className="visually-hidden">Voir {rental.title}, référence {rental.slug}. </span>
                {photo ? <Image src={photo.src} width={photo.width} height={photo.height} alt={photo.alt}
                    sizes="(max-width: 699px) 100vw, (max-width: 1023px) 50vw, (max-width: 1440px) 33vw, 410px" />
                    : <span className="cip-pending"><i className="icon-HouseLine" aria-hidden="true" />Photos à venir</span>}
                {rental.duration && <span className="cip-stay">{rental.duration}</span>}
                {photo?.caption && <span className="cip-caption">Photo retouchée</span>}
            </Link>
            <RentalFavoriteButton rental={rental} />
        </div>
        <div className="cip-card-info">
            <Heading><Link href={href}>{rental.title}</Link></Heading>
            <p className="cip-locality"><i className="icon-MapPin" aria-hidden="true" />{rentalLocation(rental)}</p>
            <p className="cip-price">
                <strong>{rental.price === null ? "Prix à discuter" : rentalPrice(rental)}</strong>
                {rental.price !== null && rental.period && ` / ${rental.period}`}
            </p>
            {facts.length > 0 && <p>{facts.join(" · ")}</p>}
            <p className="cip-availability">{rental.availability === "Indisponible" ? "Actuellement indisponible" :
                rental.availability === "Disponible" ? "Disponible, à confirmer pour vos dates" : "Disponibilité à confirmer"}</p>
            <RentalContact rental={rental} compact />
        </div>
    </article>;
}
