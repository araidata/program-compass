import { cn } from "@/lib/utils";

/**
 * Shared analytical table. Bordered surface, sticky sentence-case header,
 * hairline row rules, hover state, tabular numerals. Use `dense` for 36 px
 * rows. Pass `caption` for an accessible name; it can be visually hidden.
 */
export function DataTable({
  children,
  caption,
  captionHidden = true,
  className,
  tableClassName,
  minWidth,
}: {
  children: React.ReactNode;
  caption?: string;
  captionHidden?: boolean;
  className?: string;
  tableClassName?: string;
  minWidth?: number;
}) {
  return (
    <div
      className={cn(
        "data-table relative min-w-0 max-w-full overflow-x-auto rounded-lg border bg-card",
        className,
      )}
    >
      <table
        className={cn(
          "w-full border-separate border-spacing-0 text-left text-dense tabular",
          tableClassName,
        )}
        style={minWidth ? { minWidth } : undefined}
      >
        {caption ? (
          <caption
            className={cn(
              captionHidden
                ? "sr-only"
                : "px-4 pt-3 pb-1 text-left text-meta text-muted-foreground",
            )}
          >
            {caption}
          </caption>
        ) : null}
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  className,
  align = "left",
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
}) {
  return (
    <th
      scope="col"
      className={cn(
        "h-9 border-b bg-card px-3 align-middle text-meta font-medium whitespace-nowrap text-muted-foreground first:pl-4 last:pr-4",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  align = "left",
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
}) {
  return (
    <td
      className={cn(
        "border-b border-hairline px-3 py-2 align-top first:pl-4 last:pr-4 [tr:last-child>&]:border-b-0",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    >
      {children}
    </td>
  );
}

/** Row header cell (`<th scope="row">`) styled like a body cell. */
export function RowHeader({
  children,
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="row"
      className={cn(
        "border-b border-hairline px-3 py-2 text-left align-top font-normal first:pl-4 [tr:last-child>&]:border-b-0",
        className,
      )}
      {...props}
    >
      {children}
    </th>
  );
}

export function Tr({
  children,
  className,
  selected,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return (
    <tr
      className={cn(
        "transition-colors duration-100",
        selected ? "bg-selected" : "hover:bg-hover/60",
        className,
      )}
      {...props}
    >
      {children}
    </tr>
  );
}

export function EmptyRow({
  colSpan,
  title,
  description,
}: {
  colSpan: number;
  title: string;
  description?: string;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center">
        <p className="text-body font-medium text-foreground">{title}</p>
        {description ? (
          <p className="mt-1 text-dense text-muted-foreground">{description}</p>
        ) : null}
      </td>
    </tr>
  );
}
