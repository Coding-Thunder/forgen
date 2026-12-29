'use client';

import * as React from 'react';
import { BeforeAfterSlider } from '@/components/ui/before-after-slider';
import { cn } from '@/lib/utils';
import { SHOWCASE_MATERIALS, type ShowcaseMaterial } from './materials';

export function HeroShowcase({ expanded = false }: { expanded?: boolean }) {
  const [selected, setSelected] = React.useState<ShowcaseMaterial>(SHOWCASE_MATERIALS[0]!);

  return (
    <div className={cn('space-y-4', expanded && 'grid gap-8 lg:grid-cols-[1fr_320px] lg:items-start lg:space-y-0')}>
      <div className="space-y-3">
        <BeforeAfterSlider
          beforeSrc="/images/room-living.jpg"
          afterSrc={selected.previewSrc}
          beforeLabel="Original space"
          afterLabel={selected.name}
          alt={`Preview of ${selected.name} applied to ${selected.surface.toLowerCase()}`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
          <span>
            <strong className="font-medium text-foreground">{selected.name}</strong> ·{' '}
            {selected.collection} ({selected.finish})
          </span>
          <span className="text-[11px]">
            Drag slider to compare · Perspective surface preview
          </span>
        </div>
      </div>

      <div className={cn(expanded ? 'space-y-3' : 'grid grid-cols-3 gap-2.5 sm:grid-cols-6')}>
        {expanded && (
          <div className="border-b border-border pb-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Material Library
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Select a finish to preview it across the sample architectural room.
            </p>
          </div>
        )}
        <div className={cn(expanded ? 'grid grid-cols-2 gap-2.5' : 'contents')}>
          {SHOWCASE_MATERIALS.map((mat) => {
            const active = mat.id === selected.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => setSelected(mat)}
                aria-pressed={active}
                className={cn(
                  'group flex flex-col overflow-hidden rounded-md border text-left transition-all',
                  active
                    ? 'border-foreground bg-card ring-1 ring-foreground'
                    : 'border-border bg-card/70 hover:border-foreground/40',
                )}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-muted">
                  <img
                    src={mat.swatchSrc}
                    alt={mat.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    {mat.surface}
                  </span>
                </div>
                <div className="p-2">
                  <p className="truncate text-[11px] font-medium text-foreground">{mat.name}</p>
                  {expanded && (
                    <p className="truncate text-[10px] text-muted-foreground">{mat.collection}</p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
