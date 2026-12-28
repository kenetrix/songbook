const STORAGE_KEY = 'font-size';
const scales = [0.75, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
const NORMAL = 1;

/** Size of lyrics, tabs and notes. Stored per device, because it depends on the screen. */
class FontSize {
  /** Factor for the normal size. */
  current = $state(scales.find((scale) => String(scale) === localStorage.getItem(STORAGE_KEY)) ?? NORMAL);

  readonly canShrink = $derived(this.current > scales[0]!);
  readonly canGrow = $derived(this.current < scales.at(-1)!);

  /** Goes one step up (1) or down (-1). */
  change(step: 1 | -1) {
    this.current = scales[scales.indexOf(this.current) + step] ?? this.current;
    localStorage.setItem(STORAGE_KEY, String(this.current));
  }
}

export const fontSize = new FontSize();
