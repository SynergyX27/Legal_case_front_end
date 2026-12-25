// The server stores one attachment per message. Keep each request id stable on
// retry so a lost response cannot create a duplicate message.
export type UploadAttempt={id:string;body:string};
export async function uploadChatFiles<T extends object>(
 files:readonly T[], caption:string, attempts:Map<T,UploadAttempt>, makeId:()=>string,
 upload:(file:T,body:string,id:string)=>Promise<void>, completed:(file:T,body:string)=>void
){
 let first=true;
 for(const file of files){
  let attempt=attempts.get(file);
  if(!attempt){attempt={id:makeId(),body:first?caption:""};attempts.set(file,attempt);}
  await upload(file,attempt.body,attempt.id);
  attempts.delete(file);
  completed(file,attempt.body);
  first=false;
 }
}
