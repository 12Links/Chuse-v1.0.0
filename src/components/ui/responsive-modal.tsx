import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from './drawer';
import { cn } from './utils';

function useIsDesktop(minWidthPx = 640): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= minWidthPx;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(min-width: ${minWidthPx}px)`);
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [minWidthPx]);

  return isDesktop;
}

export interface ResponsiveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Desktop dialog max-width class (default: sm:max-w-lg) */
  maxWidthClass?: string;
  /** Optional class on the inner scrollable body */
  bodyClassName?: string;
  /** Hide default visual header if caller provides a custom branded header */
  srOnlyHeader?: boolean;
  /** Optional class on DialogContent / DrawerContent */
  contentClassName?: string;
}

/**
 * Renders a centered Radix Dialog on desktop (>=640px) and a thumb-friendly
 * swipeable Vaul Bottom Sheet Drawer on mobile (<640px) with Capacitor safe-area insets.
 */
export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'sm:max-w-lg',
  bodyClassName,
  srOnlyHeader = false,
  contentClassName,
}: ResponsiveModalProps) {
  const isDesktop = useIsDesktop(640);

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            'p-0 gap-0 overflow-hidden bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl max-h-[90dvh] flex flex-col',
            maxWidthClass,
            contentClassName
          )}
        >
          <DialogHeader
            className={
              srOnlyHeader
                ? 'sr-only'
                : 'px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-left shrink-0 pr-12'
            }
          >
            <DialogTitle className="text-base font-bold font-display text-[var(--text-primary)]">
              {title}
            </DialogTitle>
            {description ? (
              <DialogDescription className="text-xs text-[var(--text-secondary)]">
                {description}
              </DialogDescription>
            ) : (
              <DialogDescription className="sr-only">Modal dialog</DialogDescription>
            )}
          </DialogHeader>

          <div className={cn('flex-1 overflow-y-auto', bodyClassName)}>{children}</div>

          {footer && (
            <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-muted)] px-5 py-3.5">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className={cn(
          'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-t border-[var(--border-subtle)] rounded-t-3xl max-h-[92dvh] flex flex-col pb-safe',
          contentClassName
        )}
      >
        <DrawerHeader
          className={
            srOnlyHeader
              ? 'sr-only'
              : 'px-4 pt-2 pb-3 border-b border-[var(--border-subtle)] text-left shrink-0'
          }
        >
          <DrawerTitle className="text-base font-bold font-display text-[var(--text-primary)]">
            {title}
          </DrawerTitle>
          {description ? (
            <DrawerDescription className="text-xs text-[var(--text-secondary)]">
              {description}
            </DrawerDescription>
          ) : (
            <DrawerDescription className="sr-only">Bottom sheet</DrawerDescription>
          )}
        </DrawerHeader>

        <div className={cn('flex-1 overflow-y-auto overscroll-contain', bodyClassName)}>
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-3 pb-safe">
            {footer}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
