import { maxWorkBytes, type WorkUpload } from "./written-work";

const extensions = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp","application/pdf":"pdf"} as const;
function fileMime(bytes: Buffer): WorkUpload["mime"] | undefined {
  if (bytes.length < 12) return;
  if (bytes.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])) &&
      bytes.subarray(-2).equals(Buffer.from([0xff,0xd9]))) return "image/jpeg";
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return "image/png";
  if (bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP") return "image/webp";
  if (bytes.toString("ascii",0,5)==="%PDF-" && bytes.subarray(-1024).includes(Buffer.from("%%EOF"))) return "application/pdf";
}

export function validateUploads(uploads: WorkUpload[]) {
  let total = 0;
  return uploads.map(upload => {
    const bytes = Buffer.from(upload.data,"base64");
    if (bytes.toString("base64") !== upload.data || fileMime(bytes) !== upload.mime) {
      throw new Error("Прикрепи читаемый JPG, PNG, WebP или PDF.");
    }
    total += bytes.length;
    if (total > maxWorkBytes) throw new Error("Все файлы вместе должны занимать до 2 МБ.");
    const basename = upload.name.replace(/\.[^.]{1,8}$/u,"").replace(/[^\p{L}\p{N} _()-]/gu,"").trim().slice(0,80) || "файл";
    return {...upload,name:`${basename}.${extensions[upload.mime]}`};
  });
}
