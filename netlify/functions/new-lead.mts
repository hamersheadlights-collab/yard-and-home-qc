import { receive } from "../lib/core.mts";
import { live } from "../lib/env.mts";
// Runs after Netlify accepts a form submission and its spam check passes.
export default {
  async formSubmitted(event: { data: Record<string, string> }) {
    console.log("Lead result:", await receive(live(), event.data ?? {}));
  },
};
