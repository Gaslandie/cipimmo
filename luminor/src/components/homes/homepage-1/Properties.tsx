import { cipRentals, rentalPhotos } from "@/data/cipRentals";
import RentalCard from "@/components/common/RentalCard";
import Link from "next/link";

export default function Properties() {
    // Privilégier des quartiers distincts avec une photo et un tarif connu sur l’accueil.
    const priced = cipRentals.filter(rental => rental.price !== null && rentalPhotos(rental).length > 0);
    const selection: typeof cipRentals = [];
    for (const rental of [...priced, ...cipRentals]) {
        if (!selection.some(other => other.city === rental.city && other.municipality === rental.municipality)) selection.push(rental);
        if (selection.length === 3) break;
    }

    return <section className="cip-container cip-featured" aria-labelledby="home-rentals-title">
        <div className="cip-section-heading">
            <h2 id="home-rentals-title" className="cip-title">Nos logements</h2>
            <Link href="/listing-left-sidebar" aria-label="Tout voir, tous les logements">
                Tout voir <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h17m-6-6 6 6-6 6" /></svg>
            </Link>
        </div>
        <div className="rental-card-grid">
            {selection.map(rental => <RentalCard key={rental.slug} rental={rental} headingLevel={3} />)}
        </div>
    </section>;
}
