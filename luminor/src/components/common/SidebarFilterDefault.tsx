"use client";

import { useRef, useState, type FormEvent } from "react";
import {
    emptyRentalFilters, filterRentals, rentalBudgetPeriods, rentalDistrictsForCity,
    rentalFilterQuery, rentalLocationOptions, rentalSizes, type RentalFilters,
} from "@/data/cipRentals";
import RentalBudgetFields from "./RentalBudgetFields";

const catalogueUrl = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/listing-left-sidebar/`;
type SearchProps = { filters?: RentalFilters; onApply?: (filters: RentalFilters) => void };

function DestinationFields({ value, change }: { value: RentalFilters; change: (next: RentalFilters) => void }) {
    return <>
        <label className="cip-search-field">
            <i className="icon-MapPin" aria-hidden="true" />
            <span>Destination</span>
            <select name="city" aria-label="Destination, ville ou quartier" value={value.district || value.city} onChange={event => {
                const { value: location, selectedOptions } = event.target;
                const city = selectedOptions[0].dataset.city;
                change({ ...value, city: city || location, district: city ? location : "" });
            }}>
                <option value="">Ville ou quartier</option>
                {rentalLocationOptions.map(city => (
                    <optgroup key={city} label={city}>
                        <option value={city}>{city}</option>
                        {rentalDistrictsForCity(city).filter(district => district !== city).map(district =>
                            <option key={district} data-city={city} value={district}>{district}</option>
                        )}
                    </optgroup>
                ))}
            </select>
            <i className="icon-CaretDown" aria-hidden="true" />
        </label>
        <label className="cip-search-field">
            <i className="icon-CalendarBlank" aria-hidden="true" />
            <span>Durée de location</span>
            <select name="duration" value={value.duration === "Court séjour" ? "courte" : value.duration ? "longue" : ""}
                onChange={event => {
                    const duration = event.target.value === "courte" ? "Court séjour" : event.target.value ? "Longue durée" : "";
                    const keepBudget = rentalBudgetPeriods(duration).includes(value.budgetPeriod);
                    change({ ...value, duration, ...(!keepBudget && { budget: "", budgetPeriod: "" }) });
                }}>
                <option value="">Toutes les durées</option>
                <option value="courte">Court séjour</option>
                <option value="longue">Longue durée</option>
            </select>
            <i className="icon-CaretDown" aria-hidden="true" />
        </label>
    </>;
}

export default function RentalSearch({ filters = emptyRentalFilters, onApply }: SearchProps) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [primary, setPrimary] = useState(emptyRentalFilters);
    const [draft, setDraft] = useState(emptyRentalFilters);
    const count = filterRentals(draft).length;
    const invalidSizes = !!(draft.minSize && draft.maxSize && Number(draft.minSize) > Number(draft.maxSize));

    function submit(event: FormEvent<HTMLFormElement>, next: RentalFilters) {
        event.preventDefault();
        if (invalidSizes && dialog.current?.open) return;
        const criteria = next.budget ? next : { ...next, budgetPeriod: "" };
        dialog.current?.close();
        if (onApply) {
            onApply(criteria);
        } else {
            const query = rentalFilterQuery(criteria);
            window.location.assign(catalogueUrl + (query ? `?${query}` : ""));
        }
    }

    const trigger = <button type="button" className="cip-adjust" aria-haspopup="dialog" onClick={() => {
        setDraft(onApply ? filters : primary);
        dialog.current?.showModal();
    }}>
        <i className="icon-SlidersHorizontal" aria-hidden="true" />
        Filtres
    </button>;

    return <>
        {onApply ? trigger : (
            <form action={catalogueUrl} method="get" role="search" aria-label="Trouver un logement"
                className="cip-search" onSubmit={event => submit(event, primary)}>
                <DestinationFields value={primary} change={setPrimary} />
                {trigger}
                <button type="submit" className="cip-primary">
                    <i className="icon-MagnifyingGlass" aria-hidden="true" />Rechercher
                </button>
            </form>
        )}
        <dialog ref={dialog} className="cip-filters" aria-labelledby="filters-title"
            onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
            <form onSubmit={event => submit(event, draft)} aria-label="Affiner la recherche">
                <div className="cip-filters-heading">
                    <h2 id="filters-title">Votre recherche</h2>
                    <button type="button" aria-label="Fermer les filtres" onClick={() => dialog.current?.close()}>
                        <i className="icon-times-solid" aria-hidden="true" />
                    </button>
                </div>
                <div className="cip-filters-fields">
                    <DestinationFields value={draft} change={setDraft} />
                    <RentalBudgetFields id="rental" amount={draft.budget} period={draft.budgetPeriod} duration={draft.duration}
                        onChange={(budget, budgetPeriod) => setDraft({ ...draft, budget, budgetPeriod })} />
                    <label>Chambres
                        <select value={draft.bedrooms} onChange={event => setDraft({ ...draft, bedrooms: event.target.value })}>
                            <option value="">Toutes</option>
                            {["1", "2", "3", "4+"].map(n => <option key={n} value={n}>{n === "4+" ? "4 et plus" : n}</option>)}
                        </select>
                    </label>
                    <label>Mobilier
                        <select value={draft.furnished} onChange={event => setDraft({ ...draft, furnished: event.target.value })}>
                            <option value="">Tous</option>
                            <option>Meublé</option>
                            <option>Non meublé</option>
                        </select>
                    </label>
                    {(["minSize", "maxSize"] as const).map(key => (
                        <label key={key}>Surface {key === "minSize" ? "min." : "max."}
                            <select value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}>
                                <option value="">Sans limite</option>
                                {rentalSizes.map(size => <option key={size.value} value={size.value}>{size.label}</option>)}
                            </select>
                        </label>
                    ))}
                    {invalidSizes && <p role="alert">La surface minimale dépasse la surface maximale.</p>}
                    <label className="cip-keyword">Mot-clé
                        <input type="search" maxLength={200} placeholder="Nom du logement, quartier…" value={draft.keyword}
                            onChange={event => setDraft({ ...draft, keyword: event.target.value })} />
                    </label>
                </div>
                {!count && !invalidSizes && <p className="cip-no-match" role="status">Aucun logement trouvé. Essayez moins de critères.</p>}
                <div className="cip-filters-actions">
                    <button type="button" onClick={() => setDraft(emptyRentalFilters)}>Effacer</button>
                    <button type="submit" className="cip-primary" disabled={invalidSizes} aria-live="polite">
                        {count ? `Voir ${count} logement${count > 1 ? "s" : ""}` : "Voir les résultats"}
                    </button>
                </div>
            </form>
        </dialog>
    </>;
}
