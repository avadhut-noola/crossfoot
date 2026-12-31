import { ArrowLeft, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Doc } from "./doc.ts";
import { type Place, placeOf } from "./places.ts";
import { fieldLabel } from "./review.ts";
import { Button, ButtonLink } from "./ui.tsx";

export const Marker = ({ place }: { place: Place }) => (
  <rect className="marker" rx="6" transform={place.transform} {...place.box} />
);

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The invoice image, with a box around the value a person is working on. */
export function Paper({ doc, field }: { doc: Doc; field: string | null }) {
  const [zoomed, setZoomed] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const closeUp = useRef<HTMLDivElement>(null);
  const place = field === null ? null : placeOf(doc.id, field);

  useEffect(() => {
    const box = scroller.current;
    if (!box || !place) return;
    const scale = box.scrollWidth / place.image.width;
    const { x, y, width, height } = place.around;
    box.scrollTo({
      left: (x + width / 2) * scale - box.clientWidth / 2,
      top: (y + height / 2) * scale - box.clientHeight / 2,
      behavior: calm() ? "auto" : "smooth",
    });
    // On a phone the close-up sits over the top of the page, so keep the field out from under it.
    // The wait lets a tap finish before anything moves.
    const timer = setTimeout(() => {
      const strip = closeUp.current?.getBoundingClientRect();
      const top = document.activeElement?.getBoundingClientRect().top ?? 0;
      if (strip?.height && top < strip.bottom + 32) window.scrollBy(0, top - strip.bottom - 32);
    }, 250);
    return () => clearTimeout(timer);
  }, [field, zoomed]);

  return (
    <div className="paper">
      <div className="paper-bar">
        <ButtonLink look="quiet" icon={ArrowLeft} href="#/">
          All samples
        </ButtonLink>
        <Button icon={zoomed ? ZoomOut : ZoomIn} onClick={() => setZoomed(!zoomed)}>
          {zoomed ? "Fit to width" : "Zoom in"}
        </Button>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll the image */}
      <section className="paper-scroll" tabIndex={0} aria-label="Invoice image" ref={scroller}>
        <div className={zoomed ? "sheet zoomed" : "sheet"}>
          <img src={doc.image} alt={`Invoice: ${doc.title}`} />
          {place && (
            <svg viewBox={`0 0 ${place.image.width} ${place.image.height}`} aria-hidden="true">
              <Marker place={place} />
            </svg>
          )}
        </div>
      </section>
      {place && field && (
        <div className="close-up" aria-hidden="true" ref={closeUp}>
          <span>{fieldLabel(field)} on the invoice</span>
          <svg viewBox={closeUpArea(place)} aria-hidden="true">
            <image href={doc.image} {...place.image} />
            <Marker place={place} />
          </svg>
        </div>
      )}
    </div>
  );
}

function closeUpArea({ around, image }: Place): string {
  const margin = image.width / 100;
  const height = around.height + 2 * margin;
  const width = Math.max(around.width + 2 * margin, height * 5);
  const x = Math.min(around.x + around.width / 2 - width / 2, image.width - width);
  return [Math.max(0, x), around.y - margin, width, height].map(Math.round).join(" ");
}
