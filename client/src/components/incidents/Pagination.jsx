import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from '../ui/Button';

function Pagination({ page, totalPages, totalItems, pageSize, onPageChange, onPageSizeChange }) {
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="id-pagination">
      <div
        className="d-flex flex-wrap align-items-center gap-3"
        style={{ fontSize: '0.8125rem', color: 'var(--id-text-secondary)' }}
      >
        <span className="id-tabular">
          Showing <strong>{start}</strong>–<strong>{end}</strong> of <strong>{totalItems}</strong>
        </span>

        <div className="d-inline-flex align-items-center gap-2">
          <label htmlFor="page-size-select" style={{ margin: 0 }}>
            Rows:
          </label>
          <select
            id="page-size-select"
            className="id-select"
            style={{ height: '32px', width: '72px', fontSize: '0.8rem' }}
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
          </select>
        </div>
      </div>

      <div className="id-pagination-controls">
        <Button
          variant="outline"
          size="sm"
          leftIcon={ChevronLeft}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span
          className="px-2 id-tabular"
          style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--id-text-primary)' }}
        >
          Page {totalPages === 0 ? 0 : page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          rightIcon={ChevronRight}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export default Pagination;
