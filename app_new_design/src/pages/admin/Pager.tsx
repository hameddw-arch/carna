import Icon from '../../components/Icon';

/** Previous / next pager for the admin lists (server-side pagination). */
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, from + pageSize - 1);
  return (
    <nav aria-label="الصفحات" className="flex items-center justify-between gap-sm" data-testid="admin-pager">
      <button type="button" onClick={() => onPage(page - 1)} disabled={page === 0}
        className="inline-flex items-center gap-1 min-h-[44px] px-md rounded-lg border border-border-light text-body-sm text-on-surface disabled:opacity-40">
        <Icon name="chevron_right" className="text-[18px]" /> السابق
      </button>
      <span className="text-body-sm text-text-muted">{from}–{to} من {total} · صفحة {page + 1}/{pages}</span>
      <button type="button" onClick={() => onPage(page + 1)} disabled={page + 1 >= pages}
        className="inline-flex items-center gap-1 min-h-[44px] px-md rounded-lg border border-border-light text-body-sm text-on-surface disabled:opacity-40">
        التالي <Icon name="chevron_left" className="text-[18px]" />
      </button>
    </nav>
  );
}
