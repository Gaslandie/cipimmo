import Link from "next/link";
import { rentalCountLabel, rentalLocationOptions, rentalDistrictsForCity } from "@/data/cipRentals";

const catalogue = "/listing-left-sidebar";

export default function Location() {
    return (
        <section className="cip-container cip-cities" aria-labelledby="destinations-title">
            <h2 className="cip-title" id="destinations-title">Villes et quartiers</h2>
            <div className="cip-locations">
                {rentalLocationOptions.map(city => (
                    <div key={city}>
                        <h3><Link href={{ pathname: catalogue, query: { city } }}>
                            {city}<i className="icon-ArrowUpRight" aria-hidden="true" />
                        </Link></h3>
                        <p>{rentalCountLabel(city)}</p>
                        <ul>
                            {rentalDistrictsForCity(city).filter(district => district !== city).map(district => (
                                <li key={district}><Link href={{ pathname: catalogue, query: { city, district } }}>{district}</Link></li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <nav className="cip-shortcuts" aria-label="Recherches en un clic">
                <Link href="/listing-left-sidebar?city=Conakry&duration=courte">Court séjour à Conakry</Link>
                <Link href="/listing-left-sidebar?city=Ansoumaniah&bedrooms=3">Trois chambres à Ansoumaniah</Link>
                <Link href="/listing-left-sidebar?city=Coyah&duration=longue">Longue durée à Coyah</Link>
            </nav>
        </section>
    );
}
