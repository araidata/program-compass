export function EmptyRows({ colSpan }: { colSpan: number }) {
  return (
    <tbody>
      <tr>
        <td colSpan={colSpan} className="px-3 py-12 text-center">
          <p className="text-body font-medium text-foreground">
            No capabilities match
          </p>
          <p className="mt-1 text-dense text-muted-foreground">
            Clear the search or choose another filter.
          </p>
        </td>
      </tr>
    </tbody>
  );
}
