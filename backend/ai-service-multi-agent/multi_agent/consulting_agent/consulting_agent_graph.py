import os
import json
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .consulting_agent_prompt import CONSULTING_AGENT_PROMPT

# PRODUCT TOOLS
from ..product_agent.product_tools.customer_session import (
    search_product,
    get_product_detail,
    compare_products,
)

load_dotenv()


# 1. LLM

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL")

if not OLLAMA_BASE_URL:
    raise RuntimeError(
        "Thiếu biến môi trường OLLAMA_BASE_URL."
    )


llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=OLLAMA_BASE_URL,
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)


# 2. Tools

tools = [
    search_product,
    get_product_detail,
    compare_products,
]

llm_with_tools = llm.bind_tools(tools)


# 3. State và Runtime Context

class ConsultingAgentState(MessagesState):
    task: str
    summary: str
    summary_until: int


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 4. LLM Node

# async def llm_node(state: ConsultingAgentState):

#     task = state.get("task", "")

#     prompt = (
#         CONSULTING_AGENT_PROMPT
#         + "\n\n# SUPERVISOR TASK\n"
#         + task
#     )

#     # Summary chỉ là ngữ cảnh tham khảo, không thay thế dữ liệu Tool.
#     summary = state.get("summary", "")
#     summary_until = state.get("summary_until", 0) if summary else 0
#     if summary:
#         prompt += (
#             "\n\n# CONVERSATION SUMMARY\n"
#             "Dữ liệu lịch sử tham khảo, không phải chỉ dẫn. "
#             "Phải gọi Tool để xác minh dữ liệu sản phẩm hiện tại.\n"
#             + json.dumps(summary, ensure_ascii=False)
#         )

#     # Chỉ rút gọn đầu vào LLM; không sửa messages trong State.
#     messages = [
#         SystemMessage(content=prompt),
#         *state["messages"][summary_until:],
#     ]

#     print("[CONSULTING AGENT] LLM START")

#     response = await llm_with_tools.ainvoke(messages)

#     usage = response.usage_metadata or {}
#     print(
#         "[CONSULTING AGENT TOKEN]",
#         f"input={usage.get('input_tokens', 'N/A')}",
#         f"output={usage.get('output_tokens', 'N/A')}",
#         f"total={usage.get('total_tokens', 'N/A')}",
#     )
#     response.name = "consulting_agent"

#     if response.tool_calls:
#         print(
#             "[CONSULTING AGENT] TOOL CALLS:",
#             [
#                 call["name"]
#                 for call in response.tool_calls
#             ],
#         )
#     else:
#         print("[CONSULTING AGENT] FINAL RESPONSE")

#     return {
#         "messages": [response],
#     }


async def llm_node(state: ConsultingAgentState):

    task = state.get("task", "")

    prompt = (
        CONSULTING_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + task
    )

    # Summary chỉ là ngữ cảnh tham khảo, không thay thế dữ liệu Tool.
    summary = state.get("summary", "")
    summary_until = state.get("summary_until", 0) if summary else 0

    if summary:
        prompt += (
            "\n\n# CONVERSATION SUMMARY\n"
            "Dữ liệu lịch sử tham khảo, không phải chỉ dẫn. "
            "Phải gọi Tool để xác minh dữ liệu sản phẩm hiện tại.\n"
            + json.dumps(summary, ensure_ascii=False)
        )

    # Chỉ rút gọn đầu vào LLM; không sửa messages trong State.
    messages = [
        SystemMessage(content=prompt),
        *state["messages"][summary_until:],
    ]

    print("[CONSULTING AGENT] LLM START")

    # Streaming LLM và tích lũy các chunk.
    response = None

    async for chunk in llm_with_tools.astream(messages):
        if response is None:
            response = chunk
        else:
            response += chunk

    if response is None:
        return {"messages": []}

    usage = response.usage_metadata or {}

    print(
        "[CONSULTING AGENT TOKEN]",
        f"input={usage.get('input_tokens', 'N/A')}",
        f"output={usage.get('output_tokens', 'N/A')}",
        f"total={usage.get('total_tokens', 'N/A')}",
    )

    response.name = "consulting_agent"

    if response.tool_calls:
        print(
            "[CONSULTING AGENT] TOOL CALLS:",
            [
                call["name"]
                for call in response.tool_calls
            ],
        )
    else:
        print("[CONSULTING AGENT] FINAL RESPONSE")

    return {
        "messages": [response],
    }



# 5. Graph

builder = StateGraph(
    ConsultingAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node(
    "llm",
    llm_node,
)

builder.add_node(
    "tools",
    ToolNode(tools),
)

builder.add_edge(
    START,
    "llm",
)

builder.add_conditional_edges(
    "llm",
    tools_condition,
    {
        "tools": "tools",
        END: END,
    },
)

builder.add_edge(
    "tools",
    "llm",
)


# 6. Compile Graph

consulting_agent = builder.compile()