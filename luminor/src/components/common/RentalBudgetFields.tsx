"use client";

import { rentalBudgetPeriods, validRentalBudget } from "@/data/cipRentals";

export default function RentalBudgetFields({ id, amount, period, duration, onChange }: {
    id: string; amount: string; period: string; duration: string;
    onChange: (amount: string, period: string) => void;
}) {
    const periods = rentalBudgetPeriods(duration);
    const selectedPeriod = periods.includes(period) ? period : periods[0];
    return <div className="rental-budget-fields">
        <div>
            <label htmlFor={`${id}-budget`}>Budget max. (GNF)</label>
            <input id={`${id}-budget`} name="budget" type="text" inputMode="numeric" pattern="(?=.{1,12}$)0*[1-9][0-9]*"
                value={amount} onChange={event => onChange(event.target.value.replace(/\s/g, ""), selectedPeriod)}
                placeholder="Ex. 2500000" aria-describedby={`${id}-budget-note`}
                title="Saisissez un montant entier supérieur à zéro de 12 chiffres maximum." />
        </div>
        <div>
            <label htmlFor={`${id}-budget-period`}>Période</label>
            <select id={`${id}-budget-period`} name="budgetPeriod" value={selectedPeriod} onChange={event => onChange(amount, event.target.value)}>
                {periods.map(item => <option key={item} value={item}>Par {item}</option>)}
            </select>
        </div>
        <p id={`${id}-budget-note`}>
            {validRentalBudget(amount) ? `Jusqu’à ${Number(amount).toLocaleString("fr-FR")} GNF par ${selectedPeriod}.` : "Montant facultatif, en francs guinéens."}
        </p>
    </div>;
}
