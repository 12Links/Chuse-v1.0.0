import React from 'react';
import { Skeleton } from '../../components/ui/skeleton';

interface CatalogSkeletonGridProps {
  count?: number;
}

export function CatalogSkeletonGrid({ count = 8 }: CatalogSkeletonGridProps) {
  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3"
      aria-label="Loading products"
      role="status"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-[var(--surface-elevated)] rounded-xl border border-[var(--border-subtle)] p-2.5 sm:p-3 flex flex-col justify-between space-y-2.5"
        >
          <div className="space-y-2">
            <Skeleton className="h-36 sm:h-40 w-full rounded-lg bg-[var(--surface-muted)]" />
            <Skeleton className="h-3 w-1/2 bg-[var(--surface-muted)]" />
            <Skeleton className="h-4 w-full bg-[var(--surface-muted)]" />
            <Skeleton className="h-4 w-3/4 bg-[var(--surface-muted)]" />
            <div className="pt-1.5 border-t border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-20 bg-[var(--surface-muted)]" />
                <Skeleton className="h-5 w-14 rounded-md bg-[var(--surface-muted)]" />
              </div>
              <Skeleton className="h-3 w-24 bg-[var(--surface-muted)]" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-xl bg-[var(--surface-muted)]" />
        </div>
      ))}
    </div>
  );
}
