import { themes as prismThemes } from "prism-react-renderer";
import type { Config } from "@docusaurus/types";
import type * as Preset from "@docusaurus/preset-classic";

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const repoUrl = "https://github.com/EveryVoiceTTS/SpeechRecorder";

const config: Config = {
  title: "EveryVoice SpeechRecorder",
  tagline:
    "Documentation for running and developing the EveryVoice SpeechRecorder",
  favicon: "img/favicon.ico",

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  // Planned home of the docs (2026-12-02); the app links here (core/docs.ts).
  // TODO: host the site at this address.
  url: "https://speech-recorder.everyvoice.ca",
  baseUrl: "/",

  onBrokenLinks: "throw",

  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },

  presets: [
    [
      "classic",
      {
        docs: {
          // Serve the docs at the site root; there is no separate landing page.
          routeBasePath: "/",
          sidebarPath: "./sidebars.ts",
          editUrl: `${repoUrl}/tree/main/docs/`,
        },
        blog: false,
        theme: {
          customCss: "./src/css/custom.css",
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    // Shown on every page until the first release (added 2026-12-09).
    // TODO: remove once SpeechRecorder is ready for communities to use.
    announcementBar: {
      id: "under-construction",
      content:
        "🚧 The EveryVoice SpeechRecorder and this documentation are under construction. Things may change or not work yet.",
      isCloseable: false,
    },
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: "EveryVoice SpeechRecorder",
      // The same graphic_eq icon as the app (SpeechRecorderUI/public/favicon.svg).
      logo: { alt: "", src: "img/logo.svg" },
      items: [
        {
          type: "docSidebar",
          sidebarId: "docsSidebar",
          position: "left",
          label: "Docs",
        },
        {
          href: repoUrl,
          label: "GitHub",
          position: "right",
        },
      ],
    },
    footer: {
      style: "dark",
      copyright: `Copyright © ${new Date().getFullYear()} National Research
Council Canada. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ["bash", "sql", "yaml", "toml"],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
