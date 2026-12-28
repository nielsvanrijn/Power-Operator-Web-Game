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
.desk-dialog { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.14), 0 24px 70px -10px rgb(0 0 0 / 0.8); }
.desk-dialog::backdrop { background: rgb(10 10 11 / 0.66); }
</style>
