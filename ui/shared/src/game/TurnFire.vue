<script setup>
// The fire under the portrait of the player whose turn it is: flame tongues rising from beneath the
// avatar and up its sides, with sparks, drawn as the mana orbs' flames are (style.css .turnfire).
// It sits behind the portrait's face. Still, without sparks, with reduce motion.
</script>

<template>
  <div class="turnfire" aria-hidden="true">
    <span v-for="k in 7" :key="'t' + k" class="tongue" /><i v-for="k in 9" :key="'s' + k" />
  </div>
</template>
