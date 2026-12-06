import { customerAxios } from "../../customer-axios";

// CALL THROUGH API GATEWAY (NGINX)
// const AI_SERVICE_MULTI_AGENT_URL =
//   "http://localhost/api/v1/customer-session/ai-service-multi-agent";

// CALL DIRECT API
const AI_SERVICE_MULTI_AGENT_URL =
  "http://127.0.0.1:8001/api/v1/customer-session/ai-service-multi-agent";


// ==================== REQUEST ====================

export interface MultiAgentChatRequest {
  message: string;
  conversationId?: string | null;
}


// ==================== RESPONSE ====================

export interface MultiAgentChatResponse {
  conversation_id: string;
  message: string;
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
        `${AI_SERVICE_MULTI_AGENT_URL}/chat`,
        {
          message,
          conversation_id: data.conversationId?.trim() || null,
        },
      );

    return response.data;
  },


  // 2. (GET) LIST CONVERSATIONS
  async getConversations(): Promise<GetConversationsResponse> {

    const response =
      await customerAxios.get<GetConversationsResponse>(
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
      await customerAxios.get<GetConversationMessagesResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/messages`,
      );

    return response.data;
  },


  // 4. (POST) CREATE CONVERSATION
  async createConversation(
    conversationId?: string | null,
  ): Promise<CreateConversationResponse> {

    const response =
      await customerAxios.post<CreateConversationResponse>(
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
      await customerAxios.delete<DeleteConversationResponse>(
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
      await customerAxios.patch<RenameConversationResponse>(
        `${AI_SERVICE_MULTI_AGENT_URL}/conversations/${encodeURIComponent(id)}/rename`,
        {
          title: newTitle,
        },
      );

    return response.data;
  },

};