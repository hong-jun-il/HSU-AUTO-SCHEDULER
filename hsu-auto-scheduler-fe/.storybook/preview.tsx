import type { Preview } from "@storybook/nextjs-vite";
import "../src/styles/globals.css";
import "./preview.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    backgrounds: {
      options: {
        app: { name: "app", value: "#f8f8f8" },
        white: { name: "white", value: "#ffffff" },
      },
    },
    initialGlobals: {
      backgrounds: { value: "app" },
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: "todo",
    },
  },
};

export default preview;
