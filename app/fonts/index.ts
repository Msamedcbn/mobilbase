import localFont from "next/font/local";

// Dosyalar projede durur: derleme sırasında Google Fonts'tan indirmek, Google
// uzantısız bir dosya adresi döndürdüğünde derlemeyi düşürüyordu.
// Latin ve Latin Extended karakterlerini içerirler; Türkçe harfler bunlara dahildir.
export const appSans = localFont({ src: "./Outfit.woff2", weight: "400 800", variable: "--font-app-sans" });
export const appMono = localFont({ src: "./JetBrainsMono.woff2", weight: "400 700", variable: "--font-app-mono" });
