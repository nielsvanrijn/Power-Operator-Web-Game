<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

defineProps<{ labelledby: string }>()
const emit = defineEmits<{ cancel: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" class="desk-dialog panel m-auto w-[min(34rem,calc(100vw-1.5rem))] overflow-visible text-default" :aria-labelledby="labelledby" @cancel.prevent="emit('cancel')">
    <div class="p-5 sm:p-7">
      <slot />
    </div>
  </dialog>
</template>

<style>
.desk-dialog { box-shadow: inset 0 0 0 1px var(--plate-edge), 0 30px 80px -10px rgb(0 0 0 / 0.8); }
.desk-dialog::backdrop { background: rgb(8 13 12 / 0.72); }
</style>
