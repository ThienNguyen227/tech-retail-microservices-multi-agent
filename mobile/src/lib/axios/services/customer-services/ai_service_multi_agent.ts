import { CUSTOMER_URLS } from '@/constants/api';
import { customerAxios } from '@/lib/axios/customer-axios';

const CHAT_TIMEOUT_MS = 300_000;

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
  status: "COMPLETED" | "WAITING_CONFIRMATION";
  message: string;
  approvals: Approval[];
}

export interface GetPendingApprovalsResponse {
  conversation_id: string;
  status: ApprovalStatus;
  approvals: Approval[];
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
      Array.isArray(item.data) ||
      (item.action !== "clear_cart" && !Object.keys(item.data).length)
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
    || !["COMPLETED", "WAITING_CONFIRMATION"].includes(data.status)) {
    throw new Error("Multi-Agent trả về dữ liệu không hợp lệ.");
  }
  validateApprovals(data.approvals, data.status === "WAITING_CONFIRMATION");
  return data;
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

export const aiServiceMultiAgent = {

  // 1. (POST) CHAT WITH MULTI AGENT
  async chat(
    data: MultiAgentChatRequest,
  ): Promise<MultiAgentChatResponse> {

    const message = data.message.trim();

    if (!message) {
      throw new Error("Tin nhắn không được để trống.");
    }

    const response =
      await customerAxios.post<MultiAgentChatResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/chat`,
        {
          message,
          conversation_id: data.conversationId?.trim() || null,
        },
        { timeout: CHAT_TIMEOUT_MS },
      );

    return validateChat(response.data, data.conversationId?.trim());
  },

  // HITL: tiếp tục đúng interrupt, không gửi message mới.
  async resume(conversationId: string, decisions: Record<string, boolean>): Promise<MultiAgentChatResponse> {
    const id = conversationId.trim();
    if (!id || !Object.keys(decisions).length || Object.entries(decisions).some(([key, value]) => !key.trim() || typeof value !== "boolean")) {
      throw new Error("Quyết định xác nhận không hợp lệ.");
    }
    const response = await customerAxios.post<MultiAgentChatResponse>(
      `${CUSTOMER_URLS.aiMultiAgent}/chat`,
      { conversation_id: id, decisions },
      { timeout: CHAT_TIMEOUT_MS },
    );
    return validateChat(response.data, id);
  },

  // HITL: khôi phục yêu cầu đang chờ khi mở lại hội thoại.
  async getPendingApprovals(conversationId: string): Promise<GetPendingApprovalsResponse> {
    const id = conversationId.trim();
    if (!id) throw new Error("Không tìm thấy Conversation ID.");
    const { data } = await customerAxios.get<GetPendingApprovalsResponse>(
      `${CUSTOMER_URLS.aiMultiAgent}/conversations/${encodeURIComponent(id)}/approvals`,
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
      await customerAxios.get<GetConversationsResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/conversations`,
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
      await customerAxios.get<GetConversationMessagesResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/conversations/${encodeURIComponent(id)}/messages`,
      );

    return response.data;
  },


  // 4. (POST) CREATE CONVERSATION
  async createConversation(
    conversationId?: string | null,
  ): Promise<CreateConversationResponse> {

    const response =
      await customerAxios.post<CreateConversationResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/conversations`,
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
      await customerAxios.delete<DeleteConversationResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/conversations/${encodeURIComponent(id)}`,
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
      await customerAxios.patch<RenameConversationResponse>(
        `${CUSTOMER_URLS.aiMultiAgent}/conversations/${encodeURIComponent(id)}/rename`,
        {
          title: newTitle,
        },
      );

    return response.data;
  },

};
