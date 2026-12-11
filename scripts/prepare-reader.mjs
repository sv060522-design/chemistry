import { copyFileSync, mkdirSync } from "node:fs";

const root=new URL("../",import.meta.url);
mkdirSync(new URL("public/reader/",root),{recursive:true});
copyFileSync(new URL("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",root),new URL("public/reader/pdf.worker.min.mjs",root));
