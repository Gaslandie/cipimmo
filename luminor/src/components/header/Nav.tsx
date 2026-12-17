import { menuItems } from "@/data/menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFavorites } from "../common/RentalFavoriteButton";

export default function Nav() {
    const pathname = usePathname().replace(/\/$/, "") || "/";
    const { slugs } = useFavorites();
    return (
        <nav className="cip-nav" aria-label="Navigation principale">
            {menuItems.map(({ href, title }) => {
                if (!href) return null;
                const favorites = href === "/favoris";
                const contact = href === "/contacts";
                return (
                    <Link key={href} href={href} aria-current={href === pathname ? "page" : undefined}
                        className={favorites ? "cip-saved" : contact ? "cip-contact" : "cip-nav-link"}
                        aria-label={favorites ? `Mes favoris (${slugs.length})` : undefined}>
                        {favorites && <i className="icon-Heart" aria-hidden="true" />}
                        {contact && <i className="icon-PhoneCall" aria-hidden="true" />}
                        <span>{title}</span>
                        {favorites && slugs.length > 0 && <small>{slugs.length}</small>}
                    </Link>
                );
            })}
        </nav>
    );
}
