"use client";

import { emptyRentalFilters as emptyFilters, readRentalFilters, rentalFilterQuery, filterRentals } from "@/data/cipRentals";
import RentalSearch from "../common/SidebarFilterDefault";
import RentalCard from "../common/RentalCard";
import RentalHelp from "../common/RentalHelp";
import { useEffect, useState } from "react";

const sortOptions = ["default", "price-asc", "price-desc", "area-desc", "beds-desc"];

export default function Properties3() {
    const [filters, setFilters] = useState(emptyFilters);
    const [invalid, setInvalid] = useState(false);
    useEffect(() => {
        const read = () => {
            const params = new URLSearchParams(window.location.search);
            const parsed = readRentalFilters(params);
            const sort = params.get("sort") || "default", view = params.get("view") || "grid";
            const invalidView = !sortOptions.includes(sort) || !["grid", "list"].includes(view) || params.getAll("sort").length > 1 || params.getAll("view").length > 1;
            setFilters(parsed.filters); setSorting(sortOptions.includes(sort) ? sort : "default"); setLayout(view === "list" ? "list" : "grid");
            setInvalid(parsed.invalid || invalidView);
        };
        read();
        window.addEventListener("popstate", read);
        return () => window.removeEventListener("popstate", read);
    }, []);
    const [sorting, setSorting] = useState("default");
    const [layout, setLayout] = useState<"grid" | "list">("grid");
    const saveQuery = (next: typeof emptyFilters, sort = sorting, view = layout) => {
        const params = new URLSearchParams(rentalFilterQuery(next));
        if (sort !== "default") params.set("sort", sort);
        if (view !== "grid") params.set("view", view);
        const query = params.toString();
        window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    };
    const updateFilters = (next: typeof emptyFilters) => {
        setFilters(next); setInvalid(readRentalFilters(new URLSearchParams(rentalFilterQuery(next))).invalid); saveQuery(next);
    };
    const changeLayout = (view: "grid" | "list") => { setLayout(view); saveQuery(filters, sorting, view); };
    const changeSorting = (sort: string) => { if (sortOptions.includes(sort)) { setSorting(sort); saveQuery(filters, sort); } };
    const reset = () => { setFilters({ ...emptyFilters }); setInvalid(false); setSorting("default"); setLayout("grid"); saveQuery(emptyFilters, "default", "grid"); };
    const rentals = invalid ? [] : filterRentals(filters);
    if (sorting !== "default") {
        // Keep daily and monthly prices in separate groups instead of comparing unlike periods.
        rentals.sort((a, b) => {
            if (sorting === "area-desc") return (b.area ?? -1) - (a.area ?? -1);
            if (sorting === "beds-desc") return (b.beds ?? -1) - (a.beds ?? -1);
            if (a.price === null) return b.price === null ? 0 : 1;
            if (b.price === null) return -1;
            return a.period === b.period
                ? (sorting === "price-asc" ? a.price - b.price : b.price - a.price)
                : ["jour", "nuit", "mois"].indexOf(a.period) - ["jour", "nuit", "mois"].indexOf(b.period);
        });
    }
    const summary = [
        filters.district, filters.city, filters.duration, filters.furnished,
        filters.bedrooms && `${filters.bedrooms} chambre${filters.bedrooms === "1" ? "" : "s"}`,
        filters.budget && `Jusqu’à ${Number(filters.budget).toLocaleString("fr-FR")} GNF / ${filters.budgetPeriod}`,
        filters.minSize && `Dès ${filters.minSize} m²`,
        filters.maxSize && `${filters.maxSize} m² max.`,
        filters.keyword,
    ].filter(Boolean).join(" · ");

    return (
        <div className="cip-container cip-rentals">
            <div className="cip-results-heading">
                <h1 className="cip-title">Nos logements</h1>
                <p role="status">{rentals.length} logement{rentals.length > 1 ? "s" : ""}</p>
            </div>
            <div className="cip-toolbox">
                <RentalSearch filters={filters} onApply={updateFilters} />
                <select aria-label="Trier les logements" value={sorting} onChange={event => changeSorting(event.target.value)}>
                    <option value="default">Trier</option>
                    <option value="price-asc" aria-label="Prix croissant">Prix ↑</option>
                    <option value="price-desc" aria-label="Prix décroissant">Prix ↓</option>
                    <option value="area-desc" aria-label="Surface décroissante">Surface ↓</option>
                    <option value="beds-desc" aria-label="Le plus de chambres d’abord">Chambres ↓</option>
                </select>
                <div className="cip-views" role="group" aria-label="Affichage des logements">
                    <button type="button" aria-label="Afficher en grille" aria-pressed={layout === "grid"} onClick={() => changeLayout("grid")}><i className="icon-SquaresFour" aria-hidden="true" /></button>
                    <button type="button" aria-label="Afficher en liste" aria-pressed={layout === "list"} onClick={() => changeLayout("list")}><i className="icon-Rows" aria-hidden="true" /></button>
                </div>
            </div>
            {(summary || invalid) && <div className="cip-criteria">
                {summary && <p>{summary}</p>}
                <button type="button" onClick={reset}>Tout effacer</button>
            </div>}
            <div id="rental-results" aria-label="Résultats de votre recherche">
                {invalid && <p role="alert" className="rental-demo-note mb_20">Certains critères du lien sont invalides. Effacez les filtres pour recommencer.</p>}
                {sorting.startsWith("price-") && !filters.duration && <p className="mb_20">Les tarifs par jour, par nuit et par mois sont triés séparément.</p>}
                {rentals.length === 0 ? (
                    <div className="cip-empty">
                        <h2 className="h5 mb_12">Aucun logement ne correspond à votre recherche.</h2>
                        <p className="mb_20">Essayez une autre ville ou élargissez vos critères.</p>
                        <button type="button" className="cip-primary" onClick={reset}>Voir tous les logements</button>
                        <RentalHelp />
                    </div>
                ) : (
                    <div className={layout === "grid" ? "rental-card-grid" : "cip-list"}>
                        {rentals.map(rental => <RentalCard key={rental.slug} rental={rental} list={layout === "list"} />)}
                    </div>
                )}
            </div>
        </div>
    );
}
