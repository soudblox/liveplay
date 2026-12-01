<!--
  TransportButtons — the "Play Next" + "Stop All Cues" pair.

  Extracted so it can live in PlaybackControls on desktop and in the
  MainWorkspace bottom bar on phones. Preserves v2.6.0's wait-before-next
  countdown badge and project-wide stopAllFadeMs panicStop().
-->
<template>
  <div class="transport-buttons">
    <button
      class="control-btn play-next-btn"
      :class="{ 'has-next': !!effectiveNextUuid }"
      @click="handlePlayNext"
      :disabled="!effectiveNextUuid"
      :title="playNextTooltip"
      :aria-label="playNextTooltip"
    >
      <span class="material-symbols-rounded">fast_forward</span>
      <span class="control-btn__label">{{ t('controls.playNext') }}</span>
      <span v-if="nextInSeconds !== null" class="next-in-badge">
        {{ t('controls.nextIn', { seconds: nextInSeconds }) }}
      </span>
    </button>
    <button
      class="control-btn panic-btn"
      :class="{ 'panic-btn--idle': activeCues.size === 0 && !previewingItem }"
      @click="handlePanic"
      :title="stopAllTooltip"
      :aria-label="stopAllTooltip"
    >
      <span class="icon">⚠</span>
      <span class="control-btn__label">{{ t('playback.panic') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { AudioItem } from '~/types/project';
import { formatKeyLabel } from '~/composables/useCartHotkeys';

const { activeCues, panicStop, nextItemOverrideUuid, autoNextItemUuid, setNextItem, playCue, triggerGroup } = useAudioEngine();
const { findItemByUuid, previewItemUuid, advancePending } = useProject();
const { playbackMappings } = useCartHotkeys();
const { t } = useLocalization();

const nowMs = ref(Date.now());
let nowTimer: ReturnType<typeof setInterval> | null = null;
watch(advancePending, (p) => {
  if (p && !nowTimer) nowTimer = setInterval(() => { nowMs.value = Date.now(); }, 200);
  if (!p && nowTimer) { clearInterval(nowTimer); nowTimer = null; }
}, { immediate: true });
onBeforeUnmount(() => { if (nowTimer) clearInterval(nowTimer); });
const nextInSeconds = computed(() => {
  const p = advancePending.value;
  if (!p) return null;
  return Math.max(0, Math.ceil((p.dueAt - nowMs.value) / 1000));
});

const previewingItem = computed(() => {
  const uuid = previewItemUuid.value;
  return uuid ? findItemByUuid(uuid) : null;
});

const effectiveNextUuid = computed(() => nextItemOverrideUuid.value ?? autoNextItemUuid.value);

const playNextTooltip = computed(() => {
  const binding = playbackMappings.value['play-next'];
  const shortcut = binding ? formatKeyLabel(binding) : '';
  return shortcut ? `${t('controls.playNext')} (${shortcut})` : t('controls.playNext');
});

const stopAllTooltip = computed(() => {
  const binding = playbackMappings.value['stop-all'];
  const shortcut = binding ? formatKeyLabel(binding) : '';
  return shortcut ? `${t('playback.panic')} (${shortcut})` : t('playback.panic');
});

const handlePanic = () => {
  panicStop();
};

const handlePlayNext = () => {
  const uuid = effectiveNextUuid.value;
  if (!uuid) return;
  const item = findItemByUuid(uuid);
  if (!item) return;
  if (nextItemOverrideUuid.value) setNextItem(null);
  if (item.type === 'audio') playCue(item as AudioItem);
  else if (item.type === 'group') triggerGroup(item);
};
</script>

<style scoped>
.transport-buttons {
  display: flex;
  gap: var(--spacing-sm);
}

.control-btn {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-md) var(--spacing-lg);
  background-color: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--border-radius-md);
  font-weight: 500;
  color: var(--color-text-primary);
  cursor: pointer;

  @media (any-hover: hover) and (any-pointer: fine) {
    &:hover:not(:disabled) {
      background-color: var(--color-surface-hover);
      border-color: var(--color-accent);
    }
  }

  &:disabled {
    opacity: 0.5;
  }
}

.play-next-btn {
  color: var(--color-text-secondary);

  &.has-next {
    background-color: var(--color-warning);
    border-color: var(--color-warning);
    color: black;
    font-weight: 600;

    @media (any-hover: hover) and (any-pointer: fine) {
      &:hover:not(:disabled) {
        background-color: var(--color-warning);
        border-color: var(--color-warning);
        filter: brightness(0.88);
      }
    }
  }
}

.next-in-badge {
  margin-left: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.2);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
}

.panic-btn {
  background-color: var(--color-danger);
  border-color: var(--color-danger);
  color: white;
  font-weight: 600;

  @media (any-hover: hover) and (any-pointer: fine) {
    &:hover:not(:disabled) {
      background-color: var(--color-danger);
      border-color: var(--color-danger);
      filter: brightness(0.85);
    }
  }
}

.panic-btn--idle {
  opacity: 0.5;
}

.icon {
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (any-pointer: coarse) {
  .control-btn:active:not(:disabled) {
    border-color: var(--color-accent);
  }
}

@media (max-width: 767px), (max-width: 1024px) and (any-pointer: coarse), (max-height: 559px) and (any-pointer: coarse) {
  .panic-btn--idle {
    opacity: 1;
  }
  .transport-buttons {
    gap: var(--lp-sep);
  }
}
</style>
