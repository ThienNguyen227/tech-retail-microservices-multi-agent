import os
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import (
    SystemMessage,
    HumanMessage,
    AIMessage,
    ToolMessage,
)
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .profile_agent_prompt import PROFILE_AGENT_PROMPT

# USER TOOLS
from ..user_agent.user_tools.customer_session import (
    get_account_information,
    update_account_information,
)

# CUSTOMER TOOLS
from ..customer_agent.customer_tools.customer_session import (
    get_customer_information,
    update_customer_information,
    create_customer_address,
    update_customer_address,
    delete_customer_address,
    set_default_customer_address,
)

load_dotenv()


# 1. Cấu hình LLM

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


# 2. Đăng ký Tools

tools = [
    # User Service
    get_account_information,
    update_account_information,

    # Customer Service
    get_customer_information,
    update_customer_information,

    # Customer Address
    create_customer_address,
    update_customer_address,
    delete_customer_address,
    set_default_customer_address,
]

llm_with_tools = llm.bind_tools(tools)


# 3. Danh sách Tools thay đổi dữ liệu

MUTATION_TOOLS = {
    "update_account_information",
    "update_customer_information",
    "create_customer_address",
    "update_customer_address",
    "delete_customer_address",
    "set_default_customer_address",
}


# 4. State và Runtime Context

class ProfileAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 5. Lấy Messages của lượt hiện tại

def get_current_turn_messages(messages):

    for index in range(len(messages) - 1, -1, -1):
        if isinstance(messages[index], HumanMessage):
            return messages[index:]

    return messages


# 6. LLM Node

async def llm_node(state: ProfileAgentState):

    task = state.get("task", "")

    prompt = (
        PROFILE_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + task
    )

    messages = [
        SystemMessage(content=prompt),
        *state["messages"],
    ]

    current_messages = get_current_turn_messages(
        state["messages"]
    )

    # Kiểm tra đã thực hiện Tool thay đổi dữ liệu chưa
    mutation_executed = any(
        isinstance(message, ToolMessage)
        and message.name in MUTATION_TOOLS
        for message in current_messages
    )

    print("[PROFILE AGENT] LLM START")

    # Sau khi cập nhật, chỉ tổng hợp kết quả.
    # Không cho phép tự động gọi lại Tool cập nhật.
    if mutation_executed:

        response = await llm.ainvoke([
            *messages,
            SystemMessage(
                content=(
                    "Thao tác thay đổi dữ liệu đã có kết quả. "
                    "Chỉ tổng hợp kết quả thực tế và trả lời. "
                    "Không thực hiện thêm thao tác."
                )
            ),
        ])

    else:

        response = await llm_with_tools.ainvoke(messages)

    response.name = "profile_agent"

    # Không thực thi thêm Tool sau khi đã cập nhật
    if mutation_executed and response.tool_calls:

        response = AIMessage(
            name="profile_agent",
            content=(
                "Thao tác đã được xử lý. "
                "Vui lòng kiểm tra kết quả trước khi "
                "thực hiện yêu cầu tiếp theo."
            ),
        )

    # 7. Kiểm soát Tool Calls

    if response.tool_calls:

        mutation_calls = [
            call
            for call in response.tool_calls
            if call["name"] in MUTATION_TOOLS
        ]

        read_calls = [
            call
            for call in response.tool_calls
            if call["name"] not in MUTATION_TOOLS
        ]

        # Không thực hiện nhiều Tool ghi cùng lúc
        if len(mutation_calls) > 1:

            return {
                "messages": [
                    AIMessage(
                        name="profile_agent",
                        content=(
                            "Bạn vui lòng thực hiện từng nhóm "
                            "cập nhật thông tin riêng biệt."
                        ),
                    )
                ]
            }

        # Nếu vừa tra cứu vừa cập nhật,
        # thực hiện tra cứu trước.
        if mutation_calls and read_calls:

            response = AIMessage(
                name="profile_agent",
                content="",
                tool_calls=read_calls,
            )

        print(
            "[PROFILE AGENT] TOOL CALLS:",
            [
                call["name"]
                for call in response.tool_calls
            ],
        )

    else:

        print("[PROFILE AGENT] FINAL RESPONSE")

    return {
        "messages": [response],
    }


# 8. Graph

builder = StateGraph(
    ProfileAgentState,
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


# 9. Compile Graph

profile_agent = builder.compile()