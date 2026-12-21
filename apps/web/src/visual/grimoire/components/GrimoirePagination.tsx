import { ChevronLeft, ChevronRight } from "../../icons";
import { screenKitStyles } from "../../ui/screenKit";
import styles from "../GrimoireScreen.module.css";

export interface GrimoirePaginationProps {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly totalItems: number;
  readonly itemLabel: string;
  readonly onPageChange: (nextPage: number) => void;
}

export function GrimoirePagination({
  currentPage,
  totalPages,
  totalItems,
  itemLabel,
  onPageChange,
}: GrimoirePaginationProps) {
  return (
    <div className={styles.pagination}>
      <button
        type="button"
        className={screenKitStyles.btnSecondary}
        disabled={currentPage <= 0}
        onClick={() => {
          onPageChange(Math.max(0, currentPage - 1));
        }}
        aria-label="Página anterior"
      >
        <ChevronLeft size={14} aria-hidden="true" />
      </button>
      <span>
        Página {currentPage + 1} de {totalPages} · {totalItems} {itemLabel}
      </span>
      <button
        type="button"
        className={screenKitStyles.btnSecondary}
        disabled={currentPage >= totalPages - 1}
        onClick={() => {
          onPageChange(Math.min(totalPages - 1, currentPage + 1));
        }}
        aria-label="Próxima página"
      >
        <ChevronRight size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
