import { legacyBook } from "../content/book";

export async function verifyBook(bytes:ArrayBuffer,expected=legacyBook.digest) {
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  if(hex!==expected)throw new Error("Файл книги загружен не полностью или не соответствует выбранной редакции. Обнови страницу.");
  return bytes;
}
