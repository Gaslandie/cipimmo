"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { rentalPhotos, safeRentalMedia, type Rental } from "@/data/cipRentals";

export default function RentalGallery({ rental }: { rental: Rental }) {
    const photos = rentalPhotos(rental);
    const [index, setIndex] = useState(0);
    const strip = useRef<HTMLDivElement>(null);
    function selectPhoto(next: number) {
        setIndex(next);
        const container = strip.current;
        const thumb = container?.children[next];
        if (container && thumb) {
            const offset = thumb.getBoundingClientRect().left - container.getBoundingClientRect().left;
            container.scrollLeft += offset - (container.clientWidth - thumb.clientWidth) / 2;
        }
    }
    const photo = photos[Math.min(index, photos.length - 1)];
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const originalSrc = photo?.originalSrc && safeRentalMedia(photo.originalSrc, "poster") ? photo.originalSrc : undefined;
    return <section className="rental-gallery mb_30" aria-label={`Photos de ${rental.title}`}>
        {rental.photoNotice && <p className="text-body-small mb_12">{rental.photoNotice}</p>}
        {photo ? <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} className="rental-gallery-main" sizes="(max-width: 991px) 100vw, 66vw" priority /> : <p className="rental-image-placeholder">À venir</p>}
        {(photo?.caption || originalSrc) && <p className="text-body-small mt_16 mb_12">
            {photo.caption}{" "}
            {originalSrc && <a href={originalSrc.startsWith(`${basePath}/`) ? originalSrc : basePath + originalSrc} className="hover-underline-link text_primary-color">Voir la photo d’origine</a>}
        </p>}
        {photos.length > 1 && <>
            <div className="rental-gallery-controls">
                <button type="button" className="tf-btn" disabled={index === 0} onClick={() => selectPhoto(index - 1)} aria-label="Photo précédente"><i className="icon-CaretLeft" aria-hidden="true" /></button>
                <p role="status">Photo {index + 1} sur {photos.length}</p>
                <button type="button" className="tf-btn" disabled={index === photos.length - 1} onClick={() => selectPhoto(index + 1)} aria-label="Photo suivante"><i className="icon-CaretRight" aria-hidden="true" /></button>
            </div>
            <div ref={strip} className="rental-gallery-thumbnails">
                {photos.map((item, i) => <button key={item.src} type="button" aria-label={`Voir la photo ${i + 1} : ${item.alt}`} aria-pressed={i === index} onClick={() => selectPhoto(i)}>
                    <Image src={item.src} alt="" width={88} height={66} sizes="88px" />
                </button>)}
            </div>
        </>}
    </section>;
}
