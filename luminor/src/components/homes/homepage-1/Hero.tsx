import Image from "next/image";
import RentalSearch from "@/components/common/SidebarFilterDefault";

export default function Hero() {
    return (
        <section className="cip-hero" aria-labelledby="home-title">
            <div className="cip-hero-photo">
                <Image
                    src="/assets/images/page-title/page-title-2.jpg?v=cip-photos-1"
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 600px) 768px, 100vw"
                />
            </div>
            <div className="cip-container">
                <h1 id="home-title">Trouvez votre<br />logement en Guinée<span>.</span></h1>
                <RentalSearch />
            </div>
        </section>
    );
}
