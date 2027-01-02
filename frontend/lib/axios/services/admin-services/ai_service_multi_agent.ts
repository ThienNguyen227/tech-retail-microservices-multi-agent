// import { adminAxios } from "../../admin-axios";

// // CALL THROUGH API GATEWAY (NGINX)
// const AI_SERVICE_MULTI_AGENT_URL = "http://localhost/api/v1/admin-session/ai-service-multi-agent";

// // ==================== REQUEST ====================

// export interface MultiAgentChatRequest {
//   message: string;
//   conversationId?: string | null;
// }


// // ==================== RESPONSE ====================

// export interface Approval {
//   interrupt_id: string;
//   action: string;
//   message: string;
//   data: Record<string, unknown>;
// }

// export type ApprovalStatus = "IDLE" | "WAITING_CONFIRMATION" | "INCOMPLETE";

// export interface MultiAgentChatResponse {
//   conversation_id: string;
//   status: "COMPLETED";
//   message: string;
//   approvals: Approval[];
// }

// export interface GetPendingApprovalsResponse {
//   conversation_id: string;
//   status: ApprovalStatus;
//   approvals: Approval[];
// }

// function validateApprovals(approvals: Approval[], waiting: boolean) {
//   if (!Array.isArray(approvals) || waiting !== (approvals.length > 0)) {
//     throw new Error("Trạng thái xác nhận không hợp lệ.");
//   }

//   const ids = new Set<string>();

//   for (const item of approvals) {
//     if (
//       !item ||
//       typeof item.interrupt_id !== "string" ||
//       !item.interrupt_id.trim() ||
//       ids.has(item.interrupt_id) ||
//       typeof item.action !== "string" ||
//       typeof item.message !== "string" ||
//       !item.data ||
//       typeof item.data !== "object" ||
//       Array.isArray(item.data)
//     ) {
//       throw new Error("Dữ liệu xác nhận không hợp lệ.");
//     }

//     ids.add(item.interrupt_id);
//   }
// }

// function validateChat(data: MultiAgentChatResponse, expectedId?: string | null) {
//   if (!data || typeof data.conversation_id !== "string" || !data.conversation_id.trim()
//     || (expectedId && data.conversation_id !== expectedId)
//     || typeof data.message !== "string" || !data.message.trim()
//     || data.status !== "COMPLETED") {
//     throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
//   }
//   validateApprovals(data.approvals, false);
//   return data;
// }

// export interface Conversation {
//   conversation_id: string;
//   title: string;
//   created_at: string;
//   updated_at: string;
// }

// export interface ConversationMessage {
//   id: string;
//   role: "user" | "assistant";
//   content: string;
//   created_at: string;
// }

// export interface GetConversationsResponse {
//   user_id: string;
//   total: number;
//   conversations: Conversation[];
// }

// export interface GetConversationMessagesResponse {
//   conversation_id: string;
//   total: number;
//   messages: ConversationMessage[];
// }

// export interface CreateConversationResponse {
//   conversation_id: string;
//   title: string;
//   message: string;
// }

// export interface DeleteConversationResponse {
//   conversation_id: string;
//   deleted_messages: number;
//   message: string;
// }

// export interface RenameConversationResponse {
//   conversation_id: string;
//   title: string;
//   updated_at: string;
//   message: string;
// }


// // ==================== MULTI AGENT SERVICE ====================

// export const adminAiServiceMultiAgent = {

//   // 1. (POST) CHAT WITH MULTI AGENT
//   async chat(
//     data: MultiAgentChatRequest,
//   ): Promise<MultiAgentChatResponse> {

//     const message = data.message.trim();

//     if (!message) {
//       throw new Error("Tin nhắn không được để trống.");
//     }

//     const response =
//       await adminAxios.post<MultiAgentChatResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/chat`,
//         {
//           message,
//           conversation_id: data.conversationId?.trim() || null,
//         },
//         { timeout: 300_000 },
//       );

//     return validateChat(response.data, data.conversationId?.trim());
//   },

//   // 7. GET - CONVERSATION STATUS
//   async getPendingApprovals(conversationId: string): Promise<GetPendingApprovalsResponse> {
//     const id = conversationId.trim();
//     if (!id) throw new Error("Không tìm thấy Conversation ID.");
//     const { data } = await adminAxios.get<GetPendingApprovalsResponse>(
//       `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/approvals`,
//     );
//     if (!data || data.conversation_id !== id || !["IDLE", "WAITING_CONFIRMATION", "INCOMPLETE"].includes(data.status)) {
//       throw new Error("Trạng thái cuộc trò chuyện không hợp lệ.");
//     }
//     validateApprovals(data.approvals, data.status === "WAITING_CONFIRMATION");
//     return data;
//   },

//   // 2. (GET) LIST CONVERSATIONS
//   async getConversations(): Promise<GetConversationsResponse> {

//     const response =
//       await adminAxios.get<GetConversationsResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/conversations`,
//       );

//     return response.data;
//   },


//   // 3. (GET) CONVERSATION MESSAGES
//   async getConversationMessages(
//     conversationId: string,
//   ): Promise<GetConversationMessagesResponse> {

//     const id = conversationId.trim();

//     if (!id) {
//       throw new Error("Không tìm thấy Conversation ID.");
//     }

//     const response =
//       await adminAxios.get<GetConversationMessagesResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/messages`,
//       );

//     return response.data;
//   },


//   // 4. (POST) CREATE CONVERSATION
//   async createConversation(
//     conversationId?: string | null,
//   ): Promise<CreateConversationResponse> {

//     const response =
//       await adminAxios.post<CreateConversationResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/conversations`,
//         {
//           conversation_id: conversationId?.trim() || null,
//         },
//       );

//     return response.data;
//   },


//   // 5. (DELETE) DELETE CONVERSATION
//   async deleteConversation(
//     conversationId: string,
//   ): Promise<DeleteConversationResponse> {

//     const id = conversationId.trim();

//     if (!id) {
//       throw new Error("Không tìm thấy Conversation ID.");
//     }

//     const response =
//       await adminAxios.delete<DeleteConversationResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}`,
//       );

//     return response.data;
//   },


//   // 6. (PATCH) RENAME CONVERSATION
//   async renameConversation(
//     conversationId: string,
//     title: string,
//   ): Promise<RenameConversationResponse> {

//     const id = conversationId.trim();
//     const newTitle = title.trim();

//     if (!id) {
//       throw new Error("Không tìm thấy Conversation ID.");
//     }

//     if (!newTitle) {
//       throw new Error("Tên cuộc trò chuyện không được để trống.");
//     }

//     if (newTitle.length > 100) {
//       throw new Error("Tên cuộc trò chuyện không được vượt quá 100 ký tự.");
//     }

//     const response =
//       await adminAxios.patch<RenameConversationResponse>(
//         `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/rename`,
//         {
//           title: newTitle,
//         },
//       );

//     return response.data;
//   },

// };

import { getAccessToken } from "@/lib/access_token/access_token";
import { adminAxios, refreshAdminToken } from "../../admin-axios";

// CALL THROUGH API GATEWAY (NGINX)
const AI_SERVICE_MULTI_AGENT_URL = "http://localhost/api/v1/admin-session/ai-service-multi-agent";

// ==================== REQUEST ====================

export interface MultiAgentChatRequest {
  message: string;
  conversationId?: string | null;
}


// ==================== RESPONSE ====================

export interface Approval {
  interrupt_id: string;
  action: string;
  message: string;
  data: Record<string, unknown>;
}

export type ApprovalStatus = "IDLE" | "WAITING_CONFIRMATION" | "INCOMPLETE";

export interface MultiAgentChatResponse {
  conversation_id: string;
  status: "COMPLETED";
  message: string;
  approvals: Approval[];
}

export interface GetPendingApprovalsResponse {
  conversation_id: string;
  status: ApprovalStatus;
  approvals: Approval[];
}

export type StreamHandlers = {
  onConversation?: (conversationId: string) => void;
  onStatus?: (node: string) => void;
  onToken?: (content: string) => void;
  onDone?: (data: MultiAgentChatResponse & { streamed?: boolean }) => void;
};

export class StreamRequestError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "StreamRequestError";
    this.status = status;
  }
}

function validateApprovals(approvals: Approval[], waiting: boolean) {
  if (!Array.isArray(approvals) || waiting !== (approvals.length > 0)) {
    throw new Error("Trạng thái xác nhận không hợp lệ.");
  }

  const ids = new Set<string>();

  for (const item of approvals) {
    if (
      !item ||
      typeof item.interrupt_id !== "string" ||
      !item.interrupt_id.trim() ||
      ids.has(item.interrupt_id) ||
      typeof item.action !== "string" ||
      typeof item.message !== "string" ||
      !item.data ||
      typeof item.data !== "object" ||
      Array.isArray(item.data)
    ) {
      throw new Error("Dữ liệu xác nhận không hợp lệ.");
    }

    ids.add(item.interrupt_id);
  }
}

function validateChat(data: MultiAgentChatResponse, expectedId?: string | null) {
  if (!data || typeof data.conversation_id !== "string" || !data.conversation_id.trim()
    || (expectedId && data.conversation_id !== expectedId)
    || typeof data.message !== "string" || !data.message.trim()
    || data.status !== "COMPLETED") {
    throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
  }
  validateApprovals(data.approvals, false);
  return data;
}

async function fetchWithRefresh(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  const send = (token: string | null) =>
    fetch(url, {
      method: "POST",
      credentials: "include",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });

  let response = await send(getAccessToken());
  if (response.status === 401) {
    const newToken = await refreshAdminToken();
    response = await send(newToken);
  }
  return response;
}

function parseSseBlock(block: string): { event: string; data: unknown } | null {
  let event = "message";
  const dataLines: string[] = [];

  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!dataLines.length) return null;
  return { event, data: JSON.parse(dataLines.join("\n")) };
}

export interface Conversation {
  conversation_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface GetConversationsResponse {
  user_id: string;
  total: number;
  conversations: Conversation[];
}

export interface GetConversationMessagesResponse {
  conversation_id: string;
  total: number;
  messages: ConversationMessage[];
}

export interface CreateConversationResponse {
  conversation_id: string;
  title: string;
  message: string;
}

export interface DeleteConversationResponse {
  conversation_id: string;
  deleted_messages: number;
  message: string;
}

export interface RenameConversationResponse {
  conversation_id: string;
  title: string;
  updated_at: string;
  message: string;
}


// ==================== MULTI AGENT SERVICE ====================

export const adminAiServiceMultiAgent = {

  // 1. (POST) CHAT WITH MULTI AGENT
  async chat(
    data: MultiAgentChatRequest,
  ): Promise<MultiAgentChatResponse> {

    const message = data.message.trim();

    if (!message) {
      throw new Error("Tin nhắn không được để trống.");
    }

    const response =
      await adminAxios.post<MultiAgentChatResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/chat`,
        {
          message,
          conversation_id: data.conversationId?.trim() || null,
        },
        { timeout: 300_000 },
      );

    return validateChat(response.data, data.conversationId?.trim());
  },

  // 1B. (POST) STREAM CHAT WITH MULTI AGENT (SSE)
  async chatStream(
    data: MultiAgentChatRequest,
    handlers: StreamHandlers,
    signal?: AbortSignal,
  ): Promise<MultiAgentChatResponse> {
    const message = data.message.trim();

    if (!message) {
      throw new Error("Tin nhắn không được để trống.");
    }

    const expectedId = data.conversationId?.trim() || null;
    const response = await fetchWithRefresh(
      `${AI_SERVICE_MULTI_AGENT_URL}/chat/stream`,
      {
        message,
        conversation_id: expectedId,
      },
      signal,
    );

    if (!response.ok) {
      let detail = "Multi-Agent chưa thể xử lý yêu cầu.";
      try {
        const err = await response.json();
        if (typeof err?.detail === "string") detail = err.detail;
        else if (typeof err?.message === "string") detail = err.message;
      } catch {
        // Bỏ qua nếu response lỗi không phải JSON
      }
      throw new StreamRequestError(detail, response.status);
    }

    if (!response.body) {
      throw new StreamRequestError("Trình duyệt không hỗ trợ streaming.", 500);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let finalResult: MultiAgentChatResponse | null = null;

    const processBlock = (block: string) => {
      const parsed = parseSseBlock(block);
      if (!parsed) return;

      const payload = parsed.data as Record<string, unknown>;

      if (parsed.event === "conversation" && typeof payload.conversation_id === "string") {
        handlers.onConversation?.(payload.conversation_id);
      } else if (parsed.event === "status" && typeof payload.node === "string") {
        handlers.onStatus?.(payload.node);
      } else if (parsed.event === "token" && typeof payload.content === "string") {
        handlers.onToken?.(payload.content);
      } else if (parsed.event === "approval") {
        throw new StreamRequestError("Admin AI không hỗ trợ yêu cầu xác nhận.", 400);
      } else if (parsed.event === "done") {
        const validated = validateChat(payload as unknown as MultiAgentChatResponse, expectedId);
        finalResult = validated;
        handlers.onDone?.({ ...validated, streamed: Boolean(payload.streamed) });
      } else if (parsed.event === "error") {
        throw new StreamRequestError(
          typeof payload.detail === "string"
            ? payload.detail
            : "Multi-Agent chưa thể xử lý yêu cầu.",
          typeof payload.status_code === "number" ? payload.status_code : 503,
        );
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          processBlock(block);
        }
      }

      if (buffer.trim()) {
        processBlock(buffer);
      }
    } finally {
      reader.releaseLock();
    }

    if (!finalResult) {
      throw new StreamRequestError(
        "Kết nối streaming kết thúc trước khi có phản hồi hoàn chỉnh.",
        503,
      );
    }

    return finalResult;
  },

  // 7. GET - CONVERSATION STATUS
  async getPendingApprovals(conversationId: string): Promise<GetPendingApprovalsResponse> {
    const id = conversationId.trim();
    if (!id) throw new Error("Không tìm thấy Conversation ID.");
    const { data } = await adminAxios.get<GetPendingApprovalsResponse>(
      `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/approvals`,
    );
    if (!data || data.conversation_id !== id || !["IDLE", "WAITING_CONFIRMATION", "INCOMPLETE"].includes(data.status)) {
      throw new Error("Trạng thái cuộc trò chuyện không hợp lệ.");
    }
    validateApprovals(data.approvals, data.status === "WAITING_CONFIRMATION");
    return data;
  },

  // 2. (GET) LIST CONVERSATIONS
  async getConversations(): Promise<GetConversationsResponse> {

    const response =
      await adminAxios.get<GetConversationsResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations`,
      );

    return response.data;
  },


  // 3. (GET) CONVERSATION MESSAGES
  async getConversationMessages(
    conversationId: string,
  ): Promise<GetConversationMessagesResponse> {

    const id = conversationId.trim();

    if (!id) {
      throw new Error("Không tìm thấy Conversation ID.");
    }

    const response =
      await adminAxios.get<GetConversationMessagesResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/messages`,
      );

    return response.data;
  },


  // 4. (POST) CREATE CONVERSATION
  async createConversation(
    conversationId?: string | null,
  ): Promise<CreateConversationResponse> {

    const response =
      await adminAxios.post<CreateConversationResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations`,
        {
          conversation_id: conversationId?.trim() || null,
        },
      );

    return response.data;
  },


  // 5. (DELETE) DELETE CONVERSATION
  async deleteConversation(
    conversationId: string,
  ): Promise<DeleteConversationResponse> {

    const id = conversationId.trim();

    if (!id) {
      throw new Error("Không tìm thấy Conversation ID.");
    }

    const response =
      await adminAxios.delete<DeleteConversationResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}`,
      );

    return response.data;
  },


  // 6. (PATCH) RENAME CONVERSATION
  async renameConversation(
    conversationId: string,
    title: string,
  ): Promise<RenameConversationResponse> {

    const id = conversationId.trim();
    const newTitle = title.trim();

    if (!id) {
      throw new Error("Không tìm thấy Conversation ID.");
    }

    if (!newTitle) {
      throw new Error("Tên cuộc trò chuyện không được để trống.");
    }

    if (newTitle.length > 100) {
      throw new Error("Tên cuộc trò chuyện không được vượt quá 100 ký tự.");
    }

    const response =
      await adminAxios.patch<RenameConversationResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/rename`,
        {
          title: newTitle,
        },
      );

    return response.data;
  },

};