// "use client";

// import { useEffect, useId, useRef, useState } from "react";
// import type { FormEvent, KeyboardEvent } from "react";
// import axios from "axios";
// import {
//   Network, X, Send, MessageCircle, Minus, Plus, MessageSquare,
//   Trash2, PanelLeftClose, PanelLeftOpen, LoaderCircle,
//   MoreHorizontal, Pencil, AlertTriangle, Sparkles, RefreshCw,
//   ArrowUpRight, LogIn,
// } from "lucide-react";
// import ReactMarkdown from "react-markdown";
// import remarkGfm from "remark-gfm";
// import type { Element, ElementContent, Root } from "hast";
// import {
//   adminAiServiceMultiAgent,
//   type Conversation,
//   type ConversationMessage,
//   type ApprovalStatus,
// } from "@/lib/axios/services/admin-services/ai_service_multi_agent";

// // ==================== MARKDOWN ====================

// function rehypeTableLineBreaks() {
//   return (tree: Root) => {
//     function visit(element: Element, inTableCell = false) {
//       if (element.tagName === "code" || element.tagName === "pre") return;
//       const isCell = inTableCell || element.tagName === "td" || element.tagName === "th";
//       element.children = element.children.flatMap((child): ElementContent[] => {
//         if (child.type === "element") {
//           visit(child, isCell);
//           return [child];
//         }
//         const br = (): Element => ({ type: "element", tagName: "br", properties: {}, children: [] });
//         if (isCell && child.type === "raw" && /^<br[ \t]*\/?[ \t]*>$/i.test(child.value)) return [br()];
//         if (isCell && child.type === "text") {
//           return child.value.split(/<br[ \t]*\/?[ \t]*>/gi).flatMap((value, i): ElementContent[] => [
//             ...(i ? [br()] : []),
//             ...(value ? [{ type: "text" as const, value }] : []),
//           ]);
//         }
//         return [child];
//       });
//     }
//     for (const child of tree.children) if (child.type === "element") visit(child);
//   };
// }

// function MarkdownMessage({ content }: { content: string }) {
//   return (
//     <ReactMarkdown
//       remarkPlugins={[remarkGfm]}
//       rehypePlugins={[rehypeTableLineBreaks]}
//       components={{
//         p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
//         strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
//         h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-bold first:mt-0">{children}</h1>,
//         h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-bold first:mt-0">{children}</h2>,
//         h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-bold first:mt-0">{children}</h3>,
//         ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
//         ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
//         blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-blue-300 pl-3 text-slate-500">{children}</blockquote>,
//         table: ({ children }) => (
//           <div tabIndex={0} role="region" aria-label="Bảng dữ liệu trong câu trả lời" className="my-3 max-w-full overflow-x-auto rounded-lg border border-slate-200">
//             <table className="w-max min-w-full border-collapse text-left text-xs">{children}</table>
//           </div>
//         ),
//         thead: ({ children }) => <thead className="bg-blue-50 text-slate-800">{children}</thead>,
//         th: ({ children }) => <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold">{children}</th>,
//         td: ({ children }) => <td className="border-b border-slate-100 px-3 py-2 align-top"><div className="max-w-72 whitespace-normal break-words">{children}</div></td>,
//         code: ({ children, className }) => <code className={className ? "text-xs text-inherit" : "rounded bg-slate-100 px-1 py-0.5 text-xs text-inherit"}>{children}</code>,
//         pre: ({ children }) => <pre className="my-2 max-w-full overflow-x-auto rounded-lg bg-slate-900 p-3 text-slate-100 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
//         a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-blue-700 underline underline-offset-2">{children}</a>,
//         hr: () => <hr className="my-3 border-slate-200" />,
//       }}
//     >{content}</ReactMarkdown>
//   );
// }

// // ==================== TYPES / HELPERS ====================

// type Dialog = { type: "rename" | "delete"; conversation: Conversation };
// type Operation = "send" | "create" | "rename" | "delete";

// const NEW_TITLE = "Cuộc trò chuyện mới";
// const iconButton = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";
// const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40";

// function errorMessage(error: unknown, fallback: string): string {
//   if (axios.isAxiosError(error)) {
//     const status = error.response?.status;
//     if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
//     const data = error.response?.data;
//     if (typeof data?.detail === "string") return data.detail;
//     if (typeof data?.message === "string") return data.message;
//     if (status === 403) return "Bạn không có quyền sử dụng Multi-Agent.";
//     if (status === 409) return "Cuộc trò chuyện đang được xử lý hoặc lượt trước chưa hoàn tất.";
//     if (status === 422) return "Thông tin gửi lên chưa hợp lệ.";
//     if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "Yêu cầu quá thời gian chờ. Hãy kiểm tra lịch sử trước khi gửi lại.";
//     if (!error.response) return "Không thể kết nối đến Multi-Agent Service.";
//   }
//   return error instanceof Error && error.message ? error.message : fallback;
// }

// function isUnauthorized(error: unknown) {
//   return axios.isAxiosError(error) && error.response?.status === 401;
// }

// function timeLabel(value: string) {
//   const date = new Date(value);
//   return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
// }

// // SessionStorage chỉ dùng để nhận diện trạng thái đăng nhập trên giao diện.
// // Backend xác thực và lấy user_id từ JWT; không gửi userId vào các API.
// function readSessionUser() {
//   return typeof window === "undefined" ? "" : (sessionStorage.getItem("userId") ?? "").trim();
// }

// // ==================== FLOATING CHATBOT ====================

// export default function AIChatbotMultiAgent() {
//   const [isOpen, setIsOpen] = useState(false);
//   const [sessionUser, setSessionUser] = useState("");
//   const panelId = useId();

//   useEffect(() => {
//     const sync = () => setSessionUser(readSessionUser());
//     sync();
//     window.addEventListener("storage", sync);
//     window.addEventListener("focus", sync);
//     document.addEventListener("visibilitychange", sync);

//     return () => {
//       window.removeEventListener("storage", sync);
//       window.removeEventListener("focus", sync);
//       document.removeEventListener("visibilitychange", sync);
  
//     };
//   }, []);

//   function toggleChat() {
//     setSessionUser(readSessionUser());
//     setIsOpen((previous) => !previous);
//   }

//   return (
//     <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
//       {isOpen && <ChatPanel key={sessionUser || "guest"} id={panelId} sessionUser={sessionUser} onClose={() => setIsOpen(false)} />}
//       <button type="button" onClick={toggleChat} aria-label={isOpen ? "Đóng Multi-Agent" : "Mở Multi-Agent"} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
//         className="group flex h-14 items-center gap-2.5 rounded-2xl bg-blue-600 px-4 text-white shadow-xl shadow-blue-900/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0">
//         {isOpen ? <X size={22} /> : <MessageCircle size={24} />}
//         <span className="hidden text-sm font-semibold sm:inline">{isOpen ? "Đóng chat" : "Trợ lý AI"}</span>
//       </button>
//     </div>
//   );
// }

// // ==================== CHAT PANEL ====================

// function ChatPanel({ id, sessionUser, onClose }: { id: string; sessionUser: string; onClose: () => void }) {
//   const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 640);
//   const [conversations, setConversations] = useState<Conversation[]>([]);
//   const [activeId, setActiveId] = useState<string | null>(null);
//   const [messages, setMessages] = useState<ConversationMessage[]>([]);
//   const [input, setInput] = useState("");
//   const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
//   const [loadingList, setLoadingList] = useState(Boolean(sessionUser));
//   const [loadingMessages, setLoadingMessages] = useState(false);
//   const [loadedId, setLoadedId] = useState<string | null>(null);
//   const [listError, setListError] = useState("");
//   const [messageError, setMessageError] = useState("");
//   const [historyError, setHistoryError] = useState(false);
//   const [authExpired, setAuthExpired] = useState(false);
//   const [operation, setOperation] = useState<Operation | null>(null);
//   const [pendingMessage, setPendingMessage] = useState("");
//   const [menuId, setMenuId] = useState<string | null>(null);
//   const [dialog, setDialog] = useState<Dialog | null>(null);
//   const [renameTitle, setRenameTitle] = useState("");
//   const [dialogError, setDialogError] = useState("");
//   const [listVersion, setListVersion] = useState(0);
//   const [historyVersion, setHistoryVersion] = useState(0);
//   const lock = useRef(false);
//   const mounted = useRef(false);
//   const scrollRef = useRef<HTMLDivElement>(null);
//   const inputRef = useRef<HTMLTextAreaElement>(null);
//   const dialogTitleId = useId();
//   const renameInputId = useId();

//   const loggedIn = Boolean(sessionUser) && !authExpired;
//   const activeConversation = conversations.find((item) => item.conversation_id === activeId);
//   const busy = Boolean(operation);
//   const historyReady = !activeId || (loadedId === activeId && !loadingMessages && !historyError);
//   const visibleMessages = !listError && !loadingList && !historyError && loadedId === activeId ? messages : [];
//   const canInteract = loggedIn && !busy && !loadingList && !listError && historyReady && !dialog;
//   const canSend = canInteract && (!activeId || approvalStatus === "IDLE");
//   useEffect(() => {
//     mounted.current = true;
//     return () => { mounted.current = false; };
//   }, []);

//   // 1. GET - LIST CONVERSATIONS
//   useEffect(() => {
//     if (!loggedIn) {
//       setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
//       setInput(""); setPendingMessage(""); setDialog(null); setMenuId(null);
//       setApprovalStatus(null);
//       setLoadingList(false);
//       return;
//     }
//     let cancelled = false;
//     setLoadingList(true); setListError("");
//     async function load() {
//       try {
//         const data = await adminAiServiceMultiAgent.getConversations();
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (!Array.isArray(data.conversations)) throw new Error("Dữ liệu hội thoại không hợp lệ.");
//         setConversations(data.conversations);
//         setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
//       } catch (error) {
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (isUnauthorized(error)) setAuthExpired(true);
//         setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
//         setListError(errorMessage(error, "Không thể tải danh sách hội thoại."));
//       } finally {
//         if (!cancelled) setLoadingList(false);
//       }
//     }
//     void load();
//     return () => { cancelled = true; };
//   }, [loggedIn, listVersion, sessionUser]);

//   // Kiểm tra lại phạm vi truy cập khi quay lại cửa sổ quản trị.
//   useEffect(() => {
//     const refresh = () => {
//       if (!document.hidden && !lock.current) {
//         setListVersion((value) => value + 1);
//         setHistoryVersion((value) => value + 1);
//       }
//     };
//     window.addEventListener("focus", refresh);
//     document.addEventListener("visibilitychange", refresh);
//     return () => {
//       window.removeEventListener("focus", refresh);
//       document.removeEventListener("visibilitychange", refresh);
//     };
//   }, []);

//   // 2. GET - CONVERSATION MESSAGES
//   useEffect(() => {
//     if (!loggedIn || !activeId) {
//       setMessages([]); setLoadedId(null); setLoadingMessages(false); setHistoryError(false);
//       setApprovalStatus(null);
//       return;
//     }
//     let cancelled = false;
//     const conversationId = activeId;
//     setLoadingMessages(true); setLoadedId(null); setHistoryError(false); setMessageError("");
//     setApprovalStatus(null);
//     async function load() {
//       try {
//         const data = await adminAiServiceMultiAgent.getConversationMessages(conversationId);
//         const pending = await adminAiServiceMultiAgent.getPendingApprovals(conversationId);
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (!Array.isArray(data.messages)) throw new Error("Dữ liệu tin nhắn không hợp lệ.");
//         if (data.conversation_id !== conversationId || pending.conversation_id !== conversationId) throw new Error("Hội thoại không khớp.");
//         setMessages(data.messages);
//         setApprovalStatus(pending.status);
//         setLoadedId(conversationId);
//       } catch (error) {
//         if (cancelled || readSessionUser() !== sessionUser) return;
//         if (isUnauthorized(error)) setAuthExpired(true);
//         setMessages([]); setLoadedId(null);
//         setHistoryError(true);
//         setMessageError(errorMessage(error, "Không thể tải tin nhắn."));
//       } finally {
//         if (!cancelled) setLoadingMessages(false);
//       }
//     }
//     void load();
//     return () => { cancelled = true; };
//   }, [activeId, loggedIn, historyVersion, sessionUser]);

//   useEffect(() => {
//     const el = scrollRef.current;
//     if (el) el.scrollTop = el.scrollHeight;
//   }, [messages, pendingMessage, operation, loadedId]);

//   useEffect(() => {
//     if (!menuId) return;
//     const close = () => setMenuId(null);
//     window.addEventListener("click", close);
//     return () => window.removeEventListener("click", close);
//   }, [menuId]);

//   useEffect(() => {
//     if (!dialog) return;
//     const onKey = (event: globalThis.KeyboardEvent) => {
//       if (event.key === "Escape" && !lock.current) { setDialog(null); setDialogError(""); }
//     };
//     window.addEventListener("keydown", onKey);
//     return () => window.removeEventListener("keydown", onKey);
//   }, [dialog]);

//   function stillCurrent() { return mounted.current && readSessionUser() === sessionUser; }
//   function begin(kind: Operation) {
//     if (!loggedIn || lock.current || readSessionUser() !== sessionUser) return false;
//     lock.current = true; setOperation(kind); setMenuId(null); return true;
//   }
//   function finish() { lock.current = false; if (mounted.current) setOperation(null); }
//   function report(error: unknown, setter: (value: string) => void, fallback: string) {
//     if (!stillCurrent()) return;
//     if (isUnauthorized(error)) setAuthExpired(true);
//     if (axios.isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) {
//       setMessages([]); setLoadedId(null); setHistoryError(true);
//       setListVersion((value) => value + 1);
//     }
//     setter(errorMessage(error, fallback));
//   }
//   function selectConversation(conversationId: string) {
//     if (lock.current || dialog || loadingList || activeId === conversationId) return;
//     setActiveId(conversationId); setInput(""); setMessageError(""); setMenuId(null);
//     setLoadedId(null); setApprovalStatus(null);
//     if (window.innerWidth < 640) setSidebarOpen(false);
//   }
//   async function refreshConversations() {
//     try {
//       const data = await adminAiServiceMultiAgent.getConversations();
//       if (stillCurrent() && Array.isArray(data.conversations)) {
//         setConversations(data.conversations);
//         setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
//         setListError("");
//       }
//     } catch (error) {
//       if (stillCurrent()) { setMessages([]); setLoadedId(null); setConversations([]); setActiveId(null); }
//       report(error, setListError, "Không thể đồng bộ danh sách hội thoại.");
//     }
//   }

//   // 3. POST - CREATE CONVERSATION
//   async function createConversation() {
//     if (loadingList || dialog || !loggedIn || lock.current) return;
//     if (!listError && historyReady && activeId && messages.length === 0 && approvalStatus === "IDLE") { setInput(""); setMessageError(""); inputRef.current?.focus(); return; }
//     if (!begin("create")) return;
//     setListError(""); setMessageError("");
//     try {
//       const data = await adminAiServiceMultiAgent.createConversation();
//       if (!stillCurrent()) return;
//       if (!data.conversation_id) throw new Error("API không trả về mã hội thoại.");
//       const now = new Date().toISOString();
//       setConversations((previous) => [{ conversation_id: data.conversation_id, title: data.title || NEW_TITLE, created_at: now, updated_at: now }, ...previous.filter((item) => item.conversation_id !== data.conversation_id)]);
//       setActiveId(data.conversation_id); setInput("");
//       setLoadedId(null); setApprovalStatus(null);
//       if (window.innerWidth < 640) setSidebarOpen(false);
//     } catch (error) { report(error, setListError, "Không thể tạo cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   // 4. POST - CHAT WITH MULTI AGENT
//   async function sendMessage() {
//     const content = input.trim();
//     if (!content || !canSend || !begin("send")) return;
//     const conversationId = activeId;
//     setInput(""); setPendingMessage(content); setMessageError("");
//     try {
//       const data = await adminAiServiceMultiAgent.chat({ message: content, conversationId });
//       if (!stillCurrent()) return;
//       if (!data.conversation_id || typeof data.message !== "string" || !data.message.trim()) throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
//       const now = new Date().toISOString();
//       const serverId = data.conversation_id;
//       const existing = conversations.find((item) => item.conversation_id === serverId);
//       const newItem: Conversation = {
//         conversation_id: serverId, title: existing && existing.title !== NEW_TITLE ? existing.title : content.slice(0, 50),
//         created_at: existing?.created_at ?? now, updated_at: now,
//       };
//       setConversations((previous) => [newItem, ...previous.filter((item) => item.conversation_id !== serverId)]);
//       const sent: ConversationMessage = { id: crypto.randomUUID(), role: "user", content, created_at: now };
//       const answer: ConversationMessage = { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now };
//       setMessages((previous) => [...(conversationId ? previous : []), sent, answer]);
//       setApprovalStatus("IDLE");
//       setLoadedId(serverId); setActiveId(serverId); setPendingMessage("");
//       await refreshConversations();
//     } catch (error) {
//       if (stillCurrent()) {
//         setInput(content);
//         report(error, setMessageError, "Multi-Agent chưa thể xử lý yêu cầu.");
//         // Không tự gửi lại: Backend có thể đã lưu kết quả tra cứu.
//         // Với hội thoại chưa có ID, tải lại danh sách để người dùng kiểm tra.
//         if (conversationId) {
//           // Chặn gửi thêm cho tới khi người dùng kiểm tra trạng thái thực tế.
//           setHistoryError(true);
//         } else {
//           setListVersion((v) => v + 1);
//         }
//       }
//     } finally {
//       if (stillCurrent()) setPendingMessage("");
//       finish();
//     }
//   }

//   // 5. PATCH - RENAME CONVERSATION
//   async function confirmRename(event: FormEvent<HTMLFormElement>) {
//     event.preventDefault();
//     const title = renameTitle.trim();
//     if (dialog?.type !== "rename" || !title || title.length > 100 || title === dialog.conversation.title || !begin("rename")) return;
//     setDialogError("");
//     try {
//       const data = await adminAiServiceMultiAgent.renameConversation(dialog.conversation.conversation_id, title);
//       if (!stillCurrent()) return;
//       setConversations((previous) => previous.map((item) => item.conversation_id === data.conversation_id ? { ...item, title: data.title, updated_at: data.updated_at } : item).sort((a,b) => b.updated_at.localeCompare(a.updated_at)));
//       setDialog(null);
//     } catch (error) { report(error, setDialogError, "Không thể đổi tên cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   // 6. DELETE - DELETE CONVERSATION
//   async function confirmDelete() {
//     if (dialog?.type !== "delete" || !begin("delete")) return;
//     setDialogError("");
//     const conversationId = dialog.conversation.conversation_id;
//     try {
//       await adminAiServiceMultiAgent.deleteConversation(conversationId);
//       if (!stillCurrent()) return;
//       const remaining = conversations.filter((item) => item.conversation_id !== conversationId);
//       setConversations(remaining);
//       if (activeId === conversationId) {
//         setActiveId(remaining[0]?.conversation_id ?? null); setMessages([]); setLoadedId(null); setInput(""); setMessageError("");
//         setApprovalStatus(null);
//       }
//       setDialog(null);
//     } catch (error) { report(error, setDialogError, "Không thể xóa cuộc trò chuyện."); }
//     finally { finish(); }
//   }

//   function openDialog(type: Dialog["type"], conversation: Conversation) {
//     if (busy || !loggedIn || loadingList) return;
//     setMenuId(null); setRenameTitle(conversation.title); setDialogError(""); setDialog({ type, conversation });
//   }
//   function closeDialog() { if (!lock.current) { setDialog(null); setDialogError(""); } }
//   function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
//     if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); }
//   }
//   const status = operation === "send" ? "Đang xử lý yêu cầu..." : operation === "create" ? "Đang tạo hội thoại..." : operation === "rename" ? "Đang đổi tên..." : operation === "delete" ? "Đang xóa hội thoại..." : approvalStatus === "WAITING_CONFIRMATION" ? "Trạng thái không được hỗ trợ" : approvalStatus === "INCOMPLETE" ? "Lượt xử lý chưa hoàn tất" : activeConversation?.title || "Trợ lý AI quản trị";

//   return (
//     <section id={id} aria-label="Trợ lý Multi-Agent" className="relative flex h-[min(720px,calc(100dvh-112px))] w-[min(940px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-blue-200 bg-white text-slate-800 shadow-2xl shadow-slate-900/20">
//       {/* SIDEBAR */}
//       {sidebarOpen && <>
//         <button type="button" aria-label="Đóng lịch sử" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-20 bg-slate-900/30 sm:hidden" />
//         <aside className="absolute inset-y-0 left-0 z-30 flex w-[248px] max-w-[85%] shrink-0 flex-col border-r border-blue-100 bg-blue-50/70 sm:static sm:z-auto">
//           <div className="flex items-center justify-between px-4 pb-3 pt-4">
//             <div><p className="text-xs font-medium uppercase tracking-wider text-slate-400">Không gian trò chuyện</p><h3 className="mt-1 text-sm font-semibold">Lịch sử hội thoại</h3></div>
//             <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Ẩn lịch sử" className={iconButton}><PanelLeftClose size={18} /></button>
//           </div>
//           <div className="px-3 pb-4"><button type="button" disabled={!loggedIn || busy || loadingList || !!dialog} onClick={() => void createConversation()} className={`${primaryButton} w-full`}>
//             {operation === "create" ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={18} />} Cuộc trò chuyện mới
//           </button></div>
//           <div className="flex items-center justify-between px-4 pb-2"><span className="text-xs font-medium text-slate-500">Gần đây</span><button type="button" title="Tải lại danh sách" aria-label="Tải lại danh sách" disabled={!loggedIn || busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 disabled:opacity-40"><RefreshCw size={14} className={loadingList ? "animate-spin" : ""} /></button></div>
//           <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
//             {!loggedIn && <p className="px-2 py-3 text-xs leading-5 text-slate-500">Đăng nhập để xem lịch sử trò chuyện.</p>}
//             {loadingList && <p className="flex items-center gap-2 px-2 py-3 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> Đang tải hội thoại...</p>}
//             {listError && <p role="alert" className="rounded-xl bg-red-50 p-2.5 text-xs leading-5 text-red-700">{listError}</p>}
//             {loggedIn && !loadingList && !listError && !conversations.length && <p className="px-2 py-3 text-xs leading-5 text-slate-400">Chưa có cuộc trò chuyện nào.</p>}
//             {conversations.map((item) => {
//               const selected = activeId === item.conversation_id;
//               return <div key={item.conversation_id} className={`relative flex flex-wrap items-center gap-1 rounded-xl border ${selected ? "border-blue-100 bg-blue-50 text-blue-800" : "border-transparent text-slate-600 hover:bg-slate-100"}`}>
//                 <button type="button" disabled={busy || loadingList || !!dialog} aria-pressed={selected} onClick={() => selectConversation(item.conversation_id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-3 text-left disabled:cursor-not-allowed"><MessageSquare size={16} className="shrink-0" /><span className="truncate text-xs font-medium" title={item.title}>{item.title}</span></button>
//                 <button type="button" aria-label="Tùy chọn hội thoại" aria-expanded={menuId === item.conversation_id} disabled={busy || loadingList || !!dialog} onClick={(event) => { event.stopPropagation(); setMenuId((current) => current === item.conversation_id ? null : item.conversation_id); }} className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><MoreHorizontal size={17} /></button>
//                 {menuId === item.conversation_id && <div onClick={(e) => e.stopPropagation()} className="mx-1 mb-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
//                   <button type="button" onClick={() => openDialog("rename", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-slate-50"><Pencil size={14} /> Đổi tên</button>
//                   <button type="button" onClick={() => openDialog("delete", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs text-red-600 hover:bg-red-50"><Trash2 size={14} /> Xóa hội thoại</button>
//                 </div>}
//               </div>;
//             })}
//           </div>
//           <div className="border-t border-slate-200 p-4"><div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={19} /></div><div><p className="text-xs font-semibold">Admin Multi-Agent</p><p className="mt-0.5 text-[11px] text-slate-400">Hệ thống điều phối AI</p></div></div></div>
//         </aside>
//       </>}
//       {/* MAIN CHAT */}
//       <div className="flex min-w-0 flex-1 flex-col">
//         <header className="flex shrink-0 items-center gap-3 border-b border-blue-700 bg-blue-600 px-3 py-3 text-white sm:px-5">
//           {!sidebarOpen && <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Mở lịch sử" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><PanelLeftOpen size={19} /></button>}
//           <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/20 text-white"><Network size={23} /></div>
//           <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">AI Quản trị · Multi-Agent</h2><p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-blue-100">{busy && <LoaderCircle size={12} className="shrink-0 animate-spin" />}{status}</p></div>
//           <button type="button" onClick={() => void createConversation()} disabled={!loggedIn || busy || loadingList || !!dialog} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><Plus size={19} /></button>
//           <button type="button" onClick={onClose} aria-label="Thu nhỏ" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><Minus size={19} /></button>
//           <button type="button" onClick={onClose} aria-label="Đóng chatbot" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><X size={20} /></button>
//         </header>
//         <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-blue-50/50 to-white px-3 py-5 sm:px-6" aria-live="polite">
//           {!loggedIn ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500"><LogIn size={25} /></div><h3 className="font-semibold">{authExpired ? "Vui lòng đăng nhập lại" : "Chào mừng bạn"}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">Đăng nhập tài khoản quản trị để sử dụng trợ lý AI và lưu lịch sử hội thoại.</p></div>
//             : loadingList || (activeId && (loadingMessages || (!historyError && loadedId !== activeId))) ? <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={19} className="animate-spin text-blue-700" /> Đang tải cuộc trò chuyện...</div>
//             : <>
//               {!visibleMessages.length && !pendingMessage && !historyError && <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
//                 <div className="mb-5 grid h-16 w-16 place-items-center rounded-[22px] bg-blue-50 text-blue-700 ring-1 ring-blue-100"><Sparkles size={30} /></div>
//                 <h3 className="text-xl font-bold tracking-tight text-slate-900">Xin chào! Tôi có thể giúp gì?</h3>
//                 <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Tra cứu tài khoản và nhân viên theo quyền truy cập của bạn.</p>
//                 <div className="mt-5 grid w-full max-w-md gap-2 sm:grid-cols-2">{["Cho tôi xem thông tin tài khoản của tôi", "Bạn có thể hỗ trợ những gì?"].map((prompt) => <button key={prompt} type="button" disabled={!canSend} onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-xs font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-40">{prompt}<ArrowUpRight size={15} className="shrink-0" /></button>)}</div>
//               </div>}
//               <div className="space-y-5">
//                 {visibleMessages.map((message) => <MessageBubble key={message.id} message={message} />)}
//                 {pendingMessage && <MessageBubble message={{ id: "pending", role: "user", content: pendingMessage, created_at: "" }} />}
//                 {operation === "send" && pendingMessage && <div className="flex items-start gap-2.5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={18} /></div><div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-100 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm"><LoaderCircle size={16} className="animate-spin text-blue-700" /> AI đang xử lý...</div></div>}
//                 {activeId && loadedId === activeId && (approvalStatus === "INCOMPLETE" || approvalStatus === "WAITING_CONFIRMATION") && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Lượt xử lý trước chưa hoàn tất hoặc có trạng thái không được hỗ trợ. Hãy kiểm tra lại hoặc tạo hội thoại mới. <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="font-semibold underline disabled:opacity-40">Kiểm tra lại</button></div>}
//               </div>
//             </>}
//         </div>
//         {/* COMPOSER */}
//         <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="shrink-0 border-t border-slate-100 bg-white p-3 sm:px-5 sm:pb-4">
//           {messageError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1 break-words">{messageError}{activeId && <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="ml-2 font-semibold underline underline-offset-2 disabled:opacity-40">Kiểm tra lịch sử</button>}</div></div>}
//           {listError && !sidebarOpen && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{listError} <button type="button" disabled={busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="font-semibold underline">Tải lại</button></p>}
//           <div className="flex items-end gap-2 rounded-2xl border border-blue-200 bg-blue-50/50 p-2 transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
//             <textarea ref={inputRef} aria-label="Nội dung tin nhắn" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={!loggedIn ? "Đăng nhập để trò chuyện..." : approvalStatus === "WAITING_CONFIRMATION" ? "Admin AI không hỗ trợ xác nhận..." : approvalStatus === "INCOMPLETE" ? "Lượt xử lý trước chưa hoàn tất..." : "Nhập câu hỏi của bạn..."} disabled={!canSend} rows={2} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed" />
//             <button type="submit" aria-label="Gửi tin nhắn" disabled={!canSend || !input.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">{operation === "send" ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}</button>
//           </div>
//           <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">Enter để gửi · Shift + Enter để xuống dòng · AI có thể đưa ra thông tin chưa chính xác.</p>
//         </form>
//       </div>
//       {/* RENAME / DELETE DIALOG */}
//       {dialog && <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(); }}>
//         <div role="dialog" aria-modal="true" aria-labelledby={dialogTitleId} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
//           <div className="mb-4 flex items-start gap-3"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${dialog.type === "delete" ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-700"}`}>{dialog.type === "delete" ? <AlertTriangle size={21} /> : <Pencil size={20} />}</div><div className="min-w-0 flex-1"><h3 id={dialogTitleId} className="text-base font-bold">{dialog.type === "delete" ? "Xóa cuộc trò chuyện?" : "Đổi tên cuộc trò chuyện"}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{dialog.type === "delete" ? "Lịch sử tin nhắn và checkpoint liên quan sẽ bị xóa." : "Đặt tên để dễ tìm lại hội thoại."}</p></div><button type="button" disabled={busy} onClick={closeDialog} aria-label="Đóng hộp thoại" className={iconButton}><X size={18} /></button></div>
//           {dialog.type === "rename" ? <form onSubmit={confirmRename}>
//             <label htmlFor={renameInputId} className="mb-2 block text-xs font-semibold text-slate-600">Tên mới</label><input id={renameInputId} autoFocus maxLength={100} disabled={busy} value={renameTitle} onChange={(e) => { setRenameTitle(e.target.value); setDialogError(""); }} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /><p className="mt-1 text-right text-xs text-slate-400">{renameTitle.length}/100</p>
//             {dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
//             <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="submit" disabled={busy || !renameTitle.trim() || renameTitle.trim() === dialog.conversation.title} className={primaryButton}>{operation === "rename" && <LoaderCircle size={16} className="animate-spin" />} Lưu thay đổi</button></div>
//           </form> : <>
//             <p className="break-words rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{dialog.conversation.title}</p>{dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
//             <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">{operation === "delete" && <LoaderCircle size={16} className="animate-spin" />} Xóa hội thoại</button></div>
//           </>}
//         </div>
//       </div>}
//     </section>
//   );
// }

// // ==================== MESSAGE BUBBLE ====================

// function MessageBubble({ message }: { message: ConversationMessage }) {
//   const user = message.role === "user";
//   return <div className={`flex items-start gap-2.5 ${user ? "justify-end" : "justify-start"}`}>
//     {!user && <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={18} /></div>}
//     <div className={`min-w-0 max-w-[88%] ${user ? "text-right" : "text-left"}`}>
//       {!user && <p className="mb-1 text-[11px] font-semibold text-slate-500">AI Assistant</p>}
//       <div className={`min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-left text-sm leading-6 [overflow-wrap:anywhere] ${user ? "whitespace-pre-wrap rounded-tr-sm bg-blue-600 text-white" : "rounded-tl-sm border border-slate-100 bg-white text-slate-700 shadow-sm"}`}>
//         {user ? message.content : <MarkdownMessage content={message.content} />}
//       </div>
//       {message.created_at && <p className="mt-1 px-1 text-[10px] text-slate-400">{timeLabel(message.created_at)}</p>}
//     </div>
//   </div>;
// }

"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import axios from "axios";
import {
  Network, X, Send, MessageCircle, Minus, Plus, MessageSquare,
  Trash2, PanelLeftClose, PanelLeftOpen, LoaderCircle,
  MoreHorizontal, Pencil, AlertTriangle, Sparkles, RefreshCw,
  ArrowUpRight, LogIn,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, ElementContent, Root } from "hast";
import {
  adminAiServiceMultiAgent,
  StreamRequestError,
  type Conversation,
  type ConversationMessage,
  type ApprovalStatus,
} from "@/lib/axios/services/admin-services/ai_service_multi_agent";

// ==================== MARKDOWN ====================

function rehypeTableLineBreaks() {
  return (tree: Root) => {
    function visit(element: Element, inTableCell = false) {
      if (element.tagName === "code" || element.tagName === "pre") return;
      const isCell = inTableCell || element.tagName === "td" || element.tagName === "th";
      element.children = element.children.flatMap((child): ElementContent[] => {
        if (child.type === "element") {
          visit(child, isCell);
          return [child];
        }
        const br = (): Element => ({ type: "element", tagName: "br", properties: {}, children: [] });
        if (isCell && child.type === "raw" && /^<br[ \t]*\/?[ \t]*>$/i.test(child.value)) return [br()];
        if (isCell && child.type === "text") {
          return child.value.split(/<br[ \t]*\/?[ \t]*>/gi).flatMap((value, i): ElementContent[] => [
            ...(i ? [br()] : []),
            ...(value ? [{ type: "text" as const, value }] : []),
          ]);
        }
        return [child];
      });
    }
    for (const child of tree.children) if (child.type === "element") visit(child);
  };
}

function MarkdownMessage({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeTableLineBreaks]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
        h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-bold first:mt-0">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-bold first:mt-0">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-bold first:mt-0">{children}</h3>,
        ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
        blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-blue-300 pl-3 text-slate-500">{children}</blockquote>,
        table: ({ children }) => (
          <div tabIndex={0} role="region" aria-label="Bảng dữ liệu trong câu trả lời" className="my-3 max-w-full overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-max min-w-full border-collapse text-left text-xs">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-blue-50 text-slate-800">{children}</thead>,
        th: ({ children }) => <th className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold">{children}</th>,
        td: ({ children }) => <td className="border-b border-slate-100 px-3 py-2 align-top"><div className="max-w-72 whitespace-normal break-words">{children}</div></td>,
        code: ({ children, className }) => <code className={className ? "text-xs text-inherit" : "rounded bg-slate-100 px-1 py-0.5 text-xs text-inherit"}>{children}</code>,
        pre: ({ children }) => <pre className="my-2 max-w-full overflow-x-auto rounded-lg bg-slate-900 p-3 text-slate-100 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
        a: ({ children, href }) => <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-blue-700 underline underline-offset-2">{children}</a>,
        hr: () => <hr className="my-3 border-slate-200" />,
      }}
    >{content}</ReactMarkdown>
  );
}

// ==================== TYPES / HELPERS ====================

type Dialog = { type: "rename" | "delete"; conversation: Conversation };
type Operation = "send" | "create" | "rename" | "delete";

const NEW_TITLE = "Cuộc trò chuyện mới";
const iconButton = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40";

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof StreamRequestError && error.status === 401) {
    return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
    const data = error.response?.data;
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;
    if (status === 403) return "Bạn không có quyền sử dụng Multi-Agent.";
    if (status === 409) return "Cuộc trò chuyện đang được xử lý hoặc lượt trước chưa hoàn tất.";
    if (status === 422) return "Thông tin gửi lên chưa hợp lệ.";
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "Yêu cầu quá thời gian chờ. Hãy kiểm tra lịch sử trước khi gửi lại.";
    if (!error.response) return "Không thể kết nối đến Multi-Agent Service.";
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function isUnauthorized(error: unknown) {
  return (axios.isAxiosError(error) && error.response?.status === 401)
    || (error instanceof StreamRequestError && error.status === 401);
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// SessionStorage chỉ dùng để nhận diện trạng thái đăng nhập trên giao diện.
// Backend xác thực và lấy user_id từ JWT; không gửi userId vào các API.
function readSessionUser() {
  return typeof window === "undefined" ? "" : (sessionStorage.getItem("userId") ?? "").trim();
}

// ==================== FLOATING CHATBOT ====================

export default function AIChatbotMultiAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState("");
  const panelId = useId();

  useEffect(() => {
    const sync = () => setSessionUser(readSessionUser());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
  
    };
  }, []);

  function toggleChat() {
    setSessionUser(readSessionUser());
    setIsOpen((previous) => !previous);
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {isOpen && <ChatPanel key={sessionUser || "guest"} id={panelId} sessionUser={sessionUser} onClose={() => setIsOpen(false)} />}
      <button type="button" onClick={toggleChat} aria-label={isOpen ? "Đóng Multi-Agent" : "Mở Multi-Agent"} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
        className="group flex h-14 items-center gap-2.5 rounded-2xl bg-blue-600 px-4 text-white shadow-xl shadow-blue-900/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0">
        {isOpen ? <X size={22} /> : <MessageCircle size={24} />}
        <span className="hidden text-sm font-semibold sm:inline">{isOpen ? "Đóng chat" : "Trợ lý AI"}</span>
      </button>
    </div>
  );
}

// ==================== CHAT PANEL ====================

function ChatPanel({ id, sessionUser, onClose }: { id: string; sessionUser: string; onClose: () => void }) {
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 640);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | null>(null);
  const [loadingList, setLoadingList] = useState(Boolean(sessionUser));
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [listError, setListError] = useState("");
  const [messageError, setMessageError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [pendingMessage, setPendingMessage] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [listVersion, setListVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dialogTitleId = useId();
  const renameInputId = useId();

  const loggedIn = Boolean(sessionUser) && !authExpired;
  const activeConversation = conversations.find((item) => item.conversation_id === activeId);
  const busy = Boolean(operation);
  const historyReady = !activeId || (loadedId === activeId && !loadingMessages && !historyError);
  const visibleMessages = !listError && !loadingList && !historyError && loadedId === activeId ? messages : [];
  const canInteract = loggedIn && !busy && !loadingList && !listError && historyReady && !dialog;
  const canSend = canInteract && (!activeId || approvalStatus === "IDLE");
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // 1. GET - LIST CONVERSATIONS
  useEffect(() => {
    if (!loggedIn) {
      setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
      setInput(""); setPendingMessage(""); setStreamingText(""); setDialog(null); setMenuId(null);
      setApprovalStatus(null);
      setLoadingList(false);
      return;
    }
    let cancelled = false;
    setLoadingList(true); setListError("");
    async function load() {
      try {
        const data = await adminAiServiceMultiAgent.getConversations();
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (!Array.isArray(data.conversations)) throw new Error("Dữ liệu hội thoại không hợp lệ.");
        setConversations(data.conversations);
        setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
      } catch (error) {
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (isUnauthorized(error)) setAuthExpired(true);
        setConversations([]); setActiveId(null); setMessages([]); setLoadedId(null);
        setListError(errorMessage(error, "Không thể tải danh sách hội thoại."));
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [loggedIn, listVersion, sessionUser]);

  // Kiểm tra lại phạm vi truy cập khi quay lại cửa sổ quản trị.
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !lock.current) {
        setListVersion((value) => value + 1);
        setHistoryVersion((value) => value + 1);
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // 2. GET - CONVERSATION MESSAGES
  useEffect(() => {
    if (!loggedIn || !activeId) {
      setMessages([]); setLoadedId(null); setLoadingMessages(false); setHistoryError(false);
      setApprovalStatus(null);
      return;
    }
    let cancelled = false;
    const conversationId = activeId;
    setLoadingMessages(true); setLoadedId(null); setHistoryError(false); setMessageError("");
    setApprovalStatus(null);
    async function load() {
      try {
        const data = await adminAiServiceMultiAgent.getConversationMessages(conversationId);
        const pending = await adminAiServiceMultiAgent.getPendingApprovals(conversationId);
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (!Array.isArray(data.messages)) throw new Error("Dữ liệu tin nhắn không hợp lệ.");
        if (data.conversation_id !== conversationId || pending.conversation_id !== conversationId) throw new Error("Hội thoại không khớp.");
        setMessages(data.messages);
        setApprovalStatus(pending.status);
        setLoadedId(conversationId);
      } catch (error) {
        if (cancelled || readSessionUser() !== sessionUser) return;
        if (isUnauthorized(error)) setAuthExpired(true);
        setMessages([]); setLoadedId(null);
        setHistoryError(true);
        setMessageError(errorMessage(error, "Không thể tải tin nhắn."));
      } finally {
        if (!cancelled) setLoadingMessages(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [activeId, loggedIn, historyVersion, sessionUser]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pendingMessage, streamingText, operation, loadedId]);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !lock.current) { setDialog(null); setDialogError(""); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  function stillCurrent() { return mounted.current && readSessionUser() === sessionUser; }
  function begin(kind: Operation) {
    if (!loggedIn || lock.current || readSessionUser() !== sessionUser) return false;
    lock.current = true; setOperation(kind); setMenuId(null); return true;
  }
  function finish() { lock.current = false; if (mounted.current) setOperation(null); }
  function report(error: unknown, setter: (value: string) => void, fallback: string) {
    if (!stillCurrent()) return;
    if (isUnauthorized(error)) setAuthExpired(true);
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : error instanceof StreamRequestError
        ? error.status
        : undefined;
    if (status === 403 || status === 404) {
      setMessages([]); setLoadedId(null); setHistoryError(true);
      setListVersion((value) => value + 1);
    }
    setter(errorMessage(error, fallback));
  }
  function selectConversation(conversationId: string) {
    if (lock.current || dialog || loadingList || activeId === conversationId) return;
    setActiveId(conversationId); setInput(""); setMessageError(""); setMenuId(null);
    setLoadedId(null); setApprovalStatus(null);
    if (window.innerWidth < 640) setSidebarOpen(false);
  }
  async function refreshConversations() {
    try {
      const data = await adminAiServiceMultiAgent.getConversations();
      if (stillCurrent() && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        setActiveId((current) => current && data.conversations.some((item) => item.conversation_id === current) ? current : data.conversations[0]?.conversation_id ?? null);
        setListError("");
      }
    } catch (error) {
      if (stillCurrent()) { setMessages([]); setLoadedId(null); setConversations([]); setActiveId(null); }
      report(error, setListError, "Không thể đồng bộ danh sách hội thoại.");
    }
  }

  // 3. POST - CREATE CONVERSATION
  async function createConversation() {
    if (loadingList || dialog || !loggedIn || lock.current) return;
    if (!listError && historyReady && activeId && messages.length === 0 && approvalStatus === "IDLE") { setInput(""); setMessageError(""); inputRef.current?.focus(); return; }
    if (!begin("create")) return;
    setListError(""); setMessageError("");
    try {
      const data = await adminAiServiceMultiAgent.createConversation();
      if (!stillCurrent()) return;
      if (!data.conversation_id) throw new Error("API không trả về mã hội thoại.");
      const now = new Date().toISOString();
      setConversations((previous) => [{ conversation_id: data.conversation_id, title: data.title || NEW_TITLE, created_at: now, updated_at: now }, ...previous.filter((item) => item.conversation_id !== data.conversation_id)]);
      setActiveId(data.conversation_id); setInput("");
      setLoadedId(null); setApprovalStatus(null);
      if (window.innerWidth < 640) setSidebarOpen(false);
    } catch (error) { report(error, setListError, "Không thể tạo cuộc trò chuyện."); }
    finally { finish(); }
  }

  // 4. POST - CHAT WITH MULTI AGENT (STREAMING)
  async function sendMessage() {
    const content = input.trim();
    if (!content || !canSend || !begin("send")) return;
    const conversationId = activeId;
    setInput(""); setPendingMessage(content); setStreamingText(""); setMessageError("");
    try {
      const data = await adminAiServiceMultiAgent.chatStream(
        { message: content, conversationId },
        {
          onToken: (chunk) => {
            if (stillCurrent()) {
              setStreamingText((prev) => prev + chunk);
            }
          },
        },
      );
      if (!stillCurrent()) return;
      if (!data.conversation_id || typeof data.message !== "string" || !data.message.trim()) throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
      const now = new Date().toISOString();
      const serverId = data.conversation_id;
      const existing = conversations.find((item) => item.conversation_id === serverId);
      const newItem: Conversation = {
        conversation_id: serverId, title: existing && existing.title !== NEW_TITLE ? existing.title : content.slice(0, 50),
        created_at: existing?.created_at ?? now, updated_at: now,
      };
      setConversations((previous) => [newItem, ...previous.filter((item) => item.conversation_id !== serverId)]);
      const sent: ConversationMessage = { id: crypto.randomUUID(), role: "user", content, created_at: now };
      const answer: ConversationMessage = { id: crypto.randomUUID(), role: "assistant", content: data.message, created_at: now };
      setMessages((previous) => [...(conversationId ? previous : []), sent, answer]);
      setApprovalStatus("IDLE");
      setLoadedId(serverId); setActiveId(serverId); setPendingMessage(""); setStreamingText("");
      await refreshConversations();
    } catch (error) {
      if (stillCurrent()) {
        setInput(content);
        report(error, setMessageError, "Multi-Agent chưa thể xử lý yêu cầu.");
        // Không tự gửi lại: Backend có thể đã lưu kết quả tra cứu.
        // Với hội thoại chưa có ID, tải lại danh sách để người dùng kiểm tra.
        if (conversationId) {
          // Chặn gửi thêm cho tới khi người dùng kiểm tra trạng thái thực tế.
          setHistoryError(true);
        } else {
          setListVersion((v) => v + 1);
        }
      }
    } finally {
      if (stillCurrent()) {
        setPendingMessage("");
        setStreamingText("");
      }
      finish();
    }
  }

  // 5. PATCH - RENAME CONVERSATION
  async function confirmRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = renameTitle.trim();
    if (dialog?.type !== "rename" || !title || title.length > 100 || title === dialog.conversation.title || !begin("rename")) return;
    setDialogError("");
    try {
      const data = await adminAiServiceMultiAgent.renameConversation(dialog.conversation.conversation_id, title);
      if (!stillCurrent()) return;
      setConversations((previous) => previous.map((item) => item.conversation_id === data.conversation_id ? { ...item, title: data.title, updated_at: data.updated_at } : item).sort((a,b) => b.updated_at.localeCompare(a.updated_at)));
      setDialog(null);
    } catch (error) { report(error, setDialogError, "Không thể đổi tên cuộc trò chuyện."); }
    finally { finish(); }
  }

  // 6. DELETE - DELETE CONVERSATION
  async function confirmDelete() {
    if (dialog?.type !== "delete" || !begin("delete")) return;
    setDialogError("");
    const conversationId = dialog.conversation.conversation_id;
    try {
      await adminAiServiceMultiAgent.deleteConversation(conversationId);
      if (!stillCurrent()) return;
      const remaining = conversations.filter((item) => item.conversation_id !== conversationId);
      setConversations(remaining);
      if (activeId === conversationId) {
        setActiveId(remaining[0]?.conversation_id ?? null); setMessages([]); setLoadedId(null); setInput(""); setMessageError("");
        setApprovalStatus(null);
      }
      setDialog(null);
    } catch (error) { report(error, setDialogError, "Không thể xóa cuộc trò chuyện."); }
    finally { finish(); }
  }

  function openDialog(type: Dialog["type"], conversation: Conversation) {
    if (busy || !loggedIn || loadingList) return;
    setMenuId(null); setRenameTitle(conversation.title); setDialogError(""); setDialog({ type, conversation });
  }
  function closeDialog() { if (!lock.current) { setDialog(null); setDialogError(""); } }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendMessage(); }
  }
  const status = operation === "send" ? "Đang xử lý yêu cầu..." : operation === "create" ? "Đang tạo hội thoại..." : operation === "rename" ? "Đang đổi tên..." : operation === "delete" ? "Đang xóa hội thoại..." : approvalStatus === "WAITING_CONFIRMATION" ? "Trạng thái không được hỗ trợ" : approvalStatus === "INCOMPLETE" ? "Lượt xử lý chưa hoàn tất" : activeConversation?.title || "Trợ lý AI quản trị";

  return (
    <section id={id} aria-label="Trợ lý Multi-Agent" className="relative flex h-[min(720px,calc(100dvh-112px))] w-[min(940px,calc(100vw-32px))] overflow-hidden rounded-3xl border border-blue-200 bg-white text-slate-800 shadow-2xl shadow-slate-900/20">
      {/* SIDEBAR */}
      {sidebarOpen && <>
        <button type="button" aria-label="Đóng lịch sử" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-20 bg-slate-900/30 sm:hidden" />
        <aside className="absolute inset-y-0 left-0 z-30 flex w-[248px] max-w-[85%] shrink-0 flex-col border-r border-blue-100 bg-blue-50/70 sm:static sm:z-auto">
          <div className="flex items-center justify-between px-4 pb-3 pt-4">
            <div><p className="text-xs font-medium uppercase tracking-wider text-slate-400">Không gian trò chuyện</p><h3 className="mt-1 text-sm font-semibold">Lịch sử hội thoại</h3></div>
            <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Ẩn lịch sử" className={iconButton}><PanelLeftClose size={18} /></button>
          </div>
          <div className="px-3 pb-4"><button type="button" disabled={!loggedIn || busy || loadingList || !!dialog} onClick={() => void createConversation()} className={`${primaryButton} w-full`}>
            {operation === "create" ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={18} />} Cuộc trò chuyện mới
          </button></div>
          <div className="flex items-center justify-between px-4 pb-2"><span className="text-xs font-medium text-slate-500">Gần đây</span><button type="button" title="Tải lại danh sách" aria-label="Tải lại danh sách" disabled={!loggedIn || busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 disabled:opacity-40"><RefreshCw size={14} className={loadingList ? "animate-spin" : ""} /></button></div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
            {!loggedIn && <p className="px-2 py-3 text-xs leading-5 text-slate-500">Đăng nhập để xem lịch sử trò chuyện.</p>}
            {loadingList && <p className="flex items-center gap-2 px-2 py-3 text-xs text-slate-500"><LoaderCircle size={14} className="animate-spin" /> Đang tải hội thoại...</p>}
            {listError && <p role="alert" className="rounded-xl bg-red-50 p-2.5 text-xs leading-5 text-red-700">{listError}</p>}
            {loggedIn && !loadingList && !listError && !conversations.length && <p className="px-2 py-3 text-xs leading-5 text-slate-400">Chưa có cuộc trò chuyện nào.</p>}
            {conversations.map((item) => {
              const selected = activeId === item.conversation_id;
              return <div key={item.conversation_id} className={`relative flex flex-wrap items-center gap-1 rounded-xl border ${selected ? "border-blue-100 bg-blue-50 text-blue-800" : "border-transparent text-slate-600 hover:bg-slate-100"}`}>
                <button type="button" disabled={busy || loadingList || !!dialog} aria-pressed={selected} onClick={() => selectConversation(item.conversation_id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-3 text-left disabled:cursor-not-allowed"><MessageSquare size={16} className="shrink-0" /><span className="truncate text-xs font-medium" title={item.title}>{item.title}</span></button>
                <button type="button" aria-label="Tùy chọn hội thoại" aria-expanded={menuId === item.conversation_id} disabled={busy || loadingList || !!dialog} onClick={(event) => { event.stopPropagation(); setMenuId((current) => current === item.conversation_id ? null : item.conversation_id); }} className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><MoreHorizontal size={17} /></button>
                {menuId === item.conversation_id && <div onClick={(e) => e.stopPropagation()} className="mx-1 mb-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  <button type="button" onClick={() => openDialog("rename", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-slate-50"><Pencil size={14} /> Đổi tên</button>
                  <button type="button" onClick={() => openDialog("delete", item)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs text-red-600 hover:bg-red-50"><Trash2 size={14} /> Xóa hội thoại</button>
                </div>}
              </div>;
            })}
          </div>
          <div className="border-t border-slate-200 p-4"><div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={19} /></div><div><p className="text-xs font-semibold">Admin Multi-Agent</p><p className="mt-0.5 text-[11px] text-slate-400">Hệ thống điều phối AI</p></div></div></div>
        </aside>
      </>}
      {/* MAIN CHAT */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-blue-700 bg-blue-600 px-3 py-3 text-white sm:px-5">
          {!sidebarOpen && <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Mở lịch sử" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><PanelLeftOpen size={19} /></button>}
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/20 text-white"><Network size={23} /></div>
          <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">AI Quản trị · Multi-Agent</h2><p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-blue-100">{busy && <LoaderCircle size={12} className="shrink-0 animate-spin" />}{status}</p></div>
          <button type="button" onClick={() => void createConversation()} disabled={!loggedIn || busy || loadingList || !!dialog} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><Plus size={19} /></button>
          <button type="button" onClick={onClose} aria-label="Thu nhỏ" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><Minus size={19} /></button>
          <button type="button" onClick={onClose} aria-label="Đóng chatbot" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white hover:bg-white/20 disabled:opacity-40"><X size={20} /></button>
        </header>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-blue-50/50 to-white px-3 py-5 sm:px-6" aria-live="polite">
          {!loggedIn ? <div className="flex h-full flex-col items-center justify-center text-center"><div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500"><LogIn size={25} /></div><h3 className="font-semibold">{authExpired ? "Vui lòng đăng nhập lại" : "Chào mừng bạn"}</h3><p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">Đăng nhập tài khoản quản trị để sử dụng trợ lý AI và lưu lịch sử hội thoại.</p></div>
            : loadingList || (activeId && (loadingMessages || (!historyError && loadedId !== activeId))) ? <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={19} className="animate-spin text-blue-700" /> Đang tải cuộc trò chuyện...</div>
            : <>
              {!visibleMessages.length && !pendingMessage && !historyError && <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
                <div className="mb-5 grid h-16 w-16 place-items-center rounded-[22px] bg-blue-50 text-blue-700 ring-1 ring-blue-100"><Sparkles size={30} /></div>
                <h3 className="text-xl font-bold tracking-tight text-slate-900">Xin chào! Tôi có thể giúp gì?</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Tra cứu tài khoản và nhân viên theo quyền truy cập của bạn.</p>
                <div className="mt-5 grid w-full max-w-md gap-2 sm:grid-cols-2">{["Cho tôi xem thông tin tài khoản của tôi", "Bạn có thể hỗ trợ những gì?"].map((prompt) => <button key={prompt} type="button" disabled={!canSend} onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-xs font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-40">{prompt}<ArrowUpRight size={15} className="shrink-0" /></button>)}</div>
              </div>}
              <div className="space-y-5">
                {visibleMessages.map((message) => <MessageBubble key={message.id} message={message} />)}
                {pendingMessage && <MessageBubble message={{ id: "pending", role: "user", content: pendingMessage, created_at: "" }} />}
                {operation === "send" && pendingMessage && streamingText ? (
                  <MessageBubble message={{ id: "streaming", role: "assistant", content: streamingText, created_at: "" }} />
                ) : operation === "send" && pendingMessage ? (
                  <div className="flex items-start gap-2.5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={18} /></div><div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-100 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm"><LoaderCircle size={16} className="animate-spin text-blue-700" /> AI đang xử lý...</div></div>
                ) : null}
                {activeId && loadedId === activeId && (approvalStatus === "INCOMPLETE" || approvalStatus === "WAITING_CONFIRMATION") && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Lượt xử lý trước chưa hoàn tất hoặc có trạng thái không được hỗ trợ. Hãy kiểm tra lại hoặc tạo hội thoại mới. <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="font-semibold underline disabled:opacity-40">Kiểm tra lại</button></div>}
              </div>
            </>}
        </div>
        {/* COMPOSER */}
        <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="shrink-0 border-t border-slate-100 bg-white p-3 sm:px-5 sm:pb-4">
          {messageError && <div role="alert" className="mb-2 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1 break-words">{messageError}{activeId && <button type="button" disabled={busy} onClick={() => setHistoryVersion((v) => v + 1)} className="ml-2 font-semibold underline underline-offset-2 disabled:opacity-40">Kiểm tra lịch sử</button>}</div></div>}
          {listError && !sidebarOpen && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{listError} <button type="button" disabled={busy || loadingList} onClick={() => setListVersion((v) => v + 1)} className="font-semibold underline">Tải lại</button></p>}
          <div className="flex items-end gap-2 rounded-2xl border border-blue-200 bg-blue-50/50 p-2 transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
            <textarea ref={inputRef} aria-label="Nội dung tin nhắn" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={!loggedIn ? "Đăng nhập để trò chuyện..." : approvalStatus === "WAITING_CONFIRMATION" ? "Admin AI không hỗ trợ xác nhận..." : approvalStatus === "INCOMPLETE" ? "Lượt xử lý trước chưa hoàn tất..." : "Nhập câu hỏi của bạn..."} disabled={!canSend} rows={2} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed" />
            <button type="submit" aria-label="Gửi tin nhắn" disabled={!canSend || !input.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">{operation === "send" ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}</button>
          </div>
          <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">Enter để gửi · Shift + Enter để xuống dòng · AI có thể đưa ra thông tin chưa chính xác.</p>
        </form>
      </div>
      {/* RENAME / DELETE DIALOG */}
      {dialog && <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDialog(); }}>
        <div role="dialog" aria-modal="true" aria-labelledby={dialogTitleId} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="mb-4 flex items-start gap-3"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${dialog.type === "delete" ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-700"}`}>{dialog.type === "delete" ? <AlertTriangle size={21} /> : <Pencil size={20} />}</div><div className="min-w-0 flex-1"><h3 id={dialogTitleId} className="text-base font-bold">{dialog.type === "delete" ? "Xóa cuộc trò chuyện?" : "Đổi tên cuộc trò chuyện"}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{dialog.type === "delete" ? "Lịch sử tin nhắn và checkpoint liên quan sẽ bị xóa." : "Đặt tên để dễ tìm lại hội thoại."}</p></div><button type="button" disabled={busy} onClick={closeDialog} aria-label="Đóng hộp thoại" className={iconButton}><X size={18} /></button></div>
          {dialog.type === "rename" ? <form onSubmit={confirmRename}>
            <label htmlFor={renameInputId} className="mb-2 block text-xs font-semibold text-slate-600">Tên mới</label><input id={renameInputId} autoFocus maxLength={100} disabled={busy} value={renameTitle} onChange={(e) => { setRenameTitle(e.target.value); setDialogError(""); }} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /><p className="mt-1 text-right text-xs text-slate-400">{renameTitle.length}/100</p>
            {dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="submit" disabled={busy || !renameTitle.trim() || renameTitle.trim() === dialog.conversation.title} className={primaryButton}>{operation === "rename" && <LoaderCircle size={16} className="animate-spin" />} Lưu thay đổi</button></div>
          </form> : <>
            <p className="break-words rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{dialog.conversation.title}</p>{dialogError && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{dialogError}</p>}
            <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={closeDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm disabled:opacity-40">Hủy</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">{operation === "delete" && <LoaderCircle size={16} className="animate-spin" />} Xóa hội thoại</button></div>
          </>}
        </div>
      </div>}
    </section>
  );
}

// ==================== MESSAGE BUBBLE ====================

function MessageBubble({ message }: { message: ConversationMessage }) {
  const user = message.role === "user";
  return <div className={`flex items-start gap-2.5 ${user ? "justify-end" : "justify-start"}`}>
    {!user && <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><Network size={18} /></div>}
    <div className={`min-w-0 max-w-[88%] ${user ? "text-right" : "text-left"}`}>
      {!user && <p className="mb-1 text-[11px] font-semibold text-slate-500">AI Assistant</p>}
      <div className={`min-w-0 break-words rounded-2xl px-3.5 py-2.5 text-left text-sm leading-6 [overflow-wrap:anywhere] ${user ? "whitespace-pre-wrap rounded-tr-sm bg-blue-600 text-white" : "rounded-tl-sm border border-slate-100 bg-white text-slate-700 shadow-sm"}`}>
        {user ? message.content : <MarkdownMessage content={message.content} />}
      </div>
      {message.created_at && <p className="mt-1 px-1 text-[10px] text-slate-400">{timeLabel(message.created_at)}</p>}
    </div>
  </div>;
}