"use client";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { normalizeWebsite, websiteDomain } from "@/lib/domain/website";

export function VisitLink({ url }: { url: string }) {
  const href = normalizeWebsite(url);
  if (!href) return null;
  return (
    <a
      className="tech-visit"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span>Visit {websiteDomain(href)}</span>
      <ArrowUpRight size={16} aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function WebsiteField({
  url,
  readOnly,
  onChange,
}: {
  url: string;
  readOnly: boolean;
  onChange: (url: string) => void;
}) {
  const [typing, setTyping] = useState(false);
  const bad = !typing && normalizeWebsite(url) === null;
  return (
    <div className="tech-sec">
      <h3>Website</h3>
      {readOnly ? (
        <span className="muted">
          {websiteDomain(url) || "No website recorded"}
        </span>
      ) : (
        <>
          <input
            className="inp tech-site"
            aria-label="Website link"
            aria-invalid={bad}
            aria-describedby={bad ? "tech-site-error" : undefined}
            value={url}
            maxLength={500}
            placeholder="example.com"
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            onChange={(e) => onChange(e.target.value)}
          />
          {bad && (
            <small id="tech-site-error" className="tech-site-bad" role="alert">
              That is not a web address. Try something like example.com.
            </small>
          )}
        </>
      )}
    </div>
  );
}
