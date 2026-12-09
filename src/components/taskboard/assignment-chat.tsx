import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Message = { id: string; authorId: string; authorName: string; body: string; sentAt: string };
type History = { messages: Message[]; hasOlder: boolean };

function mergeMessages(existing: Message[], incoming: Message[]) {
  const byId = new Map([...existing, ...incoming].map(message => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
}

function PrivateThread({ assignmentId, member,userId, canSend }: {
  member:string;
  assignmentId: string;
  userId: string;
  canSend: boolean;
}) {
  const url = "/taskboard/assignments/" + encodeURIComponent(assignmentId) + "/private/"+encodeURIComponent(member)+"/messages";
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const draftRequest = useRef<{ body: string; clientId: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const markedRead = useRef("");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let initial = true;
    let queued = false;
    async function refresh() {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const result = await api<History>(url);
        if (!active) return;
        setMessages(current => mergeMessages(current, result.messages));
        if (initial) setOlder(result.hasOlder);
        initial = false;
        setLoadError("");
      } catch (error) {
        if (!active) return;
        if ([401, 403, 404].includes((error as { status?: number }).status ?? 0)) {
          setMessages([]);
          setOlder(false);
        }
        setLoadError((error as Error).message);
      } finally {
        if (active) setLoading(false);
        inFlight = false;
        if (active && queued) { queued = false; void refresh(); }
      }
    }
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    window.addEventListener("legalflow-assignment-chat", refresh);
    return () => {
      active = false;
      window.removeEventListener("legalflow-assignment-chat", refresh);
      window.clearInterval(timer);
    };
  }, [url]);

  const latestMessageId = messages.at(-1)?.id;
  useEffect(() => {
    if (stickToBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!latestMessageId) return;
    const through = latestMessageId;
    function markRead() {
      if (document.visibilityState !== "visible" || markedRead.current === through) return;
      markedRead.current = through;
      void api(url + "/read", { method: "POST", body: { through } }).catch(() => {
        if (markedRead.current === through) markedRead.current = "";
      });
    }
    markRead();
    document.addEventListener("visibilitychange", markRead);
    const retry = window.setInterval(markRead, 15000);
    return () => {
      document.removeEventListener("visibilitychange", markRead);
      window.clearInterval(retry);
    };
  }, [latestMessageId, url]);

  async function loadOlder() {
    if (paging || !messages[0]) return;
    setPaging(true);
    setActionError("");
    try {
      const result = await api<History>(url + "?" + new URLSearchParams({ before: messages[0].id }));
      stickToBottom.current = false;
      setMessages(current => mergeMessages(current, result.messages));
      setOlder(result.hasOlder);
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setPaging(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!canSend || !body || sending) return;
    if (draftRequest.current?.body !== body) draftRequest.current = { body, clientId: crypto.randomUUID() };
    setSending(true);
    setActionError("");
    try {
      const message = await api<Message>(url, { method: "POST", body: draftRequest.current });
      draftRequest.current = null;
      stickToBottom.current = true;
      setMessages(current => mergeMessages(current, [message]));
      setDraft("");
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="tb-panel space-y-4" aria-label="Assignment chat">
      <div>
        <h3>Assignment chat</h3>
        <p className="text-muted-foreground">Private property conversation with the office and authorized participants.</p>
      </div>
      {older && <Button type="button" variant="outline" size="sm" disabled={paging} onClick={loadOlder}>
        {paging ? "Loading…" : "Load older messages"}
      </Button>}
      {loadError && <p role="alert" className="text-destructive">{loadError}</p>}
      <div ref={log} aria-label="Messages" tabIndex={0}
        className="max-h-80 min-h-24 space-y-3 overflow-y-auto rounded-xl bg-muted/30 p-3"
        onScroll={event => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 32;
        }}>
        {loading && <p role="status">Loading messages…</p>}
        {!loading && !loadError && !messages.length && <p className="text-muted-foreground">No messages yet.</p>}
        {messages.map(message => (
          <article key={message.id} className={`w-fit max-w-[90%] rounded-xl border px-3 py-2 ${message.authorId === userId ? "ml-auto bg-primary/10" : "bg-card"}`}>
            <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <strong>{message.authorId === userId ? "You" : message.authorName}</strong>
              <time dateTime={message.sentAt} className="text-muted-foreground">{new Date(message.sentAt).toLocaleString()}</time>
            </div>
            <p className="whitespace-pre-wrap break-words">{message.body}</p>
          </article>
        ))}
      </div>
      {canSend && (
        <form onSubmit={event => { event.preventDefault(); void send(); }}>
          <label>Message
            <textarea rows={3} value={draft} maxLength={4000} disabled={sending}
              onChange={event => setDraft(event.target.value)} />
          </label>
          <Button disabled={!draft.trim() || sending || !!loadError}>
            <Send size={15} /> {sending ? "Sending…" : "Send message"}
          </Button>
        </form>
      )}
      {actionError && <p role="alert" className="text-destructive">{actionError}</p>}
    </section>
  );
}

type Row={assignment:string;member:string;name:string;title:string;address:string;unread:number};
export function AssignmentChat({assignmentId,userId,canSend}:{assignmentId?:string;userId:string;canSend:boolean}){
 const [q,search]=useState(""),[rows,list]=useState<Row[]>([]),[key,choose]=useState(""),[error,fail]=useState("");
 useEffect(()=>{let active=true,rev=0;async function load(){const n=++rev;try{const r=await api<Row[]>("/taskboard/inbox?"+new URLSearchParams({q,...(assignmentId?{assignment:assignmentId}:{})}));if(active&&n===rev){list(r);fail("");}}catch(e){if(active&&n===rev){list([]);fail((e as Error).message);}}}
 const initial=setTimeout(load,100),timer=setInterval(()=>{if(!document.hidden)void load()},5000);
 window.addEventListener("legalflow-assignment-chat",load);return()=>{active=false;clearInterval(timer);clearTimeout(initial);window.removeEventListener("legalflow-assignment-chat",load);};},[q,userId,assignmentId]);
 const thread=rows.find(r=>JSON.stringify([r.assignment,r.member])===key) || (assignmentId && rows.length===1?rows[0]:undefined);
 return <section className="tb-panel space-y-3"><h3>Property inbox</h3><label>Find crew, address or message<input value={q} maxLength={200} onChange={e=>search(e.target.value)}/></label>
 {error && <p role="alert">{error}</p>}<div className="max-h-56 overflow-y-auto">{rows.map(r=><Button variant="outline" key={JSON.stringify([r.assignment,r.member])} onClick={()=>choose(JSON.stringify([r.assignment,r.member]))}>{r.name} · {r.address||r.title}{r.unread>0 && " · "+r.unread+" unread"}</Button>)}</div>
 {thread && <PrivateThread key={JSON.stringify([thread.assignment,thread.member])} assignmentId={thread.assignment} member={thread.member} userId={userId} canSend={canSend}/>}</section>;
}
