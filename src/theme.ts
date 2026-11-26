import { createTheme, type MantineColorsTuple } from "@mantine/core";

const oxford: MantineColorsTuple = [
  "#eef3f9",
  "#dbe4f0",
  "#b5c7e0",
  "#8ca7cf",
  "#698cc1",
  "#537bb8",
  "#4772b4",
  "#38609e",
  "#2e558f",
  "#1b365d",
];

export const alderbrookTheme = createTheme({
  primaryColor: "oxford",
  primaryShade: { light: 9, dark: 5 },
  colors: {
    oxford,
  },
  fontFamily:
    "var(--font-ibm-plex-sans), -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
  fontFamilyMonospace:
    "var(--font-ibm-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  headings: {
    fontFamily:
      "var(--font-ibm-plex-sans), -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    fontWeight: "600",
    sizes: {
      h1: { fontSize: "1.625rem", lineHeight: "1.25" },
      h2: { fontSize: "1.25rem", lineHeight: "1.3" },
      h3: { fontSize: "1.05rem", lineHeight: "1.35" },
      h4: { fontSize: "0.95rem", lineHeight: "1.4" },
    },
  },
  defaultRadius: "sm",
  shadows: {
    xs: "0 1px 2px rgba(15, 23, 42, 0.05)",
    sm: "0 1px 3px rgba(15, 23, 42, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04)",
    md: "0 4px 12px rgba(15, 23, 42, 0.08)",
  },
  components: {
    Paper: {
      defaultProps: {
        withBorder: true,
        radius: "sm",
      },
    },
    Table: {
      defaultProps: {
        highlightOnHover: true,
        verticalSpacing: "sm",
        horizontalSpacing: "md",
      },
    },
    Badge: {
      defaultProps: {
        radius: "sm",
        variant: "light",
      },
    },
    Button: {
      defaultProps: {
        radius: "sm",
      },
    },
    Drawer: {
      defaultProps: {
        position: "right",
        size: "md",
        overlayProps: { backgroundOpacity: 0.35, blur: 0 },
      },
    },
    Modal: {
      defaultProps: {
        centered: true,
        overlayProps: { backgroundOpacity: 0.35, blur: 0 },
      },
    },
  },
});
