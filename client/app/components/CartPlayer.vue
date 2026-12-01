<template>
  <div class="cart-player" ref="cartPlayerRef" :class="{ 'show-mode': showMode }">
    <div class="cart-header">
      <div class="cart-title">
        <h2>{{ t('cart.title') }}</h2>
        <TabStrip v-if="cartPages.length <= 1" kind="cart" />
      </div>
      <div class="cart-header-actions">
        <Btn
          icon="grid_view"
          :text="t('cart.showEmptySlots')"
          :aria-label="t('cart.showEmptySlots')"
          class="cart-empty-toggle"
          :class="{ 'cart-empty-toggle--on': showEmptySlots }"
          @click="showEmptySlots = !showEmptySlots"
        />
        <PaneControls v-if="!isTabWindow && hasElectron" pane="cart" :in-window="isDetachedWindow" :divided="false" />
      </div>
    </div>

    <TabStrip v-if="cartPages.length > 1" kind="cart" />

    <div class="cart-grid lp-scroll-fade" :style="{ gridTemplateColumns: `repeat(${columns}, 1fr)` }">
      <CartSlot
        v-for="position in visiblePositions"
        :key="activeCartPage.slotBase + position"
        :slot="activeCartPage.slotBase + position"
        :position="position"
        :max-slot="activeCartPage.slotBase + activeCartPage.size - 1"
        :item="getCartItem(activeCartPage.slotBase + position)"
        :keyLabel="keyLabelFor(activeCartPage.slotBase + position, position)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AudioItem } from '~/types/project';
import { formatKeyLabel } from '~/composables/useCartHotkeys';
import { shouldIgnoreHotkey } from '~/utils/hotkeyGuard';
import PaneControls from './PaneControls.vue';
import TabStrip from './TabStrip.vue';
import Btn from './Btn.vue';
import { useCompactLayout } from '~/composables/useCompactLayout';

const props = defineProps<{
  isDetachedWindow?: boolean;
}>();

// A cart page popped out on its own (#74) loads as ?cartWindow=1&cartPage=<id>;
// the detached cart pane is ?cartWindow=1 alone.
const isTabWindow = import.meta.client
  && new URLSearchParams(window.location.search).has('cartPage');

const { currentProject, requestDeleteFromKeyboard } = useProject();
const { getCartItem } = useCartItems();
const { keyMappings, pinnedKeys, mount: mountHotkeys, unmount: unmountHotkeys } = useCartHotkeys();
const { cartPages, activeCartPage } = useShowTabs();
const { t } = useLocalization();
const { uiMode } = useUiMode();
const showMode = computed(() => uiMode.value === 'playback');
const hasElectron = import.meta.client && !!(window as any).electronAPI;
const { isCoarse } = useCompactLayout();
const showEmptySlots = useState('lp.cart.showEmpty', () => false);
const visiblePositions = computed(() => {
  const all = Array.from({ length: activeCartPage.value.size }, (_, i) => i);
  if (!isCoarse.value || showEmptySlots.value) return all;
  const filled = all.filter(pos => !!getCartItem(activeCartPage.value.slotBase + pos));
  return filled.length > 0 ? filled : all;
});

const cartPlayerRef = ref<HTMLElement | null>(null);
const columns = ref(2);

// Watch for resize and adjust grid columns
const updateGridColumns = () => {
  if (!cartPlayerRef.value) return;

  const width = cartPlayerRef.value.offsetWidth;
  const size = activeCartPage.value.size;
  const byWidth = width < 800 ? 2 : width < 1100 ? 3 : 4;
  // Never wider than a square grid of this many carts. Pages over 16 can use a
  // wide window's extra room, so 64 carts isn't a very long scroll.
  const square = Math.ceil(Math.sqrt(size));
  columns.value = size <= 16
    ? Math.min(byWidth, square)
    : Math.min(square, Math.max(byWidth, Math.floor(width / 170)));
};
watch(() => activeCartPage.value.size, updateGridColumns);

// A cart's own pinned key if it has one, else its position's key on this page.
// Pins are kept by slot (a cart moved keeps its key; see useCartHotkeys).
const keyLabelFor = (slot: number, position: number): string => {
  const binding = pinnedKeys.value[String(slot)] || keyMappings.value[position];
  return binding ? formatKeyLabel(binding) : '';
};

// In the detached cart window there's no MainWorkspace to own the global
// DEL key, so handle it here. (In the attached layout MainWorkspace already
// does — adding it there too would double-fire.) Same rule as there for
// which keys belong to the control with focus, and the same Show Mode lock.
const handleCartKeydown = (e: KeyboardEvent) => {
  if (e.key !== 'Delete' && e.key !== 'Backspace') return;
  if (showMode.value || shouldIgnoreHotkey(e) || !currentProject.value) return;
  if (requestDeleteFromKeyboard()) e.preventDefault();
};

onMounted(() => {
  if (import.meta.client) {
    // Only in the detached window, which has no MainWorkspace to own them.
    // In the attached layout the workspace mounts these, so the transport keys
    // survive this pane being closed, collapsed or popped out.
    //
    // Never MIDI, though. Each window that mounts it hears every message, so
    // one GO fired twice and a slot trigger fired a different cart in each
    // window. The main window always exists while this one does, and its
    // workspace is the one owner.
    if (props.isDetachedWindow) mountHotkeys();
    // Initial setup
    updateGridColumns();
    if (props.isDetachedWindow) window.addEventListener('keydown', handleCartKeydown);

    // Watch for resize
    const resizeObserver = new ResizeObserver(() => {
      updateGridColumns();
    });

    if (cartPlayerRef.value) {
      resizeObserver.observe(cartPlayerRef.value);
    }

    onUnmounted(() => {
      if (props.isDetachedWindow) {
        unmountHotkeys();
        window.removeEventListener('keydown', handleCartKeydown);
      }
      resizeObserver.disconnect();
    });
  }
});
</script>

<style scoped>
.cart-player {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--color-background);
}

.cart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-sm);
  padding: 0 var(--spacing-lg);
  /* One fixed height for all three pane headers, so they line up side by
     side whatever buttons each carries (or hides in Show Mode). */
  height: 60px;
  flex: 0 0 auto;
  box-sizing: border-box;
  border-bottom: 1px solid var(--color-border);
  background-color: var(--color-surface);
}

.cart-header h2 {
  font-size: 18px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}


.cart-grid {
  flex: 1;
  display: grid;
  grid-auto-rows: minmax(100px, 1fr);
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
  overflow-y: auto;
  align-content: start;
}

.cart-title {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  min-width: 0;
}

/* Show Mode — taller cart tiles so the enlarged play/stop controls and
   3-line names have room to breathe on a touch screen. */
.cart-player.show-mode .cart-grid {
  grid-auto-rows: minmax(150px, 1fr);
}

.cart-header-actions {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.cart-empty-toggle {
  display: none;
}

.cart-empty-toggle--on {
  border-color: var(--color-accent) !important;
  color: var(--color-accent) !important;
}

@media (max-width: 767px), (max-width: 1024px) and (any-pointer: coarse), (max-height: 559px) and (any-pointer: coarse) {
  .cart-header {
    height: auto;
    min-height: var(--lp-panel-header-h);
    padding: 0 var(--spacing-sm);
  }
  .cart-title h2,
  .cart-header-actions :deep(.pane-controls) {
    display: none;
  }
  .cart-header-actions {
    margin-inline-start: auto;
  }
  .cart-empty-toggle {
    display: flex;
  }
  .cart-header-actions :deep(.btn) {
    width: var(--lp-tap);
    height: var(--lp-tap);
    min-height: var(--lp-tap);
    padding: 0;
    justify-content: center;
  }
  .cart-header-actions :deep(.btn > span:not(.material-symbols-rounded)) {
    display: none;
  }
  .cart-header-actions :deep(.btn .material-symbols-rounded) {
    font-size: var(--lp-tap-icon);
  }
  .cart-grid {
    grid-auto-rows: minmax(var(--lp-cart-row-h), 1fr);
    gap: var(--spacing-sm);
    padding: var(--spacing-sm);
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }
}
</style>
