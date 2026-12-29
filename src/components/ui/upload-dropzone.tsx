'use client';

import * as React from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface UploadDropzoneProps {
  onFileSelect: (file: File) => void;
  previewUrl?: string | null;
  onClear?: () => void;
  accept?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  disabled?: boolean;
  loading?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function UploadDropzone({
  onFileSelect,
  previewUrl,
  onClear,
  accept = 'image/jpeg,image/png,image/webp',
  title = 'Upload image',
  subtitle = 'JPEG, PNG, or WebP up to 10 MB',
  compact = false,
  disabled = false,
  loading = false,
  ariaLabel,
  className,
}: UploadDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = React.useState(false);

  function handleFiles(list: FileList | null) {
    const file = list?.[0];
    if (file && !disabled) {
      onFileSelect(file);
    }
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel ?? title}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-lg border border-dashed border-border bg-muted/30 transition-colors hover:border-foreground/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
        dragging && 'border-accent bg-accent/5',
        disabled && 'cursor-not-allowed opacity-60',
        compact ? 'px-3 py-2.5' : 'px-5 py-7',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {previewUrl ? (
        <div className="flex items-center gap-3">
          <img
            src={previewUrl}
            alt="Uploaded preview"
            className={cn(
              'shrink-0 rounded-md border border-border object-cover',
              compact ? 'h-10 w-10' : 'h-16 w-24',
            )}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-foreground">
              {loading ? 'Uploading…' : 'Ready to preview'}
            </p>
            <p className="text-[11px] text-muted-foreground">Click or drop to replace</p>
          </div>
          {onClear && (
            <button
              type="button"
              aria-label="Remove image"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-background hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : compact ? (
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <Upload className="h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden />
          <span className="truncate font-medium text-foreground">
            {loading ? 'Uploading…' : title}
          </span>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground/80 transition group-hover:border-foreground/30">
            <ImagePlus className="h-4 w-4" aria-hidden />
          </div>
          <p className="text-sm font-medium text-foreground">
            {loading ? 'Uploading…' : title}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      )}
    </div>
  );
}
