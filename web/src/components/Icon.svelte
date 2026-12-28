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
      'M9.3 13.6C10.5 12.4 11.6 10.7 10.7 9.8C9.5 8.5 7.5 10.8 7 12.6C6.6 13.9 5.8 14.2 4.5 14.5C1.9 15.2 1.4 18.2 3.9 20.8C6.5 23.3 9.6 22.8 10.2 20.2C10.5 18.9 10.7 18.2 11.9 17.8C13.4 17.3 14.8 15.9 13.8 14.9C13.1 14.1 12 14.6 11.1 15.4M8.3 16.4L21.3 3.4M4.9 17.3L7.4 19.8M21.1 3.6L19.5 1.9M19.2 5.5L17.6 3.8M17.3 7.4L15.7 5.8',
    piano: 'M3 5h18v14H3ZM7.5 5v8h3V5M13.5 5v8h3V5M9 13v6M15 13v6',
    metronome: 'M9.5 3h5L19 21H5ZM6.2 16h11.6M12 16l6.5-10',
    pages: 'M8 3h8l4 4v11H8ZM16 3v4h4M4 7v14h12',
    upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
    back: 'M19 12H5M11.5 5.5 5 12l6.5 6.5',
    down: 'm6 9.5 6 6 6-6',
    next: 'm9.5 6 6 6-6 6',
    edit: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8.5 19Z',
    devices: 'M3 5h13v10H3ZM1.5 18.5H12M15 9.5h6.5v11H15ZM18 18h.5',
    shield: 'M12 3l7.5 3v5.5c0 4.5-3 7.8-7.5 9.5-4.5-1.7-7.5-5-7.5-9.5V6ZM9 12l2.2 2.2L15.5 10',
    key: 'M14 9.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12.8 12.5 20 19.7M16.5 16.2l2-2M9.5 9.5h.01',
    inbox: 'M3.5 13 6 5h12l2.5 8v6h-17ZM3.5 13H8.5l1.5 3h4l1.5-3h5',
    users: 'M12.5 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 15c2 .8 3.2 2.5 3.5 5',
    update: 'M20 11.5A8 8 0 0 0 5.6 7.5L4 9.5M4 4.5v5h5M4 12.5a8 8 0 0 0 14.4 4l1.6-2M20 19.5v-5h-5',
    download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19.5h16',
    logout: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
    plus: 'M12 5v14M5 12h14',
    cross: 'M6 6l12 12M18 6 6 18',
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
