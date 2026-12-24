// Options → Experimental LLM Content (settings.llmContent, off by default). Off, the app offers nothing
// of LLMs. A lobby with an LLM in it still says so.

/** True when the player has turned on Experimental LLM Content. */
export const llmOn = settings => settings?.llmContent === true;
