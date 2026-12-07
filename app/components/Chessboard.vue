<script setup lang="ts">
function getCellPrimaryStrength(rowIndex: number, colIndex: number) {
  const rowProgress = (rowIndex - 1) / 11
  const columnProgress = (colIndex - 1) / 7
  const diagonalProgress = rowProgress * 0.55 + (1 - columnProgress) * 0.45
  const isLight = (rowIndex + colIndex) % 2 === 0
  const strongestMix = isLight ? 25 : 8
  const weakestMix = isLight ? 7 : 2

  return `${weakestMix + (strongestMix - weakestMix) * (1 - diagonalProgress)}%`
}

function getCellSaturation(rowIndex: number, colIndex: number) {
  const rowProgress = (rowIndex - 1) / 11
  const columnProgress = (colIndex - 1) / 7
  const colorProgress = Math.max(0, 0.35 + columnProgress * 0.65 - rowProgress * 0.35)

  return 0.06 + colorProgress ** 1.45 * 1.04
}
</script>

<template>
  <div
    class="chessboard pointer-events-none absolute inset-0 overflow-hidden select-none"
    aria-hidden="true"
    inert
  >
    <div class="chessboard-grid">
      <template v-for="rowIndex in 12" :key="`row-${rowIndex}`">
        <div
          v-for="colIndex in 8"
          :key="`cell-${rowIndex}-${colIndex}`"
          class="chessboard-cell"
          :class="{
            'chessboard-cell--light': (rowIndex + colIndex) % 2 === 0,
            'chessboard-cell--dark': (rowIndex + colIndex) % 2 !== 0,
            'chessboard-cell--animated': (rowIndex * 5 + colIndex * 3) % 4 === 0,
            'hidden md:block': colIndex > 4 && colIndex <= 6,
            'hidden lg:block': colIndex > 6,
          }"
          :style="{
            '--cell-primary': getCellPrimaryStrength(rowIndex, colIndex),
            '--cell-saturation': getCellSaturation(rowIndex, colIndex),
            '--pulse-duration': `${12 + (rowIndex * 3 + colIndex * 5) % 9}s`,
            '--pulse-delay': `${-((rowIndex * 7 + colIndex * 2) % 15)}s`,
          }"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.chessboard {
  --board-columns: 4;
  --board-veil: linear-gradient(to bottom, #000 0, #000 32px, #0006 110px, #0003 230px, transparent 430px);
  container-type: inline-size;
  mask-image:
    var(--board-veil),
    linear-gradient(to right, #0002 0%, #0006 38%, #000e 72%, #000 100%);
  mask-composite: intersect;
}

/* One softly masked layer continues the tiles beyond the sharp upper corner. */
.chessboard::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: min(100%, 620px);
  --soft-light: color-mix(in oklab, var(--ui-primary) 17%, transparent);
  --soft-dark: color-mix(in oklab, var(--ui-primary) 5%, transparent);
  --pattern-size: calc(200cqw / var(--board-columns));
  background: conic-gradient(var(--soft-dark) 25%, var(--soft-light) 0 50%, var(--soft-dark) 0 75%, var(--soft-light) 0);
  background-size: var(--pattern-size) var(--pattern-size);
  filter: blur(5px);
  --soft-mask: radial-gradient(ellipse 73% 310px at 42% 225px, #000a 8%, #0006 48%, transparent 100%);
  mask-image: var(--soft-mask);
}

.chessboard-grid {
  display: grid;
  grid-template-columns: repeat(var(--board-columns), minmax(0, 1fr));
  width: 100%;
  mask-image: radial-gradient(ellipse 88% 475px at 94% 0, #000 15%, #000b 39%, #0004 63%, transparent 91%);
}

.chessboard-cell {
  aspect-ratio: 1;
  filter: saturate(var(--cell-saturation));
}

.chessboard-cell--light {
  background-color: color-mix(in oklab, var(--ui-primary) var(--cell-primary), transparent);
}

.chessboard-cell--dark {
  background-color: color-mix(in oklab, var(--ui-primary) var(--cell-primary), transparent);
}

:global(.light .chessboard-cell--light) {
  background-color: color-mix(in oklab, var(--ui-primary) calc(var(--cell-primary) + 5%), var(--ui-bg-muted));
}

:global(.light .chessboard-cell--dark) {
  background-color: color-mix(in oklab, var(--ui-primary) calc(var(--cell-primary) + 4%), var(--ui-bg));
}

.chessboard-cell--animated {
  animation: board-breathe var(--pulse-duration) ease-in-out var(--pulse-delay) infinite both;
}

@keyframes board-breathe {
  0%,
  100% {
    opacity: 0.72;
    filter: saturate(var(--cell-saturation)) brightness(0.96);
  }

  50% {
    opacity: 0.94;
    filter: saturate(var(--cell-saturation)) brightness(1.03);
  }
}

@media (min-width: 48rem) {
  .chessboard {
    --board-columns: 6;
    --board-veil: linear-gradient(to bottom, #000 0, #000d 230px, #0005 420px, transparent 620px);
  }
}

@media (min-width: 64rem) {
  .chessboard {
    --board-columns: 8;
  }

  .chessboard::before {
    mask-image:
      var(--soft-mask),
      radial-gradient(ellipse 22% 13cqw at 48% 17cqw, #0002 0%, #0006 38%, #000 100%);
    mask-composite: intersect;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chessboard-cell--animated {
    animation: none;
  }
}
</style>
