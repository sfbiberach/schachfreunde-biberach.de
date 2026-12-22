<script setup lang="ts">
const props = defineProps({
  accent: { type: String, required: true },
  accentName: { type: String, required: true },
  board: { type: String, default: undefined },
  description: { type: String, required: true },
  eyebrow: { type: String, required: true },
  format: { type: String, required: true },
  image: { type: String, default: undefined },
  imageAlt: { type: String, default: undefined },
  imagePosition: { type: String, default: undefined },
  meta: { type: String, default: undefined },
  title: { type: String, required: true },
})

const isPortrait = computed(() => props.format === 'portrait')
const isSquare = computed(() => props.format === 'square')
const isTall = computed(() => isPortrait.value || isSquare.value)
const hasImage = computed(() => Boolean(props.image))
// Keep previously signed cards stable when changing the directory layout.
const teamBoard = computed(() => props.board === 'teams' || props.board === 'teams-v2')
const clubSquare = computed(() => props.board === 'club-v3' && isSquare.value)
const crestSize = computed(() => {
  if (clubSquare.value) {
    return '116px'
  }
  if (props.board === 'teams') {
    return '132px'
  }
  return teamBoard.value ? '98px' : '64px'
})
const boardColumns = 8
// Fall back to the original geometry for previously shared image URLs.
const squareBoard = computed(() => props.board === 'square' || isTall.value || props.format === 'thumbnail')
const boardSquareSize = computed(() => squareBoard.value ? 135 : 150)
const boardRows = computed(() => squareBoard.value ? 8 : 4)
const tiles = computed(() => Array.from({ length: boardRows.value * boardColumns }, (_, index) => index))

// Use the home chessboard’s eight files and diagonal fade without CSS masks or animation.
function boardTileBackground(tile: number) {
  const row = Math.floor(tile / boardColumns)
  const column = tile % boardColumns
  const x = column / (boardColumns - 1)
  const light = (row + column) % 2 === 0
  const strength = light ? 0.31 : 0.09
  const fade = 0.14 + 0.86 * x ** 1.75
  // Sample the fade once per rank so each square has one consistent tone.
  const y = (row + 0.5) / boardRows.value
  const visibility = y < 0.28
    ? 1 - 0.24 * y / 0.28
    : y < 0.73
      ? 0.76 - 0.63 * (y - 0.28) / 0.45
      : 0.13 * (1 - y) / 0.27
  const alpha = Math.round(255 * strength * fade * visibility).toString(16).padStart(2, '0')
  return props.accent + alpha
}

const boardStyle = computed(() => ({
  position: 'absolute' as const,
  zIndex: 0,
  right: hasImage.value && !isTall.value ? '48%' : '0',
  top: '0',
  width: `${boardSquareSize.value * boardColumns}px`,
  height: `${boardSquareSize.value * boardRows.value}px`,
}))

const contentStyle = computed(() => ({
  display: 'flex',
  flexDirection: 'column' as const,
  justifyContent: 'flex-end',
  position: 'relative' as const,
  zIndex: 3,
  boxSizing: 'border-box' as const,
  width: hasImage.value && !isTall.value ? '52%' : '100%',
  height: '100%',
  padding: clubSquare.value ? '104px' : isPortrait.value ? '76px 76px 112px' : isSquare.value ? '68px' : '56px 64px 64px',
}))

const imageStyle = computed(() => ({
  position: 'absolute' as const,
  zIndex: 1,
  objectFit: 'cover' as const,
  objectPosition: props.imagePosition || 'center',
  ...(isTall.value
    ? { left: '0', top: '0', width: '100%', height: '44%' }
    : { right: '0', top: '0', width: '48%', height: '100%' }),
}))

const tallImageContentBackdropStyle = computed(() => ({
  position: 'absolute' as const,
  zIndex: 2,
  left: '0',
  right: '0',
  bottom: '0',
  top: '44%',
  backgroundImage: 'linear-gradient(180deg, rgba(24,24,27,0) 0%, #18181b 26%)',
}))

const titleSize = computed(() => {
  if (clubSquare.value) {
    const length = props.title.length
    if (length <= 13) {
      return 126
    }
    if (length <= 16) {
      return 102
    }
    if (length <= 36) {
      return 76
    }
    return length <= 58 ? 68 : 58
  }
  if (isTall.value) {
    return hasImage.value ? 56 : 68
  }
  if (hasImage.value) {
    return props.title.length > 60 ? 40 : props.title.length > 40 ? 46 : 54
  }
  return props.title.length > 52 ? 59 : props.title.length > 36 ? 70 : 82
})

const titleStyle = computed(() => ({
  color: '#ffffff',
  fontFamily: 'Lora, serif',
  fontSize: `${titleSize.value}px`,
  fontWeight: 700,
  letterSpacing: '-0.025em',
  lineHeight: 1.14,
  margin: '0',
  maxWidth: !hasImage.value && !isTall.value ? '910px' : undefined,
}))
</script>

<template>
  <div
    :style="{
      position: 'relative',
      display: 'flex',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      backgroundColor: '#18181b',
      color: '#ffffff',
      fontFamily: 'Geist, sans-serif',
    }"
  >
    <div :style="boardStyle">
      <div
        v-for="tile in tiles"
        :key="tile"
        :style="{
          position: 'absolute',
          left: `${(tile % boardColumns) * boardSquareSize}px`,
          top: `${Math.floor(tile / boardColumns) * boardSquareSize}px`,
          width: `${boardSquareSize}px`,
          height: `${boardSquareSize}px`,
          backgroundColor: boardTileBackground(tile),
        }"
      />
    </div>

    <img v-if="image" :src="image" :alt="imageAlt || ''" :style="imageStyle">
    <div v-if="image && isTall" :style="tallImageContentBackdropStyle" />

    <div :style="contentStyle">
      <div :style="{ display: 'flex', alignItems: 'center', marginBottom: isTall && !clubSquare ? '44px' : 'auto' }">
        <img src="/favicon.svg" alt="" :style="{ width: crestSize, height: crestSize, marginRight: clubSquare ? '36px' : teamBoard ? '28px' : '18px' }">
        <span :style="{ fontSize: clubSquare ? '58px' : teamBoard ? '44px' : '32px', fontWeight: 700, letterSpacing: '-0.02em' }">SF HN-Biberach</span>
      </div>

      <div :style="{ display: 'flex', alignItems: 'center', marginBottom: '20px' }">
        <span :style="{ width: '34px', height: '5px', borderRadius: '9px', backgroundColor: accent, marginRight: '14px' }" />
        <span :style="{ color: '#e4e4e7', fontSize: clubSquare ? '34px' : '24px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }">
          {{ eyebrow }}
        </span>
      </div>

      <h1 class="og-card-title" :style="titleStyle">
        {{ title }}
      </h1>
      <p
        :style="{
          color: '#d4d4d8',
          fontSize: clubSquare ? '46px' : isTall ? '32px' : '29px',
          lineHeight: 1.32,
          margin: '26px 0 0',
          maxWidth: '1020px',
        }"
      >
        {{ meta || description }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.og-card-title {
  font-family: Lora, serif;
  font-weight: 700;
}
</style>
