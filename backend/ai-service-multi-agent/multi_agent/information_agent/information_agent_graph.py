import os
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .information_agent_prompt import INFORMATION_AGENT_PROMPT

# USER TOOLS
from ..user_agent.user_tools.customer_session import (
    get_account_information,
)

# CUSTOMER TOOLS
from ..customer_agent.customer_tools.customer_session import (
    get_customer_information,
)

# BRANCH TOOLS
from ..branch_agent.branch_tools.customer_session import (
    get_branch_list,
    get_branch_detail,
)

from ..order_agent.order_tools.customer_session import (
    get_order_list, 
    get_order_detail,
)

# WARRANTY TOOLS
from ..warranty_agent.warranty_tools.customer_session import (
    get_warranty_list,
    get_warranty_detail,
)

load_dotenv()


# 1. LLM, Tools và State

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

    # Customer Service
    get_customer_information,

    # Branch Service
    get_branch_list,
    get_branch_detail,

    # Order Service
    get_order_list,
    get_order_detail,

    # Warranty Service
    get_warranty_list,
    get_warranty_detail,
]

llm_with_tools = llm.bind_tools(tools)


# 3. State và Runtime Context

class InformationAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 4. LLM Node

async def llm_node(state: InformationAgentState):

    task = state.get("task", "")

    prompt = (
        INFORMATION_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + task
    )

    messages = [
        SystemMessage(content=prompt),
        *state["messages"],
    ]

    print("[INFORMATION AGENT] LLM START")

    response = await llm_with_tools.ainvoke(messages)

    response.name = "information_agent"

    if response.tool_calls:
        print(
            "[INFORMATION AGENT] TOOL CALLS:",
            [
                item["name"]
                for item in response.tool_calls
            ],
        )
    else:
        print("[INFORMATION AGENT] FINAL RESPONSE")

    return {
        "messages": [response],
    }


# 5. Graph

builder = StateGraph(
    InformationAgentState,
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

information_agent = builder.compile()