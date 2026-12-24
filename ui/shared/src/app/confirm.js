// Asking the player before something that can't be undone. In place of the browser's confirm(), whose box
// a controller can't answer.
import { shallowRef } from 'vue';

/** What is asked now: { text, answer }, or null. ConfirmDialog.vue shows it. */
export const asking = shallowRef(null);

/** Asks, and gives whether the player said yes. A question that another takes the place of is a no. */
export function confirmed(text) {
  asking.value?.answer(false);
  return new Promise(resolve => {
    const question = { text, answer: yes => { if (asking.value === question) asking.value = null; resolve(yes); } };
    asking.value = question;
  });
}
