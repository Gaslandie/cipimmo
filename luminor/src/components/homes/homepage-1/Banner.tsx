import { cipStatistics } from "@/data/cipRentals";

export default function Banner() {
    return <div className="cip-container">
        <dl className="cip-figures">
            <div><dt>Logements proposés</dt><dd>{cipStatistics.rentals}</dd></div>
            <div><dt>Clients accompagnés</dt><dd>{cipStatistics.accompaniedClients}</dd></div>
            <div><dt>Villes couvertes</dt><dd>{cipStatistics.cities}</dd></div>
        </dl>
    </div>;
}
