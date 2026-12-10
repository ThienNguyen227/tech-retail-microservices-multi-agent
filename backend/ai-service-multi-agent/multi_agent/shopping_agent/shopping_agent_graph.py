import os
import json
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import (
    SystemMessage, HumanMessage, AIMessage, ToolMessage,
)
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .shopping_agent_prompt import SHOPPING_AGENT_PROMPT

# USER TOOLS
from ..user_agent.user_tools.customer_session import (
    get_account_information,
)

# CUSTOMER TOOLS
from ..customer_agent.customer_tools.customer_session import (
    get_customer_information,
)

# PRODUCT TOOLS
from ..product_agent.product_tools.customer_session import (
    search_product,
    get_product_detail,
    get_product_variants,
)

# BRANCH TOOLS
from ..branch_agent.branch_tools.customer_session import (
    get_branch_list,
    get_branch_detail,
)

# ORDER TOOLS
from ..order_agent.order_tools.customer_session import (
    calculate_final_price,
    create_order,
)

# PROMOTION TOOLS
from ..promotion_agent.promotion_tools.customer_session import (
    get_all_coupons,
)

load_dotenv()


# 1. LLM

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL")

if not OLLAMA_BASE_URL:
    raise RuntimeError("Thiếu biến môi trường OLLAMA_BASE_URL.")

llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=OLLAMA_BASE_URL,
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)


# 2. Đăng ký Tools

tools = [
    # User Service
    get_account_information,

    # Customer Service
    get_customer_information,

    # Product Service
    search_product,
    # get_product_detail,
    get_product_variants,

    # Branch Service
    get_branch_list,
    get_branch_detail,

    # Order Service
    calculate_final_price,
    create_order,

    # Promotion Service
    get_all_coupons,
]

llm_with_tools = llm.bind_tools(tools)

MUTATION_TOOLS = {"create_order"}


# 3. State và Runtime Context

class ShoppingAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 4. Kiểm tra Tool thay đổi dữ liệu trong lượt hiện tại

def has_mutation_result(state: ShoppingAgentState):
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            break

        if (
            isinstance(message, ToolMessage)
            and message.name in MUTATION_TOOLS
        ):
            return True

    return False


# 5. LLM Node

async def llm_node(state: ShoppingAgentState):
    task = state.get("task", "")

    prompt = (
        SHOPPING_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + task
    )

    messages = [
        SystemMessage(content=prompt),
        *state["messages"],
    ]

    print("[SHOPPING AGENT] LLM START")

    # 5.1. Đã thực hiện Tool thay đổi dữ liệu.
    # Chỉ tổng hợp kết quả, không cho phép gọi thêm Tool.
    if has_mutation_result(state):
        messages.append(
            SystemMessage(content=(
                "Tool thay đổi dữ liệu đã trả về kết quả. "
                "Chỉ tổng hợp và thông báo kết quả thực tế. "
                "Không gọi thêm Tool hoặc thực hiện lại thao tác."
            ))
        )

        response = await llm.ainvoke(messages)

        # Không cho phép phát sinh Tool Call sau khi tạo đơn.
        if response.tool_calls or response.invalid_tool_calls:
            response = AIMessage(
                content=(
                    "Yêu cầu đặt hàng đã được xử lý. "
                    "Vui lòng kiểm tra kết quả đơn hàng trước khi thử lại."
                )
            )

        response.name = "shopping_agent"

        print("[SHOPPING AGENT] FINAL RESPONSE")

        return {"messages": [response]}

    # 5.2. Cho phép LLM lựa chọn Tool.
    response = await llm_with_tools.ainvoke(messages)

    response.name = "shopping_agent"

    # 5.3. Kiểm soát Tool Calls.
    if response.tool_calls:
        read_calls = [
            item for item in response.tool_calls
            if item["name"] not in MUTATION_TOOLS
        ]

        mutation_calls = [
            item for item in response.tool_calls
            if item["name"] in MUTATION_TOOLS
        ]

        # Không cho phép tạo nhiều đơn hàng trong một lượt.
        if len(mutation_calls) > 1:
            return {
                "messages": [
                    AIMessage(
                        name="shopping_agent",
                        content=(
                            "Tôi chỉ có thể thực hiện một yêu cầu "
                            "đặt hàng trong mỗi lượt. "
                            "Bạn vui lòng thực hiện từng đơn hàng riêng."
                        ),
                    )
                ]
            }

        # Nếu LLM gọi đồng thời Tool đọc và Tool tạo đơn,
        # chỉ thực hiện Tool đọc trước.
        if read_calls and mutation_calls:
            print("[SHOPPING AGENT] READ TOOLS FIRST")

            response = AIMessage(
                name="shopping_agent",
                content="",
                tool_calls=read_calls,
            )

        print(
            "[SHOPPING AGENT] TOOL CALLS:",
            [item["name"] for item in response.tool_calls],
        )

    else:
        print("[SHOPPING AGENT] FINAL RESPONSE")

    return {"messages": [response]}


# 6. Graph

builder = StateGraph(
    ShoppingAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))

builder.add_edge(START, "llm")

builder.add_conditional_edges(
    "llm",
    tools_condition,
    {
        "tools": "tools",
        END: END,
    },
)

builder.add_edge("tools", "llm")


# 7. Compile Graph

shopping_agent = builder.compile()