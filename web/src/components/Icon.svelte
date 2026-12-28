<script module lang="ts">
  /** Outlines on a 24 x 24 grid, drawn in the current text color. */
  const icons = {
    songs: 'M9 18V5.5l11-2.5v12.5M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 15.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    heart:
      'M12 20.5 4.2 12.8a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 7 0l.8.9.8-.9a4.9 4.9 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z',
    tuningFork: 'M7.5 3v7a4.5 4.5 0 0 0 9 0V3M12 14.5V21',
    guitar:
      'M11.6 8.3c-1.7-1-3.8-.3-4.3 1.5-.3 1-.9 1.4-1.9 1.6-2.9.6-3.7 4-1.5 6.4l2.3 2.3c2.4 2.2 5.8 1.4 6.4-1.5.2-1 .6-1.6 1.6-1.9 1.8-.5 2.5-2.6 1.5-4.3M10.8 14.7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM12.2 11.8 19 5M17.5 3.5l3 3',
    bass:
      'M11.5 10 9 8c-1.5-1-2.8 0-2.3 1.7l.6 1.9-3 2.6c-1.7 1.5-1.7 3.3-.4 4.9 1.5 1.5 3.4 1.5 4.9-.3l2.6-3.1 1.9.6c1.7.5 2.7-.8 1.7-2.3l-1.5-2.5M9 15l11.5-11.5M15.5 5.5l1.5 1.5M18 3l1.5 1.5M17 9.5 18.5 8M19.5 7 21 5.5',
    piano: 'M3 5h18v14H3ZM7.5 5v8h3V5M13.5 5v8h3V5M9 13v6M15 13v6',
    metronome: 'M9.5 3h5L19 21H5ZM6.2 16h11.6M12 16l6.5-10',
    pages: 'M8 3h8l4 4v11H8ZM16 3v4h4M4 7v14h12',
    upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    play: 'M7 4.5v15l12-7.5Z',
    pause: 'M8 5v14M16 5v14',
    user: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM15.5 9.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5.5 19.5c1.2-3 3.6-4.5 6.5-4.5s5.3 1.5 6.5 4.5',
  };
  export type IconName = keyof typeof icons;
</script>

<script lang="ts">
  let { name, filled = false }: { name: IconName; filled?: boolean } = $props();
</script>

<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" class={{ filled }}><path d={icons[name]} /></svg>

<style>
  svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .filled { fill: currentColor; }
</style>
