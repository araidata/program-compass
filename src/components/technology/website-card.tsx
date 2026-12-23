"use client";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Globe,
  ImagePlus,
  Link2,
  Pencil,
} from "lucide-react";
import { notify } from "@/components/ui/toast";
import { normalizeWebsite, websiteDomain } from "@/lib/domain/website";
import { useSitePicture, type SitePicture } from "./site-picture";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function VisitLink({ url }: { url: string }) {
  const domain = websiteDomain(url);
  if (!domain) return null;
  return (
    <a
      className="tech-visit"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span>Visit {domain}</span>
      <ArrowUpRight size={16} aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function Shot({
  url,
  name,
  picture,
}: {
  url: string;
  name: string;
  picture: SitePicture;
}) {
  const [failed, setFailed] = useState("");
  const domain = websiteDomain(url);
  const src = picture.src && picture.src !== failed ? picture.src : null;
  return (
    <a
      className="tech-shot"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open the ${name || domain} website in a new tab`}
    >
      {src ? (
        // Pre-sized static file: the image optimizer would only add a request.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(src)}
        />
      ) : (
        <span className="plain">
          <Globe size={22} aria-hidden="true" />
          {domain}
          {picture.status === "working" && <i className="scan" />}
        </span>
      )}
      <span className="open" aria-hidden="true">
        Open in new tab
      </span>
    </a>
  );
}

/** Focus without letting the browser jump the panel's scroll position. */
const focusBox = (box: HTMLInputElement | null) =>
  box?.focus({ preventScroll: true });

export function WebsiteCard({
  name,
  url,
  saved,
  readOnly,
  onChange,
  onInvalid,
}: {
  name: string;
  url: string;
  /** The stored product, whose saved link may have its picture taken. */
  saved: { id: string; url: string } | null;
  readOnly: boolean;
  onChange: (url: string) => void;
  /** True while the box holds something that is not a link, so Save waits. */
  onInvalid: (invalid: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const cancelled = useRef(false);
  const domain = websiteDomain(url);
  const picture = useSitePicture(url, saved, !readOnly);
  const file = useRef<HTMLInputElement>(null);
  const waiting = picture.status === "working";

  const flag = (bad: boolean) => {
    setError(bad);
    onInvalid(bad);
  };
  const edit = () => {
    cancelled.current = false;
    setDraft(url);
  };
  const close = () => {
    cancelled.current = true;
    flag(false);
    setDraft(null);
  };
  const apply = () => {
    if (draft === null || cancelled.current) return;
    const clean = normalizeWebsite(draft);
    if (clean === null) return flag(true);
    close();
    if (clean !== url) onChange(clean);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      notify({ type: "success", title: "Link copied" });
    } catch {
      notify({ type: "error", title: "The link could not be copied" });
    }
  };

  return (
    <div className="tech-sec">
      <h3>Website</h3>
      {domain ? (
        <div className="tech-site">
          <Shot key={url} url={url} name={name} picture={picture} />
          <div className="foot">
            <div className="where">
              <b title={url}>{domain}</b>
              <small role="status">
                {picture.src && picture.at
                  ? `Pictured ${day(picture.at)}`
                  : waiting
                    ? "Taking a picture…"
                    : ""}
              </small>
            </div>
            <button
              type="button"
              aria-label="Copy website link"
              title="Copy link"
              onClick={copy}
            >
              <Copy size={15} aria-hidden="true" />
            </button>
            {!readOnly && !picture.shipped && (
              <button
                type="button"
                aria-label="Upload a picture of the website"
                title="Upload a picture"
                onClick={() => file.current?.click()}
              >
                <ImagePlus size={15} aria-hidden="true" />
              </button>
            )}
            {!readOnly && (
              <button
                type="button"
                aria-label="Edit website link"
                title="Edit link"
                onClick={edit}
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {!readOnly && picture.status === "unavailable" && (
            <p className="note">
              This site could not be pictured. Paste a screenshot here, or{" "}
              <button type="button" onClick={picture.retry}>
                try again
              </button>
              .
            </p>
          )}
          <input
            ref={file}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (chosen) void picture.upload(chosen);
            }}
          />
        </div>
      ) : readOnly ? (
        <span className="muted">No website recorded</span>
      ) : (
        draft === null && (
          <button type="button" className="tech-site-add" onClick={edit}>
            <Link2 size={16} aria-hidden="true" /> Add website
          </button>
        )
      )}
      {draft !== null && (
        <div className="tech-site-edit">
          <input
            className="inp"
            aria-label="Website link"
            aria-invalid={error}
            aria-describedby="tech-site-help"
            ref={focusBox}
            value={draft}
            maxLength={500}
            placeholder="Paste a link"
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) flag(false);
            }}
            onBlur={apply}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              } else if (e.key === "Escape") {
                // Leave the product panel open; only the edit is abandoned.
                e.stopPropagation();
                close();
              }
            }}
          />
          <small id="tech-site-help" role={error ? "alert" : undefined}>
            {error
              ? "That is not a web address. Try something like example.com."
              : `Enter to use it, Esc to cancel.${url ? " Clear the box to remove the link." : ""}`}
          </small>
        </div>
      )}
    </div>
  );
}
