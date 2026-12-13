import { legacyBook } from "../content/book";

export async function verifyBook(bytes:ArrayBuffer,expected=legacyBook.digest) {
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  if(hex!==expected)throw new Error("Эта версия отличается от книги в оглавлении. Выбери исходное издание.");
  return bytes;
}

// One optional device copy per profile. No book bytes in the account backup or localStorage.
export function deviceBook(scope:string,write?:Blob|null):Promise<Blob|undefined> {
  return new Promise((resolve,reject)=>{
    const db=indexedDB.open("chemistry.books",1);
    db.onupgradeneeded=()=>db.result.createObjectStore("editions");
    db.onerror=()=>reject(db.error);
    db.onsuccess=()=>{
      const tx=db.result.transaction("editions",write===undefined?"readonly":"readwrite");
      const store=tx.objectStore("editions");
      const key=scope+"-"+legacyBook.digest;
      const request=write===undefined?store.get(key):write===null?store.delete(key):store.put(write,key);
      tx.oncomplete=()=>{db.result.close();resolve(write===undefined?request.result:undefined);};
      tx.onabort=()=>{db.result.close();reject(tx.error);};
    };
  });
}
