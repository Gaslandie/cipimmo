import Link from "next/link";

const guides = [
    { title: "Comment louer un logement", href: "/comment-louer" },
    { title: "Vos questions avant de louer", href: "/FAQs" },
    { title: "Comparer les logements", href: "/listing-left-sidebar" },
];

export default function LatestNews() {
    return (
        <section className="cip-guides" aria-labelledby="guides-title">
            <div className="cip-container">
                <h2 className="cip-title" id="guides-title">Bien louer avec CIP IMMO</h2>
                <ul>
                    {guides.map(({ title, href }) => (
                        <li key={href}><Link href={href}>{title}<i className="icon-CaretRight" aria-hidden="true" /></Link></li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
