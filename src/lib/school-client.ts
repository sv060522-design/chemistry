export async function schoolApi<T>(route:"classroom"|"student"|"practice"|"work",data:object):Promise<T> {
  const response=await fetch(`/api/${route}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store"});
  const json=await response.json();
  if(!response.ok)throw new Error(json.error ?? "Не удалось выполнить действие.");
  return json as T;
}
export function schoolError(error:unknown) {
  return error instanceof Error ? error.message : "Не удалось выполнить действие.";
}
