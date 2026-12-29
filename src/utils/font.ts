import localFont from "next/font/local";

export const fontPixelta = localFont({
  src: "../../public/fonts/PixeltaRegular-lxoDw.ttf",
  variable: "--font-pixelta",
  preload: true,
  display: "swap",
  weight: "400",
});

export const fontRoboto = localFont({
  src: "../../node_modules/@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2",
  variable: "--font-roboto",
  display: "swap",
  weight: "100 900",
});
